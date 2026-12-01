import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { carriesFiles, createDragState, dropHint, DROP_HINT, DROP_HINT_NO_CHANNEL } from "./bs/dropZoneModel.js";
import { BANNED_COPY } from "./bs/confirmCopy.js";

const FILES = { types: ["Files"] };
const TEXT = { types: ["text/plain", "text/html"] };

test("only drags carrying files count as media", () => {
  assert.equal(carriesFiles(FILES), true);
  assert.equal(carriesFiles({ types: ["text/plain", "Files"] }), true);
  assert.equal(carriesFiles(TEXT), false);
  assert.equal(carriesFiles(null), false);
  assert.equal(carriesFiles({ types: { contains: (t) => t === "Files" } }), true, "old DOMStringList");
});

test("nested dragenter/dragleave keep the tint on until the drag really leaves", () => {
  const seen = [];
  const s = createDragState((v) => seen.push(v));
  assert.equal(s.enter(FILES), true); // card
  assert.equal(s.enter(FILES), true); // textarea inside
  s.leave(FILES); // leaves card for textarea
  assert.equal(s.active(), true);
  s.enter(FILES); // toolbar button
  s.leave(FILES); // textarea
  assert.equal(s.active(), true);
  s.leave(FILES); // toolbar -> out of the card
  assert.equal(s.active(), false);
  assert.deepEqual(seen, [true, false], "onChange fires once on and once off, no flicker");
  s.leave(FILES);
  assert.equal(s.depth(), 0, "never goes negative");
});

test("drop clears the tint and reports whether files were dropped", () => {
  const s = createDragState();
  s.enter(FILES);
  s.enter(FILES);
  assert.equal(s.drop(FILES), true);
  assert.equal(s.active(), false);
  assert.equal(s.depth(), 0);
  s.enter(FILES);
  s.reset(); // dragend / Esc / drop elsewhere
  assert.equal(s.active(), false);
});

test("plain text drags never tint and are left to the caption", () => {
  const s = createDragState();
  assert.equal(s.enter(TEXT), false);
  assert.equal(s.over(TEXT), false);
  assert.equal(s.active(), false);
  assert.equal(s.drop(TEXT), false, "the composer does not preventDefault, so text inserts normally");
});

test("hint copy is short and plain", () => {
  assert.equal(dropHint(true), "Drop to add media");
  assert.equal(dropHint(false), "Choose a channel first to add media");
  for (const s of [DROP_HINT, DROP_HINT_NO_CHANNEL]) assert.doesNotMatch(s, BANNED_COPY);
});

test("composer wiring: whole card is the drop zone and uses the same addFiles flow", () => {
  const src = readFileSync(new URL("./ComposerV2.jsx", import.meta.url), "utf8");
  assert.match(src, /className=\{`ed\$\{dropOn \? " is-drop" : ""\}/);
  assert.match(src, /\{\.\.\.dropZoneProps\}/);
  assert.match(src, /onDrop: \(e\) => \{\s*if \(!dragState\.current\.drop\(e\.dataTransfer\)\) return;\s*e\.preventDefault\(\);\s*addFiles\(e\.dataTransfer\.files\);/);
  assert.equal((src.match(/addFiles\(e\.dataTransfer\.files\)/g) || []).length, 1, "one drop handler, no double add");
});
