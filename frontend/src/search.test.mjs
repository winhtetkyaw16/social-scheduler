import test from "node:test";
import assert from "node:assert/strict";
import { searchWorkspace } from "./bs/search.js";

const accounts = [
  { id: "a", platform: "instagram", account_name: "Harbor Coffee", is_active: true },
  { id: "b", platform: "x", account_name: "Harbor Coffee", is_active: true },
  { id: "c", platform: "linkedin", account_name: "Old page", is_active: false },
];
const posts = [
  { id: "1", connected_account_id: "a", content: "Pumpkin cortado is back", scheduled_at: "2026-11-01T00:00:00Z" },
  { id: "2", connected_account_id: "b", content: "Café hours: weekend", scheduled_at: "2026-11-05T00:00:00Z" },
  { id: "3", connected_account_id: "a", content: "Weekend pumpkin market", scheduled_at: "2026-11-09T00:00:00Z" },
];

test("empty query returns nothing", () => {
  assert.deepEqual(searchWorkspace("   ", posts, accounts), { channels: [], posts: [] });
});

test("matches every word, newest post first, accents ignored", () => {
  const r = searchWorkspace("pumpkin", posts, accounts);
  assert.deepEqual(r.posts.map((x) => x.post.id), ["3", "1"]);
  assert.equal(r.posts[0].account.id, "a");
  assert.deepEqual(searchWorkspace("weekend pumpkin", posts, accounts).posts.map((x) => x.post.id), ["3"]);
  assert.deepEqual(searchWorkspace("cafe", posts, accounts).posts.map((x) => x.post.id), ["2"]);
});

test("channels match by network words and skip inactive accounts", () => {
  assert.deepEqual(searchWorkspace("twitter", posts, accounts).channels.map((a) => a.id), ["b"]);
  assert.deepEqual(searchWorkspace("harbor", posts, accounts).channels.map((a) => a.id), ["a", "b"]);
  assert.deepEqual(searchWorkspace("old", posts, accounts).channels, []);
});

test("tolerates missing lists", () => {
  assert.deepEqual(searchWorkspace("x", null, null), { channels: [], posts: [] });
});
