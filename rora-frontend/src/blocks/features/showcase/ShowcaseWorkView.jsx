// SHOWCASE — Work View (focused piece, Phase 3). A lit alcove for a single
// framed work: large image, title, statement, full plaque (medium/year/series/
// credits/client/location/dimensions/process), attached materials, and back/
// share/owner controls. This REPLACES generic social post focus for Showcase
// works (postFocusBlock is never the final Showcase detail UI).
//
// `work` is an already-normalized showcaseWork object. Attached `resources` are
// the verse.library rows whose ids appear in work.resourceIds (resolved by the
// parent through Resource Core; private ids the viewer cannot see never arrive).

import {
  ArrowLeft, Share2, PencilLine, Star, FileText, File, Link2, Newspaper,
  Image as ImageIcon, ExternalLink, Lock, Users,
} from "lucide-react";
import { workImageSizing, workImageSrc, workImageUnavailableReason } from "./showcaseImage.js";
import { mediumYearLine, formatWorkDate } from "./showcaseWork.js";

const TYPE_ICON = { pdf: FileText, file: File, link: Link2, text: Newspaper, image: ImageIcon };

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

function Spec({ k, v }) {
  if (!v) return null;
  return (
    <div className="sw-wv-spec">
      <span className="k">{k}</span>
      <span className="v">{v}</span>
    </div>
  );
}

function VisibilityTag({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "owner_only" || v === "private") {
    return <span className="sw-vis private"><Lock size={11} strokeWidth={1.8} /> Private</span>;
  }
  if (v === "members" || v === "followers") {
    return <span className="sw-vis members"><Users size={11} strokeWidth={1.8} /> Members</span>;
  }
  return null;
}

export default function ShowcaseWorkView({
  work,
  resources = [],
  resourcesLoading = false,
  canEdit = false,
  canFeature = false,
  showVisibility = false,
  materialsLabel = "Materials",
  onBack,
  onShare,
  onEdit,
  onToggleFeature,
  onOpenResource,
  backLabel = "Back to wall",
}) {
  if (!work) return null;
  const heroSrc = workImageSrc(work.image);
  const heroUnavailable = workImageUnavailableReason(work.image);
  const isPublic = String(work.visibility || "public") === "public";

  return (
    <div className="sw-work" data-role="showcase-workview">
      <div className="sw-wv-bar">
        <button type="button" className="sw-wv-back" onClick={() => onBack && onBack()}>
          <ArrowLeft size={15} strokeWidth={1.9} /> {backLabel}
        </button>
        <span className="sp" />
        {canFeature && onToggleFeature ? (
          <button
            type="button"
            className={`sw-ghostbtn${work.featured ? " on" : ""}`}
            onClick={() => onToggleFeature(work)}
            title={work.featured ? "Unfeature this work" : "Feature this work"}
          >
            <Star size={13} strokeWidth={1.8} fill={work.featured ? "currentColor" : "none"} />
            {work.featured ? "Featured" : "Feature"}
          </button>
        ) : null}
        {canEdit && onEdit ? (
          <button type="button" className="sw-ghostbtn" onClick={() => onEdit(work)}>
            <PencilLine size={13} strokeWidth={1.8} /> Edit
          </button>
        ) : null}
        {/* A Members/Private work still gets a link; the server states plainly
            whether it is publicly readable, and a share never grants access. */}
        {onShare ? (
          <button type="button" className="sw-ghostbtn" onClick={() => onShare(work)}
            title={isPublic ? "Copy a public link" : "Copy a link — the recipient still needs access"}>
            <Share2 size={13} strokeWidth={1.8} /> Share
          </button>
        ) : null}
      </div>

      <div className="sw-wv-grid">
        <div className="sw-wv-stage">
          <div className="sw-wv-frame">
            <div className="matte">
              <div className="sw-art">
                {heroSrc ? (
                  <img src={heroSrc} alt={work.title} loading="lazy" {...workImageSizing(work.image)} />
                ) : (
                  // A removed, moderated or not-yet-migrated protected image is
                  // an explicit calm state, never a broken picture.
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
          {work.series ? <div className="topic">{work.series}</div> : null}
          <h1>{work.title}</h1>
          {work.statement ? <p className="stmt">{work.statement}</p> : null}

          <div className="sw-wv-specs">
            <Spec k="Medium" v={mediumYearLine(work) || work.medium} />
            {!mediumYearLine(work) && work.year ? <Spec k="Year" v={work.year} /> : null}
            <Spec k="Series" v={work.series} />
            <Spec k="Credits" v={work.credits} />
            <Spec k="Client" v={work.client} />
            <Spec k="Location" v={work.location} />
            <Spec k="Dimensions" v={work.dimensions} />
            <Spec k="Process" v={work.processNote} />
            <Spec k="Published" v={formatWorkDate(work.publishedAt)} />
            {showVisibility && !isPublic ? (
              <div className="sw-wv-spec">
                <span className="k">Visibility</span>
                <span className="v"><VisibilityTag visibility={work.visibility} /></span>
              </div>
            ) : null}
          </div>

          {/* Attached materials (Resource Core gated; opened via parent). */}
          {(resourcesLoading || resources.length > 0) ? (
            <div className="sw-wv-mats">
              <div className="h">{materialsLabel}</div>
              {resourcesLoading && resources.length === 0 ? (
                <div className="sw-state">Loading {materialsLabel.toLowerCase()}…</div>
              ) : (
                resources.map((r) => {
                  const type = resourceType(r);
                  const Icon = TYPE_ICON[type] || File;
                  return (
                    <button key={r.id} type="button" className="sw-mat" onClick={() => onOpenResource && onOpenResource(r)}>
                      <span className={`ic ${type}`}><Icon size={18} strokeWidth={1.7} /></span>
                      <span className="info">
                        <span className="t">{String(r.title || r.label || "Material").trim()} <VisibilityTag visibility={r?.visibility} /></span>
                        <span className="d">{String(r.description || "").trim() || type.toUpperCase()}</span>
                      </span>
                      <span className="act"><ExternalLink size={14} strokeWidth={1.7} style={{ color: "var(--faint)" }} /></span>
                    </button>
                  );
                })
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
