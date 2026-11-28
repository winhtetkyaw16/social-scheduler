// Analytics (blue-slate screen 17). Numbers come from each published post's latest stored insight
// snapshot. Followers aren't shared by the networks yet, so those parts say "Not available".
import React, { useMemo, useState } from "react";
import { ChevronDown, Download, Filter, Lightbulb } from "lucide-react";
import { IdAvatar, accountDisplayName, accountHandle, ChannelTile } from "../sc/ui.jsx";
import useInsights from "./useInsights.js";
import { compact, dailySeries, insightTotals, percent } from "./accountStats.js";
import { channelRows, reportCsv, shareByNetwork, topPosts } from "./analyticsModel.js";
import { rangeWindow } from "./dashboardModel.js";
import { NETWORK_LABEL, networkColor } from "./networks.js";
import { LineChart, SegBar } from "./charts.jsx";

const DAY = 864e5;
const METRICS = [
  ["impressions", "Impressions"],
  ["engagements", "Engagements"],
  ["clicks", "Clicks"],
  ["followers", "Followers"],
];

function Change({ value, suffix, pts = false }) {
  if (value == null) return <span className="bs-kd">No earlier period to compare</span>;
  const up = value >= 0;
  return (
    <span className="bs-kd">
      <span className={up ? "up" : "down"}>
        {up ? "↗" : "↘"} {pts ? `${(Math.abs(value) * 100).toFixed(1)} pts` : percent(Math.abs(value))}
      </span>{" "}
      {suffix}
    </span>
  );
}

