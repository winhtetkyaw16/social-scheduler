import test from "node:test";
import assert from "node:assert/strict";
import { bluesAdjacent, chartOrder, networkColor } from "./bs/networks.js";

test("TikTok separates Facebook and LinkedIn by default", () => {
  const { order, gap } = chartOrder(["linkedin", "facebook", "tiktok", "instagram"]);
  assert.deepEqual(order, ["instagram", "facebook", "tiktok", "linkedin"]);
  assert.equal(gap, false);
});

test("another network is moved between the blues when TikTok is missing", () => {
  for (const list of [
    ["facebook", "linkedin", "x"],
    ["facebook", "linkedin", "youtube", "pinterest"],
    ["instagram", "facebook", "linkedin"],
  ]) {
    const { order, gap } = chartOrder(list);
    assert.equal(bluesAdjacent(order), false, order.join(","));
    assert.equal(gap, false);
    assert.equal(order.length, list.length);
  }
});

test("only the two blues: flagged for a visible gap", () => {
  const { order, gap } = chartOrder(["linkedin", "facebook"]);
  assert.deepEqual(order, ["facebook", "linkedin"]);
  assert.equal(gap, true);
});

test("colours use the network tokens; unknown is Other grey", () => {
  assert.equal(networkColor("facebook"), "var(--ch-facebook)");
  assert.equal(networkColor("twitter"), "var(--ch-x)");
  assert.equal(networkColor("mastodon"), "var(--ch-other)");
});
