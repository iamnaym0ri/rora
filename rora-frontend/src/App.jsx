import MainShell from "./main/MainShell.jsx";
import './App.css';
import { installWebPhoneZone } from './webPhone/zone.js';

// Website only (owner, 10 Nov 2026): on a phone the website is the app in a browser. The phone apps'
// build deletes this branch (VITE_MOBILE_BUNDLED is '1' there); see rora-frontend/PHONE-FREEZE.md.
if (import.meta.env.VITE_MOBILE_BUNDLED !== '1') installWebPhoneZone();

export default function App() {
  return <MainShell />;
}
