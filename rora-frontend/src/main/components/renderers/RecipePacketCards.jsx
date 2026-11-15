import usePostImageGallery from '../../../components/media/usePostImageGallery.jsx';
import { postImageVerseId } from '../../../components/media/postImageScope.js';
import { PostImage, PostVideo, PostEmptyMedia, RemovedPost } from '../../feed/PostMedia.jsx';
import { postMediaView } from '../../contracts/postAdmission.js';
import { useMain } from '../../useMain.js';
import { useUserModeration } from '../../moderation/userModerationContext.js';
import { postReportSubject } from '../../moderation/reportSubmission.js';
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import { useRef, useState } from "react";
import {
  Send,
  Bookmark,
  BookOpen,
  ExternalLink,
  FileText,
  Flag,
  Heart,
  Link as LinkIcon,
  MessageCircle,
  Paperclip,
  Radar,
  Star,
} from "lucide-react";
import { formatShortDate } from "../../utils/verseVisuals.js";
import { resolveMediaUrl } from "../../../blocks/features/showcase/showcaseMedia.js";

function recipeContent(packet) {
  const value = packet?.payload?.extra?.recipeContent;
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function mediaItems(packet) {
  const presented = packet?.payload?.mediaPresentation?.mediaItems;
  const rows = Array.isArray(presented) ? presented : packet?.payload?.media;
  return (Array.isArray(rows) ? rows : [])
    .map((item) => ({
      url: resolveMediaUrl(String(item?.url || item?.src || "").trim()),
      kind: String(item?.kind || item?.type || "image").toLowerCase(),
    }))
    .filter((item) => item.url);
}

function compactCount(value) {
  const count = Math.max(0, Number(value || 0) || 0);
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(Math.round(count));
}

function authorName(packet) {
  return String(packet?.content?.authorUsername || "member").replace(/^@/, "");
}

function RecipeAuthor({ packet, onOpenAuthorProfile }) {
  const author = authorName(packet);
  return (
    <button
      type="button"
      className="main-recipe-card-author"
      onClick={() => onOpenAuthorProfile?.(packet?.meta?.authorUserId)}
    >
      {packet?.content?.authorPfp ? (
        <ProtectedImage src={packet.content.authorPfp} alt="" />
      ) : (
        <span>{author.charAt(0).toUpperCase()}</span>
      )}
      <span>
        <strong>@{author}</strong>
        <small>{formatShortDate(packet?.meta?.createdAt)}</small>
      </span>
    </button>
  );
}

export function RecipeActions({ packet, onToggleLike, onSave, onShare, onEnterVerse, onComment, hideEnter = false, compact = false, staticPreview = false }) {
  const { user } = useMain();
  const { openReport } = useUserModeration();
  const report = postReportSubject(packet, user?.id);
  const busy = useRef({ like: false, save: false });
  const [savePending, setSavePending] = useState(false);
  const [likePending, setLikePending] = useState(false);
  const likeAction = packet?.payload?.actions?.find((action) => action?.key === "like");
  const liked = likeAction?.active === true;
  const stats = packet?.payload?.stats || {};
  const discussion = (packet?.payload?.extra?.feedPresentation?.recipeKey || packet?.verse?.recipeKey) === 'reader';

  const toggleLike = async () => {
    if (!onToggleLike || !likeAction?.endpoint || busy.current.like) return;
    busy.current.like = true;
    setLikePending(true);
    try {
      await onToggleLike(packet);
    } finally {
      busy.current.like = false;
      setLikePending(false);
    }
  };

  const save = async () => {
    if (!onSave || busy.current.save) return;
    busy.current.save = true;
    setSavePending(true);
    try { await onSave(packet); }
    finally { busy.current.save = false; setSavePending(false); }
  };

  if (staticPreview) return <div className="main-recipe-card-actions">
    <span><Heart size={13} /> {compactCount(stats.likeCount)}</span>
    <span><MessageCircle size={13} /> {compactCount(stats.commentCount)}</span>
  </div>;

  return (
    <div className={`main-recipe-card-actions${compact ? ' is-compact' : ''}`}>
      <button type="button" className={liked ? "is-active" : ""} onClick={toggleLike} aria-pressed={liked} disabled={likePending || !likeAction?.endpoint} aria-label={`${liked ? "Unlike" : "Like"} post, ${compactCount(stats.likeCount)} like${Number(stats.likeCount) === 1 ? "" : "s"}`}>
        <Heart size={13} fill={liked ? "currentColor" : "none"} /> {compactCount(stats.likeCount)}
      </button>
      <button type="button" onClick={() => (onComment || onEnterVerse)?.(packet)} title={discussion ? 'Open discussion' : 'Open comments'} aria-label={discussion ? `${compactCount(stats.commentCount)} discussion entries, open discussion` : `${compactCount(stats.commentCount)} comment${Number(stats.commentCount) === 1 ? "" : "s"}, open comments`}>
        <MessageCircle size={13} /> {compactCount(stats.commentCount)}
      </button>
      <button type="button" className={packet?.meta?.isSaved ? "is-active" : ""} onClick={save} disabled={savePending} aria-pressed={packet?.meta?.isSaved === true}>
        <Bookmark size={13} fill={packet?.meta?.isSaved ? "currentColor" : "none"} />
        <span className={compact ? 'rora-sr-only' : undefined}>{packet?.meta?.isSaved ? "Saved" : "Save"}</span>
      </button>
      <button type="button" onClick={() => onShare?.(packet)}><Send size={13} /><span className={compact ? 'rora-sr-only' : undefined}>Share</span></button>
      {report ? <button type="button" aria-label="Report post" onClick={event => { event.stopPropagation(); void openReport(report); }}><Flag size={13} /><span className={compact ? 'rora-sr-only' : undefined}>Report</span></button> : null}
      {hideEnter ? null : <button type="button" data-post-enter="true" onClick={() => onEnterVerse?.(packet)}><ExternalLink size={13} /> Enter</button>}
    </div>
  );
}

function RecipeCardShell({ packet, tone, children, showActions = true, ...actions }) {
  if (postMediaView(packet).removed) return <RemovedPost post={packet} />;
  return (
    <article className={`main-recipe-card is-${tone}`} onClick={tone === "reader" ? (event) => {
      if (event.target.closest("button, a, input, textarea, select, [role=button]") || window.getSelection()?.toString()) return;
      actions.onOpenOverlay?.(packet, 0);
    } : undefined}>
      {children}
      {showActions ? <RecipeActions packet={packet} {...actions} /> : null}
    </article>
  );
}

function MediaWell({ packet, className = "", onOpenOverlay, alt, staticPreview, expanded = false }) {
  const [index, setIndex] = useState(0);
  const media = mediaItems(packet);
  const first = media[0];
  const gallery = usePostImageGallery({ post: packet, items: media, verseId: postImageVerseId(packet) });
  if (!first) return <PostEmptyMedia post={packet} className={`main-recipe-media is-empty ${className}`.trim()} />;
  const activate = () => onOpenOverlay?.(packet, 0);
  if (expanded) return <div className={`main-recipe-media main-recipe-media-expanded ${className}`}>
    <div className="main-recipe-media-pages" onScroll={event => setIndex(Math.round(event.currentTarget.scrollLeft / Math.max(1, event.currentTarget.clientWidth)))}>
      {media.map((item, i) => <div key={`${item.url}:${i}`}>{item.kind === 'video' ? <PostVideo post={packet} src={item.url} controls playsInline preload="metadata" /> : <PostImage post={packet} src={item.url} alt={alt || 'Verse work'} role="button" tabIndex={0} aria-label="Open image"
        onClick={event => { event.currentTarget.focus({ preventScroll: true }); gallery.open(i); }}
        onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); gallery.open(i); } }} />}</div>)}
    </div>
    {gallery.viewer}
    {media.length > 1 ? <span className="main-recipe-media-count">{index + 1}/{media.length}</span> : null}
  </div>;
  return (
    <button type="button" className={`main-recipe-media ${className}`.trim()} onClick={activate}>
      {first.kind === "video" ? (
        <PostVideo post={packet} src={first.url} muted playsInline preload="metadata" />
      ) : (
        <PostImage post={packet} src={first.url} alt={alt || "Verse work"} loading={staticPreview ? "eager" : "lazy"} width={first.width || undefined} height={first.height || undefined} />
      )}
      {media.length > 1 ? <span className="main-recipe-media-count">+{media.length - 1}</span> : null}
    </button>
  );
}

