// Blue-slate confirm dialog used instead of the browser's native confirm box, plus a small toast for the result.
import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { modalLayerClass } from "../modalLayer.js";
import { firstLine } from "./confirmCopy.js";

/** Small preview row: thumbnail (or a "Text only" tile), an optional meta line, and the first caption line. */
export function ConfirmPreview({ thumb = "", meta = null, text = "", empty = "Untitled", tileLabel = "Text only" }) {
  return (
    <div className="cfd-preview" data-bs="confirm-preview">
      {thumb ? (
        <img className="cfd-thumb" src={thumb} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
      ) : (
        <span className="cfd-thumb cfd-textonly">{tileLabel}</span>
      )}
      <span className="cfd-ptext">
        {meta && <span className="cfd-meta">{meta}</span>}
        <span className="cfd-line">{firstLine(text) || empty}</span>
      </span>
    </div>
  );
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Centered confirm card on a dimmed backdrop. Focus starts on Cancel; Esc and Cancel close it;
 * Enter confirms (from anywhere in the dialog). While `busy`, both buttons are disabled and the
 * confirm button shows `busyLabel`.
 */
export function ConfirmDialog({
  title,
  body,
  children,
  confirmLabel = "Delete",
  busyLabel = "Deleting\u2026",
  cancelLabel = "Cancel",
  tone = "danger",
  busy = false,
  error = "",
  onCancel,
  onConfirm,
}) {
  const cancelRef = useRef(null);
  const cardRef = useRef(null);
  const latest = useRef({});
  latest.current = { busy, onCancel, onConfirm };
  const uid = useRef(`cfd-${Math.random().toString(36).slice(2, 8)}`).current;

  useEffect(() => {
    const prev = document.activeElement;
    const timer = setTimeout(() => cancelRef.current?.focus(), 0);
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
      const { busy: b, onCancel: cancel, onConfirm: ok } = latest.current;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!b) cancel?.();
      } else if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!b) ok?.();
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

  return createPortal(
    <div className={modalLayerClass(document, "cfd-layer")}>
      <div
        className="cfd-wrap"
        data-bs="confirm-dialog"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !busy) onCancel?.();
        }}
      >
        <div
          ref={cardRef}
          className="cfd-card"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={`${uid}-t`}
          aria-describedby={`${uid}-b`}
        >
          <h2 id={`${uid}-t`} className="cfd-title">
            {title}
          </h2>
          {body && (
            <p id={`${uid}-b`} className="cfd-body">
              {body}
            </p>
          )}
          {children}
          {error && (
            <div role="alert" className="cfd-error">
              {error}
            </div>
          )}
          <div className="cfd-foot">
            <button ref={cancelRef} type="button" className="btn btn-secondary" disabled={busy} onClick={() => onCancel?.()}>
              {cancelLabel}
            </button>
            <button
              type="button"
              className={tone === "danger" ? "btn cfd-danger" : "btn btn-primary"}
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => onConfirm?.()}
            >
              {busy ? busyLabel : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Small toast at the bottom center that hides itself after `ms`. */
export function MiniToast({ text, onDone, ms = 2600 }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!text) return undefined;
    const t = setTimeout(() => done.current?.(), ms);
    return () => clearTimeout(t);
  }, [text, ms]);
  if (!text) return null;
  return createPortal(
    <div className={modalLayerClass(document, "cfd-toast-layer")}>
      <div className="cfd-toast" role="status" data-bs="mini-toast">
        {text}
      </div>
    </div>,
    document.body,
  );
}
