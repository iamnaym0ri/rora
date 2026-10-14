import useDismissLayer from "../platform/useDismissLayer.js";
import { useState, useSyncExternalStore } from "react";
import { WifiOff, ServerCrash, Unplug } from "lucide-react";
import InfoLink from "../pages/legal/InfoLink.jsx";
import Galaxy from "../pages/auth/Galaxy.jsx";
import DeletionRecovery from "./DeletionRecovery.jsx";
import { ACCOUNT_STATUS } from "../main/contracts/accountState.js";

/**
 * A screen for every account state the server can answer with, when there is
 * no signed-in user to gate. Each one NAMES what the server said and offers
 * only the actions the state contract lists; offering one never grants it.
 *
 * Deliberately built on the legal-gate surface so a restriction reads like the
 * other account gates rather than like an error page, and works in both themes
 * without a second stylesheet.
 */
function formatUntil(value) {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return "";
  return new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const COPY = {
  [ACCOUNT_STATUS.SUSPENDED]: {
    kicker: "Account status",
    title: "Your account is suspended",
    body: "Rora has temporarily removed this account from ordinary use. You can read the reason and appeal from the appeal page.",
    primary: null,
  },
  [ACCOUNT_STATUS.BANNED]: {
    kicker: "Account status",
    title: "This account is permanently closed",
    body: "This account can no longer use Rora. If you believe this is a mistake, contact us.",
    primary: null,
  },
  [ACCOUNT_STATUS.ELIGIBILITY_REVIEW_REQUIRED]: {
    kicker: "Account review",
    title: "Your account needs a review",
    body: "Something about this account’s eligibility needs a person to look at it. It stays restricted until the review is done. Contact us and we’ll pick it up.",
    primary: null,
  },
  [ACCOUNT_STATUS.LEGAL_ACCEPTANCE_REQUIRED]: {
    kicker: "Account update",
    title: "A quick update is needed",
    body: "Rora needs you to review its current terms before continuing. Sign in again to finish that step.",
    primary: "Try again",
  },
  [ACCOUNT_STATUS.BIRTHDAY_REQUIRED]: {
    kicker: "Account update",
    title: "One detail is missing",
    body: "Rora needs your birthday before it can continue. Sign in again to add it.",
    primary: "Try again",
  },
  [ACCOUNT_STATUS.PENDING_DELETION]: {
    kicker: "Account status",
    title: "This account is scheduled for deletion",
    body: "Sign in again to restore it before its recovery deadline, or contact us for help.",
    primary: "Try again",
  },
};

// Presentation only: online does not prove that the internet or server is reachable.
function subscribeConnectivity(notify) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}
const readConnectivity = () => navigator.onLine;
const serverConnectivity = () => true;

function connectionCopy(online, code) {
  if (!online) return {
    title: "No internet connection",
    body: "You’re offline. Turn on Wi-Fi or mobile data, then retry. Your account and saved drafts are still on this device.",
    icon: WifiOff,
  };
  if (["backend_error", "account_status_unavailable", "database_unavailable"].includes(code)) return {
    title: "Rora is temporarily unavailable",
    body: "Rora’s server couldn’t complete your request. Please wait a moment, then retry. You haven’t been signed out.",
    icon: ServerCrash,
  };
  if (code === "rate_limited") return {
    title: "Please try again shortly",
    body: "Rora is receiving too many requests. Wait a moment, then retry. You haven’t been signed out.",
    icon: ServerCrash,
  };
  return {
    title: "Can’t connect to Rora",
    body: "We couldn’t reach Rora. Check your internet connection and retry. If you’re connected, Rora may be temporarily unavailable. You haven’t been signed out.",
    icon: Unplug,
  };
}

export default function AccountStateScreen({
  status,
  code = null,
  suspendedUntil = null,
  appealEligible = false,
  pendingDeletion = null,
  onRetry,
  onSignOut,
}) {
  const online = useSyncExternalStore(subscribeConnectivity, readConnectivity, serverConnectivity);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  // A gate, not a layer: hardware back neither dismisses it nor passes through.
  useDismissLayer(true, () => {});

  // A recoverable deletion arriving cold has everything the existing recovery
  // dialog needs; reuse it rather than describing the same choice twice.
  if (status === ACCOUNT_STATUS.PENDING_DELETION && pendingDeletion?.purge_after) {
    return <DeletionRecovery pending={pendingDeletion} onRestored={onRetry} onExit={onSignOut} />;
  }

  const unavailable = status === ACCOUNT_STATUS.BACKEND_UNAVAILABLE;
  const copy = unavailable
    ? { ...connectionCopy(online, code), kicker: "Connection", primary: "Retry" }
    : COPY[status] || COPY[ACCOUNT_STATUS.ELIGIBILITY_REVIEW_REQUIRED];
  const ConnectionIcon = copy.icon;
  const until = status === ACCOUNT_STATUS.SUSPENDED ? formatUntil(suspendedUntil) : "";

  const run = async (name, action) => {
    if (busy || typeof action !== "function") return;
    setBusy(name);
    setError("");
    try { await action(); }
    catch { setError(name === "retry" ? "Still unable to connect. Please retry in a moment." : "That didn’t work. Please try again."); }
    finally { setBusy(""); }
  };

  return (
    <div
      className="legal-gate-overlay rora-account-state"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-state-title"
      data-account-status={status}
      data-account-code={code || undefined}
    >
      <div className="legal-gate-background" aria-hidden="true"><Galaxy /></div>
      <div className="legal-gate-card">
        {ConnectionIcon ? <ConnectionIcon className="rora-connection-state-icon" size={64} strokeWidth={1.5} aria-hidden="true" /> : null}
        <p className="legal-gate-kicker">{copy.kicker}</p>
        <h2 id="account-state-title">{copy.title}</h2>
        <p className="legal-gate-copy">{copy.body}</p>
        {until ? <p className="legal-gate-note">Suspended until {until}.</p> : null}

        {!unavailable ? <div className="legal-gate-links">
          {status === ACCOUNT_STATUS.SUSPENDED && appealEligible ? (
            <InfoLink className="legal-gate-link-btn" to="/appeal" aria-label="Appeal this suspension">Appeal</InfoLink>
          ) : null}
          <InfoLink className="legal-gate-link-btn" to="/contact" aria-label="Help, reports and privacy requests">Contact</InfoLink>
          <InfoLink className="legal-gate-link-btn" to="/terms" aria-label="Read Terms of Service">Terms</InfoLink>
          <InfoLink className="legal-gate-link-btn" to="/privacy" aria-label="Read Privacy Policy">Privacy</InfoLink>
        </div> : null}

        {error ? <p className="legal-gate-error" role="alert">{error}</p> : null}

        <div className="legal-gate-confirmation">
          <div className="legal-gate-actions">
            {copy.primary && onRetry ? (
              <button
                type="button"
                className="legal-gate-accept-btn"
                disabled={Boolean(busy)}
                onClick={() => run("retry", onRetry)}
              >
                {busy === "retry" ? "Trying…" : copy.primary}
              </button>
            ) : null}
            {!unavailable && onSignOut ? (
              <button
                type="button"
                className="legal-gate-inline-btn"
                disabled={Boolean(busy)}
                onClick={() => run("signout", onSignOut)}
              >
                {busy === "signout" ? "Signing out…" : "Sign out"}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
