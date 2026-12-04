"""Celery worker task that publishes one scheduled post with retry logging."""

import logging
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import or_, select, update

from app.core.config import POST_MAX_ATTEMPTS
from app.core.security import decrypt_token
from app.db.session import SessionLocal
from app.models import ExecutionLog, ScheduledPost
from app.services.publishing import PublishingError, publish
from app.tasks.celery_app import celery_app

logger = logging.getLogger(__name__)

_CLAIMABLE = ("scheduled", "queued")


def _reconcile_published(db, post: ScheduledPost) -> dict[str, str] | None:
    """If Graph already succeeded but status lagged, repair the row."""
    provider_id = (post.provider_post_id or "").strip()
    if not provider_id:
        return None
    if post.status == "published":
        return {"status": "skipped", "reason": "already_published"}
    post.status = "published"
    if post.published_at is None:
        post.published_at = datetime.now(timezone.utc)
    post.last_error_code = post.last_error_message = None
    db.commit()
    logger.info("Reconciled post %s to published (provider_post_id present)", post.id)
    return {"status": "published", "provider_post_id": provider_id, "reconciled": "1"}


def _ig_crop_kwargs(platform: str, metadata) -> dict:
    """Instagram-only crop settings from the composer (shared frame ratio + per-item offsets)."""
    if (platform or "").lower() != "instagram":
        return {}
    meta = metadata if isinstance(metadata, dict) else {}
    crop = (
        dict(meta.get("ig_crop") or {}) if isinstance(meta.get("ig_crop"), dict) else {}
    )
    crop.setdefault("format", meta.get("format"))
    return {"ig_crop": crop}


def _fail_reconnect(db, post, reason: str, log=None) -> dict[str, str]:
    """Stop a post with the plain reconnect reason. Not retried."""
    now = datetime.now(timezone.utc)
    text = (
        reason
        or "This account needs to be reconnected before scheduled posts can publish."
    ).strip()
    post.status = "failed"
    post.last_error_code = "connection_expired"
    post.last_error_message = text
    if log is not None:
        log.outcome = "failed"
        log.finished_at = now
        log.error_code = post.last_error_code
        log.error_message = text
    else:
        db.add(
            ExecutionLog(
                scheduled_post_id=post.id,
                attempt_number=post.attempt_count + 1,
                outcome="skipped",
                started_at=now,
                finished_at=now,
                error_code=post.last_error_code,
                error_message=text,
            )
        )
    db.commit()
    return {"status": "failed", "error": "connection_expired"}


def _settings_kwargs(metadata) -> dict:
    """Per-network settings saved by the composer's Platform settings popover."""
    meta = metadata if isinstance(metadata, dict) else {}
    settings = meta.get("settings")
    return (
        {"settings": dict(settings)} if isinstance(settings, dict) and settings else {}
    )


def stored_format(post_id: str) -> str | None:
    """Format saved on the row. Used by dispatchers so the queue payload carries it."""
    from app.services.post_formats import row_format

    db = SessionLocal()
    try:
        post = db.get(ScheduledPost, UUID(post_id))
        if post is None:
            return None
        return row_format(post.post_metadata)
    finally:
        db.close()


