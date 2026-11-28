import test from "node:test";
import assert from "node:assert/strict";
import { cleanGroups, loadGroups, matchingGroup, saveGroups, togglesFor, upsertGroup } from "./bs/channelGroups.js";

const accounts = [{ id: "a", is_active: true }, { id: "b", is_active: true }, { id: "c", is_active: false }];

test("cleanGroups drops removed channels and empty or broken groups", () => {
  const out = cleanGroups(
    [
      { id: "1", name: " Social ", accountIds: ["a", "c", "zz"] },
      { id: "2", name: "Gone", accountIds: ["c"] },
      { id: 3, name: "bad", accountIds: ["a"] },
      null,
    ],
    accounts,
  );
  assert.deepEqual(out, [{ id: "1", name: "Social", accountIds: ["a"] }]);
});

test("upsertGroup validates names and channels, and replaces by id", () => {
  assert.equal(upsertGroup([], { name: " ", accountIds: ["a"] }).error, "Give this group a name");
  assert.equal(upsertGroup([], { name: "X", accountIds: [] }).error, "Pick at least one channel");
  const { groups, group } = upsertGroup([], { name: "Video", accountIds: ["a", "a", "b"] });
  assert.deepEqual(group.accountIds, ["a", "b"]);
  assert.equal(upsertGroup(groups, { name: "video", accountIds: ["a"] }).error, "You already have a group with this name");
  const renamed = upsertGroup(groups, { id: group.id, name: "Video only", accountIds: ["b"] });
  assert.equal(renamed.groups.length, 1);
  assert.equal(renamed.groups[0].name, "Video only");
});

test("matchingGroup and togglesFor", () => {
  const groups = [{ id: "g", name: "G", accountIds: ["a", "b"] }];
  assert.equal(matchingGroup(groups, ["b", "a"]), "g");
  assert.equal(matchingGroup(groups, ["a"]), "");
  assert.deepEqual(togglesFor(["a", "c"], ["a", "b"]).sort(), ["b", "c"]);
});

test("load and save go through storage and survive bad data", () => {
  const mem = { v: null, getItem() { return this.v; }, setItem(_k, v) { this.v = v; } };
  saveGroups([{ id: "1", name: "S", accountIds: ["a"] }], mem);
  assert.equal(loadGroups(accounts, mem).length, 1);
  mem.v = "{not json";
  assert.deepEqual(loadGroups(accounts, mem), []);
});
