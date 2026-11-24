// Release 2.2.19k (owner, 19 Nov: J3–J5; contract S3): the one place an account switch runs, mounted once inside the
// call provider so it can see a call in progress, on every route (Main, a Verse, Settings, sign-in).
//
// - It registers the switch's parts with platform/accountSwitch.js: the app's request, adopting the switched-to
//   account through Auth (realtime closes and the account's scope reloads: the native document reloads on an account
//   change, the website reloads here), and the call check.
// - A call in progress is left only after the person confirms, in Rora's own sheet (the global moderation sheet's
//   look, so it is styled on every route).
// - Log in / Create account opened to add an account (`?account=add`) keeps a way back to the signed-in account:
//   nothing is signed out until a new sign-in succeeds, and an iPhone has no Back key.
// - Release 2.2.19n (N10): the way back stays on every screen of the flow (Log in, Create account, profile setup, after
//   any number of hops between them). Leaving those screens ends the flow. (N11) A sign-in that could not add its
//   account to this device says so once that account shows.
// - 2.2.19n addendum (owner, 20 Nov: "add the swipe right functionality to go back where u came from … refine the UX
//   transitions"): going back is one step at a time, Create account › Log in › where the flow began, by a swipe to the
//   right that follows the finger, by the arrow, or by Android's Back key (one step of history). Each screen of the
//   flow slides in from the right going forward and from the left going back, and the page the flow began on slides
//   back in the same way. Reduce Motion keeps the steps and drops the movement. The rules are addAccountGestures.js.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { useCall } from "../main/messages/CallContext.js";
import useMobileViewport from "../main/mobile/useMobileViewport.js";
import { MobileBottomSheet } from "../main/mobile/MobileOverlayPrimitives.jsx";
import { isNativeTrial } from "./native.js";
import { failRora } from "./confirmRora.js";
import {
  endsAddAccountFlow,
  forgetAddAccountFlow,
  historyIndex,
  inAddAccountFlow,
  readAddAccountFlow,
  registerAccountSwitchHost,
  takeDeviceLinkNotice,
} from "./accountSwitch.js";
import { addAccountBackStep, swipeAxis, swipeBackDecision, swipeStartAllowed } from "./addAccountGestures.js";
import { prefersReducedMotion } from "./motionPreference.js";
import "../main/moderation/moderation.css";
import "./accountSwitchHost.css";

// ─── The flow's transitions (2.2.19n addendum) ──────────────────────────────────────────────────────────────────
const EASE = "cubic-bezier(.32, .72, 0, 1)";
const ENTER_MS = 300;
const SETTLE_MS = 200;
const LEAVE_MS = 190;
const FLOW_PAGE = ".auth-shell";
const ORIGIN_PAGE = ".main-shell-root";

const currentHistoryIdx = () => historyIndex(globalThis.history?.state?.idx);

// The screen that just arrived slides in: from the right going forward, from the left going back (further after a
// swipe, which carried the last screen all the way off to the right). The new route may still be loading, so it is
// looked for over a few frames.
function playEnter(direction, { swiped = false } = {}) {
  if (prefersReducedMotion() || typeof document === "undefined") return;
  let frames = 0;
  const run = () => {
    const node = document.querySelector(FLOW_PAGE) || document.querySelector(ORIGIN_PAGE);
    if (!node) { if (++frames < 12) requestAnimationFrame(run); return; }
    if (typeof node.animate !== "function") return;
    const back = direction === "back";
    const from = back ? `translate3d(${swiped ? "-24%" : "-14%"}, 0, 0)` : "translate3d(16%, 0, 0)";
    node.animate(
      [{ transform: from, opacity: back ? 0.5 : 0 }, { transform: "translate3d(0, 0, 0)", opacity: 1 }],
      { duration: ENTER_MS, easing: EASE },
    );
  };
  run();
}

function clearDrag(node) {
  if (!node) return;
  node.style.removeProperty("transform");
  node.style.removeProperty("opacity");
  node.style.removeProperty("transition");
  node.style.removeProperty("will-change");
}

