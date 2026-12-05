// Row menu and delete confirmation for a scheduled or published post.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { profileUrl } from "../bs/profileUrl.js";
import { Ch } from "./ui.jsx";
import { ConfirmDialog, ConfirmPreview } from "../bs/ConfirmDialog.jsx";
import { CONFIRM_COPY } from "../bs/confirmCopy.js";
import {
  NETWORK_NAMES,
  networkName,
  platformOf,
  postPermalink,
  TIKTOK_NO_DELETE_NOTE,
  willRemoteDelete,
  deleteCopy,
  canDeletePost,
  rowMenuActions,
  deleteModalBody,
  remoteDeleteFailedMessage,
  remoteDeleteFailedToast,
  publishedDeleteController,
} from "../publishedDelete.js";
import { toastStore } from "../bs/toastModel.js";

export {
  NETWORK_NAMES,
  networkName,
  willRemoteDelete,
  deleteCopy,
  canDeletePost,
  remoteDeleteFailedMessage,
};

export { failedBannerText, friendlyError } from "../publishErrors.js";

const svg = (p) => (
  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
    {p}
  </svg>
);
const ICO = {
  more: svg(
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>,
  ),
  edit: svg(
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </>,
  ),
  trash: svg(
    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" />,
  ),
};
const MENU_W = 168;

/** The row actions are portaled so the list cannot clip the menu. */
export function PostRowMenu({ post, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const close = (focus) => {
    setOpen(false);
    if (focus) btnRef.current?.focus();
  };
  useLayoutEffect(() => {
    if (!open) return undefined;
    function place() {
      const b = btnRef.current;
      if (!b) return;
      const rect = b.getBoundingClientRect();
      const h = menuRef.current?.offsetHeight || 84;
      const left = Math.min(Math.max(8, rect.right - MENU_W), window.innerWidth - MENU_W - 8);
      let top = rect.bottom + 4;
      if (top + h > window.innerHeight - 8) top = Math.max(8, rect.top - 4 - h);
      setPos({ left, top });
    }
    place();
    const onScroll = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (menuRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close(true);
      }
    };
    document.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    const timer = setTimeout(() => menuRef.current?.querySelector("a")?.focus(), 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);
  const pick = (fn) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    fn?.(post);
  };
  const actions = rowMenuActions(post);
  const deletable = actions.delete && onDelete;
  const showEdit = actions.edit && onEdit;
  if (!showEdit && !deletable) return null;
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="btn btn-sm btn-ghost btn-icon"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        {ICO.more}
      </button>
      {open &&
        createPortal(
          <div className="scd sc-row-menu-layer">
            <div
              ref={menuRef}
              className="pp-menu sc-row-menu"
              role="menu"
              aria-label="Post actions"
              style={{
                position: "fixed",
                left: pos?.left ?? -9999,
                top: pos?.top ?? 0,
                visibility: pos ? "visible" : "hidden",
              }}
              onKeyDown={(e) => {
                if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                e.preventDefault();
                const items = [...menuRef.current.querySelectorAll("a")];
                const i = items.indexOf(document.activeElement);
                items[
                  (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length
                ]?.focus();
              }}
            >
              {showEdit && (
                <a role="menuitem" href="#" onClick={pick(onEdit)}>
                  {ICO.edit}Edit
                </a>
              )}
              {deletable && (
                <>
                  {showEdit && <hr className="sc-menu-div" />}
                  <a role="menuitem" href="#" className="danger" onClick={pick(onDelete)}>
                    {ICO.trash}Delete
                  </a>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function previewTime(v) {
  if (!v) return "No time set";
  try {
    const date = new Date(v);
    return `${date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  } catch {
    return String(v);
  }
}

/**
 * Confirm modal for deleting a post. Calls DELETE /posts/:id (backend deletes on the
 * network first when the post was published, and keeps the row if that fails).
 */
export function DeletePostModal({ post, account, request, onClose, onDeleted, onRemoteFailed }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const network = networkName(post, account);
  const remote = willRemoteDelete(post);
  const deleteInTikTok = post.status === "published" && platformOf(post, account) === "tiktok";
  async function confirm() {
    if (busy || publishedDeleteController.isBusy(post.id)) return;
    if (deleteInTikTok) {
      const url = [postPermalink(post), profileUrl(account)].find(
        (candidate) => /^https:\/\/(?:[a-z0-9-]+\.)*tiktok\.com\//i.test(candidate),
      );
      window.open(url || "https://www.tiktok.com/", "_blank", "noopener,noreferrer");
      onClose();
      return;
    }
    setBusy(true);
    setError("");
    const result = await publishedDeleteController.run(request, post);
    if (result.status === "busy") {
      setBusy(false);
      return;
    }
    if (result.status === "ok") {
      await onDeleted?.(post, { remote, network });
      onClose();
      return;
    }
    if (remote) {
      onClose();
      onRemoteFailed?.(post, network, result.error);
      return;
    }
    setError(result.error?.message || "Could not delete this post.");
    setBusy(false);
  }
  const when = post.published_at || post.scheduled_at || post.created_at;
  const platform = account?.platform || post.preview_platform;
  const media = Array.isArray(post.media_urls) ? post.media_urls[0] : "";
  const thumb = media && !/\.(mp4|mov|webm|m4v|ogv)(\?|$)/i.test(media) ? media : "";
  return (
    <ConfirmDialog
      title={CONFIRM_COPY.deletePost.title}
      body={deleteInTikTok ? TIKTOK_NO_DELETE_NOTE : deleteModalBody(post, network)}
      confirmLabel={deleteInTikTok ? "Open TikTok" : CONFIRM_COPY.deletePost.confirm}
      tone={deleteInTikTok ? "primary" : "danger"}
      busyLabel={CONFIRM_COPY.deletePost.busy}
      busy={busy}
      error={error}
      onCancel={() => !busy && onClose()}
      onConfirm={() => void confirm()}
    >
      <ConfirmPreview
        thumb={thumb}
        meta={
          <>
            {platform && <Ch platform={platform} size="sm" />}
            <b>{account?.account_name || post.preview_account_name || network}</b>
            <span>· {previewTime(when)}</span>
          </>
        }
        text={post.content}
        empty={CONFIRM_COPY.deletePost.empty}
      />
    </ConfirmDialog>
  );
}

/**
 * Error toast after a failed remote delete (shared app toast). "Try again" retries the same post via
 * the shared controller; a second failure shows the toast again, success runs onDeleted.
 */
export function showDeleteFailedToast({ post, network, error, request, onDeleted }) {
  const { title, message } = remoteDeleteFailedToast(network, error);
  toastStore.show({
    kind: "error",
    title,
    message,
    action: {
      label: "Try again",
      onClick: async () => {
        if (!post || publishedDeleteController.isBusy(post.id)) return;
        const result = await publishedDeleteController.run(request, post);
        if (result.status === "ok") await onDeleted?.(post, { remote: true, network });
        else if (result.status === "error") showDeleteFailedToast({ post, network, error: result.error, request, onDeleted });
      },
    },
  });
}
