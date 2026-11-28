import test from "node:test";
import assert from "node:assert/strict";
import { bestTimes, byNetwork, getStartedSteps, kpiCounts, weekStacks } from "./bs/dashboardModel.js";
import { bluesAdjacent } from "./bs/networks.js";

const NOW = new Date(2026, 10, 26, 12, 0, 0).getTime(); // Thu 26 Nov 2026, local noon
const at = (d, h = 9) => new Date(2026, 10, d, h, 0, 0).toISOString();
const accounts = [
  { id: "fb", platform: "facebook" },
  { id: "li", platform: "linkedin" },
  { id: "ig", platform: "instagram" },
];
const posts = [
  { id: "1", connected_account_id: "fb", status: "published", published_at: at(23) },
  { id: "2", connected_account_id: "li", status: "published", published_at: at(24) },
  { id: "3", connected_account_id: "ig", status: "scheduled", scheduled_at: at(26, 18) },
  { id: "4", connected_account_id: "ig", status: "scheduled", scheduled_at: at(28) },
  { id: "5", connected_account_id: "fb", status: "published", published_at: at(15) },
  { id: "6", connected_account_id: "fb", status: "draft", scheduled_at: at(27) },
  { id: "7", connected_account_id: "li", status: "failed", scheduled_at: at(25) },
];

test("kpiCounts: ahead, published in range, previous range, later today", () => {
  const k = kpiCounts(posts, 7, NOW);
  assert.equal(k.scheduled, 2);
  assert.equal(k.published, 2);
  assert.equal(k.publishedBefore, 1);
  assert.equal(k.laterToday, 1);
});

test("weekStacks: Monday to Sunday, faded planned vs done, blues not adjacent", () => {
  const w = weekStacks(posts, accounts, NOW);
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0].date.getDay(), 1);
  assert.equal(w.planned, 5);
  assert.equal(w.done, 2);
  assert.equal(w.days[0].parts.facebook.done, 1);
  assert.equal(w.days[3].parts.instagram.planned, 1);
  assert.equal(w.days[2].parts.linkedin.failed, 1);
  assert.equal(bluesAdjacent(w.order), false);
});

test("bestTimes needs enough posts, then ranks the best slots", () => {
  const snaps = { 1: { likes: 10 }, 2: { likes: 30 }, 5: { likes: 20 } };
  const few = bestTimes(posts, snaps, { minPosts: 8 });
  assert.equal(few.ready, false);
  const ok = bestTimes(posts, snaps, { minPosts: 3 });
  assert.equal(ok.ready, true);
  assert.equal(ok.top[0].rank, 1);
  assert.equal(ok.top[0].day, 1); // Tuesday 24th
  assert.equal(ok.top[0].slot, 1); // 9 AM is in the 8-10 AM slot
  assert.equal(ok.level[1][1], 4);
});

test("byNetwork keeps Facebook and LinkedIn apart", () => {
  const snaps = { 1: { impressions: 100 }, 2: { impressions: 50 }, 5: { impressions: 30 } };
  const r = byNetwork(posts, accounts, snaps, "impressions");
  assert.deepEqual(r.parts.map((p) => p.key), ["facebook", "linkedin"]);
  assert.equal(r.gap, true);
  assert.equal(r.parts[0].value, 130);
});

test("getStartedSteps reflects real data only", () => {
  const steps = getStartedSteps({ accounts, posts: [], slots: [] });
  assert.deepEqual(steps.map((s) => s.done), [true, false, false, false, false]);
  assert.equal(getStartedSteps({ accounts: [], posts, slots: [{}] })[2].done, true);
});
