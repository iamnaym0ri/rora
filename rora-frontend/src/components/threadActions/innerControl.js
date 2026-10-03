/**
 * A row that is clickable as a whole (a Verse chat message opens its sender's
 * profile, a Feed card opens its post) still contains controls of its own:
 * the message actions, Reply, links, mentions, an edit field. A click on one
 * of those belongs to that control alone. Without this, tapping a message's
 * ellipsis or Reply also opened the sender's profile.
 */
export const INNER_CONTROL_SELECTOR = [
  "button",
  "a",
  "input",
  "textarea",
  "select",
  "summary",
  "details",
  "[role='button']",
  "[role='link']",
  "[role='menuitem']",
  "[contenteditable]:not([contenteditable='false'])",
].join(", ");

/**
 * The control inside `row` that `target` belongs to, or null when the click
 * was on the row itself. The row never counts, even when a surface makes it
 * a control of its own.
 */
export function innerControlTarget(target, row) {
  if (!target || typeof target.closest !== "function") return null;
  const control = target.closest(INNER_CONTROL_SELECTOR);
  if (!control || control === row) return null;
  return row && typeof row.contains === "function" && row.contains(control) ? control : null;
}
