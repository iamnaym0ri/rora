import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import toast, { resolveValue, useToaster } from "react-hot-toast";
import { ERROR_TOAST_MS } from "./ErrorToast.jsx";
import { AlertCircle, Check, Info } from "lucide-react";
import "./appNotices.css";
import { RORA_CONFIRMATION } from "./confirmRora.js";
import RoraConfirmation from "./RoraConfirmation.jsx";
import { islandNotice, newestIslandId } from "./appNoticeRouting.js";

/**
 * The app's own messages (owner, 8B): "no more toasts since they are a web
 * feature, they should remain in the web ... error messages should be
 * displayed natively within the app to match the theme". In the app this takes
 * the place of react-hot-toast's <Toaster /> (main.jsx) and shows what the
 * shared code raises in the app's way:
 *  - a message that follows a tap shows at what was tapped, as a small line in
 *    the app's colours (an error in red, a success with a check); if that
 *    control has gone, at the item it belonged to (a message whose menu
 *    closed, a card);
 *  - anything else, and anything from the app's own bars, shows in a slim line
 *    under the screen's header.
 * Release 2.2.17 (owner items 13, 23, 25: "the same internal toast island instead of the fixed ones"): every
 * confirmation (success or info), from a tap or not, now shows in the Rora island pill (RoraConfirmation, the one
 * confirmRora uses), one at a time. An error after a tap still shows in place at what was tapped; an error with no
 * tap behind it shows in the island in red instead of the fixed line. The slim line is no longer used.
 * A screen that already shows a failure in place (a DM that was not sent)
 * raises nothing here. Server-side notices stay off (serverNotices.js).
 */

const INTERACTIVE = "button, a[href], [role=\"button\"], [role=\"menuitem\"], [role=\"tab\"], [role=\"switch\"], summary, label, input, select, textarea";
// Taps on the app's own bars say nothing about where a message belongs.
const CHROME = ".main-mobile-dock, .main-mobile-topbar";
// Headers a line can sit under, the topmost visible one winning.
const HEADERS = ".main-mobile-topbar, .main-chat-head, .main-settings-mobile-head";
// A message this long after a tap no longer belongs to it.
const TAP_MS = 15000;
const GAP_PX = 6;

let lastTap = null;
function rememberTap(event) {
  const control = event.target instanceof Element ? event.target.closest(INTERACTIVE) : null;
  if (!control) {
    lastTap = null;
    return;
  }
  const path = [];
  for (let node = control; node && node !== document.body; node = node.parentElement) path.push(node);
  lastTap = { path, at: Date.now(), chrome: Boolean(control.closest(CHROME)) };
}

// What a message is shown at: the first element of the tapped control's path
// that is still on screen at a sensible size. A closed menu keeps a layout box
// for its items, so visibility is asked of the browser; something too small to
// point at (a menu's hidden corner) gives way to the item it belongs to.
function usableAnchor(path) {
  for (const node of path) {
    if (!node.isConnected) continue;
    const visible = typeof node.checkVisibility === "function"
      ? node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      : getComputedStyle(node).visibility !== "hidden";
    if (!visible) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width < 28 || rect.height < 16 || rect.height > window.innerHeight * 0.7) continue;
    return rect;
  }
  return null;
}

// Android 13 and later confirm a copy themselves ("Copied."); the app does not
// say it twice there. The iPhone has no such confirmation.
const androidVersion = Number((/Android (\d+)/.exec(typeof navigator === "undefined" ? "" : navigator.userAgent) || [])[1] || 0);
const SYSTEM_CONFIRMS_COPY = androidVersion >= 13;
const saysCopied = (item) => item.type === "success" && typeof item.message === "string" && /\bcopied\b/i.test(item.message);

function safeArea() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)";
  document.body.appendChild(probe);
  const style = getComputedStyle(probe);
  const area = { top: Number.parseFloat(style.paddingTop) || 0, bottom: Number.parseFloat(style.paddingBottom) || 0 };
  probe.remove();
  return area;
}

// Where a `position: fixed` box at 0,0 sits in the coordinates the rects here
// are read in. Usually 0,0. On the iPhone with the keyboard up, WebKit scrolls
// the visual viewport and reports rects relative to what is visible, while
// fixed boxes stay with the layout viewport above it (y −415 on an iPhone 11),
// which put a notice off the top of the screen. A zero-size fixed probe
// measures the difference on any engine, without asking which one it is.
let originProbe = null;
function fixedOrigin() {
  if (!originProbe?.isConnected) {
    originProbe = document.createElement("div");
    originProbe.setAttribute("aria-hidden", "true");
    originProbe.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(originProbe);
  }
  const rect = originProbe.getBoundingClientRect();
  return { x: rect.left, y: rect.top };
}

function headerBottom(area) {
  let bottom = null;
  for (const node of document.querySelectorAll(HEADERS)) {
    const rect = node.getBoundingClientRect();
    if (rect.height <= 0 || rect.bottom <= 0 || rect.top > 160 || getComputedStyle(node).visibility === "hidden") continue;
    bottom = Math.max(bottom ?? 0, rect.bottom);
  }
  return bottom ?? area.top + GAP_PX;
}

// The lowest point a message may reach: above the dock while it shows.
function lowestPoint(area) {
  const dock = document.querySelector(".main-mobile-dock");
  const rect = dock?.getBoundingClientRect();
  if (rect && rect.height > 0 && rect.top < window.innerHeight && getComputedStyle(dock).visibility !== "hidden") return rect.top - GAP_PX;
  return window.innerHeight - area.bottom - GAP_PX;
}

