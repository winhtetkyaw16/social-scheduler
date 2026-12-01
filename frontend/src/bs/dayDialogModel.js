// Pure helpers for the Calendar day dialog (fix16): status, counts, channel chips, filtering,
// time groups and past/future day. No React, so node --test can cover it.
import { NETWORK_LABEL } from "./networks.js";

/** Three card states: "published" (green), "scheduled" (blue/neutral) and "failed" (red, "Couldn't post"). */
export function dayStatus(post) {
  const s = post?.status;
  if (s === "failed") return "failed";
  if (s === "published") return "published";
  return "scheduled";
}

export const STATUS_LABEL = { published: "Published", scheduled: "Scheduled", failed: "Couldn't post" };

export function placedAt(post) {
  return post?.scheduled_at || post?.published_at || post?.created_at || null;
}

export function normPlatform(p) {
  return p === "twitter" ? "x" : p || "";
}

export function postPlatform(post, accounts = []) {
  const acc = (accounts || []).find((a) => a && a.id === post?.connected_account_id);
  return normPlatform(acc?.platform || post?.preview_platform || "");
}

export function networkName(platform) {
  return NETWORK_LABEL[normPlatform(platform)] || "Channel";
}

export function dayCounts(posts = []) {
  const c = { total: 0, published: 0, scheduled: 0, failed: 0 };
  for (const p of posts || []) {
    if (!p) continue;
    c.total += 1;
    c[dayStatus(p)] += 1;
  }
  return c;
}

/** "12 posts · 12 published" plus "· N scheduled" / "· N couldn't post" only when present. */
export function daySummaryParts(counts) {
  const c = counts || { total: 0 };
  const lead = `${c.total} post${c.total === 1 ? "" : "s"}`;
  const rest = [];
  if (c.published) rest.push(`${c.published} published`);
  if (c.scheduled) rest.push(`${c.scheduled} scheduled`);
  if (c.failed) rest.push(`${c.failed} couldn't post`);
  return { lead, rest };
}
export function daySummary(counts) {
  const { lead, rest } = daySummaryParts(counts);
  return [lead, ...rest].join(" · ");
}

/** "All N" first, then one chip per network present that day, in order of first post. */
export function channelChips(posts = [], accounts = []) {
  const order = [];
  const counts = {};
  for (const p of posts || []) {
    const k = postPlatform(p, accounts);
    if (!k) continue;
    if (!(k in counts)) {
      counts[k] = 0;
      order.push(k);
    }
    counts[k] += 1;
  }
  return [
    { id: "all", label: "All", count: (posts || []).filter(Boolean).length },
    ...order.map((k) => ({ id: k, platform: k, label: networkName(k), count: counts[k] })),
  ];
}

export function filterByChannel(posts = [], accounts = [], channel = "all") {
  if (!channel || channel === "all") return (posts || []).filter(Boolean);
  return (posts || []).filter((p) => p && postPlatform(p, accounts) === channel);
}

/** Sort by time and group posts sharing the same minute under one heading. */
export function groupByTime(posts = [], fmt = defaultTime) {
  const sorted = (posts || [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => new Date(placedAt(a) || 0) - new Date(placedAt(b) || 0));
  const groups = [];
  for (const p of sorted) {
    const t = placedAt(p);
    const d = t ? new Date(t) : null;
    const key = d && !Number.isNaN(d.getTime()) ? `${d.getHours()}:${d.getMinutes()}` : "none";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.posts.push(p);
    else groups.push({ key, label: d && key !== "none" ? fmt(d) : "No time", posts: [p] });
  }
  return groups;
}

function defaultTime(d) {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}
/** True when the day is before today (local time). Today and later days can take a new post. */
export function isPastDay(date, now = new Date()) {
  return startOfDay(date) < startOfDay(now);
}

export const PAST_DAY_NOTE = "This day has already passed, so you can't add a new post here.";
export const NEW_POST_LABEL = "New post on this day";

export function isVideoUrl(url = "") {
  const u = String(url || "");
  return /^data:video\//i.test(u) || /\.(mp4|mov|m4v|webm|avi|mkv)(\?|#|$)/i.test(u);
}

/** First media item for the card thumbnail, or null when the post is text only. */
export function cardMedia(post) {
  const url = (Array.isArray(post?.media_urls) ? post.media_urls : []).find(Boolean);
  if (!url) return null;
  return { url, video: isVideoUrl(url) };
}

/** Scheduled posts can be edited from the dialog; published and failed ones only open. */
export function canEditFromDay(post) {
  return dayStatus(post) === "scheduled" && post?.status !== "publishing";
}

export function dayHeading(date, locale = undefined) {
  const d = new Date(date);
  return {
    kicker: d.toLocaleDateString(locale, { month: "long", year: "numeric" }),
    title: d.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" }),
  };
}
