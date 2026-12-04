/** Pure helpers for published-post delete UI (composer format wiring is untouched). */

export const NETWORK_NAMES = {
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  twitter: "X",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
  pinterest: "Pinterest",
  threads: "Threads",
  bluesky: "Bluesky",
};

export function platformOf(post, account) {
  return String(account?.platform || post?.preview_platform || "").toLowerCase();
}

export function postPermalink(post) {
  const metadata = post?.post_metadata || {};
  const url = metadata.permalink || metadata.permalink_url || metadata.post_url || metadata.url;
  return typeof url === "string" && /^https?:\/\//i.test(url) ? url : "";
}

export function networkName(post, account) {
  const p = platformOf(post, account);
  return NETWORK_NAMES[p] || account?.platform || "the network";
}

/** True when DELETE /posts/:id will also delete the post on the provider (published with a real provider id). */
export function willRemoteDelete(post) {
  return Boolean(post?.provider_post_id) && !String(post.provider_post_id).startsWith("inbox:");
}

export function canDeletePost(post) {
  return post?.status !== "publishing";
}

/** Published posts show Delete. The confirmation handles provider-specific behavior. */
export function rowMenuActions(post) {
  if (!post) return { edit: false, delete: false };
  return { edit: post.status !== "published", delete: canDeletePost(post) };
}

export function deleteCopy(post, network) {
  return willRemoteDelete(post)
    ? `It will be removed from ${network} too. This can't be undone.`
    : `It's removed from SocialCastly only. Nothing was published, so nothing changes on ${network}.`;
}

/** Body copy for the shared delete modal. Local/unpublished wording stays the pre-existing queue sentence. */
export function deleteModalBody(post, network) {
  return willRemoteDelete(post)
    ? `It will be removed from ${network} too. This can't be undone.`
    : "This will remove the post from your queue. This can't be undone.";
}

export function remoteDeleteFailedMessage(network) {
  return `Couldn't delete from ${network}. It's not your fault \u2014 please try again later.`;
}

/**
 * Title + message for the failed remote-delete toast. When the network refused the request
 * (the server reports "HTTP 401/403"), trying again later won't help, so say what will.
 */
export function remoteDeleteFailedToast(network, error) {
  const name = network || "the network";
  const detail = `${error?.detail || ""} ${error?.message || ""}`;
  const refused = [401, 403].includes(error?.providerStatus) || /\(HTTP 40[13]\)/.test(detail);
  return {
    title: `Couldn't delete from ${name}`,
    message: refused
      ? `${name} didn't let SocialCastly delete it. Reconnect ${name}, then try again \u2014 or delete it in the ${name} app.`
      : "It's not your fault \u2014 please try again later.",
  };
}

export const TIKTOK_NO_DELETE_NOTE =
  "To delete this post, open it in the TikTok app.";

/**
 * Shared in-flight lock so confirm + toast "Try again" cannot fire two DELETEs for the same post,
 * and a failure never looks like success (no optimistic remove).
 */
export function createDeleteController() {
  const inflight = new Set();
  return {
    isBusy(id) {
      return inflight.has(id);
    },
    async run(request, post) {
      const id = post?.id;
      if (!id) return { status: "error", post, error: new Error("Missing post") };
      if (inflight.has(id)) return { status: "busy", post };
      inflight.add(id);
      try {
        await request(`/posts/${id}`, { method: "DELETE" });
        return { status: "ok", post };
      } catch (error) {
        return { status: "error", post, error };
      } finally {
        inflight.delete(id);
      }
    },
  };
}

export const publishedDeleteController = createDeleteController();
