// Account overview panel (blue-slate screens 25-29): a centred modal with Overview / Posts /
// Comments / Analytics tabs and an account switcher. Opened from the sidebar "Your channels" list.
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ExternalLink,
  Lightbulb,
  LoaderCircle,
  MessageSquare,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import ModalPortal from "../ModalPortal.jsx";
import useBodyScrollLock from "../useBodyScrollLock.js";
import { IdAvatar, accountDisplayName, accountHandle } from "../sc/ui.jsx";
import { networkLabel } from "../accountCaptions.js";
import {
  accountPosts,
  bestPosts,
  compact,
  dailySeries,
  filterPostsBy,
  healthLines,
  insightTotals,
  percent,
  postTime,
  weeklyActivity,
} from "./accountStats.js";
import { profileUrl } from "./profileUrl.js";
import { networkColor } from "./networks.js";
import { PILL_CLASS, remotePostStatusLabel, statusTone } from "../postStatus.js";
import { Bars, LineChart } from "./charts.jsx";

const TABS = [
  ["overview", "Overview"],
  ["posts", "Posts"],
  ["comments", "Comments"],
  ["analytics", "Analytics"],
];

function when(value) {
  if (!value) return "";
  const d = new Date(value);
  return `${d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })} · ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}
function ago(value) {
  const t = value ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(t)) return "";
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
function statusPill(post, account) {
  // fix18: same amber tone as the Queue/Sent list for posts deleted on the network.
  const deleted = remotePostStatusLabel(post, account);
  if (deleted) return <span className={`bs-pill ${PILL_CLASS[statusTone(post)]}`}>{deleted}</span>;
  if (post.status === "published") return <span className="bs-pill is-green">Published</span>;
  if (post.status === "failed") return <span className="bs-pill is-red">Couldn’t post</span>;
  if (post.status === "draft") return <span className="bs-pill">Draft</span>;
  return <span className="bs-pill is-blue">Scheduled</span>;
}
function Delta({ value, points = false }) {
  if (value == null) return <span className="bs-kd">No earlier period to compare</span>;
  const up = value >= 0;
  const text = points ? `${(Math.abs(value) * 100).toFixed(1)} pts` : `${(Math.abs(value) * 100).toFixed(1)}%`;
  return (
    <span className="bs-kd">
      <span className={up ? "up" : "down"}>
        {up ? "↗" : "↘"} {text}
      </span>{" "}
      vs previous period
    </span>
  );
}
function NotAvailable({ title = "Not available", text }) {
  return (
    <div className="bs-na">
      <b>{title}</b>
      {text ? <span>{text}</span> : null}
    </div>
  );
}

function Switcher({ account, accounts, onSwitch }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => !ref.current?.contains(event.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const list = accounts.filter((a) => a.is_active !== false);
  return (
    <div className="ap-sw" ref={ref}>
      <button type="button" className="ap-sw-btn" data-bs="acct-switcher" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <IdAvatar account={account} size={28} />
        <span className="ap-sw-t">
          <b>{accountDisplayName(account)}</b>
          <span>
            {networkLabel(account.platform)} · {accountHandle(account)}
          </span>
        </span>
        <ChevronDown size={16} strokeWidth={1.75} />
      </button>
      {open ? (
        <div className="ap-sw-menu" role="listbox" aria-label="Switch account">
          {list.map((a) => (
            <button
              type="button"
              role="option"
              aria-selected={a.id === account.id}
              key={a.id}
              className={a.id === account.id ? "on" : ""}
              onClick={() => {
                setOpen(false);
                onSwitch(a.id);
              }}
            >
              <IdAvatar account={a} size={24} />
              <span className="ap-sw-t">
                <b>{accountDisplayName(a)}</b>
                <span>
                  {networkLabel(a.platform)} · {accountHandle(a)}
                </span>
              </span>
              {a.needs_reconnect ? <span className="ap-rec">Reconnect</span> : null}
              {a.id === account.id ? <Check size={14} className="ap-ck" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function AccountPanel({
  accountId,
  accounts = [],
  posts = [],
  client,
  request,
  onSwitch,
  onClose,
  onOpenPost,
  onReconnect,
  onRefresh,
  onCreatePost,
  initialTab = "overview",
}) {
  useBodyScrollLock(true);
  const account = accounts.find((a) => a.id === accountId) || null;
  const [tab, setTab] = useState(initialTab);
  const [snaps, setSnaps] = useState({});
  const [loadingSnaps, setLoadingSnaps] = useState(false);
  const [inbox, setInbox] = useState(null);
  const [inboxError, setInboxError] = useState("");
  const [nonce, setNonce] = useState(0);
  const { all: mine, counts } = useMemo(() => accountPosts(posts, accountId), [posts, accountId]);
  const published = useMemo(() => mine.filter((p) => p.status === "published").slice(0, 40), [mine]);

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Latest insight snapshot for each recent published post of this account.
  useEffect(() => {
    let alive = true;
    if (!client?.insights || !published.length) {
      setSnaps({});
      return undefined;
    }
    setLoadingSnaps(true);
    Promise.allSettled(published.map((p) => client.insights(p.id))).then((results) => {
      if (!alive) return;
      const next = {};
      results.forEach((r, i) => {
        if (r.status === "fulfilled" && r.value?.latest) next[published[i].id] = r.value.latest;
      });
      setSnaps(next);
      setLoadingSnaps(false);
    });
    return () => {
      alive = false;
    };
  }, [client, published, nonce]);

  // Comments on this account's posts (from the unified inbox).
  useEffect(() => {
    let alive = true;
    setInbox(null);
    setInboxError("");
    if (!client?.listInbox || !accountId) return undefined;
    client
      .listInbox({ account_id: accountId, limit: 100 })
      .then((page) => alive && setInbox(page))
      .catch(() => alive && setInboxError("Comments couldn’t load right now. This isn’t your fault — try again later."));
    return () => {
      alive = false;
    };
  }, [client, accountId, nonce]);

  if (!account) return null;
  const url = profileUrl(account);
  const unread = inbox?.counts?.unread ?? inbox?.unread_count ?? 0;

  return (
    <ModalPortal>
      <div className="ap-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
        <div className="ap" role="dialog" aria-modal="true" aria-label={`${accountDisplayName(account)} on ${networkLabel(account.platform)}`} style={{ "--acc": networkColor(account.platform) }}>
          <div className="ap-head">
            <Switcher account={account} accounts={accounts} onSwitch={(id) => onSwitch?.(id)} />
            {account.needs_reconnect ? (
              <span className="ap-state is-bad">
                <i /> Needs reconnecting
              </span>
            ) : (
              <span className="ap-state">
                <i /> Connected
              </span>
            )}
            <span className="grow" />
            {account.needs_reconnect ? (
              <button type="button" className="btn btn-primary" onClick={() => onReconnect?.(account)}>
                Reconnect
              </button>
            ) : null}
            {url ? (
              <a className="btn btn-secondary" href={url} target="_blank" rel="noreferrer noopener">
                <ExternalLink size={14} strokeWidth={1.75} />
                View on {networkLabel(account.platform)}
              </a>
            ) : null}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                onRefresh?.();
                setNonce((n) => n + 1);
              }}
            >
              <RefreshCw size={14} strokeWidth={1.75} className={loadingSnaps ? "animate-spin" : ""} />
              Refresh
            </button>
            <button type="button" className="bs-ibtn" aria-label="Close" onClick={onClose}>
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
          <div className="ap-tabs" role="tablist">
            {TABS.map(([id, label]) => (
              <button
                type="button"
                role="tab"
                key={id}
                data-bs={`acct-tab-${id}`}
                aria-selected={tab === id}
                className={tab === id ? "on" : ""}
                onClick={() => setTab(id)}
              >
                {label}
                {id === "posts" ? <span className="bs-cnt is-grey">{counts.all}</span> : null}
                {id === "comments" && unread ? <span className="ap-unread">{unread}</span> : null}
              </button>
            ))}
          </div>
          <div className="ap-body">
            {tab === "overview" ? (
              <Overview account={account} mine={mine} counts={counts} snaps={snaps} inbox={inbox} loading={loadingSnaps} onTab={setTab} onOpenPost={onOpenPost} onCreatePost={onCreatePost} />
            ) : tab === "posts" ? (
              <PostsTab account={account} mine={mine} counts={counts} snaps={snaps} request={request} onOpenPost={onOpenPost} onRefresh={onRefresh} />
            ) : tab === "comments" ? (
              <CommentsTab account={account} inbox={inbox} error={inboxError} client={client} onOpenPost={onOpenPost} onChanged={() => setNonce((n) => n + 1)} />
            ) : (
              <AnalyticsTab account={account} mine={mine} snaps={snaps} loading={loadingSnaps} />
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

function Overview({ account, mine, counts, snaps, inbox, loading, onTab, onOpenPost, onCreatePost }) {
  const totals = insightTotals(mine, snaps, { days: 30 });
  const prevTotals = totals.previous;
  const series = dailySeries(mine, snaps, { days: 30, metric: "impressions" });
  const activity = weeklyActivity(mine, { weeks: 4 });
  const best = bestPosts(mine, snaps, 3);
  const lines = healthLines(account, { counts, activity, totals });
  const unread = inbox?.counts?.unread ?? 0;
  const unreplied = inbox?.counts?.unreplied ?? 0;
  const newest = inbox?.items?.[0];
  return (
    <div className="ap-grid">
      <div className="card ap-id">
        <IdAvatar account={account} size={56} />
        <div className="grow">
          <h2 className="ap-name">{accountDisplayName(account)}</h2>
          <p className="ap-sub">
            {networkLabel(account.platform)} · {String(account.account_type || "account").replace(/_/g, " ")} account · {accountHandle(account)}
          </p>
        </div>
        <div className="ap-figs">
          <div>
            <span>Followers</span>
            <b className="na">Not available</b>
          </div>
          <div>
            <span>Posts</span>
            <b>{counts.published}</b>
            <em>published from SocialCastly</em>
          </div>
          <div>
            <span>Scheduled</span>
            <b>{counts.scheduled}</b>
            <em>waiting to go out</em>
          </div>
        </div>
      </div>
      <div className="bs-kpis">
        <Kpi label="Impressions" value={totals.impressions} change={totals.change.impressions} loading={loading} />
        <Kpi label="Engagements" value={totals.engagements} change={totals.change.engagements} loading={loading} />
        <Kpi label="Engagement rate" value={totals.rate} format={percent} change={totals.change.rate} points loading={loading} />
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">New followers</div>
            <div className="bs-kv na">Not available</div>
            <span className="bs-kd">{networkLabel(account.platform)} doesn’t share this with us yet</span>
          </div>
        </div>
      </div>
      <div className="ap-row2">
        <div className="card">
          <div className="bs-ch">
            <h2>Impressions over time</h2>
            <span className="xs subtle">Last 30 days, by the day each post went out</span>
          </div>
          <div className="ap-chart">
            {totals.hasData && series.some((p) => p.has) ? (
              <LineChart points={series} color="var(--acc)" />
            ) : (
              <NotAvailable title={loading ? "Loading…" : "No numbers yet"} text={loading ? "" : "Numbers show up here once your published posts have been out for a while."} />
            )}
          </div>
        </div>
        <div className="card">
          <div className="bs-ch">
            <h2>Best posts</h2>
            <button type="button" className="bs-link" onClick={() => onTab("posts")}>
              See all posts
            </button>
          </div>
          {best.length ? (
            best.map(({ post, snap }) => (
              <button type="button" className="ap-best" key={post.id} onClick={() => onOpenPost?.(post)}>
                <span className="ap-best-t">
                  <b>{post.content || "Untitled post"}</b>
                  <span>
                    {compact(snap.likes)} likes · {compact(snap.comments)} comments
                  </span>
                </span>
                <span className="ap-best-n">
                  <b>{compact(snap.reach ?? snap.impressions)}</b>
                  <span>{snap.reach != null ? "reach" : "views"}</span>
                </span>
              </button>
            ))
          ) : (
            <NotAvailable title="No numbers yet" text="Your best posts show up here once they’ve been out for a while." />
          )}
        </div>
      </div>
      <div className="ap-row3">
        <div className="card">
          <div className="bs-ch">
            <h2>Posting activity</h2>
            <span className="xs subtle">Posts per week</span>
          </div>
          <div className="ap-pad">
            <Bars
              color="var(--acc)"
              items={activity.map((w, i) => ({
                key: i,
                value: w.count,
                label: w.start.toLocaleDateString([], { day: "numeric", month: "short" }),
              }))}
            />
          </div>
        </div>
        <div className="card">
          <div className="bs-ch">
            <h2>Comments waiting</h2>
            <button type="button" className="bs-link" onClick={() => onTab("comments")}>
              Open comments
            </button>
          </div>
          <div className="ap-pad">
            <div className="ap-cw">
              <div>
                <b>{inbox ? unread : "—"}</b>
                <span>Unread</span>
              </div>
              <div>
                <b>{inbox ? unreplied : "—"}</b>
                <span>Not replied</span>
              </div>
            </div>
            {newest ? (
              <p className="xs muted" style={{ marginTop: 8 }}>
                The newest one is from {newest.author_name || newest.author_handle || "someone"}, {ago(newest.created_at_provider || newest.fetched_at)}.
              </p>
            ) : null}
          </div>
        </div>
        <div className="card">
          <div className="bs-ch">
            <h2>How this account is doing</h2>
          </div>
          <ul className="ap-lines">
            {lines.map((line, i) => (
              <li key={i} className={`is-${line.tone}`}>
                {line.tone === "bad" ? <AlertCircle size={14} /> : <Check size={14} />}
                {line.text}
              </li>
            ))}
          </ul>
          {!counts.scheduled ? (
            <div className="bs-insight">
              <Lightbulb size={14} />
              <span>
                Nothing is lined up.{" "}
                <button type="button" className="bs-link" style={{ fontSize: 12 }} onClick={onCreatePost}>
                  Create a post
                </button>
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, change, format = compact, points = false, loading }) {
  return (
    <div className="card bs-kpi">
      <div>
        <div className="bs-kl">{label}</div>
        {value == null ? (
          <>
            <div className="bs-kv na">{loading ? "…" : "Not available"}</div>
            <span className="bs-kd">{loading ? "Loading" : "No numbers for the last 30 days yet"}</span>
          </>
        ) : (
          <>
            <div className="bs-kv">{format(value)}</div>
            <Delta value={change} points={points} />
          </>
        )}
      </div>
    </div>
  );
}

function PostsTab({ account, mine, counts, snaps, request, onOpenPost, onRefresh }) {
  const [seg, setSeg] = useState("all");
  const [q, setQ] = useState("");
  const [order, setOrder] = useState("new");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const per = 10;
  const rows = filterPostsBy(mine, seg)
    .filter((p) => !q.trim() || String(p.content || "").toLowerCase().includes(q.trim().toLowerCase()))
    .slice()
    .sort((a, b) => (order === "new" ? (postTime(b) ?? 0) - (postTime(a) ?? 0) : (postTime(a) ?? 0) - (postTime(b) ?? 0)));
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const shown = rows.slice(page * per, page * per + per);
  useEffect(() => setPage(0), [seg, q, order]);
  async function retry(post) {
    if (!request) return;
    setBusy(post.id);
    setError("");
    try {
      await request(`/posts/${post.id}/retry`, { method: "POST" });
      await onRefresh?.();
    } catch {
      setError("We couldn’t try again right now. This isn’t your fault — please try later.");
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="ap-grid">
      <div className="ap-bar">
        <div className="bs-seg">
          {[
            ["all", "All", counts.all],
            ["published", "Published", counts.published],
            ["scheduled", "Scheduled", counts.scheduled],
            ["failed", "Couldn’t post", counts.failed],
          ].map(([id, label, n]) => (
            <button type="button" key={id} className={seg === id ? "on" : ""} onClick={() => setSeg(id)}>
              {label} <span className="n">{n}</span>
            </button>
          ))}
        </div>
        <span className="grow" />
        <label className="ap-search">
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search captions" aria-label="Search captions" />
        </label>
        <select className="select ap-select" value={order} onChange={(e) => setOrder(e.target.value)} aria-label="Sort">
          <option value="new">Newest first</option>
          <option value="old">Oldest first</option>
        </select>
      </div>
      {error ? <div className="alert error sm">{error}</div> : null}
      <div className="card">
        <div className="ap-tr ap-th">
          <span>Post</span>
          <span className="r">Likes</span>
          <span className="r">Comments</span>
          <span className="r">Reach</span>
          <span>Status</span>
          <span />
        </div>
        {shown.length === 0 ? (
          <NotAvailable title="No posts here" text="Posts you send to this channel from SocialCastly show up here." />
        ) : (
          shown.map((post) => {
            const snap = snaps[post.id];
            return (
              <div className={`ap-tr${post.status === "failed" ? " is-err" : ""}`} key={post.id}>
                <button type="button" className="ap-tp" onClick={() => onOpenPost?.(post)}>
                  {post.media_urls?.[0] ? <img src={post.media_urls[0]} alt="" className="ap-thumb" /> : <span className="ap-thumb is-empty" />}
                  <span className="ap-tp-t">
                    <b>{post.content || "Untitled post"}</b>
                    <span className={post.status === "failed" ? "err" : ""}>
                      {when(post.published_at || post.scheduled_at)}
                      {post.status === "failed" ? " · This didn’t go out. Try again." : ""}
                    </span>
                  </span>
                </button>
                <span className="r num">{snap?.likes != null ? compact(snap.likes) : "—"}</span>
                <span className="r num">{snap?.comments != null ? compact(snap.comments) : "—"}</span>
                <span className="r num">{snap ? compact(snap.reach ?? snap.impressions) : "—"}</span>
                <span>{statusPill(post, account)}</span>
                <span className="r">
                  {post.status === "failed" ? (
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy === post.id} onClick={() => void retry(post)}>
                      {busy === post.id ? <LoaderCircle size={12} className="animate-spin" /> : null}
                      Retry
                    </button>
                  ) : null}
                </span>
              </div>
            );
          })
        )}
        <div className="ap-foot">
          <span className="xs muted">
            {rows.length ? `${page * per + 1}–${Math.min(rows.length, page * per + per)} of ${rows.length} posts` : "0 posts"}
          </span>
          <span className="grow" />
          <button type="button" className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

function CommentsTab({ account, inbox, error, client, onOpenPost, onChanged }) {
  const [seg, setSeg] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState({});
  const [busy, setBusy] = useState(false);
  const items = (inbox?.items || []).filter((c) => {
    if (seg === "unread" && c.is_read) return false;
    if (seg === "unreplied" && c.replied) return false;
    if (seg === "replied" && !c.replied) return false;
    if (q.trim() && !`${c.text} ${c.author_name || ""}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
    return true;
  });
  const byPost = items.reduce((acc, c) => {
    (acc[c.post_id] ||= { id: c.post_id, excerpt: c.post_excerpt, thumb: c.post_thumb, at: c.post_published_at, list: [] }).list.push(c);
    return acc;
  }, {});
  const groups = Object.values(byPost);
  const counts = inbox?.counts || {};
  async function markAll() {
    if (!client?.markReadBulk) return;
    setBusy(true);
    try {
      await client.markReadBulk({ account_id: account.id, all_matching: true });
      onChanged?.();
    } finally {
      setBusy(false);
    }
  }
  if (error) return <div className="alert error sm">{error}</div>;
  if (!inbox) return <NotAvailable title="Loading comments…" />;
  return (
    <div className="ap-grid">
      <div className="ap-bar">
        <div className="bs-seg">
          {[
            ["all", "All", counts.all],
            ["unread", "Unread", counts.unread],
            ["unreplied", "Not replied", counts.unreplied],
            ["replied", "Replied", null],
          ].map(([id, label, n]) => (
            <button type="button" key={id} className={seg === id ? "on" : ""} onClick={() => setSeg(id)}>
              {label} {n != null ? <span className="n">{n}</span> : null}
            </button>
          ))}
        </div>
        <span className="grow" />
        <label className="ap-search">
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search comments" aria-label="Search comments" />
        </label>
        <button type="button" className="btn btn-secondary" disabled={busy || !counts.unread} onClick={() => void markAll()}>
          <Check size={14} />
          Mark all as read
        </button>
      </div>
      <div className="card">
        {groups.length === 0 ? (
          <NotAvailable title="No comments here" text="Comments on posts you published from SocialCastly show up here." />
        ) : (
          groups.map((g, gi) => {
            const isOpen = open[g.id] ?? gi === 0;
            const unread = g.list.filter((c) => !c.is_read).length;
            const unreplied = g.list.filter((c) => !c.replied && !c.is_own).length;
            return (
              <div className="ap-cg" key={g.id}>
                <button type="button" className="ap-cg-h" onClick={() => setOpen((o) => ({ ...o, [g.id]: !isOpen }))} aria-expanded={isOpen}>
                  <ChevronDown size={14} style={{ transform: isOpen ? "none" : "rotate(-90deg)" }} />
                  {g.thumb ? <img src={g.thumb} alt="" className="ap-thumb" /> : <span className="ap-thumb is-empty" />}
                  <span className="ap-tp-t grow">
                    <b>{g.excerpt || "Post"}</b>
                    <span>{g.at ? new Date(g.at).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" }) : ""}</span>
                  </span>
                  {unread ? <span className="bs-pill nodot is-blue">{unread} unread</span> : null}
                  {unreplied ? <span className="bs-pill nodot is-amber">{unreplied} not replied</span> : null}
                  <span className="ap-cg-n">
                    {g.list.length} comment{g.list.length === 1 ? "" : "s"}
                  </span>
                </button>
                {isOpen ? (
                  <div className="ap-cl">
                    {g.list.slice(0, 5).map((c) => (
                      <div className="ap-c" key={c.id}>
                        <span className="ap-c-av">{(c.author_name || c.author_handle || "?").slice(0, 2).toUpperCase()}</span>
                        <div className="grow">
                          <div className="ap-c-h">
                            <b>{c.author_name || c.author_handle || "Someone"}</b>
                            {c.author_handle ? <span>@{String(c.author_handle).replace(/^@/, "")}</span> : null}
                            <span>· {ago(c.created_at_provider || c.fetched_at)}</span>
                            {!c.is_read ? <i className="ap-c-dot" aria-label="Unread" /> : null}
                          </div>
                          <p>{c.text}</p>
                        </div>
                      </div>
                    ))}
                    <button type="button" className="bs-link ap-c-open" onClick={() => onOpenPost?.({ id: g.id }, { tab: "comments" })}>
                      <MessageSquare size={14} />
                      Open to reply
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function AnalyticsTab({ account, mine, snaps, loading }) {
  const [days, setDays] = useState(30);
  const totals = insightTotals(mine, snaps, { days });
  const eng = dailySeries(mine, snaps, { days: Math.min(days, 90), metric: "engagements" });
  const reach = dailySeries(mine, snaps, { days: Math.min(days, 90), metric: "reach" });
  const hasSeries = eng.some((p) => p.has);
  return (
    <div className="ap-grid">
      <div className="ap-bar">
        <div className="card ap-summary grow">
          {totals.hasData ? (
            <>
              <span className="bs-pill nodot is-green">
                <Check size={12} /> {totals.posts} post{totals.posts === 1 ? "" : "s"} with numbers
              </span>
              <span>
                Engagement rate <b>{percent(totals.rate)}</b> over the last {days} days.
              </span>
            </>
          ) : (
            <span className="muted">{loading ? "Loading numbers…" : `No numbers for the last ${days} days yet.`}</span>
          )}
        </div>
        <div className="bs-seg">
          {[7, 30, 90].map((d) => (
            <button type="button" key={d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>
              {d} days
            </button>
          ))}
        </div>
      </div>
      <div className="bs-kpis">
        <Kpi label="Reach" value={totals.reach} change={totals.change.reach} loading={loading} />
        <Kpi label="Engagement rate" value={totals.rate} format={percent} change={totals.change.rate} points loading={loading} />
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">Followers</div>
            <div className="bs-kv na">Not available</div>
            <span className="bs-kd">{networkLabel(account.platform)} doesn’t share this with us yet</span>
          </div>
        </div>
        <Kpi label="Link clicks" value={totals.clicks} change={null} loading={loading} />
      </div>
      <div className="ap-row2 is-even">
        <div className="card">
          <div className="bs-ch">
            <h2>Reach</h2>
            <span className="xs subtle">By the day each post went out</span>
          </div>
          <div className="ap-chart">
            {reach.some((p) => p.has) ? <LineChart points={reach} color="var(--acc)" /> : <NotAvailable title="No numbers yet" />}
          </div>
        </div>
        <div className="card">
          <div className="bs-ch">
            <h2>Engagements</h2>
            <span className="xs subtle">Likes, comments, shares and saves</span>
          </div>
          <div className="ap-chart">
            {hasSeries ? <LineChart points={eng} color="var(--acc)" /> : <NotAvailable title="No numbers yet" />}
          </div>
        </div>
      </div>
      <div className="ap-row2 is-even">
        <div className="card">
          <div className="bs-ch">
            <h2>Follower growth</h2>
          </div>
          <NotAvailable text={`${networkLabel(account.platform)} doesn’t share follower history with us yet.`} />
        </div>
        <div className="card">
          <div className="bs-ch">
            <h2>Best times to post</h2>
          </div>
          <NotAvailable text="We need a few more weeks of posts on this channel to suggest times." />
        </div>
      </div>
    </div>
  );
}

