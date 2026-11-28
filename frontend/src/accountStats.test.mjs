import test from "node:test";
import assert from "node:assert/strict";
import {
  accountPosts,
  bestPosts,
  compact,
  dailySeries,
  engagementsOf,
  filterPostsBy,
  healthLines,
  insightTotals,
  percent,
  weeklyActivity,
} from "./bs/accountStats.js";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const day = (n) => new Date(NOW - n * 86400000).toISOString();
const posts = [
  { id: "p1", connected_account_id: "a", status: "published", published_at: day(2) },
  { id: "p2", connected_account_id: "a", status: "published", published_at: day(10) },
  { id: "p3", connected_account_id: "a", status: "published", published_at: day(40) },
  { id: "p4", connected_account_id: "a", status: "scheduled", scheduled_at: day(-2) },
  { id: "p5", connected_account_id: "a", status: "failed", scheduled_at: day(1) },
  { id: "p6", connected_account_id: "b", status: "published", published_at: day(1) },
  { id: "p7", connected_account_id: "a", status: "archived", published_at: day(1) },
];
const snaps = {
  p1: { impressions: 1000, reach: 800, likes: 40, comments: 8, shares: 2, saves: 0, clicks: 5 },
  p2: { impressions: 500, reach: 400, likes: 10, comments: 2, shares: null, saves: null },
  p3: { impressions: 600, reach: 500, likes: 20, comments: 0 },
};

test("accountPosts: only this account, newest first, archived hidden, tab counts", () => {
  const { all, counts } = accountPosts(posts, "a");
  assert.deepEqual(all.map((p) => p.id), ["p4", "p5", "p1", "p2", "p3"]);
  assert.deepEqual(counts, { all: 5, published: 3, scheduled: 1, failed: 1 });
  assert.deepEqual(filterPostsBy(all, "failed").map((p) => p.id), ["p5"]);
  assert.deepEqual(filterPostsBy(all, "scheduled").map((p) => p.id), ["p4"]);
  assert.equal(filterPostsBy(all, "all").length, 5);
});

test("engagementsOf sums what the network reported, null when nothing", () => {
  assert.equal(engagementsOf(snaps.p1), 50);
  assert.equal(engagementsOf(snaps.p2), 12);
  assert.equal(engagementsOf({ impressions: 5 }), null);
  assert.equal(engagementsOf(null), null);
});

test("insightTotals: current window vs previous, rate on reach", () => {
  const mine = accountPosts(posts, "a").all;
  const t = insightTotals(mine, snaps, { days: 30, now: NOW });
  assert.equal(t.hasData, true);
  assert.equal(t.impressions, 1500);
  assert.equal(t.reach, 1200);
  assert.equal(t.engagements, 62);
  assert.ok(Math.abs(t.rate - 62 / 1200) < 1e-9);
  assert.equal(t.previous.impressions, 600);
  assert.ok(Math.abs(t.change.impressions - 1.5) < 1e-9);
  const empty = insightTotals(mine, {}, { days: 30, now: NOW });
  assert.equal(empty.hasData, false);
  assert.equal(empty.impressions, null);
  assert.equal(empty.change.impressions, null);
});

test("weeklyActivity and dailySeries bucket published posts only", () => {
  const mine = accountPosts(posts, "a").all;
  const weeks = weeklyActivity(mine, { weeks: 4, now: NOW });
  assert.deepEqual(weeks.map((w) => w.count), [0, 0, 1, 1]);
  const series = dailySeries(mine, snaps, { days: 30, now: NOW });
  assert.equal(series.length, 30);
  assert.equal(series.filter((p) => p.has).length, 2);
  assert.equal(series.reduce((a, p) => a + p.value, 0), 1500);
});

test("bestPosts ranks by reach and skips posts without numbers", () => {
  const mine = accountPosts(posts, "a").all;
  assert.deepEqual(bestPosts(mine, snaps, 2).map((r) => r.post.id), ["p1", "p3"]);
  assert.deepEqual(bestPosts(mine, {}, 3), []);
});

test("healthLines states only facts", () => {
  const lines = healthLines(
    { needs_reconnect: true },
    { counts: { failed: 2, scheduled: 1 }, activity: [{ count: 0 }], totals: null },
  );
  assert.equal(lines[0].tone, "bad");
  assert.match(lines[1].text, /2 posts couldn't go out/);
  assert.equal(lines.length, 3);
  for (const line of lines) assert.doesNotMatch(line.text, /api|token|permission|scope|credit|webhook|rate limit/i);
});

test("compact and percent formatting", () => {
  assert.equal(compact(1234), "1,234");
  assert.equal(compact(12345), "12.3K");
  assert.equal(compact(248600), "249K");
  assert.equal(compact(null), "—");
  assert.equal(percent(0.0734), "7.3%");
  assert.equal(percent(null), "—");
});