export function ReaderWorkCard({ packet, ...actions }) {
  const content = recipeContent(packet);
  const title = content.title || String(packet?.payload?.text || "").split("\n").find(Boolean) || "Untitled work";
  const excerpt = content.excerpt || packet?.payload?.text || "";
  const wordCount = String(excerpt).trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(wordCount / 200));
  return (
    <RecipeCardShell packet={packet} tone="reader" {...actions}>
      <button type="button" className="main-reader-work-trigger" onClick={() => actions.onOpenOverlay?.(packet, 0)}>
        <div className="main-reader-work-body">
          <div className="main-reader-work-topline">
            <span className="main-recipe-kicker"><BookOpen size={12} /> {content.topic || "Reader"}</span>
            <span>{formatShortDate(packet?.meta?.createdAt)}</span>
          </div>
        {content.featured ? <span className="main-recipe-feature"><Star size={11} fill="currentColor" /> Featured work</span> : null}
        <h4>{title}</h4>
        {excerpt ? <p>{excerpt}</p> : null}
        <footer>
          <span>{minutes} min read</span>
          {content.resourceIds?.length ? <span><FileText size={11} /> {content.resourceIds.length} reference{content.resourceIds.length === 1 ? "" : "s"}</span> : null}
          {content.sourceLabel ? <span>{content.sourceLabel}</span> : null}
        </footer>
        </div>
      </button>
    </RecipeCardShell>
  );
}

