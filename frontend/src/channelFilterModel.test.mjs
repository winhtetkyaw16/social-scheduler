// Run with: node --test frontend/src/channelFilterModel.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { channelFilterMove, channelFilterOptions } from "./bs/channelFilterModel.js";

test("All channels first, then networks in the app's order with their names", () => {
  const opts = channelFilterOptions(["x", "threads", "instagram", "youtube", "facebook", "tiktok", "linkedin"]);
  assert.deepEqual(
    opts.map((o) => o.label),
    ["All channels", "Instagram", "Facebook Page", "LinkedIn", "TikTok", "YouTube", "Threads", "X"],
  );
  assert.equal(opts[0].value, "all");
});

test("duplicates and twitter collapse into one X row; empty input keeps All channels", () => {
  assert.deepEqual(channelFilterOptions(["twitter", "x", "x"]).map((o) => o.value), ["all", "x"]);
  assert.deepEqual(channelFilterOptions([]), [{ value: "all", label: "All channels" }]);
  assert.deepEqual(channelFilterOptions(null), [{ value: "all", label: "All channels" }]);
});

test("the single-network variant has no All channels row", () => {
  assert.deepEqual(
    channelFilterOptions(["facebook", "instagram", "twitter"], { includeAll: false }).map((o) => [o.value, o.label]),
    [
      ["instagram", "Instagram"],
      ["facebook", "Facebook Page"],
      ["x", "X"],
    ],
  );
  assert.deepEqual(channelFilterOptions([], { includeAll: false }), []);
});

test("arrow keys wrap, Home/End jump, other keys do nothing", () => {
  assert.equal(channelFilterMove(0, "ArrowDown", 4), 1);
  assert.equal(channelFilterMove(3, "ArrowDown", 4), 0);
  assert.equal(channelFilterMove(0, "ArrowUp", 4), 3);
  assert.equal(channelFilterMove(2, "Home", 4), 0);
  assert.equal(channelFilterMove(0, "End", 4), 3);
  assert.equal(channelFilterMove(1, "a", 4), null);
  assert.equal(channelFilterMove(0, "ArrowDown", 0), null);
});
