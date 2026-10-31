// CS-6 inventory proof: actual client, isolated HTTP doubles, no production import.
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
const state = JSON.parse(sessionStorage.getItem('cs6-server') || 'null') || { rows: [], stages: {}, receipts: {} };
const save = () => sessionStorage.setItem('cs6-server', JSON.stringify(state));
window.fixtureState = state;
window.fixtureCalls = [];
window.fixtureActions = () => recoveryStore.entries(999, 'action:');
window.fixtureMode = 'stored';
window.fixtureVerdict = verdict => {
  for (const row of state.rows) row._moderation.admission = { state: verdict, since: '2026-10-30T00:00:00Z' };
  save();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = config.data instanceof FormData ? Object.fromEntries([...config.data].map(([k, v]) => [k, v instanceof File ? { name: v.name, size: v.size } : v]))
    : typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const id = config.headers?.get?.('Idempotency-Key');
  window.fixtureCalls.push({ method: config.method, url: config.url, body, id, at: performance.now() });
  const answer = (data, status = 200) => ({ status, data: structuredClone(data), config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null, { status, data: { code }, config, headers: {} }));
  if (config.method === 'get') {
    if (config.url === '/rora/main/held-text') return answer({ ok: true, items: [], nextCursor: null });
    if (config.url === '/rora/main/calls/active') return answer({ call: null });
    if (config.url === '/rora/main/messages/threads') return answer({ threads: [{ id: '991', counterpart: { id: 998, name: 'Fixture peer', username: 'peer' }, unreadCount: 0, lastMessage: state.rows.at(-1) }] });
    if (config.url === '/rora/main/messages/threads/991') return answer({ messages: state.rows, pagination: { hasMore: false } });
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
        if (window.fixtureMode === 'refused') { try { await fail(400, 'file_too_large_to_check'); } catch (error) { reject(error); } return; }
        state.stages[config.url] = { state: 'stored', attachment: { slot: Number(config.url.split('/').at(-1)), source: JSON.parse(body.source) }, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
        save(); resolve(answer(state.stages[config.url], 201));
      };
    });
  }
  if (config.url === '/rora/main/messages/send-staged') {
    return new Promise(resolve => {
      window.fixtureFinishSend = () => {
        const row = { id: '9901', threadId: '991', senderId: 999, body: body.text, createdAt: new Date().toISOString(),
          meta: { attachments: [{ name: 'shape.png', type: 'image/png', url: `${location.origin}/tests/fixtures/cs1-shape.svg` }] },
          _moderation: { admission: { state: 'checking', since: '2026-10-30T00:00:00Z' } } };
        state.rows.push(row); state.receipts[id] = { payload: row }; save(); resolve(answer({ payload: row }, 201));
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
