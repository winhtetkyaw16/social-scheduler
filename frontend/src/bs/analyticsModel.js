// Analytics numbers (screen 17) from stored per-post insight snapshots. No React.
import { engagementsOf, postTime } from "./accountStats.js";
import { chartOrder } from "./networks.js";

function inWindow(post, win) {
  const t = postTime(post);
  return t != null && (!win || (t > win.start && t <= win.end));
}

/**
 * One row per connected account with published posts in the window: impressions, engagements,
 * rate (engagements / reach, else impressions) and share of all impressions. Rows without any
 * numbers keep `null` so the page can say "Not available" instead of 0.
 */
export function channelRows(posts = [], accounts = [], latestByPost = {}, win = null) {
  const rows = new Map();
  for (const account of accounts || []) {
    if (account?.is_active === false) continue;
    rows.set(account.id, { account, posts: 0, impressions: null, reach: null, engagements: null });
  }
  for (const post of posts || []) {
    if (post?.status !== "published" || !inWindow(post, win)) continue;
    const row = rows.get(post.connected_account_id);
    if (!row) continue;
    row.posts += 1;
    const snap = latestByPost[post.id];
    if (!snap) continue;
    if (typeof snap.impressions === "number") row.impressions = (row.impressions || 0) + snap.impressions;
    if (typeof snap.reach === "number") row.reach = (row.reach || 0) + snap.reach;
    const eng = engagementsOf(snap);
    if (eng != null) row.engagements = (row.engagements || 0) + eng;
  }
  const list = [...rows.values()];
  const total = list.reduce((sum, r) => sum + (r.impressions || 0), 0);
  for (const r of list) {
    const base = r.reach ?? r.impressions;
    r.rate = r.engagements != null && base ? r.engagements / base : null;
    r.share = total && r.impressions != null ? r.impressions / total : null;
  }
  // Busiest first, then nudge rows so Facebook and LinkedIn bars never sit next to each other.
  list.sort((a, b) => (b.impressions ?? -1) - (a.impressions ?? -1) || b.posts - a.posts);
  return separateBlues(list, (r) => r.account.platform);
}

const BLUES = new Set(["facebook", "linkedin"]);

/** Moves the nearest other network between a Facebook row and a LinkedIn row when it can. */
export function separateBlues(list, keyOf = (x) => x) {
  const out = [...list];
  for (let i = 0; i < out.length - 1; i += 1) {
    const a = keyOf(out[i]);
    const b = keyOf(out[i + 1]);
    if (!(BLUES.has(a) && BLUES.has(b) && a !== b)) continue;
    const j = out.findIndex((x, k) => k > i + 1 && !BLUES.has(keyOf(x)));
    if (j < 0) break;
    const [moved] = out.splice(j, 1);
    out.splice(i + 1, 0, moved);
  }
  return out;
}

/** Top published posts by impressions (falls back to reach, then engagements). */
export function topPosts(posts = [], latestByPost = {}, win = null, limit = 5) {
  return (posts || [])
    .filter((p) => p?.status === "published" && inWindow(p, win) && latestByPost[p.id])
    .map((post) => {
      const snap = latestByPost[post.id];
      const value = snap.impressions ?? snap.reach ?? engagementsOf(snap);
      const label = snap.impressions != null ? "Impressions" : snap.reach != null ? "Reach" : "Engagements";
      return { post, value, label };
    })
    .filter((r) => r.value != null && r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

/** Network bars for "Share of impressions" in an order where Facebook and LinkedIn aren't side by side. */
export function shareByNetwork(rows = []) {
  const totals = {};
  for (const r of rows) {
    if (r.impressions == null) continue;
    totals[r.account.platform] = (totals[r.account.platform] || 0) + r.impressions;
  }
  const { order } = chartOrder(Object.keys(totals));
  return order.map((key) => ({ key, value: totals[key] }));
}

function cell(value) {
  const text = value == null ? "" : String(value);
  // Spreadsheet apps run cells that start with = + - @ as formulas; prefix them so they stay text.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** CSV for "Download report": one line per post in the window, with its latest numbers. */
export function reportCsv(posts = [], accounts = [], latestByPost = {}, win = null) {
  const byId = new Map((accounts || []).map((a) => [a.id, a]));
  const head = ["channel", "account", "status", "scheduled_at", "published_at", "impressions", "reach", "engagements", "clicks", "content"];
  const lines = (posts || [])
    .filter((p) => p && p.status !== "draft" && inWindow(p, win))
    .map((p) => {
      const a = byId.get(p.connected_account_id);
      const s = latestByPost[p.id] || {};
      return [a?.platform || "", a?.account_name || "", p.status, p.scheduled_at || "", p.published_at || "", s.impressions ?? "", s.reach ?? "", engagementsOf(s) ?? "", s.clicks ?? "", (p.content || "").replace(/\s+/g, " ")];
    });
  return [head, ...lines].map((r) => r.map(cell).join(",")).join("\n");
}
