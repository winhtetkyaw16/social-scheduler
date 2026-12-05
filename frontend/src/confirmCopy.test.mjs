import test from "node:test";
import assert from "node:assert/strict";
import {
  firstLine,
  CONFIRM_COPY,
  removeChannelCopy,
  deleteGroupCopy,
  BANNED_COPY,
} from "./bs/confirmCopy.js";
import { deleteModalBody, deleteCopy } from "./publishedDelete.js";

test("firstLine takes the first non-empty line and trims long text", () => {
  assert.equal(firstLine("\n  Hello there \nsecond"), "Hello there");
  assert.equal(firstLine(""), "");
  const long = firstLine("x".repeat(200), 20);
  assert.equal(long.length, 20);
  assert.ok(long.endsWith("\u2026"));
});

test("draft delete wording matches the brief", () => {
  assert.equal(CONFIRM_COPY.deleteDraft.title, "Delete this draft?");
  assert.equal(CONFIRM_COPY.deleteDraft.body, "You can't get it back after it's deleted.");
  assert.equal(CONFIRM_COPY.deleteDraft.busy, "Deleting\u2026");
  assert.equal(CONFIRM_COPY.deleteDraft.done, "Draft deleted");
});

test("group and channel copy reads naturally", () => {
  assert.match(deleteGroupCopy("Cafe", 1).body, /Its 1 channel stays connected/);
  assert.match(deleteGroupCopy("Cafe", 3).body, /Its 3 channels stay connected/);
  assert.match(removeChannelCopy("Harbor Coffee", "Instagram").body, /Harbor Coffee and all of its posts/);
});

test("published posts still warn they are removed from the network too", () => {
  const post = { provider_post_id: "123", status: "published" };
  assert.match(deleteModalBody(post, "Instagram"), /removed from Instagram too/);
  assert.match(deleteCopy(post, "Instagram"), /removed from Instagram too/);
});

test("confirm copy never mentions API, credits, token, scope, permission, rate limit or webhook", () => {
  const texts = [
    ...Object.values(CONFIRM_COPY).flatMap((c) => Object.values(c)),
    ...Object.values(removeChannelCopy("A", "X")),
    ...Object.values(deleteGroupCopy("G", 2)),
  ];
  for (const t of texts) assert.doesNotMatch(String(t), BANNED_COPY, t);
  assert.match("rate limit reached", BANNED_COPY);
});

test("no native confirm() or alert() left in app source", async () => {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL(".", import.meta.url));
  const hits = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(jsx?|mjs)$/.test(name) && !name.endsWith(".test.mjs")) {
        const src = readFileSync(p, "utf8");
        if (/window\.(confirm|alert)\s*\(|(^|[^.\w])(confirm|alert)\s*\(\s*["'`]/m.test(src)) hits.push(p);
      }
    }
  };
  walk(root);
  assert.deepEqual(hits, []);
});
