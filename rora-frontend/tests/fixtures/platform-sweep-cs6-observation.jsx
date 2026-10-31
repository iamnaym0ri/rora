// CS-6 sender contract proof: actual client, isolated HTTP doubles, no production import.
import React from 'react';
import sendContract from './platform-sweep-cs6-send-contract.json';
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
// CLI automation stays in the isolated document; native picker gestures are
// not certified here. The real onchange handler consumes generated files.
const clickInput = HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click = function (...args) {
  if (this.dataset.scanRetryPicker) return;
  return clickInput.apply(this, args);
};
const state = JSON.parse(sessionStorage.getItem('cs6-server') || 'null') || { rows: [], stages: {}, receipts: {} };
const save = () => sessionStorage.setItem('cs6-server', JSON.stringify(state));
window.fixtureState = state;
window.fixtureCalls = [];
window.fixtureActions = () => recoveryStore.entries(999, 'action:');
window.fixtureMode = 'stored';
window.fixtureRetire = () => nativeSessionBoundary.reset(998);
window.fixtureVerdict = verdict => {
  const name = verdict === 'awaiting_review' ? 'awaitingReview' : verdict;
  for (const row of state.rows) row._moderation = structuredClone(sendContract.examples[name]._moderation);
  save();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = config.data instanceof FormData ? Object.fromEntries([...config.data].map(([k, v]) => [k, v instanceof File ? { name: v.name, size: v.size } : v]))
    : typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const id = config.headers?.get?.('Idempotency-Key');
  window.fixtureCalls.push({ method: config.method, url: config.url, body, id, params: config.params, at: performance.now() });
  const answer = (data, status = 200) => ({ status, data: structuredClone(data), config, headers: {} });
  const fail = (status, code, extra = {}) => Promise.reject(new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null, { status, data: { code, ...extra }, config, headers: {} }));
  if (config.method === 'delete') {
    if (window.fixtureDeleteFails) return fail(503, 'temporarily_unavailable');
    state.rows = state.rows.filter(row => String(row.id) !== config.url.split('/').at(-1)); save();
    return answer({ ok: true });
  }
  if (config.method === 'get') {
    if (config.url === '/rora/main/held-text') return answer({ ok: true, items: state.holds || [], nextCursor: null });
    if (config.url === '/rora/main/calls/active') return answer({ call: null });
    if (config.url === '/rora/main/messages/threads') return answer({ threads: [{ id: '991', counterpart: { id: 998, name: 'Fixture peer', username: 'peer' }, unreadCount: 0, lastMessage: state.rows.at(-1) }] });
    if (config.url === '/rora/main/messages/threads/991') {
      if (config.params?.limit === 200 && window.fixtureRetryHistory) {
        if (window.fixtureRetryHistory === 'denied') return fail(403, 'not_allowed');
        if (!config.params.before) return answer({ messages: [], pagination: { hasMore: true, nextBefore: 'history-fixture-page-2' } });
        if (window.fixtureRetryHistory === 'retired') { nativeSessionBoundary.reset(998); return answer({ messages: state.rows }); }
        if (window.fixtureRetryHistory === 'missing') return answer({ messages: [] });
        const rows = structuredClone(state.rows);
        if (window.fixtureRetryHistory === 'released') for (const row of rows) row._moderation = structuredClone(sendContract.examples.released._moderation);
        return answer({ messages: rows, pagination: { hasMore: false } });
      }
      return answer({ messages: state.rows, pagination: { hasMore: false, nextSince: 'fixture-delivery-cursor' } });
    }
    if (config.url.includes('/actions/main_message/')) {
      const receipt = state.receipts[config.url.split('/').at(-1)];
      return receipt ? answer({ state: 'committed', result: receipt }) : fail(404, 'operation_not_found');
    }
    if (config.url.includes('/look-into')) return answer({ summaries: [] });
    if (config.url.endsWith('/contacts')) return answer({ contacts: [] });
    if (config.url.includes('/blocks/relation/')) return answer({ relation: null });
    if (config.url.endsWith('/metadata')) return answer({});
    if (config.url.endsWith('/settings/blocks')) return answer({ blocks: [] });
    throw Error(`Unexpected fixture GET ${config.url}`);
  }
  if (config.url.endsWith('/read')) return answer({ ok: true });
  if (config.url === '/rora/main/usage/heartbeat') return answer({ ok: true, recorded: false, limit: null });
  if (config.url.includes('/uploads/') && config.url.endsWith('/status')) return answer(state.stages[config.url.slice(0, -7)] || { state: 'absent' });
  if (config.url.includes('/uploads/')) {
    return new Promise((resolve, reject) => {
      window.fixtureFinishStage = async () => {
        window.fixtureFinishStage = null;
        if (['refused', 'l1'].includes(window.fixtureMode)) { try { await fail(400, window.fixtureMode === 'l1' ? 'invalid_media_bytes' : 'file_too_large_to_check', window.fixtureMode === 'l1' ? { definite: true, operation: { state: 'not_committed' } } : {}); } catch (error) { reject(error); } return; }
        state.stages[config.url] = { state: 'stored', attachment: { slot: Number(config.url.split('/').at(-1)), source: JSON.parse(body.source) }, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
        save(); resolve(answer(state.stages[config.url], 201));
      };
    });
  }
  if (config.url === '/rora/main/messages/send-staged') {
    return new Promise((resolve, reject) => {
      window.fixtureFinishSend = () => {
        window.fixtureFinishSend = null;
        if (window.fixtureTextHold) {
          const hold = { ok: true, code: 'content_held', held: true, heldId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            surface: 'main_dm', target: { type: 'main_thread', id: '991' }, context: { threadId: '991' },
            kind: 'create', state: 'held', text: body.text, createdAt: new Date().toISOString() };
          state.holds = [hold]; state.receipts[id] = hold; save(); resolve(answer(hold, 202)); return;
        }
        const row = { id: String(9901 + Object.keys(state.receipts).length), threadId: '991', senderId: 999, body: body.text, createdAt: new Date().toISOString(),
          meta: { attachments: [{ name: 'shape.png', type: 'image/png', url: `${location.origin}/tests/fixtures/cs1-shape.svg` }] },
          _moderation: structuredClone(sendContract.examples.checking._moderation) };
        state.rows.push(row); state.receipts[id] = { payload: row }; save(); if (window.fixtureLoseReply) reject(new axios.AxiosError('Fixture dropped reply', 'ERR_NETWORK', config)); else resolve(answer({ payload: row }, 201));
      };
    });
  }
  throw Error(`Unexpected fixture request ${config.method} ${config.url}`);
};
const self = { id: 999, username: 'fixture', name: 'Fixture' }, noop = () => {};
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: self }}>
  <MainContext.Provider value={{ user: self, clearInboxFocusIntent: noop, setVerseSettingsOpen: noop, openProfileForUser: noop,
    openProfileByUsername: noop, pushInboxFocusIntent: noop, returnToPreviousMainPage: noop }}>
    <UserModerationProvider><div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh' }}><MessagesSection /></div><AppNoticeHost />
    </UserModerationProvider></MainContext.Provider></AuthContext.Provider></BrowserRouter>);
