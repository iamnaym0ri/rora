import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import MessageComposer from '../../src/main/messages/components/MessageComposer.jsx';
import MessageDelivery from '../../src/main/messages/components/MessageDelivery.jsx';
import NativeSubmissionRows from '../../src/main/messages/components/NativeSubmissionRows.jsx';
import LookIntoNativeConversation from '../../src/main/messages/components/LookIntoNativeConversation.jsx';
import LookIntoSendRecovery from '../../src/main/messages/components/LookIntoSendRecovery.jsx';
import SwitchboardStage from '../../src/blocks/features/channel-hub/switchboard/SwitchboardStage.jsx';
import { mapComposerViewModel } from '../../src/blocks/features/channel-hub/runtime/send/composerPresentationAdapter.js';
import '../../src/index.css';
import '../../src/main/main.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.tokens.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.shell.css';
import '../../src/blocks/features/channel-hub/switchboard/switchboard.stage.css';

if (!import.meta.env.DEV) throw Error('Fixture only');
axios.get = axios.post = async () => { throw Error('Unexpected fixture request'); };
window.fixtureCalls = { send: 0, retry: 0, check: 0, discard: 0 };
const image = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#367858"/></svg>'], { type: 'image/svg+xml' }));
const files = [{ id: 'shape', name: 'shape.svg', type: 'image/svg+xml', previewUrl: image }, { id: 'file', name: 'notes.pdf', type: 'application/pdf' }];
const noop = () => {};
const surface = new URLSearchParams(location.search).get('surface') || 'hub';
function App() {
  const [state, setState] = useState('pending');
  const ref = useRef(null), input = useRef(null);
  const pending = state === 'pending', confirmed = state === 'confirmed', unknown = state === 'unknown', removed = state === 'removed';
  const actions = { send: () => window.fixtureCalls.send++, retry: () => window.fixtureCalls[unknown ? 'check' : 'retry']++,
    checkReview: () => window.fixtureCalls.check++, discardUnknown: () => window.fixtureCalls.discard++, changeDraft: noop, setReply: noop };
  const row = { id: 'native-fixture', kind: 'native_message', state: pending ? 'pending' : confirmed ? 'confirmed' : unknown ? 'unknown' : 'failed',
    ...(removed ? { fileRefusal: 'invalid_media_bytes' } : {}),
    snapshot: { fields: { text: 'A rectangle and a file' }, files } };
  const vm = mapComposerViewModel({ phase: pending ? 'submitting' : confirmed ? 'reconciling' : 'failed_retryable',
    sendControl: { event: 'send', truth: 'honestly_unavailable' }, attachControl: { truth: 'honestly_unavailable' },
    retryControl: { truth: 'real', event: 'retry', checkOnly: unknown },
    draft: { text: '', attachments: files.map(file => ({ ...file, mimeType: file.type, phase: pending ? 'finalizing' : 'committed' })) },
    pendingMessage: pending || confirmed ? { text: 'A rectangle and a file' } : null,
    receipt: confirmed ? { messageId: 'canonical-fixture' } : null,
    failure: !pending && !confirmed ? { reason: unknown ? 'The earlier message may still appear.' : 'The connection was unavailable.', retryable: true, ambiguous: unknown } : null,
    savedMessage: !pending && !confirmed ? { text: 'A rectangle and a file', hasAttachments: true, canDiscardUnknown: unknown, canCheck: true } : null,
  });
  return <main className={surface === 'hub' ? 'sbw' : 'main-shell-root is-phone'} style={{ background: '#000', color: '#eee', minHeight: '100vh' }}>
    <nav aria-label="Fixture state">{['pending', 'confirmed', 'failed', 'unknown', 'removed'].map(name => <button style={{ minHeight: 48 }} key={name} onClick={() => setState(name)}>{name}</button>)}</nav>
    <div data-testid="surface" style={{ height: 580, display: 'flex', flexDirection: 'column' }}>
      {surface === 'hub' ? <SwitchboardStage view="channel" identity={{ name: 'Fixture' }}
        stage={{ channelId: 77, messages: [], messageState: 'ready' }} composerState={{ composer: vm, actions }} />
        : surface === 'look' ? <LookIntoNativeConversation target={{ surfaceKind: 'channel', title: 'Fixture' }} selfSubaccountId={999} messages={[{
          id: 'local-fixture', senderSubaccountId: 999, text: 'A rectangle and a file', createdAt: '2026-11-03T00:00:00Z', pending, attachments: files.map(file => ({ ...file, url: file.previewUrl })),
        }]} /> : surface === 'native' ? <NativeSubmissionRows entries={[{ scope: 'fixture', row }]} live={{ fixture: { row, files } }}
          onRetry={() => window.fixtureCalls.retry++} onCheck={() => window.fixtureCalls.check++} />
          : surface === 'legacy' ? <LookIntoSendRecovery guard={{ text: 'Kept text', unknown, hasMedia: false }} sending={pending || confirmed}
            check={() => window.fixtureCalls.check++} retry={() => window.fixtureCalls.retry++} discard={() => window.fixtureCalls.discard++} /> :
            <article className={`main-chat-row is-self${pending ? ' is-pending' : ''}`}><div className="main-chat-row-body">
              <p className="main-chat-text">A rectangle and a file</p><div className="main-chat-media"><img src={image} alt="Benign rectangle" /><span>notes.pdf</span></div>
              {!confirmed && <MessageDelivery pending={pending} unknown={unknown} retry={() => window.fixtureCalls.retry++} check={() => window.fixtureCalls.check++} />}
            </div></article>}
      {surface !== 'hub' && <MessageComposer activeMode="main" composerCanReply composerCanSendMedia activeSending={pending} canSendNow={!pending}
        composerText="" onChangeComposerText={noop} onSend={() => window.fixtureCalls.send++} fileInputRef={ref} composerInputRef={input}
        composerFiles={pending ? files : []} onPickComposerFiles={noop} gifEnabled={false} />}
    </div>
  </main>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter><App /></MemoryRouter>);
