import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import AppNoticeHost from '../platform/AppNoticeHost.jsx';

// WEBSITE ONLY (loaded by zone.js). On a phone-sized window, the app's own notices (AppNoticeHost: a
// small line at what was tapped, or a slim line under the header) show what the shared code raises,
// exactly as in the app. The website's toaster is hidden there by zone.js. AppNoticeHost reads the
// same react-hot-toast store, with the same durations (4 s; errors 5 s) as the website's <Toaster>, so it needs no
// change. It mounts in its own root because main.jsx (legally sealed) only renders it in the app.
export function mountWebPhoneNotices(media) {
  const host = document.createElement('div');
  host.setAttribute('data-rora-web-phone-notices', '');
  document.body.appendChild(host);
  const subscribe = (onChange) => {
    if (typeof media.addEventListener !== 'function') return () => {};
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  };
  function WebPhoneNotices() {
    const phone = useSyncExternalStore(subscribe, () => media.matches, () => false);
    return phone ? <AppNoticeHost /> : null;
  }
  createRoot(host).render(<WebPhoneNotices />);
}
