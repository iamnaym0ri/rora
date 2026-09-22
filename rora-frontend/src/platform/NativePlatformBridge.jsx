import { useEffect, useRef } from 'react';
import { PushNotifications } from '@capacitor/push-notifications';
import NativeTrialControls from './NativeTrialControls.jsx';
import { useLocation, useNavigate } from 'react-router';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import toast from 'react-hot-toast';
import { useAuth } from '../useAuth.js';
import { isNativeTrial, openExternal, trialSiteOrigin } from './native.js';
import { parseInternalDestination, parseOAuthReturn } from './urlPolicy.js';
import { cancelMobileOAuth, finishMobileOAuth } from './mobileOAuth.js';
import { dismissNativeTop, escapeTopModal } from './backStack.js';
import { suspendRealtime, resumeRealtime } from '../main/lib/roraRealtimeAdapter.js';

export default function NativePlatformBridge() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const current = useRef({ auth, navigate });
  useEffect(() => { current.current = { auth, navigate }; });
  useEffect(() => { if (isNativeTrial() && auth.user?.id) resumeRealtime(); }, [auth.user?.id]);
  useEffect(() => {
    if (!isNativeTrial()) return undefined;
    let stopped = false;
    let resuming = false;
    const handles = [];
    const add = async promise => { try { const handle = await promise; if (stopped) await handle.remove(); else handles.push(handle); } catch { if (!stopped) toast.error('A phone integration could not start. Reopen the app.'); } };
    async function receiveUrl(url) {
      try {
        if (parseOAuthReturn(url)) {
          const result = await finishMobileOAuth(url);
          if (stopped || !result) return;
          // A second factor is outstanding. Hand it to the sign-in screen with
          // the SAME signal the web redirect uses, so the existing code form
          // appears rather than a second one being built for native.
          if (result.outcome === 'two_factor') {
            current.current.navigate('/login?error=oauth_two_factor_required', { replace: true });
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
              `/register/complete?token=${encodeURIComponent(result.signupToken)}&via=${encodeURIComponent(result.provider)}`,
              { replace: true },
            );
            return;
          }
          const user = await current.current.auth.refreshUser();
          if (!user || Number(user.id) !== Number(result.userId)) throw new Error('Sign-in could not be verified');
          current.current.navigate(result.next, { replace: true });
          return;
        }
        const path = parseInternalDestination(url, trialSiteOrigin());
        if (path && !stopped) current.current.navigate(path);
      } catch { if (!stopped) toast.error('Sign-in could not finish. Start again from the app.'); }
    }
    async function resume() {
      if (resuming || stopped) return;
      resuming = true;
      try {
        const user = await current.current.auth.refreshUser({ clearOnError: false });
        if (user && !stopped) resumeRealtime();
      } finally { resuming = false; }
    }
    const oauthReturn = event => { void receiveUrl(event.detail); };
    window.addEventListener('rora:oauth-return', oauthReturn);
    void add(PushNotifications.addListener('pushNotificationActionPerformed', async ({ notification }) => {
      const path = parseInternalDestination(notification.data?.target, trialSiteOrigin());
      if (!path || stopped) return;
      await current.current.auth.refreshUser();
      if (!stopped) current.current.navigate(path);
    }));
    void add(App.addListener('appUrlOpen', ({ url }) => { void receiveUrl(url); }));
    void App.getLaunchUrl().then(result => { if (!stopped && result?.url) void receiveUrl(result.url); }).catch(() => {});
    void add(App.addListener('appStateChange', ({ isActive }) => { if (isActive) void resume(); else suspendRealtime(); }));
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
    const online = () => { void resume(); };
    window.addEventListener('online', online);
    const click = event => {
      const anchor = event.target.closest?.('a[href]');
      if (!anchor || event.defaultPrevented || anchor.origin === window.location.origin) return;
      event.preventDefault();
      const path = parseInternalDestination(anchor.href, trialSiteOrigin());
      if (path) current.current.navigate(path);
      else void openExternal(anchor.href).catch(() => toast.error('This link cannot be opened.'));
    };
    document.addEventListener('click', click, true);
    const originalOpen = window.open;
    window.open = value => { void openExternal(String(value)).catch(() => toast.error('This link cannot be opened.')); return null; };
    return () => {
      stopped = true;
      handles.forEach(handle => { void handle.remove(); });
      window.removeEventListener('online', online);
      window.removeEventListener('rora:oauth-return', oauthReturn);
      document.removeEventListener('click', click, true);
      window.open = originalOpen;
    };
  }, []);
  return isNativeTrial() && location.pathname === '/settings' ? <NativeTrialControls /> : null;
}
