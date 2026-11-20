import { canShareRecipeWork } from "../../recipeShare.js";
import NativeFileInput from "../../../../platform/NativeFileInput.jsx";
import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
// Reader — the SHARED presentation primitive layer.
//
// Every element of the Reader's visual vocabulary that more than one layout root
// renders lives here, extracted VERBATIM from the canonical Ink Archive
// placement so that a layout change is a re-arrangement and never a redraw. The
// markup, class vocabulary, accessible names, copy, pending wording and control
// meanings are the canonical ones; only the CONTAINER a root puts them in
// differs.
//
// Boundaries this module keeps:
//   · it is presentation only. Nothing here fetches, polls, normalizes,
//     authorizes, persists, caches or infers a permission — every capability
//     flag and every action it calls is handed to it by the one Reader runtime
//     mounted above layout resolution;
//   · it owns no state that outlives a render except the local UI state a
//     primitive legitimately owns (the reference shelf's own filter);
//   · it never reads a Resource URL, a storage identifier or a role. `ctx`
//     carries already-resolved capabilities and nothing else.

import { useCallback, useRef } from "react";
import {
  Archive, BookOpen, Bookmark, ChevronRight, Clock, CloudOff, ExternalLink, FileText, Library, Link2,
  ListFilter, Loader2, Lock, MessageCircle, PenLine, Plus, RotateCcw, Send as Share2, Star, StickyNote, TriangleAlert,
  Trash2, User, Users, X,
} from "lucide-react";

import { formatWorkDate, readingMinutes } from "../readerWork.js";
import { readerPresenceCopy } from "../readerRuntimeModel.js";
// Track A / A2a — outreach draft preview mode. `useDraftPreview()` is null for
// every live archive, so each preview branch below is inert outside a preview.
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";
import { isWorkProcessing } from "../../../../platform/verseRefresh.js";
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

/* ── small helpers, shared by every root ─────────────────────────────────── */

// A bounded lead-in taken from content the works projection ALREADY carries, so
// a featured card costs no extra request. The visible text is clamped by CSS as
// well; this bound keeps the DOM honest for screen readers and long bodies.
const FEATURED_PREVIEW_MAX = 420;

