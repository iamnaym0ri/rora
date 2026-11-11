// The website on a phone is the app in a browser (owner, 10 Nov 2026): "the website should match the
// phone UI since it's the latest newest baseline for phone". Tablets and desktop are separate zones.
//
// WEBSITE ONLY. Every caller reaches this module behind `import.meta.env.VITE_MOBILE_BUNDLED !== '1'`
// (or `=== '1' ? <app expression> : <website expression>`), so the phone apps' bundle never contains
// it. `npm run phone:freeze-check` proves the app stays byte-identical (rora-frontend/PHONE-FREEZE.md).
//
// "Phone" is the app's own phone layout, useMobileViewport.js: (max-width: 599.98px).
export const WEB_PHONE_QUERY = '(max-width: 599.98px)';

// The app's viewport (vite.mobile.config.mjs): no zoom, drawn under the notch and home indicator so
// the app's safe-area insets apply.
const APP_VIEWPORT = 'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

export function isWebPhone() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WEB_PHONE_QUERY).matches;
}

export function isAndroidBrowser() {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
}

function browserPlatform() {
  if (typeof navigator === 'undefined') return 'web';
  if (isAndroidBrowser()) return 'android';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'web';
}

let installed = false;

/**
 * While the window is phone-sized, the document is marked the way the installed app marks it
 * (NativePlatformBridge sets data-rora-app and data-rora-platform). So every rule written for the app
 * applies here too: the single-column sign-in, the phone thread layout, Android's tap highlight.
 * It also gets the app's viewport, and the app's notices (AppNoticeHost) take the place of the
 * website's toasts. A window widened past phone size goes back to the website as it was.
 */
export function installWebPhoneZone() {
  if (installed || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  installed = true;
  const root = document.documentElement;
  const viewport = document.querySelector('meta[name="viewport"]');
  const websiteViewport = viewport?.getAttribute('content') || '';
  const style = document.createElement('style');
  style.setAttribute('data-rora-web-phone', '');
  // react-hot-toast 2.5.2 (locked; the phone freeze rejects any change) renders its toaster as #_rht_toaster.
  style.textContent = 'html[data-rora-web-phone] #_rht_toaster { display: none !important; }';
  document.head.appendChild(style);
  const media = window.matchMedia(WEB_PHONE_QUERY);
  let notices = false;
  const apply = () => {
    if (media.matches) {
      // Mounted the first time the window is phone-sized, so a tablet or desktop page gets nothing added.
      if (!notices) {
        notices = true;
        void import('./WebPhoneNotices.jsx').then(module => module.mountWebPhoneNotices(media)).catch(() => {});
      }
      root.setAttribute('data-rora-web-phone', '');
      root.setAttribute('data-rora-app', '');
      root.setAttribute('data-rora-platform', browserPlatform());
      viewport?.setAttribute('content', APP_VIEWPORT);
    } else {
      root.removeAttribute('data-rora-web-phone');
      root.removeAttribute('data-rora-app');
      root.removeAttribute('data-rora-platform');
      if (viewport && websiteViewport) viewport.setAttribute('content', websiteViewport);
    }
  };
  apply();
  if (typeof media.addEventListener === 'function') media.addEventListener('change', apply);
}
