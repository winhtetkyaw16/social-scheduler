/**
 * Numbers for the Account overview panel, Dashboard and Analytics, computed only from data the
 * app already has: posts and the per-post insight snapshots the backend stores. Anything we do
 * not have (followers, link clicks for some networks) is reported as null so the UI can say
 * "Not available" instead of inventing a figure. No React.
 */

const WAITING = new Set(["scheduled", "queued", "publishing"]);
const DAY = 24 * 60 * 60 * 1000;

function ts(value) {
  const t = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
}

/** When a post went (or goes) out: published time if known, else the scheduled time. */
export function postTime(post) {
  return ts(post?.published_at) ?? ts(post?.scheduled_at) ?? ts(post?.created_at);
}

/** The account's posts, newest first, with counts for each tab. */
export function accountPosts(posts = [], accountId) {
  const mine = (Array.isArray(posts) ? posts : [])
    .filter((post) => post && post.connected_account_id === accountId && post.status !== "archived")
    .sort((a, b) => (postTime(b) ?? 0) - (postTime(a) ?? 0));
  const count = (test) => mine.filter(test).length;
  return {
    all: mine,
    counts: {
      all: mine.length,
      published: count((post) => post.status === "published"),
      scheduled: count((post) => WAITING.has(post.status)),
      failed: count((post) => post.status === "failed"),
    },
  };
}

/** Filter for the Posts tab segment. */
export function filterPostsBy(posts = [], tab = "all") {
  if (tab === "published") return posts.filter((post) => post.status === "published");
  if (tab === "scheduled") return posts.filter((post) => WAITING.has(post.status));
  if (tab === "failed") return posts.filter((post) => post.status === "failed");
  return posts;
}

function sumOrNull(rows, key) {
  const values = rows.map((row) => row?.[key]).filter((v) => typeof v === "number" && Number.isFinite(v));
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

/** Likes + comments + shares + saves for one snapshot (null when the network reported none of them). */
export function engagementsOf(snapshot) {
  if (!snapshot) return null;
  const parts = ["likes", "comments", "shares", "saves"]
    .map((key) => snapshot[key])
    .filter((v) => typeof v === "number" && Number.isFinite(v));
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
}

/**
 * Totals from the latest snapshot of each post, split into the current window and the one before
 * it (for "vs previous N days"). `latestByPost` maps post id -> latest snapshot (or null).
 */
export function insightTotals(posts = [], latestByPost = {}, { days = 30, now = Date.now() } = {}) {
  const end = now;
  const start = end - days * DAY;
  const prevStart = start - days * DAY;
  const rowsIn = (from, to) =>
    posts
      .filter((post) => post.status === "published")
      .filter((post) => {
        const t = postTime(post);
        return t != null && t > from && t <= to;
      })
      .map((post) => latestByPost[post.id])
      .filter(Boolean);
  const current = rowsIn(start, end);
  const previous = rowsIn(prevStart, start);
  const pack = (rows) => {
    const impressions = sumOrNull(rows, "impressions");
    const reach = sumOrNull(rows, "reach");
    const clicks = sumOrNull(rows, "clicks");
    const eng = rows.map(engagementsOf).filter((v) => v != null);
    const engagements = eng.length ? eng.reduce((a, b) => a + b, 0) : null;
    const base = reach ?? impressions;
    const rate = engagements != null && base ? engagements / base : null;
    return { impressions, reach, clicks, engagements, rate, posts: rows.length };
  };
  const cur = pack(current);
  const prev = pack(previous);
  const delta = (a, b) => (a == null || b == null || b === 0 ? null : (a - b) / b);
  return {
    ...cur,
    hasData: current.length > 0,
    previous: prev,
    change: {
      impressions: delta(cur.impressions, prev.impressions),
      reach: delta(cur.reach, prev.reach),
      engagements: delta(cur.engagements, prev.engagements),
      rate: cur.rate == null || prev.rate == null ? null : cur.rate - prev.rate,
    },
  };
}

/** Published posts per week for the last `weeks` weeks, oldest first: [{ start, count }]. */
export function weeklyActivity(posts = [], { weeks = 4, now = Date.now() } = {}) {
  const out = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const to = now - i * 7 * DAY;
    const from = to - 7 * DAY;
    out.push({
      start: new Date(from + DAY),
      count: posts.filter((post) => {
        if (post.status !== "published") return false;
        const t = postTime(post);
        return t != null && t > from && t <= to;
      }).length,
    });
  }
  return out;
}

/** Daily points (oldest first) of a metric summed over posts published that day. */
export function dailySeries(posts = [], latestByPost = {}, { days = 30, now = Date.now(), metric = "impressions" } = {}) {
  const startOfDay = (t) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const first = startOfDay(now) - (days - 1) * DAY;
  const points = Array.from({ length: days }, (_, i) => ({ t: first + i * DAY, value: 0, has: false }));
  for (const post of posts) {
    if (post.status !== "published") continue;
    const snap = latestByPost[post.id];
    const value = metric === "engagements" ? engagementsOf(snap) : snap?.[metric];
    if (typeof value !== "number") continue;
    const t = postTime(post);
    if (t == null) continue;
    const index = Math.floor((startOfDay(t) - first) / DAY);
    if (index < 0 || index >= days) continue;
    points[index].value += value;
    points[index].has = true;
  }
  return points;
}

/** Top posts by reach (falls back to impressions), only posts that have numbers. */
export function bestPosts(posts = [], latestByPost = {}, limit = 3) {
  return posts
    .filter((post) => post.status === "published" && latestByPost[post.id])
    .map((post) => {
      const snap = latestByPost[post.id];
      return { post, snap, score: snap.reach ?? snap.impressions ?? engagementsOf(snap) ?? 0 };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Short, plain-language lines about how an account is doing. Only facts we can back up. */
export function healthLines(account, { counts, activity, totals } = {}) {
  const lines = [];
  if (account?.needs_reconnect) {
    lines.push({ tone: "bad", text: "This channel needs reconnecting before posts can go out." });
  }
  if (counts?.failed) {
    lines.push({
      tone: "bad",
      text: `${counts.failed} post${counts.failed === 1 ? "" : "s"} couldn't go out. Try again from the Posts tab.`,
    });
  }
  if (totals?.change?.impressions != null && totals.change.impressions > 0) {
    lines.push({ tone: "good", text: "More people saw your posts than the month before." });
  }
  const recent = (activity || []).slice(-4).reduce((a, b) => a + b.count, 0);
  if (recent > 0) {
    const perWeek = Math.round((recent / Math.max(1, (activity || []).slice(-4).length)) * 10) / 10;
    lines.push({ tone: "good", text: `You're posting about ${perWeek} time${perWeek === 1 ? "" : "s"} a week.` });
  } else {
    lines.push({ tone: "info", text: "Nothing went out in the last 4 weeks." });
  }
  if (counts?.scheduled) {
    lines.push({ tone: "good", text: `${counts.scheduled} post${counts.scheduled === 1 ? " is" : "s are"} lined up to go out.` });
  }
  return lines.slice(0, 3);
}

/** 1234 -> "1,234"; 12345 -> "12.3K"; null -> "—". */
export function compact(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${(value / 1e6).toFixed(abs >= 1e7 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (abs >= 1e4) return `${(value / 1e3).toFixed(abs >= 1e5 ? 0 : 1).replace(/\.0$/, "")}K`;
  return Math.round(value).toLocaleString("en-US");
}

/** 0.0734 -> "7.3%". */
export function percent(value, digits = 1) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}
