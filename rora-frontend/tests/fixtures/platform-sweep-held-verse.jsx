/* eslint-disable react-refresh/only-export-components -- Standalone local fixture entry. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { VerseContext } from '../../src/verseContext.js';
import { AuthContext } from '../../src/authContext.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { AestheticPhoneChatDetail } from '../../src/verses/aestheticPhone/AestheticPhoneMessages.jsx';
import ChatBlock from '../../src/blocks/features/chatBlock.jsx';
import cs6Contract from './platform-sweep-cs6-send-contract.json';
import '../../src/index.css';
import '../../src/verse.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
import '../../src/components/threadActions/threadActions.css';

if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
nativeSessionBoundary.reset(999);
const kind = new URLSearchParams(location.search).get('kind') || 'dm';
const desktop = new URLSearchParams(location.search).get('ui') === 'desktop';
const cs6 = new URLSearchParams(location.search).has('cs6');
window.fixtureStore = recoveryStore;
window.fixtureFileCode = 'file_too_large_to_check';
window.fixtureRevoked = [];
const revoke = URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL = url => { window.fixtureRevoked.push(url); revoke(url); };
window.fixtureCalls = []; window.fixtureMode = 'held';
window.fixtureHeld = JSON.parse(sessionStorage.getItem('verse-held') || '[]');
const save = () => sessionStorage.setItem('verse-held', JSON.stringify(window.fixtureHeld));
const row = { id: '997', content: 'Existing fixture message', sender_subaccount_id: 998, created_at: '2026-10-29T12:00:00Z', profiledata: { name: 'Fixture sender' } };
window.fixtureRows = [row];
if (cs6) {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=';
  const states = ['checking', 'awaitingReview', 'released', 'refused', 'refusedChildSafety', 'private', 'normal'];
  window.fixtureRows = states.map((state, index) => ({ ...row, id: String(900 + index), content: `[sweep-test] ${state} caption`,
    _moderation: structuredClone(cs6Contract.examples[state]?._moderation || null),
    attachments: [{ name: `${state}.png`, type: 'image/png', url: index === 0 ? '/cs6-missing.png' : image }],
    ...(state === 'private' ? { _moderation: { viewerVisibility: 'removed_notice', removalReasonCode: 'PRIVATE_REASON_NEVER_RENDER', admission: { state: 'refused', reasonCode: 'PRIVATE_REASON_NEVER_RENDER' } } } : {}),
  }));
  window.fixtureRows.push({ ...row, id: '908', content: '[sweep-test] reply body', replyToId: '901' });
  window.fixtureCs6 = { contract: cs6Contract.version,
    refuse: () => { window.fixtureRows[1]._moderation = structuredClone(cs6Contract.examples.refused._moderation); },
    release: () => { window.fixtureRows[0]._moderation = structuredClone(cs6Contract.examples.released._moderation); window.fixtureRows[0].attachments[0].url = image; },
    refresh: () => document.dispatchEvent(new Event('visibilitychange')),
  };
}
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const requestAccount = nativeSessionBoundary.account();
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data instanceof FormData ? Object.fromEntries(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, params: config.params });
  const answer = (data, status = 200) => ({ status, data, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null, { status, data: { code }, config, headers: {} }));
  if (config.url === '/rora/main/held-text') {
    if (window.fixtureReadFailure) return fail(window.fixtureReadFailure, 'unavailable');
    const result = answer({ ok: true, nextCursor: null, items: structuredClone(window.fixtureHeld.filter(item => item.fixtureOwner === requestAccount)) });
    if (window.fixtureDelayRead) return new Promise(resolve => { window.fixtureFinishRead = () => resolve(result); });
    return result;
  }
  if (config.method === 'get' && /\/(dm|chat)\/messages$/.test(config.url)) return answer({ messages: window.fixtureRows, thread: { other: { id: 996, profiledata: { name: 'Fixture peer' } } } });
  if (config.url.endsWith('/read') || config.url.endsWith('/heartbeat')) return answer({ ok: true });
  if (config.method === 'patch' || config.url === '/verses/dm/message' || config.url === '/verses/chat/send') {
    const finish = () => {
      if (window.fixtureMode === 'file-refused') return Promise.reject(new axios.AxiosError('Transport detail', 'ERR_BAD_RESPONSE', config, null, {
        status: window.fixtureStatus || 400, data: { code: window.fixtureFileCode, reason: window.fixtureReason, error: 'Provider detail must stay hidden' }, config, headers: {},
      }));
      if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
      if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
      if (window.fixtureMode === 'network') throw new axios.AxiosError('Fixture lost response', 'ERR_NETWORK', config);
      if (window.fixtureMode === 'success') {
        const message = { ...row, id: config.method === 'patch' ? '997' : '995', content: body.content };
        if (config.method === 'patch') window.fixtureRows[0] = message; else window.fixtureRows.push(message);
        return answer({ ok: true, message }, config.method === 'patch' ? 200 : 201);
      }
      const edit = config.method === 'patch';
      const context = { verseType: body.verseType, verseId: String(body.verseId),
        ...(kind === 'dm' ? { threadId: String(body.threadId) } : { channelKey: body.channelKey, roomId: String(body.room_id) }),
        ...(body.channel_id ? { channelId: String(body.channel_id) } : {}),
        ...(edit ? { messageId: '997' } : {}) };
      const target = edit ? { type: kind === 'dm' ? 'verse_dm_message' : 'verse_chat_message', id: '997' }
        : { type: kind === 'dm' ? 'verse_dm_thread' : 'verse_channel', id: kind === 'dm' ? String(body.threadId) : String(body.channel_id ?? body.channelKey) };
      const held = { heldId: crypto.randomUUID(), surface: kind === 'dm' ? 'verse_dm' : 'verse_chat', target, context,
        kind: edit ? 'edit' : 'create', text: body.content, state: 'held', createdAt: new Date().toISOString(), fixtureOwner: requestAccount };
      const receipt = { ok: true, held: true, code: 'content_held', ...held, guidelinesPath: 'https://untrusted.invalid', message: 'UNTRUSTED COPY' };
      if (window.fixtureMode === 'malformed') return answer({ ...receipt, context: { ...context, verseId: '9988' } }, 202);
      if (window.fixtureMode === 'unknown') return answer({ ok: true }, 202);
      window.fixtureHeld.push(held); save(); return answer(receipt, 202);
    };
    if (window.fixtureDelaySend) return new Promise(resolve => { window.fixtureFinishSend = () => resolve(finish()); });
    return finish();
  }
  throw Error(`Unexpected fixture request ${config.method} ${config.url}`);
};
window.fixtureDecide = released => {
  if (released) for (const held of window.fixtureHeld) {
    if (held.kind === 'edit') window.fixtureRows[0] = { ...row, content: held.text };
    else window.fixtureRows.push({ ...row, id: '995', content: held.text });
  }
  window.fixtureHeld = []; save();
};
function App() {
  const [thread, setThread] = useState(new URLSearchParams(location.search).has('nativeRecovery') ? '11111111-1111-4111-8111-111111111111' : '991'); const [account, setAccount] = useState(999);
  const [open, setOpen] = useState(true); window.fixtureSetOpen = setOpen;
  window.fixtureThread = setThread;
  window.fixtureAccount = () => { nativeSessionBoundary.reset(994); setAccount(994); };
  const runtime = { userId: account, subaccountId: 998, subaccount: { profiledata: { name: 'Fixture sender' } } };
  return <MemoryRouter><AuthContext.Provider value={{ user: { id: account } }}><VerseContext.Provider value={{ emitIntent() {}, verseRuntime: runtime, currentUserRole: 'member' }}>
    <div className={desktop ? 'verse-surface' : 'rora-verse-runtime is-phone'} data-theme="dark" data-archetype="aesthetic"><div className={desktop ? undefined : 'av-phone-shell'} style={desktop ? {height:'100%'} : undefined}>
      {!open ? <button onClick={() => setOpen(true)}>Fixture reopen</button> : desktop
        ? <ChatBlock verseId={9999} data={{kind,verseType:'aesthetic',threadId:thread,room:{id:992,name:'main'},channelId:990}} behavior={{autoFetch:true,pollMs:cs6 || new URLSearchParams(location.search).has('nativeRecovery') ? 250 : 600000,heartbeatMs:600000,maxAttachments:2}}/>
        : <AestheticPhoneChatDetail kind={kind} verseType="aesthetic" verseId={9999} room={{ id: 992, name: 'main' }}
          thread={{ threadId: thread }} runtime={runtime} onBack={() => {}} enableAttachments enableGroupManage={false} />}
    </div></div>
  </VerseContext.Provider></AuthContext.Provider></MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<App />);
