// Isolated real components. The adapter never reaches a production service.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { MainContext } from '../../../src/main/MainContext.jsx';
import MainCommentsSheet from '../../../src/main/feed/MainCommentsSheet.jsx';
import ShareSheetModal from '../../../src/main/components/ShareSheetModal.jsx';
import { nativeSessionBoundary } from '../../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../../src/platform/browserRecovery.js';
import axios from '../../../src/axios.jsx';
import '../../../src/index.css';
import '../../../src/App.css';
import '../../../src/theme/theme.css';
import '../../../src/main/main.css';
import '../../../src/verse-reader.css';
import '../../../src/verse-showcase.css';
import '../../../src/verses/identityFonts.css';
import '../../../src/mobile/mobileExperience.css';
import '../../../src/main/feed/feedBatch.css';

nativeSessionBoundary.reset(90001, { reason: 'session_start' });
const state = window.__fb3 = { rows: [], requests: [], hold: false, release: null, failure: 0, patchMode: 'normal', recipe: 'reader', journal: () => recoveryStore.entries(90001, ''),
  friends: Array.from({ length: 7 }, (_, i) => ({ userId: i + 100, username: `friend${i + 1}`, displayName: `friend${i + 1}`, shareCount: 7 - i })), recipientFailure: 0, queryHold: null, releaseQuery: null, shareMode: 'normal', committed: {}, acknowledgments: [] };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const path = new URL(config.url, location.origin).pathname;
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const operationId = config.headers?.get?.('Idempotency-Key');
  state.requests.push({ path, method: config.method, body, params: config.params, operationId });
  let data = {}, status = 200;
  if (path.endsWith('/feed/share/recipients')) {
    // Match S79b56524 parseShareRecipientQuery, rather than echoing raw input.
    const q = String(config.params?.q ?? '').trim().replace(/^@+/, '').toLowerCase();
    if (q === state.queryHold) await new Promise(resolve => { state.releaseQuery = resolve; });
    const filtered = state.friends.filter(friend => friend.username.toLowerCase().includes(q));
    const offset = Number(config.params?.cursor || 0);
    data = { friends: filtered.slice(offset, offset + 20), query: state.recipientQueryOverride ?? q, hasMore: filtered.length > offset + 20, nextCursor: filtered.length > offset + 20 ? String(offset + 20) : null };
    (state.recipientResponses ||= []).push({ requested: config.params?.q, query: data.query });
    if (state.recipientFailure) { status = state.recipientFailure; data = { code: 'share_recipients_unavailable' }; }
  } else if (path.endsWith('/feed/share') && config.method === 'post') {
    const mode = state.shareMode;
    if (mode === 'hold') await new Promise(resolve => { state.releaseShare = resolve; });
    if (mode === 'forbidden') { status = 403; data = { code: 'not_friends', message: 'Current friendship required' }; }
    else if (mode === 'unknown') throw Object.assign(Error('Fixture transport uncertainty'), { config, code: 'ERR_NETWORK' });
    else {
      state.committed[operationId] ||= { threadId: 88, payload: { id: `message-${operationId}` } };
      if (mode === 'lost') throw Object.assign(Error('Fixture acknowledgment lost'), { config, code: 'ERR_NETWORK' });
      data = { shared: true, committed: true, messageId: state.committed[operationId].payload.id, threadId: 88, deliveredToUserId: body.friendId, operationId };
      if (mode === 'mismatch') data.deliveredToUserId = 999;
    }
  } else if (path.includes('/actions/main_message/')) {
    const id = path.split('/').at(-1);
    if (state.committed[id]) data = { state: 'committed', committed: true, result: state.committed[id] };
    else { status = 404; data = { code: 'operation_not_found' }; }
  } else if (/discussion$|interactions$/.test(path) && config.method === 'get') {
    if (state.hold) await new Promise(resolve => { state.release = resolve; });
    if (state.failure) { status = state.failure; data = { code: 'forbidden', message: 'Access unavailable' }; }
    else {
      const roots = state.rows.filter(row => !row.parentId).map(root => ({ ...root, replies: state.rows.filter(row => row.parentId === root.id) }));
      data = { threads: roots, interactions: state.rows, capabilities: { canComment: true, canReply: true } };
    }
  } else if (config.method === 'patch') {
    const id = path.split('/').at(-1), row = state.rows.find(item => item.id === id);
    if (!row) throw Error('Fixture edit target missing');
    const mode = state.patchMode;
    if (mode === 'hold') await new Promise(resolve => { state.releasePatch = resolve; });
    if (mode === 'forbidden') throw Object.assign(Error('Fixture access refusal'), { config, response: { config, status: 403, data: { code: 'verse_membership_required', message: 'Membership required' } } });
    if (mode === 'unknown') throw Object.assign(Error('Fixture response lost before outcome known'), { config, code: 'ERR_NETWORK' });
    Object.assign(row, { text: body.text, editedAt: '2026-10-14T23:00:00Z' });
    if (mode === 'lost') throw Object.assign(Error('Fixture committed response lost'), { config, code: 'ERR_NETWORK' });
    data = { comment: row, interaction: row };
  } else if (config.method === 'post' && /discussion$|interaction$/.test(path)) {
    const row = { id: `new-${state.requests.length}`, userId: 90001, text: body.text, parentId: body.parentId || body.parentCommentId || null, createdAt: '2026-10-14T23:00:00Z', author: { displayName: 'Fixture persona' }, canManage: true };
    state.rows.push(row); data = { comment: row, interaction: row };
  } else if (/friends/.test(path)) data = { friends: Array.from({ length: 7 }, (_, i) => ({ id: i + 100, username: `friend${i + 1}` })) };
  else if (/threads/.test(path)) data = { threads: [] };
  const response = { config, status, data, headers: {} };
  if (status >= 400) throw Object.assign(Error('Fixture refusal'), { config, response });
  return response;
};
const user = { id: 90001, username: 'fixture' };
function Fixture() {
  const [open, setOpen] = useState(false), [share, setShare] = useState(false), [recipe, setRecipe] = useState('reader');
  state.open = kind => { state.recipe = kind; setRecipe(kind); setOpen(true); };
  state.close = () => setOpen(false);
  state.openShare = () => setShare(true);
  const packet = { verse: { verseId: 20, verseName: 'Fixture Verse', verseKey: recipe, recipeKey: recipe }, content: { contentId: 'work-1', verseType: recipe } };
  return <MemoryRouter><MainContext.Provider value={{ user }}><main className="main-shell-root is-phone" data-mobile-keyboard="closed"
    style={{ '--mobile-safe-top': '44px', '--mobile-safe-bottom': '34px', '--mobile-visible-height': '100dvh', '--mobile-visible-top': '0px', '--mobile-keyboard-inset': '0px', '--mobile-overlay-z': 3000 }}>
    <button id="open" onClick={() => setOpen(true)}>Open comments</button><button id="share" onClick={() => setShare(true)}>Open share</button>
    <MainCommentsSheet open={open} packet={packet} onClose={() => setOpen(false)} />
    <ShareSheetModal open={share} onClose={() => setShare(false)} target={{ type: 'verse-post', id: 100, canonicalUrl: 'https://example.invalid/fixture', title: 'Fixture work', internalShare: { contentId: 100, contentType: 'verse_post' }, onInternalShareSuccess: value => state.acknowledgments.push(value) }} />
  </main></MainContext.Provider></MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
