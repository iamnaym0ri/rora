// Reader archive presentation. All semantic orchestration, authority-derived
// capabilities, paging, drafts, mutations, URL state, and command registration
// live in useReaderRuntime.
//
// This layer owns only presentation truth: which of the six dependency states
// each region is in, which controls the server actually authorizes, and how
// pending / result / conflict / offline are expressed in text rather than in
// colour alone.

import { useMemo, useRef, useState } from "react";
import {
  Archive, BookOpen, CloudOff, FileText, Library, ListFilter, Loader2, Lock,
  PenLine, Plus, RotateCcw, Share2, Star, TriangleAlert, User, Users, X,
} from "lucide-react";

import { useVerse, useVerseManifest, useVerseRuntime as useVerseShellRuntime } from "../../verseContext.js";
import {
  buildTopicFacets,
  featuredWorks,
  formatWorkDate,
  readingMinutes,
  sortByPublished,
  worksForTopic,
} from "./reader/readerWork.js";
import ReaderComposer from "./reader/ReaderComposer.jsx";
import ReaderDialog from "./reader/ReaderDialog.jsx";
import ReaderReferenceShelf, { ReferenceRailPreview } from "./reader/ReaderReferenceShelf.jsx";
import ReaderView from "./reader/ReaderView.jsx";
import useReaderRuntime from "./reader/useReaderRuntime.js";
import "../../verse.css";
import "../../verse-reader.css";

// A deliberate skeleton: the archive's own rhythm, so a slow network reads as
// "arriving" and can never be mistaken for "empty".
function WorksSkeleton({ rows = 3 }) {
  return (
    <div className="rd-worksskel" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div className="rd-workskel" key={index}>
          <div className="rd-skel line xs" />
          <div className="rd-skel line lg" />
          <div className="rd-skel line md" />
        </div>
      ))}
    </div>
  );
}

function ScopedFailure({ title, message, onRetry, retrying, retryLabel = "Try again" }) {
  return (
    <div className="rd-scoped-error" role="group" aria-label={title}>
      <span className="ic"><TriangleAlert size={16} strokeWidth={1.9} /></span>
      <div className="tx">
        <b>{title}</b>
        <p>{message}</p>
      </div>
      {onRetry ? (
        <button type="button" className="rd-btn sm" onClick={onRetry} disabled={retrying} aria-busy={retrying || undefined}>
          {retrying ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : null}
          {retrying ? "Retrying…" : retryLabel}
        </button>
      ) : null}
    </div>
  );
}

