/** Sidebar order, badge rules and the "Your channels" list (blue-slate spec). No React. */

// Drafts lives under Queue (Queue > Drafts tab) and Media library is no longer in the nav.
export const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { id: "home", label: "Dashboard", icon: "home" },
      { id: "studio", label: "Create post", icon: "plus" },
      { id: "calendar", label: "Calendar", icon: "calendar" },
      { id: "queue", label: "Queue", icon: "list" },
      { id: "approvals", label: "Approvals", icon: "check-circle" },
      { id: "inbox", label: "Inbox", icon: "inbox" },
    ],
  },
  { label: "Insights", items: [{ id: "analytics", label: "Analytics", icon: "bar-chart" }] },
  // Channels and Settings moved out of the sidebar: see ACCOUNT_MENU_ITEMS.
  { label: "Manage", items: [{ id: "team", label: "Team", icon: "users" }] },
  {
    label: "More",
    items: [
      { id: "biolink", label: "Bio Link", icon: "link" },
      { id: "community", label: "Community", icon: "message-square" },
    ],
  },
];

/**
 * Account menus (top-right avatar and the sidebar "..." menu). Channels is also reachable from
 * the "Manage" link next to "Your channels" and the channel avatars / "+" circle.
 */
export const ACCOUNT_MENU_ITEMS = [
  { id: "settings", label: "Settings", icon: "settings" },
  { id: "accounts", label: "Manage channels", icon: "share-2" },
];

/** Which sidebar item lights up for a screen that has no item of its own. */
export function navItemFor(tab) {
  if (tab === "drafts") return "queue";
  if (tab === "week" || tab === "posts") return "calendar";
  return tab;
}

export function navBadge(id, counts = {}) {
  const n = Number(counts[id]) || 0;
  if (n <= 0) return null;
  return { text: n > 99 ? "99+" : String(n), strong: id === "inbox" };
}

/** The phone menu dot is only present while Inbox still has unread comments. */
export function menuUnreadDot(unread) {
  return Math.max(0, Number(unread) || 0) > 0;
}

/** Mark all read clears the sidebar badge and the menu dot immediately. */
export function unreadAfterMarkAllRead() {
  return 0;
}

/** Desktop items are 32px. The phone and tablet drawer uses 40px. */
export function navItemHeight(tier) {
  return tier === "desktop" ? 32 : 40;
}

const NETWORK_NAMES = {
  instagram: "Instagram",
  facebook: "Facebook Page",
  x: "X",
  twitter: "X",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
  pinterest: "Pinterest",
};
const NETWORK_ORDER = ["instagram", "facebook", "x", "linkedin", "tiktok", "youtube", "threads", "pinterest"];
const WAITING = new Set(["scheduled", "queued", "publishing"]);

/**
 * Rows for the sidebar "Your channels" list: active accounts in network order, each with the
 * number of posts still waiting to go out and whether it needs reconnecting. The first `limit`
 * rows are shown; `more` is how many are folded under "+N more".
 * When one network has several accounts the account name is shown instead of the network name.
 */
export function sidebarChannels(accounts = [], posts = [], limit = 6) {
  const active = (Array.isArray(accounts) ? accounts : []).filter(
    (account) => account && account.is_active !== false,
  );
  const perNetwork = active.reduce((acc, account) => {
    acc[account.platform] = (acc[account.platform] || 0) + 1;
    return acc;
  }, {});
  const waiting = (Array.isArray(posts) ? posts : []).reduce((acc, post) => {
    if (post && WAITING.has(post.status)) {
      acc[post.connected_account_id] = (acc[post.connected_account_id] || 0) + 1;
    }
    return acc;
  }, {});
  const rank = (platform) => {
    const index = NETWORK_ORDER.indexOf(platform);
    return index === -1 ? NETWORK_ORDER.length : index;
  };
  const rows = active
    .slice()
    .sort(
      (a, b) =>
        rank(a.platform) - rank(b.platform) ||
        String(a.account_name || "").localeCompare(String(b.account_name || "")),
    )
    .map((account) => ({
      id: account.id,
      account,
      label:
        perNetwork[account.platform] > 1
          ? account.account_name || NETWORK_NAMES[account.platform] || account.platform
          : NETWORK_NAMES[account.platform] || account.account_name || account.platform,
      scheduled: waiting[account.id] || 0,
      reconnect: Boolean(account.needs_reconnect),
    }));
  const max = Math.max(0, Number(limit) || 0);
  return { rows: rows.slice(0, max), hidden: rows.slice(max), more: Math.max(0, rows.length - max) };
}

/** Sidebar "Your channels" row: show this many avatar circles before a "+N" toggle. */
export const CHANNEL_ROW_LIMIT = 24;

/** Tooltip / accessible name for one avatar circle in the sidebar channel row. */
export function channelTooltip(row) {
  if (!row || !row.account) return "";
  const account = row.account;
  const network = NETWORK_NAMES[account.platform] || account.platform || "";
  const name = account.account_name || network;
  const parts = [name === network ? network : `${name} \u00b7 ${network}`];
  if (row.reconnect) parts.push("needs reconnecting");
  else if (row.scheduled) parts.push(`${row.scheduled} waiting to go out`);
  return parts.join(" \u2014 ");
}

/** Desktop sidebar collapsed (icon-only rail) state, remembered in this browser. */
export const SIDEBAR_COLLAPSED_KEY = "sc_sidebar_collapsed";

export function readSidebarCollapsed(storage) {
  try {
    return storage?.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(storage, collapsed) {
  try {
    storage?.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    /* private mode or full storage: keep the in-memory state only */
  }
}

/** How many channel circles fit before "+N" in the sidebar: fewer on the narrow rail. */
export function channelRowLimit(collapsed) {
  return collapsed ? 3 : CHANNEL_ROW_LIMIT;
}
