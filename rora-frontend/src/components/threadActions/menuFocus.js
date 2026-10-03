/**
 * Where focus goes as the message menu opens and closes. Kept apart from the
 * component so the rules can be checked without a DOM.
 */

const NON_TEXT_INPUTS = /^(button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/i;

/**
 * A control someone is typing into. Opening the menu leaves focus there:
 * moving it would drop the phone's keyboard mid-sentence, which a long press
 * on a message never used to do.
 */
export function isTextEntry(node) {
  if (!node || typeof node !== "object") return false;
  if (node.isContentEditable) return true;
  const tag = String(node.tagName || "").toUpperCase();
  if (tag === "TEXTAREA") return true;
  if (tag !== "INPUT") return false;
  return !NON_TEXT_INPUTS.test(String(node.type || "text"));
}

/** The first item of an open menu that can take focus. */
export function firstMenuItem(menu) {
  return menu?.querySelector?.('[role="menuitem"]:not(:disabled)') || null;
}

/**
 * Whether focus is on something inside the menu's `<details>` other than its
 * trigger: an item that disappears when the menu closes, taking focus to
 * <body> unless it is handed back first.
 */
export function focusIsOnMenuItem(details, trigger, active) {
  return !!details && !!active && active !== trigger && details.contains(active);
}
