// Reader archive presentation. All semantic orchestration, authority-derived
// capabilities, paging, drafts, mutations, URL state, and command registration
// live in useReaderRuntime.
//
// This layer owns only presentation truth: which of the six dependency states
// each region is in, which controls the server actually authorizes, and how
// pending / result / conflict / offline are expressed in text rather than in
// colour alone.

import { useEffect, useMemo, useRef, useState } from "react";
import { createVerseTaskWatcher } from "../../utils/verseTaskCelebration.js";
import {
  Archive, BookOpen, Bookmark, CloudOff, ExternalLink, FileText, Library, Link2, ListFilter,
  Loader2, Lock, MessageCircle, PenLine, Plus, RotateCcw, Share2, Star, TriangleAlert, User, Users, X,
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
import ReaderReferenceShelf from "./reader/ReaderReferenceShelf.jsx";
import ReaderView from "./reader/ReaderView.jsx";
import { readerPresentationStyle } from "./reader/readerPresentationTokens.js";
import { readerPresenceCopy } from "./reader/readerRuntimeModel.js";
import useReaderRuntime, { READER_CURATOR_LIMITS } from "./reader/useReaderRuntime.js";
import "../../verse.css";
import "../../verse-reader.css";

// The four Reader sections, in their fixed reading order. `Curator` replaced
// `About` everywhere in this pass; the legacy `section=about` URL still resolves
// (readerRuntimeModel.canonicalReaderSection) but is never written back.
const READER_SECTIONS = [
  { key: "archive", label: "Archive" },
  { key: "saved", label: "Saved" },
  { key: "references", label: "References" },
  { key: "curator", label: "Curator" },
];

// A bounded lead-in taken from content the works projection ALREADY carries, so
// a featured card costs no extra request. The visible text is clamped by CSS as
// well; this bound keeps the DOM honest for screen readers and long bodies.
const FEATURED_PREVIEW_MAX = 420;
function featuredPreview(work) {
  const body = String(work?.body || "").replace(/\s+/g, " ").trim();
  if (!body) return "";
  const excerpt = String(work?.excerpt || "").replace(/\s+/g, " ").trim();
  // Never repeat the abstract back as if it were the work.
  if (excerpt && body.startsWith(excerpt.slice(0, 60))) {
    const rest = body.slice(excerpt.length).trim();
    if (!rest) return "";
    return rest.length > FEATURED_PREVIEW_MAX ? `${rest.slice(0, FEATURED_PREVIEW_MAX).replace(/\s+\S*$/, "")}…` : rest;
  }
  return body.length > FEATURED_PREVIEW_MAX
    ? `${body.slice(0, FEATURED_PREVIEW_MAX).replace(/\s+\S*$/, "")}…`
    : body;
}

function linkHost(url) {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function readerAvatarSrc(avatar) {
  const source = typeof avatar === "string" ? avatar : avatar?.src;
  if (typeof source !== "string" || !source || source.length > 2048) return "";
  if (source.startsWith("/") && !source.startsWith("//")) {
    return /[\s"'\\]/.test(source) ? "" : source;
  }
  try {
    const parsed = new URL(source);
    return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password
      ? source
      : "";
  } catch {
    return "";
  }
}

function ReaderAvatarEditor({ id, name, avatar, busy = false, disabled = false, onSelect, onRemove }) {
  const inputRef = useRef(null);
  const src = readerAvatarSrc(avatar);
  return (
    <div className="rd-avatar-editor">
      <span className="rd-avatar-preview" aria-hidden="true">
        {src ? <img src={src} alt="" /> : String(name || "R").charAt(0).toUpperCase()}
      </span>
      <div className="rd-avatar-copy">
        <span className="cl">Profile picture</span>
        <p>{busy ? "Uploading…" : src ? "Use a new image or remove this one." : "Add an image for this Reader profile."}</p>
        <input ref={inputRef} id={id} className="rd-avatar-input" type="file" accept="image/*"
          disabled={disabled || busy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onSelect(file);
          }} />
        <div className="rd-avatar-actions">
          <button type="button" className="rd-btn sm" disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}>{src ? "Replace picture" : "Add picture"}</button>
          {src ? <button type="button" className="rd-btn sm" disabled={disabled || busy}
            onClick={onRemove}>Remove</button> : null}
        </div>
      </div>
    </div>
  );
}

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
    runtime, works, archivedWorks, savedWorks, resources, loading, paging, nextCursor,
    archivedCursor, archivedPaging, resourceCursor, resourcesPaging,
    error, worksError, resourcesError, dependencies, online,
  } = model.server;
  const { capabilities, topicPresets, setupTasks } = model.semantic;
  const {
    nav, activeWork, compose, draft, draftError, pending, discard, confirmAction,
    identityEditor, curatorEditor, profileOverlay, discussion, setupVisible, textNote, toast, notice,
  } = model.presentation;
  const actions = model.actions;
  const [paperMode, setPaperMode] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const mainRef = useRef(null);
  // Applied design is presentation, not privilege: every reader of the archive
  // gets it. `recipeState.presentation` is resolved server-side and is null
  // unless this recipe instance carries an exact frozen contract binding.
  const designStyle = useMemo(
    () => readerPresentationStyle(verse?.recipeState?.presentation?.surfaces),
    [verse?.recipeState?.presentation],
  );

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

  // TWO identities. `verseTitle` is the official Verse name shown in the mast;
  // `archiveTitle` is the archive display name shown in the body masthead and
  // edited through "Edit archive identity". They may differ, and the archive
  // name's rendered size can never exceed the Verse title's (verse-reader.css
  // derives both from one ramp).
  const verseTitle = runtime?.identity?.verseTitle || ui.title || "Reader Archive";
  const archiveTitle = runtime?.identity?.title || ui.archiveDisplayName || verseTitle;
  const archiveDescription = runtime?.identity?.description || ui.subtitle || ui.description
    || "A quiet publishing archive for written work and references.";
  // Curator identity is the exact Verse owner's active subaccount. When the
  // server has not projected one yet it stays a stable role label — it never
  // degrades into the archive's own name.
  const curator = runtime?.identity?.curator?.displayName
    ? runtime.identity.curator
    : { displayName: "Curator", avatar: runtime?.identity?.curator?.avatar || null };
  const curatorBio = String(curator.bio || "").trim();
  const curatorLinks = Array.isArray(curator.links) ? curator.links : [];
  const curatorFavourites = (curator.favouriteWorkIds || []).map((id) => works.find((work) => work.id === String(id))).filter(Boolean);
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

  // The mast: official Verse title far left, sections centred, actions far
  // right, everything on one vertical axis. The decorative mark beside the
  // title is gone — the title itself is now the identity.
  const renderChrome = () => (
    <div className="rd-chrome">
      <span className="nm" title={verseTitle}>{verseTitle}</span>
      <nav className="rd-nav" aria-label="Reader sections">
        {[
          ...READER_SECTIONS,
          ...(capabilities.canManageWorks ? [{ key: "archived", label: "Archived" }] : []),
        ].map((section) => (
          <button key={section.key} type="button" className={nav.section === section.key ? "on" : ""}
            aria-current={nav.section === section.key ? "page" : undefined}
            onClick={() => actions.setSection(section.key)}>{section.label}</button>
        ))}
        <button type="button" className={!capabilities.canEditOwnProfile ? "is-muted" : ""}
          disabled={!capabilities.canEditOwnProfile}
          title={!capabilities.canEditOwnProfile ? "Your Reader profile is the curator profile." : undefined}
          onClick={() => actions.openProfile(runtime?.viewer?.subaccountId)}>
          <User size={13} aria-hidden="true" /> Profile
        </button>
      </nav>
      <div className="rd-mast-acts">
        {capabilities.canManageWorks ? (
          <button type="button" className="rd-mastbtn primary" onClick={() => actions.beginCompose(null)}>
            <PenLine size={14} strokeWidth={1.9} aria-hidden="true" /> New work
          </button>
        ) : null}
        <button type="button" className="rd-mastbtn" onClick={actions.shareArchive}>
          <Share2 size={14} strokeWidth={1.8} aria-hidden="true" /> Share
        </button>
      </div>
    </div>
  );

  // The SHARED Verse celebration, identical across every recipe's checklist.
  const celebrateRef = useRef(null);
  if (celebrateRef.current === null) celebrateRef.current = createVerseTaskWatcher();
  useEffect(() => { celebrateRef.current(setupTasks); }, [setupTasks]);

  const renderSetup = () => {
    if (!capabilities.canManageWorks || !setupVisible || !setupTasks.length) return null;
    // Setup truth is derived from canonical state, so it must not be shown
    // while that state is still arriving.
    if (worksState === "loading" || resourcesState === "loading") return null;
    const complete = setupTasks.filter((task) => task.done).length;
    if (complete === setupTasks.length) return null;
    const nextTask = setupTasks.find((task) => !task.done) || null;
    return (
      // A bounded onboarding PANEL, not a full-width band: the width cap and the
      // centred task grid live in verse-reader.css so no screenshot resolution
      // is hard-coded here. The completion metadata and the dismiss control are
      // one aligned group (`.meta`) rather than two controls that drift apart.
      <section className={`rd-setup${setupOpen ? " is-open" : ""}`} data-role="reader-setup"
        aria-labelledby="rd-setup-title">
        <div className="sh">
          <h2 className="t" id="rd-setup-title">Start this Reader</h2>
          <div className="meta">
            <span className="pg">{complete} of {setupTasks.length} done</span>
            <button type="button" className="steps-toggle" aria-expanded={setupOpen} aria-controls="rd-setup-tasks"
              onClick={() => setSetupOpen((value) => !value)}>
              {setupOpen ? "Hide steps" : "Show steps"}
            </button>
            <button type="button" className="x" onClick={() => actions.setSetupVisible(false)} aria-label="Dismiss setup checklist">
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
        {nextTask ? (
          <p className="rd-setup-next">
            Next: <button type="button" className="rd-alink" onClick={() => actions.activateSetupTask(nextTask)}>{nextTask.label}</button>
          </p>
        ) : null}
        {/* An ordered list, so the ordinal a sighted reader sees is the same
            order assistive tech already gets from the list itself. The printed
            ordinal is therefore decorative and hidden — announcing "01" beside
            "item 1 of 6" would be the same information twice. */}
        <ol className="rd-tasks" id="rd-setup-tasks" role="list">
          {setupTasks.map((task, index) => (
            <li key={task.key}>
              <button type="button" className={`rd-task${task.done ? " done" : ""}`}
                disabled={task.done} onClick={() => actions.activateSetupTask(task)} title={task.hint || ""}>
                <span className="ord" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                {/* The tick is drawn in CSS, not typed — see `.rd-task .cb`. */}
                <span className="cb" aria-hidden="true" />
                <span className="lab">{task.label}</span>
                <span className="rd-sr">{task.done ? " — done" : " — not done yet"}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    );
  };

  // The curator summary card. Accessible card-link pattern: the curator name is
  // the ONE control that opens the Curator page, stretched over the card by a
  // `::after` overlay; Share / Edit are its siblings, lifted above that overlay
  // by their own stacking context. No interactive element is nested in another,
  // and the control's accessible name states its destination rather than
  // leaving "E. Marchetti" to mean an unknown action.
  const renderAuthor = () => (
    <div className="rd-author" data-role="curator-card">
      <span className="av" aria-hidden="true">
        {readerAvatarSrc(curator.avatar) ? <img src={readerAvatarSrc(curator.avatar)} alt="" /> : String(curator.displayName || "C").charAt(0).toUpperCase()}
      </span>
      <div className="who">
        <div className="role">Curator</div>
        <h2 className="nm">
          <button type="button" className="rd-cc-open" onClick={() => actions.setSection("curator")}>
            {curator.displayName}<span className="rd-sr"> — open the curator page</span>
          </button>
        </h2>
        {/* The archive description is archive content, not a curator biography.
            Once a real curator bio exists it is the only thing shown here; when
            it does not, the card says so plainly rather than borrowing the
            archive's own description. */}
        <p className="bio">
          {curatorBio || (capabilities.canEditCuratorProfile
            ? "You have not written a curator biography yet."
            : "This curator has not written a biography yet.")}
        </p>
        <div className="links">
          <button type="button" className="rd-ghostbtn" onClick={actions.shareArchive}>
            <Share2 size={13} aria-hidden="true" /> Share archive
          </button>
          {capabilities.canEditArchiveIdentity ? (
            <button type="button" className="rd-ghostbtn" onClick={actions.openIdentityEditor}>
              <PenLine size={13} aria-hidden="true" /> Edit archive identity
            </button>
          ) : null}
        </div>
      </div>
      {renderStats()}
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
    const savePending = Boolean(pending[`save-work:${work.id}`]);
    const presenceCopy = readerPresenceCopy(work.presence);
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
          {work.author?.subaccountId ? (
            <button type="button" className="rd-profile-link" onClick={() => actions.openProfile(work.author.subaccountId)}>
              {work.author?.name || curator.displayName}
            </button>
          ) : <span>{work.author?.name || curator.displayName}</span>}
          <span aria-hidden="true">·</span><span>{readingMinutes(work)} min</span>
          {presenceCopy ? <><span aria-hidden="true">·</span><span className="rd-presence">
            <Users size={11} aria-hidden="true" /> {presenceCopy}
          </span></> : null}
          {work.discussionEnabled ? <><span aria-hidden="true">·</span><span>
            <MessageCircle size={11} aria-hidden="true" /> {work.discussion?.total || 0}
          </span></> : null}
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
            <>
              <button type="button" className="rd-alink" onClick={() => actions.toggleSave(work)} disabled={savePending}>
                {savePending ? <Loader2 size={12} className="rd-skel-spin" aria-hidden="true" />
                  : <Bookmark size={12} fill={work.saved ? "currentColor" : "none"} aria-hidden="true" />}
                {work.saved ? "Saved" : "Save"}<span className="rd-sr"> “{work.title}”</span>
              </button>
              <button type="button" className="rd-alink" onClick={() => shareWork(work)}>
                <Share2 size={12} aria-hidden="true" /> Share<span className="rd-sr"> “{work.title}”</span>
              </button>
            </>
          )}
        </div>
        {work.discussionEnabled && work.discussion?.preview?.length ? (
          <div className="rd-discussion-preview" data-role="reader-discussion-preview">
            {work.discussion.preview.slice(0, 2).map((comment) => (
              <p key={comment.id}><b>{comment.author?.displayName || "Former member"}</b> {comment.text}</p>
            ))}
          </div>
        ) : null}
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

  // The topic rail: one thin boundary with an opaque, fixed "All" compartment
  // beside a separate horizontal scroller. Keeping the pinned control outside
  // the overflow layer means topic chips can never paint through or beneath it.
  // Selection is stated in words as well as shape (`aria-pressed` plus a check
  // glyph), never colour alone.
  const renderTopicRail = () => {
    if (!topics.length) return null;
    return (
      <div className="rd-topics" role="group" aria-label="Filter loaded works by topic">
        <div className="rd-topics-all">
          <button type="button" className={`rd-chip all${nav.topic === "all" ? " on" : ""}`}
            aria-pressed={nav.topic === "all"} onClick={() => actions.setTopic("all")}>
            <span className="lb">All</span> <span className="ct">{works.length}</span>
          </button>
        </div>
        <div className="rd-topics-scroll" data-role="topic-scroller">
          {topics.map((topic) => (
            <button key={topic.topicKey} type="button" className={`rd-chip${nav.topic === topic.topicKey ? " on" : ""}`}
              aria-pressed={nav.topic === topic.topicKey} title={topic.topic}
              onClick={() => actions.setTopic(topic.topicKey)}>
              <span className="lb">{topic.topic}</span> <span className="ct">{topic.count}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  // The Featured spotlight. It sits ABOVE the Works heading/rail so the archive
  // reads Curator → Featured → the full index, and its heading carries the same
  // editorial weight as Works rather than a mono metadata kicker. The marker is
  // part of the heading, not metadata beside it.
  //
  // The topic rail filters the INDEX, not the spotlight. Featuring a work is a
  // standing curatorial statement about the archive as a whole; a reader
  // narrowing the index to one topic has not withdrawn it, so hiding the
  // spotlight on filter made the curator's own promotion look conditional.
  const renderFeatured = () => {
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
          {shown.map((work) => {
            const preview = featuredPreview(work);
            return (
              <button key={work.id} type="button" className="rd-featc" onClick={() => actions.openWork(work)}>
                <span className="star"><Star size={11} fill="currentColor" aria-hidden="true" /> Featured</span>
                <span className="ti">{work.title}</span>
                {work.excerpt ? <span className="ex">{work.excerpt}</span> : null}
                {preview ? <span className="pv">{preview}</span> : null}
                <span className="foot">
                  <span>{work.topic}</span><span aria-hidden="true">·</span>
                  <span>{formatWorkDate(work.publishedAt)}</span><span aria-hidden="true">·</span>
                  <span>{readingMinutes(work)} min</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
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
      {/* Curator card, then References, then the full-width Works index. The
          profile/reference region sits ABOVE Works so the works list can span
          the whole content width beneath it. */}
      <div className="rd-block rd-curator-notes-grid">
        {renderAuthor()}
        {/* A noteboard, not a diagnostics card: the heading and every note are
            centred on the board and set in the approved casual faces. The board
            keeps its own minimum height so an empty board reads as quiet rather
            than broken. */}
        <aside className="rd-note-board" aria-label="Curator notes">
          <div className="rd-sec rd-nb-head"><h2>Notes</h2></div>
          {(runtime?.identity?.notes || []).length ? (
            <div className="rd-note-list">{runtime.identity.notes.map((note) => <p key={note.id}>{note.text}</p>)}</div>
          ) : <p className="rd-muted rd-note-empty">No notes from the curator yet.</p>}
          {capabilities.canEditNotes ? (
            <div className="rd-note-act">
              <button type="button" className="rd-alink" onClick={actions.openIdentityEditor}><PenLine size={12} aria-hidden="true" /> Edit notes</button>
            </div>
          ) : null}
        </aside>
      </div>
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
            reconciling row-by-row. Without it a filter change re-labels the
            rows in place — every title and every date mutating at once, in one
            frame — which is exactly the "rough" jump the transition below
            exists to replace. The key makes it a clean out/in. */}
        <div className="rd-worklist" key={nav.topic} data-role="worklist">{renderWorksIndex()}</div>
      </div>
    </>
  );

  // The Curator page — the full Reader-specific curator profile.
  const renderCurator = () => (
    <>
      <div className="rd-block">
        <div className="rd-curator" data-role="curator-profile">
          <span className="rd-cpfp" aria-hidden="true">
            {readerAvatarSrc(curator.avatar)
              ? <img src={readerAvatarSrc(curator.avatar)} alt="" />
              : String(curator.displayName || "C").charAt(0).toUpperCase()}
          </span>
          <div className="rd-cid">
            <div className="rd-crole">Curator</div>
            <h1>{curator.displayName}</h1>
            <p className="rd-chandle">{archiveTitle}</p>
          </div>
          <div className="rd-cacts">
            <button type="button" className="rd-ghostbtn" onClick={actions.shareArchive}>
              <Share2 size={13} aria-hidden="true" /> Share archive
            </button>
            {capabilities.canEditArchiveIdentity ? (
              <button type="button" className="rd-ghostbtn" onClick={actions.openIdentityEditor}>
                <PenLine size={13} aria-hidden="true" /> Edit archive identity
              </button>
            ) : null}
            {capabilities.canEditCuratorProfile ? (
              <button type="button" className="rd-ghostbtn" onClick={actions.openCuratorEditor}>
                <User size={13} aria-hidden="true" /> Edit curator profile
              </button>
            ) : null}
          </div>
          <div className="rd-cbody">
            <p className={`rd-cbio${curatorBio ? "" : " is-empty"}`}>
              {curatorBio || (capabilities.canEditCuratorProfile
                ? "You have not written a curator biography yet. Add one from Edit curator profile."
                : "This curator has not written a biography yet.")}
            </p>
            {curatorLinks.length ? (
              <div className="rd-clinks">
                {curatorLinks.map((link) => (
                  <a key={link.url} className="rd-clink" href={link.url}
                    target="_blank" rel="noopener noreferrer nofollow ugc">
                    <Link2 size={13} aria-hidden="true" />
                    <span className="lb">{link.label || linkHost(link.url)}</span>
                    <ExternalLink size={12} aria-hidden="true" />
                    <span className="rd-sr"> (opens in a new tab)</span>
                  </a>
                ))}
              </div>
            ) : null}
            {curatorFavourites.length ? (
              <div className="rd-curator-favourites">
                <h2>Curator favourites</h2>
                {curatorFavourites.map((work, index) => (
                  <button type="button" key={work.id} onClick={() => actions.openWork(work)}>
                    <span>{index + 1}</span><b>{work.title}</b>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {renderStats()}
        </div>
      </div>
    </>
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
        {archivedState === "loading" ? <WorksSkeleton rows={2} />
          : archivedState === "failed" ? (
            <ScopedFailure title="Archived works could not be loaded" message={worksError}
              onRetry={actions.retryAll} retrying={pending.retryAll === true} />
          ) : archivedWorks.length ? archivedWorks.map((work) => <WorkRow key={work.id} work={work} archived />)
            : <div className="rd-empty"><div className="ei" aria-hidden="true"><Archive size={22} /></div>
              <h3>Nothing is archived</h3><p>Works you archive are kept here and can be restored.</p></div>}
      </div>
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

  const renderSaved = () => <>
    <header className="rd-mast"><div className="lbl"><Bookmark size={12} aria-hidden="true" /> Your shelf</div><h1>Saved works</h1>
      <p className="desc">Works you saved from this Reader. Archived or inaccessible work is omitted.</p></header>
    <div className="rd-block">
      <div className="rd-sec"><h2>Saved works</h2></div>
      <div className="rd-worklist">
        {savedWorks.length ? savedWorks.map((work) => <WorkRow key={work.id} work={work} />)
          : <div className="rd-empty"><div className="ei" aria-hidden="true"><Bookmark size={22} /></div>
            <h3>No saved works</h3><p>Save a work from the archive or reading view to keep it here.</p></div>}
      </div>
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
          onOpenProfile={actions.openProfile}
          onToggleSave={actions.toggleSave}
          savePending={pending[`save-work:${activeWork.id}`] === true}
          discussion={discussion}
          onDiscussionChange={(text) => actions.setDiscussion({ ...discussion, text })}
          onDiscussionSubmit={actions.postDiscussion}
          onDiscussionReply={(replyTo) => actions.setDiscussion({ ...discussion, replyTo })}
          onDiscussionMore={() => actions.fetchDiscussion(activeWork.id, discussion.cursor, true)}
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
    if (nav.section === "saved") return renderSaved();
    if (nav.section === "curator") return renderCurator();
    if (nav.section === "archived") return renderArchived();
    return renderHome();
  };

  return (
    <section className="rd" data-recipe="reader" data-reader-surface="true"
      data-works-state={worksState} data-resources-state={resourcesState}
      // The recipe's own semantic projection. `recipeState.presentation` is
      // null for every unbound archive, so the style is null and the accepted
      // presentation renders untouched. A BOUND archive is marked in the DOM so
      // "bound and clean" is observable and never mistaken for unbound.
      data-design-bound={designStyle ? "true" : undefined}
      style={designStyle || undefined}>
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
          {/* The separation is stated in the UI, not left for an owner to
              discover: this flow edits the archive, never the Verse. */}
          <p className="rd-cmsg warn" role="note">
            This changes how the archive presents itself. The Verse is still called
            “{verseTitle}” everywhere else, and renaming it is a separate action in the
            Command Panel.
          </p>
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-identity-title">Archive display name</label>
            <input id="rd-identity-title" className="rd-cinput" maxLength={120} data-reader-autofocus
              value={identityEditor.title} disabled={identityEditor.busy}
              onChange={(event) => actions.setIdentityEditor({ ...identityEditor, title: event.target.value })} />
          </div>
          <fieldset className="rd-cattach">
            <legend className="cl">Notes <span className="opt">up to 7 short notes</span></legend>
            {(identityEditor.notes || []).map((note, index) => (
              <div className="rd-clinkrow" key={note.id || index}>
                <textarea className="rd-cinput" maxLength={500} value={note.text} disabled={identityEditor.busy}
                  aria-label={`Note ${index + 1}`}
                  onChange={(event) => actions.setIdentityEditor({ ...identityEditor,
                    notes: identityEditor.notes.map((row, i) => i === index ? { ...row, text: event.target.value } : row),
                  })} />
                <button type="button" className="rd-iconbtn" aria-label={`Remove note ${index + 1}`}
                  onClick={() => actions.setIdentityEditor({ ...identityEditor, notes: identityEditor.notes.filter((_, i) => i !== index) })}>
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            ))}
            {(identityEditor.notes || []).length < 7 ? (
              <button type="button" className="rd-ghostbtn" onClick={() => actions.setIdentityEditor({
                ...identityEditor, notes: [...(identityEditor.notes || []), { id: null, text: "" }],
              })}><Plus size={13} aria-hidden="true" /> Add note</button>
            ) : null}
          </fieldset>
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-identity-desc">Archive description</label>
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

      {curatorEditor ? (
        <ReaderDialog title="Edit curator profile" onClose={actions.closeCuratorEditor}
          closeDisabled={curatorEditor.busy || curatorEditor.avatarBusy} describedById={curatorEditor.error ? "rd-curator-error" : null}>
          {/* A different durable owner from archive identity, and the copy says
              so: this is the curator's own Verse profile, not archive content. */}
          <p className="rd-cmsg warn" role="note">
            This is your curator profile in this Verse. It is separate from the archive’s
            own name and description.
          </p>
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-curator-name">Display name</label>
            <input id="rd-curator-name" className="rd-cinput" maxLength={READER_CURATOR_LIMITS.displayName}
              data-reader-autofocus value={curatorEditor.displayName} disabled={curatorEditor.busy || curatorEditor.avatarBusy}
              onChange={(event) => actions.setCuratorEditor({ ...curatorEditor, displayName: event.target.value })} />
          </div>
          <ReaderAvatarEditor id="rd-curator-avatar" name={curatorEditor.displayName}
            avatar={curatorEditor.avatar} busy={curatorEditor.avatarBusy} disabled={curatorEditor.busy}
            onSelect={actions.selectCuratorAvatar} onRemove={actions.removeCuratorAvatar} />
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-curator-bio">
              Biography <span className="opt">{String(curatorEditor.bio || "").length}/{READER_CURATOR_LIMITS.bio}</span>
            </label>
            <textarea id="rd-curator-bio" className="rd-cinput abstract" maxLength={READER_CURATOR_LIMITS.bio}
              value={curatorEditor.bio} disabled={curatorEditor.busy || curatorEditor.avatarBusy}
              onChange={(event) => actions.setCuratorEditor({ ...curatorEditor, bio: event.target.value })} />
          </div>
          <fieldset className="rd-cattach">
            <legend className="cl">
              Links <span className="opt">up to {READER_CURATOR_LIMITS.links}</span>
            </legend>
            {(curatorEditor.links || []).map((link, index) => (
              <div className="rd-clinkrow" key={index}>
                <div className="lbf">
                  <label className="rd-sr" htmlFor={`rd-curator-link-label-${index}`}>Label for link {index + 1}</label>
                  <input id={`rd-curator-link-label-${index}`} className="rd-cinput" placeholder="Label"
                    maxLength={READER_CURATOR_LIMITS.linkLabel} value={link.label} disabled={curatorEditor.busy}
                    onChange={(event) => actions.setCuratorEditor({
                      ...curatorEditor,
                      links: curatorEditor.links.map((row, i) => i === index ? { ...row, label: event.target.value } : row),
                    })} />
                </div>
                <div className="urf">
                  <label className="rd-sr" htmlFor={`rd-curator-link-url-${index}`}>Web address for link {index + 1}</label>
                  <input id={`rd-curator-link-url-${index}`} className="rd-cinput" placeholder="https://…"
                    inputMode="url" maxLength={300} value={link.url} disabled={curatorEditor.busy}
                    onChange={(event) => actions.setCuratorEditor({
                      ...curatorEditor,
                      links: curatorEditor.links.map((row, i) => i === index ? { ...row, url: event.target.value } : row),
                    })} />
                </div>
                <button type="button" className="rd-iconbtn" disabled={curatorEditor.busy}
                  aria-label={`Remove link ${index + 1}`}
                  onClick={() => actions.setCuratorEditor({
                    ...curatorEditor, links: curatorEditor.links.filter((_, i) => i !== index),
                  })}>
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            ))}
            {(curatorEditor.links || []).length < READER_CURATOR_LIMITS.links ? (
              <button type="button" className="rd-ghostbtn" disabled={curatorEditor.busy}
                onClick={() => actions.setCuratorEditor({
                  ...curatorEditor, links: [...(curatorEditor.links || []), { label: "", url: "" }],
                })}>
                <Plus size={13} aria-hidden="true" /> Add a link
              </button>
            ) : null}
            <p className="hint">Links open in a new tab. Only web addresses starting with http:// or https:// can be saved.</p>
          </fieldset>
          <fieldset className="rd-cattach">
            <legend className="cl">Favourite works <span className="opt">rank up to 3</span></legend>
            {works.map((work) => {
              const selected = (curatorEditor.favouriteWorkIds || []).includes(work.id);
              return (
                <label className="rd-attach" key={work.id}>
                  <input type="checkbox" checked={selected}
                    disabled={!selected && (curatorEditor.favouriteWorkIds || []).length >= 3}
                    onChange={() => actions.setCuratorEditor({
                      ...curatorEditor,
                      favouriteWorkIds: selected
                        ? curatorEditor.favouriteWorkIds.filter((id) => id !== work.id)
                        : [...curatorEditor.favouriteWorkIds, work.id],
                    })} />
                  <span className="info"><span className="t">{work.title}</span></span>
                  {selected ? <span className="ty">#{curatorEditor.favouriteWorkIds.indexOf(work.id) + 1}</span> : null}
                </label>
              );
            })}
          </fieldset>
          {curatorEditor.error ? <p className="rd-cmsg" id="rd-curator-error" role="alert">{curatorEditor.error}</p> : null}
          <div className="rd-cactions">
            <button type="button" className="rd-btn" disabled={curatorEditor.busy || curatorEditor.avatarBusy}
              onClick={actions.closeCuratorEditor}>Cancel</button>
            <span className="sp" />
            <button type="button" className="rd-btn primary" disabled={curatorEditor.busy || curatorEditor.avatarBusy}
              aria-busy={curatorEditor.busy || undefined} onClick={actions.saveCuratorProfile}>
              {curatorEditor.busy ? <Loader2 size={15} className="rd-skel-spin" aria-hidden="true" /> : null}
              {curatorEditor.busy ? "Saving…" : "Save curator profile"}
            </button>
          </div>
        </ReaderDialog>
      ) : null}

      {profileOverlay ? (
        <ReaderDialog title={profileOverlay.profile?.displayName || "Reader profile"} onClose={actions.closeProfile}
          closeDisabled={profileOverlay.busy || profileOverlay.draft?.avatarBusy}>
          {profileOverlay.loading ? <div className="rd-state">Loading profile…</div> : null}
          {profileOverlay.error ? <p className="rd-cmsg" role="alert">{profileOverlay.error}</p> : null}
          {profileOverlay.profile && !profileOverlay.editing ? (
            <div className="rd-member-profile">
              <span className="rd-cpfp" aria-hidden="true">{readerAvatarSrc(profileOverlay.profile.avatar)
                ? <img src={readerAvatarSrc(profileOverlay.profile.avatar)} alt="" />
                : String(profileOverlay.profile.displayName || "R").charAt(0)}</span>
              <div><p className="rd-crole">{profileOverlay.profile.role}</p><h2>{profileOverlay.profile.displayName}</h2>
                <p>{profileOverlay.profile.bio || "No biography yet."}</p></div>
              {(profileOverlay.profile.links || []).map((link) => <a key={link.url} href={link.url}
                target="_blank" rel="noopener noreferrer nofollow ugc">{link.label || linkHost(link.url)} <ExternalLink size={12} aria-hidden="true" /></a>)}
              <section className="rd-profile-saves" aria-labelledby="rd-profile-saves-title">
                <h3 id="rd-profile-saves-title">Saved works</h3>
                {(profileOverlay.profile.savedWorks || []).length ? (
                  <ol>
                    {profileOverlay.profile.savedWorks.map((saved) => (
                      <li key={saved.id}>
                        <button type="button" onClick={() => actions.openProfileSavedWork(saved.id)}>
                          <span>{saved.title}</span><small>{saved.topic}</small>
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : <p>No saved works yet.</p>}
              </section>
              {profileOverlay.canEdit ? <button type="button" className="rd-btn" onClick={actions.editOpenProfile}>
                <PenLine size={13} aria-hidden="true" /> Edit profile
              </button> : null}
            </div>
          ) : null}
          {profileOverlay.editing ? (
            <div className="rd-member-profile-edit">
              <ReaderAvatarEditor id="rd-member-avatar" name={profileOverlay.draft.displayName}
                avatar={profileOverlay.draft.avatar} busy={profileOverlay.draft.avatarBusy} disabled={profileOverlay.busy}
                onSelect={actions.selectOpenProfileAvatar} onRemove={actions.removeOpenProfileAvatar} />
              <label className="cl" htmlFor="rd-member-name">Display name</label>
              <input id="rd-member-name" className="rd-cinput" maxLength={80} value={profileOverlay.draft.displayName}
                disabled={profileOverlay.busy || profileOverlay.draft.avatarBusy}
                onChange={(event) => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft, displayName: event.target.value } })} />
              <label className="cl" htmlFor="rd-member-bio">Biography</label>
              <textarea id="rd-member-bio" className="rd-cinput" maxLength={400} value={profileOverlay.draft.bio}
                onChange={(event) => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft, bio: event.target.value } })} />
              <fieldset className="rd-cattach"><legend className="cl">Links</legend>
                {(profileOverlay.draft.links || []).map((link, index) => (
                  <div className="rd-clinkrow" key={index}>
                    <input className="rd-cinput" aria-label={`Link ${index + 1} label`} maxLength={48} value={link.label || ""}
                      onChange={(event) => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft,
                        links: profileOverlay.draft.links.map((row, i) => i === index ? { ...row, label: event.target.value } : row),
                      } })} />
                    <input className="rd-cinput" aria-label={`Link ${index + 1} address`} maxLength={300} value={link.url || ""}
                      onChange={(event) => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft,
                        links: profileOverlay.draft.links.map((row, i) => i === index ? { ...row, url: event.target.value } : row),
                      } })} />
                    <button type="button" className="rd-iconbtn" aria-label={`Remove link ${index + 1}`}
                      onClick={() => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft,
                        links: profileOverlay.draft.links.filter((_, i) => i !== index),
                      } })}><X size={13} aria-hidden="true" /></button>
                  </div>
                ))}
                {(profileOverlay.draft.links || []).length < 5 ? <button type="button" className="rd-ghostbtn"
                  onClick={() => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft,
                    links: [...(profileOverlay.draft.links || []), { label: "", url: "" }],
                  } })}><Plus size={13} aria-hidden="true" /> Add link</button> : null}
              </fieldset>
              <div className="rd-cactions">
                <button type="button" className="rd-btn" disabled={profileOverlay.busy || profileOverlay.draft.avatarBusy}
                  onClick={actions.cancelOpenProfileEdit}>Cancel</button>
                <span className="sp" />
                <button type="button" className="rd-btn primary" disabled={profileOverlay.busy || profileOverlay.draft.avatarBusy} onClick={actions.saveOpenProfile}>
                  {profileOverlay.busy ? "Saving…" : "Save profile"}
                </button>
              </div>
            </div>
          ) : null}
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
