import usePostImageGallery from '../../../components/media/usePostImageGallery.jsx';
import { postImageVerseId } from '../../../components/media/postImageScope.js';
import { PostImage, PostVideo, PostEmptyMedia, RemovedPost } from '../../feed/PostMedia.jsx';
import { postMediaView } from '../../contracts/postAdmission.js';
import { useMain } from '../../useMain.js';
import { useUserModeration } from '../../moderation/userModerationContext.js';
import { postReportSubject } from '../../moderation/reportSubmission.js';
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import StarBurst from "../../../components/engagement/StarBurst.jsx";
import { useDoubleTapAction } from "../../../utils/useDoubleTapAction.js";
import { useRef, useState } from "react";
import {
  Send,
  Bookmark,
  BookOpen,
  ExternalLink,
  Eye,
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
import { compactCount, countPhrase } from "../../utils/compactCount.js";
import {
  RECIPE_READER, RECIPE_STANDARD, acknowledgedCount, packetRecipeStats, recipeStatOrder, verseColour,
} from "../../feed/recipeStats.js";
import { resolveMediaUrl } from "../../../blocks/features/showcase/showcaseMedia.js";
import "../../feed/recipeStats.css";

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

// Release 2.2.19k (owner, 19 Nov): each recipe shows its own stats in its own order (recipeStats.js), every value
// centred on its icon (recipeStats.css) and shown with the one compact number (B9).
//   Showcase: star (the like, as a golden star) · comment · share (public Verses) · Enter.
//   Reader: view · comment (only while the work's discussion is on) · share (public Verses) · save · Enter.
//           Reader has no like and no star.
//   Others: heart · comment · save · share · Enter, as before.
// An invite-only Verse has no share button in any recipe (E15).
export function RecipeActions({ packet, onToggleLike, onSave, onShare, onEnterVerse, onComment, onStarred, starSignal = 0, shareIncrement = 0, hideEnter = false, compact = false, staticPreview = false }) {
  const { user } = useMain();
  const { openReport } = useUserModeration();
  const report = postReportSubject(packet, user?.id);
  const busy = useRef({ like: false, save: false });
  const [savePending, setSavePending] = useState(false);
  const [likePending, setLikePending] = useState(false);
  const [starPop, setStarPop] = useState(0);
  const stats = packetRecipeStats(packet, { shareIncrement });
  // The save count was measured with the saved state the packet arrived with; the viewer's own save since moves it.
  const saveBase = useRef(null);
  if (saveBase.current?.id !== packet?.packetId || saveBase.current?.count !== stats.saveCount) {
    saveBase.current = { id: packet?.packetId, count: stats.saveCount, saved: stats.saved };
  }
  const saveCount = acknowledgedCount(saveBase.current.count, saveBase.current.saved, stats.saved);
  const discussion = stats.recipe === RECIPE_READER;
  const label = compact ? 'rora-sr-only' : undefined;

  const toggleReaction = async () => {
    if (!onToggleLike || !stats.reactionEndpoint || busy.current.like) return;
    busy.current.like = true;
    setLikePending(true);
    // The star answers at once, as the heart did; its count and state follow the server's answer.
    if (stats.reaction === 'star' && !stats.reacted) { setStarPop(count => count + 1); onStarred?.(); }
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

  const order = recipeStatOrder(stats);
  const value = count => <span className="main-recipe-stat-value" aria-hidden="true">{compactCount(count)}</span>;
  // 2.2.19p: a double tap on the picture (ShowcaseWorkCard) pops this star too, as its own tap does.
  const starPopKey = starPop + starSignal;

  if (staticPreview) {
    const icons = { star: Star, like: Heart, view: Eye, comment: MessageCircle, share: Send, save: Bookmark };
    const numbers = { star: stats.reactionCount, like: stats.reactionCount, view: stats.viewCount, comment: stats.commentCount, share: stats.shareCount, save: saveCount };
    return <div className="main-recipe-card-actions">
      {order.filter(key => stats.recipe !== RECIPE_STANDARD || key !== 'share').map(key => {
        const Icon = icons[key];
        const on = (key === 'star' && stats.reacted) || (key === 'save' && stats.saved);
        return <span key={key} className={`main-recipe-stat is-${key}${on && key === 'star' ? ' is-starred' : ''}`}>
          <Icon size={13} fill={on ? 'currentColor' : 'none'} aria-hidden="true" />{value(numbers[key])}
          <span className="rora-sr-only">{countPhrase(numbers[key], key)}</span>
        </span>;
      })}
    </div>;
  }

  const items = {
    star: <button key="star" type="button" className={`main-recipe-stat is-star${stats.reacted ? ' is-active is-starred' : ''}`}
      onClick={toggleReaction} aria-pressed={stats.reacted} disabled={likePending || !stats.reactionEndpoint}
      aria-label={`${stats.reacted ? 'Unstar' : 'Star'} work, ${countPhrase(stats.reactionCount, 'star')}`}>
      <Star key={starPopKey} size={13} className={starPopKey ? 'rora-star-pop' : undefined} fill={stats.reacted ? 'currentColor' : 'none'} aria-hidden="true" />{value(stats.reactionCount)}
    </button>,
    like: <button key="like" type="button" className={`main-recipe-stat is-like${stats.reacted ? ' is-active' : ''}`}
      onClick={toggleReaction} aria-pressed={stats.reacted} disabled={likePending || !stats.reactionEndpoint}
      aria-label={`${stats.reacted ? 'Unlike' : 'Like'} post, ${countPhrase(stats.reactionCount, 'like')}`}>
      <Heart size={13} fill={stats.reacted ? 'currentColor' : 'none'} aria-hidden="true" />{value(stats.reactionCount)}
    </button>,
    view: <span key="view" className="main-recipe-stat is-view">
      <Eye size={13} aria-hidden="true" />{value(stats.viewCount)}<span className="rora-sr-only">{countPhrase(stats.viewCount, 'view')}</span>
    </span>,
    comment: <button key="comment" type="button" className="main-recipe-stat is-comment" onClick={() => (onComment || onEnterVerse)?.(packet)} title={discussion ? 'Open discussion' : 'Open comments'}
      aria-label={discussion ? `${countPhrase(stats.commentCount, 'discussion entry', 'discussion entries')}, open discussion` : `${countPhrase(stats.commentCount, 'comment')}, open comments`}>
      <MessageCircle size={13} aria-hidden="true" />{value(stats.commentCount)}
    </button>,
    share: stats.recipe === RECIPE_STANDARD
      ? <button key="share" type="button" onClick={() => onShare?.(packet)}><Send size={13} /><span className={label}>Share</span></button>
      : <button key="share" type="button" className="main-recipe-stat is-share" onClick={() => onShare?.(packet)}
        aria-label={`Share work, ${countPhrase(stats.shareCount, 'share')}`}>
        <Send size={13} aria-hidden="true" />{value(stats.shareCount)}
      </button>,
    save: <button key="save" type="button" className={`main-recipe-stat is-save${stats.saved ? ' is-active' : ''}`} onClick={save} disabled={savePending}
      aria-pressed={stats.saved} aria-label={`${stats.saved ? 'Unsave' : 'Save'} work, ${countPhrase(saveCount, 'save')}`}>
      <Bookmark size={13} fill={stats.saved ? 'currentColor' : 'none'} aria-hidden="true" />{value(saveCount)}
    </button>,
  };
  // Other recipes keep their worded Save beside the rest; in the Joined feed its corner menu holds it (main.css).
  const legacySave = <button key="legacy-save" type="button" className={stats.saved ? "is-active" : ""} onClick={save} disabled={savePending} aria-pressed={stats.saved}>
    <Bookmark size={13} fill={stats.saved ? "currentColor" : "none"} />
    <span className={label}>{stats.saved ? "Saved" : "Save"}</span>
  </button>;
  const row = stats.recipe === RECIPE_STANDARD
    ? [...order.filter(key => key !== 'share').map(key => items[key]), legacySave, ...(order.includes('share') ? [items.share] : [])]
    : order.map(key => items[key]);

  return (
    <div className={`main-recipe-card-actions${compact ? ' is-compact' : ''}`}>
      {row}
      {report ? <button type="button" aria-label="Report post" onClick={event => { event.stopPropagation(); void openReport(report); }}><Flag size={13} /><span className={label}>Report</span></button> : null}
      {hideEnter ? null : <button type="button" data-post-enter="true" onClick={() => onEnterVerse?.(packet)}><ExternalLink size={13} /> Enter</button>}
    </div>
  );
}

// Release 2.2.19k (owner, B4 / C8): a Showcase or Reader post takes its Verse's own colour, light or black, and
// follows it when it changes (the colour comes with each packet; recipeStats.js names the field).
function RecipeCardShell({ packet, tone, children, showActions = true, ...actions }) {
  if (postMediaView(packet).removed) return <RemovedPost post={packet} />;
  const colour = tone === "showcase" || tone === "reader" ? verseColour(packet?.verse) : null;
  return (
    <article className={`main-recipe-card is-${tone}${colour ? " has-verse-colour" : ""}`} data-verse-tone={colour?.tone}
      style={colour ? { "--recipe-verse-bg": colour.background, "--recipe-verse-ink": colour.ink } : undefined}
      onClick={tone === "reader" ? (event) => {
        if (event.target.closest("button, a, input, textarea, select, [role=button]") || window.getSelection()?.toString()) return;
        actions.onOpenOverlay?.(packet, 0);
      } : undefined}>
      {children}
      {showActions ? <RecipeActions packet={packet} {...actions} /> : null}
    </article>
  );
}

// Release 2.2.19p (owner, 21 Nov): `onDoubleTap` makes the picture double-tappable, as a Main post's picture is in the
// Joined feed: one tap still opens the work (after the 240 ms a second tap may take), a double tap runs onDoubleTap.
// Without it a tap opens at once, as before.
function MediaWell({ packet, className = "", onOpenOverlay, alt, staticPreview, expanded = false, burst = 0, onDoubleTap = null }) {
  const [index, setIndex] = useState(0);
  const media = mediaItems(packet);
  const first = media[0];
  const gallery = usePostImageGallery({ post: packet, items: media, verseId: postImageVerseId(packet) });
  const activate = () => onOpenOverlay?.(packet, 0);
  const tap = useDoubleTapAction({ enabled: Boolean(onDoubleTap), maxDelay: 240, onSingleTap: activate, onDoubleTap });
  if (!first) return <PostEmptyMedia post={packet} className={`main-recipe-media is-empty ${className}`.trim()} />;
  if (expanded) return <div className={`main-recipe-media main-recipe-media-expanded ${className}`}>
    <div className="main-recipe-media-pages" onScroll={event => setIndex(Math.round(event.currentTarget.scrollLeft / Math.max(1, event.currentTarget.clientWidth)))}>
      {media.map((item, i) => <div key={`${item.url}:${i}`}>{item.kind === 'video' ? <PostVideo post={packet} src={item.url} controls playsInline preload="metadata" /> : <PostImage post={packet} src={item.url} alt={alt || 'Verse work'} role="button" tabIndex={0} aria-label="Open image"
        onClick={event => { event.currentTarget.focus({ preventScroll: true }); gallery.open(i); }}
        onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); gallery.open(i); } }} />}</div>)}
    </div>
    {gallery.viewer}
    {media.length > 1 ? <span className="main-recipe-media-count">{index + 1}/{media.length}</span> : null}
    <StarBurst burst={burst} />
  </div>;
  return (
    <button type="button" className={`main-recipe-media ${className}${onDoubleTap ? " is-double-tap" : ""}`.trim()}
      onClick={tap.onClick} onDoubleClick={tap.onDoubleClick} onTouchStart={tap.onTouchStart} onTouchMove={tap.onTouchMove}
      onTouchEnd={tap.onTouchEnd} onTouchCancel={tap.onTouchCancel}>
      {first.kind === "video" ? (
        <PostVideo post={packet} src={first.url} muted playsInline preload="metadata" />
      ) : (
        <PostImage post={packet} src={first.url} alt={alt || "Verse work"} loading={staticPreview ? "eager" : "lazy"} width={first.width || undefined} height={first.height || undefined} />
      )}
      {media.length > 1 ? <span className="main-recipe-media-count">+{media.length - 1}</span> : null}
      <StarBurst burst={burst} />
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
  // Release 2.2.19k (owner, B2): starring a work answers with the golden star over it, as liking answered with the heart.
  const [starBurst, setStarBurst] = useState(0);
  // Release 2.2.19p (owner, 21 Nov): in the Joined feed a double tap on the picture stars the work, the way a double tap
  // likes a Main post there (2.2.17 item 3): it stars an unstarred work, never unstars, and always answers with the star.
  // The feed's own toggle (FeedSection's togglePacketLike) moves the star and the count at once and refuses a second
  // call while one is in flight. Only the Joined feed turns it on (enableDoubleTapLike, phone and tablet layouts).
  const [starSignal, setStarSignal] = useState(0);
  const stats = packetRecipeStats(packet);
  const doubleTapStar = actions.enableDoubleTapLike && !actions.staticPreview && !actions.expanded
    && typeof actions.onToggleLike === "function" && stats.reaction === "star" && stats.reactionEndpoint
    ? () => {
      setStarBurst(count => count + 1);
      if (stats.reacted) return;
      setStarSignal(count => count + 1);
      void actions.onToggleLike(packet);
    }
    : null;
  return (
    <RecipeCardShell packet={packet} tone="showcase" {...actions} starSignal={starSignal} onStarred={() => setStarBurst(count => count + 1)}>
      <MediaWell expanded={actions.expanded} staticPreview={actions.staticPreview} packet={packet} onOpenOverlay={onOpenOverlay} alt={title} className="is-showcase" burst={starBurst} onDoubleTap={doubleTapStar} />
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
