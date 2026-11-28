// Dashboard (blue-slate screens 01-02). Every figure comes from posts, approvals, queue slots,
// approval history and stored insight snapshots. Widgets without data say so instead of guessing.
import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowRight, Check, ChevronDown, Filter, Lightbulb, RotateCcw, X } from "lucide-react";
import { IdAvatar, Avatar, ChannelTile, accountDisplayName, accountHandle, postTitle } from "../sc/ui.jsx";
import { PostRowMenu, DeletePostModal, DeleteFailedToast, failedBannerText } from "../sc/PostActions.jsx";
import { publishedDeleteController } from "../publishedDelete.js";
import { selectUpNext, upNextTime } from "../upNext.js";
import { networkLabel } from "../accountCaptions.js";
import useInsights from "./useInsights.js";
import { compact, dailySeries, insightTotals, percent } from "./accountStats.js";
import {
  DAY_LABELS,
  SLOT_LABELS,
  bestTimes,
  byNetwork,
  getStartedSteps,
  kpiCounts,
  rangeWindow,
  weekStacks,
} from "./dashboardModel.js";
import { NETWORK_LABEL, networkColor } from "./networks.js";
import { LineChart, SegBar } from "./charts.jsx";

const DAY = 864e5;
const METRICS = [
  ["impressions", "Impressions"],
  ["engagements", "Engagements"],
  ["clicks", "Clicks"],
  ["followers", "Followers"],
];

