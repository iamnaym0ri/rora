import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookMarked, ChevronLeft, ChevronRight, FolderOpen, Hash, Search, Users, X, RotateCcw, ChevronDown } from 'lucide-react';
import VerseCommandIcon from '../../verseCommandIcon.jsx';
import useDismissLayer from '../../../../platform/useDismissLayer.js';
import useVerseFieldReveal from '../../../../platform/useVerseFieldReveal.js';
import useVerseSystemBars from '../../../../platform/useVerseSystemBars.js';
import { prefersReducedMotion } from '../../../../platform/motionPreference.js';
import { overlayOpen, settleTranslate, clearTranslate, startsOnSideways, trackSidewaysSwipe } from '../../../../main/mobile/swipeGestures.js';
import SwitchboardStage from '../switchboard/SwitchboardStage.jsx';
import SwitchboardContextPane from '../switchboard/SwitchboardContextPane.jsx';
import { channelIsReadable, makeIntent, INTENT, postingRestrictionLabel } from '../switchboard/switchboardViewModel.js';
import '../switchboard/switchboard.tokens.css';
import '../switchboard/switchboard.stage.css';
import '../switchboard/switchboard.context.css';
import '../switchboard/switchboard.states.css';
import './channelHubPhone.css';

// A channel's pages, in their row's order; the session says which are open
// to this viewer.
const CHANNEL_PAGES = [
  { key: 'channels', label: 'Channels', Icon: Hash },
  { key: 'people', label: 'People', Icon: Users },
  { key: 'material', label: 'Material', Icon: FolderOpen },
  { key: 'reference', label: 'References', Icon: BookMarked },
];

