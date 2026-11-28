// Signed-in pages besides the composer: dashboard, analytics, settings, team, library, and onboarding.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Bell, CheckCircle2, CreditCard, Settings as SettingsIcon } from "lucide-react";
import {
  Ch,
  meta,
  Avatar,
  AccountAvatar,
  IdAvatar,
  accountDisplayName,
  StatusBadge,
  Empty,
  PageHead,
  Seg,
  Tabs,
  fmtTime,
  fmtDay,
  postTitle,
  PLATFORM_META,
} from "./ui.jsx";
import {
  PostRowMenu,
  DeletePostModal,
  DeleteFailedToast,
  failedBannerText,
} from "./PostActions.jsx";
import { publishedDeleteController } from "../publishedDelete.js";
import markPng from "../assets/brand/socialcastly-mark-256.png";
import lockupLight from "../assets/brand/socialcastly-lockup-light.png";
import lockupDark from "../assets/brand/socialcastly-lockup-dark.png";
import { selectUpNext, upNextTime, upNextDateParts } from "../upNext.js";

const DAY = 864e5;
const when = (post) => post?.published_at || post?.scheduled_at || post?.created_at;
const isLive = (post) => ["scheduled", "queued", "publishing"].includes(post?.status);
const startOfWeek = (d = new Date()) => {
  const dateValue = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  dateValue.setDate(dateValue.getDate() - ((dateValue.getDay() + 6) % 7));
  return dateValue;
};
const svgIco = (path) => (
  <svg className="ico" viewBox="0 0 24 24">
    {path}
  </svg>
);
const navIcons = {
  plus: svgIco(<path d="M12 5v14M5 12h14" />),
  alert: svgIco(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4M12 16h.01" />
    </>,
  ),
  arrow: svgIco(<path d="M5 12h14M13 6l6 6-6 6" />),
  retry: svgIco(
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </>,
  ),
  upload: svgIco(
    <>
      <path d="M12 16V4M6 10l6-6 6 6" />
      <path d="M4 20h16" />
    </>,
  ),
  download: svgIco(
    <>
      <path d="M12 4v12M6 10l6 6 6-6" />
      <path d="M4 20h16" />
    </>,
  ),
  lock: svgIco(
    <>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>,
  ),
  more: svgIco(
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>,
  ),
};
function splitTime(v) {
  const timeLabel = fmtTime(v);
  return [timeLabel.replace(/\s?(AM|PM)/i, ""), (timeLabel.match(/AM|PM/i) || [""])[0]];
}

function PostRow({ post, account, onOpen, onRetry, onDelete }) {
  const when2 = upNextDateParts(upNextTime(post));
  return (
    <div className="post">
      <div className="time upnext-when">
        <span className="upnext-date">{when2.date}</span>
        {when2.time && <span className="upnext-time">{when2.time}</span>}
      </div>
      <IdAvatar account={account} size={36} />
      <div className="body">
        <div className="row" style={{ gap: 8, marginBottom: 4 }}>
          <b className="sm">{account ? accountDisplayName(account) : "Account"}</b>
          <StatusBadge status={post.status} post={post} account={account} />
        </div>
        <div className="txt">{post.content || "Untitled post"}</div>
        {post.status === "failed" && (
          <div className="row xs" style={{ gap: 4, color: "var(--error)", marginTop: 8 }}>
            <AlertCircle size={14} aria-hidden="true" style={{ flex: "none" }} />
            {failedBannerText(post, account)}
          </div>
        )}
      </div>
      {post.media_urls?.[0] && (
        <img
          className="thumb"
          src={post.media_urls[0]}
          alt=""
          style={{ objectFit: "cover" }}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      )}
      <div className="row" style={{ gap: 6, flex: "none" }}>
        {post.status === "failed" && onRetry && (
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => onRetry(post.id)}
          >
            {navIcons.retry}Retry
          </button>
        )}
        <PostRowMenu
          post={post}
          account={account}
          onEdit={() => onOpen?.()}
          onDelete={onDelete ? () => onDelete(post) : null}
        />
      </div>
    </div>
  );
}

const failedSinceConnect = (account, posts) => {
  const c = Date.parse(account.extra_metadata?.connected_at || account.created_at || 0) || 0;
  return posts.some(
    (post) =>
      post.connected_account_id === account.id &&
      post.status === "failed" &&
      (Date.parse(post.updated_at || post.created_at) || 0) >= c,
  );
};
function healthOf(account, posts) {
  if (account.is_active === false) return ["Paused", ""];
  if (account.needs_reconnect) return ["Needs reconnect", "b-error"];
  if (account.connection_warning) {
    return Date.parse(account.token_expires_at) <= Date.now()
      ? ["Reconnect needed", "b-error"]
      : ["Reconnect soon", "b-warning"];
  }
  const exp = account.token_expires_at ? new Date(account.token_expires_at) : null;
  if (exp && exp < new Date() && !account.has_refresh_token && !("connection_warning" in account))
    return ["Reconnect needed", "b-error"];
  if (
    exp &&
    !account.has_refresh_token &&
    exp - Date.now() < 7 * DAY &&
    !("connection_warning" in account)
  ) {
    const days = Math.max(1, Math.ceil((exp - Date.now()) / DAY));
    return [`Reconnect within ${days} day${days === 1 ? "" : "s"}`, "b-warning"];
  }
  const recentFail = failedSinceConnect(account, posts);
  if (recentFail) return ["Has failed posts", "b-error"];
  return ["Healthy", "b-success"];
}