function dayLabel(t, now = new Date()) {
  const d = new Date(t);
  const k = (x) => new Date(x).toDateString();
  const tomorrow = new Date(now.getTime() + DAY);
  if (k(d) === k(now)) return "Today";
  if (k(d) === k(tomorrow)) return "Tomorrow";
  return d.toLocaleDateString([], { weekday: "long" });
}
function timeLabel(t) {
  return t ? new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "—";
}
function ago(value) {
  const t = value ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(t)) return "";
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}
function Delta({ now, before, suffix = "more than last period" }) {
  if (before == null) return null;
  const diff = now - before;
  if (!diff) return <span className="bs-kd">Same as last period</span>;
  return (
    <span className="bs-kd">
      <span className={diff > 0 ? "up" : "down"}>
        {diff > 0 ? "↗" : "↘"} {Math.abs(diff)}
      </span>{" "}
      {diff > 0 ? suffix : suffix.replace("more", "fewer")}
    </span>
  );
}
function Spark({ values = [] }) {
  if (values.length < 2 || values.every((v) => !v)) return null;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 80},${26 - (v / max) * 22}`).join(" ");
  return (
    <svg className="db-spark" viewBox="0 0 80 28" aria-hidden="true">
      <polyline points={pts} />
    </svg>
  );
}
function statusPill(post, approval) {
  if (approval) return <span className="bs-pill is-amber">Needs approval</span>;
  if (post.status === "published") return <span className="bs-pill is-green">Published</span>;
  if (post.status === "failed") return <span className="bs-pill is-red">Couldn’t post</span>;
  if (post.status === "queued") return <span className="bs-pill is-blue">Queued</span>;
  if (post.status === "publishing") return <span className="bs-pill is-blue">Posting now</span>;
  return <span className="bs-pill is-blue">Scheduled</span>;
}
function NA({ title = "Not available", text }) {
  return (
    <div className="bs-na">
      <b>{title}</b>
      {text ? <span>{text}</span> : null}
    </div>
  );
}

export default function Dashboard({
  user,
  accounts = [],
  posts = [],
  approvals = [],
  goToTab,
  openStudio,
  onRetryPost,
  onOpenPost,
  onOpenAccount,
  onReconnect,
  request,
  client,
  onPostDeleted,
}) {
  const [days, setDays] = useState(7);
  const [net, setNet] = useState("all");
  const [upTab, setUpTab] = useState("all");
  const [metric, setMetric] = useState("impressions");
  const [deleting, setDeleting] = useState(null);
  const [deleteFail, setDeleteFail] = useState(null);
  const [retryingDelete, setRetryingDelete] = useState(false);
  const [slots, setSlots] = useState(null);
  const [history, setHistory] = useState(null);
  const [hideStart, setHideStart] = useState(() => {
    try {
      return localStorage.getItem("sc_get_started_hidden") === "1";
    } catch {
      return false;
    }
  });
  const now = new Date();
  const acc = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const platforms = useMemo(() => [...new Set(accounts.filter((a) => a.is_active !== false).map((a) => a.platform))], [accounts]);
  const shown = useMemo(
    () => (net === "all" ? posts : posts.filter((p) => acc.get(p.connected_account_id)?.platform === net)),
    [posts, net, acc],
  );
  const recentPublished = useMemo(
    () =>
      shown
        .filter((p) => p.status === "published")
        .sort((a, b) => new Date(b.published_at || b.scheduled_at) - new Date(a.published_at || a.scheduled_at)),
    [shown],
  );
  const { snaps, loading } = useInsights(client, recentPublished, { limit: 80 });

  useEffect(() => {
    let alive = true;
    if (!request) return undefined;
    request("/publish/queue-slots")
      .then((rows) => alive && setSlots(Array.isArray(rows) ? rows : []))
      .catch(() => alive && setSlots(null));
    request("/publish/approvals/history")
      .then((rows) => alive && setHistory(Array.isArray(rows) ? rows : []))
      .catch(() => alive && setHistory(null));
    return () => {
      alive = false;
    };
  }, [request]);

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

  const hour = now.getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const first = (user?.full_name || "").split(/\s+/)[0];
  const k = kpiCounts(shown, days, now.getTime());
  const win = rangeWindow(days, now.getTime());
  const totals = insightTotals(shown, snaps, { days, now: now.getTime() });
  const sparkPub = Array.from({ length: 7 }, (_, i) => {
    const end = now.getTime() - (6 - i) * (days / 7) * DAY;
    const start = end - (days / 7) * DAY;
    return shown.filter((p) => p.status === "published" && new Date(p.published_at || p.scheduled_at).getTime() > start && new Date(p.published_at || p.scheduled_at).getTime() <= end).length;
  });
  const sparkSched = Array.from({ length: 7 }, (_, i) => {
    const start = now.getTime() + i * (days / 7) * DAY;
    const end = start + (days / 7) * DAY;
    return shown.filter((p) => ["scheduled", "queued"].includes(p.status) && new Date(p.scheduled_at).getTime() >= start && new Date(p.scheduled_at).getTime() < end).length;
  });
  const impSeries = dailySeries(shown, snaps, { days, now: now.getTime(), metric: "impressions" });
  const oldestApproval = approvals.reduce((min, a) => Math.min(min, new Date(a.updated_at || a.created_at || Date.now()).getTime()), Date.now());

  // Up next: scheduled, queued and recently failed posts, soonest first.
  const upcoming = selectUpNext(shown, now, { limit: 12, failedCap: 4 }) || [];
  const attention = upcoming.filter((p) => p.status === "failed" || acc.get(p.connected_account_id)?.needs_reconnect);
  const upList = upTab === "attention" ? attention : upTab === "scheduled" ? upcoming.filter((p) => p.status !== "failed") : upcoming;
  const groups = [];
  for (const p of upList.slice(0, 9)) {
    const t = upNextTime(p);
    const label = dayLabel(t, now);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(p);
    else groups.push({ label, date: t, items: [p] });
  }

  const week = weekStacks(shown, accounts, now.getTime());
  const best = bestTimes(shown, snaps, { minPosts: 8 });
  const where = byNetwork(shown, accounts, snaps, metric === "followers" ? "impressions" : metric, win);
  const metricSeries = metric === "followers" ? [] : dailySeries(shown, snaps, { days, now: now.getTime(), metric });
  const prevSeries = metric === "followers" ? [] : dailySeries(shown, snaps, { days, now: now.getTime() - days * DAY, metric });
  const metricTotal = metricSeries.reduce((a, p) => a + p.value, 0);
  const prevTotal = prevSeries.reduce((a, p) => a + p.value, 0);
  const metricHas = metricSeries.some((p) => p.has);
  const bestDay = metricHas ? metricSeries.reduce((b, p) => (p.value > b.value ? p : b), metricSeries[0]) : null;
  const steps = getStartedSteps({ accounts, posts, slots });
  const stepsDone = steps.filter((s) => s.done).length;
  const healthRows = accounts
    .filter((a) => a.is_active !== false)
    .map((a) => {
      const failed = posts.some((p) => p.connected_account_id === a.id && p.status === "failed");
      return { a, state: a.needs_reconnect ? "reconnect" : failed ? "failed" : "ok" };
    });

  return (
    <div className="db">
      <div className="page-head">
        <div>
          <h1>
            {greet}
            {first ? `, ${first}` : ""}
          </h1>
          <p>
            {now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })} ·{" "}
            {k.laterToday ? `${k.laterToday} post${k.laterToday === 1 ? "" : "s"} go out later today` : "Nothing else goes out today"}
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="bs-seg">
            {[7, 30, 90].map((d) => (
              <button type="button" key={d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>
                {d} days
              </button>
            ))}
          </div>
          <label className="db-filter">
            <Filter size={14} strokeWidth={1.75} />
            <select value={net} onChange={(e) => setNet(e.target.value)} aria-label="Filter by channel">
              <option value="all">All channels</option>
              {platforms.map((p) => (
                <option key={p} value={p}>
                  {NETWORK_LABEL[p] || p}
                </option>
              ))}
            </select>
            <ChevronDown size={14} strokeWidth={1.75} />
          </label>
        </div>
      </div>

      <div className="bs-kpis">
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">Scheduled</div>
            <div className="bs-kv">{k.scheduled}</div>
            <span className="bs-kd">In the next {days} days</span>
          </div>
          <Spark values={sparkSched} />
        </div>
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">Published</div>
            <div className="bs-kv">{k.published}</div>
            <Delta now={k.published} before={k.publishedBefore} suffix="more than last period" />
          </div>
          <Spark values={sparkPub} />
        </div>
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">Impressions</div>
            {totals.impressions == null ? (
              <>
                <div className="bs-kv na">{loading ? "…" : "Not available"}</div>
                <span className="bs-kd">{loading ? "Loading" : `No numbers for the last ${days} days yet`}</span>
              </>
            ) : (
              <>
                <div className="bs-kv">{compact(totals.impressions)}</div>
                <span className="bs-kd">
                  {totals.change.impressions == null ? (
                    "No earlier period to compare"
                  ) : (
                    <>
                      <span className={totals.change.impressions >= 0 ? "up" : "down"}>
                        {totals.change.impressions >= 0 ? "↗" : "↘"} {percent(Math.abs(totals.change.impressions))}
                      </span>{" "}
                      vs previous {days} days
                    </>
                  )}
                </span>
              </>
            )}
          </div>
          <Spark values={impSeries.map((p) => p.value).filter((_, i, all) => i % Math.max(1, Math.floor(all.length / 12)) === 0)} />
        </div>
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">Waiting for approval</div>
            <div className="bs-kv">{approvals.length}</div>
            <span className="bs-kd">
              {approvals.length ? `Oldest has waited ${Math.max(1, Math.round((Date.now() - oldestApproval) / DAY))} day${Math.round((Date.now() - oldestApproval) / DAY) > 1 ? "s" : ""}` : "Nothing to review"}
            </span>
          </div>
          {approvals.length ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => goToTab("approvals")}>
              Review
            </button>
          ) : null}
        </div>
      </div>

      <div className="bs-grid db-row">
        <div className="card db-up">
          <div className="bs-ch">
            <h2>Up next</h2>
            <div className="bs-seg sm">
              <button type="button" className={upTab === "all" ? "on" : ""} onClick={() => setUpTab("all")}>
                All
              </button>
              <button type="button" className={upTab === "scheduled" ? "on" : ""} onClick={() => setUpTab("scheduled")}>
                Scheduled
              </button>
              <button type="button" className={upTab === "attention" ? "on" : ""} onClick={() => setUpTab("attention")}>
                Needs attention {attention.length ? <span className="n">{attention.length}</span> : null}
              </button>
            </div>
          </div>
          {groups.length ? (
            groups.map((g) => (
              <React.Fragment key={g.label + g.date}>
                <div className="db-grp">
                  <span>{g.label}</span>
                  <span>{new Date(g.date).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}</span>
                </div>
                {g.items.map((p) => {
                  const a = acc.get(p.connected_account_id);
                  const failed = p.status === "failed";
                  return (
                    <div className="db-urow" key={p.id}>
                      <button type="button" className="db-uopen" onClick={() => onOpenPost?.(p)}>
                        {p.media_urls?.[0] ? <img className="db-thumb" src={p.media_urls[0]} alt="" /> : <span className="db-thumb is-empty" />}
                        <span className="db-ut">
                          <b>{p.content || "Untitled post"}</b>
                          {failed ? (
                            <span className="db-usub err">
                              {a ? <ChannelTile platform={a.platform} size={14} /> : null}
                              {a?.needs_reconnect ? `We couldn’t post this to ${networkLabel(a.platform)}.` : failedBannerText(p, a)}
                            </span>
                          ) : (
                            <span className="db-usub">
                              {a ? <ChannelTile platform={a.platform} size={14} /> : null}
                              {a ? networkLabel(a.platform) : "Channel"}
                              <i className="sep" />
                              {a ? accountHandle(a) : ""}
                            </span>
                          )}
                        </span>
                      </button>
                      {failed && a?.needs_reconnect ? (
                        <button type="button" className="bs-link db-rec" onClick={() => onReconnect?.(a)}>
                          Reconnect {networkLabel(a.platform)}
                        </button>
                      ) : (
                        <span className="db-utime">{timeLabel(upNextTime(p))}</span>
                      )}
                      <span>{statusPill(p)}</span>
                      <span className="db-uact">
                        {failed && onRetryPost ? (
                          <button type="button" className="bs-ibtn" title="Try again" aria-label="Try again" onClick={() => onRetryPost(p.id)}>
                            <RotateCcw size={14} />
                          </button>
                        ) : null}
                        <PostRowMenu post={p} account={a} onEdit={() => onOpenPost?.(p)} onDelete={request ? () => setDeleting(p) : null} />
                      </span>
                    </div>
                  );
                })}
              </React.Fragment>
            ))
          ) : (
            <div className="bs-na" style={{ minHeight: 200 }}>
              <b>{upTab === "attention" ? "Nothing needs attention" : "Nothing scheduled yet"}</b>
              <span>{upTab === "attention" ? "All your channels are posting fine." : "Schedule a post and it will show up here."}</span>
              {upTab !== "attention" ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openStudio()} style={{ marginTop: 8 }}>
                  Create a post
                </button>
              ) : null}
            </div>
          )}
          <div className="db-foot">
            <button type="button" className="bs-link" onClick={() => goToTab("calendar")}>
              Open calendar <ArrowRight size={14} />
            </button>
          </div>
        </div>
        <div className="bs-col">
          <div className="card">
            <div className="bs-ch">
              <h2>
                Waiting for approval {approvals.length ? <span className="bs-cnt">{approvals.length}</span> : null}
              </h2>
              <button type="button" className="bs-link" onClick={() => goToTab("approvals")}>
                View all
              </button>
            </div>
            {approvals.length ? (
              approvals.slice(0, 3).map((a) => (
                <div className="db-arow" key={a.id}>
                  <span className="db-thumb is-empty" />
                  <span className="db-ut">
                    <b>{postTitle(a)}</b>
                    <span className="db-usub">
                      {a.requested_by_name || "Sent for review"} · {ago(a.updated_at || a.created_at)}
                    </span>
                  </span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => goToTab("approvals")}>
                    Review
                  </button>
                </div>
              ))
            ) : (
              <NA title="Nothing waiting" text="Posts sent for approval show up here." />
            )}
          </div>
          {!hideStart ? (
            <div className="card">
              <div className="bs-ch">
                <h2>Get started</h2>
                <button
                  type="button"
                  className="bs-ibtn"
                  aria-label="Hide Get started"
                  onClick={() => {
                    setHideStart(true);
                    try {
                      localStorage.setItem("sc_get_started_hidden", "1");
                    } catch {
                      /* still hidden for this visit */
                    }
                  }}
                >
                  <X size={14} />
                </button>
              </div>
              <div className="db-gs">
                <div className="db-gs-bar">
                  <span className="db-prog">
                    <i style={{ width: `${(stepsDone / steps.length) * 100}%` }} />
                  </span>
                  <span className="xs muted">
                    {stepsDone} of {steps.length}
                  </span>
                </div>
                {steps.map((s) => (
                  <div className={`db-step${s.done ? " done" : ""}`} key={s.id}>
                    <span className="db-check">{s.done ? <Check size={11} strokeWidth={3} /> : null}</span>
                    <span className="grow">{s.label}</span>
                    {!s.done ? (
                      <button type="button" className="bs-link xs" onClick={() => (s.go === "studio" ? openStudio() : goToTab(s.go))}>
                        Set up
                      </button>
                    ) : null}
                  </div>
                ))}
                <button type="button" className="bs-link xs db-gs-all" onClick={() => goToTab("onboarding")}>
                  Open the full setup guide
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="bs-grid db-row">
        <div className="card">
          <div className="bs-ch">
            <h2>{METRICS.find((m) => m[0] === metric)[1]} over time</h2>
            <div className="bs-seg sm">
              {METRICS.map(([id, label]) => (
                <button type="button" key={id} className={metric === id ? "on" : ""} onClick={() => setMetric(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {metric === "followers" ? (
            <NA text="Your networks don’t share follower history with us yet." />
          ) : metricHas ? (
            <>
              <div className="db-stats">
                <div>
                  <span className="db-big">{compact(metricTotal)}</span>
                  {prevTotal ? (
                    <span className={`bs-pill nodot ${metricTotal >= prevTotal ? "is-green" : ""}`}>
                      {metricTotal >= prevTotal ? "↗" : "↘"} {percent(Math.abs(metricTotal / prevTotal - 1))}
                    </span>
                  ) : null}
                  <div className="xs muted">vs previous {days} days</div>
                </div>
                <div className="db-mini">
                  <div>
                    <span>Daily average</span>
                    <b>{compact(metricTotal / days)}</b>
                  </div>
                  <div>
                    <span>Engagements</span>
                    <b>{compact(totals.engagements)}</b>
                  </div>
                  <div>
                    <span>Engagement rate</span>
                    <b>{percent(totals.rate)}</b>
                  </div>
                </div>
              </div>
              <div className="db-chart">
                <LineChart points={metricSeries} prev={prevSeries} height={208} />
              </div>
              {where.parts.length ? (
                <div className="db-where">
                  <div className="xs muted">Where it came from</div>
                  <SegBar parts={where.parts.map((p) => ({ ...p, label: NETWORK_LABEL[p.key] || "Other", color: networkColor(p.key) }))} />
                  <div className="db-legend">
                    {where.parts.map((p) => (
                      <span key={p.key}>
                        <i style={{ background: networkColor(p.key) }} />
                        {NETWORK_LABEL[p.key] || "Other"} {percent(p.value / Math.max(1, where.parts.reduce((s, x) => s + x.value, 0)), 0)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
              {bestDay ? (
                <div className="bs-insight">
                  <Lightbulb size={14} />
                  <span>
                    Your best day was <b>{new Date(bestDay.t).toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" })}</b> with{" "}
                    {compact(bestDay.value)} {metric}.
                  </span>
                </div>
              ) : null}
            </>
          ) : (
            <NA title={loading ? "Loading…" : "No numbers yet"} text={loading ? "" : "Numbers show up once your published posts have been out for a while."} />
          )}
        </div>
        <div className="card">
          <div className="bs-ch">
            <h2>Channel health</h2>
            <button type="button" className="bs-link" onClick={() => goToTab("accounts")}>
              Manage
            </button>
          </div>
          {healthRows.length ? (
            healthRows.map(({ a, state }) => (
              <div className={`db-hrow${state === "reconnect" ? " is-bad" : ""}`} key={a.id}>
                <button type="button" className="db-hopen" onClick={() => onOpenAccount?.(a.id)}>
                  <ChannelTile platform={a.platform} size={24} />
                  <span className="db-ut">
                    <b>{NETWORK_LABEL[a.platform] || a.platform}</b>
                    <span className="db-usub">{accountHandle(a) || accountDisplayName(a)}</span>
                  </span>
                </button>
                {state === "reconnect" ? (
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => onReconnect?.(a)}>
                    Reconnect
                  </button>
                ) : state === "failed" ? (
                  <span className="db-hs is-amber">● Has posts that didn’t go out</span>
                ) : (
                  <span className="db-hs">● Connected</span>
                )}
              </div>
            ))
          ) : (
            <div className="bs-na">
              <b>No channels yet</b>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => goToTab("onboarding")}>
                Get started
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="db-row3">
        <div className="card">
          <div className="bs-ch">
            <h2>Posts this week</h2>
            <span className="xs muted">
              {week.days[0].date.toLocaleDateString([], { day: "numeric", month: "short" })} – {week.days[6].date.toLocaleDateString([], { day: "numeric", month: "short" })}
            </span>
          </div>
          <div className="ap-pad">
            <div className="db-wk-head">
              <span className="db-big">{week.done}</span>
              <span className="muted">of {week.planned} planned</span>
            </div>
            <span className="db-prog" style={{ marginTop: 8 }}>
              <i style={{ width: `${week.planned ? (week.done / week.planned) * 100 : 0}%` }} />
            </span>
            <div className="db-wk">
              {week.days.map((d) => (
                <div className={`db-wk-col${d.date.toDateString() === now.toDateString() ? " today" : ""}`} key={d.date.toISOString()}>
                  <span className="db-wk-n">{d.total || ""}</span>
                  <span className="db-wk-track">
                  <span className="db-wk-stack" style={{ height: `${(d.total / week.max) * 100}%` }}>
                    {week.order.map((n) => {
                      const part = d.parts[n];
                      if (!part) return null;
                      return (
                        <React.Fragment key={n}>
                          {part.done ? <i style={{ flex: part.done, background: networkColor(n) }} title={`${NETWORK_LABEL[n] || "Other"}: ${part.done} published`} /> : null}
                          {part.planned ? <i style={{ flex: part.planned, background: networkColor(n), opacity: 0.45 }} title={`${NETWORK_LABEL[n] || "Other"}: ${part.planned} scheduled`} /> : null}
                          {part.failed ? <i className="db-wk-fail" style={{ flex: part.failed }} title={`${NETWORK_LABEL[n] || "Other"}: ${part.failed} didn’t go out`} /> : null}
                        </React.Fragment>
                      );
                    })}
                  </span>
                  </span>
                  <span className="db-wk-l">{DAY_LABELS[(d.date.getDay() + 6) % 7]}</span>
                </div>
              ))}
            </div>
            <div className="db-legend">
              {week.order.map((n) => (
                <span key={n}>
                  <i style={{ background: networkColor(n) }} />
                  {NETWORK_LABEL[n] || "Other"}
                </span>
              ))}
            </div>
          </div>
          <div className="bs-insight">
            <Lightbulb size={14} />
            <span>Faded bars are posts still waiting to go out.</span>
          </div>
        </div>
        <div className="card">
          <div className="bs-ch">
            <h2>Best times to post</h2>
          </div>
          {best.ready ? (
            <div className="ap-pad">
              <div className="db-heat">
                <span />
                {DAY_LABELS.map((d) => (
                  <span className="db-heat-l" key={d}>
                    {d}
                  </span>
                ))}
                {SLOT_LABELS.map((label, slot) => (
                  <React.Fragment key={label}>
                    <span className="db-heat-l r">{label}</span>
                    {DAY_LABELS.map((_, day) => {
                      const rank = best.top.find((t) => t.day === day && t.slot === slot)?.rank;
                      return (
                        <span className={`db-cell h${best.level[day][slot]}`} key={day}>
                          {rank ? <b>{rank}</b> : null}
                        </span>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
              <div className="db-top">
                {best.top.map((t) => (
                  <div key={t.rank}>
                    <b>{t.rank}</b>
                    <span className="grow">
                      {DAY_LABELS[t.day]}, {SLOT_LABELS[t.slot]}
                    </span>
                    <span className="up">{t.lift > 0 ? `+${Math.round(t.lift * 100)}% engagement` : "average"}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <NA
              title={loading ? "Loading…" : "Not enough posts yet"}
              text={loading ? "" : `We suggest times once at least 8 published posts have numbers. You have ${best.used}.`}
            />
          )}
        </div>
        <div className="card">
          <div className="bs-ch">
            <h2>Team activity</h2>
            <button type="button" className="bs-link" onClick={() => goToTab("approvals")}>
              See all
            </button>
          </div>
          {history && history.length ? (
            history.slice(0, 6).map((h) => (
              <div className="db-team" key={h.id}>
                <Avatar name={h.reviewer_name || "Someone"} size={28} />
                <span className="db-ut">
                  <b>{h.reviewer_name || "Someone"}</b>
                  <span className="db-usub">
                    {h.decision === "approved" ? "Approved" : h.decision === "rejected" ? "Turned down" : "Asked for changes on"} “{postTitle(h)}”
                  </span>
                </span>
                <span className="xs subtle">{ago(h.decided_at)}</span>
              </div>
            ))
          ) : (
            <NA title={history ? "No team activity yet" : "Not available"} text="Approvals and changes by your team show up here." />
          )}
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
      {deleteFail && <DeleteFailedToast network={deleteFail.network} busy={retryingDelete} onTryAgain={retryFailedDelete} />}
    </div>
  );
}
