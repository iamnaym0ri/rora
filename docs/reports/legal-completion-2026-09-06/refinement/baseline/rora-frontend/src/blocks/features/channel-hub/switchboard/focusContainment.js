// Channel Hub Switchboard — modal focus containment (Phase 4A-R6A).
//
// ISOLATED. The DOM helper (`collectFocusableElements`) reads a container's
// focusable order; the wrap resolver (`resolveWrapTarget`) is PURE and decides
// where a contained Tab should land. Both are reused by the ONE context surface
// owner (SwitchboardContextPane). No React, no network, no second overlay
// manager, no framework. The modal owner contains keyboard focus and makes its
// own shell background inert; a non-modal docked pane is never trapped or
// isolated, and external owner overlays (Command/account/Resource) are not
// touched.

// Tabbable candidates in DOM order. `[tabindex="-1"]` and disabled controls are
// excluded; visibility is filtered by the collector below.
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "audio[controls]",
  "video[controls]",
  "details > summary:first-of-type",
  "iframe",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function isVisiblyFocusable(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.hasAttribute("disabled")) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  if (el.tabIndex < 0) return false;
  // A detached / display:none / collapsed node exposes no client rects; a
  // removed row must never be treated as a wrap boundary.
  if (typeof el.getClientRects === "function" && el.getClientRects().length === 0) return false;
  return true;
}

// Ordered, visible, tabbable elements inside `container` (inclusive of nested).
export function collectFocusableElements(container) {
  if (!container || typeof container.querySelectorAll !== "function") return [];
  const out = [];
  for (const el of container.querySelectorAll(FOCUSABLE_SELECTOR)) {
    if (isVisiblyFocusable(el)) out.push(el);
  }
  return out;
}

// PURE. Given the ordered focusable list, the active element, and whether Shift
// is held, return the element focus must move to for a WRAPPING trap, or null
// when the browser's native Tab is already correct (an interior move).
//
//   forward Tab on the last element   -> first  (wrap)
//   reverse Shift+Tab on the first    -> last   (wrap)
//   focus stranded outside the set    -> pull back to the boundary in-direction
//   interior move                     -> null   (let the browser advance)
//
// A single-focusable surface keeps focus on that element in both directions.
export function resolveWrapTarget({ elements, active, shiftKey }) {
  if (!Array.isArray(elements) || elements.length === 0) return null;
  const first = elements[0];
  const last = elements[elements.length - 1];
  const activeIndex = elements.indexOf(active);
  if (activeIndex === -1) return shiftKey ? last : first;
  if (shiftKey && active === first) return last;
  if (!shiftKey && active === last) return first;
  return null;
}

// A computed CSS `position` of absolute/fixed means the responsive layer has
// recomposed the pane into an overlay/bottom-sheet (visually modal); `relative`
// / `static` means it is docked as a real column (non-modal). This binds focus
// modality to VISUAL modality with no duplicated breakpoint constant.
export function isModalPosition(position) {
  return position === "absolute" || position === "fixed";
}

// The layout roots whose background this helper may isolate. Each registered
// Channel Hub presentation root is listed explicitly — a modal surface can only
// ever make ITS OWN layout inert, never the page, never another recipe, and
// never an external portal owner (Command / account / Resource overlays).
export const MODAL_ISOLATION_ROOT_SELECTOR = ".sbw-shell";

// Return the layout-owned background regions that must be inert while a surface
// is modal. Walking from the ROOT down to the surface's own parent yields, at
// every level, the siblings the surface is layered over — and never the surface
// itself or anything inside it. For the canonical Switchboard (root > [mast,
// body] and body > [ribbon, wall, stage, pane]) that is exactly the accepted
// set, in the accepted order: the mast, then the body's other children.
export function collectModalBackgroundElements(pane, rootSelector = MODAL_ISOLATION_ROOT_SELECTOR) {
  if (!pane || typeof pane.closest !== "function") return [];
  const root = pane.closest(rootSelector);
  if (!root || root === pane) return [];

  // Ancestor chain from the pane's parent up to (but excluding) the root.
  const chain = [];
  let current = pane.parentElement;
  while (current && current !== root) {
    chain.push(current);
    current = current.parentElement;
  }
  // The pane must actually be inside the root; a detached chain isolates nothing.
  if (current !== root) return [];

  const out = [];
  // Top-down: root first, then each ancestor, so the returned order reads from
  // the outermost band inwards.
  const levels = [root, ...chain.reverse()];
  for (let i = 0; i < levels.length; i += 1) {
    const held = i + 1 < levels.length ? levels[i + 1] : pane;
    for (const child of Array.from(levels[i].children || [])) {
      if (child === held) continue;
      // A surface's own scrim belongs to the surface, not to the background:
      // it is `aria-hidden`, holds no focusable content, and is the dismiss
      // target. Making it inert would only break dismissal.
      if (typeof child.hasAttribute === "function" && child.hasAttribute("data-modal-scrim")) continue;
      out.push(child);
    }
  }
  return out;
}

// Apply reversible modal isolation and return its exact cleanup. Existing
// `inert` / `aria-hidden` attributes are preserved rather than assumed absent.
export function isolateModalBackground(pane, rootSelector = MODAL_ISOLATION_ROOT_SELECTOR) {
  const prior = collectModalBackgroundElements(pane, rootSelector).map((element) => ({
    element,
    inert: element.hasAttribute("inert"),
    ariaHidden: element.getAttribute("aria-hidden"),
  }));
  for (const { element } of prior) {
    element.setAttribute("inert", "");
    element.setAttribute("aria-hidden", "true");
  }
  return () => {
    for (const { element, inert, ariaHidden } of prior) {
      if (inert) element.setAttribute("inert", "");
      else element.removeAttribute("inert");
      if (ariaHidden == null) element.removeAttribute("aria-hidden");
      else element.setAttribute("aria-hidden", ariaHidden);
    }
  };
}