// "Posts this week": one indigo bar per day; the per-channel split is in each bar's tooltip.
function WeekBars({ posts, accounts, start, days = 7 }) {
  const acc = new Map(accounts.map((a) => [a.id, a]));
  const cols = Array.from({ length: days }, (_, i) => {
    const date = new Date(start);
    date.setDate(date.getDate() + i);
    return date;
  });
  const perDay = cols.map((d) =>
    posts.filter((post) => {
      const w = when(post);
      return w && post.status !== "draft" && new Date(w).toDateString() === d.toDateString();
    }),
  );
  const max = Math.max(1, ...perDay.map((list) => list.length));
  const tooltip = (d, list) => {
    const byNetwork = {};
    list.forEach((post) => {
      const label = meta(acc.get(post.connected_account_id)?.platform).label || "Other";
      byNetwork[label] = (byNetwork[label] || 0) + 1;
    });
    const parts = Object.entries(byNetwork).map(([label, n]) => `${label} ${n}`);
    const day = d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    return `${day}: ${list.length} post${list.length === 1 ? "" : "s"}${parts.length ? ` (${parts.join(", ")})` : ""}`;
  };
  return (
    <div className="card chart-card">
      <h2>Posts this week</h2>
      {perDay.every((list) => list.length === 0) ? (
        <div className="xs subtle" style={{ padding: "40px 0", textAlign: "center" }}>
          No posts scheduled or published this week yet.
        </div>
      ) : (
        <div className="bars wb-bars" style={{ marginTop: 16 }}>
          {cols.map((d, i) => (
            <div key={i} className="wb-col" title={tooltip(d, perDay[i])}>
              <div className="wb-plot">
                {perDay[i].length === 0 ? (
                  <i className="wb-empty" />
                ) : (
                  <i
                    style={{
                      height: `${(perDay[i].length / max) * 100}%`,
                      background: "rgba(99,102,241,.8)",
                    }}
                  />
                )}
              </div>
              <span className="lbl">{d.toLocaleDateString([], { weekday: "short" })}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Dashboard({
  user,
  accounts,
  posts,
  approvals = [],
  goToTab,
  openStudio,
  onRetryPost,
  onOpenPost,
  request,
  onPostDeleted,
}) {
  const [range, setRange] = useState("week");
  const [deleting, setDeleting] = useState(null);
  const [deleteFail, setDeleteFail] = useState(null);
  const [retryingDelete, setRetryingDelete] = useState(false);
  async function retryFailedDelete() {
    if (!deleteFail || !request) return;
    const { post, network } = deleteFail;
    if (publishedDeleteController.isBusy(post.id)) return;
    setRetryingDelete(true);
    const result = await publishedDeleteController.run(request, post);
    setRetryingDelete(false);
    if (result.status === "ok") {
      setDeleteFail(null);
      onPostDeleted?.(post, { remote: true, network });
    }
  }
  const acc = new Map(accounts.map((a) => [a.id, a]));
  const now = new Date();
  const hour = now.getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const first = (user?.full_name || "").split(/\s+/)[0];
  const wk = startOfWeek();
  const wkEnd = new Date(wk.getTime() + 7 * DAY);
  const lastWk = new Date(wk.getTime() - 7 * DAY);
  const rangeStart =
    range === "today"
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
      : range === "week"
        ? wk
        : new Date(now.getFullYear(), now.getMonth(), 1);
  const rangeEnd =
    range === "today"
      ? new Date(rangeStart.getTime() + DAY)
      : range === "week"
        ? wkEnd
        : new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const inR = (p, a, b) => {
    const date = p.scheduled_at && new Date(p.scheduled_at);
    return date && date >= a && date < b;
  };
  const scheduledR = posts.filter((p) => isLive(p) && inR(p, rangeStart, rangeEnd)).length;
  const scheduledLast = posts.filter((p) => inR(p, lastWk, wk) && p.status !== "draft").length;
  const pub30 = posts.filter(
    (post) =>
      post.status === "published" &&
      post.published_at &&
      Date.now() - new Date(post.published_at) < 30 * DAY,
  );
  const failed = posts.filter((p) => p.status === "failed");
  const failedPlats = [
    ...new Set(failed.map((post) => meta(acc.get(post.connected_account_id)?.platform).label)),
  ];
  const queuedCount = posts.filter((p) => p.status === "queued").length;
  // Scheduled, queued and recently failed posts together, earliest first (see upNext.js).
  const upcoming = selectUpNext(posts, now);
  const troubled = accounts
    .map((account) => [account, ...healthOf(account, posts)])
    .filter(([, label]) => label !== "Healthy");
  return (
    <>
      <PageHead
        title={`${greet}${first ? `, ${first}` : ""} 👋`}
        sub={`Here's what's going out across your channels ${range === "today" ? "today" : range === "week" ? "this week" : "this month"}.`}
      >
        <Seg
          value={range}
          onChange={setRange}
          options={[
            ["today", "Today"],
            ["week", "This week"],
            ["month", "Month"],
          ]}
        />
      </PageHead>
      {failed.length > 0 && (
        <div className="alert error">
          {navIcons.alert}
          <div className="grow sm">
            <b>
              {failed.length} post{failed.length === 1 ? "" : "s"} failed to publish
              {failedPlats.length ? ` on ${failedPlats.join(", ")}` : ""}.
            </b>{" "}
            <span className="muted">
              {failedBannerText(failed[0], acc.get(failed[0].connected_account_id))}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => goToTab("queue", { tab: "failed" })}
          >
            Review
          </button>
        </div>
      )}
      <div className="grid g4">
        <div className="card stat">
          <div className="sm muted">
            Scheduled {range === "today" ? "today" : range === "week" ? "this week" : "this month"}
          </div>
          <div className="v">{scheduledR}</div>
          <div className="d">{range === "week" ? `${scheduledLast} last week` : "\u00a0"}</div>
        </div>
        <div className="card stat">
          <div className="sm muted">Published (30d)</div>
          <div className="v">{pub30.length}</div>
          <div className="d">Last 30 days</div>
        </div>
        <div className="card stat">
          <div className="sm muted">Queued</div>
          <div className="v">{queuedCount}</div>
          <div className="d">Waiting for the next free slot</div>
        </div>
        <div className="card stat">
          <div className="sm muted">Failed posts</div>
          <div className="v">{failed.length}</div>
          <div className="d">{failed.length ? "Needs attention" : "All clear"}</div>
        </div>
      </div>
      <div
        className="grid"
        style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", alignItems: "start" }}
      >
        <div className="card">
          <div className="card-head">
            <div>
              <h2>Up next</h2>
              <div className="xs subtle">
                {now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}
              </div>
            </div>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => goToTab("queue")}>
              View queue{navIcons.arrow}
            </button>
          </div>
          {upcoming.length ? (
            upcoming.map((p) => (
              <PostRow
                key={p.id}
                post={p}
                account={acc.get(p.connected_account_id)}
                onOpen={() => (onOpenPost ? onOpenPost(p) : goToTab("queue"))}
                onRetry={onRetryPost}
                onDelete={request ? setDeleting : null}
              />
            ))
          ) : (
            <Empty
              art={<img src={markPng} alt="" style={{ width: 48 }} />}
              title="Nothing scheduled yet"
              text="Schedule your first post and it'll appear here, ready to cast."
              action="Create a post"
              onAction={() => openStudio()}
            />
          )}
        </div>
        <div className="col" style={{ gap: 24 }}>
          <WeekBars posts={posts} accounts={accounts} start={wk} />
          <div className="card card-pad">
            <div className="row between">
              <h2>Waiting for approval</h2>
              {approvals.length > 0 && <span className="badge nodot">{approvals.length}</span>}
            </div>
            <div className="col" style={{ marginTop: 16, gap: 12 }}>
              {approvals.length ? (
                approvals.slice(0, 3).map((a) => (
                  <div key={a.id} className="row">
                    <Avatar name={postTitle(a)} size={32} />
                    <div className="grow">
                      <div className="sm">{postTitle(a)}</div>
                      <div className="xs subtle">{fmtDay(a.updated_at)}</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => goToTab("approvals")}
                    >
                      Review
                    </button>
                  </div>
                ))
              ) : (
                <span className="sm muted">Nothing waiting for review.</span>
              )}
            </div>
          </div>
          <div className="card card-pad">
            <h2>Channel health</h2>
            <div className="col" style={{ marginTop: 16 }}>
              {!accounts.length ? (
                <div className="row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => goToTab("accounts")}
                  >
                    Connect a channel
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => goToTab("onboarding")}
                  >
                    Get started
                  </button>
                </div>
              ) : troubled.length ? (
                troubled.slice(0, 6).map(([account, label, tone]) => (
                  <div key={account.id} className="row">
                    <Ch platform={account.platform} size="" />
                    <span className="grow sm">{account.account_name}</span>
                    <span className={`badge ${tone}`}>{label}</span>
                  </div>
                ))
              ) : (
                <div className="row sm muted" style={{ gap: 8 }}>
                  <CheckCircle2 size={16} aria-hidden="true" style={{ color: "var(--success)" }} />
                  All channels are working
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {deleting && (
        <DeletePostModal
          post={deleting}
          account={acc.get(deleting.connected_account_id)}
          request={request}
          onClose={() => setDeleting(null)}
          onDeleted={(p, info) => onPostDeleted?.(p, info)}
          onRemoteFailed={(post, network) => setDeleteFail({ post, network })}
        />
      )}
      {deleteFail && (
        <DeleteFailedToast
          network={deleteFail.network}
          busy={retryingDelete}
          onTryAgain={retryFailedDelete}
        />
      )}
    </>
  );
}

// Area/line chart in the "Impressions over time" style, plotting real publishing counts.
// series: [{ d: Date, pub: number, fail: number }] oldest -> newest. No invented numbers.
function PublishedChart({ series }) {
  const width = 800;
  const height = 256;
  const top = 8;
  const bottom = 8;
  const peak = Math.max(1, ...series.map((point) => Math.max(point.pub, point.fail)));
  const step = Math.max(1, Math.ceil(peak / 3));
  const yMax = step * 3;
  const x = (i) => (i / Math.max(1, series.length - 1)) * width;
  const y = (value) => top + (1 - value / yMax) * (height - top - bottom);
  const line = (key) =>
    series.map((point, i) => `${i ? "L" : "M"}${x(i)},${y(point[key])}`).join(" ");
  const area = `${line("pub")} L${width},${height - bottom} L0,${height - bottom} Z`;
  const ticks = [0, 1, 2, 3].map((n) => n * step);
  const labelEvery = Math.max(1, Math.ceil(series.length / 6));
  const xLabels = series
    .map((point, i) => ({
      i,
      label: point.d.toLocaleDateString([], { month: "short", day: "numeric" }),
    }))
    .filter(({ i }) => i % labelEvery === 0 || i === series.length - 1);
  return (
    <div className="sc-chart" style={{ marginTop: 16 }}>
      {/* Each label is centred on its gridline (same y() as the SVG), not spaced by flexbox. */}
      <div
        className="sc-chart-y"
        aria-hidden="true"
        style={{ width: `${String(yMax).length + 1}ch` }}
      >
        {ticks.map((tick) => (
          <span key={tick} style={{ top: `${(y(tick) / height) * 100}%` }}>
            {tick}
          </span>
        ))}
      </div>
      <div className="sc-chart-plot">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="Posts published per day"
        >
          <defs>
            <linearGradient id="sc-pub-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <line
              key={tick}
              x1="0"
              x2={width}
              y1={y(tick)}
              y2={y(tick)}
              className="sc-chart-grid"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill="url(#sc-pub-fill)" stroke="none" />
          <path
            d={line("fail")}
            fill="none"
            stroke="#A5B4FC"
            strokeWidth="2"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line("pub")}
            fill="none"
            stroke="#4F46E5"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="sc-chart-x" aria-hidden="true">
          {xLabels.map(({ i, label }) => (
            <span key={i} style={{ left: `${(i / Math.max(1, series.length - 1)) * 100}%` }}>
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Analytics({ posts, accounts }) {
  const [range, setRange] = useState(30);
  const acc = new Map(accounts.map((a) => [a.id, a]));
  const since = Date.now() - range * DAY;
  const inRange = posts.filter((p) => {
    const w = when(p);
    return w && new Date(w).getTime() >= since && new Date(w).getTime() <= Date.now() + DAY * 0;
  });
  const published = inRange.filter((p) => p.status === "published");
  const failed = inRange.filter((p) => p.status === "failed");
  const attempted = published.length + failed.length;
  const successRate = attempted ? Math.round((published.length / attempted) * 1000) / 10 : null;
  const prevStart = since - range * DAY;
  const prevPub = posts.filter(
    (post) =>
      post.status === "published" &&
      post.published_at &&
      new Date(post.published_at) >= prevStart &&
      new Date(post.published_at) < since,
  ).length;
  const delta = prevPub ? Math.round(((published.length - prevPub) / prevPub) * 1000) / 10 : null;
  const byPlat = Object.entries(
    published.reduce((m, p) => {
      const pl = acc.get(p.connected_account_id)?.platform || "other";
      m[pl] = (m[pl] || 0) + 1;
      return m;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const maxPlat = Math.max(1, ...byPlat.map(([, n]) => n));
  const heat = useMemo(() => {
    const g = Array.from({ length: 5 }, () => Array(8).fill(0));
    published.forEach((post) => {
      const date = new Date(post.published_at || post.scheduled_at);
      const wd = (date.getDay() + 6) % 7;
      const hour = date.getHours();
      if (wd < 5 && hour >= 6 && hour < 22) g[wd][Math.floor((hour - 6) / 2)] += 1;
    });
    return g;
  }, [published]);
  const heatMax = Math.max(1, ...heat.flat());
  const series = useMemo(() => {
    const count = Math.min(range, 90);
    const arr = Array.from({ length: count }, (_, i) => {
      const d = new Date(Date.now() - (count - 1 - i) * DAY);
      return { d, pub: 0, fail: 0 };
    });
    const idx = (w) => count - 1 - Math.floor((Date.now() - new Date(w)) / DAY);
    published.forEach((post) => {
      const i = idx(post.published_at || post.scheduled_at);
      if (arr[i]) arr[i].pub += 1;
    });
    failed.forEach((post) => {
      const i = idx(post.scheduled_at);
      if (arr[i]) arr[i].fail += 1;
    });
    return arr;
  }, [published, failed, range]);
  const recent = published
    .slice()
    .sort((a, b) => new Date(b.published_at || 0) - new Date(a.published_at || 0))
    .slice(0, 5);
  function exportCsv() {
    const rows = [
      [
        "id",
        "channel",
        "account",
        "status",
        "scheduled_at",
        "published_at",
        "provider_post_id",
        "content",
      ],
      ...inRange.map((post) => {
        const a = acc.get(post.connected_account_id);
        return [
          post.id,
          a?.platform || "",
          a?.account_name || "",
          post.status,
          post.scheduled_at || "",
          post.published_at || "",
          post.provider_post_id || "",
          (post.content || "").replace(/\s+/g, " "),
        ];
      }),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const el = document.createElement("a");
    el.href = url;
    el.download = `socialcastly-posts-${range}d.csv`;
    el.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return (
    <>
      <PageHead title="Analytics" sub="Publishing activity across your connected channels.">
        <Seg
          value={range}
          onChange={setRange}
          options={[
            [7, "7d"],
            [30, "30d"],
            [90, "90d"],
          ]}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={exportCsv}
          disabled={!inRange.length}
        >
          {navIcons.download}Export CSV
        </button>
      </PageHead>
      <p className="xs muted" style={{ marginTop: -8 }}>
        Reach and engagement numbers aren't available yet. These numbers come from your own posts.
      </p>
      <div className="grid g3">
        <div className="card stat">
          <div className="sm muted">Posts published</div>
          <div className="v">{published.length}</div>
          <div className={`d ${delta == null ? "" : delta >= 0 ? "up" : "down"}`}>
            {delta == null
              ? `last ${range} days`
              : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)}% vs prior ${range}d`}
          </div>
        </div>
        <div className="card stat">
          <div className="sm muted">Publish success rate</div>
          <div className="v">{successRate == null ? "—" : `${successRate}%`}</div>
          <div className="d">
            {attempted ? `${published.length} of ${attempted} attempts` : "No attempts yet"}
          </div>
        </div>
        <div className="card stat">
          <div className="sm muted">Failed</div>
          <div className="v">{failed.length}</div>
          <div className={`d ${failed.length ? "down" : ""}`}>
            {failed.length ? "Check the queue" : "None"}
          </div>
        </div>
      </div>
      <div className="card card-pad">
        <div className="row between">
          <h2>Posts published over time</h2>
          <div className="row xs muted" style={{ gap: 16 }}>
            <span className="row" style={{ gap: 6 }}>
              <i className="sc-legend-swatch" style={{ background: "var(--primary)" }} />
              Published
            </span>
            <span className="row" style={{ gap: 6 }}>
              <i className="sc-legend-swatch" style={{ background: "#A5B4FC" }} />
              Failed
            </span>
          </div>
        </div>
        {published.length + failed.length === 0 ? (
          <div className="xs subtle" style={{ padding: "96px 0", textAlign: "center" }}>
            No published or failed posts in the last {range} days.
          </div>
        ) : (
          <PublishedChart series={series} />
        )}
      </div>
      <div
        className="grid"
        style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.6fr)", alignItems: "start" }}
      >
        <div className="card card-pad">
          <h2>By channel</h2>
          <div className="col" style={{ marginTop: 14 }}>
            {byPlat.length ? (
              byPlat.map(([pl, n]) => (
                <div key={pl}>
                  <div className="row between sm">
                    <span className="row">
                      <Ch platform={pl} />
                      <b>{meta(pl).label}</b>
                    </span>
                    <span className="muted">
                      {n} post{n === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="progress" style={{ marginTop: 8 }}>
                    <i style={{ width: `${(n / maxPlat) * 100}%`, background: "var(--primary)" }} />
                  </div>
                </div>
              ))
            ) : (
              <span className="sm muted">No published posts yet.</span>
            )}
          </div>
          <h3 style={{ marginTop: 24 }}>When you publish</h3>
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(8,1fr)", gap: 4, marginTop: 10 }}
          >
            {heat.flat().map((n, i) => (
              <div
                key={i}
                title={`${["Mon", "Tue", "Wed", "Thu", "Fri"][Math.floor(i / 8)]} ${6 + (i % 8) * 2}:00 · ${n}`}
                style={{
                  height: 20,
                  borderRadius: 4,
                  background: `color-mix(in srgb,var(--primary) ${n ? 15 + (n / heatMax) * 70 : 0}%,var(--surface-2))`,
                }}
              />
            ))}
          </div>
          <div className="xs subtle" style={{ marginTop: 8 }}>
            Mon–Fri · 6 AM – 10 PM ({Intl.DateTimeFormat().resolvedOptions().timeZone}) · from your
            published posts
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h2>Recently published</h2>
          </div>
          {recent.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Post</th>
                  <th>Published</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((post) => {
                  const a = acc.get(post.connected_account_id);
                  return (
                    <tr key={post.id}>
                      <td>
                        <div className="row">
                          {post.media_urls?.[0] ? (
                            <img
                              className="thumb"
                              src={post.media_urls[0]}
                              alt=""
                              style={{ objectFit: "cover" }}
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
                            />
                          ) : null}
                          <div>
                            <div className="sm">{postTitle(post)}</div>
                            <div className="row xs subtle" style={{ gap: 6 }}>
                              <Ch platform={a?.platform} />
                              {a?.account_name}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="sm">{fmtDay(post.published_at)}</td>
                      <td>
                        {post.provider_post_id ? (
                          <span className="badge b-success nodot">Live</span>
                        ) : (
                          <span className="badge nodot">Not confirmed yet</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty
              art="📊"
              title="No published posts yet"
              text="Once posts go live, they'll show up here."
            />
          )}
        </div>
      </div>
    </>
  );
}

const THEME_KEY = "social_studio_theme";
export function Settings({
  tab = "profile",
  setTab,
  user,
  dark,
  setDark,
  accounts,
  posts,
  onLogout,
}) {
  const tabs = [
    ["profile", "General", <SettingsIcon key="i" size={16} strokeWidth={1.75} />],
    ["notifications", "Notifications", <Bell key="i" size={16} strokeWidth={1.75} />],
    ["billing", "Plan and billing", <CreditCard key="i" size={16} strokeWidth={1.75} />],
  ];
  return (
    <>
      <PageHead
        title="Settings"
        sub={user?.workspace_name ? `Workspace settings for ${user.workspace_name.replace(/\.+$/, "")}.` : "Workspace settings."}
      />
      <div className="stg">
        <nav className="st-nav" aria-label="Settings sections">
          {tabs.map(([id, label, icon]) => (
            <button
              type="button"
              key={id}
              className={tab === id ? "on" : ""}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab?.(id)}
            >
              {icon}
              {label}
            </button>
          ))}
        </nav>
        <div className="card st-card">
          {tab === "profile" && (
            <Profile user={user} dark={dark} setDark={setDark} onLogout={onLogout} />
          )}
          {tab === "billing" && <Billing accounts={accounts} posts={posts} />}
          {tab === "notifications" && <Notifications user={user} />}
        </div>
      </div>
    </>
  );
}

function StSection({ title, text, children }) {
  return (
    <section className="st-sec">
      <div className="st-label">
        <h3>{title}</h3>
        {text ? <p>{text}</p> : null}
      </div>
      <div className="st-body">{children}</div>
    </section>
  );
}

function StField({ label, children, note }) {
  return (
    <div className="st-field">
      <span className="st-flabel">{label}</span>
      <div className="st-value">{children}</div>
      {note ? <span className="st-note">{note}</span> : null}
    </div>
  );
}

function Profile({ user, dark, setDark, onLogout }) {
  const [mode, setMode] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || (dark ? "dark" : "light");
    } catch {
      return dark ? "dark" : "light";
    }
  });
  const pick = (m) => {
    setMode(m);
    const d =
      m === "system" ? window.matchMedia?.("(prefers-color-scheme: dark)").matches : m === "dark";
    setDark(!!d);
  };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const offset = (() => {
    const mins = -new Date().getTimezoneOffset();
    const h = Math.trunc(mins / 60);
    const m = Math.abs(mins % 60);
    return `UTC${h >= 0 ? "+" : "-"}${Math.abs(h)}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
  })();
  const city = tz.split("/").pop().replaceAll("_", " ");
  const initial = (user?.workspace_name || "W").trim().charAt(0).toUpperCase();
  const opt = (m, label, cls) => (
    <button
      type="button"
      key={m}
      className={`st-theme${mode === m ? " on" : ""}`}
      onClick={() => pick(m)}
      aria-pressed={mode === m}
    >
      <span className={`st-swatch ${cls}`} />
      <span className="st-theme-label">
        <span className="st-radio" />
        {label}
      </span>
    </button>
  );
  return (
    <>
      <StSection title="Workspace" text="Shown to your team and on approval emails.">
        <div className="st-row">
          <span className="st-logo">{initial}</span>
          <div className="st-grid">
            <StField label="Workspace name">{user?.workspace_name || "—"}</StField>
            <StField label="Your name">{user?.full_name || "—"}</StField>
          </div>
        </div>
        <span className="st-note">You can’t edit these details here yet.</span>
      </StSection>
      <StSection title="Time and language" text="Used for your calendar, queue and reports.">
        <div className="st-grid">
          <StField label="Time zone" note="Taken from this browser.">
            {city} ({offset})
          </StField>
          <StField label="Language">English</StField>
        </div>
      </StSection>
      <StSection title="Appearance" text="Choose how SocialCastly looks to you.">
        <div className="st-themes">
          {opt("light", "Light", "light")}
          {opt("dark", "Dark", "dark")}
          {opt("system", "System", "system")}
        </div>
      </StSection>
      <StSection title="Sign-in and safety" text="This browser’s session.">
        <div className="st-row between">
          <div>
            <b className="sm">Sign out</b>
            <div className="xs subtle">End this session on this browser.</div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </StSection>
    </>
  );
}

function Billing({ accounts, posts }) {
  const active = accounts.filter((a) => a.is_active !== false).length;
  const scheduled = posts.filter(isLive).length;
  return (
    <>
      <StSection title="Your plan" text="What this workspace is on today.">
        <div className="st-plan">
          <div>
            <b>Self-hosted</b>
            <span className="xs subtle"> · no subscription</span>
          </div>
          <div className="st-stats">
            <div>
              <span>Channels</span>
              <b>{active}</b>
            </div>
            <div>
              <span>Seats</span>
              <b>1</b>
            </div>
            <div>
              <span>Scheduled posts</span>
              <b>{scheduled}</b>
            </div>
          </div>
          <span className="st-note">Plans and upgrades aren’t available in this version.</span>
        </div>
      </StSection>
      <StSection title="Payment method">
        <span className="sm muted">No card on file. Billing isn’t turned on.</span>
      </StSection>
      <StSection title="Invoices">
        <span className="sm muted">Invoices will show up here once billing is turned on.</span>
      </StSection>
    </>
  );
}

const NOTIF_KEY = "socialcastly_notification_prefs";
const NOTIF_ROWS = [
  ["failed", "A post couldn’t go out", "We’ll tell you what happened and how to fix it"],
  ["published", "A post went out", "Each time a post is published"],
  ["approval_requested", "A post needs my approval", "When someone sends a post for review"],
  ["approval_decision", "My post was reviewed", "Approved, turned down, or changes asked"],
  ["reconnect", "A channel needs reconnecting", "So scheduled posts don’t stop"],
  ["digest", "Weekly summary", "Mondays at 9 AM"],
];
function Notifications({ user }) {
  const [prefs, setPrefs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(NOTIF_KEY)) || {};
    } catch {
      return {};
    }
  });
  const get = (k, c) => prefs[`${k}.${c}`] ?? (c !== "push" || k === "failed");
  const flip = (key) =>
    setPrefs((p) => {
      const n = {
        ...p,
        [key]: !(p[key] ?? (key.endsWith(".push") ? key.startsWith("failed") : true)),
      };
      try {
        localStorage.setItem(NOTIF_KEY, JSON.stringify(n));
      } catch {
        /* ignore */
      }
      return n;
    });
  const Tog = ({ k, label }) => {
    const on = k.includes(".") ? get(...k.split(".")) : (prefs[k] ?? false);
    return (
      <span
        className={`toggle ${on ? "on" : ""}`}
        role="switch"
        aria-checked={on}
        aria-label={label}
        tabIndex={0}
        onClick={() => flip(k)}
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), flip(k))}
        style={{ cursor: "pointer" }}
      />
    );
  };
  const list = (channel) =>
    NOTIF_ROWS.map(([k, t, d]) => (
      <div className="st-toggle-row" key={`${k}.${channel}`}>
        <div>
          <b className="sm">{t}</b>
          <div className="xs subtle">{d}</div>
        </div>
        <Tog k={`${k}.${channel}`} label={t} />
      </div>
    ));
  return (
    <>
      <div className="st-banner">
        {navIcons.alert}
        <span>These choices are saved in this browser for now. Sending them is coming soon.</span>
      </div>
      <StSection title="Email me when" text={user?.email ? `Sent to ${user.email}` : "Sent to your sign-in email"}>
        {list("email")}
      </StSection>
      <StSection title="In the app" text="The bell at the top of every page.">
        {list("inapp")}
      </StSection>
      <StSection title="Quiet hours" text={`10 PM – 7 AM, ${Intl.DateTimeFormat().resolvedOptions().timeZone}`}>
        <div className="st-toggle-row">
          <div>
            <b className="sm">Pause phone alerts at night</b>
            <div className="xs subtle">Problems with posts still come through by email</div>
          </div>
          <Tog k="quiet" label="Quiet hours" />
        </div>
      </StSection>
    </>
  );
}

export function Team({ user, accounts }) {
  const plats = [...new Set(accounts.map((a) => a.platform))];
  return (
    <>
      <PageHead title="Team" sub="Invite teammates and control what they can do.">
        <button
          type="button"
          className="btn btn-secondary"
          disabled
          title="Inviting teammates is coming soon"
        >
          {navIcons.plus}Invite member
          <span className="badge nodot">Coming soon</span>
        </button>
      </PageHead>
      <div className="grid g3" style={{ gap: 16 }}>
        <div className="card card-pad">
          <div className="row">
            <span className="badge nodot">Admin</span>
            <span className="xs subtle grow">1 member</span>
          </div>
          <p className="sm muted" style={{ marginTop: 8 }}>
            Full access, billing, channels and team management.
          </p>
        </div>
        <div className="card card-pad">
          <div className="row">
            <span className="badge nodot">Editor</span>
            <span className="xs subtle grow">0 members</span>
          </div>
          <p className="sm muted" style={{ marginTop: 8 }}>
            Create, schedule and approve posts on all channels.
          </p>
        </div>
        <div className="card card-pad">
          <div className="row">
            <span className="badge nodot">Contributor</span>
            <span className="xs subtle grow">0 members</span>
          </div>
          <p className="sm muted" style={{ marginTop: 8 }}>
            Draft posts and submit them for approval.
          </p>
        </div>
      </div>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Role</th>
              <th>Channels</th>
              <th>Last active</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <div className="row">
                  <Avatar name={user?.full_name} size={32} />
                  <div>
                    <b className="sm">{user?.full_name || "You"} (you)</b>
                    <div className="xs subtle">{user?.workspace_name}</div>
                  </div>
                </div>
              </td>
              <td>
                <span className="badge nodot">Admin</span>
              </td>
              <td>
                <div className="row" style={{ gap: 4 }}>
                  {plats.length ? (
                    plats.map((p) => <Ch key={p} platform={p} />)
                  ) : (
                    <span className="xs subtle">—</span>
                  )}
                </div>
              </td>
              <td className="sm muted">Now</td>
            </tr>
          </tbody>
        </table>
        <div className="card-pad xs subtle" style={{ borderTop: "1px solid var(--border)" }}>
          Inviting teammates is coming soon.
        </div>
      </div>
    </>
  );
}

export function MediaLibrary({ request, onUseAsset }) {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [kind, setKind] = useState("all");
  const [sel, setSel] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef(null);
  async function load() {
    setLoading(true);
    try {
      const r = await request("/publish/library");
      setAssets(Array.isArray(r) ? r : []);
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [request]);
  async function upload(files) {
    const list = [...(files || [])];
    if (!list.length) return;
    setBusy(true);
    setError("");
    try {
      for (const f of list) {
        const body = new FormData();
        body.append("file", f);
        await request("/upload", { method: "POST", body });
      }
      await load();
    } catch (e) {
      setError(e.message || "Upload failed.");
    } finally {
      setBusy(false);
    }
  }
  const isVid = (a) => String(a.media_type || "").startsWith("video");
  const shown = assets.filter((a) => kind === "all" || (kind === "video" ? isVid(a) : !isVid(a)));
  const total = assets.reduce((s, a) => s + (a.size_bytes || 0), 0);
  const size = (b) =>
    b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
  const selected = assets.find((a) => a.id === sel);
  return (
    <>
      <PageHead title="Media library" sub="Images and videos ready to use in posts.">
        {selected && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onUseAsset?.(selected)}
            disabled={!onUseAsset}
          >
            Use in post
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {navIcons.upload}
          {busy ? "Uploading…" : "Upload"}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept="image/*,video/*"
          hidden
          onChange={(e) => {
            void upload(e.target.files);
            e.target.value = "";
          }}
        />
      </PageHead>
      <div className="row between wrap">
        <Seg
          value={kind}
          onChange={setKind}
          options={[
            ["all", `All · ${assets.length}`],
            ["image", "Images"],
            ["video", "Videos"],
          ]}
        />
        {assets.length > 0 && <div className="sm subtle">{size(total)} used</div>}
      </div>
      <div
        className={`dropzone${!loading && !assets.length ? " sc-drop-empty" : ""}`}
        style={over ? { borderColor: "var(--primary)", background: "var(--primary-soft)" } : null}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void upload(e.dataTransfer.files);
        }}
        role="button"
      >
        {navIcons.upload}
        <div>
          <b className="sm">{assets.length ? "Drag files here to upload" : "No media yet"}</b>
          <div className="sm muted">
            {assets.length
              ? "PNG, JPG, GIF, MP4"
              : "Drag images or videos here, or click to upload. PNG, JPG, GIF, MP4"}
          </div>
        </div>
      </div>
      {error && (
        <div role="alert" className="alert error sm">
          {error}
        </div>
      )}
      {loading ? (
        <div
          className="grid"
          style={{ gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 16 }}
        >
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skel" style={{ aspectRatio: "1" }} />
          ))}
        </div>
      ) : shown.length ? (
        <div className="grid media-grid" style={{ gridTemplateColumns: "repeat(5,1fr)", gap: 16 }}>
          {shown.map((a) => (
            <div
              key={a.id}
              className="card"
              role="button"
              onClick={() => setSel(sel === a.id ? "" : a.id)}
              onDoubleClick={() => onUseAsset?.(a)}
              style={{
                overflow: "hidden",
                cursor: "pointer",
                ...(sel === a.id
                  ? { outline: "2px solid var(--primary)", outlineOffset: 2 }
                  : null),
              }}
            >
              <div
                style={{ aspectRatio: "1", position: "relative", background: "var(--surface-2)" }}
              >
                {isVid(a) ? (
                  <video
                    src={a.public_url}
                    muted
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <img
                    src={a.public_url}
                    alt={a.alt_text || ""}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                )}
                {sel === a.id && (
                  <span className="check on" style={{ position: "absolute", top: 8, left: 8 }} />
                )}
                {isVid(a) && (
                  <span
                    className="badge nodot"
                    style={{ position: "absolute", bottom: 8, left: 8 }}
                  >
                    ▶ Video
                  </span>
                )}
              </div>
              <div style={{ padding: "8px 10px" }}>
                <div
                  className="xs"
                  style={{
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {a.filename}
                </div>
                <div className="xs subtle">{size(a.size_bytes || 0)}</div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

export function Onboarding({ accounts, connect, goToTab, connectable = [], dark }) {
  const rows = [
    "x",
    "linkedin",
    "instagram",
    "facebook",
    "tiktok",
    "youtube",
    "pinterest",
    "threads",
  ];
  const live = rows.filter((p) => connectable.includes(p));
  const soon = rows.filter((p) => !connectable.includes(p) && PLATFORM_META[p]);
  const step = (label, state) => (
    <div style={{ flex: 1 }}>
      <div
        style={{
          height: 4,
          borderRadius: 4,
          background: state ? "var(--primary)" : "var(--surface-3)",
        }}
      />
      <div
        className="xs"
        style={{
          marginTop: 8,
          color: state === "cur" ? "var(--primary)" : "var(--text-3)",
          fontWeight: 600,
        }}
      >
        {label}
      </div>
    </div>
  );
  const desc = {
    x: "Text posts & threads",
    linkedin: "Personal profile or company page",
    instagram: "Business or creator account",
    facebook: "Pages",
    youtube: "Channel uploads",
    tiktok: "Creator account",
    pinterest: "Boards & pins",
    threads: "Text posts",
  };
  return (
    <div
      style={{ maxWidth: 720, margin: "0 auto", width: "100%", padding: "8px 0 32px" }}
      className="col"
    >
      <div className="row between">
        <img src={dark ? lockupDark : lockupLight} alt="SocialCastly" style={{ height: 30 }} />
        <a
          className="sm muted"
          role="button"
          style={{ cursor: "pointer" }}
          onClick={() => goToTab("home")}
        >
          Skip for now
        </a>
      </div>
      <div className="row" style={{ gap: 8, margin: "24px 0 8px" }}>
        {step("Step 1 · Workspace", "done")}
        {step("Step 2 · Connect channels", "cur")}
        {step("Step 3 · Invite team", "")}
        {step("Step 4 · First post", "")}
      </div>
      <h1 style={{ marginTop: 24, fontSize: 32 }}>Connect your channels</h1>
      <p className="muted" style={{ fontSize: 16 }}>
        Choose where you want to publish. You can add more anytime from Channels.
      </p>
      <div className="col" style={{ gap: 12, marginTop: 8 }}>
        {live.map((p) => {
          const conn = accounts.filter((a) => a.platform === p);
          return (
            <div key={p} className="card row" style={{ padding: 16, gap: 14 }}>
              <Ch platform={p} size="lg" />
              <div className="grow">
                <b>{meta(p).label}</b>
                <div className="xs muted">
                  {desc[p]}
                  {conn[0] ? ` · ${conn[0].account_name}` : ""}
                </div>
              </div>
              {conn.length ? (
                <span className="badge b-success">Connected</span>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => connect(p)}>
                  Connect
                </button>
              )}
            </div>
          );
        })}
      </div>
      {soon.length > 0 && (
        <>
          <p className="sm subtle" style={{ marginTop: 12 }}>
            More networks on the way
          </p>
          <div className="grid g2" style={{ gap: 12 }}>
            {soon.map((p) => (
              <div key={p} className="card row" style={{ padding: 16, gap: 14, opacity: 0.7 }}>
                <Ch platform={p} size="lg" />
                <div className="grow">
                  <b>{meta(p).label}</b>
                  <div className="xs muted">Coming soon</div>
                </div>
                <span className="badge nodot">Coming soon</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="alert info" style={{ marginTop: 12 }}>
        {navIcons.lock}
        <div className="sm">
          <b>Your tokens are encrypted at rest.</b>{" "}
          <span className="muted">
            We never post outside your schedule or approvals, and you can disconnect at any time.
          </span>
        </div>
      </div>
      <div className="row between" style={{ marginTop: 12 }}>
        <button type="button" className="btn btn-ghost" onClick={() => goToTab("home")}>
          Back
        </button>
        <button type="button" className="btn btn-primary btn-lg" onClick={() => goToTab("studio")}>
          Continue{navIcons.arrow}
        </button>
      </div>
    </div>
  );
}

export function States({ goToTab }) {
  const toast = (c, t, d) => (
    <div className="toast" style={{ position: "static", boxShadow: "none" }}>
      <span className="bar" style={{ background: c }} />
      <div className="grow">
        <b className="sm">{t}</b>
        <div className="xs muted">{d}</div>
      </div>
      <span className="muted">✕</span>
    </div>
  );
  return (
    <>
      <PageHead
        title="States"
        sub="Empty, loading, error and feedback patterns used across the app."
      />
      <div className="grid g3">
        <div className="card">
          <div className="card-head">
            <h3>Empty · Queue</h3>
          </div>
          <div className="empty">
            <div className="art">
              <img src={markPng} alt="" style={{ width: 56 }} />
            </div>
            <h2>Your queue is empty</h2>
            <p className="muted sm">
              Schedule your first post and it'll appear here, ready to cast.
            </p>
            <button type="button" className="btn btn-primary" onClick={() => goToTab("studio")}>
              {navIcons.plus}Create a post
            </button>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Loading · Skeleton</h3>
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="post">
              <div className="skel" style={{ width: 44, height: 28 }} />
              <div className="skel" style={{ width: 36, height: 36, borderRadius: "50%" }} />
              <div className="body col" style={{ gap: 6 }}>
                <div className="skel" style={{ height: 10, width: "40%" }} />
                <div className="skel" style={{ height: 10, width: "90%" }} />
                <div className="skel" style={{ height: 10, width: "70%" }} />
              </div>
            </div>
          ))}
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Error · Failed load</h3>
          </div>
          <div className="empty">
            <div className="art" style={{ color: "var(--error)" }}>
              {navIcons.alert}
            </div>
            <h2>We couldn't load your calendar</h2>
            <p className="muted sm">
              The server didn't respond (503). Your scheduled posts are safe.
            </p>
            <div className="row">
              <button type="button" className="btn btn-secondary">
                Contact support
              </button>
              <button type="button" className="btn btn-primary">
                {navIcons.retry}Try again
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="grid g2">
        <div className="card card-pad col">
          <h3>Toasts</h3>
          {toast("var(--success)", "3 posts scheduled", "Thu, Oct 29 at 9:00 AM · Undo")}
          {toast(
            "var(--error)",
            "Couldn't publish to X",
            "Rate limit reached. Retrying in 12 min.",
          )}
          {toast("var(--warning)", "Instagram needs reconnecting", "Access expires in 5 days.")}
          {toast("var(--info)", "Draft saved", "Autosaved just now")}
        </div>
        <div className="card">
          <div className="card-pad">
            <h3>Confirm modal</h3>
          </div>
          <div
            className="modal-wrap"
            style={{
              position: "relative",
              inset: "auto",
              minHeight: 260,
              borderRadius: "0 0 12px 12px",
            }}
          >
            <div className="modal" style={{ padding: 20 }}>
              <div className="col">
                <div style={{ color: "var(--error)" }}>{navIcons.alert}</div>
                <h2>Disconnect @acmestudio?</h2>
                <p className="sm muted">
                  4 scheduled posts for this X account will move to drafts. You can reconnect
                  anytime.
                </p>
              </div>
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
                <button type="button" className="btn btn-secondary">
                  Cancel
                </button>
                <button type="button" className="btn btn-danger">
                  Disconnect
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
