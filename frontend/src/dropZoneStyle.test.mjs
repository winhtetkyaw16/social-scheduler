import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./bs/screens.css", import.meta.url), "utf8");
const drop = css.split(/\r?\n/).filter((l) => /\.ed-drop/.test(l) && !/no-drop/.test(l)).join("\n");

test("composer drag-over tint is neutral slate in light and dark, not blue", () => {
  assert.match(drop, /background: rgba\(226, 232, 240, \.55\); outline: 1\.5px dashed #94A3B8/);
  assert.match(drop, /\.ed-drop span \{[^}]*color: #475569; border: 1px solid #E2E8F0/);
  assert.match(drop, /\.ed-drop \{ background: rgba\(30, 41, 59, \.55\); outline-color: #64748B; \}/);
  assert.match(drop, /\.ed-drop span \{ background: #0F172A; color: #CBD5E1; border-color: #334155/);
  assert.doesNotMatch(drop, /37, 99, 235|59, 130, 246|96, 165, 250|#1D4ED8|#BFDBFE/);
});
