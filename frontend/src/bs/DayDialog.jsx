// Calendar day dialog (fix16): replaces the "+N more" day popover. Centered blue-slate dialog with a
// pinned header (date, counts, channel chips), a scrolling time-grouped card grid and a pinned footer.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Clock, Plus, X } from "lucide-react";
import { modalLayerClass } from "../modalLayer.js";
import useBodyScrollLock from "../useBodyScrollLock.js";
import { IdAvatar, ChannelTile, accountDisplayName } from "../sc/ui.jsx";
import { BADGE_CLASS, remotePostStatusLabel, statusTone } from "../postStatus.js";
import {
  STATUS_LABEL,
  NEW_POST_LABEL,
  PAST_DAY_NOTE,
  canEditFromDay,
  cardMedia,
  channelChips,
  dayCounts,
  dayHeading,
  dayStatus,
  daySummaryParts,
  filterByChannel,
  groupByTime,
  isPastDay,
  networkName,
  postPlatform,
} from "./dayDialogModel.js";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function DayCard({ post, account, platform, onOpen, onEdit }) {
  const status = dayStatus(post);
  const media = cardMedia(post);
  const name = account ? accountDisplayName(account) : networkName(platform);
  const caption = String(post.content || "").trim() || "No caption";
  // fix18: "Deleted on <network>" uses the same amber badge tone as the Queue/Sent list.
  const deletedLabel = remotePostStatusLabel(post, account || (platform ? { platform } : null));
  const deletedTone = deletedLabel ? statusTone(post) : null;
  return (
    <div
      className={`dd-card st-${status}`}
      data-bs="day-card"
      onClick={(e) => {
        if (e.target.closest("button")) return;
        onOpen(post);
      }}
    >
      <IdAvatar account={account || { platform, account_name: name }} size={36} />
      <div className="dd-mid">
        <div className="dd-top">
          <div className="dd-who">
            <b className="dd-name" title={name}>
              {name}
            </b>
            <span className="dd-net">{networkName(platform)}</span>
          </div>
          {deletedLabel ? (
            <span className={`dd-pill ${BADGE_CLASS[deletedTone]}`} data-tone={deletedTone}>
              {deletedLabel}
            </span>
          ) : (
            <span className={`dd-pill dd-pill-${status}`}>{STATUS_LABEL[status]}</span>
          )}
        </div>
        <p className="dd-cap">{caption}</p>
        <div className="dd-acts">
          <button type="button" className="dd-act" onClick={() => onOpen(post)}>
            Open
          </button>
          {canEditFromDay(post) && onEdit ? (
            <button type="button" className="dd-act" onClick={() => onEdit(post)}>
              Edit
            </button>
          ) : null}
        </div>
      </div>
      {media ? (
        <span className="dd-thumb">
          {media.video ? (
            <video src={media.url} muted playsInline preload="metadata" aria-hidden="true" />
          ) : (
            <img src={media.url} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
          )}
          {media.video ? (
            <span className="dd-play" aria-label="Video">
              <span>
                <svg viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M2 1.2v7.6L8.6 5z" />
                </svg>
              </span>
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

export default function DayDialog({ date, posts = [], accounts = [], now, onClose, onOpen, onEdit, onNewPost }) {
  useBodyScrollLock(true);
  const [channel, setChannel] = useState("all");
  const cardRef = useRef(null);
  const closeRef = useRef(null);
  const latest = useRef({});
  latest.current = { onClose };
  const uid = useRef(`dd-${Math.random().toString(36).slice(2, 8)}`).current;

  const safe = useMemo(() => (Array.isArray(posts) ? posts.filter(Boolean) : []), [posts]);
  const chips = useMemo(() => channelChips(safe, accounts), [safe, accounts]);
  const counts = useMemo(() => dayCounts(safe), [safe]);
  const { lead, rest } = daySummaryParts(counts);
  const shown = useMemo(() => filterByChannel(safe, accounts, channel), [safe, accounts, channel]);
  const groups = useMemo(() => groupByTime(shown), [shown]);
  const past = isPastDay(date, now || new Date());
  const head = dayHeading(date);

  // Keep the dialog the same height while a channel filter shortens the list.
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (el) el.style.minHeight = `min(${el.offsetHeight}px, calc(100vh - 40px))`;
  }, []);

  useEffect(() => {
    if (channel !== "all" && !chips.some((c) => c.id === channel)) setChannel("all");
  }, [chips, channel]);

  useEffect(() => {
    const prev = document.activeElement;
    const timer = setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 0);
    return () => {
      clearTimeout(timer);
      try {
        if (prev && document.contains(prev)) prev.focus({ preventScroll: true });
      } catch {
        /* detached */
      }
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        latest.current.onClose?.();
      } else if (e.key === "Tab") {
        const nodes = [...(cardRef.current?.querySelectorAll(FOCUSABLE) || [])];
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const inside = cardRef.current.contains(document.activeElement);
        if (e.shiftKey && (document.activeElement === first || !inside)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const accountOf = (p) => (accounts || []).find((a) => a && a.id === p.connected_account_id) || null;

  return createPortal(
    <div className={modalLayerClass(document, "dd-layer")}>
      <div
        className="dd-wrap"
        data-bs="day-dialog-backdrop"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div ref={cardRef} className="dd-dialog" role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`} data-bs="day-dialog">
          <div className="dd-head">
            <div className="dd-head-row">
              <div>
                <div className="dd-kicker">{head.kicker}</div>
                <h2 className="dd-title" id={`${uid}-t`}>
                  {head.title}
                </h2>
                <div className="dd-sum">
                  <b>{lead}</b>
                  {rest.map((r) => (
                    <React.Fragment key={r}> · {r}</React.Fragment>
                  ))}
                </div>
              </div>
              <button ref={closeRef} type="button" className="dd-x" aria-label="Close" onClick={() => onClose?.()}>
                <X size={16} />
              </button>
            </div>
            {chips.length > 1 ? (
              <div className="dd-chips" role="group" aria-label="Filter by channel">
                {chips.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`dd-chip${channel === c.id ? " is-on" : ""}`}
                    aria-pressed={channel === c.id}
                    onClick={() => setChannel(c.id)}
                  >
                    {c.platform ? <ChannelTile platform={c.platform} size={16} /> : null}
                    {c.label} <span className="dd-count">{c.count}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="dd-body" data-bs="day-dialog-body">
            {groups.length === 0 ? (
              <p className="dd-empty">No posts on this day.</p>
            ) : (
              groups.map((g) => (
                <section className="dd-group" key={g.key}>
                  <h3 className="dd-time">{g.label}</h3>
                  <div className="dd-grid">
                    {g.posts.map((p) => (
                      <DayCard
                        key={p.id}
                        post={p}
                        account={accountOf(p)}
                        platform={postPlatform(p, accounts)}
                        onOpen={(post) => onOpen?.(post)}
                        onEdit={onEdit ? (post) => onEdit(post) : null}
                      />
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
          <div className={`dd-foot${past ? " is-past" : ""}`}>
            {past ? (
              <>
                <Clock size={16} aria-hidden="true" />
                <span>{PAST_DAY_NOTE}</span>
              </>
            ) : (
              <button type="button" className="dd-new" onClick={() => onNewPost?.(date)}>
                <Plus size={15} />
                {NEW_POST_LABEL}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
