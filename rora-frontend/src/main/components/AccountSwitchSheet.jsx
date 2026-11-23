// Release 2.2.19k (owner, 19 Nov: J0–J4): the account switcher, like Instagram's.
//
// The own profile's phone title ("Rora.Profile" and a small up chevron) opens a half sheet: one row per account on
// this device (picture and @username, the current one marked), then "Add account", which leads to Rora's own Log in
// or Create account. Swipe down or the X closes it; tapping an account switches to it. Every account fact comes from
// platform/accountSwitch.js, the one seam the server's multi-account design (J5) is wired into.
//
// Release 2.2.19n (owner, 20 Nov: N7–N14):
// - N7. The sheet opens at 40% of the screen and grows with its accounts (accountSwitch.css).
// - N8. Rows have no background or border, a bigger picture, and the @username in Rora Main's username font.
// - N9. The add row reads "Create or log into existing account" and goes straight to Log in (which also creates).
// - N12. The title's chevron is about the size of the "e", bolder, centred on the title; a red dot on its right says
//   another account has unread notifications or messages.
// - N13/N14. Each other account shows its unread notifications (inbox icon and red count, "+N New" (addendum; was "+N New Notification(s)")
//   since the sheet was last closed) and "• N New Messages" under the username, live while the sheet is open.
//   The rules are platform/accountUnread.js; one read of the device's accounts is shared by the title and the sheet.
// - List 04 item 1 (owner, 23 Nov): the current account's row shows its own inbox's unread total in the same red
//   circle (99+ past 99), taken from the inbox the app already holds (MainShell's `ownInboxUnread`, no extra read);
//   no "+N" and no messages line, and nothing at 0. The other rows don't change.
//
// 2.2.19n addendum (owner, 20 Nov): the sheet opens at 50% of the screen; its title is "{displayName}'s Accounts" in
// Rora Main's name type; every picture has a thin white ring (10% white); the add row's plus matches them, and the add
// row always sits at the sheet's foot (accountSwitch.css).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronUp, Mail, Plus } from "lucide-react";
import { useNavigate } from "react-router";
import { useAuth } from "../../useAuth.js";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import { normalizeAvatarSource } from "../utils/profileDefaults.js";
import { prefersReducedMotion } from "../../platform/motionPreference.js";
import { showErrorToast } from "../../platform/ErrorToast.jsx";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import useBackgroundRefresh from "../../components/discussion/useBackgroundRefresh.js";
import {
  listDeviceAccounts,
  singleAccountListing,
  startAddAccount,
  switchAccount,
} from "../../platform/accountSwitch.js";
import {
  accountRowLabel,
  accountsSheetTitle,
  badgeCount,
  newMessagesLabel,
  newNotificationsLabel,
  newSinceBaseline,
  openingBaselines,
  otherAccountsUnread,
  readSeenCounts,
  seenAfterClose,
  sheetRowUnread,
  writeSeenCounts,
} from "../../platform/accountUnread.js";
import "./accountSwitch.css";

const TOAST_ID = "account-switch";
// Server brief 2219n S1: the list is read on focus and every minute while there are other accounts, and every 10 s
// while the sheet is open.
const TITLE_REFRESH_MS = 60_000;
const SHEET_REFRESH_MS = 10_000;
const FRESH_ENOUGH_MS = 15_000;

// The width the title's chevron, its red dot and their gaps add, in the title's ems (MainShell's
// --main-mobile-title-ems): gap .08 + chevron .74 + gap .08 - .04 + dot .24 (accountSwitch.css). The dot's room is
// always counted, so the title's size never moves when the dot comes or goes.
export const ACCOUNT_SWITCH_TITLE_EMS = 1.1;

// ─── One read of this device's accounts, shared by the title's dot and the sheet ────────────────────────────────
let deviceAccounts = { userId: "", listing: null, at: 0 };
const deviceAccountsListeners = new Set();
let deviceAccountsFlight = null;

function publishDeviceAccounts(next) {
  deviceAccounts = next;
  for (const listener of deviceAccountsListeners) listener();
}
function subscribeDeviceAccounts(listener) {
  deviceAccountsListeners.add(listener);
  return () => deviceAccountsListeners.delete(listener);
}
const deviceAccountsSnapshot = () => deviceAccounts;

