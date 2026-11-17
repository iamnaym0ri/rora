/* eslint-disable react-refresh/only-export-components -- Local synthetic-account fixture. */
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import CommandPanelResourcesSection from '../../src/blocks/features/commandPanelResourcesSection.jsx';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import SwitchboardComposerFrame from '../../src/blocks/features/channel-hub/switchboard/SwitchboardComposerFrame.jsx';
import { createReliableSendController } from '../../src/blocks/features/channel-hub/runtime/send/reliableSendController.js';
import { createReliableSendTransport } from '../../src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js';
import { mapComposerViewModel } from '../../src/blocks/features/channel-hub/runtime/send/composerPresentationAdapter.js';
import '../../src/index.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const query = new URLSearchParams(location.search);
const code = query.get('code') || 'file_too_large_to_check';
const user = { id: 997, username: 'fixture-cs1' };
nativeSessionBoundary.reset(user.id);
window.fixtureCalls = []; window.fixtureRecovery = recoveryStore;
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const operationId = config.headers?.get?.('Idempotency-Key');
  window.fixtureCalls.push({ method: config.method, url: config.url, operationId });
  if (config.method === 'get' && config.url.includes('/resources/operations/')) {
    return { status: 200, data: { operation: { id: config.url.split('/').at(-1), state: 'not_found' } }, config, headers: {} };
  }
  if (config.method === 'get' && config.url === '/verses/41/resources') {
    return { status: 200, data: { resources: [], pendingMine: [], viewer: { canCreate: true, canManage: true } }, config, headers: {} };
  }
  if (config.method === 'post') {
    const uncertain = code === 'media_upload_transient' || query.has('recovery') && window.fixtureCalls.filter(call => call.method === 'post').length === 1;
    throw new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null,
      { status: uncertain ? 503 : 400, data: { code: uncertain ? 'media_upload_transient' : code, error: 'private provider detail', retryable: true }, config, headers: { 'retry-after': '3' } });
  }
  throw Error(`Unexpected fixture request: ${config.method} ${config.url}`);
};
const controller = createReliableSendController({ transport: createReliableSendTransport({ client: axios }) });
controller.bindScope({ accountId: user.id, verseId: 41, roomId: 7, channelId: 9 }, { isOnline: true, canWrite: true });
window.fixtureController = controller;
function Hub() {
  const [view, setView] = useState(controller.getViewModel());
  useEffect(() => controller.subscribe(setView), []);
  return <SwitchboardComposerFrame channelName="Fixture" composer={mapComposerViewModel(view)} actions={{
    changeDraft: text => controller.setDraftText(text),
    selectFiles: files => controller.selectAttachments(files),
    removeAttachment: id => controller.removeAttachment(id),
    retryAttachment: id => controller.retryAttachment(id),
    send: () => controller.send(),
  }} />;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user }}>
  <VerseContext.Provider value={{ verseId: 41, currentUserRole: 'owner', ownerUserId: user.id, userSubAccount: { user_id: user.id }, routeState: {} }}>
    <main style={{ maxWidth: 650, margin: 20 }}>
      {query.has('hub') ? <Hub /> : <CommandPanelResourcesSection initialAction="uploadPublicFile" />}
    </main>
  </VerseContext.Provider>
  {/* 2.2.19h: the resource form's errors are 5-second toasts; mount the app's toast host so they render here. */}
  <AppNoticeHost />
</AuthContext.Provider></BrowserRouter>);
