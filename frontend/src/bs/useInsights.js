// Latest insight snapshot for each post, fetched through the engagement client and cached for a
// few minutes so the Dashboard, Analytics and the Account panel don't refetch the same posts.
import { useEffect, useMemo, useState } from "react";

const TTL = 5 * 60 * 1000;
const cache = new Map(); // post id -> { at, latest }

export function clearInsightsCache() {
  cache.clear();
}

export default function useInsights(client, posts = [], { limit = 60, nonce = 0 } = {}) {
  const ids = useMemo(
    () =>
      (posts || [])
        .filter((p) => p && p.status === "published")
        .slice(0, limit)
        .map((p) => p.id),
    [posts, limit],
  );
  const key = ids.join(",");
  const [state, setState] = useState({ snaps: {}, loading: false });
  useEffect(() => {
    let alive = true;
    if (!client?.insights || !ids.length) {
      setState({ snaps: {}, loading: false });
      return undefined;
    }
    const now = Date.now();
    const fresh = {};
    const missing = [];
    for (const id of ids) {
      const hit = cache.get(id);
      if (hit && now - hit.at < TTL && !nonce) {
        if (hit.latest) fresh[id] = hit.latest;
      } else missing.push(id);
    }
    if (!missing.length) {
      setState({ snaps: fresh, loading: false });
      return undefined;
    }
    setState({ snaps: fresh, loading: true });
    (async () => {
      const next = { ...fresh };
      // A few at a time so a big workspace doesn't flood the server.
      for (let i = 0; i < missing.length; i += 6) {
        const batch = missing.slice(i, i + 6);
        const results = await Promise.allSettled(batch.map((id) => client.insights(id)));
        results.forEach((r, j) => {
          const latest = r.status === "fulfilled" ? r.value?.latest || null : null;
          if (r.status === "fulfilled") cache.set(batch[j], { at: Date.now(), latest });
          if (latest) next[batch[j]] = latest;
        });
        if (!alive) return;
      }
      if (alive) setState({ snaps: next, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [client, key, nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