export default function ReaderArchiveBlock({ verseId: verseIdProp, ui = {}, data = {}, behavior = {} }) {
  const verse = useVerse();
  const manifest = useVerseManifest();
  const shellRuntime = useVerseShellRuntime();
  const verseId = verse.verseId ?? shellRuntime.verseId ?? verseIdProp ?? null;
  const verseType = data.verseType || behavior.verseType || shellRuntime.verseType || manifest?.verseType || "";
  const model = useReaderRuntime({ verseId, verseType, manifest, emitIntent: verse.emitIntent });
  const {
    runtime, works, archivedWorks, resources, loading, paging, nextCursor,
    archivedCursor, archivedPaging, resourceCursor, resourcesPaging,
    error, worksError, resourcesError, dependencies, online,
  } = model.server;
  const { capabilities, topicPresets, setupTasks } = model.semantic;
  const {
    nav, activeWork, compose, draft, draftError, pending, discard, confirmAction,
    identityEditor, setupVisible, textNote, toast, notice,
  } = model.presentation;
  const actions = model.actions;
  const [paperMode, setPaperMode] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const mainRef = useRef(null);

  const sortedWorks = useMemo(() => sortByPublished(works), [works]);
  const featured = useMemo(() => featuredWorks(works), [works]);
  const topics = useMemo(() => buildTopicFacets(works, topicPresets), [works, topicPresets]);
  const filteredWorks = useMemo(() => worksForTopic(sortedWorks, nav.topic), [nav.topic, sortedWorks]);
  const attachedResources = useMemo(() => {
    const ids = new Set((activeWork?.resourceIds || []).map(String));
    return resources.filter((resource) => ids.has(String(resource.id)));
  }, [activeWork, resources]);

  const worksState = dependencies.works;
  const resourcesState = dependencies.resources;
  const archivedState = dependencies.archived;
  const worksPending = worksState === "loading";
  // Counts are only truthful once the projection they summarise has arrived.
  const countsKnown = worksState !== "loading" && worksState !== "failed";
  const referenceCountKnown = resourcesState !== "loading" && resourcesState !== "failed";

  const archiveTitle = runtime?.identity?.title || ui.title || "Reader Archive";
  const archiveDescription = runtime?.identity?.description || ui.subtitle || ui.description
    || "A quiet publishing archive for written work and references.";
  // Curator identity is the exact Verse owner's active subaccount. When the
  // server has not projected one yet it stays a stable role label — it never
  // degrades into the archive's own name.
  const curator = runtime?.identity?.curator?.displayName
    ? runtime.identity.curator
    : { displayName: "Curator", avatar: runtime?.identity?.curator?.avatar || null };
  const stats = {
    works: works.length,
    topics: topics.filter((topic) => topic.count > 0).length,
    references: resources.length,
    featured: featured.length,
  };

  const shareWork = (work) => actions.shareWork(work);
  const focusMain = () => {
    const node = mainRef.current;
    if (node) { node.focus(); node.scrollIntoView({ block: "start" }); }
  };

  const renderChrome = () => (
    <div className="rd-chrome">
      <span className="mk" aria-hidden="true"><BookOpen size={15} strokeWidth={1.8} /></span>
      <span className="nm" title={archiveTitle}>{archiveTitle}</span>
      <nav className="rd-nav" aria-label="Reader sections">
        {[
          { key: "archive", label: "Archive" },
          { key: "references", label: "References" },
          { key: "about", label: "About" },
          ...(capabilities.canManageWorks ? [{ key: "archived", label: "Archived" }] : []),
        ].map((section) => (
          <button key={section.key} type="button" className={nav.section === section.key ? "on" : ""}
            aria-current={nav.section === section.key ? "page" : undefined}
            onClick={() => actions.setSection(section.key)}>{section.label}</button>
        ))}
      </nav>
      <span className="sp" />
      {capabilities.canManageWorks ? (
        <button type="button" className="rd-btn primary sm" onClick={() => actions.beginCompose(null)}>
          <PenLine size={14} strokeWidth={1.9} aria-hidden="true" /> New work
        </button>
      ) : null}
      <button type="button" className="rd-iconbtn" title="Share archive" aria-label="Share archive" onClick={actions.shareArchive}>
        <Share2 size={15} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  );

  const renderSetup = () => {
    if (!capabilities.canManageWorks || !setupVisible || !setupTasks.length) return null;
    // Setup truth is derived from canonical state, so it must not be shown
    // while that state is still arriving.
    if (worksState === "loading" || resourcesState === "loading") return null;
    const complete = setupTasks.filter((task) => task.done).length;
    if (complete === setupTasks.length) return null;
    const nextTask = setupTasks.find((task) => !task.done) || null;
    return (
      <div className={`rd-setup${setupOpen ? " is-open" : ""}`} data-role="reader-setup">
        <div className="sh">
          <span className="t">Start this Reader</span>
          <span className="pg">{complete} of {setupTasks.length} done</span>
          <button type="button" className="steps-toggle" aria-expanded={setupOpen} aria-controls="rd-setup-tasks"
            onClick={() => setSetupOpen((value) => !value)}>
            {setupOpen ? "Hide steps" : "Show steps"}
          </button>
          <button type="button" className="x" onClick={() => actions.setSetupVisible(false)} aria-label="Dismiss setup checklist">
            <X size={13} aria-hidden="true" />
          </button>
        </div>
        {nextTask ? (
          <p className="rd-setup-next">
            Next: <button type="button" className="rd-alink" onClick={() => actions.activateSetupTask(nextTask)}>{nextTask.label}</button>
          </p>
        ) : null}
        <div className="rd-tasks" id="rd-setup-tasks">
          {setupTasks.map((task) => (
            <button key={task.key} type="button" className={`rd-task${task.done ? " done" : ""}`}
              disabled={task.done} onClick={() => actions.activateSetupTask(task)} title={task.hint || ""}>
              <span className="cb" aria-hidden="true">{task.done ? "✓" : ""}</span>
              <span className="lab">{task.label}</span>
              <span className="rd-sr">{task.done ? " — done" : " — not done yet"}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderAuthor = () => (
    <div className="rd-author" data-role="author-strip">
      <span className="av" aria-hidden="true">
        {typeof curator.avatar === "string" ? <img src={curator.avatar} alt="" /> : String(curator.displayName || "C").charAt(0).toUpperCase()}
      </span>
      <div className="who">
        <div className="role">Curator</div><div className="nm">{curator.displayName}</div>
        <p className="bio">{archiveDescription}</p>
        <div className="links">
          <button type="button" className="rd-alink" onClick={actions.shareArchive}>
            <Share2 size={12} aria-hidden="true" /> Share archive
          </button>
          {capabilities.canEditArchiveIdentity ? (
            <button type="button" className="rd-alink" onClick={actions.openIdentityEditor}>
              <PenLine size={12} aria-hidden="true" /> Edit archive
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );

  const renderStats = () => (
    <div className="rd-stats" data-role="archive-stats" role="group" aria-label="Loaded archive counts">
      <div className="rd-stat"><div className="v">{countsKnown ? stats.works : "—"}</div><div className="k">Works loaded</div></div>
      <div className="rd-stat"><div className="v">{countsKnown ? stats.topics : "—"}</div><div className="k">Topics loaded</div></div>
      <div className="rd-stat"><div className="v">{referenceCountKnown ? stats.references : "—"}</div><div className="k">References loaded</div></div>
      <div className="rd-stat"><div className="v">{countsKnown ? stats.featured : "—"}</div><div className="k">Featured loaded</div></div>
    </div>
  );

  const WorkRow = ({ work, archived = false }) => {
    const featurePending = Boolean(pending[`${work.id}:feature`]);
    const archivePending = Boolean(pending[`${work.id}:archive`]);
    const restorePending = Boolean(pending[`${work.id}:restore`]);
    const actionPending = featurePending || archivePending || restorePending;
    const spin = <Loader2 size={12} className="rd-skel-spin" aria-hidden="true" />;
    return (
      <article className="rd-work" aria-busy={actionPending || undefined}>
        <div className="topline">
          <span className="topic">{work.topic}</span><span aria-hidden="true">·</span><span>{formatWorkDate(work.publishedAt)}</span>
          {work.resourceIds.length ? <><span aria-hidden="true">·</span><span className="rd-resind">
            <FileText size={11} aria-hidden="true" /> {work.resourceIds.length} ref
          </span></> : null}
          {work.visibility !== "public" ? <><span aria-hidden="true">·</span><span className={`rd-vis ${work.visibility === "private" ? "private" : "members"}`}>
            {work.visibility === "private" ? <Lock size={11} aria-hidden="true" /> : <Users size={11} aria-hidden="true" />}
            {work.visibility === "private" ? "Private" : "Members"}
          </span></> : null}
          {work.featured && !archived ? <><span aria-hidden="true">·</span><span className="rd-featmark">
            <Star size={11} fill="currentColor" aria-hidden="true" /> Featured
          </span></> : null}
        </div>
        <h3>
          <button type="button" className="rd-work-open" onClick={() => actions.openWork(work)}>{work.title}</button>
        </h3>
        {work.excerpt ? <p className="excerpt">{work.excerpt}</p> : null}
        <div className="foot">
          <span>{work.author?.name || curator.displayName}</span><span aria-hidden="true">·</span><span>{readingMinutes(work)} min</span>
          {capabilities.canManageWorks && !archived ? <>
            <button type="button" className="rd-alink" disabled={actionPending}
              onClick={() => actions.beginCompose(work)}>
              <PenLine size={12} aria-hidden="true" /> Edit<span className="rd-sr"> “{work.title}”</span>
            </button>
            <button type="button" className="rd-alink" disabled={actionPending} aria-busy={featurePending || undefined}
              onClick={() => actions.featureWork(work)}>
              {featurePending ? spin : <Star size={12} fill={work.featured ? "currentColor" : "none"} aria-hidden="true" />}
              {featurePending ? "Saving…" : work.featured ? "Unfeature" : "Feature"}
              <span className="rd-sr"> “{work.title}”</span>
            </button>
            <button type="button" className="rd-alink" disabled={actionPending} aria-busy={archivePending || undefined}
              onClick={() => actions.requestArchive(work)}>
              {archivePending ? spin : <Archive size={12} aria-hidden="true" />}
              {archivePending ? "Archiving…" : "Archive"}
              <span className="rd-sr"> “{work.title}”</span>
            </button>
          </> : null}
          {capabilities.canManageWorks && archived ? (
            <button type="button" className="rd-alink" disabled={actionPending} aria-busy={restorePending || undefined}
              onClick={() => actions.requestRestore(work)}>
              {restorePending ? spin : <RotateCcw size={12} aria-hidden="true" />}
              {restorePending ? "Restoring…" : "Restore"}
              <span className="rd-sr"> “{work.title}”</span>
            </button>
          ) : null}
          {archived ? (
            <button type="button" className="rd-alink" onClick={() => actions.openWork(work)}>
              <BookOpen size={12} aria-hidden="true" /> Open<span className="rd-sr"> “{work.title}”</span>
            </button>
          ) : (
            <button type="button" className="rd-alink" onClick={() => shareWork(work)}>
              <Share2 size={12} aria-hidden="true" /> Share<span className="rd-sr"> “{work.title}”</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  const renderWorksIndex = () => {
    if (worksState === "loading") return <WorksSkeleton />;
    if (worksState === "failed") {
      return (
        <ScopedFailure
          title="The works index could not be loaded"
          message={worksError}
          onRetry={actions.retryWorks}
          retrying={pending.retryWorks === true}
        />
      );
    }
    return (
      <>
        {worksState === "stale" || worksState === "stale-empty" ? (
          <ScopedFailure
            title="Showing the works loaded earlier"
            message={worksError}
            onRetry={actions.retryWorks}
            retrying={pending.retryWorks === true}
            retryLabel="Refresh works"
          />
        ) : null}
        {filteredWorks.length ? filteredWorks.map((work) => <WorkRow key={work.id} work={work} />) : (
          <div className="rd-empty">
            <div className="ei" aria-hidden="true"><BookOpen size={22} /></div>
            <h3>{nav.topic === "all" ? "No works published yet" : "No works in this topic"}</h3>
            <p>{nav.topic !== "all"
              ? "Nothing has been filed under this topic yet."
              : capabilities.canManageWorks ? "Publish a work to begin the archive." : "Nothing has been published here yet."}</p>
            {nav.topic !== "all" ? (
              <div className="acts"><button type="button" className="rd-btn" onClick={() => actions.setTopic("all")}>
                <ListFilter size={14} aria-hidden="true" /> Clear filter
              </button></div>
            ) : capabilities.canManageWorks ? (
              <div className="acts"><button type="button" className="rd-btn primary" onClick={() => actions.beginCompose(null)}>
                <Plus size={14} aria-hidden="true" /> New work
              </button></div>
            ) : null}
          </div>
        )}
        {nextCursor ? (
          <div className="rd-cactions">
            <button type="button" className="rd-btn" disabled={paging} aria-busy={paging || undefined} onClick={actions.loadMore}>
              {paging ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : null}
              {paging ? "Loading more works…" : "Load more works"}
            </button>
          </div>
        ) : null}
      </>
    );
  };

  const renderHome = () => (
    <>
      <header className="rd-mast" data-role="masthead">
        <div className="lbl"><Library size={12} aria-hidden="true" /> {ui.recipeLabel || "Reader"} · {ui.surfaceLabel || "Archive"}</div>
        <h1>{archiveTitle}</h1><p className="desc">{archiveDescription}</p>
        <p className="line">
          <b>{curator.displayName}</b><span className="sep" aria-hidden="true" />
          <span>{countsKnown ? `${stats.works} works loaded` : "Counting works…"}</span>
          <span className="sep" aria-hidden="true" /><span>{countsKnown ? `${stats.topics} topics loaded` : "Counting topics…"}</span>
          <span className="sep" aria-hidden="true" /><span>{referenceCountKnown ? `${stats.references} references loaded` : "Counting references…"}</span>
        </p>
      </header>
      {renderSetup()}
      <div className="rd-grid">
        <div className="rd-main">
          {topics.length ? (
            <div className="rd-block"><div className="rd-topics" role="group" aria-label="Filter loaded works by topic">
              <button type="button" className={`rd-chip${nav.topic === "all" ? " on" : ""}`} aria-pressed={nav.topic === "all"}
                onClick={() => actions.setTopic("all")}>All <span className="ct">{works.length}</span></button>
              {topics.map((topic) => (
                <button key={topic.topicKey} type="button" className={`rd-chip${nav.topic === topic.topicKey ? " on" : ""}`}
                  aria-pressed={nav.topic === topic.topicKey}
                  onClick={() => actions.setTopic(topic.topicKey)}>{topic.topic} <span className="ct">{topic.count}</span></button>
              ))}
            </div></div>
          ) : null}
          {nav.topic === "all" && featured.length ? (
            <div className="rd-block"><div className="rd-sec"><h2>Featured among loaded works</h2></div>
              <div className="rd-feat">{featured.slice(0, 6).map((work) => (
                <button key={work.id} type="button" className="rd-featc" onClick={() => actions.openWork(work)}>
                  <span className="star"><Star size={11} fill="currentColor" aria-hidden="true" /> Featured</span>
                  <span className="ti">{work.title}</span>
                  {work.excerpt ? <span className="ex">{work.excerpt}</span> : null}
                </button>
              ))}</div>
            </div>
          ) : null}
          <div className="rd-block" data-role="works-index">
            <div className="rd-sec">
              <h2>{nav.topic === "all" ? "Works" : topics.find((topic) => topic.topicKey === nav.topic)?.topic || "Works"}</h2>
              {nav.topic !== "all" ? <button type="button" className="more" onClick={() => actions.setTopic("all")}>
                <ListFilter size={13} aria-hidden="true" /> Clear filter
              </button> : null}
            </div>
            {renderWorksIndex()}
          </div>
        </div>
        <aside className="rd-rail" aria-label="Archive details">
          {renderAuthor()}
          <ReferenceRailPreview resources={resources} state={resourcesState} errorMessage={resourcesError}
            onRetry={actions.retryResources} retrying={pending.retryResources === true}
            onOpen={actions.openResource} onViewAll={() => actions.setSection("references")} />
          {renderStats()}
        </aside>
      </div>
    </>
  );

  const renderAbout = () => <>
    <header className="rd-mast"><div className="lbl"><User size={12} aria-hidden="true" /> About</div>
      <h1>{archiveTitle}</h1><p className="desc">{archiveDescription}</p></header>
    <div className="rd-block">{renderAuthor()}</div><div className="rd-block">{renderStats()}</div>
  </>;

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
      {archivedState === "loading" ? <WorksSkeleton rows={2} />
        : archivedState === "failed" ? (
          <ScopedFailure title="Archived works could not be loaded" message={worksError}
            onRetry={actions.retryAll} retrying={pending.retryAll === true} />
        ) : archivedWorks.length ? archivedWorks.map((work) => <WorkRow key={work.id} work={work} archived />)
          : <div className="rd-empty"><div className="ei" aria-hidden="true"><Archive size={22} /></div>
            <h3>Nothing is archived</h3><p>Works you archive are kept here and can be restored.</p></div>}
      {archivedCursor ? (
        <div className="rd-cactions">
          <button type="button" className="rd-btn" disabled={archivedPaging} aria-busy={archivedPaging || undefined}
            onClick={actions.loadMoreArchived}>
            {archivedPaging ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : null}
            {archivedPaging ? "Loading more archived works…" : "Load more archived works"}
          </button>
        </div>
      ) : null}
    </div>
  </>;

  const activeMutationPending = activeWork
    ? Boolean(pending[`${activeWork.id}:archive`] || pending[`${activeWork.id}:restore`])
    : false;

  // Only a failure that leaves the archive with no identity AND no content is
  // allowed to replace the whole surface.
  const fatal = Boolean(error) && !runtime && works.length === 0;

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
          resourcesLoading={resourcesState === "loading"} onBack={actions.closeWork}
          onShare={activeWork.archivedAt ? null : shareWork} onOpenResource={actions.openResource}
          paperMode={paperMode} onTogglePaper={setPaperMode}
          onEdit={capabilities.canManageWorks ? actions.beginCompose : null}
          onArchive={capabilities.canManageWorks ? actions.requestArchive : null}
          onRestore={capabilities.canManageWorks ? actions.requestRestore : null}
          mutationPending={activeMutationPending} />
      );
    }
    if (fatal) {
      return (
        <div className="rd-empty" data-role="reader-fatal">
          <div className="ei" aria-hidden="true"><BookOpen size={22} /></div>
          <h3>This archive could not be opened</h3><p>{error}</p>
          <div className="acts">
            <button type="button" className="rd-btn" onClick={actions.retryAll} disabled={pending.retryAll === true}
              aria-busy={pending.retryAll === true || undefined}>
              {pending.retryAll ? "Retrying…" : "Try again"}
            </button>
          </div>
        </div>
      );
    }
    if (nav.section === "references") return renderReferences();
    if (nav.section === "about") return renderAbout();
    if (nav.section === "archived") return renderArchived();
    return renderHome();
  };

  return (
    <section className="rd" data-recipe="reader" data-reader-surface="true"
      data-works-state={worksState} data-resources-state={resourcesState}>
      <a className="rd-skip" href="#rd-main" onClick={(event) => { event.preventDefault(); focusMain(); }}>
        Skip to the archive
      </a>
      {renderChrome()}
      {!online ? (
        <div className="rd-offline" role="status">
          <CloudOff size={14} strokeWidth={1.9} aria-hidden="true" />
          <span>You are offline. Everything already loaded stays readable; changes cannot be saved until you reconnect.</span>
        </div>
      ) : null}
      <div className="rd-scroll">
        {/* The Verse shell's one_region stack renders no landmark of its own,
            so Reader owns the single main landmark for this route. */}
        <main className="rd-page" id="rd-main" ref={mainRef} tabIndex={-1} aria-busy={loading || undefined}>
          <div className="rd-live" role="status" aria-live="polite">
            {worksPending ? "Loading the archive…" : ""}
          </div>
          {notice ? (
            <div className={`rd-notice ${notice.tone === "success" ? "ok" : "bad"}`} role="status" data-role="reader-notice">
              <span className="ic" aria-hidden="true">
                {notice.tone === "success" ? <Star size={14} fill="currentColor" /> : <TriangleAlert size={14} />}
              </span>
              <span className="tx">{notice.tone === "success" ? "Done: " : "Not applied: "}{notice.message}</span>
              <button type="button" className="rd-iconbtn sm" aria-label="Dismiss message" onClick={actions.clearNotice}>
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          ) : null}
          {renderBody()}
        </main>
      </div>

      {toast ? <div className="rd-toast" role="status">{toast}</div> : null}

      {discard ? (
        <ReaderDialog title="Discard unsaved work?" role="alertdialog" onClose={actions.cancelDiscard}>
          <p>{discard.reason}</p>
          <div className="rd-cactions">
            <button type="button" className="rd-btn" data-reader-autofocus onClick={actions.cancelDiscard}>Keep draft</button>
            <span className="sp" />
            <button type="button" className="rd-btn danger" onClick={actions.confirmDiscard}>Discard draft</button>
          </div>
        </ReaderDialog>
      ) : null}

      {confirmAction ? (
        <ReaderDialog title={confirmAction.title} role="alertdialog" onClose={actions.cancelConfirm}>
          <p>{confirmAction.message}</p>
          <div className="rd-cactions">
            <button type="button" className="rd-btn" onClick={actions.cancelConfirm}>Cancel</button>
            <span className="sp" />
            <button type="button" className="rd-btn primary" data-reader-autofocus onClick={actions.acceptConfirm}>
              {confirmAction.confirmLabel}
            </button>
          </div>
        </ReaderDialog>
      ) : null}

      {identityEditor ? (
        <ReaderDialog title="Edit archive identity" onClose={() => actions.setIdentityEditor(null)}
          closeDisabled={identityEditor.busy} describedById={identityEditor.error ? "rd-identity-error" : null}>
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-identity-title">Archive title</label>
            <input id="rd-identity-title" className="rd-cinput" maxLength={120} data-reader-autofocus
              value={identityEditor.title} disabled={identityEditor.busy}
              onChange={(event) => actions.setIdentityEditor({ ...identityEditor, title: event.target.value })} />
          </div>
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-identity-desc">Description</label>
            <textarea id="rd-identity-desc" className="rd-cinput abstract" maxLength={300}
              value={identityEditor.description} disabled={identityEditor.busy}
              onChange={(event) => actions.setIdentityEditor({ ...identityEditor, description: event.target.value })} />
          </div>
          {identityEditor.error ? <p className="rd-cmsg" id="rd-identity-error" role="alert">{identityEditor.error}</p> : null}
          <div className="rd-cactions">
            <button type="button" className="rd-btn" disabled={identityEditor.busy}
              onClick={() => actions.setIdentityEditor(null)}>Cancel</button>
            <span className="sp" />
            <button type="button" className="rd-btn primary" disabled={identityEditor.busy}
              aria-busy={identityEditor.busy || undefined} onClick={actions.saveIdentity}>
              {identityEditor.busy ? <Loader2 size={15} className="rd-skel-spin" aria-hidden="true" /> : null}
              {identityEditor.busy ? "Saving…" : "Save identity"}
            </button>
          </div>
        </ReaderDialog>
      ) : null}

      {textNote ? (
        <ReaderDialog title={textNote.title} onClose={actions.closeTextNote} className="rd-note-text">
          <div className="rd-note-text-body">{textNote.body}</div>
        </ReaderDialog>
      ) : null}
    </section>
  );
}
