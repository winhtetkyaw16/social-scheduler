// Create post: the Scheduling card (Date | Time | Time zone, or the next queue slot) and the
// Schedule split button in the page header (Schedule / Post now / Add to queue / Send for approval).
import React, { useEffect, useRef, useState } from "react";
import { Clock3, ChevronDown, LoaderCircle, Zap, CalendarDays, Globe, Lightbulb, Send, ListPlus, CalendarClock } from "lucide-react";

export const PUBLISH_MODES = [
  { id: "schedule", label: "Schedule", cta: "Schedule post" },
  { id: "queue", label: "Queue", cta: "Add to queue" },
  { id: "now", label: "Now", cta: "Post now" },
];

/** Segmented Schedule | Queue | Now control (radiogroup with roving tabindex + arrow keys). */
export function PublishModeControl({ mode, onChange, disabled }) {
  const refs = useRef([]);
  const idx = Math.max(
    0,
    PUBLISH_MODES.findIndex((m) => m.id === mode),
  );
  function onKeyDown(e) {
    const step = ["ArrowRight", "ArrowDown"].includes(e.key)
      ? 1
      : ["ArrowLeft", "ArrowUp"].includes(e.key)
        ? -1
        : 0;
    let next = null;
    if (step) next = (idx + step + PUBLISH_MODES.length) % PUBLISH_MODES.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = PUBLISH_MODES.length - 1;
    if (next === null) return;
    e.preventDefault();
    onChange(PUBLISH_MODES[next].id);
    refs.current[next]?.focus();
  }
  return (
    <div className="c2-pseg" role="radiogroup" aria-label="When to publish" onKeyDown={onKeyDown}>
      {PUBLISH_MODES.map((m, i) => (
        <button
          key={m.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={mode === m.id}
          tabIndex={mode === m.id ? 0 : -1}
          disabled={disabled}
          className={mode === m.id ? "on" : ""}
          onClick={() => onChange(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

function formatSlot(iso, timeZone) {
  const date = new Date(iso);
  const opts = { timeZone: timeZone || undefined };
  try {
    return `${date.toLocaleDateString(undefined, { ...opts, weekday: "short", month: "short", day: "numeric" })} · ${date.toLocaleTimeString(undefined, { ...opts, hour: "numeric", minute: "2-digit" })}`;
  } catch {
    return date.toLocaleString();
  }
}

/** Earliest free queue slot across the selected channels, via GET /publish/queue/next (same slot service /queue/allocate uses). */
export function useNextQueueSlot({ request, accounts, timeZone, enabled }) {
  const [state, setState] = useState({ loading: false, slot: null, none: false });
  const key = accounts
    .map((a) => a.id)
    .sort()
    .join(",");
  useEffect(() => {
    if (!enabled || !request || !accounts.length) {
      setState({ loading: false, slot: null, none: false });
      return undefined;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    const tz = encodeURIComponent(timeZone || "UTC");
    Promise.allSettled(
      accounts.map((a) =>
        request(
          `/publish/queue/next?connected_account_id=${encodeURIComponent(a.id)}&timezone=${tz}`,
        ),
      ),
    ).then((results) => {
      if (!alive) return;
      const ok = results
        .filter((r) => r.status === "fulfilled" && r.value?.scheduled_at)
        .map((r) => r.value);
      // Every selected channel needs a slot, otherwise allocate would fail on submit.
      if (ok.length < accounts.length) {
        setState({ loading: false, slot: null, none: true });
        return;
      }
      const earliest = ok.reduce((a, b) =>
        new Date(b.scheduled_at) < new Date(a.scheduled_at) ? b : a,
      );
      setState({ loading: false, slot: earliest, none: false });
    });
    return () => {
      alive = false;
    };
  }, [enabled, request, key, timeZone]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

export function zoneName(timeZone) {
  const city = String(timeZone || "UTC").split("/").pop().replaceAll("_", " ");
  let offset = "";
  try {
    offset =
      new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" })
        .formatToParts(new Date())
        .find((p) => p.type === "timeZoneName")?.value || "";
  } catch {
    offset = "";
  }
  offset = offset.replace(/^GMT/, "UTC");
  if (offset === "UTC") offset = "UTC+0";
  return offset ? `${city} (${offset})` : city;
}

const MENU = [
  { id: "schedule", label: "Schedule", hint: "Pick a date and time", Icon: CalendarClock },
  { id: "now", label: "Post now", hint: "Goes out right away", Icon: Zap },
  { id: "queue", label: "Add to queue", hint: "Next free posting time", Icon: ListPlus },
  { id: "approval", label: "Send for approval", hint: "A teammate checks it first", Icon: Send },
];

/** Primary split button in the Create post header. "Send for approval" is an action, the rest set the mode. */
export function ScheduleButton({ mode, setMode, busy, blocked, blockHint, noSlots, onSubmit, onApproval }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const cta = PUBLISH_MODES.find((m) => m.id === mode)?.cta || "Schedule post";
  const disabled = busy || blocked || (mode === "queue" && noSlots);
  return (
    <div className="sb-split" ref={wrap}>
      <button
        type="button"
        className="btn btn-primary sb-main"
        disabled={disabled}
        aria-disabled={disabled}
        title={blocked ? blockHint : mode === "queue" && noSlots ? "Set your posting times first" : undefined}
        onClick={() => !disabled && onSubmit(mode)}
      >
        {busy ? <LoaderCircle size={15} className="animate-spin" /> : mode === "now" ? <Zap size={15} /> : mode === "queue" ? <ListPlus size={15} /> : <CalendarDays size={15} />}
        {cta}
      </button>
      <button
        type="button"
        className="btn btn-primary sb-caret"
        aria-label="More ways to post"
        aria-haspopup="menu"
        aria-expanded={open}
        data-bs="schedule-menu"
        disabled={busy}
        onClick={() => setOpen((o) => !o)}
      >
        <ChevronDown size={15} />
      </button>
      {open ? (
        <div className="sb-menu" role="menu">
          {MENU.map(({ id, label, hint, Icon }) => (
            <button
              type="button"
              role={id === "approval" ? "menuitem" : "menuitemradio"}
              aria-checked={id === "approval" ? undefined : mode === id}
              key={id}
              className={mode === id ? "on" : ""}
              onClick={() => {
                setOpen(false);
                if (id === "approval") onApproval();
                else setMode(id);
              }}
            >
              <Icon size={16} />
              <span className="sb-t">
                <b>{label}</b>
                <span>{hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** "Best time" suggestion for the chip: next date for a weekday (Mon=0) and hour, at least an hour out. */
export function nextBestSlot(day, hour, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, 0, 0, 0);
  const today = (now.getDay() + 6) % 7;
  let add = (day - today + 7) % 7;
  d.setDate(d.getDate() + add);
  if (d.getTime() < now.getTime() + 60 * 60 * 1000) d.setDate(d.getDate() + 7);
  const pad = (n) => String(n).padStart(2, "0");
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(hour)}:00` };
}

function dateText(value) {
  const d = value ? new Date(`${value}T12:00:00`) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "long", year: "numeric" })
    : "Pick a date";
}
function timeText(value) {
  const d = value ? new Date(`2000-01-01T${value}`) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "Pick a time";
}
function openPicker(e) {
  try {
    e.currentTarget.showPicker?.();
  } catch {
    /* some browsers only open the picker from their own control */
  }
}

export default function PublishBar(props) {
  const {
    mode,
    date,
    setDate,
    time,
    setTime,
    timeZone,
    setTimeZone,
    timezones,
    minDate,
    selectedAccounts,
    onSetupQueue,
    queue: q = { loading: false, slot: null, none: false },
    bestTime = null,
    blocked = false,
    blockHint = "Fix the errors above to post",
  } = props;
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const hourText = (h) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: "numeric" }).replace(/\s?(AM|PM)/i, "");
  const ampm = (h) => (h < 12 ? "AM" : "PM");
  const best = bestTime
    ? {
        label: `${DAYS[bestTime.day]} ${hourText(bestTime.hour)}–${hourText(bestTime.hour + 2)} ${ampm(bestTime.hour + 2)}`,
        lift: bestTime.lift > 0 ? `+${Math.round(bestTime.lift * 100)}% engagement` : "",
      }
    : null;

  return (
    <div className={`card c2-sched${blocked ? " fix-first" : ""}`}>
      <div className="bs-ch">
        <h2>Scheduling</h2>
        {mode === "schedule" && best ? (
          <button
            type="button"
            className="c2-best"
            title="Based on how your published posts did"
            onClick={() => {
              const next = nextBestSlot(bestTime.day, bestTime.hour);
              setDate(next.date);
              setTime(next.time);
            }}
          >
            <Lightbulb size={14} />
            Best time · {best.label}
            {best.lift ? <b>{best.lift}</b> : null}
          </button>
        ) : null}
      </div>
      {mode === "schedule" ? (
        <div className="c2-sgrid">
          <label className="c2-field">
            <span>Date</span>
            <span className="c2-input">
              <CalendarDays size={16} />
              <span className="c2-shown">{dateText(date)}</span>
              <input
                type="date"
                className="c2-native"
                min={minDate}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                onClick={openPicker}
                aria-label="Date"
              />
            </span>
          </label>
          <label className="c2-field">
            <span>Time</span>
            <span className="c2-input">
              <Clock3 size={16} />
              <span className="c2-shown">{timeText(time)}</span>
              <input
                type="time"
                className="c2-native"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                onClick={openPicker}
                aria-label="Time"
              />
            </span>
          </label>
          <label className="c2-field">
            <span>Time zone</span>
            <span className="c2-input">
              <Globe size={16} />
              <select value={timeZone} onChange={(e) => setTimeZone(e.target.value)} aria-label="Time zone">
                {!timezones.includes(timeZone) && <option value={timeZone}>{zoneName(timeZone)}</option>}
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {zoneName(tz)}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="c2-caret" />
            </span>
          </label>
        </div>
      ) : (
        <div className="c2-sinfo" aria-live="polite">
          {mode === "queue" ? (
            <>
              <Clock3 size={16} />
              {!selectedAccounts.length ? (
                "Pick a channel to see the next posting time"
              ) : q.loading && !q.slot ? (
                "Finding the next posting time…"
              ) : q.none ? (
                <>
                  You haven’t set posting times for every channel yet.{" "}
                  <button type="button" className="bs-link" onClick={onSetupQueue}>
                    Set posting times
                  </button>
                </>
              ) : q.slot ? (
                <>
                  Goes out at the next posting time: <b>{formatSlot(q.slot.scheduled_at, timeZone)}</b>
                </>
              ) : (
                "Goes out at the next posting time"
              )}
            </>
          ) : (
            <>
              <Zap size={16} />
              Goes out as soon as you click Post now.
            </>
          )}
        </div>
      )}
      {blocked && (
        <p className="c2-fixhint sm muted" role="status">
          {blockHint}
        </p>
      )}
    </div>
  );
}