export function ShowcaseWorkCard({ packet, onOpenOverlay, ...actions }) {
  const content = recipeContent(packet);
  const title = content.title || packet?.payload?.text || "Untitled work";
  const details = [content.medium, content.year, content.series].filter(Boolean);
  return (
    <RecipeCardShell packet={packet} tone="showcase" {...actions}>
      <MediaWell expanded={actions.expanded} staticPreview={actions.staticPreview} packet={packet} onOpenOverlay={onOpenOverlay} alt={title} className="is-showcase" />
      <div className="main-showcase-work-copy">
        <span className="main-recipe-kicker">{content.featured ? "Featured showcase work" : "Showcase work"}</span>
        <h4>{title}</h4>
        {details.length ? <p className="main-showcase-plaque">{details.join(" · ")}</p> : null}
        {content.statement ? <p className="main-showcase-statement">{content.statement}</p> : null}
        {content.credits ? <small>Credits · {content.credits}</small> : null}
      </div>
    </RecipeCardShell>
  );
}

export function CollectionAtlasEntryCard({ packet, onOpenAuthorProfile, onOpenOverlay, ...actions }) {
  const content = recipeContent(packet);
  const title = content.title || packet?.payload?.text || "Untitled entry";
  const hasMedia = mediaItems(packet).length > 0;
  return (
    <RecipeCardShell packet={packet} tone="atlas" {...actions}>
      <header className="main-recipe-card-head">
        <RecipeAuthor packet={packet} onOpenAuthorProfile={onOpenAuthorProfile} />
        <span className="main-recipe-kicker"><span className="main-atlas-dot" /> {content.sectionLabel || "Uncatalogued"}</span>
      </header>
      {hasMedia ? <MediaWell expanded={actions.expanded} staticPreview={actions.staticPreview} packet={packet} onOpenOverlay={onOpenOverlay} alt={title} className="is-atlas" /> : null}
      <div className="main-atlas-entry-copy">
        <span className="main-atlas-stamp">{content.sourceType === "link" ? <LinkIcon size={11} /> : <FileText size={11} />} {content.sourceLabel || content.sourceType || "Note"}</span>
        <h4>{title}</h4>
        {content.note ? <p>{content.note}</p> : null}
        {content.tags?.length ? <div className="main-recipe-tags">{content.tags.slice(0, 4).map((tag) => <span key={tag}>#{tag}</span>)}</div> : null}
        {content.resourceIds?.length ? <small><Paperclip size={11} /> {content.resourceIds.length} attached</small> : null}
      </div>
    </RecipeCardShell>
  );
}

export function DiscoveryLoopSignalCard({ packet, onOpenAuthorProfile, onOpenOverlay, ...actions }) {
  const content = recipeContent(packet);
  const title = content.title || "";
  const caption = content.caption || packet?.payload?.text || "";
  return (
    <RecipeCardShell packet={packet} tone="discovery" {...actions}>
      <header className="main-recipe-card-head">
        <RecipeAuthor packet={packet} onOpenAuthorProfile={onOpenAuthorProfile} />
        <span className="main-recipe-kicker"><Radar size={12} /> {content.mediaType || "Signal"}</span>
      </header>
      <MediaWell expanded={actions.expanded} staticPreview={actions.staticPreview} packet={packet} onOpenOverlay={onOpenOverlay} alt={title || caption} className="is-discovery" />
      <div className="main-discovery-signal-copy">
        {content.promptLabel || content.dropLabel ? <span className="main-discovery-prompt">{content.promptLabel || content.dropLabel}</span> : null}
        {title ? <h4>{title}</h4> : null}
        {caption ? <p>{caption}</p> : null}
        {[...(content.interestTags || []), ...(content.tags || [])].length ? (
          <div className="main-recipe-tags">
            {[...(content.interestTags || []), ...(content.tags || [])].slice(0, 4).map((tag) => <span key={tag}>#{tag}</span>)}
          </div>
        ) : null}
      </div>
    </RecipeCardShell>
  );
}
