// One toast store for the whole app (fix14). Pure apart from the timers, which are injectable so
// node --test can drive them. Success/info hide after 4s, errors after 7s; hover/focus pauses;
// X or an action click closes; at most 3 on screen (the oldest goes first).

export const TOAST_DURATION = { success: 4000, info: 4000, error: 7000 };
export const MAX_TOASTS = 3;

const ERROR_TITLE = /^(couldn[’']?t|could not|can[’']?t|cannot|unable|failed|something went wrong)/i;

/** success | error | info. Explicit kind wins; otherwise "Couldn't …"-style titles are errors. */
export function toastKind(t = {}) {
  const k = String(t.kind || "").toLowerCase();
  if (k === "success" || k === "info" || k === "error") return k;
  if (k === "warning" || k === "danger") return "error";
  return ERROR_TITLE.test(String(t.title || "").trim()) ? "error" : "info";
}

export function createToastStore({
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (h) => globalThis.clearTimeout(h),
  now = () => Date.now(),
  max = MAX_TOASTS,
} = {}) {
  let items = [];
  let seq = 0;
  const timers = new Map();
  const listeners = new Set();
  const emit = () => {
    const snap = items.slice();
    listeners.forEach((fn) => fn(snap));
  };
  const stop = (id) => {
    if (timers.has(id)) {
      clearTimer(timers.get(id));
      timers.delete(id);
    }
  };
  const start = (t) => {
    stop(t.id);
    if (!(t.remaining > 0) || t.paused) return;
    t.startedAt = now();
    timers.set(
      t.id,
      setTimer(() => api.dismiss(t.id), t.remaining),
    );
  };
  const api = {
    show(input = {}) {
      const kind = toastKind(input);
      const title = String(input.title || "").trim();
      const message = String(input.message || "").trim();
      // A toast with an action (Try again, Undo) gets the longer error time so there's time to use it.
      const base = input.action ? Math.max(TOAST_DURATION[kind], TOAST_DURATION.error) : TOAST_DURATION[kind];
      const duration = Number.isFinite(input.duration) ? input.duration : base;
      // Same toast again: refresh it instead of stacking a copy.
      const same = items.find((t) => t.kind === kind && t.title === title && t.message === message);
      if (same) {
        same.action = input.action || null;
        same.remaining = duration;
        same.duration = duration;
        same.paused = false;
        start(same);
        emit();
        return same.id;
      }
      seq += 1;
      const t = { id: `t${seq}`, kind, title, message, action: input.action || null, duration, remaining: duration, paused: false, startedAt: 0 };
      items = [...items, t];
      while (items.length > max) {
        const old = items[0];
        stop(old.id);
        items = items.slice(1);
      }
      start(t);
      emit();
      return t.id;
    },
    dismiss(id) {
      const had = items.some((t) => t.id === id);
      stop(id);
      items = items.filter((t) => t.id !== id);
      if (had) emit();
    },
    pause(id) {
      const t = items.find((x) => x.id === id);
      if (!t || t.paused) return;
      if (timers.has(id)) t.remaining = Math.max(0, t.remaining - (now() - t.startedAt));
      stop(id);
      t.paused = true;
    },
    resume(id) {
      const t = items.find((x) => x.id === id);
      if (!t || !t.paused) return;
      t.paused = false;
      if (t.remaining <= 0) t.remaining = 1000;
      start(t);
    },
    runAction(id) {
      const t = items.find((x) => x.id === id);
      if (!t) return;
      api.dismiss(id);
      t.action?.onClick?.();
    },
    clear() {
      items.forEach((t) => stop(t.id));
      items = [];
      emit();
    },
    list: () => items.slice(),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return api;
}

/** The app-wide store used by <Toaster/>. */
export const toastStore = createToastStore();
export const showToast = (t) => toastStore.show(t);
