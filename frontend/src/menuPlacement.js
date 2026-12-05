/**
 * Where to put a small popup menu (position: fixed) next to its trigger button so it stays fully
 * on screen: below the button, right-aligned with it (or left-aligned with align "left"); flips above when there is no room below and
 * slides left/right to stay inside the window. Pure so node --test can check it.
 */
export function menuPlacement(rect, menuW, menuH, viewW, viewH, gap = 4, margin = 8, align = "right") {
  const want = align === "left" ? rect.left : rect.right - menuW;
  const left = Math.min(Math.max(margin, want), Math.max(margin, viewW - menuW - margin));
  let top = rect.bottom + gap;
  let placement = "below";
  if (top + menuH > viewH - margin && rect.top - gap - menuH >= margin) {
    top = rect.top - gap - menuH;
    placement = "above";
  } else if (top + menuH > viewH - margin) {
    top = Math.max(margin, viewH - margin - menuH);
  }
  return { left: Math.round(left), top: Math.round(top), placement };
}
