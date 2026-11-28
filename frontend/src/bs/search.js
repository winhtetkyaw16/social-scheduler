/** Client-side search over posts and channels already loaded in the workspace. No React. */

function norm(value) {
  return String(value || "")
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

const NETWORK_WORDS = {
  instagram: "instagram ig",
  facebook: "facebook fb page",
  x: "x twitter",
  twitter: "x twitter",
  linkedin: "linkedin",
  tiktok: "tiktok",
  youtube: "youtube yt",
  threads: "threads",
  pinterest: "pinterest",
};

/**
 * Returns up to `limit` channels and posts matching every word of the query.
 * Channels match on name, handle or network; posts on their text. Newest posts first.
 */
export function searchWorkspace(query, posts = [], accounts = [], limit = 6) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return { channels: [], posts: [] };
  const safeAccounts = (Array.isArray(accounts) ? accounts : []).filter(Boolean);
  const byId = new Map(safeAccounts.map((account) => [account.id, account]));
  const hit = (text) => words.every((word) => text.includes(word));
  const channels = safeAccounts
    .filter((account) => account.is_active !== false)
    .filter((account) =>
      hit(
        norm(
          `${account.account_name} ${account.username || account.extra_metadata?.username || ""} ${
            NETWORK_WORDS[account.platform] || account.platform
          }`,
        ),
      ),
    )
    .slice(0, limit);
  const found = (Array.isArray(posts) ? posts : [])
    .filter((post) => post && hit(norm(post.content)))
    .sort(
      (a, b) =>
        new Date(b.scheduled_at || b.created_at || 0) - new Date(a.scheduled_at || a.created_at || 0),
    )
    .slice(0, limit)
    .map((post) => ({ post, account: byId.get(post.connected_account_id) || null }));
  return { channels, posts: found };
}
