/* eslint-disable react-refresh/only-export-components -- Local actual-component fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { mapChatRuntimeToStage } from '../../src/blocks/features/channel-hub/runtime/stageAdapter.js';
import useChannelFailureRecovery from '../../src/blocks/features/channel-hub/runtime/send/useChannelFailureRecovery.jsx';
import SwitchboardStage from '../../src/blocks/features/channel-hub/switchboard/SwitchboardStage.jsx';
import contract from './platform-sweep-cs6-send-contract.json';
import '../../src/index.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.tokens.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.shell.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.stage.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.states.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const target = { verseId: 9999, roomId: 88, channelId: 77 };
const canvas = document.createElement('canvas'); canvas.width = 8; canvas.height = 8;
canvas.getContext('2d').fillRect(2, 2, 4, 4);
const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
const file = new File([blob], 'shape.png', { type: 'image/png' });
window.fixtureFile = { name: file.name, mimeType: file.type, base64: canvas.toDataURL().split(',')[1] };
const nativeClick = HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click = function () { if (!this.dataset.channelScanRetryPicker) nativeClick.call(this); };
let mode = '', current, calls = [], epoch = 0, releaseSend, held;
const fresh = () => ({ id: id(1), sender_subaccount_id: 998, room_id: 88, channel_id: 77, content: '[sweep-test] original', created_at: '2026-10-31T10:00:00Z',
  reply_to_message_id: id(8), ...contract.examples.failed,
  attachments: [{ id: id(101), name: file.name, mediaClass: 'image', mimeType: file.type, sizeBytes: file.size, access: { available: true } }] });
const fail = (status, code) => { throw new axios.AxiosError('Fixture only', 'ERR_BAD_RESPONSE', {}, null, { status, data: { code } }); };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const path = config.url, data = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  calls.push({ method: config.method, path, data: data instanceof FormData ? { actionKey: data.get('actionKey'), ordinal: data.get('ordinal') } : data, params: config.params });
  if (path.endsWith('/operation')) { if (mode === 'unknown') return fail(503, 'unavailable');
    if (held) return { status: 200, data: { ok: true, item: held } }; return fail(404, 'held_operation_not_found'); }
  if (config.method === 'get' && path === '/verses/chat/messages') {
    if (mode === 'denied') return fail(403, 'forbidden');
    return { status: 200, data: { messages: current ? [current] : [], routing: { room_id: 88, channel_id: 77 }, hasMore: false, nextCursor: null } };
  }
  if (path.endsWith('/stage')) {
    if (mode === 'refusal') return fail(400, 'file_too_large_to_check');
    return { status: 200, data: { version: 1, stageId: id(3), actionKey: data.get('actionKey'), target, ordinal: 0,
      attachment: { name: file.name, mimeType: file.type, sizeBytes: file.size, mediaClass: 'image' }, status: 'verified', expiresAt: '2026-11-01T00:00:00Z', replayed: false } };
  }
  if (path.endsWith('/send')) {
    if (mode === 'held') {
      held = { heldId: id(4), surface: 'verse_chat', kind: 'create', state: 'held', committed: null, text: data.body,
        target: { type: 'verse_channel', id: '77' }, context: { verseId: '9999', roomId: '88', channelId: '77', replyToMessageId: id(8) },
        operation: { scope: 'channel_hub:9999', id: data.actionKey }, createdAt: '2026-10-31T10:00:00Z' };
      return { status: 202, data: { ...held, ok: true, held: true, code: 'content_held' } };
    }
    if (mode === 'late') await new Promise(resolve => { releaseSend = resolve; });
    if (mode === 'sendLost') return fail(0, 'lost');
    return { status: 200, data: { version: 1, actionKey: data.actionKey, target, messageId: id(2), status: 'created', replayed: false, retryable: false, createdAt: '2026-10-31T10:10:00Z' } };
  }
  if (config.method === 'delete' && path === `/verses/chat/messages/${id(1)}`) {
    if (mode === 'deleteLost') return fail(0, 'lost');
    if (mode === 'delete404') { current = null; return fail(404, 'missing'); }
    current = null; return { status: 200, data: { ok: true, deleted: true, messageId: id(1) } };
  }
  throw Error(`Unexpected fixture request: ${config.method} ${path}`);
};
function App() {
  const [messages, setMessages] = useState(current ? [structuredClone(current)] : []);
  const [channel, setChannel] = useState(77), [draft, setDraft] = useState('[sweep-test] newer draft');
  const refresh = () => setMessages(current ? [structuredClone(current)] : []);
  const failure = useChannelFailureRecovery({ enabled: channel === 77, account: 999, ...target, channelId: channel, self: 998, refresh });
  const stage = mapChatRuntimeToStage({ sourceKey: '9999:88:77', status: 'ready', messages: messages.map(row => ({ ...row, createdAt: row.created_at,
    senderSubAccId: row.sender_subaccount_id, displayName: 'Fixture self' })) }, { ...target, actorSubaccountId: 998 });
  window.fixtureHubRetry.view = { refresh, navigate: () => setChannel(78), draft };
  return <MemoryRouter><div className="sbw" data-fixture-epoch={epoch} style={{ maxWidth: 900, height: '94vh', padding: 12, margin: 'auto', background: '#1b1917', color: '#f2eae0' }}>
    <input aria-label="Unrelated composer draft" value={draft} onChange={event => setDraft(event.target.value)} />
    {channel === 77 ? <SwitchboardStage view="channel" stage={stage} identity={{ name: 'Fixture channel', kind: 'text', postingState: 'enabled' }}
      messageActions={{ failureControls: failure.controls, recoveryRows: failure.recoveryRows }} /> : <p>Other channel</p>}
  </div></MemoryRouter>;
}
const root = createRoot(document.getElementById('root'));
window.fixtureHubRetry = {
  calls: () => calls, rows: () => recoveryStore.entries(999, 'channel-media-retry:'),
  setMode: value => { mode = value; }, release: () => releaseSend?.(),
  decide: () => { held = { ...held, state: 'released', committed: true }; },
  changeSource: state => { current._moderation = { admission: { state } }; },
  reset: (next = '', keep = false) => {
    mode = next; current = fresh(); if (!keep) { localStorage.clear(); calls = []; held = null; } nativeSessionBoundary.reset(999);
    window.fixtureEpoch = ++epoch; root.render(<App key={epoch} />);
  },
};
window.fixtureHubRetry.reset();
