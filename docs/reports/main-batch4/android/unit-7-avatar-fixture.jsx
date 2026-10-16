// Copy to rora-frontend/output/playwright/main-batch4-native-avatars/fixture.jsx.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { Capacitor } from '@capacitor/core';
import { MainContext } from '../../../src/main/MainContext.jsx';
import { AuthContext } from '../../../src/authContext.js';
import MainCommentsSheet from '../../../src/main/feed/MainCommentsSheet.jsx';
import LookIntoNativeConversation from '../../../src/main/messages/components/LookIntoNativeConversation.jsx';
import { loadNativeLookIntoConversation } from '../../../src/main/messages/lib/lookIntoCommunication.js';
import { nativeSessionBoundary } from '../../../src/platform/sessionBoundary.js';
import axios from '../../../src/axios.jsx';
import '../../../src/index.css';
import '../../../src/App.css';
import '../../../src/theme/theme.css';
import '../../../src/main/main.css';
import '../../../src/verse-reader.css';
import '../../../src/verse-showcase.css';
import '../../../src/mobile/mobileExperience.css';
import '../../../src/main/feed/feedBatch.css';

Capacitor.isNativePlatform = () => true;
Capacitor.getPlatform = () => 'android';
document.documentElement.dataset.roraApp = '';
nativeSessionBoundary.reset(90001, { reason: 'session_start' });
const state = window.__avatars = { reads: [], rows: [], mode: '' };
const mainPicture = 'https://b4-media.invalid/media/MAIN-IDENTITY-FORBIDDEN.png';
const user = { id: 90001, username: 'main-owner', pfp: mainPicture };
state.makeRows = () => ['allowed', 'denied', 'missing', 'corrupt', 'external', 'external-corrupt', 'none', 'former', 'malformed'].map((kind, index) => ({
  id: String(100 + index), text: `entry ${kind}`, createdAt: '2026-10-16T00:00:00Z', canManage: false,
  author: kind === 'former' ? null : { subaccountId: 600 + index, displayName: `Persona ${kind}`, avatar: {
    src: kind === 'none' ? null : kind === 'malformed' ? { bad: true } : `https://b4-${kind.startsWith('external') ? 'external' : 'media'}.invalid/media/${kind}.png`,
  } },
}));
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  if (config.method !== 'get') throw Error('Fixture refuses mutations');
  state.reads.push({ method: config.method, path: config.url, params: config.params });
  if (config.url.endsWith('/recipeState')) return { config, status: 200, data: {}, headers: {} };
  if (config.url.endsWith('/discussion')) return { config, status: 200, data: { threads: state.rows, capabilities: { canComment: false, canReply: false }, nextCursor: null }, headers: {} };
  throw Error('Unexpected fixture read: ' + config.url);
};
function Fixture() {
  const [view, setView] = useState(null);
  const [version, setVersion] = useState(0);
  state.close = () => { setView(null); state.mode = ''; };
  state.resetAccount = () => nativeSessionBoundary.reset(90001, { reason: 'session_start' });
  state.open = async (mode, recipe) => {
    state.rows = state.makeRows();
    const target = { verseId: 920, workId: 930, recipeKey: recipe, surfaceKind: 'work_discussion', selfSubaccountId: 606, title: 'Synthetic work', capabilities: { canReply: false } };
    const loaded = mode === 'look' ? await loadNativeLookIntoConversation(axios, target) : {};
    setView({ mode, recipe, target, messages: loaded.messages }); state.mode = `${mode}:${recipe}`;
  };
  state.replaceSource = () => {
    setView(current => ({ ...current, messages: current.messages.map(row => row.id === '103' ? { ...row, senderPfp: 'https://b4-media.invalid/media/recovered.png' } : row) }));
    setVersion(n => n + 1);
  };
  return <MemoryRouter><AuthContext.Provider value={{ user }}><MainContext.Provider value={{ user }}>
    <main className="main-shell-root is-phone" style={{ height: '100dvh' }} data-version={version}>
      {view?.mode === 'look' ? <div className="main-messaging-core" data-phone-view="thread"><LookIntoNativeConversation target={view.target} messages={view.messages} isPhone selfSubaccountId={606} selfAvatar={mainPicture} /></div> : null}
      {view?.mode === 'feed' ? <MainCommentsSheet packet={{ verse: { verseId: 920, verseName: 'Synthetic Verse', recipeKey: view.recipe }, content: { contentId: 930 } }} open onClose={state.close} /> : null}
    </main>
  </MainContext.Provider></AuthContext.Provider></MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
