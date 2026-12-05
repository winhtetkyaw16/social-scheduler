import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BADGE_CLASS,
  PILL_CLASS,
  STATUS_TONE,
  filterPublishPosts,
  remotePostStatusLabel,
  statusKey,
  statusTone,
  toneOf,
} from "./postStatus.js";

const src = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("remote-deleted posts have a visible label and dedicated filter", () => {
  const posts = [
    { id: "live", status: "published", remote_status: "available", connected_account_id: "a" },
    { id: "deleted", status: "published", remote_status: "deleted", connected_account_id: "a" },
  ];
  assert.equal(remotePostStatusLabel(posts[1]), "Deleted");
  for (const name of ["Threads", "YouTube", "Instagram", "Facebook"]) {
    assert.equal(remotePostStatusLabel(posts[1], { platform: name.toLowerCase() }), `Deleted on ${name}`);
  }
  assert.equal(remotePostStatusLabel({ ...posts[1], preview_platform: "twitter" }), "Deleted on X");
  assert.equal(remotePostStatusLabel(posts[0]), null);
  assert.deepEqual(
    filterPublishPosts(posts, [{ id: "a", platform: "youtube" }], { status: "remote_deleted" }).map((post) => post.id),
    ["deleted"],
  );
  assert.deepEqual(
    filterPublishPosts(posts, [], { status: "published" }).map((post) => post.id),
    ["live"],
  );
});

test("fix18: one status -> tone map; Deleted on <network> is always amber (warning)", () => {
  const deleted = { status: "published", remote_status: "deleted", provider_post_id: "x" };
  assert.equal(statusKey(deleted), "deleted");
  assert.equal(statusTone(deleted), "warning");
  assert.equal(BADGE_CLASS[statusTone(deleted)], "b-warning");
  assert.equal(PILL_CLASS[statusTone(deleted)], "is-amber");
  // Deleted wins over the post's own status, whatever it is.
  for (const status of ["published", "failed", "scheduled"]) {
    assert.equal(statusTone({ ...deleted, status }), "warning");
  }
  // Published without a network id is only "unconfirmed" when the caller asks for that check.
  assert.equal(statusKey({ status: "published" }), "published");
  assert.equal(statusKey({ status: "published" }, "published", { checkConfirmed: true }), "unconfirmed");
  assert.equal(statusTone({ status: "published" }, { checkConfirmed: true }), "warning");
  assert.equal(statusTone({ status: "published", provider_post_id: "1" }, { checkConfirmed: true }), "success");
  assert.equal(statusTone({ status: "failed" }), "error");
  assert.equal(statusTone({ status: "scheduled" }), "neutral");
  assert.equal(statusTone({}), "neutral");
  assert.equal(statusTone("approved"), "success");
  assert.equal(toneOf("something-new"), "neutral");
  for (const tone of new Set(Object.values(STATUS_TONE))) {
    assert.ok(tone in BADGE_CLASS && tone in PILL_CLASS, tone);
  }
});

test("fix18: every Deleted-on surface uses the shared amber, not a hard-coded green", () => {
  // List rows + calendar popover render StatusBadge, which takes its class from the tone map.
  const ui = src("./sc/ui.jsx");
  assert.match(ui, /statusKey\(post, status, \{ checkConfirmed: true \}\)/);
  assert.match(ui, /BADGE_CLASS\[tone\]/);
  // The published-post calendar popover no longer forces every badge green.
  const shell = src("./sc/sc-shell.css");
  assert.doesNotMatch(shell, /\.pp-pub \.badge\s*,[^{]*\{[^}]*--success-soft/);
  assert.match(shell, /\.pop\.pp-pub \.badge\.b-warning\s*\{[^}]*var\(--warning-soft\)[^}]*var\(--warning\)/);
  // Same amber tokens as the list's .b-warning badge.
  assert.match(src("./bs/blue-slate.css"), /\.scd \.b-warning\s*\{[^}]*var\(--warning-soft\)/);
  // Day dialog card and account panel posts list.
  const dd = src("./bs/DayDialog.jsx");
  assert.match(dd, /remotePostStatusLabel\(post/);
  assert.match(dd, /BADGE_CLASS\[deletedTone\]/);
  assert.match(src("./bs/screens.css"), /\.dd-pill\.b-warning\s*\{[^}]*var\(--warning-soft\)[^}]*var\(--warning\)/);
  assert.match(src("./bs/AccountPanel.jsx"), /PILL_CLASS\[statusTone\(post\)\]/);
});
