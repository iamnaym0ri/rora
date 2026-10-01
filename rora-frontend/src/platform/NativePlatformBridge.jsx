import { createLifecycleRecovery } from "./lifecycleRecovery.js";
import { withNextQuery } from '../main/utils/authNext.js';
import { createLinkDeliveryGuard, dispatchProductDestination } from './linkDelivery.js';
import NativeTransferHost from './NativeTransferHost.jsx';
import { exportNativeAttachment, finishDeviceTransfer } from './deviceTransfers.js';
import { initializeNativeFiles } from './nativeFiles.js';
import { cleanupNativeCaptures } from './devicePicker.js';
import { protectedAttachmentUrl } from './attachmentTransfer.js';
import { apiOrigin } from './nativeMedia.js';
import { setMediaActive } from "./mediaLifecycle.js";
import { useEffect, useRef, useState } from 'react';
import { PushNotifications } from '@capacitor/push-notifications';
import NativeTrialControls from './NativeTrialControls.jsx';
import LoadingState from '../components/LoadingState.jsx';
import { useLocation, useNavigate } from 'react-router';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import toast from 'react-hot-toast';
import axios from '../axios.jsx';
import { useAuth } from '../useAuth.js';
import { appLinkOrigins, isNativeTrial, openExternal, trialSiteOrigin } from './native.js';
import { parseInternalDestination } from './urlPolicy.js';
import { cancelMobileOAuth, finishMobileOAuth } from './mobileOAuth.js';
import { currentAttachment, syncPush } from './pushController.js';
import { handlePushTap, pendingPushTaps, clearTapReplay, retainTapBinding } from './pushTap.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { dismissNativeTop, escapeTopModal } from './backStack.js';
import { suspendRealtime, resumeRealtime } from '../main/lib/roraRealtimeAdapter.js';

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
  const [launchHold, setLaunchHold] = useState(false);
  const launchHoldTimer = useRef(null);
  useEffect(() => { current.current = { auth, navigate }; });
  useEffect(() => () => { if (isNativeTrial()) finishDeviceTransfer(); }, [location.key]);
  useEffect(() => { if (isNativeTrial() && auth.user?.id) void recoveryRef.current?.resume(); }, [auth.user?.id]);
  useEffect(() => {
    if (!isNativeTrial()) return undefined;
    void initializeNativeFiles().catch(() => toast.error('Temporary file storage is unavailable.'));
    void cleanupNativeCaptures().catch(() => toast.error('Temporary photo cleanup will retry on next launch.'));
    let stopped = false;
    const handles = [];
    // Bounded: a slow or failed resolution falls back to the ordinary screen.
    const holdLaunch = on => {
      clearTimeout(launchHoldTimer.current);
      if (stopped) return;
      setLaunchHold(on);
      if (on) launchHoldTimer.current = setTimeout(() => setLaunchHold(false), 6_000);
    };
    const add = async promise => { try { const handle = await promise; if (stopped) await handle.remove(); else handles.push(handle); } catch { if (!stopped) toast.error('A phone integration could not start. Reopen the app.'); } };
    const acceptDelivery = createLinkDeliveryGuard({ siteOrigin: trialSiteOrigin(), linkOrigins: appLinkOrigins() });
    const navigateProduct = path => dispatchProductDestination(path, { navigate: current.current.navigate, openBrowser: openExternal, siteOrigin: trialSiteOrigin() });
    async function receiveUrl(url) {
      try {
        const delivery = acceptDelivery(url);
        if (!delivery) return;
        if (delivery.kind === 'oauth') {
          const result = await finishMobileOAuth(url);
          if (stopped || !result) return;
          // A second factor is outstanding. Hand it to the sign-in screen with
          // the SAME signal the web redirect uses, so the existing code form
          // appears rather than a second one being built for native.
          if (result.outcome === 'two_factor') {
            current.current.navigate(withNextQuery('/login?error=oauth_two_factor_required', result.next), { replace: true });
            return;
          }
          // A link changes no session, so there is nothing to verify and
          // nowhere to navigate. Tell the settings surface its providers moved.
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
          const user = await current.current.auth.refreshUser();
          if (!user || Number(user.id) !== Number(result.userId)) throw new Error('Sign-in could not be verified');
          current.current.navigate(result.next, { replace: true });
          return;
        }
        if (!stopped) await navigateProduct(delivery.path);
      } catch { if (!stopped) toast.error('Sign-in could not finish. Start again from the app.'); }
    }
    const recovery = createLifecycleRecovery({
      boundary: nativeSessionBoundary,
      refresh: () => current.current.auth.refreshUser({ clearOnError: false }),
      reconcilePush: () => syncPush(),
      resumeRealtime, suspendRealtime, setMediaActive,
      cancelTransfers: finishDeviceTransfer,
      replay: async () => {
        const tag = currentAttachment()?.attachmentTag;
        if (tag && !stopped) {
          retainTapBinding(tag);
          for (const tap of pendingPushTaps(tag)) await deliverTap(tap);
        }
        // A tap held for the session/binding has now been dealt with either way.
        holdLaunch(false);
      },
    });
    recoveryRef.current = recovery;
    const releaseRecovery = nativeSessionBoundary.onReset(() => recovery.invalidate());
    const oauthReturn = event => { void receiveUrl(event.detail); };
    window.addEventListener('rora:oauth-return', oauthReturn);
    // The SOLE tap owner, unchanged in that respect. What changed is what a
    // tap now means: the payload carries an opaque event reference rather than
    // a destination, so the destination is asked for from Rora after the
    // session is confirmed and only for the account that owns the event.
    // `pushTap.js` holds the rules; this stays the one place they run.
    const releaseTapBoundary = nativeSessionBoundary.onReset(({ previousAccount, nextAccount }) => {
      if (previousAccount || !nextAccount) clearTapReplay();
    });
    async function deliverTap(notification) {
      const outcome = await handlePushTap(notification, {
        capture: nativeSessionBoundary.capture, current: nativeSessionBoundary.current,
        attachmentTag: () => currentAttachment()?.attachmentTag || null,
        refreshUser: () => current.current.auth.refreshUser({ clearOnError: false }),
        resolveTap: async (eventRef) => {
          const { data } = await axios.post('/rora/main/push/resolve', { eventId: eventRef, installationId: currentAttachment()?.installationId, tag: currentAttachment()?.attachmentTag });
          return data;
        },
        navigate: async (destination) => {
          // Re-validated against the same route allowlist every other entry
          // point uses. A destination from the server is still checked here.
          const path = parseInternalDestination(destination, trialSiteOrigin());
          if (!path || stopped) return false;
          // replace makes a repeated dispatch harmless across a crash between
          // navigation and the journal write. Conversation fetch authorizes.
          return dispatchProductDestination(path, { navigate: p => current.current.navigate(p, { replace: true }), openBrowser: openExternal, siteOrigin: trialSiteOrigin() });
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
      // 'pending' waits for the session and binding; the replay below ends it.
      void deliverTap(notification).then(outcome => { if (outcome !== 'pending') holdLaunch(false); }, () => holdLaunch(false));
    }));
    void add(App.addListener('appRestoredResult', () => { void cleanupNativeCaptures().catch(() => {}); }));
    void add(App.addListener('appUrlOpen', ({ url }) => { void receiveUrl(url); }));
    void App.getLaunchUrl().then(result => { if (!stopped && result?.url) void receiveUrl(result.url); }).catch(() => {});
    void add(App.addListener('appStateChange', ({ isActive }) => { void recovery.setActive(isActive); }));
    void add(App.addListener('backButton', () => {
      // One back press closes exactly one layer: the most recently opened
      // registered layer first; failing that, the topmost modal dialog that
      // never registered, addressed through the Escape key it already handles.
      // Only when nothing is open does back mean "one step of history".
      if (dismissNativeTop()) return;
      if (escapeTopModal()) return;
      if ((window.history.state?.idx || 0) > 0) current.current.navigate(-1);
      else void App.minimizeApp();
    }));
    void add(Browser.addListener('browserFinished', () => { void cancelMobileOAuth(); }));
    const online = () => { void recovery.setOnline(true); };
    const offline = () => { void recovery.setOnline(false); };
    window.addEventListener('offline', offline);
    if (navigator.onLine === false) void recovery.setOnline(false);
    void App.getState().then(({ isActive }) => { if (!stopped && (!isActive || current.current.auth.user?.id)) void recovery.setActive(isActive); }).catch(() => {});
    window.addEventListener('online', online);
    const click = event => {
      const anchor = event.target.closest?.('a[href]');
      if (!anchor || event.defaultPrevented) return;
      const attachmentUrl = protectedAttachmentUrl(anchor.getAttribute('href'), apiOrigin());
      if (attachmentUrl) { event.preventDefault(); void exportNativeAttachment({ url: attachmentUrl, name: anchor.download || anchor.textContent?.trim() }); return; }
      if (anchor.protocol === window.location.protocol && anchor.host === window.location.host) return;
      event.preventDefault();
      const path = parseInternalDestination(anchor.href, trialSiteOrigin(), appLinkOrigins());
      if (path) void navigateProduct(path).catch(() => toast.error('This link cannot be opened.'));
      else void openExternal(anchor.href).catch(() => toast.error('This link cannot be opened.'));
    };
    document.addEventListener('click', click, true);
    const originalOpen = window.open;
    window.open = value => { const url = String(value); if (protectedAttachmentUrl(url, apiOrigin())) void exportNativeAttachment({ url }); else { const path = parseInternalDestination(url, trialSiteOrigin(), appLinkOrigins()); void (path ? navigateProduct(path) : openExternal(url)).catch(() => toast.error('This link cannot be opened.')); } return null; };
    return () => {
      stopped = true;
      clearTimeout(launchHoldTimer.current);
      releaseTapBoundary();
      releaseRecovery();
      recovery.dispose();
      recoveryRef.current = null;
      handles.forEach(handle => { void handle.remove(); });
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.removeEventListener('rora:oauth-return', oauthReturn);
      document.removeEventListener('click', click, true);
      window.open = originalOpen;
    };
  }, []);
  return isNativeTrial() ? <>
    <NativeTransferHost />
    {location.pathname === '/settings' ? <NativeTrialControls /> : null}
    {launchHold ? <div className="native-launch-hold"><LoadingState label="Opening" fullScreen /></div> : null}
  </> : null;
}
