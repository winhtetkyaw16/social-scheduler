// App-wide toasts in the blue-slate style: rounded surface card, border, soft shadow, status icon,
// title + optional message, optional action, and a close button. Driven by bs/toastModel.js.
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { modalLayerClass } from "../modalLayer.js";
import { toastStore } from "./toastModel.js";

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info };

export function ToastCard({ toast, store = toastStore }) {
  const Icon = ICONS[toast.kind] || Info;
  return (
    <div
      className={`tst tst-${toast.kind}`}
      role={toast.kind === "error" ? "alert" : "status"}
      data-bs="toast"
      onMouseEnter={() => store.pause(toast.id)}
      onMouseLeave={() => store.resume(toast.id)}
      onFocus={() => store.pause(toast.id)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) store.resume(toast.id);
      }}
    >
      <Icon className="tst-ico" size={18} strokeWidth={2} aria-hidden="true" />
      <div className="tst-text">
        <p className="tst-title">{toast.title}</p>
        {toast.message ? <p className="tst-msg">{toast.message}</p> : null}
        {toast.action?.label ? (
          <button type="button" className="tst-action" onClick={() => store.runAction(toast.id)}>
            {toast.action.label}
          </button>
        ) : null}
      </div>
      <button type="button" className="tst-x" aria-label="Dismiss notification" onClick={() => store.dismiss(toast.id)}>
        <X size={15} />
      </button>
    </div>
  );
}

/** Mount once near the app root. */
export default function Toaster({ store = toastStore }) {
  const [items, setItems] = useState(() => store.list());
  useEffect(() => {
    setItems(store.list());
    return store.subscribe(setItems);
  }, [store]);
  if (!items.length || typeof document === "undefined") return null;
  return createPortal(
    <div className={modalLayerClass(document, "tst-layer")}>
      <div className="tst-stack" aria-live="polite">
        {items.map((t) => (
          <ToastCard key={t.id} toast={t} store={store} />
        ))}
      </div>
    </div>,
    document.body,
  );
}
