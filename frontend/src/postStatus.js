import { networkName, platformOf } from "./publishedDelete.js";

export function remotePostStatusLabel(post, account) {
  if (post?.remote_status !== "deleted") return null;
  return platformOf(post, account) ? `Deleted on ${networkName(post, account)}` : "Deleted";
}

// fix18: one status -> tone map for every status pill/badge (list rows, calendar popover, day
// dialog, Post details, dashboard). Tones: success (green), warning (amber), error (red), neutral.
// "Deleted on <network>" is always amber, even though the post's own status is still "published".
export const STATUS_TONE = {
  deleted: "warning",
  unconfirmed: "warning",
  changes_requested: "warning",
  published: "success",
  approved: "success",
  failed: "error",
  rejected: "error",
  scheduled: "neutral",
  queued: "neutral",
  publishing: "neutral",
  pending: "neutral",
  draft: "neutral",
  archived: "neutral",
};

/** The status key a pill should show: "deleted" wins over the post's own status. */
export function statusKey(post, status = post?.status, { checkConfirmed = false } = {}) {
  if (post?.remote_status === "deleted") return "deleted";
  if (checkConfirmed && status === "published" && post && !post.provider_post_id) return "unconfirmed";
  return status || "draft";
}

export function toneOf(key) {
  return STATUS_TONE[key] || "neutral";
}

/** Tone for a post (or a bare status string). */
export function statusTone(post, opts) {
  if (typeof post === "string") return toneOf(post);
  return toneOf(statusKey(post, post?.status, opts));
}

/** Class names for the two pill families used in the app. */
export const BADGE_CLASS = { success: "b-success", warning: "b-warning", error: "b-error", neutral: "" };
export const PILL_CLASS = { success: "is-green", warning: "is-amber", error: "is-red", neutral: "is-blue" };

export function statusMatchesFilter(post, filter) {
  if (!filter || filter === "all") return true;
  if (filter === "remote_deleted") return post?.remote_status === "deleted";
  if (filter === "scheduled") return ["scheduled", "queued", "publishing"].includes(post?.status);
  if (filter === "published") return post?.status === "published" && post?.remote_status !== "deleted";
  return post?.status === filter;
}

export function filterPublishPosts(
  posts,
  accounts,
  { status = "all", platform = "all", accountId = "all" } = {},
) {
  const accountMap = new Map(
    (Array.isArray(accounts) ? accounts : []).map((account) => [account.id, account]),
  );
  return (Array.isArray(posts) ? posts : []).filter((post) => {
    if (!post || post.status === "archived") return false;
    if (!statusMatchesFilter(post, status)) return false;
    if (accountId !== "all" && String(post.connected_account_id) !== String(accountId))
      return false;
    if (platform !== "all") {
      const account = accountMap.get(post.connected_account_id);
      if (!account || account.platform !== platform) return false;
    }
    return true;
  });
}
