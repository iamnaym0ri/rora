import { canShareRecipeWork } from "../../recipeShare.js";
import useMobileViewport from '../../../../main/mobile/useMobileViewport.js';
import ReaderPhoneLayout from './ReaderPhoneLayout.jsx';
import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
// READER LAYOUT — "Broadsheet" (reader.layout.broadsheet.v1).
//
// Thesis: the publication leads. There is no navigation furniture on the first
// screen beyond a 56px ribbon — the featured work opens the archive at full
// editorial scale with its topic, curator, date, reading time and live presence,
// and the reader can BEGIN READING from the first viewport. Everything that
// ORIENTS — the archive's own identity, the catalogue, the curator colophon, the
// sources — sits BELOW the lead in printed-sheet order, and the destination index
// is summoned on demand rather than standing permanently.
//
// Opening a work is a full-canvas takeover plus a bounded continuation strip.
// Focus remains the SHARED modal reading state and stays visibly and
// semantically distinct from an ordinary open work.
//
// This root owns no transport, cache, timer, draft, permission or normalization.
// It receives the already-authorized grouped model from `ReaderArchiveHost`, and
// every primitive it places comes from `parts/ReaderParts.jsx`.

import { useRef, useState } from "react";
import {
  BookOpen, Bookmark, ChevronLeft, ChevronRight, Clock, Loader2, PenLine, Send as Share2, Star, User, Users,
} from "lucide-react";

import ReaderComposer from "../ReaderComposer.jsx";
import ReaderDialog from "../ReaderDialog.jsx";
import ReaderReferenceShelf, { ReferenceRailPreview } from "../ReaderReferenceShelf.jsx";
import ReaderView from "../ReaderView.jsx";
import { formatWorkDate, readingMinutes } from "../readerWork.js";
import { readerPresenceCopy } from "../readerRuntimeModel.js";
import {
  BusyStrip, OfflineStrip, ReaderCuratorCard, ReaderCuratorPage, ReaderFatal,
  ReaderNoteBoard, ReaderNotice, ReaderSetupPanel, ReaderTopicIndex, ReaderWorkRow,
  ReaderWorksEmpty, ReaderWorksIndex, ScopedFailure, WorksSkeleton, readerAvatarSrc,
} from "../parts/ReaderParts.jsx";
import { BROADSHEET_BAND_MIN, READER_BAND, useReaderLayoutBand } from "../presentation/readerLayoutBands.js";
// Track A / A2a — outreach draft preview mode (null for every live archive).
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

export const BROADSHEET_FOCUS_RECOVERY = "#rd-main";

const ROOM_LABEL = {
  archive: "Archive",
  saved: "Saved",
  references: "References",
  curator: "Curator",
  archived: "Archived",
};

