import test from "node:test";
import assert from "node:assert/strict";
import {
  NAV_GROUPS,
  menuUnreadDot,
  navBadge,
  navItemFor,
  navItemHeight,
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
    ["Channels", "Team", "Settings"],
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
  assert.equal(navItemHeight("desktop"), 32);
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