export default function AnalyticsPage({ posts = [], accounts = [], client, onOpenPost, onOpenAccount }) {
  const [days, setDays] = useState(30);
  const [net, setNet] = useState("all");
  const [metric, setMetric] = useState("impressions");
  const now = Date.now();
  const win = rangeWindow(days, now);
  const byId = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const platforms = [...new Set(accounts.filter((a) => a.is_active !== false).map((a) => a.platform))];
  const shownAccounts = net === "all" ? accounts : accounts.filter((a) => a.platform === net);
  const shown = useMemo(
    () => (net === "all" ? posts : posts.filter((p) => byId.get(p.connected_account_id)?.platform === net)),
    [posts, net, byId],
  );
  const published = useMemo(
    () =>
      shown
        .filter((p) => p.status === "published")
        .sort((a, b) => new Date(b.published_at || b.scheduled_at) - new Date(a.published_at || a.scheduled_at)),
    [shown],
  );
  const { snaps, loading } = useInsights(client, published, { limit: 150 });
  const totals = insightTotals(shown, snaps, { days, now });
  const series = metric === "followers" ? [] : dailySeries(shown, snaps, { days, now, metric });
  const prev = metric === "followers" ? [] : dailySeries(shown, snaps, { days, now: now - days * DAY, metric });
  const has = series.some((p) => p.has);
  const sum = series.reduce((a, p) => a + p.value, 0);
  const prevSum = prev.reduce((a, p) => a + p.value, 0);
  const best = has ? series.reduce((b, p) => (p.value > b.value ? p : b), series[0]) : null;
  const rows = channelRows(shown, shownAccounts, snaps, win).filter((r) => r.posts > 0 || r.impressions != null);
  const share = shareByNetwork(rows);
  const top = topPosts(shown, snaps, win, 5);
  const fmtDay = (t) => new Date(t).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });

  function download() {
    const csv = reportCsv(shown, accounts, snaps, win);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const el = document.createElement("a");
    el.href = url;
    el.download = `socialcastly-report-${days}-days.csv`;
    el.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div className="db an">
      <div className="page-head">
        <div>
          <h1>Analytics</h1>
          <p>How your posts are doing across every channel.</p>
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
          <button type="button" className="btn btn-secondary" onClick={download} disabled={!shown.length}>
            <Download size={15} />
            Download report
          </button>
        </div>
      </div>

      <div className="bs-kpis">
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">Impressions</div>
            <div className={`bs-kv${totals.impressions == null ? " na" : ""}`}>
              {totals.impressions == null ? (loading ? "…" : "Not available") : compact(totals.impressions)}
            </div>
            {totals.impressions == null ? null : <Change value={totals.change.impressions} suffix={`vs previous ${days} days`} />}
          </div>
        </div>
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">Engagements</div>
            <div className={`bs-kv${totals.engagements == null ? " na" : ""}`}>
              {totals.engagements == null ? (loading ? "…" : "Not available") : compact(totals.engagements)}
            </div>
            {totals.engagements == null ? null : <Change value={totals.change.engagements} suffix={`vs previous ${days} days`} />}
          </div>
        </div>
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">Engagement rate</div>
            <div className={`bs-kv${totals.rate == null ? " na" : ""}`}>
              {totals.rate == null ? (loading ? "…" : "Not available") : percent(totals.rate)}
            </div>
            {totals.rate == null ? null : <Change value={totals.change.rate} suffix={`vs previous ${days} days`} pts />}
          </div>
        </div>
        <div className="card bs-kpi">
          <div>
            <div className="bs-kl">New followers</div>
            <div className="bs-kv na">Not available</div>
            <span className="bs-kd">Your networks don’t share follower counts with us yet</span>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="bs-ch">
          <h2>{METRICS.find((m) => m[0] === metric)[1]} over time</h2>
          <div className="row" style={{ gap: 16 }}>
            {metric !== "followers" ? (
              <span className="an-legend">
                <span>
                  <i className="solid" /> Last {days} days
                </span>
                <span>
                  <i className="dash" /> Previous {days} days
                </span>
              </span>
            ) : null}
            <div className="bs-seg sm">
              {METRICS.map(([id, label]) => (
                <button type="button" key={id} className={metric === id ? "on" : ""} onClick={() => setMetric(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {metric === "followers" ? (
          <div className="bs-na" style={{ minHeight: 240 }}>
            <b>Not available</b>
            <span>Your networks don’t share follower history with us yet.</span>
          </div>
        ) : has ? (
          <>
            <div className="an-chart">
              <LineChart points={series} prev={prev} height={220} />
            </div>
            <div className="bs-insight">
              <Lightbulb size={14} />
              <span>
                {prevSum ? (
                  <>
                    {sum >= prevSum ? "Up" : "Down"} <b>{percent(Math.abs(sum / prevSum - 1))}</b> on the previous {days} days.{" "}
                  </>
                ) : null}
                Best day was <b>{fmtDay(best.t)}</b> with {compact(best.value)} {metric}.
              </span>
            </div>
          </>
        ) : (
          <div className="bs-na" style={{ minHeight: 240 }}>
            <b>{loading ? "Loading…" : "No numbers yet"}</b>
            {!loading ? <span>Numbers show up once your published posts have been out for a while.</span> : null}
          </div>
        )}
      </div>

      <div className="bs-grid">
        <div className="card">
          <div className="bs-ch">
            <h2>By channel</h2>
            <span className="xs muted">Last {days} days</span>
          </div>
          {rows.length ? (
            <div className="an-table-wrap">
              <table className="an-table">
                <thead>
                  <tr>
                    <th>Channel</th>
                    <th className="r" title="Not available yet">Followers</th>
                    <th className="r">Posts</th>
                    <th className="r">Impressions</th>
                    <th className="r">Engagements</th>
                    <th className="r">Rate</th>
                    <th>Share of impressions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.account.id}>
                      <td>
                        <button type="button" className="an-acc" onClick={() => onOpenAccount?.(r.account.id)}>
                          <IdAvatar account={r.account} size={28} />
                          <span className="db-ut">
                            <b>{NETWORK_LABEL[r.account.platform] || accountDisplayName(r.account)}</b>
                            <span className="db-usub">{accountHandle(r.account) || accountDisplayName(r.account)}</span>
                          </span>
                        </button>
                      </td>
                      <td className="r subtle">—</td>
                      <td className="r">{r.posts}</td>
                      <td className="r">{r.impressions == null ? <span className="subtle">—</span> : compact(r.impressions)}</td>
                      <td className="r">{r.engagements == null ? <span className="subtle">—</span> : compact(r.engagements)}</td>
                      <td className="r">{r.rate == null ? <span className="subtle">—</span> : percent(r.rate)}</td>
                      <td>
                        {r.share == null ? (
                          <span className="xs subtle">Not available</span>
                        ) : (
                          <span className="an-share">
                            <span className="an-bar">
                              <i style={{ width: `${Math.max(2, r.share * 100)}%`, background: networkColor(r.account.platform) }} />
                            </span>
                            <span className="xs">{percent(r.share, 0)}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {share.length > 1 ? (
                <div className="db-where">
                  <SegBar parts={share.map((p) => ({ ...p, label: NETWORK_LABEL[p.key] || "Other", color: networkColor(p.key) }))} />
                </div>
              ) : null}
              <p className="an-note xs subtle">
                “—” means the network didn’t share that number. Followers aren’t available yet.
              </p>
            </div>
          ) : (
            <div className="bs-na">
              <b>No published posts in this period</b>
            </div>
          )}
        </div>
        <div className="bs-col">
          <div className="card">
            <div className="bs-ch">
              <h2>Top posts</h2>
            </div>
            {top.length ? (
              top.map(({ post, value, label }) => {
                const a = byId.get(post.connected_account_id);
                return (
                  <button type="button" className="an-top" key={post.id} onClick={() => onOpenPost?.(post)}>
                    {post.media_urls?.[0] ? <img className="db-thumb" src={post.media_urls[0]} alt="" /> : <span className="db-thumb is-empty" />}
                    <span className="db-ut">
                      <b>{post.content || "Untitled post"}</b>
                      <span className="db-usub">
                        {a ? <ChannelTile platform={a.platform} size={14} /> : null}
                        {a ? NETWORK_LABEL[a.platform] : ""} · {fmtDay(post.published_at || post.scheduled_at)}
                      </span>
                    </span>
                    <span className="an-val">
                      <b>{compact(value)}</b>
                      <span>{label}</span>
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="bs-na">
                <b>{loading ? "Loading…" : "No numbers yet"}</b>
              </div>
            )}
          </div>
          <div className="card">
            <div className="bs-ch">
              <h2>New followers</h2>
            </div>
            <div className="bs-na">
              <b>Not available</b>
              <span>Your networks don’t share follower counts with us yet.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
