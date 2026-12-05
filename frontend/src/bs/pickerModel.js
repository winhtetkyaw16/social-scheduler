// Pure helpers for the blue-slate Date, Time and Time zone popovers (fix13). They only read and
// write the same strings the native inputs used: date "YYYY-MM-DD", time "HH:MM" (24h) and an
// IANA zone id, so scheduled_at and time zone handling stay exactly as before.

const pad = (n) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" for a local Date. */
export function isoDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parse "YYYY-MM-DD" to a local Date at noon (safe from DST edges), or null. */
export function parseIsoDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

export function addDays(value, n) {
  const d = parseIsoDate(value);
  if (!d) return value;
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

export function addMonths(year, month, n) {
  const d = new Date(year, month + n, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

const SUNDAY_REGIONS = new Set([
  "US", "CA", "MX", "BR", "JP", "KR", "TW", "HK", "MO", "PH", "IL", "SA", "ZA", "IN", "TH",
  "AR", "CO", "PE", "VE", "GT", "HN", "NI", "PA", "PR", "DO", "SV", "BZ", "JM", "KE", "ET",
  "ZW", "BW", "PK", "BD", "NP", "ID", "KH", "LA", "MM", "AU",
]);

/** First day of the week for a locale: 0 = Sunday, 1 = Monday (Saturday-first locales use Monday). */
export function weekStartsOn(locale) {
  try {
    const loc = new Intl.Locale(locale || "en-US");
    const info = typeof loc.getWeekInfo === "function" ? loc.getWeekInfo() : loc.weekInfo;
    if (info && info.firstDay) return info.firstDay === 7 ? 0 : 1;
    const region = loc.maximize?.().region || loc.region || "";
    return SUNDAY_REGIONS.has(region) ? 0 : 1;
  } catch {
    return 1;
  }
}

/** Six-week grid for a month. Each cell: { iso, day, inMonth }. */
export function monthGrid(year, month, weekStart = 1) {
  const first = new Date(year, month, 1, 12);
  const lead = (first.getDay() - weekStart + 7) % 7;
  const start = new Date(year, month, 1 - lead, 12);
  const cells = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12);
    cells.push({ iso: isoDate(d), day: d.getDate(), inMonth: d.getMonth() === month });
  }
  return cells;
}

/** Weekday short names in grid order for a locale. */
export function weekdayLabels(locale, weekStart = 1) {
  const out = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(2024, 0, 7 + weekStart + i, 12); // 2024-01-07 is a Sunday
    out.push(d.toLocaleDateString(locale, { weekday: "short" }).slice(0, 2));
  }
  return out;
}

export function monthTitle(year, month, locale) {
  return new Date(year, month, 1, 12).toLocaleDateString(locale, { month: "long", year: "numeric" });
}

/** Keyboard move inside the date grid. Returns the new iso date or null when the key isn't a move. */
export function dateKeyMove(value, key) {
  const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (key in steps) return addDays(value, steps[key]);
  const d = parseIsoDate(value);
  if (!d) return null;
  if (key === "PageUp" || key === "PageDown") {
    const day = d.getDate();
    const t = new Date(d.getFullYear(), d.getMonth() + (key === "PageUp" ? -1 : 1), 1, 12);
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    t.setDate(Math.min(day, last));
    return isoDate(t);
  }
  return null;
}

/** 15-minute slots for a day as "HH:MM". */
export function timeSlots(step = 15) {
  const out = [];
  for (let m = 0; m < 24 * 60; m += step) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  return out;
}

/** Parse a typed time ("10:46 pm", "10:46pm", "22:46", "9", "9pm", "930", "9.30 am", "noon") to "HH:MM", or null. */
export function parseTime(text) {
  const s = String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return null;
  if (s === "noon") return "12:00";
  if (s === "midnight") return "00:00";
  const m = /^(\d{1,2})(?:[:.h ]?(\d{2}))?\s*(a|p|am|pm|a\.m\.|p\.m\.)?$/.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] == null ? 0 : Number(m[2]);
  const mer = m[3] ? m[3][0] : "";
  if (min > 59) return null;
  if (mer) {
    if (h < 1 || h > 12) return null;
    if (mer === "a") h = h === 12 ? 0 : h;
    else h = h === 12 ? 12 : h + 12;
  } else if (h > 23) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** "HH:MM" to "9:15 AM" style text for a locale. */
export function formatTime(value, locale) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(value || ""));
  if (!m) return "";
  return new Date(2000, 0, 1, Number(m[1]), Number(m[2])).toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Index of the slot to highlight/scroll to: the exact slot, else the next one after the value, else 9:00 AM. */
