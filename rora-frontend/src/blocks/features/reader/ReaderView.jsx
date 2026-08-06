// READER — focused Reader View (editorial_journal.reader, Phase 3).
//
// Presentational, recipe-shared. Renders a single Reader work from the
// normalized work shape (readerWork.normalizeWork): masthead topic, italic
// display title, serif abstract/deck, body-lite, source label, and the
// attached Reference Shelf items (Mode B — the full paper/PDF lives in
// Resource Core, linked through metadata.reader.resourceIds). It NEVER renders
// likes / comment counts / repost chrome — Reader is a reading room, not a
// social feed.
//
// Used by:
//   - ReaderArchiveBlock (internal full-surface view, onBack → archive)
//   - VerseReaderBlock    (OPEN_VERSE_READER modal, onBack → close overlay)
//
// Access control stays with Resource Core: this component only shows resource
// titles/types and calls `onOpenResource(resource)` — the parent fetches a
// fresh signed/public access link at open time. No signed URL is rendered here.

import { useMemo } from "react";
import {
  ArrowLeft, Share2, BookOpen, FileText, Link2, File, Image as ImageIcon,
  Newspaper, Quote, Lock, Users,
  PenLine, Archive, RotateCcw, Loader2,
} from "lucide-react";
import { formatWorkDate, readingMinutes } from "./readerWork.js";

const TYPE_ICON = {
  pdf: FileText,
  file: File,
  link: Link2,
  text: Newspaper,
  image: ImageIcon,
};

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

function VisibilityTag({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "owner_only" || v === "private") {
    return <span className="rd-vis private"><Lock size={12} strokeWidth={1.8} aria-hidden="true" /> Private</span>;
  }
  if (v === "members" || v === "followers") {
    return <span className="rd-vis members"><Users size={12} strokeWidth={1.8} aria-hidden="true" /> Members</span>;
  }
  return null;
}

function ResourceRow({ resource, onOpen }) {
  const type = resourceType(resource);
  const Icon = TYPE_ICON[type] || File;
  const title = String(resource?.title || resource?.label || "Reference").trim();
  const desc = String(resource?.description || "").trim();
  return (
    <button type="button" className="rd-ref" aria-label={desc ? `${title} — ${desc}` : title}
      onClick={() => onOpen && onOpen(resource)}>
      <span className={`ic ${type}`} aria-hidden="true"><Icon size={18} strokeWidth={1.7} /></span>
      <span className="info">
        <span className="t">{title}</span>
        <span className="d">{desc || type.toUpperCase()}</span>
      </span>
      <span className="act"><VisibilityTag visibility={resource?.visibility} /></span>
    </button>
  );
}

export default function ReaderView({
  work,
  resources = [],
  resourcesLoading = false,
  onBack,
  onShare,
  onOpenResource,
  paperMode = false,
  onTogglePaper,
  onEdit,
  onArchive,
  onRestore,
  mutationPending = false,
  backLabel = "Back to archive",
}) {
  const bodyParas = useMemo(() => {
    const raw = String(work?.body || "").trim();
    if (!raw) return [];
    return raw.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  }, [work?.body]);

  if (!work) return null;

  const published = formatWorkDate(work.publishedAt);
  const mins = readingMinutes(work);
  const attached = Array.isArray(resources) ? resources : [];

  return (
    <article className={`rd-readerview${paperMode ? " paper" : ""}`} data-role="reader-view">
      <div className="rd-rv-bar">
        <button type="button" className="rd-rv-back" onClick={() => onBack && onBack()}>
          <ArrowLeft size={15} strokeWidth={1.8} aria-hidden="true" /> {backLabel}
        </button>
        <span className="sp" />
        {work.archivedAt ? <span className="rd-vis private rd-rv-archived">
          <Archive size={12} strokeWidth={1.8} aria-hidden="true" /> Archived
        </span> : null}
        {onTogglePaper ? (
          <div className="rd-seg sm" role="group" aria-label="Reading mode">
            <button type="button" className={paperMode ? "" : "on"} aria-pressed={!paperMode}
              onClick={() => onTogglePaper(false)}>Ink</button>
            <button type="button" className={paperMode ? "on" : ""} aria-pressed={paperMode}
              onClick={() => onTogglePaper(true)}>Paper</button>
          </div>
        ) : null}
        {onShare ? (
          <button type="button" className="rd-ghostbtn" onClick={() => onShare(work)}>
            <Share2 size={14} strokeWidth={1.8} aria-hidden="true" /> Share
          </button>
        ) : null}
        {onEdit && !work.archivedAt ? (
          <button type="button" className="rd-ghostbtn" onClick={() => onEdit(work)} disabled={mutationPending}>
            <PenLine size={14} strokeWidth={1.8} aria-hidden="true" /> Edit
          </button>
        ) : null}
        {onArchive && !work.archivedAt ? (
          <button type="button" className="rd-ghostbtn" onClick={() => onArchive(work)}
            disabled={mutationPending} aria-busy={mutationPending || undefined}>
            {mutationPending ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : <Archive size={14} strokeWidth={1.8} aria-hidden="true" />}
            {mutationPending ? "Working…" : "Archive"}
          </button>
        ) : null}
        {onRestore && work.archivedAt ? (
          <button type="button" className="rd-ghostbtn" onClick={() => onRestore(work)}
            disabled={mutationPending} aria-busy={mutationPending || undefined}>
            {mutationPending ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : <RotateCcw size={14} strokeWidth={1.8} aria-hidden="true" />}
            {mutationPending ? "Working…" : "Restore"}
          </button>
        ) : null}
      </div>

      <header className="rd-rv-head">
        {work.topic ? <div className="topic">{work.topic}</div> : null}
        <h1>{work.title}</h1>
        {work.excerpt ? <p className="deck">{work.excerpt}</p> : null}
      </header>

      <div className="rd-rv-meta">
        <span className="au">
          <BookOpen size={14} strokeWidth={1.8} aria-hidden="true" />
          <span className="nm">{work.author?.name || "Curator"}</span>
        </span>
        {published ? <span>{published}</span> : null}
        <span>{mins} min read</span>
        <VisibilityTag visibility={work.visibility} />
      </div>

      {/* Mode B: the post carries an abstract/summary + body-lite; the full
          paper/PDF lives in the Reference Shelf below. When there's no body
          text we still show the abstract as the article surface. */}
      {bodyParas.length ? (
        <div className="rd-rv-body">
          {bodyParas.map((p, i) => <p key={i}>{p}</p>)}
        </div>
      ) : work.excerpt ? (
        <div className="rd-rv-abstract">{work.excerpt}</div>
      ) : (
        <div className="rd-rv-body"><p>This work is a reference entry. Its sources and files are listed below.</p></div>
      )}

      {(attached.length > 0 || resourcesLoading) ? (
        <section className="rd-rv-related" data-role="reader-view-resources">
          <div className="rd-sec"><h2>Attached references</h2></div>
          {resourcesLoading && attached.length === 0 ? (
            <div className="rd-state">Loading references…</div>
          ) : (
            attached.map((r) => (
              <ResourceRow key={r.id || r.resource_id} resource={r} onOpen={onOpenResource} />
            ))
          )}
        </section>
      ) : null}

      {work.sourceLabel ? (
        <div className="rd-rv-source">
          <Quote size={15} strokeWidth={1.7} aria-hidden="true" />
          <span>{work.sourceLabel}</span>
        </div>
      ) : null}
    </article>
  );
}
