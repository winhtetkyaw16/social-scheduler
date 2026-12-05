// Blue-slate Date, Time and Time zone popovers (replace the browser's native pickers). Each one
// keeps the same value format as the native input it replaces: "YYYY-MM-DD", "HH:MM", IANA zone id.
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Globe, Search } from "lucide-react";
import { modalLayerClass } from "../modalLayer.js";
import { menuPlacement } from "../menuPlacement.js";
import {
  addDays,
  addMonths,
  dateKeyMove,
  flatRows,
  formatTime,
  isoDate,
  joinLocal,
  monthGrid,
  monthTitle,
  nearestSlotIndex,
  parseIsoDate,
  parseTime,
  splitLocal,
  timeSlots,
  weekStartsOn,
  weekdayLabels,
  zoneSections,
} from "./pickerModel.js";

const locale = () => (typeof navigator !== "undefined" && navigator.language) || "en-US";

/** Shared popover shell: portal, fixed placement under the trigger, outside click / scroll / Esc close. */
function usePopover(width, estHeight) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const popRef = useRef(null);
  const close = (focusButton) => {
    setOpen(false);
    if (focusButton) btnRef.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }
    const place = () => {
      const b = btnRef.current;
      if (!b) return;
      const h = popRef.current?.offsetHeight || estHeight;
      setPos(menuPlacement(b.getBoundingClientRect(), width, h, window.innerWidth, window.innerHeight, 6, 8, "left"));
    };
    place();
    const raf = requestAnimationFrame(place);
    const onScroll = (e) => {
      if (popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, width, estHeight]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (popRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [open]);
  return { open, setOpen, pos, btnRef, popRef, close };
}

