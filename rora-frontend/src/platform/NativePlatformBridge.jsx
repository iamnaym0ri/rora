import { createLifecycleRecovery } from "./lifecycleRecovery.js";
import { appVersionPolicy } from './installedBuild.js';
import { withNextQuery } from '../main/utils/authNext.js';
import { dispatchProductDestination } from './linkDelivery.js';
import { createNativeLinkOwner } from './nativeLinkOwner.js';
import NativeTransferHost from './NativeTransferHost.jsx';
import NativeSelectMenu from './NativeSelectMenu.jsx';
import { openingCommitted } from './appOpening.js';
import { exportNativeAttachment, finishDeviceTransfer } from './deviceTransfers.js';
import { initializeNativeFiles } from './nativeFiles.js';
import { captureRestore, cleanupNativeCaptures } from './devicePicker.js';
import { protectedAttachmentUrl } from './attachmentTransfer.js';
import { apiOrigin } from './nativeMedia.js';
import { setMediaActive } from "./mediaLifecycle.js";
import { callPermissionActivity } from './callPermissionActivity.js';
// Registers the Android keyboard report before any screen needs it (login included).
import './nativeKeyboard.js';
import { createVerseKeyboardBack } from './verseKeyboardBack.js';
// Marks <html> while the platform draws text larger than the design size (main.css).
import './textScale.js';
import { syncNotificationState } from './notificationBridge.js';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PushNotifications } from '@capacitor/push-notifications';
import NativeTrialControls from './NativeTrialControls.jsx';
import LoadingState from '../components/LoadingState.jsx';
import { useLocation, useNavigate } from 'react-router';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import toast from 'react-hot-toast';
import axios from '../axios.jsx';
import { useAuth } from '../useAuth.js';
import { appLinkOrigins, isNativeTrial, openExternal, trialSiteOrigin } from './native.js';
import { mailtoHref, parseInternalDestination } from './urlPolicy.js';
import { cancelMobileOAuth, finishMobileOAuth, mobileOAuthBrowserClosed, noteMobileOAuthReturn } from './mobileOAuth.js';
import { signInOutcomeAction } from './oauthOutcome.js';
import { currentAttachment, recheckNotificationBinding, syncPush } from './pushController.js';
import { handlePushTap, pendingPushTaps, clearTapReplay, retainTapBinding } from './pushTap.js';
import { forgetSwitchTap, isOtherAccount, rememberDeviceLinkNotice, rememberSwitchTap, startAddAccount, switchAccount, takeSwitchTap } from './accountSwitch.js';
import { showErrorToast } from './ErrorToast.jsx';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { dismissNativeTop, escapeTopModal } from './backStack.js';
import { historyBackAction } from './historyBack.js';
import { backPastLeftVerse, backWouldLeaveVerse } from './verseHistory.js';
import { createFullscreenBackDismiss } from './fullscreenBack.js';
import { suspendRealtime, resumeRealtime } from '../main/lib/roraRealtimeAdapter.js';

// The push binding (installation + tag) this device last confirmed. A cold tap
// used to wait for the session, then a full push re-registration, just to learn
// this tag before asking the server where to go. The remembered binding lets the
// tap be checked and resolved at once; /push/resolve still verifies the event's
// owner, the device and the tag, so a stale entry can only be refused, never
// misroute. Cleared whenever the account changes.
const PUSH_BINDING_KEY = 'rora.push.binding.v1';
function rememberPushBinding() {
  const attachment = currentAttachment();
  if (!attachment?.installationId || !attachment?.attachmentTag) return;
  try { localStorage.setItem(PUSH_BINDING_KEY, JSON.stringify({ v: 1, installationId: attachment.installationId, tag: attachment.attachmentTag })); } catch { /* optional speed-up only */ }
}
function rememberedPushBinding() {
  try {
    const value = JSON.parse(localStorage.getItem(PUSH_BINDING_KEY) || 'null');
    return value?.v === 1 && value.installationId && value.tag ? value : null;
  } catch { return null; }
}
function forgetPushBinding() { try { localStorage.removeItem(PUSH_BINDING_KEY); } catch { /* unavailable */ } }
const pushBinding = () => {
  const attachment = currentAttachment();
  if (attachment?.installationId && attachment?.attachmentTag) return { installationId: attachment.installationId, tag: attachment.attachmentTag };
  return rememberedPushBinding();
};

