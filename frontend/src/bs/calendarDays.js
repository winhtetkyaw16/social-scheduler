// Past / today / future rules for Calendar clicks and drops (fix17-calendar). Pure, so node --test
// can cover it. "Today" and "now" are read in the workspace time zone (the browser's zone by default).

export function defaultZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** { key: "YYYY-MM-DD", hour } for `now` in `timeZone`. */
export function zonedNow(now = new Date(), timeZone = defaultZone()) {
  const parts = {};
  for (const p of new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now)))
    parts[p.type] = p.value;
  return { key: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24 };
}

/** Calendar cell key ("YYYY-MM-DD") for a local Date, the same way the grid builds it. */
export function cellKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** True for a day before today. Today and later can still take a new or moved post. */
export function isPastDayKey(key, now = new Date(), timeZone = defaultZone()) {
  return String(key) < zonedNow(now, timeZone).key;
}

/** Week view: a slot is past once its hour has ended (the current hour can still take a post). */
export function isPastSlot(key, hour, now = new Date(), timeZone = defaultZone()) {
  const z = zonedNow(now, timeZone);
  if (String(key) !== z.key) return String(key) < z.key;
  return Number(hour) < z.hour;
}

export function createTitle(key, past) {
  return past ? undefined : `Create post on ${key}`;
}
