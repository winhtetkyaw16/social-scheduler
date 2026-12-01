import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isoDate,
  parseIsoDate,
  addDays,
  addMonths,
  weekStartsOn,
  monthGrid,
  dateKeyMove,
  timeSlots,
  parseTime,
  formatTime,
  nearestSlotIndex,
  postingTimesFor,
  mondayWeekday,
  zoneOffsetMinutes,
  offsetLabel,
  zoneCity,
  zoneRegion,
  zoneSections,
  flatRows,
  splitLocal,
  joinLocal,
} from "./bs/pickerModel.js";

test("iso date helpers round-trip and roll over months and years", () => {
  assert.equal(isoDate(parseIsoDate("2026-12-01")), "2026-12-01");
  assert.equal(parseIsoDate("2026-02-30"), null);
  assert.equal(parseIsoDate("nope"), null);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.deepEqual(addMonths(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepEqual(addMonths(2026, 0, -1), { year: 2025, month: 11 });
});

test("week start follows the locale", () => {
  assert.equal(weekStartsOn("en-US"), 0);
  assert.equal(weekStartsOn("en-GB"), 1);
  assert.equal(weekStartsOn("de-DE"), 1);
  assert.equal(weekStartsOn("not a locale!!"), 1);
});

test("month grid starts on the right weekday and has 6 weeks", () => {
  const mon = monthGrid(2026, 11, 1); // December 2026 starts on a Tuesday
  assert.equal(mon.length, 42);
  assert.equal(mon[0].iso, "2026-11-30");
  assert.equal(mon[1].iso, "2026-12-01");
  assert.equal(mon[1].inMonth, true);
  const sun = monthGrid(2026, 11, 0);
  assert.equal(sun[0].iso, "2026-11-29");
  assert.equal(sun[2].iso, "2026-12-01");
});

test("date grid keys move by day, week and month", () => {
  assert.equal(dateKeyMove("2026-12-01", "ArrowRight"), "2026-12-02");
  assert.equal(dateKeyMove("2026-12-01", "ArrowLeft"), "2026-11-30");
  assert.equal(dateKeyMove("2026-12-01", "ArrowDown"), "2026-12-08");
  assert.equal(dateKeyMove("2026-12-01", "ArrowUp"), "2026-11-24");
  assert.equal(dateKeyMove("2027-01-31", "PageDown"), "2027-02-28");
  assert.equal(dateKeyMove("2026-12-15", "PageUp"), "2026-11-15");
  assert.equal(dateKeyMove("2026-12-15", "x"), null);
});

test("time slots are every 15 minutes", () => {
  const s = timeSlots(15);
  assert.equal(s.length, 96);
  assert.equal(s[0], "00:00");
  assert.equal(s[37], "09:15");
  assert.equal(s[95], "23:45");
});

test("typed times parse to HH:MM", () => {
  const cases = {
    "10:46 pm": "22:46",
    "10:46pm": "22:46",
    "10:46 PM": "22:46",
    "22:46": "22:46",
    "9": "09:00",
    "9pm": "21:00",
    "9 am": "09:00",
    "12 am": "00:00",
    "12:30 pm": "12:30",
    "930": "09:30",
    "9.30 am": "09:30",
    "0:05": "00:05",
    noon: "12:00",
  };
  for (const [input, want] of Object.entries(cases)) assert.equal(parseTime(input), want, input);
  for (const bad of ["", "25:00", "13 pm", "10:75", "soon", "0 am"]) assert.equal(parseTime(bad), null, bad);
});

test("time labels and nearest slot", () => {
  assert.match(formatTime("21:30", "en-US"), /^9:30\sPM$/);
  assert.equal(formatTime("bad", "en-US"), "");
  const s = timeSlots(15);
  assert.equal(s[nearestSlotIndex(s, "10:45")], "10:45");
  assert.equal(s[nearestSlotIndex(s, "10:46")], "11:00");
  assert.equal(s[nearestSlotIndex(s, "")], "09:00");
  assert.equal(s[nearestSlotIndex(s, "23:59")], "23:45");
});

test("posting times are the saved slots for that weekday and channel", () => {
  const slots = [
    { platform: "instagram", weekday: 1, time_local: "09:00" },
    { platform: "instagram", weekday: 1, time_local: "17:00" },
    { platform: "facebook", weekday: 1, time_local: "12:30" },
    { platform: "facebook", weekday: 1, time_local: "09:00" },
    { platform: "facebook", weekday: 2, time_local: "08:00" },
  ];
  assert.equal(mondayWeekday("2026-12-01"), 1); // Tuesday
  assert.deepEqual(postingTimesFor(slots, 1, ["instagram"]), ["09:00", "17:00"]);
  assert.deepEqual(postingTimesFor(slots, 1, []), ["09:00", "12:30", "17:00"]);
  assert.deepEqual(postingTimesFor(slots, 3, []), []);
  assert.deepEqual(postingTimesFor(null, 1, []), []);
});

test("zone offsets and labels", () => {
  const at = new Date("2026-12-01T00:00:00Z");
  assert.equal(zoneOffsetMinutes("Asia/Bangkok", at), 420);
  assert.equal(zoneOffsetMinutes("Asia/Kolkata", at), 330);
  assert.equal(zoneOffsetMinutes("America/New_York", at), -300);
  assert.equal(zoneOffsetMinutes("UTC", at), 0);
  assert.equal(offsetLabel(420), "UTC+7");
  assert.equal(offsetLabel(330), "UTC+5:30");
  assert.equal(offsetLabel(-300), "UTC-5");
  assert.equal(offsetLabel(0), "UTC+0");
  assert.equal(zoneCity("America/Argentina/Buenos_Aires"), "Buenos Aires");
  assert.equal(zoneRegion("America/New_York"), "Americas");
  assert.equal(zoneRegion("UTC"), "Other");
});

test("time zone list: Suggested first, then grouped by region, searchable", () => {
  const zones = ["Europe/London", "Asia/Tokyo", "Asia/Bangkok", "America/New_York", "UTC"];
  const at = new Date("2026-12-01T00:00:00Z");
  const s = zoneSections(zones, { current: "Asia/Bangkok", browser: "Asia/Tokyo", at });
  assert.equal(s[0].title, "Suggested");
  assert.deepEqual(s[0].rows.map((r) => r.tz), ["Asia/Bangkok", "Asia/Tokyo"]);
  assert.deepEqual(s.slice(1).map((x) => x.title), ["Americas", "Asia", "Europe", "Other"]);
  const asia = s.find((x) => x.title === "Asia");
  assert.deepEqual(asia.rows.map((r) => `${r.city} ${r.offset}`), ["Bangkok UTC+7", "Tokyo UTC+9"]);
  const q = zoneSections(zones, { current: "Asia/Bangkok", query: "bang", at });
  assert.deepEqual(flatRows(q).map((r) => r.tz), ["Asia/Bangkok"]);
  const off = zoneSections(zones, { query: "UTC+9", at });
  assert.deepEqual(flatRows(off).map((r) => r.tz), ["Asia/Tokyo"]);
  const york = zoneSections(zones, { query: "new york", at });
  assert.deepEqual(flatRows(york).map((r) => r.tz), ["America/New_York"]);
  const extra = zoneSections(["Asia/Tokyo"], { current: "Asia/Yangon", at });
  assert.ok(flatRows(extra).some((r) => r.tz === "Asia/Yangon"), "current zone is listed even if not in the list");
});

test("datetime-local replacement keeps the same string format", () => {
  assert.deepEqual(splitLocal("2026-12-03T14:30"), { date: "2026-12-03", time: "14:30" });
  assert.deepEqual(splitLocal(""), { date: "", time: "" });
  assert.equal(joinLocal("2026-12-03", "14:30"), "2026-12-03T14:30");
  assert.equal(joinLocal("2026-12-03", ""), "2026-12-03T09:00");
  assert.equal(joinLocal("", "14:30"), "");
});

// The composer still builds scheduled_at with main.jsx's zonedDateTimeToISO(date, time, timeZone).
// Pull that function out of main.jsx and check the picker values give the same instant as before.
function loadZonedToIso() {
  const src = readFileSync(new URL("./main.jsx", import.meta.url), "utf8");
  const start = src.indexOf("function zonedDateTimeToISO(");
  assert.ok(start >= 0, "zonedDateTimeToISO is still in main.jsx");
  let depth = 0;
  let end = src.indexOf("{", start);
  for (let i = end; i < src.length; i += 1) {
    if (src[i] === "{") depth += 1;
    else if (src[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  return new Function(`${src.slice(start, end)}; return zonedDateTimeToISO;`)();
}

test("scheduled_at from picker values matches the previous native-input values", () => {
  const toIso = loadZonedToIso();
  const typed = parseTime("10:46 pm");
  assert.equal(typed, "22:46");
  assert.equal(toIso("2026-12-03", typed, "Asia/Bangkok"), "2026-12-03T15:46:00.000Z");
  assert.equal(toIso("2026-12-03", "09:15", "America/New_York"), "2026-12-03T14:15:00.000Z");
  assert.equal(toIso(addDays("2026-12-31", 1), timeSlots(15)[0], "UTC"), "2027-01-01T00:00:00.000Z");
  const { date, time } = splitLocal(joinLocal("2026-07-01", "12:30"));
  assert.equal(toIso(date, time, "Europe/London"), "2026-07-01T11:30:00.000Z");
});

test("no native date, time or time zone pickers left in the app screens", () => {
  for (const f of ["./sc/PublishBar.jsx", "./PublishSection.jsx"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.doesNotMatch(src, /type="(date|time|datetime-local)"/, f);
  }
  const bar = readFileSync(new URL("./sc/PublishBar.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(bar, /<select/);
});
