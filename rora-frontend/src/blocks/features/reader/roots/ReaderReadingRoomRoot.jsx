import useMobileViewport from '../../../../main/mobile/useMobileViewport.js';
import ReaderPhoneLayout from './ReaderPhoneLayout.jsx';
// READER LAYOUT — "Reading Room" (reader.layout.reading_room.v1).
//
// Thesis: orientation before consumption. A STANDING EDITORIAL INDEX owns the
// left edge at every desktop band — official Verse identity at its head, the
// sanctioned Reader rooms as ruled index entries with folio numerals and counts,
// then the WHOLE topic vocabulary as permanent orientation, then the curator as a
// footer entry — while the canvas becomes a reading-room spread: archive
// identity, setup, Featured and the Works catalogue in the main column, with the
// curator dossier, the noteboard and the reference shelf standing BESIDE them as
// persistent context rather than a band you scroll past once.
//
// Opening a work swaps the canvas and the index STAYS: a topic or room switch is
// one click from anywhere, including from inside a work.
//
// This root owns no transport, cache, timer, draft, permission or normalization.
// It receives the already-authorized grouped model from `ReaderArchiveHost`, and
// every primitive it places comes from `parts/ReaderParts.jsx`.

import { useEffect, useRef, useState } from "react";
import {
  BookOpen, ChevronRight, Library, Loader2, PenLine, Send as Share2, User,
} from "lucide-react";

import ReaderComposer from "../ReaderComposer.jsx";
import ReaderDialog from "../ReaderDialog.jsx";
import ReaderReferenceShelf, { ReferenceRailPreview } from "../ReaderReferenceShelf.jsx";
import ReaderView from "../ReaderView.jsx";
import {
  BusyStrip, OfflineStrip, ReaderCuratorCard, ReaderCuratorMini, ReaderCuratorPage,
  ReaderFatal, ReaderFeaturedCard, ReaderNoteBoard, ReaderNotice, ReaderSetupPanel,
  ReaderTopicIndex, ReaderWorkRow, ReaderWorksIndex, ScopedFailure,
} from "../parts/ReaderParts.jsx";
import { READER_BAND, READING_ROOM_BAND_MIN, useReaderLayoutBand } from "../presentation/readerLayoutBands.js";
// Track A / A2a — outreach draft preview mode (null for every live archive).
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

export const READING_ROOM_FOCUS_RECOVERY = "#rd-main";

const ROOM_LABEL = {
  archive: "Archive",
  saved: "Saved",
  references: "References",
  curator: "Curator",
  archived: "Archived",
};

