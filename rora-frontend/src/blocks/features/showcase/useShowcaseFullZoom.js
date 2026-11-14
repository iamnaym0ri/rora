import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../../../platform/motionPreference.js";
import { pullDownDecision } from "../../../verses/aestheticPhone/postFocusPull.js";

// Zoom in the full-screen work (owner, 25 Oct): two fingers pinch it from 1×
// to 5× about the point between them, one finger moves a zoomed work about,
// and a double tap zooms to 2.5× at the tap or back out. The work never
// leaves its own edges: zoomed, it can be moved until an edge meets the
// screen's, and no further.
export const FULL_ZOOM = Object.freeze({ MAX: 5, DOUBLE_TAP: 2.5, TAP_MS: 280, TAP_SLOP_PX: 12 });

/** The move a work at `scale` (laid out at `width`×`height` in a `boxW`×`boxH` stage) may make. */
export function clampFullZoom({ scale, x, y }, { width, height, boxW, boxH }) {
  const s = Math.max(1, Math.min(FULL_ZOOM.MAX, Number(scale) || 1));
  const maxX = Math.max(0, (width * s - boxW) / 2);
  const maxY = Math.max(0, (height * s - boxH) / 2);
  const bound = (value, max) => Math.max(-max, Math.min(max, Number(value) || 0)) || 0;
  return { scale: s, x: bound(x, maxX), y: bound(y, maxY) };
}

/** Zoom to `scale` keeping the work's point under `from` (relative to the stage centre) under `to`. */
export function zoomAbout(start, scale, from, to) {
  const ratio = scale / start.scale;
  return { scale, x: to.x - (from.x - start.x) * ratio, y: to.y - (from.y - start.y) * ratio };
}

/**
 * Release 2.2.18 (owner item 9): how far a pull down on a picture at rest size has gone. The picture follows the
 * finger, shrinks a little (to .85 at a full pull, about 45% of the screen) and the black behind it fades with it.
 */
export function pullDownProgress(dy, viewportHeight = 800) {
  const pull = Math.max(0, Number(dy) || 0);
  const progress = Math.min(1, pull / Math.max(1, viewportHeight * 0.45));
  return { y: pull, scale: 1 - 0.15 * progress, fade: 1 - progress };
}

export function isFullViewExitSwipe(swipe, point) {
  if (!swipe || swipe.cancelled) return false;
  const dx = point.x - swipe.x, dy = point.y - swipe.y;
  return dx >= 72 && dx > Math.abs(dy) * 1.5;
}

