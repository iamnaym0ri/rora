import { useState } from 'react';
import { useLocation } from 'react-router';
import { contentSharePath, contentHandoffUrl } from './contentLinks.js';
import { isNativeTrial } from './native.js';
import './contentLinks.css';

// OS App/Universal Links normally open the installed app before the web loads.
// Chat browsers that suppress that association still expose a user-activated
// content handoff on the destination/sign-up page, without intercepting OAuth.
export default function ContentLinkHandoff() {
  const location = useLocation();
  const [dismissed, setDismissed] = useState('');
  const next = new URLSearchParams(location.search).get('next');
  const path = contentSharePath(location.pathname) || contentSharePath(next) || contentSharePath(location.state?.contentSharePath);
  if (isNativeTrial() || !path || dismissed === location.key) return null;
  return <aside className="main-content-link-handoff" aria-label="Open shared content in Rora">
    <a href={contentHandoffUrl(path)}>Open in Rora</a>
    <button type="button" aria-label="Dismiss app link" onClick={() => setDismissed(location.key)}>×</button>
  </aside>;
}