// Another account, or none: nothing of the previous account's list is shown.
nativeSessionBoundary.onReset(() => {
  deviceAccountsFlight = null;
  publishDeviceAccounts({ userId: "", listing: null, at: 0 });
});

function refreshDeviceAccounts(user, { ifOlderThan = 0 } = {}) {
  const userId = String(user?.id ?? "");
  if (!userId) return Promise.resolve(null);
  if (deviceAccountsFlight?.userId === userId) return deviceAccountsFlight.promise;
  if (ifOlderThan && deviceAccounts.userId === userId && deviceAccounts.listing && Date.now() - deviceAccounts.at < ifOlderThan) {
    return Promise.resolve(deviceAccounts.listing);
  }
  const generation = nativeSessionBoundary.capture();
  const promise = listDeviceAccounts({ currentUser: user })
    .then((listing) => {
      if (!listing || !nativeSessionBoundary.current(generation)) return null;
      const previous = deviceAccounts.userId === userId ? deviceAccounts.listing : null;
      // A read that failed keeps the last good list and its counts rather than blanking the badges.
      if (listing.loadFailed && previous && !previous.loadFailed) return previous;
      publishDeviceAccounts({ userId, listing, at: Date.now() });
      return listing;
    })
    .finally(() => { if (deviceAccountsFlight?.promise === promise) deviceAccountsFlight = null; });
  deviceAccountsFlight = { userId, promise };
  return promise;
}

function useDeviceAccounts(user) {
  const snapshot = useSyncExternalStore(subscribeDeviceAccounts, deviceAccountsSnapshot, deviceAccountsSnapshot);
  const userId = String(user?.id ?? "");
  return userId && snapshot.userId === userId ? snapshot.listing : null;
}

// A short dip and back, so the tap shows before the sheet rises. Nothing moves with Reduce Motion.
function playTitlePress(node) {
  if (!node || typeof node.animate !== "function" || prefersReducedMotion()) return;
  node.animate(
    [{ transform: "scale(1)" }, { transform: "scale(0.94)", offset: 0.4 }, { transform: "scale(1)" }],
    { duration: 260, easing: "cubic-bezier(.32, .72, 0, 1)" },
  );
}

// No <span> inside: the phone title hides every span in its block (that span is the search placeholder). The red dot
// is an <i>.
export function AccountSwitchTitle({ text, expanded = false, onOpen }) {
  const buttonRef = useRef(null);
  const { user } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;
  const listing = useDeviceAccounts(user);
  const hasOtherAccounts = Boolean(listing?.multiAccount && listing.accounts.some((account) => !account.current));
  const unread = otherAccountsUnread(listing?.accounts);

  useEffect(() => {
    void refreshDeviceAccounts(userRef.current, { ifOlderThan: FRESH_ENOUGH_MS });
  }, [user?.id]);
  // On focus and every minute while other accounts exist (or the last read failed); the open sheet reads more often.
  const read = useCallback(() => refreshDeviceAccounts(userRef.current), []);
  useBackgroundRefresh(read, (hasOtherAccounts || listing?.loadFailed === true) && !expanded, TITLE_REFRESH_MS);

  return (
    <button
      ref={buttonRef}
      type="button"
      className="main-mobile-title-switch"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      aria-label={`${text}, switch account${unread ? ", another account has something new" : ""}`}
      onClick={() => {
        playTitlePress(buttonRef.current);
        onOpen?.();
      }}
    >
      {text}
      <ChevronUp className="main-mobile-title-chevron" strokeWidth={3.2} aria-hidden="true" />
      {unread ? <i className="main-mobile-title-dot" aria-hidden="true" /> : null}
    </button>
  );
}