// A cold tap arrives before the signed-in account is restored, and restoring it
// remounts this bridge: AuthProvider holds its children back while the account's
// legal status loads (seen on the device as removeListener, then addListener).
// The cover's deadline lives outside the component so the remounted bridge
// keeps it up.
let launchHoldUntil = 0;

// Android can end Rora while its camera is in front and start it again with
// the photo (8B, Galaxy A16). Capacitor keeps that result until the first
// appRestoredResult listener is added and gives it to that one only. The
// bridge's own, added and removed with each mount, deleted the photo. This
// one is added as the app loads, before anything renders, and kept for the
// app's life (captureRestore.js decides what the photo is for). While the
// photo may be going back to its conversation, the start route stays covered,
// as for a notification tap.
if (isNativeTrial()) {
  void App.addListener('appRestoredResult', event => {
    if (captureRestore.receive(event)) launchHoldUntil = Math.max(launchHoldUntil, Date.now() + 6_000);
  }).catch(() => {});
}

// Marks the document as the installed app before the first render (this module
// loads with main.jsx), so app-only presentation can be styled under
// html[data-rora-app] without changing the website.
if (isNativeTrial()) {
  document.documentElement.setAttribute('data-rora-app', '');
  document.documentElement.setAttribute('data-rora-platform', Capacitor.getPlatform());
}

const productLinks = createNativeLinkOwner({ siteOrigin: trialSiteOrigin(), linkOrigins: appLinkOrigins(), onOAuthReturn: noteMobileOAuthReturn });
if (isNativeTrial()) {
  productLinks.start(App);
  nativeSessionBoundary.onReset(({ previousAccount, nextAccount }) => productLinks.sessionChanged(previousAccount, nextAccount));
}

