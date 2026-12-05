import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { zonedNow, isPastDayKey, isPastSlot, createTitle, cellKey } from "./bs/calendarDays.js";
import { isPastDay } from "./bs/dayDialogModel.js";

// 2026-12-01 21:09 in Bangkok (UTC+7) = 14:09 UTC.
const NOW = new Date("2026-12-01T14:09:00Z");

test("today and the current hour are read in the workspace time zone", () => {
  assert.deepEqual(zonedNow(NOW, "Asia/Bangkok"), { key: "2026-12-01", hour: 21 });
  assert.deepEqual(zonedNow(NOW, "America/Los_Angeles"), { key: "2026-12-01", hour: 6 });
  assert.deepEqual(zonedNow(new Date("2026-12-01T18:30:00Z"), "Asia/Bangkok"), { key: "2026-12-02", hour: 1 });
  assert.deepEqual(zonedNow(new Date("2026-12-01T18:30:00Z"), "UTC"), { key: "2026-12-01", hour: 18 });
});

test("past / today / future days (month view)", () => {
  const tz = "Asia/Bangkok";
  assert.equal(isPastDayKey("2026-11-06", NOW, tz), true);
  assert.equal(isPastDayKey("2026-11-30", NOW, tz), true);
  assert.equal(isPastDayKey("2026-12-01", NOW, tz), false, "today stays open");
  assert.equal(isPastDayKey("2026-12-02", NOW, tz), false);
  assert.equal(isPastDayKey("2027-01-01", NOW, tz), false);
  // 01:30 Dec 2 in Bangkok is still Dec 1 in UTC: Dec 1 is past in Bangkok only.
  const late = new Date("2026-12-01T18:30:00Z");
  assert.equal(isPastDayKey("2026-12-01", late, "Asia/Bangkok"), true);
  assert.equal(isPastDayKey("2026-12-01", late, "UTC"), false);
});

test("week view: slots before the current hour are past; the current hour and later stay open", () => {
  const tz = "Asia/Bangkok";
  assert.equal(isPastSlot("2026-11-30", 23, NOW, tz), true);
  assert.equal(isPastSlot("2026-12-01", 9, NOW, tz), true);
  assert.equal(isPastSlot("2026-12-01", 20, NOW, tz), true);
  assert.equal(isPastSlot("2026-12-01", 21, NOW, tz), false);
  assert.equal(isPastSlot("2026-12-01", 22, NOW, tz), false);
  assert.equal(isPastSlot("2026-12-02", 0, NOW, tz), false);
});

test("no 'Create post on…' tooltip for past days", () => {
  assert.equal(createTitle("2026-11-06", true), undefined);
  assert.equal(createTitle("2026-12-05", false), "Create post on 2026-12-05");
});

test("day dialog footer uses the same rule", () => {
  assert.equal(cellKey(new Date(2026, 10, 6)), "2026-11-06");
  assert.equal(isPastDay(new Date(2026, 10, 6), NOW, "Asia/Bangkok"), true);
  assert.equal(isPastDay(new Date(2026, 11, 1), NOW, "Asia/Bangkok"), false);
});

test("calendar wiring: past cells/slots don't open Create post and can't take a dropped post", () => {
  const src = readFileSync(new URL("./PublishSection.jsx", import.meta.url), "utf8");
  assert.match(src, /onClick=\{past \? undefined : \(\) => openComposerForDay\(date\)\}/);
  assert.match(src, /title=\{createTitle\(key, past\)\}/);
  assert.match(src, /cursor: past \? "default" : "pointer"/);
  assert.match(src, /onClick=\{pastSlot \? undefined : \(\) => openComposerForDay\(slotDate\)\}/);
  assert.match(src, /if \(isPastDayKey\(dateKey\(date\)\)\) return \{\};/);
  assert.match(src, /if \(isPastDayKey\(targetKey\)\) return;/);
  assert.doesNotMatch(src, /title=\{`Create post on \$\{key\}`\}/);
});