export default function AccountSwitchSheet({ open = false, onClose, ownInboxUnread = 0 }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;
  const shared = useDeviceAccounts(user);
  const listing = shared || singleAccountListing(user);
  const [switchingId, setSwitchingId] = useState("");

  // N13: this opening's baselines, and what was last shown (the next opening's baselines once the sheet closes).
  const seenRef = useRef({});
  const shownRef = useRef(null);
  const [baselines, setBaselines] = useState({});
  const commitSeen = useCallback(() => {
    if (!shownRef.current) return;
    writeSeenCounts(seenAfterClose(seenRef.current, shownRef.current));
    seenRef.current = readSeenCounts();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    seenRef.current = readSeenCounts();
    shownRef.current = null;
    setBaselines({});
    void refreshDeviceAccounts(userRef.current);
    return () => {
      commitSeen();
      shownRef.current = null;
    };
  }, [open, commitSeen]);

  // A server list (not the stand-in shown before it answers) sets each account's baseline once per opening.
  const serverAccounts = open && shared?.multiAccount && !shared.loadFailed ? shared.accounts : null;
  useEffect(() => {
    if (!serverAccounts) return;
    shownRef.current = serverAccounts;
    setBaselines((current) => openingBaselines(current, serverAccounts, seenRef.current));
  }, [serverAccounts]);

  const read = useCallback(() => refreshDeviceAccounts(userRef.current), []);
  useBackgroundRefresh(read, open, SHEET_REFRESH_MS);

  const signInAgain = (account) => {
    onClose?.();
    startAddAccount("login", { navigate, identifier: account.username, account: user?.id });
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
    // The document reloads for the switched-to account, so what the sheet showed is kept now.
    commitSeen();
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

  // N9: straight to Log in, where an account can also be created.
  const addAccount = () => {
    onClose?.();
    startAddAccount("login", { navigate, account: user?.id });
  };

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      className="main-account-switch-sheet"
      title={accountsSheetTitle(user, listing.accounts)}
      titleClassName="main-account-switch-title"
      labelledBy="main-account-switch-title"
    >
      <ul className="main-account-switch-list">
        {listing.accounts.map((account) => {
          const unread = sheetRowUnread(account, { ownInbox: ownInboxUnread });
          const baseline = baselines[account.accountKey] ?? unread.notifications;
          // The current account's count is its inbox's total, never "+N since the last look".
          const fresh = unread.notifications && !account.current ? newSinceBaseline(unread.notifications, baseline) : 0;
          return (
            <li key={account.id}>
              <button
                type="button"
                className={`main-account-switch-row${account.current ? " is-current" : ""}`}
                aria-current={account.current ? "true" : undefined}
                aria-busy={switchingId === account.id ? "true" : undefined}
                aria-label={accountRowLabel(account, { fresh, ownInbox: ownInboxUnread })}
                disabled={Boolean(switchingId)}
                onClick={() => { void choose(account); }}
              >
                <ProtectedImage className="main-account-switch-avatar" src={normalizeAvatarSource(account.pfp)} alt="" />
                <span className="main-account-switch-copy">
                  <span className="main-account-switch-line">
                    <strong className="main-account-switch-handle">@{account.username}</strong>
                    {unread.notifications ? (
                      <span className="main-account-switch-inbox" aria-hidden="true">
                        <Mail size={17} strokeWidth={2.1} />
                        <b className="main-account-switch-count" data-length={badgeCount(unread.notifications).length}>
                          <span className="main-account-switch-count-text">{badgeCount(unread.notifications)}</span>
                        </b>
                        {fresh ? <em className="main-account-switch-fresh">{newNotificationsLabel(fresh)}</em> : null}
                      </span>
                    ) : null}
                  </span>
                  {unread.messages ? (
                    <small className="main-account-switch-messages" aria-hidden="true">
                      <i />
                      {newMessagesLabel(unread.messages)}
                    </small>
                  ) : null}
                  {account.signInRequired ? <small className="main-account-switch-hint">Sign in again</small> : null}
                </span>
                <span className="main-account-switch-mark" aria-hidden="true">
                  {account.current ? <Check size={13} strokeWidth={3} /> : null}
                </span>
              </button>
            </li>
          );
        })}
        {/* Release 2.2.19k (contract sections 6 and 7): the account switch is always on, so the add row shows whenever
            the accounts route answers. Only an API without it (404) or without migration 64 (501) hides the row: there
            a sign-in over a live session is refused, and this sheet never signs anyone out. 2.2.19n: a device at its
            cap (the server's `full`, which counts accounts that need signing in again as free) has no room for it. */}
        {listing.multiAccount ? <li className="main-account-switch-add-item">
          <button
            type="button"
            className="main-account-switch-row is-add"
            disabled={listing.full === true || Boolean(switchingId)}
            onClick={addAccount}
          >
            <span className="main-account-switch-add-icon" aria-hidden="true"><Plus size={19} strokeWidth={2} /></span>
            <span className="main-account-switch-add-label">Create or log into existing account</span>
          </button>
        </li> : null}
      </ul>
    </MobileBottomSheet>
  );
}
