import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Library, ListFilter } from 'lucide-react';
import VerseCommandIcon from '../../verseCommandIcon.jsx';
import { useVerse } from '../../../../verseContext.js';
import useDismissLayer from '../../../../platform/useDismissLayer.js';
import useVerseFieldReveal from '../../../../platform/useVerseFieldReveal.js';
import useVerseSystemBars from '../../../../platform/useVerseSystemBars.js';
import useReaderPosition from '../useReaderPosition.js';
import useProfilePullRefresh from '../../../../main/mobile/useProfilePullRefresh.js';
import VersePullIndicator from '../../../../platform/VersePullIndicator.jsx';
import ReaderView from '../ReaderView.jsx';
import ReaderComposer from '../ReaderComposer.jsx';
import ReaderReferenceShelf from '../ReaderReferenceShelf.jsx';
import { formatWorkDate, readingMinutes } from '../readerWork.js';
import { ReaderFocusButton, ReaderPhoneBack, ReaderWorkOptions } from '../parts/ReaderPhoneChrome.jsx';
import {
  OfflineStrip, ReaderCuratorPage, ReaderFatal, ReaderNotice,
  ReaderWorkRow, ReaderWorksIndex,
} from '../parts/ReaderParts.jsx';

// Phone compositions only. The existing host still owns the sole runtime,
// authority, overlays, design projection and all writes. Ink is unchanged.
export default function ReaderPhoneLayout({
  layout, server, semantic, presentation, actions, derived, identity,
  paperMode, setPaperMode, resolvedDesignStyle, focusRefs, overlays, workRowCtx,
}) {
  const verse = useVerse();
  const frameRef = useRef(null);
  useVerseFieldReveal(frameRef, true);
  useVerseSystemBars(frameRef, true, resolvedDesignStyle);
  const room = layout === 'reading_room';
  const phoneWorkRowCtx = { ...workRowCtx, compact: true };
  const [allWorksOpen, setAllWorksOpen] = useState(false);
  // Release 2.2.19k (owner, C5): the header's Focus asks the open work to enter Focus; leaving it returns here.
  const [focusRequest, setFocusRequest] = useState(0);
  const focusTrigger = useRef(null);
  // Release 2.2.19k (owner, H1): the archive refreshes when pulled down from its top. Only a page of works or shelves
  // pulls, never an open work or the editor; a failed refresh keeps the page and says so (VersePullIndicator).
  const scrollRef = useRef(null);
  const pullState = useProfilePullRefresh(scrollRef, {
    enabled: true, controls: true, refresh: () => actions.load({ quiet: true }),
    scope: `${verse.verseId}:${layout}:${presentation.nav.section}:${presentation.nav.topic}:${allWorksOpen}`,
    canStart: !presentation.activeWork && !presentation.compose && !server.loading,
  });
  const { nav, activeWork, compose, draft, draftError, pending, discussion, notice, toast } = presentation;
  useEffect(() => { if (presentation.workListRequest) setAllWorksOpen(true); }, [presentation.workListRequest]);
  const { capabilities, topicPresets } = semantic;
  const { works, savedWorks, archivedWorks, resources, online, error, worksError, resourcesError } = server;
  const { featured, sortedWorks, topics, filteredWorks, attachedResources, worksState,
    resourcesState, archivedState, fatal, activeMutationPending } = derived;
  const { verseTitle, archiveTitle, archiveDescription, curator } = identity;
  const home = nav.section === 'archive' && nav.topic === 'all' && !allWorksOpen;
  const atRoot = home && !activeWork && !compose;
  const topicName = topics.find(t => t.topicKey === nav.topic)?.topic || 'All works';
  const goHome = () => { if (presentation.panelOrigin) { actions.returnToPanel(); return; } setAllWorksOpen(false); actions.setTopic('all'); };
  const openShelf = (topic) => { setAllWorksOpen(topic === 'all'); actions.setTopic(topic); };
  // A shelf is a page inside Reading Room, not a second global navigation stack.
  // Back steps one page toward the home and stops there: Exit Verse in the
  // Command Panel is the only way out (owner, 23 Oct). A work steps back to
  // the shelf it was opened on, like Showcase's work does to its wall: a work
  // opened from Main (the feed) has no Reader page under it, and a history
  // Back there was absorbed by the Verse's Back seal, leaving the reader on
  // the same work (owner, 7 Nov). The editor and modals keep their own Back
  // above this layer.
  useDismissLayer(!compose, activeWork ? actions.closeWork : atRoot && !presentation.panelOrigin ? null : goHome, atRoot && !presentation.panelOrigin);
  useReaderPosition({ mainRef: focusRefs.mainRef, enabled: true,
    scope: `${verse.verseId}:${server.runtime?.viewer?.subaccountId || ''}:${layout}`,
    route: compose ? `compose:${compose.work?.id || 'new'}` : activeWork ? `work:${activeWork.id}`
      : room && home ? 'rooms' : `list:${nav.section}:${nav.topic}`,
  });
  const lead = featured[0] || sortedWorks[0];
  const also = sortedWorks.filter(work => work.id !== lead?.id).slice(0, 3);
  const destinations = [['saved', 'Saved'], ['references', 'References'], ['curator', 'Curator']];
  const list = (rows, state, { archived = false, cursor = server.nextCursor, paging = server.paging, more = actions.loadMore } = {}) => (
    <div className="rd-worklist" data-role="worklist"><ReaderWorksIndex works={rows} state={state}
      errorMessage={worksError} ctx={phoneWorkRowCtx} topic={nav.topic} archived={archived}
      emptyKind={archived ? 'archived' : null} onClearTopic={() => openShelf('all')}
      onCompose={() => actions.beginCompose(null)} nextCursor={cursor} paging={paging} onLoadMore={more} /></div>
  );
  const title = (kicker, name) => <header className="rd-phone-heading"><p className="rd-kick">{kicker}</p><h1>{name}</h1></header>;
  const roomsHome = <>
    {title('Reading room', archiveTitle)}
    <p className="rd-phone-description">{archiveDescription}</p>
    {/* The featured (or latest) work leads the room, above its Rooms (owner, 23 Oct). */}
    {lead && <section className="rd-room-desk"><h2>On the desk</h2><ReaderWorkRow work={lead} ctx={phoneWorkRowCtx} /></section>}
    <section className="rd-room-destinations" aria-label="Rooms">
      <h2>Rooms</h2>
      <button type="button" onClick={() => openShelf('all')}><Library aria-hidden="true" size={18} /><span>All works</span><ChevronRight aria-hidden="true" size={18} /></button>
      {destinations.map(([key, label]) => <button type="button" key={key} onClick={() => actions.setSection(key)}>
        <span className="rd-room-number" aria-hidden="true">{String(destinations.findIndex(([id]) => id === key) + 2).padStart(2, '0')}</span><span>{label}</span><ChevronRight aria-hidden="true" size={18} />
      </button>)}
    </section>
    <section className="rd-room-topics" aria-label="Topics"><h2>Topics</h2>
      {topics.length ? topics.map(topic => <button type="button" key={topic.topicKey} onClick={() => openShelf(topic.topicKey)}>
        <span>{topic.topic}</span><small>{topic.count} {topic.count === 1 ? 'work' : 'works'}</small><ChevronRight aria-hidden="true" size={18} />
      </button>) : <p>{worksState === 'loading' ? 'Loading the shelves…' : 'Topics will appear here as works are published.'}</p>}
    </section>
  </>;
  const editionHome = <>
    {lead && worksState !== 'failed' ? <section className="rd-edition-lead" aria-labelledby="rd-edition-title">
      <p className="rd-kick">{lead.featured ? 'Featured' : 'Latest work'} · {lead.topic}</p>
      {/* The whole lead opens its work, like every row below it (owner, 23 Oct). */}
      <h1 id="rd-edition-title"><button type="button" className="rd-edition-open" onClick={() => actions.openWork(lead)}>{lead.title}</button></h1>
      {lead.excerpt && <p className="rd-edition-deck">{lead.excerpt}</p>}
      <p className="rd-edition-byline">{lead.author?.name || curator.displayName}<span aria-hidden="true"> · </span>{formatWorkDate(lead.publishedAt)}<span aria-hidden="true"> · </span>{readingMinutes(lead)} min</p>
    </section> : list([], worksState, { cursor: null })}
    {also.length > 0 && <section className="rd-edition-also"><h2>Also in this edition</h2>{also.map(work => <button type="button" key={work.id} onClick={() => actions.openWork(work)}>
      <small>{work.topic}</small><strong>{work.title}</strong><span>{readingMinutes(work)} min <ChevronRight size={16} aria-hidden="true" /></span>
    </button>)}</section>}
    <section className="rd-edition-catalogue">
      {/* A filter beside the title opens the phone's own picker, each topic
          with its count (owner, 23 Oct). */}
      <div className="rd-catalogue-head"><h2>Catalogue</h2>
        {topics.length > 0 && <label className="rd-catalogue-filter">
          <ListFilter size={16} aria-hidden="true" /><span>Filter</span>
          <select aria-label="Filter the catalogue by topic" value={nav.topic} onChange={(event) => actions.setTopic(event.target.value)}>
            <option value="all">All works ({works.length})</option>
            {topics.map(topic => <option key={topic.topicKey} value={topic.topicKey}>{topic.topic} ({topic.count})</option>)}
          </select>
        </label>}
      </div>
      {list(filteredWorks, worksState)}
    </section>
  </>;
  function body() {
    if (fatal) return <ReaderFatal message={error} onRetry={actions.retryAll} retrying={pending.retryAll === true} />;
    if (compose) return <ReaderComposer mode={compose.mode} draft={draft} topicPresets={topicPresets} resources={resources}
      busy={pending.save === true} offline={!online} error={draftError} onChange={actions.setDraft} onCancel={actions.closeCompose} onSubmit={actions.saveDraft} />;
    if (activeWork) return <ReaderView work={activeWork} resources={attachedResources} phoneReading
      resourcesLoading={resourcesState === 'loading'} onBack={actions.closeWork}
      onShare={activeWork.archivedAt ? null : actions.shareWork} onOpenResource={actions.openResource}
      paperMode={paperMode} onTogglePaper={setPaperMode} onOpenProfile={actions.openProfile} verseTitle={verseTitle}
      focusRequest={focusRequest} focusTrigger={focusTrigger}
      onEdit={capabilities.canManageWorks ? actions.beginCompose : null} onFeature={capabilities.canManageWorks ? actions.featureWork : null}
      onArchive={capabilities.canManageWorks ? actions.requestArchive : null} onRestore={capabilities.canManageWorks ? actions.requestRestore : null}
      onDelete={capabilities.canManageWorks ? actions.requestDelete : null} onToggleSave={actions.toggleSave}
      savePending={pending[`save-work:${activeWork.id}`] === true} discussion={discussion} mutationPending={activeMutationPending} />;
    if (nav.section === 'curator') return <ReaderCuratorPage identity={identity} capabilities={capabilities} actions={actions}
      stats={derived.stats} countsKnown={derived.countsKnown} referenceCountKnown={derived.referenceCountKnown} />;
    if (nav.section === 'references') return <>{title('Reference shelf', 'References')}
      <ReaderReferenceShelf resources={resources} state={resourcesState} errorMessage={resourcesError} onRetry={actions.retryResources}
        retrying={pending.retryResources === true} canManage={capabilities.canManageReferences} onOpenResource={actions.openResource} onAddReference={actions.openAddReference} />
      {server.resourceCursor && <button type="button" className="rd-ghostbtn" aria-label="Load more references" disabled={server.resourcesPaging} onClick={actions.loadMoreResources}><ChevronRight aria-hidden="true" size={20} /></button>}</>;
    if (nav.section === 'saved') return <>{title('Your shelf', 'Saved works')}{savedWorks.length
      ? savedWorks.map(work => <ReaderWorkRow key={work.id} work={work} ctx={phoneWorkRowCtx} />)
      : <p>Save a work to keep it on this shelf.</p>}</>;
    if (nav.section === 'archived') return <>{title('Owner archive', 'Archived works')}{list(archivedWorks, archivedState,
      { archived: true, cursor: server.archivedCursor, paging: server.archivedPaging, more: actions.loadMoreArchived })}</>;
    if (room && home) return worksState === 'failed'
      ? <>{title('Reading room', archiveTitle)}{list([], worksState, { cursor: null })}</> : roomsHome;
    if (!room && home) return editionHome;
    return <>{title(room ? 'Shelf' : 'Catalogue', topicName)}{list(filteredWorks, worksState)}</>;
  }
  return <section ref={frameRef} className={`rd rd-reader-phone rd-phone-${layout}`} style={resolvedDesignStyle || undefined}
    data-reader-surface="true" data-reader-layout={layout} data-recipe="reader" data-field-reveal="contained"
    data-design-bound={resolvedDesignStyle ? 'true' : undefined} data-works-state={worksState}>
    <header className="rd-chrome">
      {/* Every page but the home has a < before the title (owner, 25 Oct). */}
      {!compose && (!atRoot || presentation.panelOrigin) && <ReaderPhoneBack label={!activeWork && presentation.panelOrigin ? 'Back to Command Panel' : 'Back'} onBack={activeWork ? actions.closeWork : goHome} />}
      <span className="nm" title={verseTitle}>{verseTitle}</span>
      {activeWork && !compose && <ReaderFocusButton onFocus={event => { focusTrigger.current = event.currentTarget; setFocusRequest(count => count + 1); }} />}
      {activeWork && !compose && <ReaderWorkOptions work={activeWork} paperMode={paperMode} onPaperChange={setPaperMode}
        {...(capabilities.canManageWorks ? { onEdit: actions.beginCompose, onFeature: actions.featureWork, onArchive: actions.requestArchive,
          onRestore: actions.requestRestore, onDelete: actions.requestDelete } : {})}
        pending={activeMutationPending} />}
      <button type="button" className="rd-phone-menu" data-role="verse-command-launcher" aria-label="Open Verse menu"
        onClick={() => verse.emitIntent({ type: 'OPEN_COMMAND_PANEL', from: 'ReaderFrame', payload: {} })}><VerseCommandIcon /></button>
      {!room && <nav className="rd-nav" aria-label="Reader sections">
        <button type="button" onClick={goHome} aria-current={home ? 'page' : undefined}>Edition</button>
        {destinations.map(([key, label]) => <button key={key} type="button" aria-current={nav.section === key ? 'page' : undefined} onClick={() => actions.setSection(key)}>{label}</button>)}
      </nav>}
    </header>
    {!online && <OfflineStrip />}
    <div ref={scrollRef} className="rd-scroll" role="region" aria-label="Scrollable reader content" tabIndex={0}>
      <VersePullIndicator state={pullState} label="Refreshing the archive" />
      <main id="rd-main" className="rd-phone-page" ref={focusRefs.mainRef} tabIndex={-1}>
        <ReaderNotice notice={notice} onDismiss={actions.clearNotice} />{body()}
      </main>
    </div>
    {toast && <div className="rd-toast" role="status">{toast}</div>}{overlays}
  </section>;
}
