// Isolated real component, fake account and canary text only. No application import.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import cs6Contract from './platform-sweep-cs6-send-contract.json';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const MessagesSection = (await (location.search.includes('control=1')
  ? import('../../src/main/messages/MessagesSection.jsx?baseline=3ad374fb') : import('../../src/main/messages/MessagesSection.jsx'))).default;
nativeSessionBoundary.reset(999);
const threadId = '11111111-1111-4111-8111-111111111111', messageId = '33333333-3333-4333-8333-333333333333';
const state = JSON.parse(sessionStorage.getItem('lookinto-server') || 'null') || { held: [], rows: [
  { id: messageId, messageId, threadId, senderSubaccountId: 9001, text: 'Existing DM', createdAt: '2026-10-30T12:00:00Z', attachments: [] },
], channels: [{ id: messageId, channel_id: 601, sender_subaccount_id: 9001, sender: { profiledata: { displayName: 'Fixture' } }, content: 'Existing channel message', created_at: '2026-10-30T12:00:00Z' }] };
const persist = () => sessionStorage.setItem('lookinto-server', JSON.stringify(state));
if (new URLSearchParams(location.search).has('cs6')) {
  const examples = ['checking', 'awaitingReview', 'released', 'refused', 'refusedChildSafety', 'privateRefusal', 'peer', 'reply'];
  const id = index => `33333333-3333-4333-8333-${String(index + 1).padStart(12, '0')}`;
  state.rows = examples.map((kind, index) => ({ id: id(index), messageId: id(index), threadId,
    senderSubaccountId: kind === 'peer' ? 9002 : 9001, senderDisplayName: 'Fixture peer', text: `[sweep-test] ${kind} text`,
    createdAt: `2026-10-31T00:00:0${index}Z`,
    attachments: kind === 'reply' ? [] : [{ name: `${kind}.png`, type: 'image/png',
      url: `${location.origin}/tests/fixtures/${kind === 'checking' ? 'cs6-missing.png' : 'cs1-shape.svg'}` }],
    ...(kind === 'reply' ? { replyToMessageId: id(3) } : {}),
    ...(cs6Contract.examples[kind]?._moderation ? { _moderation: structuredClone(cs6Contract.examples[kind]._moderation) }
      : kind === 'privateRefusal' ? { _moderation: { ...cs6Contract.examples.refusedChildSafety._moderation, removalReasonCode: 'PRIVATE_REASON_NEVER_RENDER', admission: { state: 'refused', reasonCode: 'PRIVATE_REASON_NEVER_RENDER' } } } : {}),
  }));
  state.channels = state.rows.map((row, index) => ({ id: row.id, channel_id: 601, sender_subaccount_id: row.senderSubaccountId,
    sender: { profiledata: { displayName: 'Fixture peer' } }, content: row.text, created_at: row.createdAt, _moderation: row._moderation,
    attachments: index === 0 ? [{ id: '55555555-5555-4555-8555-555555555555', name: 'checking.png', mimeType: 'image/png' }] : row.attachments }));
  window.fixtureCs6 = { examples, ids: examples.map((_, index) => id(index)), contract: cs6Contract.version,
    refuse: () => { state.rows[1]._moderation = structuredClone(cs6Contract.examples.refused._moderation); state.channels[1]._moderation = structuredClone(cs6Contract.examples.refused._moderation); },
  };
}
window.fixtureState = state; window.fixtureCalls = []; window.fixtureMode = 'held';
window.fixtureStore = recoveryStore;
window.fixtureRevoked = [];
const revoke = URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL = url => { window.fixtureRevoked.push(url); revoke(url); };
window.fixtureResetAccount = () => nativeSessionBoundary.reset(998);
const caps = { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: true };
const summaries = [
  { verseKey: 'aesthetic_club', verseId: 81, verseName: 'Fixture DM', isPredefined: false, subaccountId: 9001, capabilities: caps,
    targets: [{ targetId: threadId, threadId, surfaceKind: 'direct_message', title: 'Fixture peer', selfSubaccountId: 9001,
      otherParties: [{ subaccountId: 9002, displayName: 'Fixture peer' }], capabilities: caps }] },
  { verseKey: 'aesthetic_club', verseId: 82, verseName: 'Fixture Hub', isPredefined: false, subaccountId: 9001, recipeKey: 'channel_hub',
    communicationModel: { medium: 'channel', adapterId: 'channel_hub.channel.v1' }, capabilities: caps,
    targets: [{ targetId: 'channel:601', surfaceKind: 'channel', title: 'general', roomId: 501, channelId: 601, channelKey: 'general', selfSubaccountId: 9001, capabilities: caps }] },
];
window.fixtureDecide = release => {
  for (const item of state.held) if (release) {
    if (item.surface === 'verse_dm') {
      if (item.kind === 'edit') state.rows[0].text = item.text;
      else state.rows.push({ ...state.rows[0], id: crypto.randomUUID(), messageId: crypto.randomUUID(), text: item.text });
    } else if (item.kind === 'edit') state.channels[0].content = item.text;
    else state.channels.push({ ...state.channels[0], id: crypto.randomUUID(), content: item.text });
  }
  state.held = []; persist();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = config.data instanceof FormData ? Object.fromEntries([...config.data].map(([key, value]) => [key, value instanceof File ? { name: value.name, size: value.size } : value]))
    : typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, params: config.params });
  const answer = (data, status = 200) => ({ status, data, config, headers: {} });
  const fail = (status, code, extra = {}) => Promise.reject(new axios.AxiosError('Fixture failure', 'ERR_BAD_RESPONSE', config, null, { status, data: { code, message: 'UNTRUSTED COPY', guidelinesPath: 'https://untrusted.invalid', ...extra }, config, headers: {} }));
  if (config.method === 'get') {
    if (config.url.includes('/channel-hub/messages/') && config.url.endsWith('/access')) return fail(404, 'not_found');
    if (config.url === '/rora/main/held-text') {
      if (window.fixtureReadFailure) return fail(window.fixtureReadFailure, 'unavailable');
      const items = structuredClone(state.held.filter(row => row.surface === config.params.surface));
      const result = answer({ ok: true, items, nextCursor: null });
      if (window.fixtureDelayRead) return new Promise(resolve => { window.fixtureFinishRead = () => resolve(result); });
      return result;
    }
    if (config.url === '/rora/main/messages/look-into') return answer({ summaries });
    if (config.url === '/rora/main/messages/look-into/thread') return answer({ messages: state.rows, selfSubaccountId: 9001, pagination: { hasMore: false } });
    if (config.url === '/verses/chat/messages') return answer({ messages: state.channels });
    if (config.url === '/rora/main/messages/threads') return answer({ threads: [] });
    if (config.url.endsWith('/contacts')) return answer({ contacts: [] });
    if (config.url.endsWith('/metadata')) return answer({});
    if (config.url.endsWith('/settings/blocks')) return answer({ blocks: [] });
    if (config.url.includes('/blocks/relation/')) return answer({ relation: null });
    if (config.url.includes('/attachment-access')) return answer({ attachments: [] });
    throw Error(`Unexpected fixture GET ${config.url}`);
  }
  if (config.url.endsWith('/read') || config.url.endsWith('/usage/heartbeat')) return answer({ ok: true });
  if (config.url.includes('/look-into/operations/') && config.url.endsWith('/status')) {
    const operationId = config.url.split('/').at(-2);
    return answer(window.fixtureNativeCommitted ? { state: 'committed', operationId, resultId: messageId, createdAt: '2026-10-31T00:00:00Z', refreshThread: true }
      : { state: 'absent', operationId, reconciliationRequired: true });
  }
  if (config.url.includes('/uploads/') && config.url.endsWith('/status')) return answer({ state: 'absent' });
  if (config.url.includes('/uploads/') || config.url.endsWith('/channel-hub/attachments/stage')) {
    const finish = () => window.fixtureMode === 'unknown' ? fail(503, 'upload_processing_unavailable')
      : fail(400, window.fixtureFileCode || 'file_too_large_to_check', window.fixtureBodyLimit ? { reason: 'request_body_too_large' }
        : window.fixtureFileDefinite ? { definite: true, operation: { state: 'not_committed' } } : {});
    if (window.fixtureDelaySend) return new Promise((resolve, reject) => { window.fixtureFinishSend = () => Promise.resolve(finish()).then(resolve, reject); });
    return finish();
  }
  const direct = config.url === '/rora/main/messages/look-into/send';
  const hub = config.url.endsWith('/channel-hub/messages/send');
  const edit = config.method === 'patch';
  if (direct || hub || edit) {
    const finish = () => {
      if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
      if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
      const channel = hub || config.url.includes('/chat/');
      const text = direct ? body.text : hub ? body.body : body.content;
      if (window.fixtureMode === 'success') {
        if (edit) { if (channel) state.channels[0].content = text; else state.rows[0].text = text; persist(); return answer({ ok: true }); }
        if (direct) { const row = { ...state.rows[0], id: crypto.randomUUID(), messageId: crypto.randomUUID(), text }; state.rows.push(row); persist(); return answer({ success: true, message: row }, 201); }
      }
      const target = { type: edit ? (channel ? 'verse_chat_message' : 'verse_dm_message') : (channel ? 'verse_channel' : 'verse_dm_thread'), id: edit ? messageId : channel ? '601' : threadId };
      const context = { verseId: channel ? '82' : '81', ...(channel ? { roomId: '501', channelId: '601' } : { threadId }),
        ...(edit ? { verseType: 'aesthetic_club', messageId, ...(channel ? { channelKey: 'general' } : {}) } : channel ? {} : { verseKey: 'aesthetic_club' }),
        ...(body.replyToMessageId ? { replyToMessageId: body.replyToMessageId } : {}) };
      const item = { heldId: crypto.randomUUID(), surface: channel ? 'verse_chat' : 'verse_dm', target, context, kind: edit ? 'edit' : 'create', text, state: 'held', committed: null,
        ...(hub ? { operation: { scope: 'channel_hub:82', id: body.actionKey } } : {}), createdAt: new Date().toISOString() };
      state.held.push(item); persist();
      if (window.fixtureMode === 'lost') throw new axios.AxiosError('Lost response', 'ERR_NETWORK', config);
      return answer({ ...item, ...(window.fixtureMode === 'malformed' ? { context: { ...context, verseId: '99' } } : {}), ok: true, held: true, code: 'content_held', message: 'UNTRUSTED COPY', guidelinesPath: 'https://untrusted.invalid' }, 202);
    };
    if (window.fixtureDelaySend) return new Promise(resolve => { window.fixtureFinishSend = () => resolve(finish()); });
    return finish();
  }
  throw Error(`Unexpected fixture write ${config.method} ${config.url}`);
};
const self = { id: 999, username: 'fixture', name: 'Fixture' }, noop = () => {};
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: self }}>
  <MainContext.Provider value={{ user: self, clearInboxFocusIntent: noop, setVerseSettingsOpen: noop, openProfileForUser: noop, openProfileByUsername: noop,
    pushInboxFocusIntent: noop, returnToPreviousMainPage: noop }}><UserModerationProvider>
    <div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh' }}><MessagesSection /></div><AppNoticeHost />
  </UserModerationProvider></MainContext.Provider></AuthContext.Provider></BrowserRouter>);