function ReaderReadingRoomDesktopRoot({
  server, semantic, presentation, actions, derived, identity,
  paperMode, setPaperMode, resolvedDesignStyle, focusRefs, overlays, ui,
  setupOpen, onToggleSetupOpen, workRowCtx,
}) {
  const {
    works, archivedWorks, savedWorks, resources, loading, paging, nextCursor,
    archivedCursor, archivedPaging, resourceCursor, resourcesPaging,
    error, worksError, resourcesError, online,
  } = server;
  const { capabilities, topicPresets, setupTasks } = semantic;
  const { nav, activeWork, compose, draft, dirty, draftError, pending, discussion, setupVisible, toast, notice } = presentation;
  const {
    featured, topics, filteredWorks, attachedResources, stats, countsKnown, referenceCountKnown,
    worksState, resourcesState, archivedState, worksPending, fatal, activeMutationPending,
  } = derived;
  const { verseTitle, archiveTitle, archiveDescription, curator, notes } = identity;
  // In a draft preview the room shows its whole prepared structure, with
  // placeholders where content will go — never the reserved-desk first run.
  const preview = useDraftPreview();
  const isFirstRun = !preview && nav.section === "archive" && nav.topic === "all"
    && worksState === "empty" && works.length === 0;
  const suggestedTopics = topicPresets.slice(0, 3);

  const rootRef = useRef(null);
  const indexTriggerRef = useRef(null);
  const band = useReaderLayoutBand(rootRef, READING_ROOM_BAND_MIN);
  // Modality is SEMANTIC, never inferred from computed CSS: below 980 the index
  // is a summoned modal sheet, and below 700 its trigger lives in the dock bar.
  const compact = band === READER_BAND.B4 || band === READER_BAND.B5 || band === READER_BAND.B6;
  const phone = band === READER_BAND.B5 || band === READER_BAND.B6;
  const featuredPreviewOn = band === READER_BAND.B1 || band === READER_BAND.B2;

  // Local presentational state only. It is never a URL coordinate, so a reload
  // or a deep link can never land on "index open".
  const [sheetOpen, setSheetOpen] = useState(false);
  useEffect(() => { if (!compact) setSheetOpen(false); }, [compact]);

  const focusMain = () => {
    const node = focusRefs.mainRef.current;
    if (node) { node.focus(); node.scrollIntoView({ block: "start" }); }
  };

  // Every index entry moves the SAME semantic coordinates the canonical mast
  // moves. Closing the sheet afterwards is presentation, not navigation.
  const goSection = (key) => { actions.setSection(key); setSheetOpen(false); };
  const goTopic = (key) => { actions.setTopic(key); setSheetOpen(false); };

  const rooms = [
    { key: "archive", folio: "01", count: preview ? "" : countsKnown ? works.length : "—" },
    { key: "saved", folio: "02", count: preview ? "" : savedWorks.length },
    { key: "references", folio: "03", count: preview ? "" : referenceCountKnown ? resources.length : "—" },
    { key: "curator", folio: "04", count: "" },
    ...(capabilities.canManageWorks
      ? [{ key: "archived", folio: "05", count: archivedState === "loading" ? "—" : archivedWorks.length }]
      : []),
  ];
  const profileFolio = capabilities.canManageWorks ? "06" : "05";

  const indexBody = (
    <div className="ra-index-scroll">
      <nav className="ra-rooms" aria-label="Reader sections">
        <div className="ra-rgrp">Rooms</div>
        {rooms.map((room) => (
          <button key={room.key} type="button"
            className={`ra-ix${nav.section === room.key && !activeWork && !compose ? " on" : ""}`}
            aria-current={nav.section === room.key ? "page" : undefined}
            onClick={() => goSection(room.key)}>
            <i aria-hidden="true">{room.folio}</i>
            <span className="lb">{ROOM_LABEL[room.key]}</span>
            <span className="ct">{room.count}</span>
          </button>
        ))}
        {!preview ? <button type="button" className={`ra-ix${!capabilities.canEditOwnProfile && !capabilities.canEditCuratorProfile ? " is-muted" : ""}`}
          disabled={!capabilities.canEditOwnProfile && !capabilities.canEditCuratorProfile}
          title={!capabilities.canEditOwnProfile && !capabilities.canEditCuratorProfile
            ? "Your Reader profile is the curator profile." : undefined}
          onClick={() => {
            setSheetOpen(false);
            if (capabilities.canEditCuratorProfile) { actions.setSection("curator"); actions.openCuratorEditor(); }
            else actions.openProfile(server.runtime?.viewer?.subaccountId);
          }}>
          <i aria-hidden="true">{profileFolio}</i>
          <span className="lb">{capabilities.canEditCuratorProfile ? "Identity & profile" : "Your profile"}</span>
          <span className="ct" aria-hidden="true"><User size={12} /></span>
        </button> : null}
      </nav>
      <div className="ra-itopics">
        <ReaderTopicIndex
          topics={topics}
          totalCount={works.length}
          activeTopic={nav.topic}
          onSelect={goTopic}
          orient="column"
          label="Topics"
        />
      </div>
      <div className="ra-ifoot">
        <ReaderCuratorMini identity={identity} onOpen={() => goSection("curator")} />
      </div>
    </div>
  );

  const indexHead = (
    <div className="ra-ihead">
      <div className="rd-kick"><Library size={11} aria-hidden="true" /> {ui.recipeLabel || "Reader"} · {ui.surfaceLabel || "Archive"}</div>
      <h2 className="nm" title={verseTitle}>{verseTitle}</h2>
      <div className="ra-iacts">
        {capabilities.canManageWorks && !isFirstRun ? (
          <button type="button" className="rd-mastbtn primary" onClick={() => actions.beginCompose(null)}>
            <PenLine size={14} strokeWidth={1.9} aria-hidden="true" /> New work
          </button>
        ) : null}
        {!isFirstRun && !preview && capabilities.canShare === true ? (
          <button type="button" className="rd-mastbtn" onClick={actions.shareArchive}>
            <Share2 size={13} strokeWidth={1.8} aria-hidden="true" /> Share
          </button>
        ) : null}
      </div>
    </div>
  );

  /* ── main-column regions ───────────────────────────────────────────────── */

  const worksHeading = (label) => (
    <div className="ra-sec">
      <h2>{label}</h2>
      <span className="ct">
        {preview
          ? (nav.topic !== "all" ? topics.find((t) => t.topicKey === nav.topic)?.topic || nav.topic : "All topics")
          : <>
            {worksState === "loading" ? "loading" : `${filteredWorks.length} in view`}
            {nav.topic !== "all" ? ` · ${topics.find((t) => t.topicKey === nav.topic)?.topic || nav.topic}` : ""}
          </>}
      </span>
      {worksState === "refreshing" ? (
        <span className="ct rf"><Loader2 size={12} className="rd-skel-spin" aria-hidden="true" /> refreshing</span>
      ) : null}
    </div>
  );

  const worksRegion = (
    <section className="ra-block" data-role="works-index">
      {worksHeading("Works")}
      {/* On compact bands the standing index is a summoned sheet, so the
          horizontal rail is rendered above Works as well — every topic stays
          one control away without opening anything. */}
      {compact ? (
        <div className="ra-compactrail">
          <ReaderTopicIndex
            topics={topics}
            totalCount={works.length}
            activeTopic={nav.topic}
            onSelect={actions.setTopic}
            orient="row"
          />
        </div>
      ) : null}
      <div className="rd-worklist" key={nav.topic} data-role="worklist">
        <ReaderWorksIndex
          works={filteredWorks}
          state={worksState}
          errorMessage={worksError}
          ctx={workRowCtx}
          topic={nav.topic}
          onClearTopic={() => actions.setTopic("all")}
          onCompose={() => actions.beginCompose(null)}
          nextCursor={nextCursor}
          paging={paging}
          onLoadMore={actions.loadMore}
        />
      </div>
    </section>
  );

  const archiveMain = (
    <>
      <header className="ra-idband" data-role="masthead" data-region="archive_identity">
        <div className="rd-kick">Archive identity</div>
        <h1>{archiveTitle}</h1>
        <p className="ra-desc">{archiveDescription}</p>
        <p className="ra-line">
          {preview ? <>
            <b>Curator</b><span className="sep" aria-hidden="true" /><span>Works</span>
            <span className="sep" aria-hidden="true" /><span>Topics</span>
            <span className="sep" aria-hidden="true" /><span>References</span>
          </> : <>
            <b>{curator.displayName}</b><span className="sep" aria-hidden="true" />
            <span>{countsKnown ? `${stats.works} works loaded` : "Counting works…"}</span>
            <span className="sep" aria-hidden="true" /><span>{countsKnown ? `${stats.topics} topics loaded` : "Counting topics…"}</span>
            <span className="sep" aria-hidden="true" /><span>{referenceCountKnown ? `${stats.references} references loaded` : "Counting references…"}</span>
          </>}
          {capabilities.canEditArchiveIdentity ? (
            <button type="button" className="rd-alink ed" onClick={actions.openIdentityEditor}>
              <PenLine size={11} aria-hidden="true" /> Edit archive identity
            </button>
          ) : null}
        </p>
      </header>
      {isFirstRun ? (
        <section className="ra-first" data-role="reader-first-run" data-owner={capabilities.canManageWorks ? "true" : "false"}
          aria-labelledby="ra-first-title">
          <div className="ra-first-desk" aria-hidden="true">
            <span className="lamp" /><span className="blotter" /><span className="page" />
          </div>
          <div className="ra-first-copy">
            <p className="rd-first-label">Reading desk · reserved</p>
            <h2 id="ra-first-title">{capabilities.canManageWorks ? "Place the first work on the desk" : "The reading desk is waiting"}</h2>
            <p>{capabilities.canManageWorks
              ? "Publish one work and it will enter the standing index, the desk and the archive together."
              : "The room is prepared for reading, but the curator has not placed a work here yet."}</p>
            {suggestedTopics.length ? (
              <div className="ra-first-index">
                <span>Suggested index · rename or ignore</span>
                <ol>{suggestedTopics.map((topic, index) => <li key={topic}><i>{String(index + 1).padStart(2, "0")}</i>{topic}</li>)}</ol>
              </div>
            ) : null}
            {capabilities.canManageWorks ? (
              <button type="button" className="rd-btn primary" onClick={() => actions.beginCompose(null)}>
                <PenLine size={14} aria-hidden="true" /> Publish the first work
              </button>
            ) : null}
          </div>
        </section>
      ) : <>{renderSetup()}
      <section className="ra-block" data-role="featured">
        <div className="ra-sec">
          <h2>Featured</h2>
          {!preview ? <span className="ct">{featured.length} of {countsKnown ? works.length : "—"}</span> : null}
        </div>
        {preview ? (
          <DraftPlaceholder kind="reader-featured">{preview.copy.featured}</DraftPlaceholder>
        ) : featured.length === 0 ? (
          <div className="rd-empty ra-featempty">
            <p>{capabilities.canManageWorks
              ? "Nothing is featured yet. Feature a work from the index below and it leads this shelf."
              : "The curator has not featured a work."}</p>
          </div>
        ) : (
          <div className="ra-feat">
            {featured.slice(0, 4).map((work) => (
              <ReaderFeaturedCard key={work.id} work={work} onOpen={actions.openWork} preview={featuredPreviewOn} />
            ))}
          </div>
        )}
        <p className="ra-shelfnote">
          Featured and Works are parallel shelves in this room — the catalogue is never below the fold of a promoted work.
        </p>
      </section>
      {worksRegion}</>}
    </>
  );

  function renderSetup() {
    if (isFirstRun) return null;
    if (!capabilities.canManageWorks || !setupVisible || !setupTasks.length) return null;
    if (worksState === "loading" || resourcesState === "loading") return null;
    const complete = setupTasks.filter((task) => task.done).length;
    if (complete === setupTasks.length) return null;
    return (
      <div className="ra-block">
        <ReaderSetupPanel
          setupTasks={setupTasks}
          open={phone ? setupOpen : true}
          onToggleOpen={onToggleSetupOpen}
          onDismiss={() => actions.setSetupVisible(false)}
          onActivate={actions.activateSetupTask}
          collapsible={phone}
        />
      </div>
    );
  }

  const contextColumn = (
    <div className="ra-ctx" data-role="archive-context">
      {compact ? <div className="ra-ctxh ra-ctx-wide">Archive context</div> : null}
      <ReaderNoteBoard notes={notes} canEditNotes={capabilities.canEditNotes} onEdit={actions.openIdentityEditor} />
      <div className="ra-ctx-wide">
        <ReaderCuratorCard
          identity={identity}
          capabilities={capabilities}
          actions={actions}
          stats={stats}
          countsKnown={countsKnown}
          referenceCountKnown={referenceCountKnown}
        />
      </div>
      <section className="ra-refrail">
        <div className="ra-ctxh">Reference shelf</div>
        {resourcesState === "failed" ? (
          <ScopedFailure
            title="The reference shelf could not be loaded"
            message={resourcesError}
            onRetry={actions.retryResources}
            retrying={pending.retryResources === true}
          />
        ) : (
          <ReferenceRailPreview
            resources={resources}
            state={resourcesState}
            errorMessage={resourcesError}
            onRetry={actions.retryResources}
            retrying={pending.retryResources === true}
            onOpen={actions.openResource}
            onViewAll={() => actions.setSection("references")}
          />
        )}
        <button type="button" className="rd-alink" onClick={() => actions.setSection("references")}>
          Open the shelf <ChevronRight size={11} aria-hidden="true" />
        </button>
      </section>
    </div>
  );

  const roomHeader = (kicker, title, description) => (
    <header className="ra-idband ra-roomhead">
      <div className="rd-kick">{kicker}</div>
      <h1>{title}</h1>
      <p className="ra-desc">{description}</p>
    </header>
  );

  const renderBody = () => {
    if (fatal) {
      return <ReaderFatal message={error} onRetry={actions.retryAll} retrying={pending.retryAll === true} />;
    }
    if (compose) {
      return (
        <div className="ra-readpad">
          {dirty ? (
            <p className="ra-draftstrip" role="status">
              Draft protected — moving room, changing topic or going back asks before discarding.
            </p>
          ) : null}
          <ReaderComposer mode={compose.mode} draft={draft} topicPresets={topicPresets} resources={resources}
            busy={pending.save === true} offline={!online} error={draftError} onChange={actions.setDraft}
            onCancel={actions.closeCompose} onSubmit={actions.saveDraft} />
        </div>
      );
    }
    if (activeWork) {
      return (
        <div className="ra-readpad">
          <ReaderView work={activeWork} resources={attachedResources}
            resourcesLoading={resourcesState === "loading"} onBack={actions.closeWork}
            onShare={activeWork.archivedAt ? null : actions.shareWork} onOpenResource={actions.openResource}
            paperMode={paperMode} onTogglePaper={setPaperMode}
            onEdit={capabilities.canManageWorks ? actions.beginCompose : null}
            onArchive={capabilities.canManageWorks ? actions.requestArchive : null}
            onRestore={capabilities.canManageWorks ? actions.requestRestore : null}
            onDelete={capabilities.canManageWorks ? actions.requestDelete : null}
            onOpenProfile={actions.openProfile}
            onToggleSave={actions.toggleSave}
            savePending={pending[`save-work:${activeWork.id}`] === true}
            discussion={discussion}
            mutationPending={activeMutationPending} />
        </div>
      );
    }
    if (nav.section === "references") {
      return (
        <div className="ra-room">
          {roomHeader("Reference shelf", "References",
            "PDFs, source links, files and notes. Access remains governed by Resource Core.")}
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
        </div>
      );
    }
    if (nav.section === "curator") {
      return (
        <div className="ra-room">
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
    }
    if (nav.section === "saved") {
      return (
        <div className="ra-room">
          {roomHeader("Your shelf", "Saved works",
            "Works you saved from this Reader. Archived or inaccessible work is omitted.")}
          <section className="ra-block">
            <div className="ra-sec"><h2>Saved works</h2>{!preview ? <span className="ct">{savedWorks.length} in view</span> : null}</div>
            <div className="rd-worklist" data-role="worklist">
              {preview ? <DraftPlaceholder kind="reader-saved">{preview.copy.saved}</DraftPlaceholder> : savedWorks.length
                ? savedWorks.map((work) => <ReaderWorkRow key={work.id} work={work} ctx={workRowCtx} />)
                : (
                  <div className="rd-empty">
                    <div className="ei" aria-hidden="true"><BookOpen size={22} /></div>
                    <h3>No saved works</h3><p>Save a work from the archive or reading view to keep it here.</p>
                  </div>
                )}
            </div>
          </section>
        </div>
      );
    }
    if (nav.section === "archived") {
      return (
        <div className="ra-room">
          {roomHeader("Owner only", "Archived works",
            "Withdrawn works, visible to you alone. Restoring returns a work to the active archive, unfeatured.")}
          <section className="ra-block">
            <div className="ra-sec"><h2>Archived works</h2></div>
            <div className="rd-worklist" data-role="worklist">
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
          </section>
        </div>
      );
    }
    return (
      <div className="ra-spread">
        <div className="ra-main">{archiveMain}</div>
        {contextColumn}
      </div>
    );
  };

  const whereLabel = activeWork
    ? activeWork.title
    : compose
      ? (compose.mode === "edit" ? "Editing work" : "New work")
      : nav.section === "archive"
        ? (nav.topic === "all"
          ? "Archive · All works"
          : `Archive · ${topics.find((t) => t.topicKey === nav.topic)?.topic || nav.topic}`)
        : ROOM_LABEL[nav.section] || "Archive";

  return (
    <section ref={rootRef} className="rd rd-reading-room ra" data-recipe="reader" data-reader-surface="true"
      data-reader-layout="reading_room" data-b={band}
      data-works-state={worksState} data-resources-state={resourcesState}
      data-design-bound={resolvedDesignStyle ? "true" : undefined}
      style={resolvedDesignStyle || undefined}>
      <a className="rd-skip" href="#rd-main" onClick={(event) => { event.preventDefault(); focusMain(); }}>
        Skip to the archive
      </a>

      {/* Compact identity row. On the two phone bands it carries the official
          Verse title and NOTHING else (R-11 avoided structurally: there is no
          second rectangle on this row to collide with), and every control moves
          to the bottom dock bar. */}
      {compact ? (
        <header className="ra-topbar">
          <h2 className="nm" title={verseTitle}>{verseTitle}</h2>
          {!phone ? (
            <div className="ra-topacts">
              <button type="button" className="rd-mastbtn sm" ref={indexTriggerRef}
                aria-expanded={sheetOpen} onClick={() => setSheetOpen(true)}>
                Index
              </button>
              {capabilities.canManageWorks && !isFirstRun ? (
                <button type="button" className="rd-mastbtn sm primary" onClick={() => actions.beginCompose(null)}>
                  <PenLine size={13} aria-hidden="true" /> New work
                </button>
              ) : null}
              {!isFirstRun && !preview && capabilities.canShare === true ? <button type="button" className="rd-mastbtn sm" onClick={actions.shareArchive}>
                <Share2 size={13} aria-hidden="true" /> Share
              </button> : null}
            </div>
          ) : null}
        </header>
      ) : null}

      {!online ? <OfflineStrip /> : null}
      {loading && !server.runtime ? (
        <BusyStrip label="Resolving this archive — identity first, then works and references." />
      ) : null}

      <div className="ra-shell">
        {!compact ? (
          <aside className="ra-index" aria-label="Archive index">
            {indexHead}
            {indexBody}
          </aside>
        ) : null}
        <div className="ra-canvas rd-scroll" role="region" aria-label="Scrollable reader content" tabIndex={0}>
          <main id="rd-main" className="ra-page" ref={focusRefs.mainRef} tabIndex={-1} aria-busy={loading || undefined}>
            <div className="rd-live" role="status" aria-live="polite">
              {worksPending ? "Loading the archive…" : ""}
            </div>
            <ReaderNotice notice={notice} onDismiss={actions.clearNotice} />
            {renderBody()}
          </main>
        </div>
      </div>

      {phone ? (
        <nav className="ra-dockbar" aria-label="Archive navigation">
          <button type="button" className="rd-mastbtn sm" ref={indexTriggerRef}
            aria-expanded={sheetOpen} onClick={() => setSheetOpen(true)}>
            <span className="lb">Index</span>
          </button>
          <span className="ra-dock-where"><b>{whereLabel}</b></span>
          {capabilities.canManageWorks && !isFirstRun ? (
            <button type="button" className="rd-mastbtn sm primary" onClick={() => actions.beginCompose(null)}>
              <PenLine size={14} aria-hidden="true" /><span className="lb">New</span>
            </button>
          ) : !capabilities.canManageWorks && !isFirstRun && !preview && capabilities.canShare === true ? (
            <button type="button" className="rd-mastbtn sm" onClick={actions.shareArchive}>
              <Share2 size={14} aria-hidden="true" /><span className="lb">Share</span>
            </button>
          ) : null}
        </nav>
      ) : null}

      {/* The summoned index. It is the SAME `ReaderDialog` contract every other
          Reader overlay uses — real dialog semantics, contained Tab/Shift+Tab,
          safe Escape, inert background, exact trigger restoration — so nothing
          about modality is invented here. */}
      {compact && sheetOpen ? (
        <ReaderDialog title="Archive index" className="rd-sheet at-start ra-sheet"
          onClose={() => setSheetOpen(false)}>
          <div className="ra-index ra-index-insheet">
            <div className="ra-iacts ra-sheetacts">
              {capabilities.canManageWorks ? (
                <button type="button" className="rd-mastbtn primary" onClick={() => { actions.beginCompose(null); setSheetOpen(false); }}>
                  <PenLine size={14} aria-hidden="true" /> New work
                </button>
              ) : null}
              {!preview && capabilities.canShare === true ? (
                <button type="button" className="rd-mastbtn" onClick={() => { actions.shareArchive(); setSheetOpen(false); }}>
                  <Share2 size={13} aria-hidden="true" /> Share
                </button>
              ) : null}
            </div>
            {indexBody}
          </div>
        </ReaderDialog>
      ) : null}

      {toast ? <div className="rd-toast" role="status">{toast}</div> : null}

      {overlays}
    </section>
  );
}

export default function ReaderReadingRoomRoot(props) {
  const { isPhone } = useMobileViewport();
  const preview = useDraftPreview();
  return isPhone && !preview ? <ReaderPhoneLayout {...props} layout="reading_room" /> : <ReaderReadingRoomDesktopRoot {...props} />;
}
