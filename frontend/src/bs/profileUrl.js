/** Public profile link for a connected account, built only from what the account row has. No React. */

function username(account) {
  const meta = account?.extra_metadata || {};
  const raw = account?.username || meta.username || meta.handle || "";
  return String(raw).trim().replace(/^@/, "");
}

export function profileUrl(account) {
  if (!account) return "";
  const meta = account.extra_metadata || {};
  const explicit = meta.profile_url || meta.link || meta.url || "";
  if (/^https:\/\//i.test(explicit)) return explicit;
  const user = username(account);
  const id = String(account.platform_account_id || "").trim();
  const safe = (value) => encodeURIComponent(value);
  switch (account.platform) {
    case "instagram":
      return user ? `https://www.instagram.com/${safe(user)}/` : "";
    case "x":
    case "twitter":
      return user ? `https://x.com/${safe(user)}` : "";
    case "tiktok":
      return user ? `https://www.tiktok.com/@${safe(user)}` : "";
    case "threads":
      return user ? `https://www.threads.net/@${safe(user)}` : "";
    case "pinterest":
      return user ? `https://www.pinterest.com/${safe(user)}/` : "";
    case "facebook":
      return id && /^\d+$/.test(id) ? `https://www.facebook.com/${id}` : "";
    case "youtube":
      return id.startsWith("UC") ? `https://www.youtube.com/channel/${safe(id)}` : "";
    case "linkedin":
      return account.account_type === "organization" && /^\d+$/.test(id)
        ? `https://www.linkedin.com/company/${id}/`
        : "";
    default:
      return "";
  }
}
