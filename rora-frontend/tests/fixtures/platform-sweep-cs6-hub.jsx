/* eslint-disable react-refresh/only-export-components -- Local actual-component fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { mapChatRuntimeToStage, stageMessageSnippet } from '../../src/blocks/features/channel-hub/runtime/stageAdapter.js';
import { useAttachmentAccess } from '../../src/blocks/features/channel-hub/runtime/send/useAttachmentAccess.js';
import SwitchboardStage from '../../src/blocks/features/channel-hub/switchboard/SwitchboardStage.jsx';
import { createComposerSession } from '../../src/blocks/features/channel-hub/runtime/send/composerSession.js';
import { createBrowserHubRecovery } from '../../src/blocks/features/channel-hub/runtime/send/browserHubRecovery.js';
import { useReliableComposer } from '../../src/blocks/features/channel-hub/runtime/send/useReliableComposer.js';
import contract from './platform-sweep-cs6-send-contract.json';
import '../../src/index.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.tokens.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.shell.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.stage.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.states.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
localStorage.clear(); sessionStorage.clear(); nativeSessionBoundary.reset(999);
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const scope = { verseId: 9999, roomId: 88, channelId: 77, actorSubaccountId: 998 };
const initial = ['checking', 'awaitingReview', 'released', 'refused', 'refusedChildSafety', 'private', 'normal', 'missing', 'denied', 'file'].map((kind, index) => ({
  id: id(index + 1), content: `[sweep-test] caption ${index + 1}`, createdAt: '2026-10-31T10:00:00.000Z',
  senderSubAccId: 998, displayName: 'Fixture self',
  ...(contract.examples[kind] || (kind === 'private' ? { _moderation: { viewerVisibility: 'removed_notice', admission: { state: 'refused', reasonCode: 'private_fixture_reason' }, removalReasonCode: 'private_fixture_reason' } } : {})),
  attachments: [{ id: id(index + 101), name: kind === 'file' ? 'fixture.pdf' : 'shape.png', mediaClass: kind === 'file' ? 'document' : 'image', mimeType: kind === 'file' ? 'application/pdf' : 'image/png', sizeBytes: 120, access: { available: true } }],
}));
initial[8]._moderation = contract.examples.checking._moderation;
initial.push({ id: id(20), content: '[sweep-test] reply', replyToId: id(2), senderSubAccId: 997, displayName: 'Fixture other', createdAt: '2026-10-31T10:01:00.000Z' });
window.fixtureCalls = []; window.fixtureRevoked = []; window.fixtureReleased = false;
const revoke = URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL = value => { window.fixtureRevoked.push(value); revoke(value); };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  window.fixtureCalls.push({ method: config.method, url: config.url });
  if (config.method !== 'get' || !/\/attachments\/.+\/access$/.test(config.url)) throw Error('Unexpected fixture request');
  const attachmentId = config.url.split('/attachments/')[1].split('/')[0];
  const status = (attachmentId === id(101) && !window.fixtureReleased) || attachmentId === id(108) ? 404 : attachmentId === id(109) ? 403 : 200;
  if (status !== 200) throw new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null, { status, data: {}, config });
  return { status: 200, data: { version: 1, access: { url: `${location.origin}/cs6-hub.png`, expiresAt: '2026-11-01T00:00:00.000Z' } }, config, headers: {} };
};
const createSession = () => createComposerSession({
  transport: { send: async () => { throw Error('Unexpected send'); } }, ...createBrowserHubRecovery(),
});
function App() {
  const [messages, setMessages] = useState(initial);
  const stage = mapChatRuntimeToStage({ sourceKey: '9999:88:77', status: 'ready', messages }, scope);
  const access = useAttachmentAccess({ verseId: scope.verseId });
  const { composer, actions } = useReliableComposer({ accountId: 999, ...scope, canWrite: true, createSession });
  const parent = stage.messages.find(row => row.id === composer.replyToMessageId);
  const decoratedComposer = { ...composer, replyTarget: composer.replyToMessageId ? { messageId: composer.replyToMessageId, name: parent?.author?.displayName || 'a message', snippet: stageMessageSnippet(parent) } : null };
  window.fixtureHub = {
    contract: contract.version, stage, composer, access,
    refuse: () => setMessages(rows => rows.map(row => row.id === id(2) ? { ...row, ...contract.examples.refused } : row)),
    release: () => { window.fixtureReleased = true; setMessages(rows => rows.map(row => row.id === id(1) ? { ...row, ...contract.examples.released } : row)); },
    refresh: () => setMessages(rows => [...rows]),
  };
  const messageActions = { reply: actions.setReply, editMessage: () => { throw Error('Unexpected edit'); }, deleteMessage: () => { throw Error('Unexpected delete'); }, attachmentContentUrl: () => '/fixture-download' };
  return <MemoryRouter><div className="sbw" style={{ maxWidth: 900, height: '96vh', padding: 12, margin: 'auto', background: '#1b1917', color: '#f2eae0' }}>
    {access.ready && <SwitchboardStage view="channel" stage={stage} identity={{ name: 'Local fixture', kind: 'text', postingState: 'enabled' }}
      attachmentAccess={access} messageActions={messageActions} composerState={{ composer: decoratedComposer, actions }} />}
  </div></MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<App />);
