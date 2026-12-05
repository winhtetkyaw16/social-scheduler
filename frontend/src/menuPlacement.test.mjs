// Run with: node --test frontend/src/menuPlacement.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { menuPlacement } from "./menuPlacement.js";

const btn = (left, top, w = 28, h = 28) => ({ left, top, right: left + w, bottom: top + h });

test("opens below the button, right edges aligned, when there is room", () => {
  assert.deepEqual(menuPlacement(btn(500, 200), 160, 80, 1366, 650), { left: 368, top: 232, placement: "below" });
});

test("flips above the button near the bottom of the window", () => {
  const p = menuPlacement(btn(500, 600), 160, 80, 1366, 650);
  assert.equal(p.placement, "above");
  assert.equal(p.top, 516);
  assert.ok(p.top + 80 <= 600);
});

test("stays inside the window at the left and right edges", () => {
  assert.equal(menuPlacement(btn(10, 100), 160, 80, 1366, 650).left, 8);
  assert.equal(menuPlacement(btn(1350, 100, 40), 160, 80, 1366, 650).left, 1366 - 160 - 8);
});

test("a very short window still keeps the menu on screen", () => {
  const p = menuPlacement(btn(500, 40), 160, 120, 1366, 150);
  assert.ok(p.top >= 8 && p.top + 120 <= 150 - 8 + 1);
});

test("left alignment starts at the button's left edge and still stays on screen", () => {
  assert.equal(menuPlacement(btn(500, 200, 140, 32), 208, 200, 1366, 650, 4, 8, "left").left, 500);
  assert.equal(menuPlacement(btn(1250, 200, 100, 32), 208, 200, 1366, 650, 4, 8, "left").left, 1366 - 208 - 8);
});
