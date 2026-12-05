/** Dashboard numbers from real posts and insight snapshots (blue-slate screens 01-02). No React. */
import { engagementsOf, postTime } from "./accountStats.js";
import { chartOrder } from "./networks.js";

const DAY = 24 * 60 * 60 * 1000;
const WAITING = new Set(["scheduled", "queued", "publishing"]);

/** [start, end) of the selected range and the same-length range before it. */
export function rangeWindow(days, now = Date.now()) {
  const end = now;
  const start = end - days * DAY;
  return { start, end, prevStart: start - days * DAY };
}

/** KPI counts: posts going out in the next `days` and posts published in the last `days`. */
export function kpiCounts(posts = [], days = 7, now = Date.now()) {
  const list = (Array.isArray(posts) ? posts : []).filter(Boolean);
  const { start, prevStart } = rangeWindow(days, now);
  const ahead = now + days * DAY;
  const scheduled = list.filter((p) => {
    const t = postTime(p);
    return WAITING.has(p.status) && t != null && t >= now && t < ahead;
  }).length;
  const scheduledBefore = list.filter((p) => {
    const t = postTime(p);
    return p.status !== "draft" && t != null && t >= start && t < now;
  }).length;
  const published = list.filter((p) => {
    const t = postTime(p);
    return p.status === "published" && t != null && t >= start && t <= now;
  }).length;
  const publishedBefore = list.filter((p) => {
    const t = postTime(p);
    return p.status === "published" && t != null && t >= prevStart && t < start;
  }).length;
  const later = list.filter((p) => {
    const t = postTime(p);
    if (!WAITING.has(p.status) || t == null || t < now) return false;
    const d = new Date(now);
    d.setHours(24, 0, 0, 0);
    return t < d.getTime();
  }).length;
  return { scheduled, scheduledBefore, published, publishedBefore, laterToday: later };
}

/**
 * "Posts this week": Monday-Sunday of the week containing `now`, each day stacked by network.
 * Published posts are solid, waiting posts are faded. `planned` counts both; `done` = published.
 */
export function weekStacks(posts = [], accounts = [], now = Date.now()) {
  const byId = new Map((accounts || []).map((a) => [a.id, a]));
  const today = new Date(now);
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return { date: d, parts: {}, total: 0 };
  });
  const networks = new Set();
  let planned = 0;
  let done = 0;
  for (const post of posts || []) {
    if (!post || !(post.status === "published" || WAITING.has(post.status) || post.status === "failed")) continue;
    const t = postTime(post);
    if (t == null) continue;
    const index = Math.floor((new Date(t).setHours(0, 0, 0, 0) - monday.getTime()) / DAY);
    if (index < 0 || index > 6) continue;
    const net = byId.get(post.connected_account_id)?.platform || "other";
    networks.add(net);
    const kind = post.status === "published" ? "done" : post.status === "failed" ? "failed" : "planned";
    const slot = (days[index].parts[net] ||= { done: 0, planned: 0, failed: 0 });
    slot[kind] += 1;
    days[index].total += 1;
    planned += 1;
    if (kind === "done") done += 1;
  }
  const { order } = chartOrder([...networks]);
  return { days, order, planned, done, max: Math.max(1, ...days.map((d) => d.total)) };
}

/**
 * "Best times to post": 7 days x 8 two-hour slots from 6 AM to 10 PM, average engagements of
 * published posts that went out in that slot (posts outside those hours are left out). Needs at least `minPosts` posts with numbers, else `ready` is false.
 */
export function bestTimes(posts = [], latestByPost = {}, { minPosts = 8 } = {}) {
  const sum = Array.from({ length: 7 }, () => Array(8).fill(0));
  const cnt = Array.from({ length: 7 }, () => Array(8).fill(0));
  let used = 0;
  for (const post of posts || []) {
    if (post?.status !== "published") continue;
    const eng = engagementsOf(latestByPost[post.id]);
    const t = postTime(post);
    if (eng == null || t == null) continue;
    const d = new Date(t);
    const day = (d.getDay() + 6) % 7;
    if (d.getHours() < 6 || d.getHours() >= 22) continue;
    const slot = Math.floor((d.getHours() - 6) / 2);
    sum[day][slot] += eng;
    cnt[day][slot] += 1;
    used += 1;
  }
  const avg = sum.map((row, i) => row.map((v, j) => (cnt[i][j] ? v / cnt[i][j] : 0)));
  const max = Math.max(0, ...avg.flat());
  const level = avg.map((row) => row.map((v) => (max ? Math.min(4, Math.ceil((v / max) * 4)) : 0)));
  const cells = [];
  avg.forEach((row, i) => row.forEach((v, j) => v > 0 && cells.push({ day: i, slot: j, value: v })));
  cells.sort((a, b) => b.value - a.value);
  const overall = used ? avg.flat().reduce((a, b) => a + b, 0) / Math.max(1, avg.flat().filter(Boolean).length) : 0;
  const top = cells.slice(0, 3).map((c, i) => ({ ...c, rank: i + 1, lift: overall ? c.value / overall - 1 : 0 }));
  return { ready: used >= minPosts, used, level, top };
}

export const SLOT_LABELS = ["6 AM", "8 AM", "10 AM", "12 PM", "2 PM", "4 PM", "6 PM", "8 PM"];
export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Impressions etc. by network for the "Where it came from" bar. */
export function byNetwork(posts = [], accounts = [], latestByPost = {}, metric = "impressions", window) {
  const byId = new Map((accounts || []).map((a) => [a.id, a]));
  const totals = {};
  for (const post of posts || []) {
    if (post?.status !== "published") continue;
    const t = postTime(post);
    if (window && (t == null || t < window.start || t > window.end)) continue;
    const snap = latestByPost[post.id];
    const value = metric === "engagements" ? engagementsOf(snap) : snap?.[metric];
    if (typeof value !== "number") continue;
    const net = byId.get(post.connected_account_id)?.platform || "other";
    totals[net] = (totals[net] || 0) + value;
  }
  const { order, gap } = chartOrder(Object.keys(totals));
  return { parts: order.map((net) => ({ key: net, value: totals[net] })), gap };
}

/** Get started checklist from what we can check. Unknown steps stay unticked. */
export function getStartedSteps({ accounts = [], posts = [], slots = null, drafts = 0 } = {}) {
  return [
    { id: "connect", label: "Connect your first channel", done: accounts.length > 0, go: "accounts" },
    { id: "post", label: "Create your first post", done: posts.length > 0 || drafts > 0, go: "studio" },
    { id: "times", label: "Set your posting times", done: Array.isArray(slots) && slots.length > 0, go: "queue" },
    { id: "invite", label: "Invite a teammate", done: false, go: "team" },
    { id: "brand", label: "Set up your Bio Link page", done: false, go: "biolink" },
  ];
}