export default function NativePlatformBridge() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const current = useRef({ auth, navigate });
  const recoveryRef = useRef(null);
  // While a notification tap is being resolved, cover the screen instead of
  // showing whatever route happens to be there. A cold tap waits for the session,
  // this device's push binding and the server's destination, and meanwhile showed
  // Profile and then the Messages list before the conversation (8B device test).
  const [launchHold, setLaunchHold] = useState(() => Date.now() < launchHoldUntil);
  const linkSnapshot = useSyncExternalStore(productLinks.subscribe, productLinks.getSnapshot);
  const shareOpening = linkSnapshot.pending;
  const dispatchedLink = useRef(null);
  const launchHoldTimer = useRef(null);
  const replayHeldTaps = useRef(null);
  const restoreCapture = useRef(null);
  const routeWatchers = useRef(new Set());
  useEffect(() => { current.current = { auth, navigate }; });
  // The app's first screen is up: unless a start screen is still being drawn
  // over it, the opening is over and later waits are spinners (appOpening.js).
  useEffect(() => { openingCommitted(); }, []);
  useEffect(() => () => { if (isNativeTrial()) finishDeviceTransfer(); }, [location.key]);
  // Leaving a page cancels a call's camera/microphone request still in flight. A state-only update of the SAME page
  // is not leaving it. On the A16 (9 Nov 2026) a call tap produced a replace of /main/messages 34 ms before the
  // call's microphone check began; cancelling on that new location key killed the check a moment after it started
  // (the microphone opened fine), so calls failed with "Couldn't start the microphone" on both phones.
  useEffect(() => () => { callPermissionActivity.cancel(); }, [location.pathname]);
  useEffect(() => { if (isNativeTrial() && auth.user?.id) void recoveryRef.current?.resume(); }, [auth.user?.id]);
  useEffect(() => {
    if (!isNativeTrial()) return undefined;
    void initializeNativeFiles().catch(() => toast.error('Temporary file storage is unavailable.'));
    // Not while a photo may still go back to its conversation: its file is the camera's.
    if (!captureRestore.restoring()) void cleanupNativeCaptures().catch(() => toast.error('Temporary photo cleanup will retry on next launch.'));
    let stopped = false;
    const handles = [];
    // Bounded: a slow or failed resolution falls back to the ordinary screen.
    const endHold = () => { launchHoldUntil = 0; setLaunchHold(false); };
    const holdLaunch = on => {
      clearTimeout(launchHoldTimer.current);
      if (stopped) return;
      launchHoldUntil = on ? Date.now() + 6_000 : 0;
      setLaunchHold(on);
      if (on) launchHoldTimer.current = setTimeout(endHold, 6_000);
    };
    // A cover carried over a remount ends on the same deadline.
    if (launchHoldUntil > Date.now()) launchHoldTimer.current = setTimeout(endHold, launchHoldUntil - Date.now());
    // Deliveries of a tap still running. The cover ends only when none is: the
    // recovery replay used to find the tap already being resolved by the fast
    // replay, get 'duplicate', and uncover the app anyway, so Profile showed for
    // the half second before the conversation opened (8B device test).
    let deliveries = 0;
    const releaseHold = () => { if (deliveries === 0) holdLaunch(false); };
    // Settles once the app has committed a route at `path` and painted it (two
    // frames on), or after 1.5 s regardless. A tap's delivery is not over until
    // then, so the cover lifts onto the conversation itself: lifted at dispatch,
    // it showed the route still underneath (Profile) and the Messages list for a
    // few frames first (8B device test).
    const shownAt = path => new Promise(resolve => {
      const pathname = String(path).split(/[?#]/)[0];
      let timer;
      const done = () => {
        clearTimeout(timer);
        routeWatchers.current.delete(watch);
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      };
      const watch = route => { if (route.pathname === pathname) done(); };
      timer = setTimeout(done, 1_500);
      routeWatchers.current.add(watch);
    });
    const add = async promise => { try { const handle = await promise; if (stopped) await handle.remove(); else handles.push(handle); } catch { if (!stopped) toast.error('A phone integration could not start. Reopen the app.'); } };
    const navigateProduct = path => dispatchProductDestination(path, { navigate: current.current.navigate, openBrowser: openExternal, siteOrigin: trialSiteOrigin() });
    async function receiveDelivery(delivery) {
      let ordinary = false;
      try {
        if (delivery.kind === 'oauth') {
          const result = await finishMobileOAuth(delivery.value);
          if (stopped || !result) return;
          // Release 2.2.15: every outcome that needs words goes to the page the web itself lands on, with the web's
          // own signal, so the sentence (oauthErrorCopy.js) appears in place. No generic toast (owner brief 7).
          const action = signInOutcomeAction(result, { signedIn: Boolean(current.current.auth.user?.id) });
          if (action?.navigate) { current.current.navigate(action.navigate, { replace: true }); return; }
          // A link changes no session, so there is nothing to verify and
          // nowhere to navigate. Tell the settings surface its providers moved
          // (or, with `failed`, why they did not).
          if (action?.linked) { window.dispatchEvent(new CustomEvent('rora:provider-linked', { detail: action.linked })); return; }
          if (result.outcome === 'failed') return;
          if (result.outcome === 'link') {
            window.dispatchEvent(new CustomEvent('rora:provider-linked', { detail: result }));
            return;
          }
          // A new account is not signed in yet: carry the pending token into
          // the in-app complete-profile step instead of asserting a session.
          if (result.outcome === 'signup') {
            current.current.navigate(
              withNextQuery(`/register/complete?token=${encodeURIComponent(result.signupToken)}&via=${encodeURIComponent(result.provider)}`, result.next),
              { replace: true },
            );
            return;
          }
          // 2.2.19n (N11): a sign-in that could not add its account to this phone says so once it shows.
          rememberDeviceLinkNotice(result);
          const user = await current.current.auth.refreshUser();
          if (!user || Number(user.id) !== Number(result.userId)) {
            current.current.navigate(signInOutcomeAction({ outcome: 'failed', code: 'oauth_failed', intent: 'login', from: '/login' }).navigate, { replace: true });
            return;
          }
          current.current.navigate(result.next, { replace: true });
          return;
        }
        ordinary = true;
        if (!stopped) {
          holdLaunch(true);
          const shown = shownAt(delivery.path);
          await navigateProduct(delivery.path); await shown; releaseHold();
        }
      } catch {
        if (stopped) return;
        releaseHold();
        if (ordinary) { toast.error('This link could not be opened.'); return; }
        // An unexpected sign-in failure still says what the web says, in place (release 2.2.15).
        void cancelMobileOAuth();
        const action = signInOutcomeAction({ outcome: 'failed', code: 'oauth_failed', intent: current.current.auth.user?.id ? 'link' : 'login', from: window.location.pathname },
          { signedIn: Boolean(current.current.auth.user?.id) });
        if (action?.navigate) current.current.navigate(action.navigate, { replace: true });
        else if (action?.linked) window.dispatchEvent(new CustomEvent('rora:provider-linked', { detail: { ...action.linked, result: 'connect_failed' } }));
      }
    }
    const drainLinks = () => { let delivery; while ((delivery = productLinks.take())) void receiveDelivery(delivery); };
    const releaseLinks = productLinks.subscribe(drainLinks);
    drainLinks();

    const recovery = createLifecycleRecovery({
      boundary: nativeSessionBoundary,
      refresh: () => appVersionPolicy.isRequired() ? null : current.current.auth.refreshUser({ clearOnError: false }),
      reconcilePush: async () => { const result = await syncPush(); rememberPushBinding(); return result; },
      resumeRealtime, suspendRealtime, setMediaActive,
      cancelTransfers: finishDeviceTransfer,
      replay: async () => {
        const tag = currentAttachment()?.attachmentTag;
        if (tag && !stopped) {
          await replaySwitchTap();
          retainTapBinding(tag);
          for (const tap of pendingPushTaps(tag)) await deliverTap(tap);
        }
        // A tap held for the session/binding has now been dealt with either way,
        // unless another path is still resolving it (releaseHold).
        releaseHold();
      },
    });
    recoveryRef.current = recovery;
    const releaseRecovery = nativeSessionBoundary.onReset(() => { callPermissionActivity.cancel(); recovery.invalidate(); });
    const releaseCallActivity = callPermissionActivity.subscribe(active => { void recovery.setActive(active); });
    const oauthReturn = event => { productLinks.receive(event.detail); };
    window.addEventListener('rora:oauth-return', oauthReturn);
    const shareReady = event => {
      const detail = event.detail || {};
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!stopped) productLinks.ready(detail, current.current.auth.user?.id || '');
      }));
    };
    window.addEventListener('rora:share-destination-ready', shareReady);

    // The SOLE tap owner, unchanged in that respect. What changed is what a
    // tap now means: the payload carries an opaque event reference rather than
    // a destination, so the destination is asked for from Rora after the
    // session is confirmed and only for the account that owns the event.
    // `pushTap.js` holds the rules; this stays the one place they run.
    const releaseTapBoundary = nativeSessionBoundary.onReset(({ previousAccount, nextAccount }) => {
      if (previousAccount || !nextAccount) { clearTapReplay(); forgetPushBinding(); }
    });
    async function deliverTap(notification) {
      deliveries += 1;
      try { return await resolveAndOpenTap(notification); } finally { deliveries -= 1; }
    }
    // Release 2.2.19k (S3 "Push"): a push for another account on this phone switches to it (a call in progress is
    // confirmed and left first, by AccountSwitchHost), then opens the item. An account change reloads this document,
    // so the tap waits in a one-shot handoff; the next document replays it as an ordinary tap once the switched-to
    // account is signed in and its binding is known (replaySwitchTap), so every session, binding and destination
    // check still runs, and nothing ever opens for an account other than the one signed in.
    async function switchForTap(account, parsed) {
      const auth = current.current.auth;
      rememberSwitchTap({ eventRef: parsed.eventRef, tag: parsed.tag, username: account.username });
      const result = await switchAccount(account.key, {
        username: account.username,
        currentUser: auth.user,
        request: axios,
        adopt: (user) => auth.setAuthedUser(user, 'account-switch'),
      });
      if (result.ok && result.switched) return 'switching';
      forgetSwitchTap();
      if (result.ok) return 'same_account';
      if (result.reason === 'cancelled' || stopped) return 'cancelled';
      showErrorToast(result.userMessage, 'account-switch');
      if (result.signInRequired) startAddAccount('login', { navigate: current.current.navigate, identifier: account.username, account: auth.user?.id });
      return 'switch_failed';
    }
    async function replaySwitchTap() {
      const tap = takeSwitchTap(current.current.auth.user);
      if (tap && !stopped) await deliverTap(tap);
    }
    async function resolveAndOpenTap(notification) {
      const outcome = await handlePushTap(notification, {
        capture: nativeSessionBoundary.capture, current: nativeSessionBoundary.current,
        isOtherAccount: (account) => isOtherAccount(account, current.current.auth.user),
        switchAccount: switchForTap,
        // While the session is still being restored, report no tag: the tap is
        // then journaled as pending (it survives the remount that restoring
        // the account causes) and replayed the moment auth settles, below.
        attachmentTag: () => (current.current.auth.loading ? null : pushBinding()?.tag) || null,
        refreshUser: () => current.current.auth.refreshUser({ clearOnError: false }),
        resolveTap: async (eventRef) => {
          const binding = pushBinding();
          const { data } = await axios.post('/rora/main/push/resolve', { eventId: eventRef, installationId: binding?.installationId, tag: binding?.tag });
          return data;
        },
        navigate: async (destination) => {
          // Re-validated against the same route allowlist every other entry
          // point uses. A destination from the server is still checked here.
          const path = parseInternalDestination(destination, trialSiteOrigin());
          if (!path || stopped) return false;
          // replace makes a repeated dispatch harmless across a crash between
          // navigation and the journal write. Conversation fetch authorizes.
          const shown = shownAt(path);
          const opened = await dispatchProductDestination(path, { navigate: p => current.current.navigate(p, { replace: true }), openBrowser: openExternal, siteOrigin: trialSiteOrigin() });
          if (opened === true) await shown;
          return opened;
        },
        notify: (message) => { if (!stopped) toast(message); },
      });
      // Cleared only when the tap was actually dealt with. A failed attempt
      // must not permanently swallow a legitimate notification.
      return outcome;
    }
    void add(PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      if (stopped) return;
      holdLaunch(true);
      // 'pending' (session still restoring, or signed out) is journaled and
      // replayed: as soon as auth settles, or by the recovery replay.
      void deliverTap(notification).then(outcome => { if (outcome !== 'pending') releaseHold(); }, releaseHold);
    }));
    replayHeldTaps.current = async () => {
      const tag = pushBinding()?.tag;
      if (!tag || stopped) return;
      await replaySwitchTap();
      const held = pendingPushTaps(tag);
      if (!held.length) return;
      for (const tap of held) await deliverTap(tap);
      releaseHold();
    };
    // A photo taken before Android ended the app, once the session has an
    // answer (captureRestore.js): its conversation opens under the cover,
    // which lifts once it is shown; or at once, when the photo is not for it.
    restoreCapture.current = async account => {
      const outcome = await captureRestore.settle({
        account,
        open: async (path, state) => {
          const safe = parseInternalDestination(path, trialSiteOrigin());
          if (!safe || stopped) return false;
          const shown = shownAt(safe);
          current.current.navigate(safe, { replace: true, state });
          await shown;
          return true;
        },
      });
      if (outcome) releaseHold();
    };
    // appUrlOpen/getLaunchUrl are owned once per document above.
    void add(App.addListener('appStateChange', ({ isActive }) => {
      callPermissionActivity.setActive(isActive, Capacitor.getPlatform());
      // Shown conversation notifications and the iPhone's icon badge follow
      // what was read elsewhere (notification contract v2); signed out after a
      // session end, the phone asks whether its enrollment still holds (r5).
      if (isActive && !appVersionPolicy.isRequired()) {
        void syncNotificationState(); void recheckNotificationBinding();
      }
    }));
    // On iOS pause means didEnterBackground, including Home/lock during a
    // prompt. Android pause is only onPause (also a permission dialog); its
    // appStateChange(false) above is the authoritative onStop signal instead.
    void add(App.addListener('pause', () => {
      if (Capacitor.getPlatform() === 'ios') callPermissionActivity.background();
    }));
    const dismissFullscreen = createFullscreenBackDismiss(document, () => {
      if (!stopped) toast.error('Could not exit fullscreen. Try the video’s fullscreen button.');
    });
    const verseKeyboard = createVerseKeyboardBack(document, window, Capacitor.getPlatform() === 'android');
    void add(App.addListener('backButton', () => {
      if (appVersionPolicy.isRequired()) { void App.minimizeApp(); return; }
      if (verseKeyboard.dismiss()) return;
      if (dismissFullscreen()) return;
      // One back press closes exactly one layer: the most recently opened
      // registered layer first; failing that, the topmost modal dialog that
      // never registered, addressed through the Escape key it already handles.
      // Only when nothing is open does back mean "one step of history".
      if (dismissNativeTop()) return;
      if (escapeTopModal()) return;
      // The screen a Verse was left to steps back past that Verse's entries,
      // never into it again (verseHistory.js, owner 23 Oct).
      const pastVerse = backPastLeftVerse();
      if (pastVerse?.delta) { window.history.go(pastVerse.delta); return; }
      if (pastVerse?.minimize) { void App.minimizeApp(); return; }
      // A Verse is left only through its Command Panel: Back that would step
      // out of the Verse shown now does nothing (verseHistory.js, owner 6 Nov).
      if (backWouldLeaveVerse()) return;
      // An entry with no history index (a self-Verse's back guard) is not the
      // start of history (historyBack.js): it minimized Rora from every Verse.
      if (historyBackAction(window.history.state, window.history.length) === "back") current.current.navigate(-1);
      else void App.minimizeApp();
    }));
    // Release 2.2.16: Android closes the browser ~40 ms BEFORE the return arrives (A16 logcat). A close is a cancel
    // only if no return follows (mobileOAuth.js, mobileOAuthBrowserClosed).
    void add(Browser.addListener('browserFinished', () => { mobileOAuthBrowserClosed(); }));
    const online = () => { void recovery.setOnline(true); };
    const offline = () => { void recovery.setOnline(false); };
    window.addEventListener('offline', offline);
    if (navigator.onLine === false) void recovery.setOnline(false);
    void App.getState().then(({ isActive }) => { if (!stopped && (!isActive || current.current.auth.user?.id)) callPermissionActivity.setActive(isActive, Capacitor.getPlatform()); }).catch(() => {});
    window.addEventListener('online', online);
    const click = event => {
      const anchor = event.target.closest?.('a[href]');
      if (!anchor || event.defaultPrevented) return;
      const attachmentUrl = protectedAttachmentUrl(anchor.getAttribute('href'), apiOrigin());
      if (attachmentUrl) { event.preventDefault(); void exportNativeAttachment({ url: attachmentUrl, name: anchor.download || anchor.textContent?.trim() }); return; }
      if (anchor.protocol === window.location.protocol && anchor.host === window.location.host) return;
      // A mail link goes to the phone's mail app: left to the WebView, whose
      // navigation outside the app Capacitor hands to the OS (Android
      // ACTION_VIEW, iOS UIApplication.open), instead of being refused below.
      if (mailtoHref(anchor.href)) return;
      event.preventDefault();
      const path = parseInternalDestination(anchor.href, trialSiteOrigin(), appLinkOrigins());
      if (path) productLinks.receive(anchor.href);
      else void openExternal(anchor.href).catch(() => toast.error('This link cannot be opened.'));
    };
    document.addEventListener('click', click, true);
    const originalOpen = window.open;
    window.open = value => {
      const url = String(value);
      const mail = mailtoHref(url);
      // The share sheet's Email: the same hand-over to the OS as a mail link.
      if (mail) { window.location.assign(mail); return null; }
      if (protectedAttachmentUrl(url, apiOrigin())) void exportNativeAttachment({ url }); else { const path = parseInternalDestination(url, trialSiteOrigin(), appLinkOrigins()); if (path) productLinks.receive(url); else void openExternal(url).catch(() => toast.error('This link cannot be opened.')); } return null;
    };
    return () => {
      stopped = true;
      clearTimeout(launchHoldTimer.current);
      replayHeldTaps.current = null;
      restoreCapture.current = null;
      void captureRestore.settle(null);
      releaseTapBoundary();
      releaseRecovery();
      releaseCallActivity(); callPermissionActivity.cancel();
      releaseLinks();
      recovery.dispose();
      recoveryRef.current = null;
      handles.forEach(handle => { void handle.remove(); });
      verseKeyboard.dispose();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.removeEventListener('rora:oauth-return', oauthReturn);
      window.removeEventListener('rora:share-destination-ready', shareReady);
      document.removeEventListener('click', click, true);
      window.open = originalOpen;
    };
  }, []);
  useEffect(() => {
    if (!isNativeTrial() || !shareOpening || shareOpening.error || auth.loading) return;
    const { token, path, type, id } = shareOpening;
    if (/\/(login|register|legal)(\/|$)/.test(location.pathname) || auth.accountState?.retryable) return;
    if (!auth.user?.id) {
      navigate(withNextQuery('/register', path), { replace: true });
      return;
    }
    if (!productLinks.bind(token, auth.user?.id || '')) return;
    if (location.state?.nativeLinkToken === token || dispatchedLink.current === token) return;
    dispatchedLink.current = token;
    // Replace the intermediate share route under its opaque cover. The final
    // content surface must acknowledge this exact token and resource after paint.
    void dispatchProductDestination(path, {
      navigate: (target, options) => navigate(target, { ...options, replace: true }),
      openBrowser: openExternal, siteOrigin: trialSiteOrigin(),
      state: { nativeLinkToken: token, nativeShareType: type, nativeShareId: id },
    }).catch(() => productLinks.fail(token));
  }, [shareOpening, auth.loading, auth.user?.id, auth.accountState?.retryable, navigate, location.pathname, location.state?.nativeLinkToken]);
  // Replay journaled taps the moment the session is settled, with the remembered
  // binding, rather than after push re-registration (the recovery replay still
  // covers a device with no remembered binding). Declared after the effect above
  // so that, on the remount that restoring the account causes, the replay exists
  // when this first runs.
  useEffect(() => {
    if (!isNativeTrial() || auth.loading || !auth.user?.id) return;
    void replayHeldTaps.current?.();
  }, [auth.loading, auth.user?.id]);
  // The same moment for a photo the camera returned to a restarted app. An
  // unreachable backend has not said whose session this is yet: it waits.
  useEffect(() => {
    if (!isNativeTrial() || auth.loading || (!auth.user?.id && auth.accountState?.retryable)) return;
    void restoreCapture.current?.(auth.user?.id ?? null);
  }, [auth.loading, auth.user?.id, auth.accountState?.retryable]);
  // Each committed route, to a notification tap waiting for its destination
  // (shownAt above).
  useEffect(() => { for (const watch of [...routeWatchers.current]) watch(location); }, [location]);
  const shareNeedsInput = /\/(login|register|legal)(\/|$)/.test(location.pathname) || auth.accountState?.retryable;
  return isNativeTrial() ? <>
    <NativeTransferHost />
    <NativeSelectMenu />
    {location.pathname === '/settings' ? <NativeTrialControls /> : null}
    {(linkSnapshot.bootstrapping || shareOpening) && !shareNeedsInput ? <div className="native-launch-hold native-share-opening" role="status">
      {shareOpening?.error ? <div className="native-share-opening-error"><p>{shareOpening.error}</p><button type="button" onClick={() => productLinks.retry()}>Try again</button></div> : <LoadingState label="Opening shared item" fullScreen />}
      {shareOpening ? <button className="native-share-opening-close" type="button" onClick={() => productLinks.close()}>Close</button> : null}
    </div> : null}
    {launchHold ? <div className="native-launch-hold"><LoadingState label="Opening" fullScreen /></div> : null}
  </> : import.meta.env.VITE_MOBILE_BUNDLED === '1' ? null : <NativeSelectMenu />;
}
