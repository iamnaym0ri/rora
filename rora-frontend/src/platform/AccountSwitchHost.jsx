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
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { useCall } from "../main/messages/CallContext.js";
import useMobileViewport from "../main/mobile/useMobileViewport.js";
import { MobileBottomSheet } from "../main/mobile/MobileOverlayPrimitives.jsx";
import { isNativeTrial } from "./native.js";
import { isAddAccountLocation, registerAccountSwitchHost } from "./accountSwitch.js";
import "../main/moderation/moderation.css";
import "./accountSwitchHost.css";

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

  const addingAccount = Boolean(user?.id) && isAddAccountLocation(location);
  const goBack = () => {
    if (Number.isFinite(window.history.state?.idx) && window.history.state.idx > 0) navigate(-1);
    else navigate("/profile", { replace: true });
  };

  return (
    <>
      <LeaveCallConfirm request={confirmRequest} onAnswer={answer} />
      {addingAccount ? (
        <button
          type="button"
          className="account-switch-add-back"
          onClick={goBack}
          aria-label={user?.username ? `Back to @${String(user.username).replace(/^@/, "")}` : "Back"}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
      ) : null}
    </>
  );
}