function ReaderBroadsheetDesktopRoot({
  server, semantic, presentation, actions, derived, identity,
  paperMode, setPaperMode, resolvedDesignStyle, focusRefs, overlays,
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
    sortedWorks, featured, topics, filteredWorks, attachedResources, stats,
    countsKnown, referenceCountKnown, worksState, resourcesState, archivedState,
    worksPending, fatal, activeMutationPending,
  } = derived;
  const { verseTitle, archiveTitle, archiveDescription, curator, notes } = identity;
  // In a draft preview the edition shows its whole prepared structure, with
  // placeholders where content will go — never "edition zero".
  const preview = useDraftPreview();
  const isFirstRun = !preview && nav.section === "archive" && nav.topic === "all"
    && worksState === "empty" && works.length === 0;
  const suggestedTopics = topicPresets.slice(0, 3);

  const rootRef = useRef(null);
  const band = useReaderLayoutBand(rootRef, BROADSHEET_BAND_MIN);
  const phone = band === READER_BAND.B5 || band === READER_BAND.B6;
  // The catalogue steps 3 → 2 → 1 columns on the SAME content-pressure
  // boundaries the stylesheet uses, so the rendered column count and the ruled
  // grid can never disagree.
  const columns = phone ? 1 : (band === READER_BAND.B1 || band === READER_BAND.B2) ? 3 : 2;

  // Local presentational state only. It is never a URL coordinate, so a reload
  // or a deep link can never land on "index open".
  const [sheetOpen, setSheetOpen] = useState(false);

  const focusMain = () => {
    const node = focusRefs.mainRef.current;
    if (node) { node.focus(); node.scrollIntoView({ block: "start" }); }
  };

  const goSection = (key) => { actions.setSection(key); setSheetOpen(false); };
  const goTopic = (key) => { actions.setTopic(key); setSheetOpen(false); };

  // The lead is the archive's own promotion when there is one, and otherwise the
  // most recent work. It is never invented: an archive with no works at all
  // renders the shared empty state in the stage's place.
  const lead = featured[0] || sortedWorks[0] || null;
  const alsoInEdition = [
    ...featured.slice(1),
    ...sortedWorks.filter((work) => work !== lead && !work.featured),
  ].slice(0, 3);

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

  /* ── the lead stage ────────────────────────────────────────────────────── */

  const renderStage = () => {
    if (preview) {
      // The lead stage as structure: the folio, the lead column and the
      // edition column keep their places; what they will hold is described.
      return (
        <section className="rb-stage" data-region="featured_work" data-draft-preview="true" aria-labelledby="rb-lead-title">
          <div className="rb-folio" aria-hidden="true">
            <span className="no">01</span>
            <span className="lb">Featured<br />lead</span>
          </div>
          <div className="rb-lead">
            <div className="rd-kick">Featured · lead work</div>
            <h1 id="rb-lead-title" className="rd-sr">Lead work</h1>
            <DraftPlaceholder kind="reader-lead" className="is-lead">{preview.copy.lead}</DraftPlaceholder>
          </div>
          <div className="rb-side">
            <section>
              <div className="rb-sh">Also in this edition</div>
              <DraftPlaceholder kind="reader-edition" compact>{preview.copy.alsoInEdition}</DraftPlaceholder>
            </section>
            <ReaderNoteBoard notes={notes} canEditNotes={false} onEdit={actions.openIdentityEditor} />
          </div>
        </section>
      );
    }
    if (worksState === "failed") {
      return (
        <section className="rb-stage rb-stage-failed" aria-label="Featured publication">
          <div className="rb-lead">
            <ScopedFailure
              title="The lead publication could not be loaded"
              message={`${worksError} The archive identity, curator colophon and reference shelf below are unaffected.`}
              onRetry={actions.retryWorks}
              retrying={pending.retryWorks === true}
            />
          </div>
        </section>
      );
    }
    if (worksState === "loading") {
      return (
        <section className="rb-stage" aria-label="Featured publication">
          <div className="rb-folio" aria-hidden="true"><span className="no">—</span><span className="lb">Featured<br />loading</span></div>
          <div className="rb-lead"><WorksSkeleton rows={2} /></div>
          <div className="rb-side"><div className="rb-sh">Also in this edition</div><WorksSkeleton rows={1} /></div>
        </section>
      );
    }
    if (!lead) {
      return (
        <section className="rb-first" data-role="reader-first-run" data-owner={capabilities.canManageWorks ? "true" : "false"}
          aria-labelledby="rb-first-title">
          <div className="rb-first-folio" aria-hidden="true"><b>00</b><span>Opening<br />edition</span></div>
          <div className="rb-first-copy">
            <p className="rd-first-label">Edition zero · ready for press</p>
            <h1 id="rb-first-title">{capabilities.canManageWorks ? "Set the first story" : "This edition has not gone to press"}</h1>
            <p>{capabilities.canManageWorks
              ? "A title and a body will establish the lead. The rest of the edition can grow around it."
              : "The publication has its name and editorial shape, but no work has been issued yet."}</p>
            {capabilities.canManageWorks ? (
              <button type="button" className="rd-mastbtn primary" onClick={() => actions.beginCompose(null)}>
                <PenLine size={14} aria-hidden="true" /> Publish the first work
              </button>
            ) : null}
          </div>
          <div className="rb-first-columns">
            <span className="rule" aria-hidden="true" /><span className="rule" aria-hidden="true" />
            {suggestedTopics.length ? (
              <div className="rb-first-index">
                <span>Suggested desks · rename or ignore</span>
                <ul>{suggestedTopics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
              </div>
            ) : null}
          </div>
        </section>
      );
    }
    const presenceCopy = readerPresenceCopy(lead.presence);
    const bodyPreview = String(lead.body || "").replace(/\s+/g, " ").trim();
    return (
      <section className="rb-stage" data-region="featured_work" aria-labelledby="rb-lead-title">
        <div className="rb-folio" aria-hidden="true">
          <span className="no">{featured.length ? "01" : "—"}</span>
          <span className="lb">{featured.length ? "Featured" : "Latest"}<br />{lead.topic}</span>
          <span className="lb dt">{formatWorkDate(lead.publishedAt)}<br />{readingMinutes(lead)} min</span>
        </div>
        <div className="rb-lead">
          <div className="rd-kick">{featured.length ? "Featured" : "Latest work"} · {lead.topic}</div>
          <h1 id="rb-lead-title">{lead.title}</h1>
          {lead.excerpt ? <p className="deck">{lead.excerpt}</p> : null}
          <div className="rb-byline">
            <span className="au">
              <span className="av" aria-hidden="true">
                {readerAvatarSrc(curator.avatar)
                  ? <ProtectedImage src={readerAvatarSrc(curator.avatar)} alt="" />
                  : String(curator.displayName || "C").charAt(0).toUpperCase()}
              </span>
              {lead.author?.subaccountId ? (
                <button type="button" className="rd-profile-link" onClick={() => actions.openProfile(lead.author.subaccountId)}>
                  <b>{lead.author?.name || curator.displayName}</b>
                </button>
              ) : <b>{lead.author?.name || curator.displayName}</b>}
            </span>
            <span aria-hidden="true">·</span><span>{formatWorkDate(lead.publishedAt)}</span>
            <span aria-hidden="true">·</span>
            <span className="rd-rt"><Clock size={12} aria-hidden="true" /> {readingMinutes(lead)} min</span>
            {lead.visibility !== "public" ? (
              <><span aria-hidden="true">·</span>
                <span className={`rd-vis ${lead.visibility === "private" ? "private" : "members"}`}>
                  {lead.visibility === "private" ? "Private" : "Members"}
                </span></>
            ) : null}
            {lead.discussionEnabled ? (
              <><span aria-hidden="true">·</span><span>{lead.discussion?.total || 0} in discussion</span></>
            ) : null}
            {presenceCopy ? (
              <span className="rd-presence pr"><Users size={12} aria-hidden="true" /> {presenceCopy}</span>
            ) : null}
          </div>
          <div className="rb-acts">
            <button type="button" className="rd-mastbtn primary" onClick={() => actions.openWork(lead)}>
              <BookOpen size={14} aria-hidden="true" /> Begin reading
            </button>
            <button type="button" className="rd-mastbtn" onClick={() => actions.toggleSave(lead)}
              disabled={pending[`save-work:${lead.id}`] === true}>
              <Bookmark size={13} fill={lead.saved ? "currentColor" : "none"} aria-hidden="true" />
              {lead.saved ? "Saved" : "Save"}
            </button>
            {canShareRecipeWork(lead) ? <button type="button" className="rd-mastbtn" onClick={() => actions.shareWork(lead)}>
              <Share2 size={13} aria-hidden="true" /> Share
            </button> : null}
            {capabilities.canManageWorks && !phone ? (
              <>
                <button type="button" className="rd-mastbtn" onClick={() => actions.beginCompose(lead)}>
                  <PenLine size={13} aria-hidden="true" /> Edit
                </button>
                <button type="button" className="rd-mastbtn" onClick={() => actions.featureWork(lead)}
                  aria-busy={pending[`${lead.id}:feature`] === true || undefined}>
                  <Star size={13} fill={lead.featured ? "currentColor" : "none"} aria-hidden="true" />
                  {lead.featured ? "Unfeature" : "Feature"}
                </button>
              </>
            ) : null}
          </div>
          {bodyPreview ? <p className="rb-pv">{bodyPreview}</p> : null}
        </div>
        <div className="rb-side">
          <section>
            <div className="rb-sh">Also in this edition</div>
            {alsoInEdition.length ? (
              <div className="rb-also">
                {alsoInEdition.map((work) => (
                  <button key={work.id} type="button" className="rb-alsoe" onClick={() => actions.openWork(work)}>
                    <span className="k">{work.featured ? "Featured · " : ""}{work.topic}</span>
                    <span className="t">{work.title}</span>
                    <span className="m">
                      {formatWorkDate(work.publishedAt)} · {readingMinutes(work)} min
                      {work.discussionEnabled && work.discussion?.total ? ` · ${work.discussion.total} responses` : ""}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="rb-alsoempty">Nothing else has been published in this edition yet.</p>
            )}
          </section>
          <ReaderNoteBoard notes={notes} canEditNotes={capabilities.canEditNotes} onEdit={actions.openIdentityEditor} />
        </div>
      </section>
    );
  };

  /* ── the catalogue ─────────────────────────────────────────────────────── */

  // Column-ruled, but the SAME rows, the SAME normalized work shape and the SAME
  // action meanings as every other index. The grid always exists — at one column
  // it is simply a one-track grid — so the rendered column count is observable
  // and can never disagree with the stylesheet.
  const catalogueRows = (rows) => {
    const buckets = Array.from({ length: columns }, () => []);
    rows.forEach((work, index) => { buckets[index % columns].push(work); });
    return (
      <div className="rb-cols" data-columns={columns}>
        {buckets.map((bucket, index) => (
          <div className="rb-col" key={index}>
            {bucket.map((work) => <ReaderWorkRow key={work.id} work={work} ctx={workRowCtx} columns />)}
          </div>
        ))}
      </div>
    );
  };

  const renderCatalogue = ({ heading, rows, state, emptyKind = null, archived = false, cursor = null, pagingNow = false, onMore = null }) => (
    <section className="rb-cat" data-role="works-index">
      <div className="rb-cath">
        <h2>{heading}</h2>
        <span className="ct">
          {preview
            ? (nav.topic !== "all" ? topics.find((t) => t.topicKey === nav.topic)?.topic || nav.topic : "All topics")
            : <>
              {state === "loading" ? "loading" : `${rows.length} works`}
              {!archived && nav.topic !== "all" ? ` · ${topics.find((t) => t.topicKey === nav.topic)?.topic || nav.topic}` : ""}
            </>}
        </span>
        {state === "refreshing" ? (
          <span className="ct rf"><Loader2 size={12} className="rd-skel-spin" aria-hidden="true" /> refreshing</span>
        ) : null}
        {!archived ? (
          <div className="rb-catrail">
            <ReaderTopicIndex
              topics={topics}
              totalCount={works.length}
              activeTopic={nav.topic}
              onSelect={actions.setTopic}
              orient="row"
            />
          </div>
        ) : null}
      </div>
      <div className="rd-worklist" key={archived ? "archived" : nav.topic} data-role="worklist">
        <ReaderWorksIndex
          works={rows}
          state={state}
          errorMessage={worksError}
          ctx={workRowCtx}
          topic={archived ? "all" : nav.topic}
          onClearTopic={() => actions.setTopic("all")}
          onCompose={() => actions.beginCompose(null)}
          nextCursor={cursor}
          paging={pagingNow}
          onLoadMore={onMore}
          archived={archived}
          emptyKind={emptyKind}
          skeletonRows={4}
          renderRows={catalogueRows}
        />
      </div>
    </section>
  );

  const colophon = (
    <>
      <section className="rb-colophon">
        <div className="rb-sh">Colophon</div>
        <ReaderCuratorCard
          identity={identity}
          capabilities={capabilities}
          actions={actions}
          stats={stats}
          countsKnown={countsKnown}
          referenceCountKnown={referenceCountKnown}
        />
      </section>
      <section className="rb-colophon">
        <div className="rb-sh">Sources</div>
        {resourcesState === "failed" ? (
          <ScopedFailure
            title="The reference shelf could not be loaded"
            message={resourcesError}
            onRetry={actions.retryResources}
            retrying={pending.retryResources === true}
          />
        ) : (
          <>
            <div className="rb-srcs">
              <ReferenceRailPreview
                resources={resources}
                state={resourcesState}
                errorMessage={resourcesError}
                onRetry={actions.retryResources}
                retrying={pending.retryResources === true}
                onOpen={actions.openResource}
                onViewAll={() => actions.setSection("references")}
                limit={3}
              />
            </div>
            <button type="button" className="rd-alink" onClick={() => actions.setSection("references")}>
              Open the reference shelf <ChevronRight size={11} aria-hidden="true" />
            </button>
          </>
        )}
      </section>
    </>
  );

  const subPage = (kicker, title, description, children) => (
    <div className="rb-cat rb-sub">
      <header className="rb-subhead">
        <div className="rd-kick">{kicker}</div>
        <h2>{title}</h2>
        <p className="d">{description}</p>
      </header>
      {children}
    </div>
  );

  const renderSetup = () => {
    if (isFirstRun) return null;
    if (!capabilities.canManageWorks || !setupVisible || !setupTasks.length) return null;
    if (worksState === "loading" || resourcesState === "loading") return null;
    const complete = setupTasks.filter((task) => task.done).length;
    if (complete === setupTasks.length) return null;
    return (
      <div className="rb-setup">
        {/* Collapsed by default so it can never delay the lead. */}
        <ReaderSetupPanel
          setupTasks={setupTasks}
          open={setupOpen}
          onToggleOpen={onToggleSetupOpen}
          onDismiss={() => actions.setSetupVisible(false)}
          onActivate={actions.activateSetupTask}
          collapsible
        />
      </div>
    );
  };

  const renderBody = () => {
    if (fatal) {
      return <div className="rb-cat"><ReaderFatal message={error} onRetry={actions.retryAll} retrying={pending.retryAll === true} /></div>;
    }
    if (compose) {
      return (
        <div className="rb-compose rb-enter">
          {dirty ? (
            <p className="rb-draftstrip" role="status">
              Draft protected — the ribbon, the catalogue index and browser Back all ask before discarding.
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
        <div className="rb-read rb-enter">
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
            mutationPending={activeMutationPending}
            backLabel="Back to the edition" />
          {/* The continuation moves the `work` coordinate; it never adds history
              depth of its own. It is suppressed under Focus, which is the one
              reading state that owns the whole viewport. */}
          {alsoInEdition.length ? (
            <section className="rb-next" aria-label="Next in the archive">
              <div className="rb-sh">Next in the archive</div>
              <div className="rb-nextrow">
                {alsoInEdition.slice(0, 2).map((work) => (
                  <button key={work.id} type="button" className="rb-alsoe" onClick={() => actions.openWork(work)}>
                    <span className="k">{work.topic}</span>
                    <span className="t">{work.title}</span>
                    <span className="m">{formatWorkDate(work.publishedAt)} · {readingMinutes(work)} min</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      );
    }
    if (nav.section === "references") {
      return subPage("Reference shelf", "References",
        "PDFs, source links, files and notes. Access remains governed by Resource Core.",
        <>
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
        </>);
    }
    if (nav.section === "curator") {
      return subPage("Curator", curator.displayName,
        "The curator behind this publication: biography, links, favourites and the archive counts.",
        <ReaderCuratorPage
          identity={identity}
          capabilities={capabilities}
          actions={actions}
          stats={stats}
          countsKnown={countsKnown}
          referenceCountKnown={referenceCountKnown}
          headingLevel="h3"
        />);
    }
    if (nav.section === "saved") {
      return subPage("Your shelf", "Saved works",
        "Works you saved from this Reader. Archived or inaccessible work is omitted.",
        <div className="rd-worklist" data-role="worklist">
          {preview
            ? <DraftPlaceholder kind="reader-saved">{preview.copy.saved}</DraftPlaceholder>
            : savedWorks.length
              ? catalogueRows(savedWorks)
              : <ReaderWorksEmpty topic="all" canManage={capabilities.canManageWorks} savedShelf />}
        </div>);
    }
    if (nav.section === "archived") {
      return subPage("Owner only", "Archived works",
        "Withdrawn works, visible to you alone. Restoring returns a work to the active catalogue, unfeatured.",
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
              <ReaderWorkRow key={work.id} work={work} ctx={workRowCtx} archived columns />
            ))}
          />
        </div>);
    }
    return (
      <>
        {renderStage()}
        <section className="rb-idstrip" data-role="masthead" data-region="archive_identity">
          <div className="rb-idcopy">
            <h2>{archiveTitle}</h2>
            <p className="d">{archiveDescription}</p>
          </div>
          <div className="rb-counts">
            {preview ? <>
              <span>works</span><span>topics</span><span>refs</span>
            </> : <>
              <span><b>{countsKnown ? stats.works : "—"}</b>works</span>
              <span><b>{countsKnown ? stats.topics : "—"}</b>topics</span>
              <span><b>{referenceCountKnown ? stats.references : "—"}</b>refs</span>
            </>}
            {capabilities.canEditArchiveIdentity ? (
              <button type="button" className="rd-alink" onClick={actions.openIdentityEditor}>
                <PenLine size={11} aria-hidden="true" /> Edit archive identity
              </button>
            ) : null}
          </div>
        </section>
        {renderSetup()}
        {isFirstRun ? null : renderCatalogue({
          heading: "The catalogue",
          rows: filteredWorks,
          state: worksState,
          cursor: nextCursor,
          pagingNow: paging,
          onMore: actions.loadMore,
        })}
        {colophon}
      </>
    );
  };

  const crumb = activeWork
    ? ["Reading", activeWork.title]
    : compose
      ? ["Composer", compose.mode === "edit" ? "Editing work" : "New work"]
      : nav.section === "archive"
        ? ["Edition", nav.topic === "all" ? "All works" : (topics.find((t) => t.topicKey === nav.topic)?.topic || nav.topic)]
        : ["Room", ROOM_LABEL[nav.section] || "Archive"];

  return (
    <section ref={rootRef} className="rd rd-broadsheet rb" data-recipe="reader" data-reader-surface="true"
      data-reader-layout="broadsheet" data-b={band}
      data-works-state={worksState} data-resources-state={resourcesState}
      data-design-bound={resolvedDesignStyle ? "true" : undefined}
      style={resolvedDesignStyle || undefined}>
      <a className="rd-skip" href="#rd-main" onClick={(event) => { event.preventDefault(); focusMain(); }}>
        Skip to the publication
      </a>

      {/* The ribbon is the ENTIRE application chrome. Every control in it is
          `flex: none` and below 360 the row wraps into a title row plus a
          wrapped control row, so no label can shrink into clipping. */}
      <header className="rb-ribbon">
        <h2 className="nm" title={verseTitle}>{verseTitle}</h2>
        {!phone ? (
          <>
            <span className="rule" aria-hidden="true" />
            <span className="rb-crumb">{crumb[0]} <b>{crumb[1]}</b></span>
          </>
        ) : null}
        <span className="sp" aria-hidden="true" />
        <div className="rb-racts">
          {activeWork || compose ? (
            <button type="button" className="rd-mastbtn sm"
              onClick={() => (compose ? actions.closeCompose() : actions.closeWork())}>
              <ChevronLeft size={13} aria-hidden="true" /> {phone ? "Back" : "Back to the edition"}
            </button>
          ) : null}
          <button type="button" className="rd-mastbtn sm" aria-expanded={sheetOpen} onClick={() => setSheetOpen(true)}>
            Index
          </button>
          {capabilities.canManageWorks && !phone && !isFirstRun ? (
            <button type="button" className="rd-mastbtn sm primary" onClick={() => actions.beginCompose(null)}>
              <PenLine size={13} aria-hidden="true" /> New work
            </button>
          ) : null}
          {!phone && !isFirstRun && !preview && capabilities.canShare === true ? (
            <button type="button" className="rd-mastbtn sm" onClick={actions.shareArchive}>
              <Share2 size={13} aria-hidden="true" /> Share
            </button>
          ) : null}
        </div>
      </header>

      {!online ? <OfflineStrip /> : null}
      {loading && !server.runtime ? (
        <BusyStrip label="Resolving this publication — identity first, then the edition." />
      ) : null}

      <div className="rd-scroll" role="region" aria-label="Scrollable reader content" tabIndex={0}>
        <main id="rd-main" className="rb-page" ref={focusRefs.mainRef} tabIndex={-1} aria-busy={loading || undefined}>
          <div className="rd-live" role="status" aria-live="polite">
            {worksPending ? "Loading the archive…" : ""}
          </div>
          <div className="rb-noticewrap"><ReaderNotice notice={notice} onDismiss={actions.clearNotice} /></div>
          {renderBody()}
        </main>
      </div>

      {/* The summoned index — the SAME `ReaderDialog` contract as every other
          Reader overlay, anchored to the trailing edge. */}
      {sheetOpen ? (
        <ReaderDialog title="Archive index" className="rd-sheet at-end rb-sheet"
          onClose={() => setSheetOpen(false)}>
          <div className="rb-sh">Rooms</div>
          <nav aria-label="Reader sections">
            {rooms.map((room) => (
              <button key={room.key} type="button"
                className={`rb-ixrow${nav.section === room.key && !activeWork && !compose ? " on" : ""}`}
                aria-current={nav.section === room.key ? "page" : undefined}
                onClick={() => goSection(room.key)}>
                <i aria-hidden="true">{room.folio}</i>
                <span className="lb">{ROOM_LABEL[room.key]}</span>
                <span className="ct">{room.count}</span>
              </button>
            ))}
            {!preview ? <button type="button" className="rb-ixrow"
              disabled={!capabilities.canEditOwnProfile && !capabilities.canEditCuratorProfile}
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

          <div className="rb-sh rb-sh-sp">Topics</div>
          <ReaderTopicIndex
            topics={topics}
            totalCount={works.length}
            activeTopic={nav.topic}
            onSelect={goTopic}
            orient="column"
            label="Topics"
          />

          {capabilities.canManageWorks && !isFirstRun ? (
            <>
              <div className="rb-sh rb-sh-sp">Publish</div>
              <button type="button" className="rd-mastbtn primary rb-sheetpublish"
                onClick={() => { actions.beginCompose(null); setSheetOpen(false); }}>
                <PenLine size={14} aria-hidden="true" /> New work
              </button>
            </>
          ) : null}

          <div className="rb-sh rb-sh-sp">Sources</div>
          <ReferenceRailPreview
            resources={resources}
            state={resourcesState}
            errorMessage={resourcesError}
            onRetry={actions.retryResources}
            retrying={pending.retryResources === true}
            onOpen={actions.openResource}
            onViewAll={() => goSection("references")}
          />
        </ReaderDialog>
      ) : null}

      {toast ? <div className="rd-toast" role="status">{toast}</div> : null}

      {overlays}
    </section>
  );
}

export default function ReaderBroadsheetRoot(props) {
  const { isPhone } = useMobileViewport();
  const preview = useDraftPreview();
  return isPhone && !preview ? <ReaderPhoneLayout {...props} layout="broadsheet" /> : <ReaderBroadsheetDesktopRoot {...props} />;
}
