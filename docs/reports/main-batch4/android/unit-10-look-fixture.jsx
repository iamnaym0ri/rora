// Copied to ignored output by prepare-look-into.mjs. Isolated real components.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { Capacitor } from '@capacitor/core';
import { AuthContext } from '../../../src/authContext.js';
import LookIntoRail from '../../../src/main/messages/components/LookIntoRail.jsx';
import BaselineRail from './BaselineRail.jsx';
import LookIntoNativeConversation from '../../../src/main/messages/components/LookIntoNativeConversation.jsx';
import { nativeSessionBoundary } from '../../../src/platform/sessionBoundary.js';
import axios from '../../../src/axios.jsx';
import '../../../src/index.css';
import '../../../src/App.css';
import '../../../src/theme/theme.css';
import '../../../src/main/main.css';
import '../../../src/mobile/mobileExperience.css';

Capacitor.isNativePlatform = () => true;
Capacitor.getPlatform = () => 'android';
document.documentElement.dataset.roraApp = '';
nativeSessionBoundary.reset(90001, { reason: 'session_start' });
const state = window.__look = { reads: [], opens: [], enters: [], pending: [], attempts: {} };
const row = (id, verse = 920, recipe = 'showcase_wall') => ({ verseId: verse, workId: id, verseKey: `verse-${verse}`, instanceKey: `self:${verse}`,
  threadId: `work:${id}`, recipeKey: recipe, surfaceKind: 'work_discussion', title: `Work ${id}`, verseName: 'Same Verse name',
  capabilities: { canPreview: true, canReply: false, canEnterVerse: true }, native: { medium: 'Ink', year: '2026', statement: 'Work statement', excerpt: 'Text excerpt' } });
const groups = new Map([['self:920', [row(101), row(102)]], ['self:921', [row(101, 921)]]]);
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  if (config.method !== 'get') throw Error('Fixture refuses mutations');
  state.reads.push({ path: config.url, method: config.method });
  const match = config.url.match(/^\/verses\/(\d+)\/(reader|showcase)\/works\/(\d+)$/);
  if (!match) throw Error('Unexpected fixture read: ' + config.url);
  const [, verse, recipe, id] = match;
  const attempt = state.attempts[config.url] = (state.attempts[config.url] || 0) + 1;
  if (id === '111') await new Promise(resolve => state.pending.push(resolve));
  if (['107', '108'].includes(id) || id === '109' && attempt === 1) throw { response: { status: id === '107' ? 403 : id === '108' ? 404 : 503 } };
  const kind = id === '102' ? 'corrupt' : id === '103' ? 'denied' : id === '104' ? 'missing' : `allowed-${verse}-${id}`;
  return { config, status: 200, headers: {}, data: { work: { id: id === '110' ? '9999' : id, verseId: verse,
    showcase: { title: `Canonical ${verse}:${id}`, medium: 'Ink', year: '2026', statement: 'Authorized work detail '.repeat(20) },
    reader: { title: `Reader ${id}`, topic: 'Essays', excerpt: 'A real text excerpt' },
    media: recipe === 'reader' && id === '202' ? [{ type: 'image/png', url: `https://b4-media.invalid/media/${kind}.png` }]
      : recipe === 'reader' && id === '203' ? [{ type: 'video/mp4', url: 'https://b4-media.invalid/media/not-an-image.mp4' }] : [],
    image: id === '105' || id === '106' ? { kind: 'unavailable', reason: id === '106' ? 'legacy_protected' : 'no_media' }
      : ['112', '113'].includes(id) ? { kind: 'legacy_public', src: `https://b4-legacy.invalid/${id === '113' ? 'corrupt' : 'original-object'}.png` }
      : { kind: 'resource', src: id === '101' ? `/verses/${verse}/showcase/works/${id}/image` : `https://b4-media.invalid/media/${kind}.png`, width: 120, height: 60 },
  } } };
};
function Fixture() {
  const [target, setTarget] = useState(null);
  const [user, setUser] = useState({ id: 90001 });
  const [phone, setPhone] = useState(true);
  const [refresh, setRefresh] = useState(0);
  state.select = (id, verse = 920, recipe = 'showcase_wall') => setTarget(row(id, verse, recipe));
  state.clear = () => setTarget(null);
  state.refresh = () => { setTarget(value => value && { ...value }); setRefresh(value => value + 1); };
  state.phone = setPhone;
  state.reset = () => nativeSessionBoundary.reset(90001, { reason: 'session_ended' });
  state.changeAccount = () => { nativeSessionBoundary.reset(90002, { reason: 'account_change' }); setUser({ id: 90002 }); };
  state.resolve = () => state.pending.splice(0).forEach(resolve => resolve());
  const Rail = new URLSearchParams(location.search).has('baseline') ? BaselineRail : LookIntoRail;
  return <MemoryRouter><AuthContext.Provider value={{ user }}>
    <main className={`main-shell-root${phone ? ' is-phone' : ''}`} style={{ height: '100dvh', overflow: 'auto', padding: 12 }} data-refresh={refresh}>
      <button id="outside" type="button" onClick={() => setTarget(null)}>Outside</button>
      <Rail groupedRows={groups} requireTargetSelection={phone} activeKey={target ? `${target.instanceKey}:${target.threadId}` : ''} activeThread={target}
        onOpenThread={value => { state.opens.push(value.workId); setTarget(value); }} onEnterVerse={value => state.enters.push(value.verseId)} />
      {target ? <div className="main-messaging-core" data-phone-view="thread"><LookIntoNativeConversation target={target} messages={[{ id: '500', text: 'Discussion stays usable', senderSubaccountId: 600, senderDisplayName: 'Native persona', createdAt: '2026-10-16T00:00:00Z' }]} isPhone={phone} selfSubaccountId={601} /></div> : null}
    </main>
  </AuthContext.Provider></MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