// `onPrev` (2.2.17 item 20): with a previous image, a swipe right goes back to
// it instead of closing; on the first image it still closes.
// 2.2.18 item 9 (owner): at rest size a swipe down closes the view, as in
// Instagram and Photos; the decision is the Aesthetic post's own pull-down
// (pullDownDecision). A swipe up does nothing; zoomed in, a drag still pans.
export default function useShowcaseFullZoom(stageRef, onClose, onNext, onPrev) {
  const close = useRef(onClose);
  close.current = onClose;
  const nextImage = useRef(onNext);
  nextImage.current = onNext;
  const previousImage = useRef(onPrev);
  previousImage.current = onPrev;
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    let view = { scale: 1, x: 0, y: 0 };
    let gesture = null;
    let tap = null;
    let lastTap = null;
    let exitSwipe = null;
    let settle = null;
    const pointers = new Map();
    const image = () => stage.querySelector("img");
    // The full view is a <dialog>: its black (and its ::backdrop, image-viewer.css) fades as the picture is
    // pulled, and its other controls step aside while the finger is down.
    const viewer = stage.closest?.("dialog") || null;
    const viewerChild = () => { let node = stage; while (viewer && node?.parentElement && node.parentElement !== viewer) node = node.parentElement; return node; };
    // The picture's own wrappers inside the view (a viewer's slide may paint its own black) clear with it.
    const wrappers = () => { const nodes = []; for (let node = stage.parentElement; viewer && node && node !== viewer; node = node.parentElement) nodes.push(node); return nodes; };
    // `motion`: none while the finger leads; "back" springs home; "out" carries the picture off.
    const pullFrame = (dy, motion = null, fadeTo = null) => {
      const img = image();
      const { y, scale, fade } = pullDownProgress(dy, window.innerHeight || 800);
      if (img) {
        img.style.transition = motion === "back" ? "transform 240ms cubic-bezier(.2, 1.2, .35, 1)"
          : motion === "out" ? "transform 160ms cubic-bezier(.4, 0, 1, 1)" : "none";
        img.style.transform = y ? `translate3d(0, ${y}px, 0) scale(${scale})` : "";
      }
      if (!viewer) return;
      viewer.dataset.pullDismiss = "true";
      if (motion) viewer.dataset.pullSettling = "true"; else delete viewer.dataset.pullSettling;
      viewerChild().dataset.pullStage = "true";
      for (const node of wrappers()) node.dataset.pullClear = "true";
      viewer.style.setProperty("--rora-viewer-fade", String(fadeTo ?? fade));
    };
    const endPull = () => {
      if (!viewer) return;
      delete viewer.dataset.pullDismiss;
      delete viewer.dataset.pullSettling;
      viewer.style.removeProperty("--rora-viewer-fade");
      delete viewerChild().dataset.pullStage;
      for (const node of wrappers()) delete node.dataset.pullClear;
    };
    const springBack = () => {
      if (prefersReducedMotion()) { pullFrame(0); endPull(); return; }
      pullFrame(0, "back");
      clearTimeout(settle);
      settle = setTimeout(endPull, 240);
    };
    const centre = () => {
      const rect = stage.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    };
    const local = (point) => { const c = centre(); return { x: point.x - c.x, y: point.y - c.y }; };
    const bounds = () => {
      const img = image();
      return { width: img?.offsetWidth || 0, height: img?.offsetHeight || 0, boxW: stage.clientWidth, boxH: stage.clientHeight };
    };
    const apply = (next, animate = false) => {
      view = clampFullZoom(next, bounds());
      const img = image();
      if (!img) return;
      img.style.transition = animate && !prefersReducedMotion() ? "transform 220ms cubic-bezier(.2,.7,.2,1)" : "none";
      img.style.transform = view.scale === 1 && !view.x && !view.y ? "" : `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`;
      stage.dataset.zoomed = view.scale > 1 ? "true" : "false";
    };
    const pair = () => {
      const [a, b] = [...pointers.values()];
      return { mid: local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) };
    };
    const begin = () => {
      if (pointers.size >= 2) {
        const { mid, distance } = pair();
        gesture = { kind: "pinch", start: { ...view }, mid, distance };
      } else if (pointers.size === 1) {
        const [point] = pointers.values();
        gesture = { kind: "pan", start: { ...view }, from: { ...point } };
      } else gesture = null;
    };
    const down = (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      stage.setPointerCapture?.(event.pointerId);
      clearTimeout(settle);
      // A second finger during a pull turns it into a pinch: the picture returns first.
      if (exitSwipe?.direction === 'down') { pullFrame(0); endPull(); }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      exitSwipe = pointers.size === 1 && view.scale === 1
        ? { x: event.clientX, y: event.clientY, direction: null, trail: [{ y: event.clientY, at: event.timeStamp }] } : null;
      tap = pointers.size === 1 ? { x: event.clientX, y: event.clientY, at: event.timeStamp } : null;
      begin();
    };
    const move = (event) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (exitSwipe && exitSwipe.direction === null) {
        const dx = event.clientX - exitSwipe.x, dy = event.clientY - exitSwipe.y;
        if (Math.abs(dx) >= 10 || Math.abs(dy) >= 10) {
          exitSwipe.direction = dx > Math.abs(dy) * 1.2 ? 'right' : dx < -Math.abs(dy) * 1.2 && nextImage.current ? 'left'
            : dy > Math.abs(dx) * 1.2 ? 'down' : 'other';
          exitSwipe.cancelled = exitSwipe.direction === 'other';
        }
      }
      if (exitSwipe?.direction === 'down' && pointers.size === 1) {
        exitSwipe.trail = [...exitSwipe.trail, { y: event.clientY, at: event.timeStamp }].slice(-5);
        pullFrame(event.clientY - exitSwipe.y);
      }
      if (tap && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > FULL_ZOOM.TAP_SLOP_PX) tap = null;
      if (gesture?.kind === "pinch" && pointers.size >= 2) {
        const { mid, distance } = pair();
        const scale = Math.max(1, Math.min(FULL_ZOOM.MAX, gesture.start.scale * (distance / gesture.distance)));
        apply(zoomAbout(gesture.start, scale, gesture.mid, mid));
      } else if (gesture?.kind === "pan" && view.scale > 1) {
        const [point] = pointers.values();
        apply({ scale: view.scale, x: gesture.start.x + point.x - gesture.from.x, y: gesture.start.y + point.y - gesture.from.y });
      }
    };
    const up = (event) => {
      if (!pointers.delete(event.pointerId)) return;
      if (exitSwipe?.direction === 'down' && !pointers.size) {
        const dy = event.clientY - exitSwipe.y;
        const first = exitSwipe.trail.find(point => event.timeStamp - point.at <= 100) || exitSwipe.trail[exitSwipe.trail.length - 1];
        const speed = (event.clientY - first.y) / Math.max(1, event.timeStamp - first.at);
        exitSwipe = null; tap = null; lastTap = null; gesture = null;
        if (event.type !== 'pointerup' || pullDownDecision(dy, speed, window.innerHeight || 800) !== 'dismiss') { springBack(); return; }
        if (prefersReducedMotion()) { endPull(); close.current?.(); return; }
        // On its way out the picture keeps going down and the rest of the black goes with it.
        pullFrame(dy + (window.innerHeight || 800) * 0.25, "out", 0);
        clearTimeout(settle);
        settle = setTimeout(() => { if (stage.isConnected !== false) close.current?.(); }, 160);
        return;
      }
      const dismiss = event.type === 'pointerup' && !pointers.size && view.scale === 1
        && isFullViewExitSwipe(exitSwipe, { x: event.clientX, y: event.clientY });
      const advance = event.type === 'pointerup' && !pointers.size && view.scale === 1
        && exitSwipe?.direction === 'left' && !exitSwipe.cancelled
        && exitSwipe.x - event.clientX >= 72 && exitSwipe.x - event.clientX > Math.abs(event.clientY - exitSwipe.y) * 1.5;
      exitSwipe = null;
      const ended = event.type === "pointerup" ? tap : null;
      tap = null;
      if (pointers.size) { begin(); return; }
      gesture = null;
      if (dismiss) { lastTap = null; if (previousImage.current) previousImage.current(); else close.current?.(); return; }
      if (advance) { lastTap = null; nextImage.current?.(); return; }
      if (view.scale < 1.02) apply({ scale: 1, x: 0, y: 0 }, true);
      if (!ended || event.timeStamp - ended.at > FULL_ZOOM.TAP_MS) return;
      const at = { x: event.clientX, y: event.clientY };
      if (lastTap && event.timeStamp - lastTap.at < FULL_ZOOM.TAP_MS + 120 && Math.hypot(at.x - lastTap.x, at.y - lastTap.y) < 32) {
        lastTap = null;
        if (view.scale > 1) apply({ scale: 1, x: 0, y: 0 }, true);
        else { const point = local(at); apply(zoomAbout(view, FULL_ZOOM.DOUBLE_TAP, point, point), true); }
        return;
      }
      // A tap outside the picture closes the view, as the close button does
      // (owner, 7 Nov). Only at rest size: zoomed in, a tap is just a tap.
      const media = stage.querySelector("img, video, canvas");
      const box = view.scale === 1 ? media?.getBoundingClientRect() : null;
      if (box && box.width && (at.x < box.left || at.x > box.right || at.y < box.top || at.y > box.bottom)) {
        lastTap = null; close.current?.(); return;
      }
      lastTap = { ...at, at: event.timeStamp };
    };
    const fit = () => apply(view);
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    window.addEventListener("resize", fit);
    return () => {
      clearTimeout(settle);
      stage.removeEventListener("pointerdown", down);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerup", up);
      stage.removeEventListener("pointercancel", up);
      window.removeEventListener("resize", fit);
    };
  }, [stageRef]);
}
