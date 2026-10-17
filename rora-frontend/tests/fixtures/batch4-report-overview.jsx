import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { useUserModeration } from '../../src/main/moderation/userModerationContext.js';
import { RecipeActions } from '../../src/main/components/renderers/RecipePacketCards.jsx';
import { ReaderDiscussionEntry } from '../../src/blocks/features/reader/ReaderView.jsx';
import { commentReportSubject } from '../../src/main/moderation/reportSubmission.js';
import OverviewVerseBackground from '../../src/main/components/OverviewVerseBackground.jsx';
import VerseOrbitCard from '../../src/main/components/renderers/VerseOrbitCard.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/main/main.css';

window.calls = []; window.responseMode = 'failure';
axios.post = async (url, body) => {
  window.calls.push({ url, body });
  if (window.responseMode === 'hold') return new Promise(resolve => { window.finishReport = () => resolve({ status: 201, data: { reportId: 'synthetic-1', status: 'open' } }); });
  if (window.responseMode === 'malformed') return { status: 200, data: {} };
  if (window.responseMode === 'success') return { status: 201, data: { reportId: 'synthetic-1', status: 'open', autoActioned: false, reviewAutomationPending: true } };
  throw { response: { status: window.responseMode === 'failure' ? 503 : 409,
    data: { error: window.responseMode === 'duplicate' ? 'You have already reported this content' : 'Fixture refusal' } } };
};
const packet = { packetId: 'packet-999', verse: { verseId: 218, verseKey: 'self', recipeKey: 'reader' }, content: { contentId: 319, subaccountId: 777 }, meta: { authorUserId: 28 }, payload: { actions: [] } };
function Fixture() {
  const { openReport } = useUserModeration();
  const [version, setVersion] = useState(0);
  const [account, setAccount] = useState(30);
  const [media, setMedia] = useState({ browseAnimationUrl: '/fixture/banner.gif', heroImageUrl: '/fixture/hero.svg' });
  window.changeMedia = setMedia; window.resetSession = () => { nativeSessionBoundary.reset(31); setAccount(31); };
  const row = { verseId: 218, id: 315, verseName: 'Fixture Verse' };
  const payload = { verseId: 218, identity: { name: 'Fixture Verse', ...media } };
  return <MainContext.Provider value={{ user: { id: account } }}><main className="main-shell-root is-phone" style={{ padding: 20, background: '#111', color: '#fff' }}>
    <h1>Isolated components</h1><div onClick={() => { window.parentClicks = (window.parentClicks || 0) + 1; }}><RecipeActions packet={packet} /></div>
    <ReaderDiscussionEntry entry={{ id: 91, canManage: false, text: 'Native comment', author: { displayName: 'Fixture persona' } }}
      onReport={row => openReport(commentReportSubject(row, { verseOwned: true, verseType: 'self' }))} />
    <button id="replace" onClick={() => { setVersion(version + 1); openReport({ subjectType: 'post', subjectId: String(400 + version), originArchitecture: 'verse' }); }}>Replace subject</button>
    <button id="chip" className="main-overview-mobile-slot-chip" style={{ width: 320, height: 130 }}>
      <OverviewVerseBackground row={row} payload={payload} accountId={account} /><span className="main-overview-mobile-slot-chip-copy">Fixture Verse</span>
    </button>
    <VerseOrbitCard slot={row} payload={payload} user={{ id: account }} />
  </main></MainContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><UserModerationProvider><Fixture /></UserModerationProvider></BrowserRouter>);
