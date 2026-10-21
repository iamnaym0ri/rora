import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Hash, Menu, Search, X, RotateCcw, ChevronDown } from 'lucide-react';
import { useVerse } from '../../../../verseContext.js';
import useDismissLayer from '../../../../platform/useDismissLayer.js';
import useVerseFieldReveal from '../../../../platform/useVerseFieldReveal.js';
import useVerseSystemBars from '../../../../platform/useVerseSystemBars.js';
import SwitchboardStage from '../switchboard/SwitchboardStage.jsx';
import SwitchboardContextPane from '../switchboard/SwitchboardContextPane.jsx';
import { channelIsReadable, makeIntent, INTENT, postingRestrictionLabel } from '../switchboard/switchboardViewModel.js';
import '../switchboard/switchboard.tokens.css';
import '../switchboard/switchboard.stage.css';
import '../switchboard/switchboard.context.css';
import '../switchboard/switchboard.states.css';
import './channelHubPhone.css';

// Phone composition over the existing session, wall, message and send owners.
// No permission, transport or second navigation store lives here.
export default function ChannelHubPhone({ rootRef, session, model, layoutId, designStyle,
  domain, wall, stage, context, composerState, attachmentAccess, messageActions,
  ownerSetupControl, onOpenCommand, onLoadRooms, onRetryRooms, onIntent, nowMs }) {
  const { emitIntent } = useVerse();
  const scrollRef = useRef(null);
  const floorPosition = useRef(0);
  const [roomId, setRoomId] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const mode = layoutId.split('.')[2];
  const inChannel = model.stageView === 'channel';
  const rooms = wall?.rooms || [];
  const selectedRoom = rooms.find(room => room.id === roomId) || rooms[0];
  const exit = () => emitIntent?.({ type: 'EXIT_VERSE', from: 'ChannelHubPhone' });
  const back = () => session.renderedContext ? session.handleContext(null)
    : searchOpen ? (setSearchOpen(false), setQuery('')) : inChannel ? session.goFloor() : exit();
  useDismissLayer(!session.renderedContext, back);
  useVerseFieldReveal(rootRef, true);
  useVerseSystemBars(rootRef, true, designStyle);
  useLayoutEffect(() => {
    if (!inChannel && scrollRef.current) scrollRef.current.scrollTop = floorPosition.current;
  }, [inChannel]);
  const openChannel = (room, channel) => {
    if (!channelIsReadable(channel)) return;
    floorPosition.current = scrollRef.current?.scrollTop || 0;
    setRoomId(room.id);
    session.selectChannel(makeIntent(INTENT.OPEN_CHANNEL, { verseId: domain.verseId, roomId: room.id, channelId: channel.id }), channel.id);
  };
  const channelRow = (room, channel) => channelIsReadable(channel) ? (
    <button key={channel.id} type="button" className="ch-phone-channel" onClick={() => openChannel(room, channel)}>
      <Hash size={19} aria-hidden="true" /><span className="ch-phone-channel-copy">
        <strong>{channel.name}</strong>
        <span>{channel.latest?.safeText || channel.topic || 'Open conversation'}</span>
        {channel.postingState !== 'enabled' && <small>{postingRestrictionLabel(channel)}</small>}
      </span><span className="ch-phone-channel-end">
        {channel.unreadCount > 0 && <small aria-label={`${channel.unreadCount} unread`}>{channel.unreadCount}</small>}
        <ChevronRight size={18} aria-hidden="true" />
      </span>
    </button>
  ) : <p key={channel.id || channel.label} className="ch-phone-restricted">{channel.label || 'Restricted channel'}</p>;
  const visibleRooms = mode === 'switchboard' && !query ? (selectedRoom ? [selectedRoom] : []) : rooms;
  const matching = channel => !query || `${channel.name || ''} ${channel.topic || ''}`.toLowerCase().includes(query.toLowerCase());
  return <section ref={rootRef} className={`sbw ch-phone ch-phone-${mode}`} style={designStyle || undefined}
    data-phone-layout={mode} data-phone-view={inChannel ? 'channel' : 'floor'} data-field-reveal="contained">
    <header className="ch-phone-chrome">
      <button type="button" aria-label={inChannel || searchOpen ? 'Back' : 'Exit Verse to Rora'} onClick={back}><ArrowLeft size={20} aria-hidden="true" /></button>
      <span className="ch-phone-title">{domain.name}</span>
      <button type="button" aria-label="Open Verse menu" onClick={() => onOpenCommand?.()}><Menu size={20} aria-hidden="true" /></button>
    </header>
    {inChannel ? <>
      <nav className="ch-phone-context-nav" aria-label="Channel pages">
        <button type="button" onClick={session.goFloor}>Channels</button>
        {Object.entries(model.contextAvailability || {}).filter(([, available]) => available).map(([key]) =>
          <button type="button" key={key} onClick={() => session.handleContext(key)}>{({ people: 'People', material: 'Material', reference: 'References' })[key]}</button>)}
      </nav>
      <SwitchboardStage view="channel" stage={stage} identity={model.identity} domain={domain}
        composerState={composerState} attachmentAccess={attachmentAccess} messageActions={messageActions} nowMs={nowMs} />
    </> : <>
      <div className="ch-phone-floor-head"><h1>{mode === 'community_map' ? 'Rooms' : mode === 'stage_forward_rail' ? 'Conversations' : 'The Floor'}</h1>
        <button type="button" aria-label={searchOpen ? 'Close search' : 'Search channels'} onClick={() => { setSearchOpen(!searchOpen); setQuery(''); }}>
          {searchOpen ? <X size={20} aria-hidden="true" /> : <Search size={20} aria-hidden="true" />}
        </button>
      </div>
      {searchOpen && <div className="ch-phone-search"><input aria-label="Search loaded channels" placeholder="Search channels" value={query} onChange={event => setQuery(event.target.value)} /></div>}
      {mode === 'switchboard' && !query && <nav className="ch-phone-room-tabs" aria-label="Rooms">{rooms.map(room =>
        <button key={room.id} type="button" aria-current={room.id === selectedRoom?.id ? 'page' : undefined} onClick={() => setRoomId(room.id)}>{room.name}</button>)}</nav>}
      <main ref={scrollRef} className="ch-phone-floor" tabIndex={-1} onScroll={event => { floorPosition.current = event.currentTarget.scrollTop; }}>
        {domain.descriptor && <p className="ch-phone-description">{domain.descriptor}</p>}
        {model.isLoading ? <p role="status">Opening the channels…</p> : model.showFullStatusPanel ? <div role="status"><p>These channels are unavailable right now. Your conversations haven't changed.</p><button type="button" aria-label="Retry channels" onClick={onRetryRooms}><RotateCcw size={20} aria-hidden="true" /></button></div> : <>
          {model.showBanner && <p role="status">Updates are temporarily unavailable. Showing the last loaded channels.</p>}
          {visibleRooms.map((room, index) => <section key={room.id} className="ch-phone-room">
            {(mode !== 'switchboard' || query) && <header><span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span><h2>{room.name}</h2></header>}
            {(room.channels || []).filter(matching).map(channel => channelRow(room, channel))}
          </section>)}
          {!rooms.length && <p>No channels are available here yet.</p>}
          {query && !rooms.some(room => room.channels?.some(matching)) && <p>No matching channels in the loaded rooms.</p>}
          {wall?.nextCursor && <button type="button" aria-label="Load more rooms" onClick={onLoadRooms}><ChevronDown size={20} aria-hidden="true" /></button>}
          {ownerSetupControl && <button type="button" className="ch-phone-destination" onClick={() => onOpenCommand?.('setup')}>Set up your Verse <ChevronRight size={20} aria-hidden="true" /></button>}
        </>}
      </main>
    </>}
    {session.renderedContext && <SwitchboardContextPane openContext={session.renderedContext} mode="sheet" placement="sheet"
      isolationRoot=".ch-phone" contextPanes={context?.panes} contextActions={context?.actions} verseId={domain.verseId}
      onClose={() => session.handleContext(null)} onIntent={onIntent} />}
  </section>;
}