const ICONS = { error: AlertCircle, success: Check, blank: Info, custom: Info };

function NoticeBody({ item }) {
  const Icon = ICONS[item.type] || Info;
  const message = resolveValue(item.message, item);
  // With server notices off, a failure's own words ("Failed to join verse.")
  // are all a person sees; when the phone has no connection, say that first.
  return (
    <>
      <Icon size={13} strokeWidth={2.4} aria-hidden="true" />
      <span>{message}</span>
    </>
  );
}

function AtControl({ item, path, area }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    let frame = 0;
    const place = () => {
      const node = ref.current;
      if (node) {
        const rect = usableAnchor(path);
        if (!rect) {
          // Release 2.2.19h: the control it came from is gone (the screen
          // changed under it: Create Verse's Assemble button gives way to the
          // assembly screen). An error must never stay invisible, so the
          // message goes where a header message goes instead.
          const width = node.offsetWidth;
          const origin = fixedOrigin();
          const left = Math.max(8, Math.round((window.innerWidth - width) / 2));
          node.style.translate = `${left - Math.round(origin.x)}px ${Math.round(headerBottom(area) + GAP_PX - origin.y)}px`;
          node.style.visibility = "visible";
        } else {
          const width = node.offsetWidth;
          const height = node.offsetHeight;
          const below = rect.bottom + GAP_PX;
          const top = below + height <= lowestPoint(area) ? below : Math.max(area.top + GAP_PX, rect.top - GAP_PX - height);
          const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - 8 - width);
          const origin = fixedOrigin();
          node.style.translate = `${Math.round(left - origin.x)}px ${Math.round(top - origin.y)}px`;
          node.style.visibility = "visible";
        }
      }
      frame = window.requestAnimationFrame(place);
    };
    place();
    return () => window.cancelAnimationFrame(frame);
  }, [area, path]);
  return (
    <div
      ref={ref}
      className={`rora-app-notice is-${item.type}`}
      role={item.type === "error" ? "alert" : "status"}
      onClick={() => toast.dismiss(item.id)}
    >
      <NoticeBody item={item} />
    </div>
  );
}

function UnderHeader({ item, area }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    let frame = 0;
    const place = () => {
      if (ref.current) ref.current.style.top = `${Math.round(headerBottom(area) - fixedOrigin().y)}px`;
      frame = window.requestAnimationFrame(place);
    };
    place();
    return () => window.cancelAnimationFrame(frame);
  }, [area]);
  return (
    <div
      ref={ref}
      className={`rora-app-notice-line is-${item.type}`}
      role={item.type === "error" ? "alert" : "status"}
      onClick={() => toast.dismiss(item.id)}
    >
      <NoticeBody item={item} />
    </div>
  );
}

export default function AppNoticeHost() {
  // 2.2.19h (owner, 17 Nov): every error closes after 5 seconds, including the older toast.error() calls.
  const { toasts } = useToaster({ duration: 4000, error: { duration: ERROR_TOAST_MS } });
  const placements = useRef(new Map());
  const area = useRef(null);
  if (!area.current && typeof document !== "undefined") area.current = safeArea();

  useEffect(() => {
    document.addEventListener("click", rememberTap, true);
    return () => document.removeEventListener("click", rememberTap, true);
  }, []);

  // A loading message has no place in the app: its screen shows the wait.
  const confirmations = toasts.filter((item) => item.className === RORA_CONFIRMATION);
  const shown = toasts.filter((item) => item.className !== RORA_CONFIRMATION && item.visible && item.type !== "loading"
    && !(SYSTEM_CONFIRMS_COPY && saysCopied(item)));
  for (const item of shown) {
    if (placements.current.has(item.id)) continue;
    const tap = lastTap;
    const fromTap = tap && !tap.chrome && item.createdAt >= tap.at && item.createdAt - tap.at < TAP_MS;
    placements.current.set(item.id, fromTap ? { path: tap.path } : { header: true });
  }
  for (const id of placements.current.keys()) {
    if (!toasts.some((item) => item.id === id)) placements.current.delete(id);
  }

  // The island: confirmations raised through confirmRora plus every other notice routed there. One at a time:
  // the newest stays, older ones are dismissed so they fade out underneath it.
  const islandItems = shown.filter((item) => islandNotice(item, placements.current.get(item.id), resolveValue(item.message, item)));
  const newestId = newestIslandId([...confirmations, ...islandItems]);
  useEffect(() => {
    if (!newestId) return;
    for (const item of [...confirmations, ...islandItems]) {
      if (item.id !== newestId && item.visible) toast.dismiss(item.id);
    }
  });

  return createPortal(
    <>
      {confirmations.map((item) => <div key={item.id}>{resolveValue(item.message, item)}</div>)}
      {islandItems.map((item) => (
        <RoraConfirmation key={item.id} item={item} message={resolveValue(item.message, item)} error={item.type === "error"} animationKey={item.createdAt} />
      ))}
      {shown.map((item) => {
        if (islandItems.includes(item)) return null;
        const place = placements.current.get(item.id);
        if (place?.path) return <AtControl key={item.id} item={item} path={place.path} area={area.current} />;
        return place?.header ? <UnderHeader key={item.id} item={item} area={area.current} /> : null;
      })}
    </>,
    document.body,
  );
}
