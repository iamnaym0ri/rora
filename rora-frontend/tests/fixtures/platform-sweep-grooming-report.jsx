import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { useUserModeration } from '../../src/main/moderation/userModerationContext.js';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const params = new URLSearchParams(location.search);
const type = params.get('type') || 'user_profile';
const verse = params.get('verse') === '1';
nativeSessionBoundary.reset(999);
window.fixtureCalls = []; window.fixtureUnexpected = []; window.fixtureResults = [];
window.fixtureResetAccount = () => nativeSessionBoundary.reset(997);
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  if (config.url === '/rora/main/usage/heartbeat') return { status: 200, data: { ok: true, recorded: false, limit: null }, config, headers: {} };
  if (config.url === '/rora/main/moderation/report') {
    window.fixtureCalls.push({ url: config.url, body });
    return new Promise((resolve, reject) => { window.fixtureFinishReport = result => {
      if (result === 'success') resolve({ status: 201, data: { reportId: 'fixture-report', status: 'open', reviewAutomationPending: true }, config, headers: {} });
      else reject({ response: { status: result === 'duplicate' ? 409 : 400, data: {
        error: result === 'duplicate' ? 'You have already reported this content' : 'PRIVATE_SERVER_DEBUG',
      } } });
    }; });
  }
  window.fixtureUnexpected.push(config.url); throw Error('Unexpected fixture endpoint');
};
export function Entry() {
  const { openReport } = useUserModeration();
  return <button onClick={() => { void openReport({ subjectType: type, subjectId: '998',
    originArchitecture: verse ? 'verse' : 'main', verseType: verse ? 'aesthetic_club' : null,
    subaccountId: verse ? 9001 : null, callSessionId: params.has('call') ? 902 : null,
    displayName: 'Synthetic subject',
  }).then(result => window.fixtureResults.push(result)); }}>Open report fixture</button>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: 999 } }}><UserModerationProvider>
  <div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`}><Entry /></div><AppNoticeHost />
</UserModerationProvider></AuthContext.Provider></BrowserRouter>);
