// Channel groups for Create post. Saved in this browser only (there is no server storage for them yet).
const KEY = "sc_channel_groups";

function store() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Keep only well-formed groups whose channels still exist; drop groups left empty. */
export function cleanGroups(groups, accounts = []) {
  const live = new Set((accounts || []).filter((a) => a && a.is_active !== false).map((a) => a.id));
  const list = Array.isArray(groups) ? groups : [];
  return list
    .filter((g) => g && typeof g.id === "string" && typeof g.name === "string" && Array.isArray(g.accountIds))
    .map((g) => ({ id: g.id, name: g.name.trim().slice(0, 40), accountIds: g.accountIds.filter((id) => live.has(id)) }))
    .filter((g) => g.name && g.accountIds.length);
}

export function loadGroups(accounts, storage = store()) {
  try {
    return cleanGroups(JSON.parse(storage?.getItem(KEY) || "[]"), accounts);
  } catch {
    return [];
  }
}

export function saveGroups(groups, storage = store()) {
  try {
    storage?.setItem(KEY, JSON.stringify(groups));
  } catch {
    /* storage full or blocked: groups just won't persist */
  }
}

/** Add or replace a group. Names must be unique (case-insensitive) and the group needs a channel. */
export function upsertGroup(groups, { id, name, accountIds }) {
  const clean = String(name || "").trim();
  if (!clean) return { error: "Give this group a name" };
  if (!accountIds?.length) return { error: "Pick at least one channel" };
  if (groups.some((g) => g.id !== id && g.name.toLowerCase() === clean.toLowerCase())) {
    return { error: "You already have a group with this name" };
  }
  const group = { id: id || `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name: clean.slice(0, 40), accountIds: [...new Set(accountIds)] };
  const next = id && groups.some((g) => g.id === id) ? groups.map((g) => (g.id === id ? group : g)) : [...groups, group];
  return { groups: next, group };
}

/** Which saved group matches the current selection exactly ("" when none). */
export function matchingGroup(groups, selectedIds = []) {
  const want = new Set(selectedIds);
  const hit = groups.find((g) => g.accountIds.length === want.size && g.accountIds.every((id) => want.has(id)));
  return hit ? hit.id : "";
}

/** Ids to toggle so the selection becomes `target` exactly. */
export function togglesFor(selectedIds = [], target = []) {
  const now = new Set(selectedIds);
  const want = new Set(target);
  return [...selectedIds.filter((id) => !want.has(id)), ...target.filter((id) => !now.has(id))];
}
