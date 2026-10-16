import { useEffect, useRef } from "react";

// A deferred return must not steal focus after another modal takes ownership.
let focusEpoch = 0;
const activeContainers = new Set();
// Overlapping exits can hold the same background inert. Each live owner must
// release only its own hold; an older modal cannot unlock a newer one's page.
const inertOwners = new WeakMap();

export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
  "[contenteditable='true']",
].join(",");

function focusableWithin(root) {
  if (!root) return [];
  return Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter((node) => {
    if (node.closest("[inert]")) return false;
    if (node.getAttribute("aria-hidden") === "true") return false;
    return node.getClientRects().length > 0;
  });
}

/**
 * The element that had focus when an overlay opened, then each of its
 * ancestors. Captured at open time: once a subtree is removed it no longer
 * leads back to the document, so the ancestors that survive can only be
 * found from here.
 */
export function focusReturnPath(node) {
  const path = [];
  for (let current = node; current && current.nodeType === 1; current = current.parentElement) {
    path.push(current);
  }
  return path;
}

/**
 * Give focus back along `path` (focusReturnPath). The element that had focus
 * first, whatever it is. When it is gone (removed, or inside a menu that
 * closed as it opened this overlay), the nearest surviving fallback: the
 * trigger of a disclosure it sat in (a `<details>`'s summary, which is what
 * a closed menu's item falls back to), else an ancestor that is itself a
 * focusable control. Focus never escapes into a region that is inert (another
 * overlay is still open over it). Returns the element that took focus, or
 * null when none could, which leaves focus where the browser put it.
 */
export function restoreFocusAlong(path, doc = typeof document === "undefined" ? null : document) {
  for (let index = 0; index < path.length; index += 1) {
    const node = path[index];
    if (!node?.isConnected) continue;
    if (node.closest?.("[inert]")) return null;
    const candidates = [];
    if (index === 0) {
      candidates.push(node);
    } else {
      if (node.tagName === "DETAILS") {
        const summary = Array.from(node.children || []).find((child) => child.tagName === "SUMMARY");
        if (summary) candidates.push(summary);
      }
      if (node.matches?.(FOCUSABLE_SELECTOR)) candidates.push(node);
    }
    for (const candidate of candidates) {
      if (typeof candidate.focus !== "function") continue;
      candidate.focus({ preventScroll: true });
      if (doc?.activeElement === candidate) return candidate;
    }
  }
  return null;
}

/**
 * The modal contract every sheet and drawer shares.
 *
 * While `active`:
 *   · focus moves into the container (unless something inside already has it,
 *     so a sheet that focuses its own input keeps that choice);
 *   · every sibling of the container's layer becomes `inert`, so the page
 *     behind cannot be tabbed into or read by a screen reader;
 *   · Tab and Shift+Tab wrap inside the container — `inert` alone lets the
 *     browser tab OUT of the page entirely;
 *   · Escape calls `onEscape`, which is the overlay's own close request.
 *
 * On deactivation the siblings are restored and focus returns to the element
 * that had it when the overlay opened, after React has removed the overlay —
 * restoring earlier aims `.focus()` at a node about to unmount and strands
 * focus on <body>. If that element has gone in the meantime, focus goes to
 * the nearest surviving fallback instead (restoreFocusAlong).
 *
 * The document CAPTURE listener consumes Escape when this layer supplies a
 * close request. Lower, inert layers leave dismissal to the top layer, so
 * one key press cannot also close its parent preview or drawer.
 */
export default function useModalFocus({ active, containerRef, layerRef, portalRoot, onEscape, returnFocus }) {
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;
  const returnRef = useRef(returnFocus);
  returnRef.current = returnFocus;

  useEffect(() => {
    if (!active || typeof document === "undefined") return undefined;
    const container = containerRef.current;
    if (!container?.isConnected) return undefined;
    focusEpoch += 1;
    activeContainers.add(container);

    const returnPath = focusReturnPath(document.activeElement);
    // A viewport-sized panel may sit inside a full-coverage modal layer.
    // Isolation belongs to that outer layer, not its sizing wrapper.
    const layer = layerRef?.current || container.parentElement;
    const changed = [];
    if (layer?.parentElement) {
      for (const node of Array.from(layer.parentElement.children)) {
        if (node === layer) continue;
        const ownership = inertOwners.get(node) || { count: 0, original: node.inert };
        ownership.count += 1;
        inertOwners.set(node, ownership);
        node.inert = true;
        changed.push(node);
      }
    }

    const frame = window.requestAnimationFrame(() => {
      if (!container.isConnected || container.closest('[inert]')) return;
      if (container.contains(document.activeElement)) return;
      const [first] = focusableWithin(container);
      (first || container).focus({ preventScroll: true });
    });

    const onKeyDown = (event) => {
      if (event.defaultPrevented) return;
      // Another modal opened over this one made it inert: its own listener
      // (added later, so run later) owns Tab and Escape until it closes.
      // Without this, this one found nothing focusable, prevented the Tab and
      // the top modal's Tab did nothing (8B: the composer's delete confirm).
      if (container.closest("[inert]")) return;
      if (event.key === "Escape") {
        if (escapeRef.current) {
          event.preventDefault();
          event.stopPropagation();
          escapeRef.current(event);
        }
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = focusableWithin(container);
      if (nodes.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || !container.contains(current))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || !container.contains(current))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown, true);
      for (const node of changed) {
        const ownership = inertOwners.get(node);
        if (ownership && --ownership.count === 0) {
          node.inert = ownership.original;
          inertOwners.delete(node);
        }
      }
      activeContainers.delete(container);
      const releaseEpoch = ++focusEpoch;
      window.requestAnimationFrame(() => {
        if (releaseEpoch !== focusEpoch) return;
        const currentFocus = document.activeElement;
        if (currentFocus && currentFocus !== document.body && currentFocus !== document.documentElement
          && currentFocus.isConnected && !container.contains(currentFocus)
          && !currentFocus.closest('[inert]') && currentFocus.getClientRects().length) return;
        const requested = returnRef.current?.();
        // A request-linked activation can explicitly retire its stale return
        // path after a newer interaction/session/view took over.
        const paths = requested === false ? [] : requested ? [[requested], returnPath] : [returnPath];
        for (const path of paths) {
          const candidate = path.find(node => node?.isConnected && node.getClientRects().length);
          if (!candidate || candidate.closest('[inert]')) continue;
          if ([...activeContainers].some(node => node.isConnected && !node.closest('[inert]') && !node.contains(candidate))) continue;
          if (restoreFocusAlong(path)) return;
        }
        // A successor may have mounted inside the outgoing modal's inert
        // background. Its initial focus frame could not run there. Once the
        // old hold is released, give the current live layer its first focus.
        const successor = [...activeContainers].reverse().find(node =>
          node.isConnected && !node.closest('[inert]') && node.getClientRects().length);
        if (successor && !successor.contains(document.activeElement)) {
          const [first] = focusableWithin(successor);
          (first || successor).focus({ preventScroll: true });
        }
      });
    };
  // A portal host replacement also replaces the dialog DOM, even when its
  // logical open state and ref object are unchanged.
  }, [active, containerRef, layerRef, portalRoot]);
}
