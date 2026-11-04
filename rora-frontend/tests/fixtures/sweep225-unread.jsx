import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import useMessagesUnread, { announceMessagesRead } from '../../src/main/messages/useMessagesUnread.js';
import UnreadBadge from '../../src/main/messages/components/UnreadBadge.jsx';
import ThreadList from '../../src/main/messages/components/ThreadList.jsx';
import LookIntoRail from '../../src/main/messages/components/LookIntoRail.jsx';
import { buildLookIntoRows, groupLookIntoByVerse } from '../../src/main/messages/lib/messageNormalize.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const f = window.unreadFixture = { calls: [], writes: 0, subscriptions: 0, held: [], hold: false, fail: false, selected: [],
  summary: { direct: 2, lookInto: 14, total: 16, available: { direct: true, lookInto: true }, measuredAt: '2026-11-04T05:00:00Z' } };
nativeSessionBoundary.reset(900001);
axios.get = async url => {
  f.calls.push(url); if (url !== '/rora/main/messages/unread-summary') throw Error('Unexpected fixture read');
  if (f.fail) throw Error('Fixture unavailable');
  const data = structuredClone(f.summary);
  return f.hold ? new Promise(resolve => f.held.push(() => resolve({ data }))) : { data };
};
for (const method of ['post','put','patch','delete']) axios[method] = async () => { f.writes++; throw Error('Fixture forbids writes'); };
const party = (id, displayName) => ({ subaccountId: id, displayName });
const summaries = [
  { verseKey: 'aesthetic_club', verseId: 81, isPredefined: false, verseName: 'Fixture One', subaccountId: 11,
    communicationModel: { medium: 'direct_message' }, targets: [
      { threadId: 'dm-a', targetId: 'dm-a', title: 'Blue', unreadCount: 2, otherParties: [party(91,'Blue')] },
      { threadId: 'dm-group', targetId: 'dm-group', title: 'Group conversation', unreadCount: 4, otherParties: [party(92,'Green'), party(93,'Amber')] },
    ] },
  { verseKey: 'aesthetic_club', verseId: 82, isPredefined: false, verseName: 'Fixture Hub', subaccountId: 12, recipeKey: 'channel_hub',
    communicationModel: { medium: 'channel' }, unreadAvailable: true, unreadIncludedInTotal: true, targets: [
      { targetId: 'channel-a', title: 'One', surfaceKind: 'channel', unreadCount: 3, unreadAvailable: true },
      { targetId: 'channel-b', title: 'Two', surfaceKind: 'channel', unreadCount: 5, unreadAvailable: true },
    ] },
  { verseKey: 'reader', verseId: 83, isPredefined: false, verseName: 'Fixture Reader', recipeKey: 'reader',
    communicationModel: { medium: 'work_discussion' }, unreadAvailable: false, unreadIncludedInTotal: false,
    targets: [{ targetId: 'work-a', title: 'Unsupported total', surfaceKind: 'work_discussion', unreadCount: 99, unreadAvailable: false }] },
];
function SecondObserver({ account }) { const counts = useMessagesUnread({ userId: account }); f.second = counts; return null; }
function Fixture() {
  const [account, setAccount] = useState(900001), [mounted, setMounted] = useState(true), [active, setActive] = useState(null), [rows, setRows] = useState(summaries);
  f.unmount = () => setMounted(false); f.account = id => { nativeSessionBoundary.reset(id); setAccount(id); }; f.rows = setRows; f.read = announceMessagesRead;
  return <main className="main-shell" style={{ background: '#000', color: '#fff', minHeight: '100dvh', padding: '20px 12px 80px', maxWidth: 620, margin: 'auto' }}>
    {mounted ? <><Counts account={account} /><SecondObserver account={account} /></> : null}
    <label>Preserved draft<input aria-label="Preserved draft" /></label>
    <LookIntoRail accountId={account} groupedRows={groupLookIntoByVerse(buildLookIntoRows(rows))} requireTargetSelection activeThread={active}
      activeKey={active ? `${active.instanceKey}:${active.threadId}` : ''} onOpenThread={(row, options) => { f.selected.push({ verseId: row.verseId, threadId: row.threadId, options }); setActive(row); }} />
    <ThreadList accountId={account} threads={[{ id: 'main-dm', title: 'Main conversation', unreadCount: 2, kind: 'group' }, { id: 'muted', title: 'Restricted conversation', unreadCount: 5, restricted: true, kind: 'group' }]} contactQuery="" onSelectThread={() => {}} />
  </main>;
}
function Counts({ account }) {
  const counts = useMessagesUnread({ userId: account }); f.counts = counts;
  return <><div className="main-message-rail-tabs"><button>Direct messages</button><button><span>Look Into</span><UnreadBadge count={counts.lookInto} /></button></div>
    <nav className="main-bottom-dock"><button className="main-dock-btn" aria-label="Messages"><span>Messages</span><UnreadBadge className="main-dock-badge" count={counts.total} /></button></nav></>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);
