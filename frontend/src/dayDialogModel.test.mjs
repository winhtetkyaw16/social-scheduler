import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  dayStatus,
  STATUS_LABEL,
  dayCounts,
  daySummary,
  daySummaryParts,
  channelChips,
  filterByChannel,
  groupByTime,
  isPastDay,
  isVideoUrl,
  cardMedia,
  canEditFromDay,
  dayHeading,
  PAST_DAY_NOTE,
  NEW_POST_LABEL,
} from "./bs/dayDialogModel.js";
import { BANNED_COPY } from "./bs/confirmCopy.js";

const accounts = [
  { id: "a1", platform: "threads", account_name: "yehtet5272" },
  { id: "a2", platform: "youtube", account_name: "SocialCastly" },
  { id: "a3", platform: "tiktok", account_name: "Dobl zark" },
  { id: "a4", platform: "twitter", account_name: "WH" },
];
const at = (h, m) => new Date(2026, 10, 4, h, m).toISOString();
const posts = [
  { id: 1, connected_account_id: "a2", status: "published", published_at: at(9, 27), content: "yt" },
  { id: 2, connected_account_id: "a1", status: "published", published_at: at(9, 27), content: "th" },
  { id: 3, connected_account_id: "a3", status: "failed", scheduled_at: at(11, 45), content: "tt" },
  { id: 4, connected_account_id: "a1", status: "scheduled", scheduled_at: at(10, 18), content: "th2" },
  { id: 5, connected_account_id: "a4", status: "queued", scheduled_at: at(10, 18), content: "x" },
];

test("status maps to Published / Scheduled / Couldn't post", () => {
  assert.equal(dayStatus({ status: "published" }), "published");
  assert.equal(dayStatus({ status: "failed" }), "failed");
  for (const s of ["scheduled", "queued", "publishing", "pending", "draft", undefined]) assert.equal(dayStatus({ status: s }), "scheduled");
  assert.deepEqual(STATUS_LABEL, { published: "Published", scheduled: "Scheduled", failed: "Couldn't post" });
});

test("counts and summary only list states that are present", () => {
  const c = dayCounts(posts);
  assert.deepEqual(c, { total: 5, published: 2, scheduled: 2, failed: 1 });
  assert.equal(daySummary(c), "5 posts · 2 published · 2 scheduled · 1 couldn't post");
  const all = dayCounts(Array.from({ length: 12 }, (_, i) => ({ id: i, status: "published" })));
  assert.equal(daySummary(all), "12 posts · 12 published");
  assert.deepEqual(daySummaryParts(dayCounts([{ status: "scheduled" }])), { lead: "1 post", rest: ["1 scheduled"] });
  assert.equal(daySummary(dayCounts([])), "0 posts");
});

test("channel chips: All first, then only networks present that day, in first-post order", () => {
  const chips = channelChips(posts, accounts);
  assert.deepEqual(
    chips.map((c) => `${c.label} ${c.count}`),
    ["All 5", "YouTube 1", "Threads 2", "TikTok 1", "X 1"],
  );
  assert.equal(chips[4].platform, "x", "twitter is shown as X");
  assert.ok(!chips.some((c) => c.platform === "linkedin"));
});

test("filter by channel", () => {
  assert.equal(filterByChannel(posts, accounts, "all").length, 5);
  assert.deepEqual(filterByChannel(posts, accounts, "threads").map((p) => p.id), [2, 4]);
  assert.deepEqual(filterByChannel(posts, accounts, "x").map((p) => p.id), [5]);
  assert.deepEqual(filterByChannel(posts, accounts, "linkedin"), []);
});

test("groups posts by time, sorted, with one heading per minute", () => {
  const fmt = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  const g = groupByTime(posts, fmt);
  assert.deepEqual(g.map((x) => x.label), ["9:27", "10:18", "11:45"]);
  assert.deepEqual(g.map((x) => x.posts.map((p) => p.id)), [[1, 2], [4, 5], [3]]);
  const g2 = groupByTime(filterByChannel(posts, accounts, "threads"), fmt);
  assert.deepEqual(g2.map((x) => x.label), ["9:27", "10:18"]);
  assert.equal(groupByTime([{ id: 9, status: "draft" }])[0].label, "No time");
});

test("past vs today/future day decides the footer", () => {
  const now = new Date(2026, 11, 1, 20, 0);
  assert.equal(isPastDay(new Date(2026, 10, 4), now), true);
  assert.equal(isPastDay(new Date(2026, 10, 30, 23, 59), now), true);
  assert.equal(isPastDay(new Date(2026, 11, 1, 0, 0), now), false, "today can still take a post");
  assert.equal(isPastDay(new Date(2026, 11, 1, 23, 59), now), false);
  assert.equal(isPastDay(new Date(2026, 11, 2), now), false);
  assert.equal(PAST_DAY_NOTE, "This day has already passed, so you can't add a new post here.");
  assert.equal(NEW_POST_LABEL, "New post on this day");
});

test("media thumbnail and video detection", () => {
  assert.equal(cardMedia({ media_urls: [] }), null);
  assert.deepEqual(cardMedia({ media_urls: ["https://x/y.jpg"] }), { url: "https://x/y.jpg", video: false });
  assert.equal(cardMedia({ media_urls: ["https://x/clip.MP4?sig=1"] }).video, true);
  assert.equal(isVideoUrl("data:video/mp4;base64,AAA"), true);
  assert.equal(isVideoUrl("data:image/jpeg;base64,AAA"), false);
});

test("Edit only for scheduled posts", () => {
  assert.equal(canEditFromDay({ status: "scheduled" }), true);
  assert.equal(canEditFromDay({ status: "queued" }), true);
  assert.equal(canEditFromDay({ status: "publishing" }), false);
  assert.equal(canEditFromDay({ status: "published" }), false);
  assert.equal(canEditFromDay({ status: "failed" }), false);
});

test("heading reads like the mockup", () => {
  const h = dayHeading(new Date(2026, 10, 4), "en-US");
  assert.equal(h.kicker, "November 2026");
  assert.equal(h.title, "Wednesday, November 4");
});

test("copy rule and wiring: dialog text never uses banned words; popover replaced", () => {
  const dlg = readFileSync(new URL("./bs/DayDialog.jsx", import.meta.url), "utf8");
  const model = readFileSync(new URL("./bs/dayDialogModel.js", import.meta.url), "utf8");
  const jsxText = [...dlg.matchAll(/>([^<>{}]+)</g)].map((m) => m[1].trim()).filter(Boolean);
  const attrs = [...dlg.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map((m) => m[1]);
  const copy = [
    ...jsxText,
    ...attrs,
    ...Object.values(STATUS_LABEL),
    PAST_DAY_NOTE,
    NEW_POST_LABEL,
    "No caption",
    "No posts on this day.",
    daySummary(dayCounts(posts)),
    ...channelChips(posts, accounts).map((c) => c.label),
  ];
  assert.ok(jsxText.includes("Open") && jsxText.includes("Edit"));
  for (const s of copy) assert.doesNotMatch(s, BANNED_COPY, `"${s}"`);
  assert.match(dlg, /"No caption"/);
  assert.match(dlg, /No posts on this day\./);
  assert.match(dlg, /useBodyScrollLock\(true\)/);
  assert.match(dlg, /aria-modal="true"/);
  assert.match(dlg, /e\.key === "Escape"/);
  const ps = readFileSync(new URL("./PublishSection.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(ps, /DayPopover/);
  assert.match(ps, /<DayDialog/);
});