function LeaveCallConfirm({ request, onAnswer }) {
  const { isPhone } = useMobileViewport();
  const open = Boolean(request);
  const who = request?.username ? `@${request.username}` : "the other account";
  const card = (
    <div className="rora-mod-card account-switch-call-card" data-role="account-switch-call-confirm">
      {isPhone ? null : (
        <header className="rora-mod-head">
          <div className="rora-mod-head-copy"><h3 id="account-switch-call-title">Leave the call?</h3></div>
        </header>
      )}
      <div className="rora-mod-body">
        <p className="rora-mod-lede">Switching to {who} ends the call you're in.</p>
      </div>
      <footer className="rora-mod-foot">
        <button type="button" className="rora-mod-btn" onClick={() => onAnswer(false)}>Stay in the call</button>
        <button type="button" className="rora-mod-btn is-primary is-danger" onClick={() => onAnswer(true)}>Leave and switch</button>
      </footer>
    </div>
  );
  if (isPhone) {
    return (
      <MobileBottomSheet
        open={open}
        portalToBody
        layerClassName="rora-mod-phone-layer"
        className="main-messages-action-sheet main-moderation-action-sheet"
        title="Leave the call?"
        kicker="Switch account"
        labelledBy="account-switch-call-sheet-title"
        onClose={() => onAnswer(false)}
      >
        {card}
      </MobileBottomSheet>
    );
  }
  if (!open) return null;
  return (
    <div className="rora-mod-overlay" role="alertdialog" aria-modal="true" aria-labelledby="account-switch-call-title">
      {card}
    </div>
  );
}

