// Main exercises actual MessagesSection. Verse exercises its existing shared
// call overlay only: this fixture does not expose the hidden Verse call entry.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { useUserModeration } from '../../src/main/moderation/userModerationContext.js';
import VcRoomOverlay from '../../src/main/messages/vc/VcRoomOverlay.jsx';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const params = new URLSearchParams(location.search);
if (!params.has('verse')) await import('./platform-sweep-call-admission.jsx');
else {
  nativeSessionBoundary.reset(999);
  window.fixtureCalls = []; window.fixtureUnexpected = [];
  window.fixtureResetAccount = () => nativeSessionBoundary.reset(997);
  axios.defaults.baseURL = location.origin;
  axios.defaults.adapter = async config => {
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    window.fixtureCalls.push({ method: config.method, url: config.url, body });
    if (config.url === '/rora/main/usage/heartbeat') return { status: 200, data: { ok: true, recorded: false, limit: null }, config, headers: {} };
    if (config.url === '/rora/main/moderation/report') return new Promise(resolve => { window.fixtureFinishReport = () => resolve({
      status: 201, data: { reportId: 302, status: 'open', callContext: 'attached' }, config, headers: {},
    }); });
    window.fixtureUnexpected.push(config.url); throw Error('Unexpected fixture endpoint');
  };
  function VerseCall() {
    const { openReport } = useUserModeration();
    return <VcRoomOverlay open roomStatus="connected" callTitle="Fixture Verse call"
      participants={[{ sid: 'self', identity: 'sub:9001', name: 'Self', isLocal: true }, { sid: 'peer', identity: 'sub:9002', name: 'Verse peer' },
        { sid: 'wrong', identity: 'user:998', name: 'Wrong scope' }]}
      reportContext={{ scope: 'verse', sessionId: 902, viewerId: 999, selfSubaccountId: 9001, verseKey: 'aesthetic_club' }} onReport={openReport} />;
  }
  createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: 999 } }}><UserModerationProvider>
    <div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`}><VerseCall /></div><AppNoticeHost />
  </UserModerationProvider></AuthContext.Provider></BrowserRouter>);
}