function PopLayer({ pop, width, label, className = "", children, onKeyDown }) {
  if (!pop.open) return null;
  return createPortal(
    <div className={modalLayerClass(document, "pk-layer")}>
      <div
        ref={pop.popRef}
        className={`pk-pop ${className}`}
        role="dialog"
        aria-label={label}
        style={{
          width,
          left: pop.pos?.left ?? -9999,
          top: pop.pos?.top ?? -9999,
          visibility: pop.pos ? "visible" : "hidden",
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            pop.close(true);
            return;
          }
          onKeyDown?.(e);
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Trigger({ pop, label, className, children, disabled, onOpen }) {
  return (
    <button
      ref={pop.btnRef}
      type="button"
      className={`pk-trigger ${className || ""}`}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={pop.open}
      disabled={disabled}
      onClick={() => (pop.open ? pop.close(false) : (onOpen?.(), pop.setOpen(true)))}
      onKeyDown={(e) => {
        if (!pop.open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
          e.preventDefault();
          onOpen?.();
          pop.setOpen(true);
        }
      }}
    >
      {children}
    </button>
  );
}

/* ---------------------------------- Date ---------------------------------- */

export function DatePicker({ value, onChange, min = "", today: todayProp = "", label = "Date", className = "", children, disabled }) {
  const pop = usePopover(296, 340);
  const loc = locale();
  const weekStart = useMemo(() => weekStartsOn(loc), [loc]);
  const today = todayProp || min || isoDate(new Date());
  const base = parseIsoDate(value) || parseIsoDate(today) || new Date();
  const [view, setView] = useState({ year: base.getFullYear(), month: base.getMonth() });
  const [active, setActive] = useState(value || today);
  const gridRef = useRef(null);
  const onOpen = () => {
    const b = parseIsoDate(value) || parseIsoDate(today) || new Date();
    setView({ year: b.getFullYear(), month: b.getMonth() });
    setActive(value && (!min || value >= min) ? value : today);
  };
  const disabledDay = (iso) => !!min && iso < min;
  const cells = monthGrid(view.year, view.month, weekStart);
  const labels = weekdayLabels(loc, weekStart);
  const pick = (iso) => {
    if (disabledDay(iso)) return;
    onChange?.(iso);
    pop.close(true);
  };
  const placed = !!pop.pos;
  useEffect(() => {
    if (pop.open && placed) gridRef.current?.querySelector(`[data-iso="${active}"]`)?.focus({ preventScroll: true });
  }, [pop.open, placed, active, view.year, view.month]);
  const moveTo = (iso) => {
    const d = parseIsoDate(iso);
    if (!d) return;
    setActive(iso);
    if (d.getFullYear() !== view.year || d.getMonth() !== view.month) setView({ year: d.getFullYear(), month: d.getMonth() });
  };
  const onKeyDown = (e) => {
    if (!gridRef.current?.contains(document.activeElement)) return;
    const next = dateKeyMove(active, e.key);
    if (next) {
      e.preventDefault();
      moveTo(next);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(active);
    }
  };
  const tomorrow = addDays(today, 1);
  return (
    <>
      <Trigger pop={pop} label={label} className={className} disabled={disabled} onOpen={onOpen}>
        {children || (
          <>
            <CalendarDays size={16} />
            <span className="pk-shown">{value || "Pick a date"}</span>
          </>
        )}
      </Trigger>
      <PopLayer pop={pop} width={296} label={`${label}: choose a date`} className="pk-date" onKeyDown={onKeyDown}>
        <div className="pk-dhead">
          <button type="button" className="pk-nav" aria-label="Previous month" onClick={() => setView(addMonths(view.year, view.month, -1))}>
            <ChevronLeft size={16} />
          </button>
          <b aria-live="polite">{monthTitle(view.year, view.month, loc)}</b>
          <button type="button" className="pk-nav" aria-label="Next month" onClick={() => setView(addMonths(view.year, view.month, 1))}>
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="pk-dgrid" role="grid" ref={gridRef}>
          {labels.map((l, i) => (
            <span key={`h${i}`} className="pk-dow" role="columnheader">
              {l}
            </span>
          ))}
          {cells.map((c) => {
            const off = disabledDay(c.iso);
            const sel = c.iso === value;
            return (
              <button
                key={c.iso}
                type="button"
                role="gridcell"
                data-iso={c.iso}
                tabIndex={c.iso === active ? 0 : -1}
                aria-selected={sel}
                aria-current={c.iso === today ? "date" : undefined}
                aria-disabled={off || undefined}
                aria-label={parseIsoDate(c.iso).toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                className={`pk-day${c.inMonth ? "" : " out"}${off ? " off" : ""}${sel ? " sel" : ""}${c.iso === today ? " today" : ""}`}
                onClick={() => pick(c.iso)}
              >
                {c.day}
              </button>
            );
          })}
        </div>
        <div className="pk-foot">
          <button type="button" className="pk-quick" onClick={() => pick(today)}>
            Today
          </button>
          <button type="button" className="pk-quick" onClick={() => pick(tomorrow)}>
            Tomorrow
          </button>
        </div>
      </PopLayer>
    </>
  );
}

/* ---------------------------------- Time ---------------------------------- */

const SLOTS = timeSlots(15);

export function TimePicker({ value, onChange, postingTimes = [], label = "Time", className = "", children, disabled }) {
  const pop = usePopover(232, 360);
  const loc = locale();
  const [text, setText] = useState("");
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(nearestSlotIndex(SLOTS, value));
  const [bad, setBad] = useState(false);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const onOpen = () => {
    setText(value ? formatTime(value, loc) : "");
    setTyped(false);
    setBad(false);
    setActive(nearestSlotIndex(SLOTS, value));
  };
  const placed = !!pop.pos;
  useEffect(() => {
    if (!pop.open || !placed) return;
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
    const el = listRef.current?.querySelector(`[data-i="${nearestSlotIndex(SLOTS, value)}"]`);
    if (el && listRef.current) {
      const list = listRef.current;
      list.scrollTop = el.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop - list.clientHeight / 2 + el.offsetHeight / 2;
    }
  }, [pop.open, placed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pop.open) return;
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, pop.open]);
  const pick = (hhmm) => {
    onChange?.(hhmm);
    pop.close(true);
  };
  const commitText = () => {
    const parsed = parseTime(text);
    if (parsed) pick(parsed);
    else setBad(true);
  };
  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setTyped(false);
      setActive((i) => Math.min(SLOTS.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter") {
      if (e.target.closest?.(".pk-chip, .pk-slot")) return; // the button's own click handles it
      e.preventDefault();
      if (typed && text.trim()) commitText();
      else pick(SLOTS[active]);
    }
  };
  return (
    <>
      <Trigger pop={pop} label={label} className={className} disabled={disabled} onOpen={onOpen}>
        {children || (
          <>
            <Clock3 size={16} />
            <span className="pk-shown">{value ? formatTime(value, loc) : "Pick a time"}</span>
          </>
        )}
      </Trigger>
      <PopLayer pop={pop} width={232} label={`${label}: choose a time`} className="pk-time" onKeyDown={onKeyDown}>
        <div className={`pk-tinput${bad ? " bad" : ""}`}>
          <Clock3 size={14} />
          <input
            ref={inputRef}
            value={text}
            placeholder="Type a time, e.g. 10:46 pm"
            aria-label="Type a time"
            aria-invalid={bad || undefined}
            aria-controls={listId}
            aria-activedescendant={!typed ? `${listId}-${active}` : undefined}
            onChange={(e) => {
              setText(e.target.value);
              setTyped(true);
              setBad(false);
              const parsed = parseTime(e.target.value);
              if (parsed) setActive(nearestSlotIndex(SLOTS, parsed));
            }}
          />
        </div>
        {bad && <div className="pk-hint">Try a time like 9:30 am or 21:30.</div>}
        {postingTimes.length > 0 && (
          <div className="pk-chips" data-bs="posting-times">
            <span className="pk-cap">Your posting times</span>
            <div className="pk-chiprow">
              {postingTimes.map((t) => (
                <button key={t} type="button" className={`pk-chip${t === value ? " sel" : ""}`} onClick={() => pick(t)}>
                  {formatTime(t, loc)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="pk-tlist" role="listbox" id={listId} ref={listRef} aria-label="Times">
          {SLOTS.map((s, i) => (
            <button
              key={s}
              id={`${listId}-${i}`}
              type="button"
              role="option"
              tabIndex={-1}
              data-i={i}
              aria-selected={s === value}
              className={`pk-slot${s === value ? " sel" : ""}${i === active ? " act" : ""}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(s)}
            >
              {formatTime(s, loc)}
            </button>
          ))}
        </div>
      </PopLayer>
    </>
  );
}

/* -------------------------------- Time zone ------------------------------- */

export function TimeZonePicker({ value, onChange, zones = [], label = "Time zone", className = "", children, disabled, display }) {
  const pop = usePopover(320, 380);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const browser = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      return "";
    }
  }, []);
  const sections = useMemo(
    () => (pop.open ? zoneSections(zones, { current: value, browser, query }) : []),
    [pop.open, zones, value, browser, query],
  );
  const rows = useMemo(() => flatRows(sections), [sections]);
  const onOpen = () => {
    setQuery("");
    setActive(0);
  };
  useEffect(() => setActive(0), [query]);
  const placed = !!pop.pos;
  useEffect(() => {
    if (pop.open && placed) inputRef.current?.focus({ preventScroll: true });
  }, [pop.open, placed]);
  useEffect(() => {
    if (!pop.open) return;
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, pop.open, rows.length]);
  const pick = (tz) => {
    if (tz && tz !== value) onChange?.(tz);
    pop.close(true);
  };
  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.min(rows.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Home" && e.target !== inputRef.current) {
      setActive(0);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (rows[active]) pick(rows[active].tz);
    }
  };
  let i = -1;
  return (
    <>
      <Trigger pop={pop} label={label} className={className} disabled={disabled} onOpen={onOpen}>
        {children || (
          <>
            <Globe size={16} />
            <span className="pk-shown">{display || value}</span>
          </>
        )}
      </Trigger>
      <PopLayer pop={pop} width={320} label={`${label}: choose a time zone`} className="pk-tz" onKeyDown={onKeyDown}>
        <div className="pk-tinput">
          <Search size={14} />
          <input
            ref={inputRef}
            value={query}
            placeholder="Search city or UTC offset"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={rows[active] ? `${listId}-${active}` : undefined}
            aria-label="Search time zones"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="pk-zlist" role="listbox" id={listId} ref={listRef} aria-label="Time zones">
          {rows.length === 0 && <div className="pk-empty">No time zones match “{query}”.</div>}
          {sections.map((s) => (
            <div key={s.title} role="group" aria-label={s.title}>
              <div className="pk-cap pk-sec">{s.title}</div>
              {s.rows.map((r) => {
                i += 1;
                const n = i;
                return (
                  <button
                    key={`${s.title}-${r.tz}`}
                    id={`${listId}-${n}`}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    data-i={n}
                    aria-selected={r.tz === value}
                    title={r.tz}
                    className={`pk-zone${r.tz === value ? " sel" : ""}${n === active ? " act" : ""}`}
                    onMouseEnter={() => setActive(n)}
                    onClick={() => pick(r.tz)}
                  >
                    <span className="pk-city">{r.city}</span>
                    <span className="pk-off">{r.offset}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </PopLayer>
    </>
  );
}

/* ---------------------- Date + time (datetime-local) ---------------------- */

/** Replacement for <input type="datetime-local">: value/onChange use the same "YYYY-MM-DDTHH:MM" string. */
export function DateTimeFields({ value, onChange, min = "", label = "Date and time", postingTimes = [] }) {
  const { date, time } = splitLocal(value);
  const loc = locale();
  const dateText = date
    ? parseIsoDate(date).toLocaleDateString(loc, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : "Pick a date";
  return (
    <div className="pk-dt" role="group" aria-label={label}>
      <DatePicker value={date} min={min} label={`${label}: date`} className="pk-field" onChange={(d) => onChange?.(joinLocal(d, time))}>
        <CalendarDays size={15} />
        <span className="pk-shown">{dateText}</span>
      </DatePicker>
      <TimePicker
        value={time}
        postingTimes={postingTimes}
        label={`${label}: time`}
        className="pk-field"
        onChange={(t) => onChange?.(joinLocal(date || isoDate(new Date()), t))}
      >
        <Clock3 size={15} />
        <span className="pk-shown">{time ? formatTime(time, loc) : "Pick a time"}</span>
      </TimePicker>
    </div>
  );
}
