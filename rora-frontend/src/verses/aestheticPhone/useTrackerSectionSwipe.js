import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../../platform/motionPreference.js";

// Release 2.2.19 (owner item 6: "allow swiping left and right on the whole page to switch between each section").
//
// A sideways swipe anywhere on the tracker page moves one section: left to the next, right to the previous. It keeps
// out of every gesture that already owns a sideways drag:
//   - the left-edge back swipe (main/mobile/swipeGestures.js starts within 32px of the edge);
//   - rows that scroll sideways (the tab island, post strips, timelines, people) while they can still scroll that way;
//   - inputs, and anything inside a dialog.
// The direction is decided once, after 10px: a mostly vertical drag is a scroll and is never taken.
// While the finger moves sideways the open section follows it a little, so the swipe reads as moving the page.
const EDGE_PX = 34;
const LOCK_PX = 10;
const COMMIT_PX = 64;
const FLICK_PX = 28;
const FLICK_SPEED = 0.45; // px per ms

function scrollsSideways(node, dx) {
  if (!(node instanceof Element)) return false;
  const style = window.getComputedStyle(node);
  if (!/(auto|scroll)/.test(style.overflowX) || node.scrollWidth <= node.clientWidth + 2) return false;
  // A row at its end lets the swipe through in the direction it can't scroll any further.
  if (dx < 0) return node.scrollLeft + node.clientWidth < node.scrollWidth - 2;
  if (dx > 0) return node.scrollLeft > 2;
  return true;
}

function ownedSideways(target, root, dx) {
  for (let node = target; node && node !== root; node = node.parentElement) {
    if (scrollsSideways(node, dx)) return true;
  }
  return false;
}

export function useTrackerSectionSwipe(ref, { enabled = true, onSwipe }) {
  const latest = useRef(onSwipe);
  latest.current = onSwipe;
  useEffect(() => {
    const root = ref.current;
    if (!enabled || !root) return undefined;
    let gesture = null;
    const panel = () => root.querySelector(".av-phone-tracker__panel");
    const follow = (dx) => {
      const node = panel();
      if (!node || prefersReducedMotion()) return;
      node.style.transition = "none";
      node.style.transform = `translate3d(${Math.max(-48, Math.min(48, dx * 0.28))}px, 0, 0)`;
      node.style.opacity = String(1 - Math.min(0.35, Math.abs(dx) / 420));
    };
    const release = () => {
      const node = panel();
      if (!node) return;
      node.style.transition = "transform 260ms cubic-bezier(.2,.9,.3,1), opacity 200ms ease";
      node.style.transform = "";
      node.style.opacity = "";
      window.setTimeout(() => { if (node.isConnected) node.style.transition = ""; }, 280);
    };
    const start = (event) => {
      gesture = null;
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (touch.clientX <= EDGE_PX) return;
      if (event.target.closest?.("input,textarea,select,[contenteditable='true'],[role='dialog']")) return;
      gesture = { x: touch.clientX, y: touch.clientY, t: Date.now(), axis: null, target: event.target, dx: 0 };
    };
    const move = (event) => {
      if (!gesture) return;
      if (event.touches.length !== 1) { if (gesture.axis === "x") release(); gesture = null; return; }
      const touch = event.touches[0];
      const dx = touch.clientX - gesture.x, dy = touch.clientY - gesture.y;
      if (!gesture.axis) {
        if (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX) return;
        if (Math.abs(dx) <= Math.abs(dy) * 1.35 || ownedSideways(gesture.target, root, dx)
          || root.classList.contains("is-pull-active")) {
          gesture = null;
          return;
        }
        gesture.axis = "x";
      }
      gesture.dx = dx;
      if (event.cancelable) event.preventDefault();
      follow(dx);
    };
    const end = () => {
      const done = gesture;
      gesture = null;
      if (!done || done.axis !== "x") return;
      const speed = Math.abs(done.dx) / Math.max(1, Date.now() - done.t);
      const commit = Math.abs(done.dx) >= COMMIT_PX || (Math.abs(done.dx) >= FLICK_PX && speed >= FLICK_SPEED);
      release();
      if (commit) latest.current?.(done.dx < 0 ? 1 : -1);
    };
    const cancel = () => { if (gesture?.axis === "x") release(); gesture = null; };
    root.addEventListener("touchstart", start, { passive: true });
    root.addEventListener("touchmove", move, { passive: false });
    root.addEventListener("touchend", end);
    root.addEventListener("touchcancel", cancel);
    return () => {
      root.removeEventListener("touchstart", start);
      root.removeEventListener("touchmove", move);
      root.removeEventListener("touchend", end);
      root.removeEventListener("touchcancel", cancel);
    };
  }, [enabled, ref]);
}
