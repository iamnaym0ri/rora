/* eslint-disable react-refresh/only-export-components -- Isolated actual-component fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { createReliableSendTransport } from '../../src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js';
import { createReliableSendController } from '../../src/blocks/features/channel-hub/runtime/send/reliableSendController.js';
import { createReliableSendTransport as baselineTransport } from '../../src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js?sweep-hub-baseline';
import { createReliableSendController as baselineController } from '../../src/blocks/features/channel-hub/runtime/send/reliableSendController.js?sweep-hub-baseline';
import { createComposerSession } from '../../src/blocks/features/channel-hub/runtime/send/composerSession.js';
import { createBrowserHubRecovery } from '../../src/blocks/features/channel-hub/runtime/send/browserHubRecovery.js';
import { useReliableComposer } from '../../src/blocks/features/channel-hub/runtime/send/useReliableComposer.js';
import { hubReviewScope, hubReviewOperation } from '../../src/blocks/features/channel-hub/runtime/send/hubHeldReview.js';
import SwitchboardComposerFrame from '../../src/blocks/features/channel-hub/switchboard/SwitchboardComposerFrame.jsx';
import '../../src/index.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.tokens.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.shell.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.stage.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.states.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const query = new URLSearchParams(location.search), baseline = query.has('baseline');
if (query.has('fresh')) { localStorage.clear(); sessionStorage.clear(); }
nativeSessionBoundary.reset(999);
window.fixtureMode = 'held'; window.fixtureCalls = [];
window.fixtureItems = JSON.parse(sessionStorage.getItem('hub-review-items') || '[]');
const save = () => sessionStorage.setItem('hub-review-items', JSON.stringify(window.fixtureItems));
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, params: config.params, body, csrf: Boolean(config.headers?.get?.('X-CSRF-Token')), credentials: config.withCredentials });
  const answer = (data, status = 200) => ({ status, data, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture failure', 'ERR_BAD_RESPONSE', config, null, { status, data: { code, guidelinesPath: 'https://untrusted.invalid' }, config, headers: {} }));
  if (config.method === 'get') {
    if (window.fixtureMode === 'read-failure') return fail(503, 'held_text_unavailable');
    if (config.url.endsWith('/operation')) {
      const item = window.fixtureItems.find(item => item.operation.id === config.params.operationId);
      if (!item) return fail(404, 'held_operation_not_found');
      return answer({ ok: true, item });
    }
    const params = config.params;
    const items = window.fixtureItems.filter(item => item.state === 'held' && item.context.verseId === params.verseId && item.context.channelId === params.channelId && item.context.roomId === params.roomId);
    const first = !params.cursor;
    return answer({ ok: true, items: items.slice(first ? 0 : 1, first ? 1 : undefined), nextCursor: first && items.length > 1 ? 'second-page' : null });
  }
  if (config.url.endsWith('/withdraw')) {
    if (window.fixtureMode === 'withdraw-failure') return fail(503, 'held_text_unavailable');
    const item = window.fixtureItems.find(item => config.url.includes(item.heldId));
    item.state = window.fixtureMode === 'committed-race' ? 'released' : 'cancelled'; item.committed = item.state === 'released'; save();
    return answer({ ok: true, heldId: item.heldId, operationId: item.operation.id, state: item.committed ? 'committed' : 'cancelled' });
  }
  if (config.url.endsWith('/send')) {
    if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
    if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
    if (window.fixtureMode === 'success') return answer({ version: 1, actionKey: body.actionKey, target: body.target, status: 'created', messageId: crypto.randomUUID(), createdAt: new Date().toISOString(), replayed: false, retryable: false });
    const item = { heldId: crypto.randomUUID(), ...hubReviewScope(body.target), operation: hubReviewOperation(body), operationId: body.actionKey,
      kind: 'create', state: 'held', committed: null, text: body.body, createdAt: new Date().toISOString() };
    window.fixtureItems.push(item); save();
    if (window.fixtureMode === 'lost') return fail(0, 'timeout');
    return answer({ ok: true, held: true, code: 'content_held', ...item }, 202);
  }
  throw Error('Unexpected fixture request');
};
const createSession = () => createComposerSession({
  transport: (baseline ? baselineTransport : createReliableSendTransport)({ client: axios }),
  createController: baseline ? baselineController : createReliableSendController, ...createBrowserHubRecovery(),
});
window.fixtureDecide = state => { window.fixtureItems.forEach(item => { item.state = state; item.committed = state === 'released' ? true : state === 'unresolved' ? null : false; }); save(); };
function App() {
  const [channelId, setChannel] = useState(77);
  const { composer, actions } = useReliableComposer({ accountId: 999, verseId: 9999, roomId: 88, channelId, canWrite: true, createSession });
  window.fixtureComposer = composer; window.fixtureChannel = setChannel;
  return <MemoryRouter><main className="sbw" style={{ maxWidth: 430, padding: 16, margin: 'auto', background: '#1b1917', color: '#f2eae0', '--sbw-text': '#f2eae0', '--sbw-text-dim': '#c5bdb4', '--sbw-sunken': '#24201c', '--sbw-line': '#756b61', '--sbw-r-sm': '8px' }}>
    <h1>Channel Hub fixture</h1><p>Channel {channelId}; isolated synthetic account.</p>
    <SwitchboardComposerFrame composer={composer} actions={actions} channelName="fixture" />
  </main></MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<App />);
