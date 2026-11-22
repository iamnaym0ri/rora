import { canShareRecipeWork } from "../recipeShare.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ImageSaveAction from "../../../components/media/ImageSaveAction.jsx";
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import useDismissLayer from "../../../platform/useDismissLayer.js";
import useModalFocus from "../../../main/mobile/useModalFocus.js";
import useBodyScrollLock from "../../../main/mobile/useBodyScrollLock.js";
import useShowcaseFullZoom from "./useShowcaseFullZoom.js";
import StarBurst from "../../../components/engagement/StarBurst.jsx";
import ProcessingState from "../../../components/ProcessingState.jsx";
import { isWorkProcessing } from "../../../platform/verseRefresh.js";
import useWorkStats from "../../../main/feed/useWorkStats.js";
import { workEngagement, workRecipeStats } from "../../../main/feed/recipeStats.js";
import { applyPostStatsPatch } from "../../../main/feed/postStatsLink.js";
import { compactCount, countPhrase } from "../../../main/utils/compactCount.js";
import { useDoubleTapAction } from "../../../utils/useDoubleTapAction.js";
import { doubleTapStarAction, SHOWCASE_DOUBLE_TAP_MS, workStarKnown } from "./showcaseWorkStar.js";
import "./showcaseWorkTap.css";
// SHOWCASE — Work detail: a gallery INSPECTION surface.
//
// Round 2 recomposition. The artwork takes the dominant share of the canvas and
// is framed to its own intrinsic aspect rather than forced into one universal
// box; the information column carries the title, the Story as its central
// content, and quiet label/value metadata groups with no spreadsheet rows and no
// empty labelled cells. The Work's discussion sits beneath the whole
// composition, visibly bound to this exact Work.
//
// `work` is an already-normalized runtime Work. Attached `resources` are the
// verse.library rows whose ids appear in work.resourceIds — resolved by the
// parent through Resource Core, so private ids the viewer cannot see never
// arrive here. This module never builds a media URL and never derives authority.

import {
  ArrowLeft, Send as Share2, PencilLine, Star, FileText, File, Link2, Newspaper,
  Image as ImageIcon, ExternalLink, Lock, Trash2, Users, MessageCircle, Maximize2, X,
} from "lucide-react";
import { Eye } from "lucide-react";
import { workImageOrientation, workImageSizing, workImageSrc, workImageUnavailableReason } from "./showcaseImage.js";
import { mediumYearLine, formatWorkDate } from "./showcaseWork.js";
import ShowcaseDiscussion from "./ShowcaseDiscussion.jsx";

const TYPE_ICON = { pdf: FileText, file: File, link: Link2, text: Newspaper, image: ImageIcon };

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

// A fact is rendered only when it exists: an absent value produces NO labelled
// row at all, rather than an empty cell.
function Fact({ k, v }) {
  if (!v) return null;
  return (
    <div className="sw-fact">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function VisibilityTag({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "owner_only" || v === "private") {
    return <span className="sw-vis private"><Lock size={11} strokeWidth={1.8} aria-hidden="true" /> Private</span>;
  }
  if (v === "members" || v === "followers") {
    return <span className="sw-vis members"><Users size={11} strokeWidth={1.8} aria-hidden="true" /> Members</span>;
  }
  return null;
}

// The whole work on black, nothing else on the screen (owner, 24 Oct), and it
// zooms (25 Oct: useShowcaseFullZoom.js). Back, Escape or the close control
// return to the work; focus goes back to Full.
function ShowcaseFullView({ work, src, verseId, publicShowcaseSlug, onClose, returnFocus }) {
  const panel = useRef(null);
  const stage = useRef(null);
  useDismissLayer(true, onClose);
  useModalFocus({ active: true, containerRef: panel, layerRef: panel, onEscape: onClose, returnFocus: () => returnFocus?.current || null });
  useBodyScrollLock(true);
  useShowcaseFullZoom(stage, onClose);
  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog) return undefined;
    // The body portal escapes the recipe's paint/transform containers. A real
    // modal also outranks standing chrome without escalating z-index values.
    const trigger = returnFocus?.current;
    if (trigger) dialog.style.setProperty('--verse-safe-top', getComputedStyle(trigger).getPropertyValue('--verse-safe-top'));
    dialog.showModal();
    return () => dialog.close();
  }, [returnFocus]);
  return createPortal(
    <dialog ref={panel} className="sw-fullview" aria-modal="true" tabIndex={-1}
      aria-label={`${work.title}, full screen. Pinch or double tap to zoom.`}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <div ref={stage} className="sw-fullview-stage">
        <ProtectedImage src={src} alt={work.title} draggable={false} {...workImageSizing(work.image)} />
      </div>
      <ImageSaveAction verseId={verseId} publicShowcaseSlug={publicShowcaseSlug} attachment={{ url: src, name: work.title, type: "image" }} onNativeExport={onClose} />
      <button type="button" className="sw-fullview-close" aria-label="Close full screen" onClick={onClose}>
        <X size={20} aria-hidden="true" />
      </button>
    </dialog>, document.body
  );
}

