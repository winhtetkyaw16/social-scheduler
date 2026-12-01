// Ordering helpers for the Queue view tabs.
// Published and Failed are history: newest day first, newest post first inside each day.
// Scheduled and Queued are upcoming: soonest first.

export const NEWEST_FIRST_TABS = new Set(["published", "failed"]);

export function queueDateKey(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function queueTimeFor(post, tab) {
  if (tab === "published")
    return post?.published_at || post?.scheduled_at || post?.created_at || null;
  return post?.scheduled_at || post?.published_at || post?.created_at || null;
}

function ms(value) {
  const timestampMs = new Date(value || 0).getTime();
  return Number.isNaN(timestampMs) ? 0 : timestampMs;
}

// Returns [[dayKey, { d, items }], ...] in display order for the given tab.
export function groupQueuePosts(posts, tab) {
  const dir = NEWEST_FIRST_TABS.has(tab) ? -1 : 1;
  const sorted = (Array.isArray(posts) ? posts : [])
    .slice()
    .sort((x, y) => dir * (ms(queueTimeFor(x, tab)) - ms(queueTimeFor(y, tab))));
  const groups = new Map();
  for (const p of sorted) {
    const d = new Date(queueTimeFor(p, tab) || 0);
    const dayKey = queueDateKey(d);
    if (!groups.has(dayKey)) groups.set(dayKey, { d, items: [] });
    groups.get(dayKey).items.push(p);
  }
  return [...groups.entries()].sort((a, b) => dir * a[0].localeCompare(b[0]));
}

// Blue-slate Queue tabs, left to right: Queue | Drafts | Sent | Couldn't post (Queue is the default).
export const QUEUE_TABS = [
  ["queue", "Queue"],
  ["drafts", "Drafts"],
  ["sent", "Sent"],
  ["failed", "Couldn\u2019t post"],
];
// Page title per tab: the same words as the tab label.
export function queueTitle(tab) {
  const id = normalizeQueueTab(tab);
  return QUEUE_TABS.find(([key]) => key === id)[1];
}
// One-line subtitle under the page title, per tab.
export const QUEUE_TAB_SUBTITLES = {
  queue: "Posts go out in order at your posting times.",
  drafts: "Drafts stay here until you schedule or delete them. Nothing here will publish.",
  sent: "Posts that have already gone out.",
  failed: "These posts didn\u2019t go out. Fix them or try again.",
};
export function queueSubtitle(tab) {
  return QUEUE_TAB_SUBTITLES[normalizeQueueTab(tab)];
}
export const QUEUE_TAB_STATUSES = {
  queue: ["scheduled", "queued", "publishing"],
  sent: ["published"],
  failed: ["failed"],
};
// Old tab names (links from other screens) map onto the new tabs.
export function normalizeQueueTab(tab) {
  if (tab === "drafts" || tab === "sent" || tab === "failed" || tab === "queue") return tab;
  if (tab === "published") return "sent";
  return "queue";
}
// Ordering key used by groupQueuePosts for a new tab name.
export function orderKeyFor(tab) {
  return tab === "sent" ? "published" : tab === "failed" ? "failed" : "scheduled";
}

/**
 * Add open posting times (unfilled queue slots) into upcoming day groups, sorted by time.
 * Slots on days without posts get their own day. Items: { open: true, id, scheduled_at }.
 */
export function withOpenSlots(groupEntries, openSlots = []) {
  const map = new Map(groupEntries.map(([k, g]) => [k, { d: g.d, items: [...g.items] }]));
  for (const slot of openSlots) {
    if (!slot?.scheduled_at) continue;
    const k = queueDateKey(slot.scheduled_at);
    if (!map.has(k)) map.set(k, { d: new Date(slot.scheduled_at), items: [] });
    map.get(k).items.push({ open: true, id: `open-${slot.connected_account_id || ""}-${slot.scheduled_at}`, scheduled_at: slot.scheduled_at });
  }
  for (const g of map.values()) g.items.sort((a, b) => ms(queueTimeFor(a, "scheduled")) - ms(queueTimeFor(b, "scheduled")));
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

/** Saved posting times grouped Mon..Sun: [{ weekday, times: ["09:00", ...] }]. */
export function slotsByWeekday(slots = []) {
  return Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    times: [...new Set(slots.filter((s) => s.weekday === weekday).map((s) => s.time_local))].sort(),
  }));
}
