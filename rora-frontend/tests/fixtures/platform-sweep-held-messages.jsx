// Standalone isolated fixture; never imported by the application.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import MessagesSection from '../../src/main/messages/MessagesSection.jsx';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
nativeSessionBoundary.reset(999);
const initial = { held: [], receipts: {}, rows: [
  { id: '900', threadId: '991', senderId: 999, body: 'Existing fixture message', meta: {}, createdAt: '2026-10-29T12:00:00Z' },
  { id: '901', threadId: '992', senderId: 998, body: 'Other fixture thread', meta: {}, createdAt: '2026-10-29T12:00:00Z' },
] };
const state = JSON.parse(sessionStorage.getItem('fixture-server') || 'null') || initial;
// Independent server wire shapes: an edit identifies a message, not a thread.
const createIdentity = threadId => ({ surface: 'main_dm', target: { type: 'main_thread', id: String(threadId) }, context: { threadId: String(threadId) } });
const editIdentity = { surface: 'main_dm', target: { type: 'main_message', id: '900' }, context: { messageId: '900' } };
const persist = () => sessionStorage.setItem('fixture-server', JSON.stringify(state));
window.fixtureState = state; window.fixtureCalls = []; window.fixtureMode = 'held';
window.fixtureActions = () => recoveryStore.entries(999, 'action:');
window.fixtureResetAccount = () => nativeSessionBoundary.reset(998);
window.fixtureSeedConfirmed = (malformed = false, removing = false) => {
  // Seed a restart, not a running-screen recovery that may finish before reload.
  root.unmount();
  const id = crypto.randomUUID(), heldId = crypto.randomUUID(), scope = 'message:main:991:seed';
  const receipt = { ok: true, held: true, code: 'content_held', heldId, kind: 'create', ...createIdentity(malformed ? 'wrong' : '991') };
  state.receipts[id] = receipt;
  if (!malformed) state.held.push({ ...receipt, kind: 'create', text: 'zqxv-canary-hold restored', state: 'held', createdAt: new Date().toISOString() });
  persist();
  recoveryStore.put(999, `action:${scope}`, { v: 1, id, at: Date.now(), state: 'confirmed', kind: 'main_message', endpoint: '/rora/main/messages/send', attempts: 1,
    ...(removing ? { removal: 'committed' } : {}), snapshot: { format: 'json', fields: { threadId: '991', text: 'zqxv-canary-hold restored' }, files: [] } }, 'action');
  return id;
};
window.fixtureDecide = release => {
  for (const held of state.held) {
    if (!release) continue;
    if (held.kind === 'edit') state.rows.find(r => r.id === '900').body = held.text;
    else state.rows.push({ id: crypto.randomUUID(), threadId: held.target.id, senderId: 999, body: held.text, meta: {}, createdAt: new Date().toISOString() });
  }
  state.held = []; persist();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = config.data instanceof FormData ? Object.fromEntries([...config.data].map(([k, v]) => [k, v instanceof File ? { name: v.name, size: v.size } : v]))
    : typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const id = config.headers?.get?.('Idempotency-Key');
  window.fixtureCalls.push({ method: config.method, url: config.url, body, params: config.params, id });
  const answer = (data, status = 200) => ({ status, data, config, headers: {} });
  const fail = (status, code, details = {}) => Promise.reject(new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null, { status, data: { code, ...details }, config, headers: {} }));
  if (config.method === 'get') {
    if (config.url === '/rora/main/held-text') {
      if (window.fixtureReadFailure) return fail(window.fixtureReadFailure, 'unavailable');
      const result = answer({ ok: true, nextCursor: null, items: structuredClone(state.held.filter(r => r.surface === config.params.surface)) });
      if (window.fixtureDelayRead) return new Promise(resolve => { window.fixtureFinishRead = () => resolve(result); });
      return result;
    }
    if (config.url.startsWith('/rora/main/actions/')) {
      if (window.fixtureReceiptFailure) return fail(503, 'unavailable');
      const receipt = state.receipts[config.url.split('/').at(-1)];
      if (receipt?.committed === false) return fail(422, 'content_refused', receipt);
      if (receipt?.committed === true) return fail(410, 'operation_committed_unavailable', receipt);
      return receipt ? answer({ ...receipt, ok: undefined, state: 'held', operationId: config.url.split('/').at(-1) }, 202) : fail(404, 'operation_not_found');
    }
    if (config.url === '/rora/main/messages/threads') return answer({ threads: ['991', '992'].map(threadId => ({ id: threadId,
      counterpart: { id: 998, name: `Fixture ${threadId}`, username: `peer-${threadId}` }, unreadCount: 0,
      lastMessage: state.rows.filter(r => r.threadId === threadId).at(-1) })) });
    if (/\/messages\/threads\/\d+$/.test(config.url)) return answer({ messages: config.params?.since ? [] : state.rows.filter(r => r.threadId === config.url.split('/').at(-1)), pagination: { hasMore: false, limit: 40 } });
    if (config.url.includes('/look-into')) return answer({ summaries: [] });
    if (config.url.endsWith('/contacts')) return answer({ contacts: [] });
    if (config.url.includes('/blocks/relation/')) return answer({ relation: null });
    if (config.url.endsWith('/metadata')) return answer({});
    if (config.url === '/rora/main/settings/blocks') return answer({ blocks: [] });
    throw Error(`Unexpected fixture GET: ${config.url}`);
  }
  if (/\/read$/.test(config.url)) return answer({ ok: true });
  if (/\/actions\/main_message\/[^/]+\/cancel$/.test(config.url)) return answer({ state: 'committed', result: state.receipts[config.url.split('/').at(-2)] });
  if (config.url === '/rora/main/messages/send' || config.method === 'patch' && config.url === '/rora/main/messages/900') {
    const finish = () => {
      if (window.fixtureMode.startsWith('fenced-')) {
        const sent = window.fixtureMode === 'fenced-sent';
        state.receipts[id] = { heldId: crypto.randomUUID(), state: sent ? 'released' : 'refused', committed: sent, reason: sent ? 'operation_committed' : null };
        if (sent) state.rows.push({ id: crypto.randomUUID(), threadId: String(body.threadId), senderId: 999, body: body.text, meta: {}, createdAt: new Date().toISOString() });
        persist(); return fail(500, 'INTERNAL_ERROR'); // Ordinary RMS11/ambiguous route failure; only GET decides it.
      }
      if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
      if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
      const isEdit = config.method === 'patch', text = body.body || body.text;
      if (window.fixtureMode === 'success') {
        const row = { id: isEdit ? '900' : crypto.randomUUID(), threadId: String(body.threadId), senderId: 999, body: text, meta: {}, createdAt: new Date().toISOString(), ...(isEdit ? { editedAt: new Date().toISOString() } : {}) };
        if (isEdit) state.rows[0] = row; else state.rows.push(row);
        persist(); return answer({ payload: row }, isEdit ? 200 : 201);
      }
      const identity = isEdit ? editIdentity : createIdentity(body.threadId);
      const held = { heldId: crypto.randomUUID(), ...identity, kind: isEdit ? 'edit' : 'create', text, state: 'held', createdAt: new Date().toISOString() };
      state.held.push(held);
      const receipt = { ok: true, held: true, code: 'content_held', heldId: held.heldId, kind: held.kind, ...identity, message: 'UNTRUSTED COPY', guidelinesPath: 'https://untrusted.invalid' };
      if (id) state.receipts[id] = receipt;
      persist();
      if (window.fixtureMode === 'lost') throw new axios.AxiosError('Fixture lost response', 'ERR_NETWORK', config);
      if (window.fixtureMode === 'malformed') return answer({ ...receipt, target: { type: 'main_thread', id: 'wrong' } }, 202);
      return answer(receipt, 202);
    };
    if (window.fixtureDelaySend) return new Promise(resolve => { window.fixtureFinishSend = () => resolve(finish()); });
    return finish();
  }
  throw Error(`Unexpected fixture request: ${config.method} ${config.url}`);
};
const self = { id: 999, username: 'fixture', name: 'Fixture' }, noop = () => {};
const root = createRoot(document.getElementById('root'));
root.render(<BrowserRouter><AuthContext.Provider value={{ user: self }}>
  <MainContext.Provider value={{ user: self, clearInboxFocusIntent: noop, setVerseSettingsOpen: noop, openProfileForUser: noop,
    openProfileByUsername: noop, pushInboxFocusIntent: noop, returnToPreviousMainPage: noop }}>
    <UserModerationProvider><div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh' }}><MessagesSection /></div><AppNoticeHost /></UserModerationProvider>
  </MainContext.Provider></AuthContext.Provider></BrowserRouter>);