export default function ShowcaseWorkView({
  work,
  verseId = 0,
  publicShowcaseSlug = null,
  phone = false,
  resources = [],
  resourcesLoading = false,
  canEdit = false,
  canFeature = false,
  showVisibility = false,
  materialsLabel = "Materials",
  onBack,
  onShare,
  onEdit,
  onDelete,
  onToggleFeature,
  onOpenResource,
  backLabel = "Back to wall",
  discussion = null,
  discussionNotice = "",
  // The Verse's name heads the phone's discussion sheet, as in Reader.
  verseTitle = "",
  // A root whose standing chrome already owns the page's h1 (the Cabinet
  // masthead) demotes this title so the document keeps one logical order.
  headingLevel = 1,
}) {
  const [discussionOpen, setDiscussionOpen] = useState(false);
  const [fullOpen, setFullOpen] = useState(false);
  const [starBurst, setStarBurst] = useState(0);
  const discussTriggerRef = useRef(null);
  const fullTriggerRef = useRef(null);
  // Release 2.2.19k (owner, B1/B6): the work's star and counts. A public wall has nobody signed in to star with.
  const counts = useWorkStats({ workId: work?.id, enabled: Boolean(work?.id) && !publicShowcaseSlug, read: !workEngagement(work) });
  // A changed/withdrawn work must not resurrect an earlier Full selection.
  useEffect(() => { setFullOpen(false); }, [work?.id, work?.image?.src, work?.image?.kind, verseId, publicShowcaseSlug]);
  useEffect(() => { setStarBurst(0); }, [work?.id]);
  const openFull = event => { fullTriggerRef.current = event.currentTarget; setFullOpen(true); };
  const WorkHeading = headingLevel === 2 ? "h2" : "h1";
  // Every hook runs before the early return below, so a work going away cannot change the hook order.
  const measured = workRecipeStats("showcase_wall", work, counts.packet);
  // 2.2.19n (N3): a star given in the Joined feed, an outside share or a view published elsewhere moves the work too.
  const stats = applyPostStatsPatch(counts.star ? { ...measured, reacted: counts.star.reacted, reactionCount: counts.star.count } : measured,
    counts.linked);
  const canStar = Boolean(work) && !publicShowcaseSlug && Boolean(stats.reactionEndpoint);
  const star = () => {
    if (!stats.reacted) setStarBurst(count => count + 1);
    void counts.toggleStar(stats);
  };
  // Refinement list 03 (owner, I1): a double tap on the work stars it with the burst and never takes the star away;
  // a single tap opens Full once the double-tap window has passed (Full keeps its own double-tap zoom).
  const known = Boolean(work) && (workStarKnown(work) || Boolean(counts.star) || typeof counts.linked?.reacted === "boolean" || Boolean(counts.packet));
  const artTap = useDoubleTapAction({
    enabled: canStar && known && counts.ready,
    maxDelay: SHOWCASE_DOUBLE_TAP_MS,
    onSingleTap: () => setFullOpen(true),
    onDoubleTap: () => {
      const action = doubleTapStarAction({ canStar: canStar && counts.ready, known, reacted: stats.reacted, pending: counts.pending });
      if (action === "none") return;
      setStarBurst(count => count + 1);
      if (action === "star") void counts.toggleStar(stats);
    },
  });
  if (!work) return null;
  const heroSrc = workImageSrc(work.image);
  const heroUnavailable = workImageUnavailableReason(work.image);
  const orientation = workImageOrientation(work.image);
  const isPublic = String(work.visibility || "public") === "public";
  const canShare = canShareRecipeWork(work) && Boolean(onShare);
  // B8: the views sit on the work itself, bottom right, in white.
  const views = <span className="sw-wv-views">
    <Eye size={14} strokeWidth={2} aria-hidden="true" /><span aria-hidden="true">{compactCount(stats.viewCount)}</span>
    <span className="sw-sr">{countPhrase(stats.viewCount, "view")}</span>
  </span>;

  return (
    <div className="sw-work" data-role="showcase-workview">
      {/* On a phone the work leads the page: its Share, discussion and Full
          circles sit beside its title, and the owner's Manage lives in the
          Verse header (ShowcasePhoneFrame.jsx), as in Reader. */}
      {phone ? null : <div className="sw-wv-bar">
        <button type="button" className="sw-wv-back" onClick={() => onBack && onBack()}>
          <ArrowLeft size={15} strokeWidth={1.9} aria-hidden="true" /> {backLabel}
        </button>
        <span className="sp" />
        {canFeature && onToggleFeature ? (
          <button
            type="button"
            className={`sw-ghostbtn${work.featured ? " on" : ""}`}
            onClick={() => onToggleFeature(work)}
            title={work.featured ? "Unfeature this work" : "Feature this work"}
          >
            <Star size={13} strokeWidth={1.8} fill={work.featured ? "currentColor" : "none"} aria-hidden="true" />
            {work.featured ? "Featured" : "Feature"}
          </button>
        ) : null}
        {canEdit && onEdit ? (
          <button type="button" className="sw-ghostbtn" data-focus-key="edit-work" onClick={() => onEdit(work)}>
            <PencilLine size={13} strokeWidth={1.8} aria-hidden="true" /> Edit
          </button>
        ) : null}
        {canEdit && onDelete ? (
          <button type="button" className="sw-ghostbtn danger" onClick={() => onDelete(work)}>
            <Trash2 size={13} strokeWidth={1.8} aria-hidden="true" /> Delete
          </button>
        ) : null}
        {canStar ? (
          <button type="button" className={`sw-ghostbtn sw-wv-starbtn${stats.reacted ? " on" : ""}`} onClick={star}
            aria-pressed={stats.reacted} disabled={counts.pending || !counts.ready}
            aria-label={`${stats.reacted ? "Unstar" : "Star"} work, ${countPhrase(stats.reactionCount, "star")}`}>
            <Star size={13} strokeWidth={1.8} fill={stats.reacted ? "currentColor" : "none"} aria-hidden="true" /> {compactCount(stats.reactionCount)}
          </button>
        ) : null}
        {/* Only the work read projection can grant sharing. */}
        {canShare ? (
          <button type="button" className="sw-ghostbtn" onClick={() => onShare(work)}
            title="Share this work">
            <Share2 size={13} strokeWidth={1.8} aria-hidden="true" /> Share
          </button>
        ) : null}
      </div>}

      {/* Release 2.2.19k (owner, B5): on a phone the title leads, above the work, centred. */}
      {phone ? <WorkHeading className="sw-wv-heading" data-showcase-work-heading tabIndex={-1}>{work.title}</WorkHeading> : null}

      <div className="sw-wv-grid" data-orient={orientation || undefined}>
        {/* The artwork owns the canvas. Its frame follows the piece's own
            intrinsic aspect — a portrait gets a tall alcove, a landscape a wide
            one — so nothing is ever letterboxed into a universal box. */}
        <div className="sw-wv-stage">
          <div className="sw-wv-frame">
            <div className="matte">
              <div className="sw-art">
                {heroSrc ? (
                  <button type="button" className="sw-art-open sw-star-tap" aria-label={`View ${work.title} full screen`} aria-haspopup="dialog"
                    onClick={event => { fullTriggerRef.current = event.currentTarget; if (event.detail === 0) setFullOpen(true); else artTap.onClick(event); }}
                    onDoubleClick={artTap.onDoubleClick} onTouchStart={event => { fullTriggerRef.current = event.currentTarget; artTap.onTouchStart(event); }}
                    onTouchMove={artTap.onTouchMove} onTouchEnd={artTap.onTouchEnd} onTouchCancel={artTap.onTouchCancel}>
                    <ProtectedImage src={heroSrc} alt={work.title} {...workImageSizing(work.image)} />
                  </button>
                ) : isWorkProcessing(work) ? (
                  // Release 2.2.19k (owner, H3): still being checked; the picture swaps itself in when it is ready.
                  <div className="ph"><ProcessingState /></div>
                ) : (
                  <div className="ph">
                    <ImageIcon size={30} strokeWidth={1.4} aria-hidden="true" />
                    {heroUnavailable ? <span className="sw-art-note">{heroUnavailable}</span> : null}
                  </div>
                )}
                {views}
                <StarBurst burst={starBurst} />
              </div>
            </div>
          </div>
        </div>

        {/* Release 2.2.19k (owner, B6/B7): on a phone the stats sit under the work on the left, where its title was:
            Star, Comment and Share (public Verses only), each with its number centred on it, and Full at the end. */}
        {phone ? <div className="sw-wv-stats">
          <div className="sw-wv-statgroup" role="group" aria-label="Work stats">
            {canStar ? <button type="button" className={`sw-wv-stat is-star${stats.reacted ? " is-on" : ""}`} onClick={star}
              aria-pressed={stats.reacted} disabled={counts.pending || !counts.ready}
              aria-label={`${stats.reacted ? "Unstar" : "Star"} work, ${countPhrase(stats.reactionCount, "star")}`}>
              <Star key={starBurst} size={21} strokeWidth={1.9} className={starBurst ? "rora-star-pop" : undefined}
                fill={stats.reacted ? "currentColor" : "none"} aria-hidden="true" />
              <span className="sw-wv-stat-value" aria-hidden="true">{compactCount(stats.reactionCount)}</span>
            </button> : null}
            {discussion?.available ? <button ref={discussTriggerRef} type="button" className="sw-wv-stat" aria-haspopup="dialog"
              aria-label={`Open discussion, ${countPhrase(stats.commentCount, "comment")}`} onClick={() => setDiscussionOpen(true)}>
              <MessageCircle size={21} strokeWidth={1.9} aria-hidden="true" />
              <span className="sw-wv-stat-value" aria-hidden="true">{compactCount(stats.commentCount)}</span>
            </button> : null}
            {canShare ? <button type="button" className="sw-wv-stat" aria-label={`Share work, ${countPhrase(stats.shareCount, "share")}`}
              onClick={() => onShare(work)}>
              <Share2 size={21} strokeWidth={1.9} aria-hidden="true" />
              <span className="sw-wv-stat-value" aria-hidden="true">{compactCount(stats.shareCount)}</span>
            </button> : null}
          </div>
          {heroSrc ? <button ref={fullTriggerRef} type="button" className="sw-wv-stat sw-wv-full" aria-label="View full screen"
            aria-haspopup="dialog" onClick={openFull}>
            <Maximize2 size={21} strokeWidth={1.9} aria-hidden="true" />
          </button> : null}
        </div> : null}

        <div className="sw-wv-side">
          {work.featured ? (
            <div className="lead"><span className="sw-seldot"><span className="d" />Featured work</span></div>
          ) : null}
          {phone ? null : <WorkHeading data-showcase-work-heading tabIndex={-1}>{work.title}</WorkHeading>}
          {phone && work.artist?.displayName && <p className="sw-phone-byline">{work.artist.displayName}</p>}
          {/* The views moved onto the work (B8); the line keeps the plaque's own facts. */}
          {mediumYearLine(work) || work.series || (showVisibility && !isPublic) ? <div className="sw-wv-line">
            {mediumYearLine(work) ? <span>{mediumYearLine(work)}</span> : null}
            {mediumYearLine(work) && work.series ? <span className="sep" /> : null}
            {work.series ? <span className="series">{work.series}</span> : null}
            {showVisibility && !isPublic ? (
              <>{mediumYearLine(work) || work.series ? <span className="sep" /> : null}<VisibilityTag visibility={work.visibility} /></>
            ) : null}
          </div> : null}

          {/* The COMPLETE Story, in its own reading panel. A long Story scrolls
              inside that panel instead of pushing the plaque off the page. */}
          {work.statement ? (
            <section className="sw-wv-story" aria-label="Story">
              <div className="sw-lbl">Story</div>
              <div className="body"><p className="stmt">{work.statement}</p></div>
            </section>
          ) : null}

          <dl className="sw-facts wv">
            <Fact k="Credits" v={work.credits} />
            <Fact k="Client" v={work.client} />
            <Fact k="Location" v={work.location} />
            <Fact k="Dimensions" v={work.dimensions} />
            <Fact k="Process" v={work.processNote} />
            <Fact k="Published" v={formatWorkDate(work.publishedAt)} />
          </dl>

          {/* Attached materials — polished references, Resource Core gated and
              opened through the parent's access flow. Never a raw path. */}
          {(resourcesLoading || resources.length > 0) ? (
            <div className="sw-wv-mats">
              <div className="sw-lbl">{materialsLabel}</div>
              {resourcesLoading && resources.length === 0 ? (
                <div className="sw-state">Loading {materialsLabel.toLowerCase()}…</div>
              ) : (
                <ul className="sw-refs">
                  {resources.map((r) => {
                    const type = resourceType(r);
                    const Icon = TYPE_ICON[type] || File;
                    return (
                      <li key={r.id}>
                        <button type="button" className="sw-ref" onClick={() => onOpenResource && onOpenResource(r)}>
                          <span className={`ic ${type}`}><Icon size={16} strokeWidth={1.7} aria-hidden="true" /></span>
                          <span className="info">
                            <span className="t">
                              {String(r.title || r.label || "Material").trim()}
                              <VisibilityTag visibility={r?.visibility} />
                            </span>
                            <span className="ty">{type}</span>
                          </span>
                          <ExternalLink size={13} strokeWidth={1.7} aria-hidden="true" className="go" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* The discussion belongs to this exact Work and sits beneath the whole
          composition, so it never competes with the Story above the fold. */}
      {discussion?.available ? <ShowcaseDiscussion coordinate={{ ...discussion, commentCount: stats.commentCount }} notice={discussionNotice}
        sheet={phone ? { open: discussionOpen, onClose: () => setDiscussionOpen(false), returnFocus: () => discussTriggerRef.current, verseTitle } : undefined} /> : null}
      {fullOpen && heroSrc ? <ShowcaseFullView key={`${verseId}:${publicShowcaseSlug}:${work.id}:${heroSrc}`} work={work} src={heroSrc} verseId={verseId} publicShowcaseSlug={publicShowcaseSlug} onClose={() => setFullOpen(false)} returnFocus={fullTriggerRef} /> : null}
    </div>
  );
}
