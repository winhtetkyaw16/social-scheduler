/** Network names, colours and chart order for blue-slate. No React. */

export const NETWORK_LABEL = {
  instagram: "Instagram",
  facebook: "Facebook Page",
  x: "X",
  twitter: "X",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
  pinterest: "Pinterest",
};

/** CSS colour for a network's data (charts, legends). Unknown networks are "Other" grey. */
export function networkColor(platform) {
  const key = platform === "twitter" ? "x" : platform;
  return NETWORK_LABEL[key] ? `var(--ch-${key})` : "var(--ch-other)";
}

// Facebook and LinkedIn are both blue, so TikTok sits between them by default.
const CHART_ORDER = ["instagram", "facebook", "tiktok", "linkedin", "x", "youtube", "threads", "pinterest"];
const BLUES = new Set(["facebook", "linkedin"]);

/**
 * Orders networks for stacked bars and legends so Facebook and LinkedIn never sit next to each
 * other. When they are the only two, `gap` is true and the chart draws a 1.5px gap between them.
 */
export function chartOrder(platforms = []) {
  const keys = [...new Set((platforms || []).map((p) => (p === "twitter" ? "x" : p)).filter(Boolean))];
  const rank = (p) => (CHART_ORDER.includes(p) ? CHART_ORDER.indexOf(p) : CHART_ORDER.length);
  const order = keys.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  for (let i = 0; i < order.length - 1; i += 1) {
    if (BLUES.has(order[i]) && BLUES.has(order[i + 1])) {
      const spare = order.findIndex((p, j) => !BLUES.has(p) && j > i + 1);
      if (spare !== -1) {
        const [item] = order.splice(spare, 1);
        order.splice(i + 1, 0, item);
      } else {
        const before = order.findIndex((p, j) => !BLUES.has(p) && j < i);
        if (before !== -1) {
          // Move the first blue to the front so a neutral network separates them.
          const [blue] = order.splice(i, 1);
          order.unshift(blue);
          return chartOrder.recheck(order);
        }
        return { order, gap: true };
      }
    }
  }
  return { order, gap: false };
}
chartOrder.recheck = (order) => {
  for (let i = 0; i < order.length - 1; i += 1) {
    if (BLUES.has(order[i]) && BLUES.has(order[i + 1])) return { order, gap: true };
  }
  return { order, gap: false };
};

/** True when two neighbouring networks in `order` are Facebook and LinkedIn. */
export function bluesAdjacent(order = []) {
  return order.some((p, i) => i > 0 && BLUES.has(p) && BLUES.has(order[i - 1]));
}
