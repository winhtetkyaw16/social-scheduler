// Drag-and-drop state for the Create post composer card (fix17). Pure, so node --test can cover it.
// Only drags that carry files count as media; plain text drags are left to the caption textarea.

export const DROP_HINT = "Drop to add media";
export const DROP_HINT_NO_CHANNEL = "Choose a channel first to add media";

/** True when a DataTransfer (or its `types` list) carries files. */
export function carriesFiles(dt) {
  const types = dt?.types;
  if (!types) return false;
  if (typeof types.includes === "function") return types.includes("Files");
  if (typeof types.contains === "function") return types.contains("Files");
  return Array.from(types).includes("Files");
}

/**
 * Nested dragenter/dragleave counting: entering a child fires dragenter on it before dragleave on
 * the parent, so a plain boolean would flicker off. `active` stays true until every enter has left.
 */
export function createDragState(onChange = () => {}) {
  let depth = 0;
  let active = false;
  const set = (next) => {
    if (next === active) return;
    active = next;
    onChange(active);
  };
  return {
    enter(dt) {
      if (!carriesFiles(dt)) return false;
      depth += 1;
      set(true);
      return true;
    },
    over(dt) {
      return carriesFiles(dt);
    },
    leave(dt) {
      if (!carriesFiles(dt) || depth === 0) return false;
      depth -= 1;
      if (depth === 0) set(false);
      return true;
    },
    drop(dt) {
      const files = carriesFiles(dt);
      depth = 0;
      set(false);
      return files;
    },
    reset() {
      depth = 0;
      set(false);
    },
    active: () => active,
    depth: () => depth,
  };
}

export function dropHint(canAttach) {
  return canAttach ? DROP_HINT : DROP_HINT_NO_CHANNEL;
}