export function nearestSlotIndex(slots, value) {
  const exact = slots.indexOf(value);
  if (exact >= 0) return exact;
  if (/^\d{2}:\d{2}$/.test(String(value || ""))) {
    const next = slots.findIndex((s) => s > value);
    return next >= 0 ? next : slots.length - 1;
  }
  const nine = slots.indexOf("09:00");
  return nine >= 0 ? nine : 0;
}

/** Unique sorted "HH:MM" posting times for one weekday (0 = Monday, like the queue slots). */
export function postingTimesFor(slots, weekday, platforms = []) {
  const want = new Set((platforms || []).map((p) => String(p).toLowerCase()));
  const times = (Array.isArray(slots) ? slots : [])
    .filter((s) => s && s.weekday === weekday && (!want.size || want.has(String(s.platform).toLowerCase())))
    .map((s) => String(s.time_local || "").slice(0, 5))
    .filter((t) => /^\d{2}:\d{2}$/.test(t));
  return [...new Set(times)].sort();
}

/** Monday-based weekday (0..6) for "YYYY-MM-DD". */
export function mondayWeekday(value) {
  const d = parseIsoDate(value);
  return d ? (d.getDay() + 6) % 7 : null;
}

/** Offset of a zone from UTC in minutes at `at`. */
export function zoneOffsetMinutes(timeZone, at = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(at);
    const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const asUtc = Date.UTC(+v.year, +v.month - 1, +v.day, +v.hour % 24, +v.minute, +v.second);
    return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
  } catch {
    return 0;
  }
}

/** "UTC+7", "UTC+5:30", "UTC-3", "UTC+0". */
export function offsetLabel(minutes) {
  const sign = minutes < 0 ? "-" : "+";
  const a = Math.abs(minutes);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return `UTC${sign}${h}${m ? `:${pad(m)}` : ""}`;
}

export function zoneCity(timeZone) {
  return String(timeZone || "UTC").split("/").pop().replaceAll("_", " ");
}

const REGION_NAMES = {
  Africa: "Africa",
  America: "Americas",
  Antarctica: "Antarctica",
  Arctic: "Arctic",
  Asia: "Asia",
  Atlantic: "Atlantic",
  Australia: "Australia",
  Europe: "Europe",
  Indian: "Indian Ocean",
  Pacific: "Pacific",
};
export function zoneRegion(timeZone) {
  const first = String(timeZone || "").split("/")[0];
  return REGION_NAMES[first] || "Other";
}

/** Rows for the time zone list: Suggested first (current + browser zone), then every zone grouped by region. */
export function zoneSections(zones, { current = "", browser = "", query = "", at = new Date() } = {}) {
  const all = [...new Set([...(zones || []), current, browser].filter(Boolean))];
  const row = (tz) => {
    const off = zoneOffsetMinutes(tz, at);
    return { tz, city: zoneCity(tz), offset: offsetLabel(off), minutes: off, region: zoneRegion(tz) };
  };
  const q = String(query || "").trim().toLowerCase();
  const offQ = /^(utc|gmt)?\s*[+-]?\d/.test(q) ? q.replace(/^(utc|gmt)\s*/, "") : "";
  const offsetHit = (r) => {
    if (!offQ) return false;
    const o = r.offset.slice(3); // "+7", "+5:30", "-3"
    return o === offQ || o.startsWith(offQ) || (!/^[+-]/.test(offQ) && o.slice(1).startsWith(offQ));
  };
  const hit = (r) =>
    !q ||
    r.city.toLowerCase().includes(q) ||
    r.tz.toLowerCase().replaceAll("_", " ").includes(q) ||
    r.region.toLowerCase().includes(q) ||
    offsetHit(r);
  const rows = all.map(row).filter(hit);
  const sections = [];
  if (!q) {
    const sug = [...new Set([current, browser].filter(Boolean))].map(row);
    if (sug.length) sections.push({ title: "Suggested", rows: sug });
  }
  const byRegion = new Map();
  for (const r of rows) {
    if (!byRegion.has(r.region)) byRegion.set(r.region, []);
    byRegion.get(r.region).push(r);
  }
  const order = [...Object.values(REGION_NAMES), "Other"];
  for (const name of order) {
    const list = byRegion.get(name);
    if (list?.length) {
      list.sort((a, b) => a.city.localeCompare(b.city) || a.tz.localeCompare(b.tz));
      sections.push({ title: name, rows: list });
    }
  }
  return sections;
}

/** Flat list of rows in display order (for arrow-key movement). */
export function flatRows(sections) {
  return sections.flatMap((s) => s.rows.map((r) => ({ ...r, section: s.title })));
}

/** Split "YYYY-MM-DDTHH:MM" into its parts and join them back (for the datetime-local replacements). */
export function splitLocal(value) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(value || ""));
  return m ? { date: m[1], time: m[2] } : { date: "", time: "" };
}
export function joinLocal(date, time) {
  return date ? `${date}T${time || "09:00"}` : "";
}
