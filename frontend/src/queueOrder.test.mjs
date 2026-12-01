// Run with: node --test frontend/src/queueOrder.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupQueuePosts, QUEUE_TABS, queueSubtitle, queueTitle } from "./queueOrder.js";

const at = (day, h) => new Date(2026, 10, day, h, 0, 0).toISOString();
const posts = [
  { id: "n1a", scheduled_at: at(1, 9), published_at: at(1, 9) },
  { id: "n4a", scheduled_at: at(4, 8), published_at: at(4, 8) },
  { id: "n2a", scheduled_at: at(2, 10), published_at: at(2, 10) },
  { id: "n4b", scheduled_at: at(4, 15), published_at: at(4, 15) },
  { id: "n1b", scheduled_at: at(1, 18), published_at: at(1, 18) },
];
const order = (tab) => groupQueuePosts(posts, tab).map(([, g]) => g.items.map((p) => p.id));

for (const tab of ["published", "failed"]) {
  test(`${tab}: newest day first, newest post first within day`, () => {
    assert.deepEqual(order(tab), [["n4b", "n4a"], ["n2a"], ["n1b", "n1a"]]);
  });
}
for (const tab of ["scheduled", "queued"]) {
  test(`${tab}: soonest first`, () => {
    assert.deepEqual(order(tab), [["n1a", "n1b"], ["n2a"], ["n4a", "n4b"]]);
  });
}
test("published uses published_at for grouping", () => {
  const g = groupQueuePosts(
    [{ id: "x", scheduled_at: at(1, 9), published_at: at(3, 9) }],
    "published",
  );
  assert.equal(g[0][1].d.getDate(), 3);
});

import { normalizeQueueTab, orderKeyFor, slotsByWeekday, withOpenSlots } from "./queueOrder.js";

test("normalizeQueueTab maps old tab names onto the new ones", () => {
  assert.equal(normalizeQueueTab("scheduled"), "queue");
  assert.equal(normalizeQueueTab("queued"), "queue");
  assert.equal(normalizeQueueTab("published"), "sent");
  assert.equal(normalizeQueueTab("failed"), "failed");
  assert.equal(normalizeQueueTab("drafts"), "drafts");
  assert.equal(normalizeQueueTab(undefined), "queue");
  assert.equal(orderKeyFor("sent"), "published");
});

test("withOpenSlots merges open posting times into days in time order", () => {
  const posts = [{ id: "p", scheduled_at: "2026-12-01T05:00:00Z" }];
  const groups = groupQueuePosts(posts, "scheduled");
  const merged = withOpenSlots(groups, [
    { scheduled_at: "2026-12-01T02:00:00Z", connected_account_id: "a" },
    { scheduled_at: "2026-12-03T02:00:00Z", connected_account_id: "a" },
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0][1].items[0].open, true);
  assert.equal(merged[0][1].items[1].id, "p");
  assert.equal(merged[1][1].items.length, 1);
});

test("slotsByWeekday groups and sorts times", () => {
  const out = slotsByWeekday([
    { weekday: 0, time_local: "12:30" },
    { weekday: 0, time_local: "09:00" },
    { weekday: 6, time_local: "10:00" },
  ]);
  assert.equal(out.length, 7);
  assert.deepEqual(out[0].times, ["09:00", "12:30"]);
  assert.deepEqual(out[5].times, []);
});

test("queue tabs stay Queue | Drafts | Sent | Couldn't post and Queue is the default", () => {
  assert.deepEqual(QUEUE_TABS.map(([id]) => id), ["queue", "drafts", "sent", "failed"]);
  assert.equal(QUEUE_TABS[3][1], "Couldn\u2019t post");
  assert.equal(normalizeQueueTab(undefined), "queue");
  assert.equal(normalizeQueueTab("published"), "sent");
});

test("the page title matches the selected tab label", () => {
  assert.equal(queueTitle("queue"), "Queue");
  assert.equal(queueTitle("drafts"), "Drafts");
  assert.equal(queueTitle("sent"), "Sent");
  assert.equal(queueTitle("failed"), "Couldn\u2019t post");
  assert.equal(queueTitle("published"), "Sent");
  assert.equal(queueTitle(undefined), "Queue");
  for (const [id, label] of QUEUE_TABS) assert.equal(queueTitle(id), label);
});

test("the subtitle under the page title follows the selected tab", () => {
  assert.equal(queueSubtitle("queue"), "Posts go out in order at your posting times.");
  assert.equal(queueSubtitle("drafts"), "Drafts stay here until you schedule or delete them. Nothing here will publish.");
  assert.equal(queueSubtitle("sent"), "Posts that have already gone out.");
  assert.equal(queueSubtitle("failed"), "These posts didn\u2019t go out. Fix them or try again.");
  assert.equal(queueSubtitle("published"), queueSubtitle("sent"));
  for (const [id] of QUEUE_TABS) assert.ok(!queueSubtitle(id).includes("\n"));
});
