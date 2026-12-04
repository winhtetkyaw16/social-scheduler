import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BLOCKED_HINT,
  NO_CHANNEL_HINT,
  NO_SLOTS_HINT,
  canSubmitPost,
  scheduleButtonState,
} from "./sc/scheduleButtonState.js";

const BANNED = /\b(api|credits?|tokens?|scopes?|permissions?|rate limits?|webhooks?)\b/i;

test("fix23: zero channels disables the split button with a plain hint", () => {
  for (const mode of ["schedule", "now", "queue"]) {
    assert.deepEqual(scheduleButtonState({ mode, channelCount: 0 }), { disabled: true, reason: NO_CHANNEL_HINT });
  }
  assert.equal(scheduleButtonState({}).disabled, true);
  assert.equal(NO_CHANNEL_HINT, "Choose a channel first");
  for (const hint of [NO_CHANNEL_HINT, BLOCKED_HINT, NO_SLOTS_HINT]) assert.doesNotMatch(hint, BANNED);
});

test("fix23: existing disable rules still apply once a channel is picked", () => {
  assert.deepEqual(scheduleButtonState({ channelCount: 2 }), { disabled: false, reason: "" });
  assert.deepEqual(scheduleButtonState({ busy: true, channelCount: 1 }), { disabled: true, reason: "" });
  assert.deepEqual(scheduleButtonState({ blocked: true, blockHint: "Add a photo for Instagram", channelCount: 1 }), {
    disabled: true,
    reason: "Add a photo for Instagram",
  });
  assert.equal(scheduleButtonState({ blocked: true, channelCount: 1 }).reason, BLOCKED_HINT);
  assert.deepEqual(scheduleButtonState({ mode: "queue", noSlots: true, channelCount: 1 }), { disabled: true, reason: NO_SLOTS_HINT });
  assert.equal(scheduleButtonState({ mode: "schedule", noSlots: true, channelCount: 1 }).disabled, false);
  // No channel wins over the other reasons (it's the first thing to fix).
  assert.equal(scheduleButtonState({ blocked: true, blockHint: "x", channelCount: 0 }).reason, NO_CHANNEL_HINT);
});

test("fix23: every submit path uses the same gate", () => {
  assert.equal(canSubmitPost({ channelCount: 0 }), false);
  assert.equal(canSubmitPost({ channelCount: 1, blocked: true }), false);
  assert.equal(canSubmitPost({ channelCount: 1 }), true);
  const composer = readFileSync(new URL("./ComposerV2.jsx", import.meta.url), "utf8");
  assert.match(composer, /if \(!canSubmitPost\(\{ busy, channelCount, mode, noSlots \}\)\) return;/);
  assert.match(composer, /if \(block\.blocked\) \{\s*revealIssues\(\);\s*return;\s*\}\s*submit\(mode\);/);
  assert.match(composer, /onBlocked=\{revealIssues\}/);
});

test("fix23: the chevron shares the main button's disabled state and can't open the menu", () => {
  const bar = readFileSync(new URL("./sc/PublishBar.jsx", import.meta.url), "utf8");
  const caret = bar.slice(bar.indexOf('className="btn btn-primary sb-caret"'), bar.indexOf("<ChevronDown size={15} />"));
  assert.match(caret, /disabled=\{disabled\}/);
  assert.match(caret, /aria-disabled=\{disabled\}/);
  assert.match(caret, /onClick=\{\(\) => !disabled && setOpen/);
  assert.match(bar, /\{open && !disabled \? \(/);
  assert.match(bar, /if \(disabled\) setOpen\(false\)/);
  assert.doesNotMatch(caret, /disabled=\{busy\}/);
});
