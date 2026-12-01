// fix23: one rule for the Create post split button (main action + chevron menu).
// The chevron is disabled whenever the main action is, so the split button reads as one unit.
export const NO_CHANNEL_HINT = "Choose a channel first";
export const BLOCKED_HINT = "Fix the errors above to post";
export const NO_SLOTS_HINT = "Set your posting times first";

/** Returns { disabled, reason }. Order: busy, no channel, blocking errors, queue without posting times. */
export function scheduleButtonState({ busy = false, blocked = false, blockHint = "", mode = "schedule", noSlots = false, channelCount = 0 } = {}) {
  if (busy) return { disabled: true, reason: "" };
  if (!channelCount || channelCount < 1) return { disabled: true, reason: NO_CHANNEL_HINT };
  if (blocked) return { disabled: true, reason: blockHint || BLOCKED_HINT };
  if (mode === "queue" && noSlots) return { disabled: true, reason: NO_SLOTS_HINT };
  return { disabled: false, reason: "" };
}

/** Same gate for every submit path (button, form Enter, shortcuts). */
export function canSubmitPost(opts) {
  return !scheduleButtonState(opts).disabled;
}
