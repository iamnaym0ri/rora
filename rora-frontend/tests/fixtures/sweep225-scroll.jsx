import React, { useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import axios from '../../src/axios.jsx';
import ChannelHubPresentationHost from '../../src/blocks/features/channel-hub/presentation/ChannelHubPresentationHost.jsx';
import { buildHarnessScenes } from '../../src/blocks/features/channel-hub/switchboard/__harness__/harnessScenes.js';
import useMessageScroll from '../../src/main/messages/hooks/useMessageScroll.js';
import { messageArrivalRows } from '../../src/main/messages/lib/messageArrivals.js';
import ChatJump from '../../src/main/messages/components/ChatJump.jsx';
import MessageComposer from '../../src/main/messages/components/MessageComposer.jsx';
import LookIntoNativeConversation from '../../src/main/messages/components/LookIntoNativeConversation.jsx';
import '../../src/index.css';
import '../../src/main/main.css';
import '../../src/blocks/features/channel-hub/presentation/channelHubPhone.css';

if (!import.meta.env.DEV) throw Error('Fixture only');
window.fixtureMutations = 0;
for (const method of ['get', 'post', 'patch', 'delete', 'put']) axios[method] = async () => { window.fixtureMutations++; throw Error('Unexpected fixture request'); };
const params = new URLSearchParams(location.search), surface = params.get('surface') || 'hub';
const base = buildHarnessScenes().find(scene => scene.id === 'SB-CORE-OWNER-NORMAL-1440').props;
base.wall = { ...base.wall, rooms: base.wall.rooms.map(room => ({ ...room, channels: room.channels.map(channel => ({ ...channel, kind: 'talk' })) })) };
const row = n => ({ id: `scroll-fixture-${n}`, createdAt: new Date(Date.UTC(2026, 10, 3, 0, 0, n)).toISOString(),
  safeText: `Fixture message ${n}`, text: `Fixture message ${n}`, body: `Fixture message ${n}`,
  author: { subaccountId: 900002, displayName: 'Fixture peer' }, senderId: 900002, senderSubaccountId: 900002 });
function MainList({ messages, account, channel, send }) {
  const scroller = useRef(null), input = useRef(null), file = useRef(null);
  const restore = useRef(params.has('restore') ? { key: channel, fromBottom: 800, anchor: { messageId: 'scroll-fixture-15', offset: -5 } } : null);
  const arrivalRows = useMemo(() => messageArrivalRows(messages, surface === 'main' ? { mainUserId: account } : { subaccountId: account }), [messages, account]);
  const scroll = useMessageScroll({ scrollerRef: scroller, restoreRef: restore, conversationKey: channel, accountKey: account, ready: true, arrivalRows, messageCount: messages.length });
  return <div className="main-shell-root is-phone" style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#000', color: '#fff' }}>
    <div ref={scroller} data-fixture-list tabIndex={0} style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
      {surface === 'look' ? <LookIntoNativeConversation messages={messages} selfSubaccountId={account} target={{ surfaceKind: 'direct_message' }} /> :
        messages.map(message => <article key={message.id} data-message-id={message.id} style={{ padding: 20, minHeight: 64 }}>{message.body}</article>)}
    </div>
    <ChatJump main {...scroll} />
    <MessageComposer activeMode={surface === 'main' ? 'main' : 'lookInto'} composerCanReply composerText="Fixture send" canSendNow
      onChangeComposerText={() => {}} onSend={() => { scroll.jumpToBottom(); send(); }} fileInputRef={file} composerInputRef={input} composerFiles={[]} gifEnabled={false} />
  </div>;
}
function App() {
  const [messages, setMessages] = useState(Array.from({ length: params.has('empty') ? 0 : 35 }, (_, i) => row(i + 1)));
  const [account, setAccount] = useState(900001), [channel, setChannel] = useState(base.stage.channelId);
  const [mounted, setMounted] = useState(true), [pending, setPending] = useState(null), [history, setHistory] = useState(null);
  const seq = useRef(100);
  const send = () => { window.fixtureSends++; setPending({ text: 'Fixture own pending', confirmed: false }); };
  window.fixtureSends ??= 0;
  window.fixtureIncoming = (count = 1) => setMessages(old => [...old, ...Array.from({ length: count }, () => row(++seq.current))].slice(-100));
  window.fixtureBatch = (count = 105) => setMessages(old => [...old, ...Array.from({length:count}, () => row(++seq.current))].slice(-100));
  window.fixtureRemove = () => setMessages(old => old.slice(0, -1));
  window.fixtureRefresh = () => setMessages(old => old.map(item => ({ ...item })));
  window.fixtureOlder = () => { setHistory({ older: true }); setMessages(old => [row(-2), row(-1), ...old]); };
  window.fixtureLatest = () => { setHistory(null); setMessages(old => old.filter(item => !item.id.includes('--'))); };
  window.fixtureAck = () => { setPending(null); setMessages(old => [...old, { ...row(++seq.current), isOwn: true, senderId: account, senderSubaccountId: account, author: { subaccountId: account, displayName: 'Fixture self' } }]); };
  window.fixtureOwn = () => { send(); if (surface !== 'hub') setMessages(old => [...old, { ...row(++seq.current), pending: true, senderId: account, senderSubaccountId: account }]); };
  window.fixtureChange = () => { setChannel(old => old + 1); setMessages(Array.from({ length: 35 }, (_, i) => row(i + 1))); setPending(null); };
  window.fixtureAccount = () => setAccount(old => old + 10);
  window.fixtureUnmount = () => setMounted(false);
  return <AuthContext.Provider value={{ user: { id: account } }}><MemoryRouter>
    {mounted && (surface === 'hub' ? <ChannelHubPresentationHost {...base}
      stageIdentity={{ ...base.stageIdentity, name: 'Fixture channel', kind: 'talk' }}
      layoutId={params.get('layout') || 'channel_hub.layout.switchboard.v1'}
      selection={{ ...base.selection, channelId: channel, view: 'channel' }}
      stage={{ ...base.stage, channelId: channel, messageState: 'ready', messages, history }}
      messageActions={{ showLatest: window.fixtureLatest }}
      composerState={{ composer: { writable: true, draftText: 'Fixture send', sendControl: { available: true }, pending }, actions: { send, changeDraft: () => {} } }} /> :
      <MainList messages={messages} account={account} channel={channel} send={window.fixtureOwn} />)}
  </MemoryRouter></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<App />);
