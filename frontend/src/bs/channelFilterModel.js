/** Options and keyboard moves for the "All channels" dropdown (ChannelFilter). No React. */
import { NETWORK_LABEL } from "./networks.js";

// Network order in the dropdown; anything else follows in the order it was given.
export const CHANNEL_FILTER_ORDER = ["instagram", "facebook", "linkedin", "tiktok", "youtube", "threads", "x", "pinterest"];

/**
 * [{ value: "all", label: "All channels" }, { value: "instagram", label: "Instagram" }, ...].
 * includeAll: false drops the "All channels" row (for pickers that need one network).
 */
export function channelFilterOptions(platforms = [], { includeAll = true } = {}) {
  const seen = new Set();
  const list = [];
  for (const p of platforms || []) {
    const key = p === "twitter" ? "x" : p;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    list.push(key);
  }
  const rank = (p) => {
    const i = CHANNEL_FILTER_ORDER.indexOf(p);
    return i === -1 ? CHANNEL_FILTER_ORDER.length : i;
  };
  list.sort((a, b) => rank(a) - rank(b));
  const rows = list.map((p) => ({ value: p, label: NETWORK_LABEL[p] || p }));
  return includeAll ? [{ value: "all", label: "All channels" }, ...rows] : rows;
}

/** Next highlighted row for a key press in the open list (wraps for arrows). Returns null for other keys. */
export function channelFilterMove(index, key, count) {
  if (count <= 0) return null;
  if (key === "ArrowDown") return (index + 1 + count) % count;
  if (key === "ArrowUp") return (index - 1 + count) % count;
  if (key === "Home" || key === "PageUp") return 0;
  if (key === "End" || key === "PageDown") return count - 1;
  return null;
}