@celery_app.task(name="app.tasks.publish_post.publish_post_task")
def publish_post_task(post_id: str, post_format: str | None = None) -> dict[str, str]:
    """Claim a post, call its platform adapter, and persist the outcome.

    Claim uses a conditional UPDATE so SQLite (no FOR UPDATE) and double
    enqueue from create + GET /posts cannot both call the Graph API.
    """
    db = SessionLocal()
    try:
        post_uuid = UUID(post_id)
        post = db.scalar(select(ScheduledPost).where(ScheduledPost.id == post_uuid))
        if post is None:
            return {"status": "skipped"}

        reconciled = _reconcile_published(db, post)
        if reconciled is not None:
            return reconciled

        auto_published_pending = (
            post.status == "published"
            and post.provider_post_id is None
            and post.attempt_count == 0
            and post.published_at is not None
            and post.published_at == post.scheduled_at
        )
        if post.status not in _CLAIMABLE and not auto_published_pending:
            return {"status": "skipped"}

        account = post.connected_account
        if getattr(account, "needs_reconnect", False):
            return _fail_reconnect(db, post, account.reconnect_reason or "")
        if not account.is_active:
            post.status = "failed"
            post.last_error_code = "account_inactive"
            post.last_error_message = "Connected account is inactive"
            db.add(
                ExecutionLog(
                    scheduled_post_id=post.id,
                    attempt_number=post.attempt_count + 1,
                    outcome="skipped",
                    started_at=datetime.now(timezone.utc),
                    finished_at=datetime.now(timezone.utc),
                    error_code=post.last_error_code,
                    error_message=post.last_error_message,
                )
            )
            db.commit()
            return {"status": "failed"}

        # Publish-time re-check (same rule as the 422 backstop) on the row's own per-account media, so rows
        # scheduled before the composer checks existed never reach the network with media it would reject.
        from app.services.post_formats import row_format
        from app.services.posts import publish_problem

        meta = post.post_metadata if isinstance(post.post_metadata, dict) else {}
        # The row is the source of truth. A queue payload must not fill in a missing format
        # or override an edit that landed after dispatch.
        chosen = row_format(meta)
        if (
            isinstance(post_format, str)
            and post_format.strip()
            and chosen
            and post_format.strip() != chosen
        ):
            logger.info(
                "Dispatch format %s differs from saved format %s for post %s; using the saved format",
                post_format,
                chosen,
                post.id,
            )
        problem = publish_problem(
            account.platform, list(post.media_urls or []), post.content, chosen
        )
        if problem:
            now = datetime.now(timezone.utc)
            post.status = "failed"
            post.last_error_code = "media_invalid"
            post.last_error_message = problem
            db.add(
                ExecutionLog(
                    scheduled_post_id=post.id,
                    attempt_number=post.attempt_count + 1,
                    outcome="skipped",
                    started_at=now,
                    finished_at=now,
                    error_code=post.last_error_code,
                    error_message=problem,
                )
            )
            db.commit()
            return {"status": "failed", "error": "media_invalid"}

        # Atomic claim: only one concurrent worker may transition into publishing.
        claim_filter = [
            ScheduledPost.id == post_uuid,
            ScheduledPost.provider_post_id.is_(None),
            or_(
                ScheduledPost.status.in_(list(_CLAIMABLE)),
                (
                    (ScheduledPost.status == "published")
                    & (ScheduledPost.provider_post_id.is_(None))
                    & (ScheduledPost.attempt_count == 0)
                    & (ScheduledPost.published_at == ScheduledPost.scheduled_at)
                ),
            ),
        ]
        started = datetime.now(timezone.utc)
        claim_result = db.execute(
            update(ScheduledPost)
            .where(*claim_filter)
            .values(
                status="publishing",
                attempt_count=ScheduledPost.attempt_count + 1,
                updated_at=started,
            )
        )
        db.commit()
        if claim_result.rowcount != 1:
            db.refresh(post)
            reconciled = _reconcile_published(db, post)
            if reconciled is not None:
                return reconciled
            return {"status": "skipped", "reason": "claim_lost"}

        db.refresh(post)
        attempt = post.attempt_count
        log = ExecutionLog(
            scheduled_post_id=post.id,
            attempt_number=attempt,
            outcome="started",
            started_at=started,
        )
        db.add(log)
        db.commit()
        try:
            from app.services.token_refresh import (
                PUBLISH_LEEWAY_SECONDS,
                expired_connection_notice,
                refresh_connected_account,
            )

            refresh_connected_account(
                db,
                account,
                window=timedelta(seconds=PUBLISH_LEEWAY_SECONDS),
            )
            db.refresh(account)
            if getattr(account, "needs_reconnect", False):
                return _fail_reconnect(db, post, account.reconnect_reason or "", log)
            notice = expired_connection_notice(account)
            if notice:
                raise PublishingError(notice, code="connection_renewal_pending", retryable=True)
            result = publish(
                account.platform,
                decrypt_token(account.access_token_ciphertext),
                account.platform_account_id,
                post.content,
                post.media_urls,
                format=chosen,
                **({"video_title": meta["video_title"]} if meta.get("video_title") else {}),
                **_ig_crop_kwargs(account.platform, post.post_metadata),
                **_settings_kwargs(post.post_metadata),
            )
            # Re-load and write success even if another session touched the row.
            db.refresh(post)
            post.status = "published"
            post.provider_post_id = result.post_id
            if account.platform == "facebook" and result.object_id:
                metadata = dict(post.post_metadata or {})
                metadata["facebook_object_id"] = result.object_id
                metadata["facebook_object_type"] = result.object_type
                post.post_metadata = metadata
            post.published_at = datetime.now(timezone.utc)
            post.last_error_code = post.last_error_message = None
            log.outcome, log.finished_at = "succeeded", post.published_at
            log.provider_request_id, log.provider_status_code = (
                result.request_id,
                result.status_code,
            )
            db.commit()
            return {"status": "published", "provider_post_id": result.post_id}
        except Exception as exc:
            retryable = not isinstance(exc, PublishingError) or exc.retryable
            code = exc.code if isinstance(exc, PublishingError) else "publish_error"
            message = str(exc)[:4000]
            will_retry = retryable and attempt < min(
                post.max_attempts, POST_MAX_ATTEMPTS
            )
            db.refresh(post)
            # Never downgrade a row that already got a provider id from a twin race.
            if (post.provider_post_id or "").strip():
                post.status = "published"
                if post.published_at is None:
                    post.published_at = datetime.now(timezone.utc)
                log.outcome = "succeeded"
                log.finished_at = datetime.now(timezone.utc)
                db.commit()
                return {
                    "status": "published",
                    "provider_post_id": post.provider_post_id,
                }
            post.status = "queued" if will_retry else "failed"
            post.last_error_code, post.last_error_message = code, message
            log.outcome = "retrying" if will_retry else "failed"
            log.finished_at, log.error_code, log.error_message = (
                datetime.now(timezone.utc),
                code,
                message,
            )
            db.commit()
            if will_retry:
                try:
                    publish_post_task.apply_async(
                        args=[post_id],
                        kwargs={"post_format": chosen},
                        countdown=min(300, 2**attempt * 5),
                    )
                except Exception as queue_error:
                    # Leave it queued; the periodic dispatcher reclaims stale
                    # queued work after the broker becomes reachable again.
                    logger.warning(
                        "Retry enqueue deferred for post %s because Celery is unavailable (%s)",
                        post_id,
                        type(queue_error).__name__,
                    )
            return {"status": post.status, "error": code}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