export function featuredPreview(work) {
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

export function linkHost(url) {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function readerAvatarSrc(avatar) {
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

export function ReaderAvatarEditor({ id, name, avatar, busy = false, disabled = false, onSelect, onRemove }) {
  const inputRef = useRef(null);
  const src = readerAvatarSrc(avatar);
  return (
    <div className="rd-avatar-editor">
      <span className="rd-avatar-preview" aria-hidden="true">
        {src ? <ProtectedImage src={src} alt="" /> : String(name || "R").charAt(0).toUpperCase()}
      </span>
      <div className="rd-avatar-copy">
        <span className="cl">Profile picture</span>
        <p>{busy ? "Uploading…" : src ? "Use a new image or remove this one." : "Add an image for this Reader profile."}</p>
        <NativeFileInput ref={inputRef} id={id} className="rd-avatar-input" type="file" accept="image/*"
          disabled={disabled || busy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onSelect(file);
          }} />
        <div className="rd-avatar-actions">
          <button type="button" className="rd-btn sm" disabled={disabled || busy}
            aria-label={src ? "Replace picture" : "Add picture"} onClick={() => inputRef.current?.click()}><Plus className="rd-phone-icon" size={18} aria-hidden="true" /><span className="rd-utility-label">{src ? "Replace picture" : "Add picture"}</span></button>
          {src ? <button type="button" className="rd-btn sm" disabled={disabled || busy}
            aria-label="Remove picture" onClick={onRemove}><X className="rd-phone-icon" size={18} aria-hidden="true" /><span className="rd-utility-label">Remove</span></button> : null}
        </div>
      </div>
    </div>
  );
}

/* ── dependency-state primitives ─────────────────────────────────────────── */

// A deliberate skeleton: the archive's own rhythm, so a slow network reads as
// "arriving" and can never be mistaken for "empty".
export function WorksSkeleton({ rows = 3 }) {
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

export function ScopedFailure({ title, message, onRetry, retrying, retryLabel = "Try again" }) {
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

export function OfflineStrip() {
  return (
    <div className="rd-offline" role="status">
      <CloudOff size={14} strokeWidth={1.9} aria-hidden="true" />
      <span>You are offline. Everything already loaded stays readable; changes cannot be saved until you reconnect.</span>
    </div>
  );
}

// The alternatives resolve identity before content, so they state the arrival of
// the archive itself as a bounded status strip rather than as an empty canvas.
// Canonical keeps its screen-reader-only live region and renders no strip.
export function BusyStrip({ label }) {
  return (
    <div className="rd-busystrip" role="status">
      <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ReaderNotice({ notice, onDismiss }) {
  if (!notice) return null;
  // "review": an edit saved but held until it is checked, neither done (it is
  // not published) nor not applied (it is saved). Plain, with no lead word.
  const review = notice.tone === "review";
  return (
    <div className={`rd-notice${review ? "" : notice.tone === "success" ? " ok" : " bad"}`} role="status" data-role="reader-notice">
      <span className="ic" aria-hidden="true">
        {review ? <Clock size={14} /> : notice.tone === "success" ? <Star size={14} fill="currentColor" /> : <TriangleAlert size={14} />}
      </span>
      <span className="tx">{review ? "" : notice.tone === "success" ? "Done: " : "Not applied: "}{notice.message}</span>
      <button type="button" className="rd-iconbtn sm" aria-label="Dismiss message" onClick={onDismiss}>
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );
}

// Only a failure that leaves the archive with no identity AND no content is
// allowed to replace the whole surface.
export function ReaderFatal({ message, onRetry, retrying }) {
  return (
    <div className="rd-empty" data-role="reader-fatal">
      <div className="ei" aria-hidden="true"><BookOpen size={22} /></div>
      <h3>This archive could not be opened</h3><p>{message}</p>
      <div className="acts">
        <button type="button" className="rd-btn" onClick={onRetry} disabled={retrying}
          aria-busy={retrying || undefined}>
          {retrying ? "Retrying…" : "Try again"}
        </button>
      </div>
    </div>
  );
}

/* ── topic navigation — ONE primitive, two orientations ──────────────────── */

// The topic rail: one thin boundary with an opaque, fixed "All" compartment
// beside a separate horizontal scroller. Keeping the pinned control outside
// the overflow layer means topic chips can never paint through or beneath it.
// Selection is stated in words as well as shape (`aria-pressed` plus a check
// glyph), never colour alone.
//
// `orient="column"` is the SAME semantic control set in a bounded, labelled
// vertical scrollport — the standing index the Reading Room keeps beside the
// canvas and the list both alternatives put inside their index sheet. Every
// topic is reachable and keyboard operable in both orientations.
export function ReaderTopicIndex({
  topics, totalCount, activeTopic, onSelect, orient = "row", label = "Filter loaded works by topic",
}) {
  // A preview names its topic shelves and counts nothing.
  const counted = !useDraftPreview();
  if (!topics.length) return null;
  if (orient === "column") {
    return (
      <nav className="rd-vtopics" aria-label={label} data-region="topic_rail">
        <div className="rd-vtopics-h">{label}</div>
        <ul className="rd-vtopics-list">
          <li>
            <button type="button" className={`rd-vtx${activeTopic === "all" ? " on" : ""}`}
              aria-pressed={activeTopic === "all"} onClick={() => onSelect("all")}>
              <span className="lb">All works</span>{counted ? <span className="ct">{totalCount}</span> : null}
            </button>
          </li>
          {topics.map((topic) => (
            <li key={topic.topicKey}>
              <button type="button" className={`rd-vtx${activeTopic === topic.topicKey ? " on" : ""}`}
                aria-pressed={activeTopic === topic.topicKey} title={topic.topic}
                onClick={() => onSelect(topic.topicKey)}>
                <span className="lb">{topic.topic}</span>{counted ? <span className="ct">{topic.count}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    );
  }
  return (
    <div className="rd-topics" role="group" aria-label={label} data-region="topic_rail">
      <div className="rd-topics-all">
        <button type="button" className={`rd-chip all${activeTopic === "all" ? " on" : ""}`}
          aria-pressed={activeTopic === "all"} onClick={() => onSelect("all")}>
          <span className="lb">All</span>{counted ? <> <span className="ct">{totalCount}</span></> : null}
        </button>
      </div>
      <div className="rd-topics-scroll" data-role="topic-scroller">
        {topics.map((topic) => (
          <button key={topic.topicKey} type="button" className={`rd-chip${activeTopic === topic.topicKey ? " on" : ""}`}
            aria-pressed={activeTopic === topic.topicKey} title={topic.topic}
            onClick={() => onSelect(topic.topicKey)}>
            <span className="lb">{topic.topic}</span>{counted ? <> <span className="ct">{topic.count}</span></> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ── the work index row ──────────────────────────────────────────────────── */

// The row is a plain container: its TITLE is the one control that opens the
// work, and the lifecycle controls are its siblings. `ctx` carries the resolved
// capabilities, the pending map, the curator fallback name and the actions — a
// root supplies placement (`columns`, `preview`) and nothing else.
export function ReaderWorkRow({ work, ctx, archived = false, columns = false, preview = true }) {
  const countToken = useRef({});
  const trackCountVisibility = ctx.actions.trackCountVisibility;
  const countRef = useCallback(node => trackCountVisibility?.(countToken.current, work.id, node), [trackCountVisibility, work.id]);
  const { capabilities, pending, actions, curatorName, compact = false } = ctx;
  const featurePending = Boolean(pending[`${work.id}:feature`]);
  const archivePending = Boolean(pending[`${work.id}:archive`]);
  const restorePending = Boolean(pending[`${work.id}:restore`]);
  const deletePending = Boolean(pending[`${work.id}:delete`]);
  const actionPending = featurePending || archivePending || restorePending || deletePending;
  const savePending = Boolean(pending[`save-work:${work.id}`]);
  const presenceCopy = readerPresenceCopy(work.presence);
  const spin = <Loader2 size={12} className="rd-skel-spin" aria-hidden="true" />;
  return (
    <article ref={countRef} className={`rd-work${columns ? " col" : ""}`} aria-busy={actionPending || undefined}>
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
        {/* Release 2.2.19k (owner, H3): still being checked; the row updates by itself when the check finishes. */}
        {isWorkProcessing(work) ? <><span aria-hidden="true">·</span><span className="rd-processing" role="status">
          <Loader2 size={11} className="rd-skel-spin" aria-hidden="true" /> Processing
        </span></> : null}
      </div>
      <h3>
        <button type="button" className="rd-work-open" onClick={() => actions.openWork(work)}>{work.title}</button>
      </h3>
      {preview && work.excerpt ? <p className="excerpt">{work.excerpt}</p> : null}
      <div className="foot">
        {work.author?.subaccountId ? (
          <button type="button" className="rd-profile-link" onClick={() => actions.openProfile(work.author.subaccountId)}>
            {work.author?.name || curatorName}
          </button>
        ) : <span>{work.author?.name || curatorName}</span>}
        <span aria-hidden="true">·</span><span>{readingMinutes(work)} min</span>
        {!compact && presenceCopy ? <><span aria-hidden="true">·</span><span className="rd-presence">
          <Users size={11} aria-hidden="true" /> {presenceCopy}
        </span></> : null}
        {work.discussionEnabled ? <><span aria-hidden="true">·</span><span>
          <MessageCircle size={11} aria-hidden="true" /> {work.discussion?.total || 0}
        </span></> : null}
        {capabilities.canManageWorks && !archived && !compact ? <>
          <button type="button" className="rd-alink" disabled={actionPending}
            onClick={() => actions.beginCompose(work)}>
            <PenLine size={12} aria-hidden="true" /><span className="rd-utility-label">Edit</span><span className="rd-sr"> “{work.title}”</span>
          </button>
          <button type="button" className="rd-alink" disabled={actionPending} aria-busy={featurePending || undefined}
            onClick={() => actions.featureWork(work)}>
            {featurePending ? spin : <Star size={12} fill={work.featured ? "currentColor" : "none"} aria-hidden="true" />}
            <span className="rd-utility-label">{featurePending ? "Saving…" : work.featured ? "Unfeature" : "Feature"}</span>
            <span className="rd-sr"> “{work.title}”</span>
          </button>
          <button type="button" className="rd-alink" disabled={actionPending} aria-busy={archivePending || undefined}
            onClick={() => actions.requestArchive(work)}>
            {archivePending ? spin : <Archive size={12} aria-hidden="true" />}
            <span className="rd-utility-label">{archivePending ? "Archiving…" : "Archive"}</span>
            <span className="rd-sr"> “{work.title}”</span>
          </button>
          <button type="button" className="rd-alink danger" disabled={actionPending} aria-busy={deletePending || undefined}
            onClick={() => actions.requestDelete(work)}>
            {deletePending ? spin : <Trash2 size={12} aria-hidden="true" />}
            <span className="rd-utility-label">{deletePending ? "Deleting…" : "Delete"}</span>
            <span className="rd-sr"> “{work.title}” permanently</span>
          </button>
        </> : null}
        {capabilities.canManageWorks && archived ? (
          <>
            <button type="button" className="rd-alink" disabled={actionPending} aria-busy={restorePending || undefined}
              onClick={() => actions.requestRestore(work)}>
              {restorePending ? spin : <RotateCcw size={12} aria-hidden="true" />}
              <span className="rd-utility-label">{restorePending ? "Restoring…" : "Restore"}</span>
              <span className="rd-sr"> “{work.title}”</span>
            </button>
            <button type="button" className="rd-alink danger" disabled={actionPending} aria-busy={deletePending || undefined}
              onClick={() => actions.requestDelete(work)}>
              {deletePending ? spin : <Trash2 size={12} aria-hidden="true" />}
              <span className="rd-utility-label">{deletePending ? "Deleting…" : "Delete"}</span>
              <span className="rd-sr"> “{work.title}” permanently</span>
            </button>
          </>
        ) : null}
        {archived ? (
          <button type="button" className="rd-alink" onClick={() => actions.openWork(work)}>
            <BookOpen size={12} aria-hidden="true" /><span className="rd-utility-label">Open</span><span className="rd-sr"> “{work.title}”</span>
          </button>
        ) : !compact ? (
          <>
            <button type="button" className="rd-alink" onClick={() => actions.toggleSave(work)} disabled={savePending}>
              {savePending ? <Loader2 size={12} className="rd-skel-spin" aria-hidden="true" />
                : <Bookmark size={12} fill={work.saved ? "currentColor" : "none"} aria-hidden="true" />}
              <span className="rd-utility-label">{work.saved ? "Saved" : "Save"}</span><span className="rd-sr"> “{work.title}”</span>
            </button>
            {canShareRecipeWork(work) ? <button type="button" className="rd-alink" onClick={() => actions.shareWork(work)}>
              <Share2 size={12} aria-hidden="true" /><span className="rd-utility-label">Share</span><span className="rd-sr"> “{work.title}”</span>
            </button> : null}
          </>
        ) : null}
      </div>
      {!compact && preview && work.discussionEnabled && work.discussion?.preview?.length ? (
        <div className="rd-discussion-preview" data-role="reader-discussion-preview">
          {work.discussion.preview.slice(0, 2).map((comment) => (
            <p key={comment.id}><b>{comment.author?.displayName || "Former member"}</b> {comment.text}</p>
          ))}
        </div>
      ) : null}
    </article>
  );
}

/* ── the works index (list + its six dependency states) ──────────────────── */

export function ReaderWorksEmpty({ topic, canManage, onClearTopic, onCompose, savedShelf = false, archivedShelf = false }) {
  if (savedShelf) {
    return (
      <div className="rd-empty">
        <div className="ei" aria-hidden="true"><Bookmark size={22} /></div>
        <h3>No saved works</h3><p>Save a work from the archive or reading view to keep it here.</p>
      </div>
    );
  }
  if (archivedShelf) {
    return (
      <div className="rd-empty">
        <div className="ei" aria-hidden="true"><Archive size={22} /></div>
        <h3>Nothing is archived</h3><p>Works you archive are kept here and can be restored.</p>
      </div>
    );
  }
  return (
    <div className="rd-empty">
      <div className="ei" aria-hidden="true"><BookOpen size={22} /></div>
      <h3>{topic === "all" ? "No works published yet" : "No works in this topic"}</h3>
      <p>{topic !== "all"
        ? "Nothing has been filed under this topic yet."
        : canManage ? "Publish a work to begin the archive." : "Nothing has been published here yet."}</p>
      {topic !== "all" ? (
        <div className="acts"><button type="button" className="rd-btn" onClick={onClearTopic}>
          <ListFilter size={14} aria-hidden="true" /> Clear filter
        </button></div>
      ) : canManage ? (
        <div className="acts"><button type="button" className="rd-btn primary" onClick={onCompose}>
          <Plus size={14} aria-hidden="true" /> New work
        </button></div>
      ) : null}
    </div>
  );
}

/**
 * The works index and every one of its dependency states, in the canonical
 * order: loading → scoped failure → stale banner over known content → rows →
 * empty → load more. `renderRows` lets a root arrange the SAME rows in one
 * column (canonical, Reading Room) or in ruled columns (Broadsheet) without
 * forking a single state, count or control.
 */
export function ReaderWorksIndex({
  works, state, errorMessage, ctx, topic, onClearTopic, onCompose,
  nextCursor = null, paging = false, onLoadMore = null,
  skeletonRows = 3, renderRows = null, emptyKind = null, archived = false,
}) {
  const preview = useDraftPreview();
  if (preview) {
    return (
      <DraftPlaceholder kind={emptyKind === "saved" ? "reader-saved" : "reader-works"}>
        {emptyKind === "saved"
          ? preview.copy.saved
          : topic && topic !== "all" ? preview.copy.worksTopic : preview.copy.worksAll}
      </DraftPlaceholder>
    );
  }
  if (state === "loading") return <WorksSkeleton rows={skeletonRows} />;
  if (state === "failed") {
    return (
      <ScopedFailure
        title={archived ? "Archived works could not be loaded" : "The works index could not be loaded"}
        message={errorMessage}
        onRetry={archived ? ctx.actions.retryAll : ctx.actions.retryWorks}
        retrying={(archived ? ctx.pending.retryAll : ctx.pending.retryWorks) === true}
      />
    );
  }
  const rows = renderRows
    ? renderRows(works)
    : works.map((work) => <ReaderWorkRow key={work.id} work={work} ctx={ctx} archived={archived} />);
  return (
    <>
      {!archived && (state === "stale" || state === "stale-empty") ? (
        <ScopedFailure
          title="Showing the works loaded earlier"
          message={errorMessage}
          onRetry={ctx.actions.retryWorks}
          retrying={ctx.pending.retryWorks === true}
          retryLabel="Refresh works"
        />
      ) : null}
      {works.length ? rows : (
        <ReaderWorksEmpty
          topic={topic}
          canManage={ctx.capabilities.canManageWorks}
          onClearTopic={onClearTopic}
          onCompose={onCompose}
          savedShelf={emptyKind === "saved"}
          archivedShelf={emptyKind === "archived"}
        />
      )}
      {nextCursor && onLoadMore ? (
        <div className="rd-cactions">
          <button type="button" className="rd-btn" disabled={paging} aria-busy={paging || undefined} onClick={onLoadMore}>
            {paging ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : null}
            {paging
              ? (archived ? "Loading more archived works…" : "Loading more works…")
              : (archived ? "Load more archived works" : "Load more works")}
          </button>
        </div>
      ) : null}
    </>
  );
}

/* ── featured ────────────────────────────────────────────────────────────── */

export function ReaderFeaturedCard({ work, onOpen, preview = true }) {
  const lead = preview ? featuredPreview(work) : "";
  return (
    <button type="button" className="rd-featc" onClick={() => onOpen(work)}>
      <span className="star"><Star size={11} fill="currentColor" aria-hidden="true" /> Featured</span>
      <span className="ti">{work.title}</span>
      {work.excerpt ? <span className="ex">{work.excerpt}</span> : null}
      {lead ? <span className="pv">{lead}</span> : null}
      <span className="foot">
        <span>{work.topic}</span><span aria-hidden="true">·</span>
        <span>{formatWorkDate(work.publishedAt)}</span><span aria-hidden="true">·</span>
        <span>{readingMinutes(work)} min</span>
      </span>
    </button>
  );
}

/* ── curator ─────────────────────────────────────────────────────────────── */

export function ReaderStats({ stats, countsKnown, referenceCountKnown }) {
  if (useDraftPreview()) return null;
  return (
    <div className="rd-stats" data-role="archive-stats" role="group" aria-label="Loaded archive counts">
      <div className="rd-stat"><div className="v">{countsKnown ? stats.works : "—"}</div><div className="k">Works loaded</div></div>
      <div className="rd-stat"><div className="v">{countsKnown ? stats.topics : "—"}</div><div className="k">Topics loaded</div></div>
      <div className="rd-stat"><div className="v">{referenceCountKnown ? stats.references : "—"}</div><div className="k">References loaded</div></div>
      <div className="rd-stat"><div className="v">{countsKnown ? stats.featured : "—"}</div><div className="k">Featured loaded</div></div>
    </div>
  );
}

// The curator summary card. Accessible card-link pattern: the curator name is
// the ONE control that opens the Curator page, stretched over the card by a
// `::after` overlay; Share / Edit are its siblings, lifted above that overlay
// by their own stacking context. No interactive element is nested in another,
// and the control's accessible name states its destination rather than
// leaving "E. Marchetti" to mean an unknown action.
export function ReaderCuratorCard({ identity, capabilities, actions, stats, countsKnown, referenceCountKnown }) {
  const { curator, curatorBio } = identity;
  const preview = useDraftPreview();
  if (preview) {
    // The curator region as structure: the role, and where the person goes.
    return (
      <div className="rd-author" data-role="curator-card" data-draft-preview="true">
        <span className="av" aria-hidden="true"><User size={30} strokeWidth={1.4} /></span>
        <div className="who">
          <div className="role">Curator</div>
          <DraftPlaceholder kind="reader-curator" compact>{preview.copy.curator}</DraftPlaceholder>
        </div>
      </div>
    );
  }
  return (
    <div className="rd-author" data-role="curator-card">
      <span className="av" aria-hidden="true">
        {readerAvatarSrc(curator.avatar) ? <ProtectedImage src={readerAvatarSrc(curator.avatar)} alt="" /> : String(curator.displayName || "C").charAt(0).toUpperCase()}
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
          {capabilities.canShare === true ? <button type="button" className="rd-ghostbtn" onClick={actions.shareArchive}>
            <Share2 size={13} aria-hidden="true" /><span className="rd-utility-label">Share archive</span>
          </button> : null}
          {capabilities.canEditArchiveIdentity ? (
            <button type="button" className="rd-ghostbtn" onClick={actions.openIdentityEditor}>
              <PenLine size={13} aria-hidden="true" /><span className="rd-utility-label">Edit archive identity</span>
            </button>
          ) : null}
        </div>
      </div>
      <ReaderStats stats={stats} countsKnown={countsKnown} referenceCountKnown={referenceCountKnown} />
    </div>
  );
}

// The Curator page — the full Reader-specific curator profile. Every root
// enters it through the same `section=curator` coordinate.
export function ReaderCuratorPage({
  identity, capabilities, actions, stats, countsKnown, referenceCountKnown, headingLevel = "h1",
}) {
  const { curator, curatorBio, curatorLinks, curatorFavourites, archiveTitle } = identity;
  const Heading = headingLevel;
  const preview = useDraftPreview();
  if (preview) {
    return (
      <div className="rd-curator" data-role="curator-profile" data-draft-preview="true">
        <span className="rd-cpfp" aria-hidden="true"><User size={40} strokeWidth={1.3} /></span>
        <div className="rd-cid">
          <div className="rd-crole">Curator</div>
          <Heading>{preview.copy.curatorName}</Heading>
          <p className="rd-chandle">{archiveTitle}</p>
        </div>
        <div className="rd-cbody">
          <DraftPlaceholder kind="reader-curator">{preview.copy.curator}</DraftPlaceholder>
        </div>
      </div>
    );
  }
  return (
    <div className="rd-curator" data-role="curator-profile">
      <span className="rd-cpfp" aria-hidden="true">
        {readerAvatarSrc(curator.avatar)
          ? <ProtectedImage src={readerAvatarSrc(curator.avatar)} alt="" />
          : String(curator.displayName || "C").charAt(0).toUpperCase()}
      </span>
      <div className="rd-cid">
        <div className="rd-crole">Curator</div>
        <Heading>{curator.displayName}</Heading>
        <p className="rd-chandle">{archiveTitle}</p>
      </div>
      <div className="rd-cacts">
        {capabilities.canShare === true ? <button type="button" className="rd-ghostbtn" onClick={actions.shareArchive}>
          <Share2 size={13} aria-hidden="true" /><span className="rd-utility-label">Share archive</span>
        </button> : null}
        {capabilities.canEditArchiveIdentity ? (
          <button type="button" className="rd-ghostbtn" onClick={actions.openIdentityEditor}>
            <PenLine size={13} aria-hidden="true" /><span className="rd-utility-label">Edit archive identity</span>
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
      <ReaderStats stats={stats} countsKnown={countsKnown} referenceCountKnown={referenceCountKnown} />
    </div>
  );
}

// A compact curator entry — the Reading Room's index footer. It is the SAME
// destination as the card's name control, expressed as one ruled row.
export function ReaderCuratorMini({ identity, onOpen }) {
  const { curator } = identity;
  const src = readerAvatarSrc(curator.avatar);
  const preview = useDraftPreview();
  return (
    <button type="button" className="rd-curmini" onClick={onOpen}>
      <span className="av" aria-hidden="true">
        {/* Both tracks changed this one expression and both changes hold: the
            draft-preview fallback (Track A) still short-circuits to a generic
            figure so a preview link reveals no real avatar, and when an avatar
            IS rendered it goes through the protected-media transport (Track B)
            rather than a bare <img>. */}
        {preview ? <User size={13} strokeWidth={1.8} /> : src ? <ProtectedImage src={src} alt="" /> : String(curator.displayName || "C").charAt(0).toUpperCase()}
      </span>
      <span className="who">
        <span className="r">Curator</span>
        <span className="n">{curator.displayName}</span>
      </span>
      <ChevronRight size={13} aria-hidden="true" />
    </button>
  );
}

/* ── noteboard ───────────────────────────────────────────────────────────── */

// A noteboard, not a diagnostics card: the heading and every note are centred
// on the board and set in the approved casual faces. The board keeps its own
// minimum height so an empty board reads as quiet rather than broken.
export function ReaderNoteBoard({ notes, canEditNotes, onEdit, bounded = null }) {
  const preview = useDraftPreview();
  return (
    <aside className="rd-note-board" aria-label="Curator notes"
      style={bounded ? { minBlockSize: `${bounded}px`, maxBlockSize: `${bounded}px` } : undefined}>
      <div className="rd-sec rd-nb-head"><h2>Notes</h2></div>
      {preview ? (
        <DraftPlaceholder kind="reader-notes" compact>{preview.copy.notes}</DraftPlaceholder>
      ) : notes.length ? (
        <div className="rd-note-list">{notes.map((note) => <p key={note.id}>{note.text}</p>)}</div>
      ) : <p className="rd-muted rd-note-empty">No notes from the curator yet.</p>}
      {canEditNotes ? (
        <div className="rd-note-act">
          <button type="button" className="rd-alink" onClick={onEdit}><PenLine size={12} aria-hidden="true" /><span className="rd-utility-label">Edit notes</span></button>
        </div>
      ) : null}
    </aside>
  );
}

// Stage 2 (owner, 23 Oct): on a phone the curator's notes sit in the archive's
// own introduction, a board beside its title, subtitle and curator, instead of
// only on the Curator page. It is static: the curator writes notes in the
// archive identity editor, and the board shows the first one. With none,
// readers see a quiet empty state and the curator a reminder to write one.
export function ReaderNoteSquare({ notes, canEditNotes }) {
  const preview = useDraftPreview();
  const text = preview ? preview.copy.notes : notes[0]?.text;
  return <aside className={`rd-note-square${text ? "" : " is-empty"}`} aria-label="Curator notes">
    <span className="rd-note-square-label"><StickyNote size={11} aria-hidden="true" /> Notes</span>
    <p>{text || (canEditNotes ? "Pin a note for your readers" : "No notes from the curator yet")}</p>
  </aside>;
}

/* ── owner setup ─────────────────────────────────────────────────────────── */

// A bounded onboarding PANEL, not a full-width band. The same six derived tasks
// in every root; `collapsible` lets a root open it on request so it can never
// delay the archive itself.
export function ReaderSetupPanel({ setupTasks, open, onToggleOpen, onDismiss, onActivate, collapsible = false }) {
  const complete = setupTasks.filter((task) => task.done).length;
  const nextTask = setupTasks.find((task) => task.done === false) || null;
  return (
    <section className={`rd-setup${open ? " is-open" : ""}${collapsible ? " is-collapsible" : ""}`}
      data-role="reader-setup" aria-labelledby="rd-setup-title">
      <div className="sh">
        <h2 className="t" id="rd-setup-title">Start this Reader</h2>
        <div className="meta">
          <span className="pg">{complete} of {setupTasks.length} done</span>
          <button type="button" className="steps-toggle" aria-expanded={open} aria-controls="rd-setup-tasks"
            onClick={onToggleOpen}>
            {open ? "Hide steps" : "Show steps"}
          </button>
          <button type="button" className="x" onClick={onDismiss} aria-label="Dismiss setup checklist">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
      {nextTask ? (
        <p className="rd-setup-next">
          Next: <button type="button" className="rd-alink" onClick={() => onActivate(nextTask)}>{nextTask.label}</button>
        </p>
      ) : null}
      {/* An ordered list, so the ordinal a sighted reader sees is the same
          order assistive tech already gets from the list itself. The printed
          ordinal is therefore decorative and hidden — announcing "01" beside
          "item 1 of 6" would be the same information twice. */}
      <ol className="rd-tasks" id="rd-setup-tasks" role="list">
        {setupTasks.map((task, index) => (
          <li key={task.key}>
            <button type="button" className={`rd-task${task.done === null ? " unknown" : task.done ? " done" : ""}`}
              disabled={task.done !== false} onClick={() => onActivate(task)} title={task.done === null ? "Completion could not be checked" : task.hint || ""}>
              <span className="ord" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              {/* The tick is drawn in CSS, not typed — see `.rd-task .cb`. */}
              <span className="cb" aria-hidden="true" />
              <span className="lab">{task.label}</span>
              {task.done === null && <span>Not checked</span>}
              <span className="rd-sr">{task.done === null ? " — not checked" : task.done ? " — done" : " — not done yet"}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ── one kicker vocabulary for the alternative chrome ────────────────────── */

export function ReaderKicker({ children }) {
  return <div className="rd-kick">{children}</div>;
}

export const ReaderIcons = {
  Archive, BookOpen, Bookmark, ChevronRight, FileText, Library, ListFilter, Loader2,
  MessageCircle, PenLine, Plus, Share2, Star, User, Users, X,
};
