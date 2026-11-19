// READER LAYOUT — "Ink Archive" (reader.layout.ink_archive.v1).
//
// Canonical arrangement and compatibility default. B6 repairs the phone frame,
// route position, reading mode and the approved collection-first phone home.
// Desktop/tablet keep the existing arrangement.
//
// This root owns no transport, cache, timer, draft, permission or normalization.
// It receives the already-authorized grouped model from `ReaderArchiveHost`.

import { useRef, useState } from 'react';
import useDismissLayer from '../../../../platform/useDismissLayer.js';
import useVerseFieldReveal from '../../../../platform/useVerseFieldReveal.js';
import useVerseSystemBars from '../../../../platform/useVerseSystemBars.js';
import {
  Archive, Bookmark, Library, ListFilter, Loader2, PenLine, Send as Share2, Star, User,
} from "lucide-react";
import VerseCommandIcon from "../../verseCommandIcon.jsx";
import { useVerse } from "../../../../verseContext.js";
import useMobileViewport from "../../../../main/mobile/useMobileViewport.js";
import useReaderPosition from "../useReaderPosition.js";
import useProfilePullRefresh from "../../../../main/mobile/useProfilePullRefresh.js";
import VersePullIndicator from "../../../../platform/VersePullIndicator.jsx";

import ReaderComposer from "../ReaderComposer.jsx";
import ReaderReferenceShelf from "../ReaderReferenceShelf.jsx";
import ReaderView from "../ReaderView.jsx";
import { ReaderFocusButton, ReaderPhoneBack, ReaderWorkOptions } from "../parts/ReaderPhoneChrome.jsx";
import {
  OfflineStrip, ReaderCuratorCard, ReaderCuratorPage, ReaderFatal, ReaderFeaturedCard,
  ReaderNoteBoard, ReaderNoteSquare, ReaderNotice, ReaderSetupPanel, ReaderTopicIndex, ReaderWorkRow,
  ReaderWorksIndex,
} from "../parts/ReaderParts.jsx";
// Track A / A2a — outreach draft preview mode (null for every live archive).
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

// The four Reader sections, in their fixed reading order. `Curator` replaced
// `About` everywhere in this pass; the legacy `section=about` URL still resolves
// (readerRuntimeModel.canonicalReaderSection) but is never written back.
const READER_SECTIONS = [
  { key: "archive", label: "Archive" },
  { key: "saved", label: "Saved" },
  { key: "references", label: "References" },
  { key: "curator", label: "Curator" },
];

export const INK_ARCHIVE_FOCUS_RECOVERY = "#rd-main";

