import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import ProcessingState from "../../../components/ProcessingState.jsx";
import { isWorkProcessing } from "../../../platform/verseRefresh.js";
import ShowcaseWorkTap from "./ShowcaseWorkTap.jsx";
// SHOWCASE — the shared image-led Work PLATE.
//
// ONE renderer for every Work collection in the recipe (the Wall, the Works
// destination and a selected Series), so those surfaces cannot drift apart. The
// Work's own media fills the plate; a controlled scrim carves a readable
// information zone out of the lower edge, and the title, quiet metadata and a
// trailing Story excerpt live inside it.
//
// Authority rules inherited from the recipe and NOT re-derived here:
//   · the image is whatever descriptor the server projected — never a URL this
//     module builds, and an unavailable image is an explicit calm state;
//   · visibility tags are shown only when the caller says the viewer is the
//     owner; a member/visitor projection simply never receives restricted works;
//   · the plate is ONE activation target with no nested interactive element.

import { Eye, Image as ImageIcon, Lock, Users } from "lucide-react";
import { mediumYearLine } from "./showcaseWork.js";
import {
  workImageOrientation, workImageSizing, workImageSrc, workImageUnavailableReason,
} from "./showcaseImage.js";

function VisibilityChip({ visibility }) {
  const value = String(visibility || "public").toLowerCase();
  if (value === "private" || value === "owner_only") {
    return <span className="sw-chip private"><Lock size={11} strokeWidth={1.9} aria-hidden="true" /> Private</span>;
  }
  if (value === "members" || value === "followers") {
    return <span className="sw-chip members"><Users size={11} strokeWidth={1.9} aria-hidden="true" /> Members</span>;
  }
  return null;
}

/**
 * @param {object}   props
 * @param {object}   props.work          normalized runtime Work
 * @param {boolean}  props.showVisibility owner projection → render visibility chips
 * @param {Function} props.onOpen        (work) => void
 * @param {boolean}  props.eager         first plate decodes eagerly
 * @param {boolean}  props.isPublic      a public wall: nobody to star with, so a tap opens at once
 */
export default function ShowcaseWorkPlate({ work, showVisibility = false, onOpen, eager = false, isPublic = false }) {
  const src = workImageSrc(work.image);
  const unavailable = workImageUnavailableReason(work.image);
  const orientation = workImageOrientation(work.image);
  const meta = mediumYearLine(work);
  const materials = work.resourceIds.length;

  return (
    // Refinement list 03 (I1): a double tap stars the work; a single tap opens it.
    <ShowcaseWorkTap
      work={work}
      isPublic={isPublic}
      onOpen={onOpen}
      className="sw-frame hung plate"
      data-work-id={work.id}
      data-orient={orientation || undefined}
    >
      <span className="pic">
        {src ? (
          <ProtectedImage src={src} alt={work.title} loading={eager ? "eager" : "lazy"} {...workImageSizing(work.image)} />
        ) : isWorkProcessing(work) ? (
          // Release 2.2.19k (owner, H3): still being checked, never a blank plate. It swaps itself in.
          <span className="ph"><ProcessingState /></span>
        ) : (
          <span className="ph">
            <ImageIcon size={30} strokeWidth={1.3} aria-hidden="true" />
            {unavailable ? <span className="sw-art-note">{unavailable}</span> : null}
          </span>
        )}
      </span>
      {/* The scrim is a sibling of the picture, never a filter on it: the artwork
          keeps its own colour and only the information zone is darkened. */}
      <span className="veil" aria-hidden="true" />
      <span className="info">
        <span className="lead">
          <span className="tags">
            {work.featured ? <span className="sw-seldot"><span className="d" />Featured</span> : null}
            {showVisibility ? <VisibilityChip visibility={work.visibility} /> : null}
            {unavailable ? <span className="sw-chip warn">Image unavailable</span> : null}
          </span>
          <span className="t">{work.title}</span>
          {meta || work.series || materials || work.viewCount > 0 ? (
            <span className="my">
              {meta ? <span>{meta}</span> : null}
              {meta && work.series ? <span className="sep" /> : null}
              {work.series ? <span className="series">{work.series}</span> : null}
              {(meta || work.series) && materials ? <span className="sep" /> : null}
              {materials ? <span>{materials} material{materials === 1 ? "" : "s"}</span> : null}
              {work.viewCount > 0 ? (
                <>
                  {(meta || work.series || materials) ? <span className="sep" /> : null}
                  <span className="views">
                    <Eye size={11} strokeWidth={1.8} aria-hidden="true" />
                    {work.viewCount}
                  </span>
                </>
              ) : null}
            </span>
          ) : null}
        </span>
        {/* The excerpt is clamped in CSS, so the complete Story stays in the
            accessibility tree while the plate keeps a bounded information zone.
            A Work without a Story composes with no placeholder at all. */}
        {work.statement ? <span className="story">{work.statement}</span> : null}
      </span>
    </ShowcaseWorkTap>
  );
}
