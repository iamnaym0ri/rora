// Release 2.2.19k (owner, 19 Nov: J0–J4): the account switcher, like Instagram's.
//
// The own profile's phone title ("Rora.Profile" and a small up chevron) opens a half sheet: one row per account on
// this device (picture and @username, the current one marked), then "Add account", which leads to Rora's own Log in
// or Create account. Swipe down or the X closes it; tapping an account switches to it. Every account fact comes from
// platform/accountSwitch.js, the one seam the server's multi-account design (J5) is wired into.
import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronUp, LogIn, Plus, UserPlus } from "lucide-react";
import { useNavigate } from "react-router";
import { useAuth } from "../../useAuth.js";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import { normalizeAvatarSource } from "../utils/profileDefaults.js";
import { prefersReducedMotion } from "../../platform/motionPreference.js";
import { showErrorToast } from "../../platform/ErrorToast.jsx";
import {
  listDeviceAccounts,
  singleAccountListing,
  startAddAccount,
  switchAccount,
} from "../../platform/accountSwitch.js";
import "./accountSwitch.css";

const TOAST_ID = "account-switch";

// The width the title's chevron and its gap add, in the title's ems (MainShell's --main-mobile-title-ems).
export const ACCOUNT_SWITCH_TITLE_EMS = 0.62;

// A short dip and back, so the tap shows before the sheet rises. Nothing moves with Reduce Motion.
function playTitlePress(node) {
  if (!node || typeof node.animate !== "function" || prefersReducedMotion()) return;
  node.animate(
    [{ transform: "scale(1)" }, { transform: "scale(0.94)", offset: 0.4 }, { transform: "scale(1)" }],
    { duration: 260, easing: "cubic-bezier(.32, .72, 0, 1)" },
  );
}

// No <span> inside: the phone title hides every span in its block (that span is the search placeholder).
export function AccountSwitchTitle({ text, expanded = false, onOpen }) {
  const buttonRef = useRef(null);
  return (
    <button
      ref={buttonRef}
      type="button"
      className="main-mobile-title-switch"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      aria-label={`${text}, switch account`}
      onClick={() => {
        playTitlePress(buttonRef.current);
        onOpen?.();
      }}
    >
      {text}
      <ChevronUp className="main-mobile-title-chevron" strokeWidth={2.6} aria-hidden="true" />
    </button>
  );
}

export default function AccountSwitchSheet({ open = false, onClose }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState("accounts");
  const [listing, setListing] = useState(() => singleAccountListing(user));
  const [switchingId, setSwitchingId] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setStep("accounts");
    setListing(singleAccountListing(user));
    listDeviceAccounts({ currentUser: user })
      .then((next) => { if (live && next) setListing(next); })
      .catch(() => { /* the signed-in account stays listed */ });
    return () => { live = false; };
  }, [open, user]);

  const current = listing.accounts.find((account) => account.current) || null;
  const atLimit = listing.accounts.length >= listing.limit;

  const signInAgain = (account) => {
    onClose?.();
    startAddAccount("login", { navigate, identifier: account.username });
  };

  // The switch itself runs in AccountSwitchHost (platform/accountSwitch.js): a call in progress is confirmed and left
  // first, and the switched-to account is adopted, which reloads the account's scope.
  const choose = async (account) => {
    if (switchingId) return;
    if (account.current) {
      onClose?.();
      return;
    }
    if (account.signInRequired) {
      signInAgain(account);
      return;
    }
    setSwitchingId(account.id);
    try {
      const result = await switchAccount(account.accountKey, { username: account.username, currentUser: user });
      if (result.ok) {
        onClose?.();
        return;
      }
      if (result.reason === "cancelled") return;
      showErrorToast(result.userMessage || `Couldn't switch to @${account.username}. Try again.`, TOAST_ID);
      if (result.signInRequired) signInAgain(account);
    } finally {
      setSwitchingId("");
    }
  };

  const add = (mode) => {
    onClose?.();
    startAddAccount(mode, { navigate });
  };

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      className="main-account-switch-sheet"
      title={step === "add" ? "Add account" : "Switch account"}
      labelledBy="main-account-switch-title"
    >
      {step === "accounts" ? (
        <ul className="main-account-switch-list">
          {listing.accounts.map((account) => (
            <li key={account.id}>
              <button
                type="button"
                className={`main-account-switch-row${account.current ? " is-current" : ""}`}
                aria-current={account.current ? "true" : undefined}
                aria-busy={switchingId === account.id ? "true" : undefined}
                disabled={Boolean(switchingId)}
                onClick={() => { void choose(account); }}
              >
                <ProtectedImage className="main-account-switch-avatar" src={normalizeAvatarSource(account.pfp)} alt="" />
                <span className="main-account-switch-copy">
                  <strong className="main-account-switch-handle">@{account.username}</strong>
                  {account.signInRequired ? <small className="main-account-switch-hint">Sign in again</small> : null}
                </span>
                <span className="main-account-switch-mark" aria-hidden="true">
                  {account.current ? <Check size={13} strokeWidth={3} /> : null}
                </span>
              </button>
            </li>
          ))}
          {/* Release 2.2.19k (contract sections 6 and 7): the account switch is always on, so "Add account" shows
              whenever the accounts route answers. Only an API without it (404) or without migration 64 (501) hides
              the row: there a sign-in over a live session is refused, and this sheet never signs anyone out. */}
          {listing.multiAccount ? <li>
            <button
              type="button"
              className="main-account-switch-row is-add"
              disabled={atLimit || Boolean(switchingId)}
              onClick={() => setStep("add")}
            >
              <span className="main-account-switch-add-icon" aria-hidden="true"><Plus size={20} /></span>
              <strong className="main-account-switch-handle">Add account</strong>
            </button>
          </li> : null}
        </ul>
      ) : (
        <div className="main-account-switch-add">
          <button type="button" className="main-account-switch-back" onClick={() => setStep("accounts")}>
            <ChevronLeft size={16} aria-hidden="true" />
            Accounts
          </button>
          <div className="main-mobile-action-list">
            <button type="button" className="main-mobile-action-row" onClick={() => add("login")}>
              <span className="main-mobile-action-icon"><LogIn size={16} /></span>
              <span>Log in to an existing account</span>
            </button>
            <button type="button" className="main-mobile-action-row" onClick={() => add("signup")}>
              <span className="main-mobile-action-icon"><UserPlus size={16} /></span>
              <span>Create a new account</span>
            </button>
          </div>
          {/* Said plainly only while the API keeps one account per device (no accounts route yet): finishing either
              signs this one out. With the route, the current account stays on the device, listed. */}
          {!listing.multiAccount && current ? (
            <p className="main-account-switch-note">
              Signing in or creating an account here signs @{current.username} out on this device.
            </p>
          ) : null}
        </div>
      )}
    </MobileBottomSheet>
  );
}