export default function ReaderInkArchiveRoot({
  server, semantic, presentation, actions, derived, identity,
  paperMode, setPaperMode, resolvedDesignStyle, focusRefs, overlays, ui,
  setupOpen, onToggleSetupOpen, workRowCtx,
}) {
  const verse = useVerse();
  const frameRef = useRef(null);
  const { isPhone } = useMobileViewport();
  // Release 2.2.19k (owner, C5): the header's Focus asks the open work to enter Focus; leaving it returns here.
  const [focusRequest, setFocusRequest] = useState(0);
  const focusTrigger = useRef(null);
  // Release 2.2.19k (owner, H1): on a phone the archive refreshes when pulled down from its top. Only a page of works
  // pulls, never an open work or the editor; a failed refresh keeps the page and says so (VersePullIndicator).
  const scrollRef = useRef(null);
  const pullState = useProfilePullRefresh(scrollRef, {
    enabled: isPhone, controls: true, refresh: () => actions.load({ quiet: true }),
    scope: `${verse.verseId}:ink_archive:${presentation.nav.section}:${presentation.nav.topic}`,
    canStart: !presentation.activeWork && !presentation.compose && !server.loading,
  });
  useVerseFieldReveal(frameRef, isPhone);
  useVerseSystemBars(frameRef, isPhone, resolvedDesignStyle);
  const {
    works, archivedWorks, savedWorks, resources, loading, paging, nextCursor,
    archivedCursor, archivedPaging, resourceCursor, resourcesPaging,
    error, worksError, resourcesError, online,
  } = server;
  const { capabilities, topicPresets, setupTasks } = semantic;
  const { nav, activeWork, compose, draft, draftError, pending, discussion, setupVisible, toast, notice } = presentation;
  const {
    featured, topics, filteredWorks, attachedResources, stats, countsKnown, referenceCountKnown,
    worksState, resourcesState, archivedState, worksPending, fatal, activeMutationPending,
  } = derived;
  const { verseTitle, archiveTitle, archiveDescription, curator, notes } = identity;
  useReaderPosition({
    mainRef: focusRefs.mainRef,
    enabled: isPhone,
    scope: `${verse.verseId}:${server.runtime?.viewer?.subaccountId || ''}:ink_archive`,
    route: compose ? `compose:${compose.work?.id || 'new'}`
      : activeWork ? `work:${activeWork.id}` : `list:${nav.section}:${nav.topic}`,
  });
  // In a draft preview the archive shows its whole prepared structure, with
  // placeholders where content will go — never the first-run leaf.
  const preview = useDraftPreview();
  const isFirstRun = !preview && nav.section === "archive" && nav.topic === "all"
    && worksState === "empty" && works.length === 0;
  const suggestedTopics = topicPresets.slice(0, 3);
  // On a phone, Back steps one page toward the archive home and stops there:
  // Exit Verse in the Command Panel is the only way out (owner, 23 Oct). Each
  // step goes to the page itself, like Showcase's Back to its wall, not
  // through history: a work or shelf opened from Main (the feed) has no
  // Reader page under it, and a history Back there was absorbed by the
  // Verse's Back seal (owner, 7 Nov). The editor and modals keep their own Back.
  const atHome = nav.section === "archive" && nav.topic === "all" && !activeWork;
  useDismissLayer(isPhone && !compose, atHome && !presentation.panelOrigin ? null : () => {
    if (activeWork) actions.closeWork();
    else if (presentation.panelOrigin) actions.returnToPanel();
    else actions.setTopic("all");
  }, atHome && !presentation.panelOrigin);

  const focusMain = () => {
    const node = focusRefs.mainRef.current;
    if (node) { node.focus(); node.scrollIntoView({ block: "start" }); }
  };

  // The mast: official Verse title far left, sections centred, actions far
  // right, everything on one vertical axis. The decorative mark beside the
  // title is gone — the title itself is now the identity.
  const renderChrome = () => (
    <div className="rd-chrome">
      {/* Every page but the home has a < before the title (owner, 25 Oct). */}
      {isPhone && !compose && (!atHome || presentation.panelOrigin) && <ReaderPhoneBack label={!activeWork && presentation.panelOrigin ? 'Back to Command Panel' : 'Back'} onBack={activeWork ? actions.closeWork : presentation.panelOrigin ? actions.returnToPanel : () => actions.setTopic("all")} />}
      <span className="nm" title={verseTitle}>{verseTitle}</span>
      {isPhone && activeWork && !compose && <ReaderFocusButton onFocus={event => { focusTrigger.current = event.currentTarget; setFocusRequest(count => count + 1); }} />}
      {isPhone && activeWork && !compose && <ReaderWorkOptions work={activeWork} paperMode={paperMode} onPaperChange={setPaperMode}
        {...(capabilities.canManageWorks ? { onEdit: actions.beginCompose, onFeature: actions.featureWork, onArchive: actions.requestArchive,
          onRestore: actions.requestRestore, onDelete: actions.requestDelete } : {})}
        pending={activeMutationPending} />}
      {isPhone && <button type="button" className="rd-phone-menu" data-role="verse-command-launcher"
        onClick={() => verse.emitIntent({ type: "OPEN_COMMAND_PANEL", from: "ReaderFrame", payload: {} })} aria-label="Open Verse menu">
        <VerseCommandIcon />
      </button>}
      <nav className="rd-nav" aria-label="Reader sections">
        {[
          ...READER_SECTIONS,
          ...(!isPhone && capabilities.canManageWorks ? [{ key: "archived", label: "Archived" }] : []),
        ].map((section) => (
          <button key={section.key} type="button" className={nav.section === section.key ? "on" : ""}
            aria-current={nav.section === section.key ? "page" : undefined}
            onClick={() => actions.setSection(section.key)}>{section.label}</button>
        ))}
        {!isPhone && !preview ? (
          <button type="button" className={!capabilities.canEditOwnProfile ? "is-muted" : ""}
            disabled={!capabilities.canEditOwnProfile}
            title={!capabilities.canEditOwnProfile ? "Your Reader profile is the curator profile." : undefined}
            onClick={() => actions.openProfile(server.runtime?.viewer?.subaccountId)}>
            <User size={13} aria-hidden="true" /> Profile
          </button>
        ) : null}
      </nav>
      <div className="rd-mast-acts">
        {capabilities.canManageWorks && !isFirstRun ? (
          <button type="button" className="rd-mastbtn primary" onClick={() => actions.beginCompose(null)}>
            <PenLine size={14} strokeWidth={1.9} aria-hidden="true" /> New work
          </button>
        ) : null}
        {!isFirstRun && !preview && capabilities.canShare === true ? (
          <button type="button" className="rd-mastbtn" onClick={actions.shareArchive}>
            <Share2 size={14} strokeWidth={1.8} aria-hidden="true" /> Share
          </button>
        ) : null}
      </div>
    </div>
  );

  const renderSetup = () => {
    if (isFirstRun) return null;
    if (!capabilities.canManageWorks || !setupVisible || !setupTasks.length) return null;
    // Setup truth is derived from canonical state, so it must not be shown
    // while that state is still arriving.
    if (worksState === "loading" || resourcesState === "loading") return null;
    const complete = setupTasks.filter((task) => task.done).length;
    if (complete === setupTasks.length) return null;
    return (
      // A bounded onboarding PANEL, not a full-width band: the width cap and the
      // centred task grid live in the layout sheet so no screenshot resolution
      // is hard-coded here.
      <ReaderSetupPanel
        setupTasks={setupTasks}
        open={setupOpen}
        onToggleOpen={onToggleSetupOpen}
        onDismiss={() => actions.setSetupVisible(false)}
        onActivate={actions.activateSetupTask}
      />
    );
  };

  const renderTopicRail = () => (
    <ReaderTopicIndex
      topics={topics}
      totalCount={works.length}
      activeTopic={nav.topic}
      onSelect={actions.setTopic}
      orient="row"
    />
  );

  // The Featured spotlight. It sits ABOVE the Works heading/rail so the archive
  // reads Curator → Featured → the full index, and its heading carries the same
  // editorial weight as Works rather than a mono metadata kicker.
  //
  // The topic rail filters the INDEX, not the spotlight. Featuring a work is a
  // standing curatorial statement about the archive as a whole; a reader
  // narrowing the index to one topic has not withdrawn it.
  const renderFeatured = () => {
    if (preview) {
      return (
        <section className="rd-block rd-featured-region" data-role="featured" aria-labelledby="rd-featured-title">
          <div className="rd-sec major rd-feat-heading">
            <h2 id="rd-featured-title">
              <span className="mk" aria-hidden="true"><Star size={26} fill="currentColor" strokeWidth={1.3} /></span>
              Featured
            </h2>
          </div>
          <DraftPlaceholder kind="reader-featured">{preview.copy.featured}</DraftPlaceholder>
        </section>
      );
    }
    if (!featured.length) return null;
    const shown = featured.slice(0, 4);
    return (
      <section className="rd-block rd-featured-region" data-role="featured" aria-labelledby="rd-featured-title">
        <div className="rd-sec major rd-feat-heading">
          <h2 id="rd-featured-title">
            <span className="mk" aria-hidden="true"><Star size={26} fill="currentColor" strokeWidth={1.3} /></span>
            Featured
          </h2>
        </div>
        <div className={`rd-feat${shown.length === 1 ? " solo" : ""}`}>
          {shown.map((work) => (
            <ReaderFeaturedCard key={work.id} work={work} onOpen={actions.openWork} />
          ))}
        </div>
      </section>
    );
  };

  const renderWorksIndex = () => (
    <ReaderWorksIndex
      works={filteredWorks}
      state={worksState}
      errorMessage={worksError}
      ctx={isPhone ? { ...workRowCtx, compact: true } : workRowCtx}
      topic={nav.topic}
      onClearTopic={() => actions.setTopic("all")}
      onCompose={() => actions.beginCompose(null)}
      nextCursor={nextCursor}
      paging={paging}
      onLoadMore={actions.loadMore}
    />
  );

  const renderHome = () => (
    <>
      <header className="rd-mast" data-role="masthead">
        {!isPhone && <div className="lbl"><Library size={12} aria-hidden="true" /> {ui.recipeLabel || "Reader"} · {ui.surfaceLabel || "Archive"}</div>}
        <h1>{archiveTitle}</h1><p className="desc">{archiveDescription}</p>
        {isPhone ? (
          <button type="button" className="rd-compact-curator" onClick={() => actions.setSection("curator")}>
            <span>Curated by</span> <strong>{curator.displayName}</strong>
          </button>
        ) : preview ? (
          // The archive's facets, named and uncounted.
          <p className="line">
            <b>Curator</b><span className="sep" aria-hidden="true" /><span>Works</span>
            <span className="sep" aria-hidden="true" /><span>Topics</span>
            <span className="sep" aria-hidden="true" /><span>References</span>
          </p>
        ) : (
          <p className="line">
            <b>{curator.displayName}</b><span className="sep" aria-hidden="true" />
            <span>{countsKnown ? `${stats.works} works loaded` : "Counting works…"}</span>
            <span className="sep" aria-hidden="true" /><span>{countsKnown ? `${stats.topics} topics loaded` : "Counting topics…"}</span>
            <span className="sep" aria-hidden="true" /><span>{referenceCountKnown ? `${stats.references} references loaded` : "Counting references…"}</span>
          </p>
        )}
        {isPhone && <ReaderNoteSquare notes={notes} canEditNotes={capabilities.canEditNotes} />}
      </header>
      {isFirstRun ? (
        <section className="rd-first rd-ink-first" data-role="reader-first-run" data-owner={capabilities.canManageWorks ? "true" : "false"}
          aria-labelledby="rd-ink-first-title">
          <div className="rd-ink-first-copy">
            <p className="rd-first-label">Opening leaf · the archive is prepared</p>
            <h2 id="rd-ink-first-title">{capabilities.canManageWorks ? "File the first work" : "The first leaf is still open"}</h2>
            <p>{capabilities.canManageWorks
              ? "One title and a body are enough to open this archive. References, featuring and further filing can follow."
              : "This archive has its identity and filing structure, but no work has been published yet."}</p>
            {capabilities.canManageWorks ? (
              <button type="button" className="rd-btn primary" data-focus-key="reader-first-work"
                onClick={() => actions.beginCompose(null)}>
                <PenLine size={14} aria-hidden="true" /> Publish the first work
              </button>
            ) : null}
          </div>
          <div className="rd-ink-first-file" aria-label="Prepared archive filing">
            <span className="rd-first-spine" aria-hidden="true" />
            <div className="rd-first-file-copy">
              <span>Archive description</span>
              <b>{archiveDescription}</b>
            </div>
            {suggestedTopics.length ? (
              <div className="rd-first-suggestions">
                <span>Suggested filing · rename or ignore</span>
                <ul>{suggestedTopics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
              </div>
            ) : null}
          </div>
        </section>
      ) : !isPhone && renderSetup()}
      {isFirstRun ? null : (<>
      {/* Curator card, then References, then the full-width Works index. The
          profile/reference region sits ABOVE Works so the works list can span
          the whole content width beneath it. */}
      {!isPhone && <div className="rd-block rd-curator-notes-grid">
        <ReaderCuratorCard
          identity={identity}
          capabilities={capabilities}
          actions={actions}
          stats={stats}
          countsKnown={countsKnown}
          referenceCountKnown={referenceCountKnown}
        />
        <ReaderNoteBoard notes={notes} canEditNotes={capabilities.canEditNotes} onEdit={actions.openIdentityEditor} />
      </div>}
      {/* Owner-intended reading order: Curator + Notes, then the Featured
          spotlight, then the Works heading/rail and the full index. Feature-first
          SERVER ordering inside the works projection is untouched. */}
      {renderFeatured()}
      <div className="rd-block" data-role="works-index">
        <div className="rd-works-heading">
          <div className="rd-sec major">
            <h2>{nav.topic === "all" ? "Works" : topics.find((topic) => topic.topicKey === nav.topic)?.topic || "Works"}</h2>
            {nav.topic !== "all" ? <button type="button" className="more" onClick={() => actions.setTopic("all")}>
              <ListFilter size={13} aria-hidden="true" /> Clear filter
            </button> : null}
          </div>
          {renderTopicRail()}
        </div>
        {/* Keyed on the topic so React replaces the subtree rather than
            reconciling row-by-row. */}
        <div className="rd-worklist" key={nav.topic} data-role="worklist">{renderWorksIndex()}</div>
      </div></>
      )}
    </>
  );

  const renderCurator = () => (
    <div className="rd-block">
      <ReaderCuratorPage
        identity={identity}
        capabilities={capabilities}
        actions={actions}
        stats={stats}
        countsKnown={countsKnown}
        referenceCountKnown={referenceCountKnown}
      />
    </div>
  );

  const renderReferences = () => <>
    <header className="rd-mast"><div className="lbl"><Library size={12} aria-hidden="true" /> Reference Shelf</div><h1>References</h1>
      <p className="desc">PDFs, source links, files, and notes. Access remains governed by Resource Core.</p></header>
    <ReaderReferenceShelf resources={resources} state={resourcesState} errorMessage={resourcesError}
      onRetry={actions.retryResources} retrying={pending.retryResources === true}
      canManage={capabilities.canManageReferences}
      onOpenResource={actions.openResource} onAddReference={actions.openAddReference} />
    {resourceCursor ? (
      <div className="rd-cactions">
        <button type="button" className="rd-btn" disabled={resourcesPaging} aria-busy={resourcesPaging || undefined}
          onClick={actions.loadMoreResources}>
          {resourcesPaging ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : null}
          {resourcesPaging ? "Loading more references…" : "Load more references"}
        </button>
      </div>
    ) : null}
  </>;

  const renderArchived = () => <>
    <header className="rd-mast"><div className="lbl"><Archive size={12} aria-hidden="true" /> Owner archive</div><h1>Archived works</h1>
      <p className="desc">Soft-archived works are hidden from the published archive and can be restored after current checks pass.</p></header>
    <div className="rd-block">
      {/* The list carries h3 work titles, so it needs its own section heading
          for the level ladder to stay unbroken under the h1 above. */}
      <div className="rd-sec"><h2>Archived works</h2></div>
      <div className="rd-worklist">
        <ReaderWorksIndex
          works={archivedWorks}
          state={archivedState}
          errorMessage={worksError}
          ctx={workRowCtx}
          topic="all"
          archived
          emptyKind="archived"
          skeletonRows={2}
          nextCursor={archivedCursor}
          paging={archivedPaging}
          onLoadMore={actions.loadMoreArchived}
          renderRows={(rows) => rows.map((work) => (
            <ReaderWorkRow key={work.id} work={work} ctx={workRowCtx} archived />
          ))}
        />
      </div>
    </div>
  </>;

  const renderSaved = () => <>
    <header className="rd-mast"><div className="lbl"><Bookmark size={12} aria-hidden="true" /> Your shelf</div><h1>Saved works</h1>
      <p className="desc">Works you saved from this Reader. Archived or inaccessible work is omitted.</p></header>
    <div className="rd-block">
      <div className="rd-sec"><h2>Saved works</h2></div>
      <div className="rd-worklist">
        {preview ? <DraftPlaceholder kind="reader-saved">{preview.copy.saved}</DraftPlaceholder>
          : savedWorks.length ? savedWorks.map((work) => <ReaderWorkRow key={work.id} work={work} ctx={workRowCtx} />)
          : <div className="rd-empty"><div className="ei" aria-hidden="true"><Bookmark size={22} /></div>
            <h3>No saved works</h3><p>Save a work from the archive or reading view to keep it here.</p></div>}
      </div>
    </div>
  </>;

  const renderBody = () => {
    if (compose) {
      return (
        <ReaderComposer mode={compose.mode} draft={draft} topicPresets={topicPresets} resources={resources}
          busy={pending.save === true} offline={!online} error={draftError} onChange={actions.setDraft}
          onCancel={actions.closeCompose} onSubmit={actions.saveDraft} />
      );
    }
    if (activeWork) {
      return (
        <ReaderView work={activeWork} resources={attachedResources}
          phoneReading={isPhone} focusRequest={focusRequest} focusTrigger={focusTrigger}
          resourcesLoading={resourcesState === "loading"} onBack={actions.closeWork}
          onShare={activeWork.archivedAt ? null : actions.shareWork} onOpenResource={actions.openResource}
          paperMode={paperMode} onTogglePaper={setPaperMode}
          onEdit={capabilities.canManageWorks ? actions.beginCompose : null}
          onFeature={capabilities.canManageWorks ? actions.featureWork : null}
          onArchive={capabilities.canManageWorks ? actions.requestArchive : null}
          onRestore={capabilities.canManageWorks ? actions.requestRestore : null}
          onDelete={capabilities.canManageWorks ? actions.requestDelete : null}
          onOpenProfile={actions.openProfile}
          onToggleSave={actions.toggleSave}
          verseTitle={verseTitle}
          savePending={pending[`save-work:${activeWork.id}`] === true}
          discussion={discussion}
          mutationPending={activeMutationPending} />
      );
    }
    if (fatal) {
      return <ReaderFatal message={error} onRetry={actions.retryAll} retrying={pending.retryAll === true} />;
    }
    if (nav.section === "references") return renderReferences();
    if (nav.section === "saved") return renderSaved();
    if (nav.section === "curator") return renderCurator();
    if (nav.section === "archived") return renderArchived();
    return renderHome();
  };

  return (
    <section ref={frameRef} data-field-reveal={isPhone ? "contained" : undefined} className="rd rd-ink" data-recipe="reader" data-reader-surface="true"
      data-reader-layout="ink_archive"
      data-works-state={worksState} data-resources-state={resourcesState}
      // The recipe's own semantic projection. `recipeState.presentation` is
      // null for every unbound archive, so the style is null and the accepted
      // presentation renders untouched. A BOUND archive is marked in the DOM so
      // "bound and clean" is observable and never mistaken for unbound.
      data-design-bound={resolvedDesignStyle ? "true" : undefined}
      style={resolvedDesignStyle || undefined}>
      <a className="rd-skip" href="#rd-main" onClick={(event) => { event.preventDefault(); focusMain(); }}>
        Skip to the archive
      </a>
      {renderChrome()}
      {!online ? <OfflineStrip /> : null}
      <div ref={scrollRef} className="rd-scroll" role="region" aria-label="Scrollable reader content" tabIndex={0}>
        {isPhone ? <VersePullIndicator state={pullState} label="Refreshing the archive" /> : null}
        {/* The Verse shell's one_region stack renders no landmark of its own,
            so Reader owns the single main landmark for this route. */}
        <main className="rd-page" id="rd-main" ref={focusRefs.mainRef} tabIndex={-1} aria-busy={loading || undefined}>
          <div className="rd-live" role="status" aria-live="polite">
            {worksPending && !error ? "Loading the archive…" : ""}
          </div>
          <ReaderNotice notice={notice} onDismiss={actions.clearNotice} />
          {renderBody()}
        </main>
      </div>

      {toast ? <div className="rd-toast" role="status">{toast}</div> : null}

      {overlays}
    </section>
  );
}