// Phone composition over the existing session, wall, message and send owners.
// No permission, transport or second navigation store lives here.
export default function ChannelHubPhone({ rootRef, session, model, layoutId, designStyle,
  domain, wall, stage, context, composerState, attachmentAccess, messageActions,
  ownerSetupControl, onOpenCommand, onLoadRooms, onRetryRooms, onIntent, nowMs }) {
  const scrollRef = useRef(null);
  const [floorEl, setFloorEl] = useState(null);
  const bindFloor = useCallback((node) => { scrollRef.current = node; setFloorEl(node); }, []);
  const roomTabsRef = useRef(null);
  const pagesRef = useRef(null);
  const roomSwipe = useRef(null);
  const floorPosition = useRef(0);
  const [roomId, setRoomId] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const mode = layoutId.split('.')[2];
  const inChannel = model.stageView === 'channel';
  const rooms = wall?.rooms || [];
  const selectedRoom = rooms.find(room => room.id === roomId) || rooms[0];
  const openPage = session.openContext || 'channels';
  const pages = CHANNEL_PAGES.filter(page => page.key === 'channels' || model.contextAvailability?.[page.key]);
  // Back steps one page toward the floor and stops there: Exit Verse in the
  // Command Panel is the only way out (owner, 23 Oct). A channel's People,
  // Material and References are pages under its row, so Back leaves them for
  // the channel first.
  const atHome = !inChannel && !searchOpen && !session.openContext;
  const back = () => session.openContext ? session.handleContext(null)
    : searchOpen ? (setSearchOpen(false), setQuery('')) : inChannel ? session.goFloor() : undefined;
  useDismissLayer(true, back, atHome);
  useVerseFieldReveal(rootRef, true);
  useVerseSystemBars(rootRef, true, designStyle);
  useLayoutEffect(() => {
    if (!inChannel && scrollRef.current) scrollRef.current.scrollTop = floorPosition.current;
  }, [inChannel]);
  const selectRoom = (id) => {
    setRoomId(id);
    floorPosition.current = 0;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };
  // Stage 2 (owner, 24 Oct): on the Floor a sideways swipe moves to the next
  // or previous room, the way Main's Verse hub moves between its sections: the
  // rooms lean with the finger and the room tabs follow. A swipe that starts
  // on something that scrolls sideways scrolls that instead.
  useEffect(() => {
    roomSwipe.current = {
      on: mode === 'switchboard' && !searchOpen && rooms.length > 1,
      order: rooms.map(room => room.id),
      current: selectedRoom?.id,
      select: selectRoom,
    };
  });
  useEffect(() => {
    if (!floorEl) return undefined;
    let leaned = false;
    return trackSidewaysSwipe(floorEl, {
      canStart: (target) => Boolean(roomSwipe.current?.on) && !overlayOpen() && !startsOnSideways(target, floorEl),
      onDrag: (dx) => {
        const { order, current } = roomSwipe.current;
        const index = order.indexOf(current);
        const atEnd = (dx > 0 && index <= 0) || (dx < 0 && index >= order.length - 1);
        leaned = true;
        floorEl.style.transition = 'none';
        floorEl.style.translate = `${Math.round(dx * (atEnd ? 0.12 : 0.4))}px 0`;
      },
      onRelease: (dx, speed) => {
        const { order, current, select } = roomSwipe.current;
        const next = Math.abs(dx) > 70 || (Math.abs(dx) > 35 && speed > 0.45)
          ? order[order.indexOf(current) + (dx < 0 ? 1 : -1)]
          : null;
        if (leaned) settleTranslate(floorEl, 0, () => clearTranslate(floorEl));
        leaned = false;
        if (next) select(next);
      },
    });
  }, [floorEl]);
  // The open room's tab stays in view in a strip too long for the screen.
  useEffect(() => {
    const strip = roomTabsRef.current;
    const tab = strip?.querySelector('[aria-current="page"]');
    if (!tab || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [selectedRoom?.id]);
  // The channel row's highlight sits under the open page and slides to the
  // next one, as Main's Joined / Library / Owned / Create does.
  useLayoutEffect(() => {
    const row = pagesRef.current;
    if (!row) return undefined;
    const place = () => {
      const current = row.querySelector('[aria-current="page"]');
      if (!current) return;
      row.style.setProperty('--ch-page-x', `${current.offsetLeft}px`);
      row.style.setProperty('--ch-page-w', `${current.offsetWidth}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(row);
    for (const button of row.querySelectorAll('button')) observer.observe(button);
    return () => observer.disconnect();
  }, [inChannel, openPage, pages.length]);
  const choosePage = (key) => {
    if (key === 'channels') return session.openContext ? session.handleContext(null) : session.goFloor();
    if (key !== session.openContext) session.handleContext(key);
  };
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
      {/* Every page but the floor has a < before the title, the same step as
          Back and the edge swipe (owner, 25 Oct). */}
      {!atHome && <button type="button" className="ch-phone-back" aria-label="Back" onClick={back}><ChevronLeft size={28} strokeWidth={2} aria-hidden="true" /></button>}
      <span className="ch-phone-title">{domain.name}</span>
      <button type="button" className="ch-phone-menu" aria-label="Open Verse menu" onClick={() => onOpenCommand?.()}><VerseCommandIcon /></button>
    </header>
    {inChannel ? <>
      {/* Stage 2 (owner, 24 Oct): one pill holding the channel's pages, each
          with its icon; the open page has its own pill inside it. People,
          Material and References open under the row, which stays. */}
      <nav ref={pagesRef} className="ch-phone-context-nav" aria-label="Channel pages">
        <span className="ch-phone-page-mark" aria-hidden="true" />
        {pages.map(({ key, label, Icon }) => <button type="button" key={key} aria-current={key === openPage ? 'page' : undefined} onClick={() => choosePage(key)}>
          <Icon size={14} strokeWidth={2} aria-hidden="true" /><span>{label}</span>
        </button>)}
      </nav>
      <div className="ch-phone-channel-body">
        <SwitchboardStage view="channel" stage={stage} identity={model.identity} domain={domain}
          composerState={composerState} attachmentAccess={attachmentAccess} messageActions={messageActions} nowMs={nowMs} />
        {session.openContext && <SwitchboardContextPane openContext={session.openContext} mode="sheet" placement="docked"
          contextPanes={context?.panes} contextActions={context?.actions} verseId={domain.verseId}
          onClose={() => session.handleContext(null)} onIntent={onIntent} />}
      </div>
    </> : <>
      <div className="ch-phone-floor-head"><h1>{mode === 'community_map' ? 'Rooms' : mode === 'stage_forward_rail' ? 'Conversations' : 'The Floor'}</h1>
        <button type="button" aria-label={searchOpen ? 'Close search' : 'Search channels'} onClick={() => { setSearchOpen(!searchOpen); setQuery(''); }}>
          {searchOpen ? <X size={20} aria-hidden="true" /> : <Search size={20} aria-hidden="true" />}
        </button>
      </div>
      {searchOpen && <div className="ch-phone-search"><input aria-label="Search loaded channels" placeholder="Search channels" value={query} onChange={event => setQuery(event.target.value)} /></div>}
      {mode === 'switchboard' && !query && <nav ref={roomTabsRef} className="ch-phone-room-tabs" aria-label="Rooms">{rooms.map(room =>
        <button key={room.id} type="button" aria-current={room.id === selectedRoom?.id ? 'page' : undefined} onClick={() => selectRoom(room.id)}>{room.name}</button>)}</nav>}
      <main ref={bindFloor} className="ch-phone-floor" tabIndex={-1} onScroll={event => { floorPosition.current = event.currentTarget.scrollTop; }}>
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
  </section>;
}
