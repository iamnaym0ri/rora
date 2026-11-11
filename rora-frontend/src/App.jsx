import MainShell from "./main/MainShell.jsx";
import './App.css';
import { installWebPhoneZone } from './webPhone/zone.js';
import { MAIN_TABLET_MEDIA_QUERY } from './main/utils/tabletMedia.js';

// Website only (owner, 10 Nov 2026): on a phone the website is the app in a browser. The phone apps'
// build deletes this branch (VITE_MOBILE_BUNDLED is '1' there); see rora-frontend/PHONE-FREEZE.md.
if (import.meta.env.VITE_MOBILE_BUNDLED !== '1') installWebPhoneZone();

// Desktop entry only. Both frozen builds compile this entire gate out.
if (import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0') {
  const phone = window.matchMedia('(max-width: 599.98px)');
  const tablet = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
  const enterDesktop = () => {
    if (!phone.matches && !tablet.matches) import('./desktop/installDesktop.js');
  };
  enterDesktop();
  phone.addEventListener('change', enterDesktop);
  tablet.addEventListener('change', enterDesktop);
  if (import.meta.hot) import.meta.hot.dispose(() => {
    phone.removeEventListener('change', enterDesktop);
    tablet.removeEventListener('change', enterDesktop);
  });
}

export default function App() {
  return <MainShell />;
}
