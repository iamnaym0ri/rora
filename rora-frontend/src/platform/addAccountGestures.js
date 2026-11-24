// Release 2.2.19n addendum (owner, 20 Nov 2026): adding an account, the way back.
//
// "when u click create account or log into option in accout switch overlay, It takes u to login page yes but add the
// swipe right functionality to go back where u came from, even when u click create account in login page, u should be
// able to swipe back to go back to login page once more then one more swipe back will bring u back to the profile page,
// refine the UX transitions please."
//
// - Going back is one step of history: Create account › Log in › the page the flow began on. A swipe to the right, the
//   screen's back arrow and Android's Back key all take the same step (AccountSwitchHost).
// - Log in and Create account never pile up: the link back to the screen just left steps back to it instead of opening
//   it again (`cameFrom`, router location state), so the history is at most: origin, Log in, Create account.
//   #2744 (owner, 24 Nov): the same for Forgot password, profile setup and the appeal page, and when signed out too
//   (`stepBackTo`).
// - These are the rules only (no DOM, no router), so node:test covers them.
import { historyIndex } from "./accountSwitch.js";

/** The router location state Log in and Create account set when one opens the other while adding an account. */
export const ADD_ACCOUNT_FROM = "roraAddAccountFrom";

/** `{ roraAddAccountFrom: screen }`, the state a link between the two screens carries ("login" or "register"). */
export const fromScreen = (screen) => ({ [ADD_ACCOUNT_FROM]: screen });

/** Whether this screen was opened from `screen` (so the link back to it steps back instead). */
export function cameFrom(locationState, screen) {
  return Boolean(locationState && typeof locationState === "object" && locationState[ADD_ACCOUNT_FROM] === screen);
}

/**
 * #2744 (owner, 24 Nov: Back alternated between Forgot password and Log in, forever). Every link between the sign-in
 * screens (Log in, Create account, profile setup, Forgot password, the appeal page), signed in or not, carries the
 * screen it was opened from (`fromScreen`). A link to the screen this one was opened from steps back to it (one
 * entry of history) instead of opening it again on top, so Back (the key, the swipe, the arrow) walks the screens in
 * order and leaves them. Returns whether it stepped back (the link's own navigation is then cancelled).
 */
export function stepBackTo(event, locationState, screen, navigate) {
  if (!cameFrom(locationState, screen)) return false;
  event?.preventDefault?.();
  navigate(-1);
  return true;
}

/**
 * One step back while adding an account. While the history entry behind this one belongs to the flow (or is the page
 * it began on), it is one step of history; `lands` says whether that step reaches the origin. Without a usable index
 * (a provider round trip reloaded the document, an old flow record), the origin itself, replacing this screen.
 */
export function addAccountBackStep({ flow = null, historyIdx = null } = {}) {
  const at = historyIndex(historyIdx);
  const origin = historyIndex(flow?.originIdx);
  if (at !== null && origin !== null && at > origin) {
    return { kind: "history", lands: at - 1 === origin ? "origin" : "screen" };
  }
  return { kind: "origin", path: flow?.origin || "/profile" };
}

// ─── The swipe ────────────────────────────────────────────────────────────────────────────────────────────────────
// A swipe to the right from anywhere on the screen, as Instagram's way back works. It follows the finger once it is
// clearly sideways, and on release goes back when it travelled a third of the screen or was a quick flick.
export const SWIPE = Object.freeze({
  lockPx: 10, // movement before the swipe decides its direction
  slope: 0.6, // at most this much vertical per horizontal
  commitRatio: 0.33, // of the screen's width
  flickPx: 56,
  flickVelocity: 0.45, // px per ms
});

/** Once the touch moved `lockPx`: "back" (rightwards and mostly sideways), "none" (anything else), "" (not yet). */
export function swipeAxis(dx, dy) {
  if (!(Math.hypot(dx, dy) >= SWIPE.lockPx)) return "";
  return dx > 0 && Math.abs(dy) <= dx * SWIPE.slope ? "back" : "none";
}

/** On release: "back" when far enough or flicked, else "cancel" (the screen settles where it was). */
export function swipeBackDecision({ dx = 0, ms = 0, width = 0 } = {}) {
  if (!(dx > 0)) return "cancel";
  const w = width > 0 ? width : 360;
  if (dx >= w * SWIPE.commitRatio) return "back";
  const velocity = ms > 0 ? dx / ms : 0;
  return dx >= SWIPE.flickPx && velocity >= SWIPE.flickVelocity ? "back" : "cancel";
}

const FIELD_TAGS = new Set(["input", "textarea", "select"]);
const SIDEWAYS_SCROLL = new Set(["auto", "scroll"]);

/**
 * Whether a swipe may begin on `target`: not in a field (moving a caret or selecting text), not in an open dialog,
 * not in anything that scrolls or swipes sideways itself (Log in's showcase carousel), and not in anything marked
 * `data-no-swipe-back`.
 */
export function swipeStartAllowed(target, { getStyle = globalThis.getComputedStyle } = {}) {
  for (let node = target; node && node.nodeType === 1; node = node.parentElement) {
    const tag = String(node.tagName || "").toLowerCase();
    if (FIELD_TAGS.has(tag) || node.isContentEditable) return false;
    if (node.hasAttribute?.("data-no-swipe-back")) return false;
    const role = node.getAttribute?.("role");
    if (role === "dialog" || role === "alertdialog") return false;
    if (String(node.className || "").includes("login-carousel")) return false;
    if (node.scrollWidth > node.clientWidth + 1 && typeof getStyle === "function") {
      const overflowX = getStyle(node)?.overflowX;
      if (SIDEWAYS_SCROLL.has(overflowX)) return false;
    }
  }
  return true;
}
