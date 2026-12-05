import test from "node:test";
import assert from "node:assert/strict";
import { channelRows, separateBlues, reportCsv, shareByNetwork, topPosts } from "./bs/analyticsModel.js";
import { bluesAdjacent } from "./bs/networks.js";

const accounts = [
  { id: "fb", platform: "facebook", account_name: "Page" },
  { id: "li", platform: "linkedin", account_name: "Co" },
  { id: "ig", platform: "instagram", account_name: "Gram" },
];
const posts = [
  { id: "1", connected_account_id: "fb", status: "published", published_at: "2026-11-20T02:00:00Z", content: "=SUM(A1)" },
  { id: "2", connected_account_id: "ig", status: "published", published_at: "2026-11-21T02:00:00Z", content: "hello" },
  { id: "3", connected_account_id: "li", status: "published", published_at: "2026-11-22T02:00:00Z", content: "no numbers" },
  { id: "4", connected_account_id: "li", status: "draft", content: "draft" },
];
const snaps = { 1: { impressions: 300, reach: 200, likes: 10, comments: 10 }, 2: { impressions: 100, likes: 5 } };

test("channelRows sums real numbers and keeps missing ones empty", () => {
  const rows = channelRows(posts, accounts, snaps);
  assert.equal(rows[0].account.id, "fb");
  assert.equal(rows[0].impressions, 300);
  assert.equal(rows[0].rate, 20 / 200);
  assert.equal(rows[0].share, 0.75);
  const li = rows.find((r) => r.account.id === "li");
  assert.equal(li.posts, 1);
  assert.equal(li.impressions, null);
  assert.equal(li.rate, null);
});

test("topPosts orders by impressions and skips posts without numbers", () => {
  const top = topPosts(posts, snaps);
  assert.deepEqual(top.map((r) => r.post.id), ["1", "2"]);
  assert.equal(top[0].label, "Impressions");
});

test("shareByNetwork keeps Facebook and LinkedIn apart", () => {
  const rows = channelRows(posts, accounts, { ...snaps, 3: { impressions: 50 } });
  const order = shareByNetwork(rows).map((r) => r.key);
  assert.equal(bluesAdjacent(order), false);
});

test("reportCsv escapes quotes and formula-looking cells, skips drafts", () => {
  const csv = reportCsv(posts, accounts, snaps);
  const lines = csv.split("\n");
  assert.equal(lines.length, 4);
  assert.match(lines[1], /"'=SUM\(A1\)"$/);
});

test("separateBlues puts another network between Facebook and LinkedIn", () => {
  assert.deepEqual(separateBlues(["linkedin", "facebook", "threads", "instagram"]), ["linkedin", "threads", "facebook", "instagram"]);
  assert.deepEqual(separateBlues(["facebook", "linkedin"]), ["facebook", "linkedin"]);
});
