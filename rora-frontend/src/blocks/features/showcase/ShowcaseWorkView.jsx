import { useState } from "react";
import ShowcaseDialog from "./presentation/ShowcaseDialog.jsx";
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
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
  Image as ImageIcon, ExternalLink, Lock, Trash2, Users, Ellipsis,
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

export default function ShowcaseWorkView({
  work,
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
  // A root whose standing chrome already owns the page's h1 (the Cabinet
  // masthead) demotes this title so the document keeps one logical order.
  headingLevel = 1,
}) {
  const [manageOpen, setManageOpen] = useState(false);
  const WorkHeading = headingLevel === 2 ? "h2" : "h1";
  if (!work) return null;
  const heroSrc = workImageSrc(work.image);
  const heroUnavailable = workImageUnavailableReason(work.image);
  const orientation = workImageOrientation(work.image);
  const isPublic = String(work.visibility || "public") === "public";

  return (
    <div className="sw-work" data-role="showcase-workview">
      {phone ? <div className="sw-phone-work-actions">
        {onShare && <button type="button" aria-label="Share work" onClick={() => onShare(work)}><Share2 size={20} aria-hidden="true" /></button>}
        {(canEdit || canFeature) && <button type="button" aria-label="Manage work" onClick={() => setManageOpen(true)}><Ellipsis size={20} aria-hidden="true" /></button>}
      </div> : <div className="sw-wv-bar">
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
        {/* A Members/Private work still gets a link; the server states plainly
            whether it is publicly readable, and a share never grants access. */}
        {onShare ? (
          <button type="button" className="sw-ghostbtn" onClick={() => onShare(work)}
            title={isPublic ? "Copy a public link" : "Copy a link — the recipient still needs access"}>
            <Share2 size={13} strokeWidth={1.8} aria-hidden="true" /> Share
          </button>
        ) : null}
      </div>}
      {phone && manageOpen && <ShowcaseDialog title="Manage work" sheet onClose={() => setManageOpen(false)}>
        <div className="sw-phone-task-list">
          {canEdit && onEdit && <button type="button" onClick={() => { setManageOpen(false); onEdit(work); }}><PencilLine size={20} aria-hidden="true" />Edit work</button>}
          {canFeature && onToggleFeature && <button type="button" onClick={() => { setManageOpen(false); onToggleFeature(work); }}><Star size={20} aria-hidden="true" />{work.featured ? 'Remove from featured' : 'Feature work'}</button>}
          {canEdit && onDelete && <button type="button" onClick={() => { setManageOpen(false); onDelete(work); }}><Trash2 size={20} aria-hidden="true" />Delete work</button>}
        </div>
      </ShowcaseDialog>}

      <div className="sw-wv-grid" data-orient={orientation || undefined}>
        {/* The artwork owns the canvas. Its frame follows the piece's own
            intrinsic aspect — a portrait gets a tall alcove, a landscape a wide
            one — so nothing is ever letterboxed into a universal box. */}
        <div className="sw-wv-stage">
          <div className="sw-wv-frame">
            <div className="matte">
              <div className="sw-art">
                {heroSrc ? (
                  <ProtectedImage src={heroSrc} alt={work.title} {...workImageSizing(work.image)} />
                ) : (
                  <div className="ph">
                    <ImageIcon size={30} strokeWidth={1.4} aria-hidden="true" />
                    {heroUnavailable ? <span className="sw-art-note">{heroUnavailable}</span> : null}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="sw-wv-side">
          {work.featured ? (
            <div className="lead"><span className="sw-seldot"><span className="d" />Featured work</span></div>
          ) : null}
          <WorkHeading data-showcase-work-heading tabIndex={-1}>{work.title}</WorkHeading>
          {phone && work.artist?.displayName && <p className="sw-phone-byline">{work.artist.displayName}</p>}
          <div className="sw-wv-line">
            {mediumYearLine(work) ? <span>{mediumYearLine(work)}</span> : null}
            {mediumYearLine(work) && work.series ? <span className="sep" /> : null}
            {work.series ? <span className="series">{work.series}</span> : null}
            {showVisibility && !isPublic ? (
              <><span className="sep" /><VisibilityTag visibility={work.visibility} /></>
            ) : null}
            {work.viewCount > 0 ? (
              <>
                <span className="sep" />
                <span className="views">
                  <Eye size={12} strokeWidth={1.8} aria-hidden="true" />
                  {work.viewCount} view{work.viewCount === 1 ? "" : "s"}
                </span>
              </>
            ) : null}
          </div>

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
      {discussion?.available ? <ShowcaseDiscussion coordinate={discussion} notice={discussionNotice} /> : null}
    </div>
  );
}