export default function AccountSwitchHost() {
  const { user, setAuthedUser } = useAuth();
  const call = useCall();
  const navigate = useNavigate();
  const location = useLocation();
  const callRef = useRef(call);
  callRef.current = call;
  const [confirmRequest, setConfirmRequest] = useState(null);
  const answerRef = useRef(null);

  const answer = useCallback((proceed) => {
    const resolve = answerRef.current;
    answerRef.current = null;
    setConfirmRequest(null);
    resolve?.(Boolean(proceed));
  }, []);

  useEffect(() => registerAccountSwitchHost({
    request: axios,
    adopt: (next) => {
      setAuthedUser(next, "account-switch");
      // The native document reloads itself on an account change (Auth.jsx); the website starts the account fresh too,
      // so nothing of the previous account's screens stays in memory.
      if (!isNativeTrial()) window.location.replace("/app");
    },
    inCall: () => Boolean(callRef.current?.callSession),
    leaveCall: () => callRef.current?.leaveCurrentCall?.(),
    confirmLeaveCall: (username) => new Promise((resolve) => {
      answerRef.current?.(false);
      answerRef.current = resolve;
      setConfirmRequest({ username });
    }),
  }), [setAuthedUser]);

  // An unanswered question never outlives the host.
  useEffect(() => () => { answerRef.current?.(false); answerRef.current = null; }, []);

  // #2744: Forgot password, reached from the flow's Log in, keeps the way back too (inAddAccountFlow).
  const addingAccount = inAddAccountFlow(location, user);
  const userRef = useRef(user);
  userRef.current = user;
  // Signed in to the new account (the app opens at /app) or gone elsewhere: the flow this tab remembered is over.
  useEffect(() => {
    if (endsAddAccountFlow(location.pathname)) forgetAddAccountFlow();
  }, [location.pathname]);

  // 2.2.19n addendum: one step back. While the entry behind belongs to the flow (or is where it began), it is one step
  // of history (Create account › Log in › the origin); without a usable history index, the origin, replacing this one.
  const stepHintRef = useRef(null);
  const stepBack = useCallback(({ swiped = false } = {}) => {
    stepHintRef.current = { kind: swiped ? "back-swiped" : "back", at: Date.now() };
    const step = addAccountBackStep({ flow: readAddAccountFlow(userRef.current), historyIdx: currentHistoryIdx() });
    if (step.kind === "history") { navigate(-1); return; }
    forgetAddAccountFlow();
    navigate(step.path, { replace: true });
  }, [navigate]);

  // Each change of screen inside the flow, or out of it back to where it began, slides the new screen in. Other
  // navigation is untouched (a sign-in that finishes, any route outside the flow).
  const lastRef = useRef({ idx: null, adding: false, key: null });
  useLayoutEffect(() => {
    const idx = currentHistoryIdx();
    const last = lastRef.current;
    // A step this host took in the last moment says "back" (and whether a swipe took it); else the history index does.
    const hint = stepHintRef.current && Date.now() - stepHintRef.current.at < 1500 ? stepHintRef.current.kind : null;
    stepHintRef.current = null;
    lastRef.current = { idx, adding: addingAccount, key: location.key };
    if (last.key === null || last.key === location.key) return;
    if (!addingAccount && !last.adding) return;
    const back = hint !== null || (idx !== null && last.idx !== null && idx < last.idx);
    // Leaving the flow forwards (the sign-in finished) is the app's own change of account, never animated here.
    if (!back && !addingAccount) return;
    playEnter(back ? "back" : "forward", { swiped: hint === "back-swiped" });
  }, [location.key, addingAccount]);

  // The swipe to the right, from anywhere on a screen of the flow (addAccountGestures.js decides). Once clearly
  // sideways it holds the page still and carries the screen with the finger; let go past a third of the screen (or with
  // a flick) and it slides off and steps back, else it settles where it was.
  useEffect(() => {
    if (!addingAccount || typeof document === "undefined") return undefined;
    const reduced = prefersReducedMotion();
    let drag = null;
    let settleTimer = 0;
    const follow = (node, dx) => {
      if (!node || reduced) return;
      node.style.transition = "none";
      node.style.willChange = "transform";
      node.style.transform = `translate3d(${dx}px, 0, 0)`;
      node.style.opacity = String(1 - Math.min(0.35, (dx / Math.max(1, window.innerWidth)) * 0.5));
    };
    const onStart = (event) => {
      drag = null;
      if (event.touches?.length !== 1 || !swipeStartAllowed(event.target)) return;
      const touch = event.touches[0];
      drag = { x: touch.clientX, y: touch.clientY, at: performance.now(), axis: "", dx: 0, node: document.querySelector(FLOW_PAGE) };
    };
    const onMove = (event) => {
      if (!drag) return;
      const touch = event.touches?.[0];
      if (!touch) return;
      const dx = touch.clientX - drag.x;
      const dy = touch.clientY - drag.y;
      if (!drag.axis) {
        drag.axis = swipeAxis(dx, dy);
        if (drag.axis === "none") { drag = null; return; }
        if (!drag.axis) return;
      }
      if (event.cancelable) event.preventDefault();
      drag.dx = Math.max(0, dx);
      follow(drag.node, drag.dx);
    };
    const onEnd = () => {
      const done = drag;
      drag = null;
      if (!done || done.axis !== "back") return;
      const node = done.node;
      const decision = swipeBackDecision({ dx: done.dx, ms: performance.now() - done.at, width: window.innerWidth });
      if (decision !== "back") {
        if (!node || reduced || typeof node.animate !== "function") { clearDrag(node); return; }
        node.animate(
          [{ transform: `translate3d(${done.dx}px, 0, 0)`, opacity: node.style.opacity || 1 }, { transform: "translate3d(0, 0, 0)", opacity: 1 }],
          { duration: SETTLE_MS, easing: EASE },
        );
        clearDrag(node);
        return;
      }
      if (!node || reduced || typeof node.animate !== "function") { clearDrag(node); stepBack({ swiped: true }); return; }
      const leaving = node.animate(
        [{ transform: `translate3d(${done.dx}px, 0, 0)`, opacity: node.style.opacity || 1 }, { transform: "translate3d(100%, 0, 0)", opacity: 0.4 }],
        { duration: LEAVE_MS, easing: "cubic-bezier(.2, .7, .3, 1)", fill: "forwards" },
      );
      leaving.onfinish = () => {
        stepBack({ swiped: true });
        // The screen normally goes away with the step; if it stays (no history to step through), it comes back.
        settleTimer = window.setTimeout(() => {
          if (node.isConnected) { leaving.cancel(); clearDrag(node); }
        }, 450);
      };
    };
    const onCancel = () => {
      const done = drag;
      drag = null;
      if (done?.axis === "back") clearDrag(done.node);
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
      window.clearTimeout(settleTimer);
      if (drag?.node) clearDrag(drag.node);
    };
  }, [addingAccount, stepBack]);

  // N11: "This phone already has 5 accounts" (or "Couldn't add this account to this phone"), once the account the
  // sign-in reached is the one showing. It waits across the native document's reload for a new account.
  useEffect(() => {
    if (!user?.id) return;
    const message = takeDeviceLinkNotice({ native: isNativeTrial() });
    if (message) failRora(message);
  }, [user]);

  return (
    <>
      <LeaveCallConfirm request={confirmRequest} onAnswer={answer} />
      {addingAccount ? (
        <button
          type="button"
          className="account-switch-add-back"
          onClick={() => stepBack()}
          aria-label={user?.username ? `Back to @${String(user.username).replace(/^@/, "")}` : "Back"}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
      ) : null}
    </>
  );
}
