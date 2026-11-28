import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCOUNT_MENU_ITEMS,
  NAV_GROUPS,
  menuUnreadDot,
  navBadge,
  navItemFor,
  navItemHeight,
  CHANNEL_ROW_LIMIT,
  SIDEBAR_COLLAPSED_KEY,
  channelRowLimit,
  readSidebarCollapsed,
  writeSidebarCollapsed,
  channelTooltip,
  sidebarChannels,
  unreadAfterMarkAllRead,
} from "./navModel.js";

test("nav groups, order, and icons match the spec", () => {
  assert.deepEqual(
    NAV_GROUPS.map((group) => group.label),
    ["Workspace", "Insights", "Manage", "More"],
  );
  assert.deepEqual(
    NAV_GROUPS[0].items.map((item) => item.label),
    ["Dashboard", "Create post", "Calendar", "Queue", "Approvals", "Inbox"],
  );
  assert.equal(NAV_GROUPS[0].items.find((item) => item.label === "Inbox").icon, "inbox");
  assert.deepEqual(
    NAV_GROUPS[2].items.map((item) => item.label),
    ["Team"],
  );
  assert.deepEqual(
    NAV_GROUPS[3].items.map((item) => [item.label, item.icon]),
    [
      ["Bio Link", "link"],
      ["Community", "message-square"],
    ],
  );
  const ids = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.id));
  assert.equal(new Set(ids).size, ids.length);
});

test("badges hide at zero, inbox is the strong text-colour badge, and 99+ caps", () => {
  assert.equal(navBadge("queue", { queue: 0 }), null);
  assert.equal(navBadge("inbox", { inbox: 0 }), null);
  assert.deepEqual(navBadge("approvals", { approvals: 3 }), { text: "3", strong: false });
  assert.deepEqual(navBadge("inbox", { inbox: 12 }), { text: "12", strong: true });
  assert.deepEqual(navBadge("inbox", { inbox: 120 }), { text: "99+", strong: true });
  assert.equal(navItemHeight("desktop"), 30);
  assert.equal(navItemHeight("phone"), 40);
  assert.equal(navItemHeight("tablet"), 40);
});

test("inbox badge and the menu dot clear at zero and right after mark all read", () => {
  assert.equal(navBadge("inbox", { inbox: 4 }).text, "4");
  assert.equal(menuUnreadDot(4), true);
  const cleared = unreadAfterMarkAllRead();
  assert.equal(cleared, 0);
  assert.equal(navBadge("inbox", { inbox: cleared }), null);
  assert.equal(menuUnreadDot(cleared), false);
  assert.equal(navBadge("inbox", { inbox: 0 }), null);
  assert.equal(menuUnreadDot(0), false);
  assert.equal(menuUnreadDot(null), false);
});

test("Channels and Settings left the sidebar but stay reachable from the account menu", () => {
  const ids = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.id));
  assert.equal(ids.includes("accounts"), false);
  assert.equal(ids.includes("settings"), false);
  assert.equal(ids.includes("team"), true);
  assert.deepEqual(
    ACCOUNT_MENU_ITEMS.map((item) => [item.id, item.label]),
    [
      ["settings", "Settings"],
      ["accounts", "Manage channels"],
    ],
  );
  for (const group of NAV_GROUPS) assert.ok(group.items.length > 0, `${group.label} is not empty`);
});

test("drafts and media library are not in the sidebar; drafts lights up Queue", () => {
  const ids = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.id));
  assert.equal(ids.includes("drafts"), false);
  assert.equal(ids.includes("media"), false);
  assert.equal(navItemFor("drafts"), "queue");
  assert.equal(navItemFor("week"), "calendar");
  assert.equal(navItemFor("posts"), "calendar");
  assert.equal(navItemFor("inbox"), "inbox");
});

test("your channels: network order, waiting counts, reconnect flag, +N more", () => {
  const accounts = [
    { id: "yt", platform: "youtube", account_name: "Harbor", is_active: true },
    { id: "x", platform: "x", account_name: "Harbor", is_active: true, needs_reconnect: true },
    { id: "ig", platform: "instagram", account_name: "Harbor", is_active: true },
    { id: "fb1", platform: "facebook", account_name: "Harbor Ari", is_active: true },
    { id: "fb2", platform: "facebook", account_name: "Harbor Thonglor", is_active: true },
    { id: "li", platform: "linkedin", account_name: "Harbor", is_active: true },
    { id: "tt", platform: "tiktok", account_name: "Harbor", is_active: true },
    { id: "off", platform: "pinterest", account_name: "Old", is_active: false },
  ];
  const posts = [
    { connected_account_id: "ig", status: "scheduled" },
    { connected_account_id: "ig", status: "queued" },
    { connected_account_id: "ig", status: "published" },
    { connected_account_id: "li", status: "publishing" },
    { connected_account_id: "x", status: "failed" },
  ];
  const { rows, more, hidden } = sidebarChannels(accounts, posts, 6);
  assert.deepEqual(
    rows.map((row) => row.label),
    ["Instagram", "Harbor Ari", "Harbor Thonglor", "X", "LinkedIn", "TikTok"],
  );
  assert.equal(more, 1);
  assert.deepEqual(hidden.map((row) => row.id), ["yt"]);
  assert.equal(rows[0].scheduled, 2);
  assert.equal(rows.find((row) => row.id === "li").scheduled, 1);
  assert.equal(rows.find((row) => row.id === "x").reconnect, true);
  assert.equal(rows.find((row) => row.id === "x").scheduled, 0);
  assert.deepEqual(sidebarChannels([], [], 6), { rows: [], hidden: [], more: 0 });
  assert.deepEqual(sidebarChannels(null, null), { rows: [], hidden: [], more: 0 });
});

test("channelTooltip names the channel and flags reconnect or waiting posts", () => {
  const acc = { id: "a", platform: "instagram", account_name: "Harbor Coffee Co." };
  assert.equal(channelTooltip({ account: acc, reconnect: false, scheduled: 0 }), "Harbor Coffee Co. \u00b7 Instagram");
  assert.equal(
    channelTooltip({ account: acc, reconnect: true, scheduled: 3 }),
    "Harbor Coffee Co. \u00b7 Instagram \u2014 needs reconnecting",
  );
  assert.equal(
    channelTooltip({ account: { platform: "x" }, reconnect: false, scheduled: 2 }),
    "X \u2014 2 waiting to go out",
  );
  assert.equal(channelTooltip(null), "");
});

test("sidebar channel row shows every channel up to the limit", () => {
  const accounts = Array.from({ length: 10 }, (_, i) => ({ id: `a${i}`, platform: "instagram", account_name: `A${i}` }));
  const { rows, more } = sidebarChannels(accounts, [], CHANNEL_ROW_LIMIT);
  assert.equal(rows.length, 10);
  assert.equal(more, 0);
});

test("sidebar collapsed state is remembered and survives broken storage", () => {
  const data = {};
  const storage = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
  assert.equal(readSidebarCollapsed(storage), false);
  writeSidebarCollapsed(storage, true);
  assert.equal(data[SIDEBAR_COLLAPSED_KEY], "1");
  assert.equal(readSidebarCollapsed(storage), true);
  writeSidebarCollapsed(storage, false);
  assert.equal(readSidebarCollapsed(storage), false);
  const broken = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
  assert.equal(readSidebarCollapsed(broken), false);
  assert.doesNotThrow(() => writeSidebarCollapsed(broken, true));
  assert.equal(readSidebarCollapsed(null), false);
  assert.equal(channelRowLimit(true), 2);
  assert.equal(channelRowLimit(false), CHANNEL_ROW_LIMIT);
});
