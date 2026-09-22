// Showcase, rendered from an outreach draft's configuration alone.
//
// The Showcase roots are pure placement over ONE `model` (see ShowcaseHost).
// This builds that model from the preview payload: the wall's own identity and
// layout, no works, no artist, no materials, no counts, every capability false,
// public posture. The root the draft's layout key resolves to renders inside
// the preview context, which turns each collection region into a structural
// placeholder. Only the LOCAL destination (which room is showing) can change.

import { useMemo, useState } from "react";

import { showcasePresentationStyle } from "../blocks/features/showcase/showcasePresentationTokens.js";
import { showcaseLayoutIdFromProjection } from "../blocks/features/showcase/presentation/showcaseLayoutCatalog.js";
import { resolveShowcaseLayoutRoot } from "../blocks/features/showcase/presentation/showcaseLayoutRegistry.js";
import DraftPreviewSurface from "./DraftPreviewSurface.jsx";
import { makeInertActions } from "./draftPreviewModel.js";
import { SHOWCASE_PREVIEW_COPY } from "./draftPreviewCopy.js";
import "../verse.css";
import "../verse-showcase.css";
import "../verse-showcase-promenade.css";
import "../verse-showcase-cabinet.css";

const NOOP = () => {};
const QUIET_SETUP = Object.freeze({
  visible: false, tasks: [], total: 0, completed: 0, open: false,
  setOpen: NOOP, dismiss: NOOP, onTaskClick: NOOP,
});

export default function ShowcaseDraftPreview({ payload }) {
  const structure = payload?.structure || {};
  const [section, setSection] = useState("wall");

  const designStyle = useMemo(
    () => showcasePresentationStyle(payload?.presentation?.surfaces || null),
    [payload?.presentation?.surfaces],
  );
  const layoutId = showcaseLayoutIdFromProjection(payload?.presentation?.layoutKey);
  const LayoutRoot = resolveShowcaseLayoutRoot(layoutId);

  const model = useMemo(() => {
    const inert = makeInertActions();
    const wallTitle = structure.title || structure.verseTitle || payload?.verse?.name || "Showcase Wall";
    return {
      // Preview mode: the roots and shared parts read this marker (it is
      // absent from every live wall's model).
      draftPreview: { copy: SHOWCASE_PREVIEW_COPY },
      setup: QUIET_SETUP,
      verseName: structure.verseTitle || wallTitle,
      wallTitle,
      wallStatement: structure.statement || "",
      materialsLabel: structure.materialsLabel || "Materials",
      // No person stands behind a preview wall.
      artist: null,
      worksOwnerLabel: "",
      activeSeriesFacet: null, activeWork: null, activeWorkError: "", attachedResources: [],
      canEdit: false, canEditWallIdentity: false, canFeature: false, canManageMaterials: false,
      canPublish: false, canShare: false,
      composer: null, closeCompose: NOOP, onComposerSaved: NOOP, draftForWork: () => ({}),
      discussion: null, discussionActions: inert, runtimeActions: inert,
      newIdempotencyKey: () => "",
      featured: null, works: [], sortedWorks: [], seriesFacets: [], seriesKey: "all", seriesLabel: null,
      stats: { works: 0, series: 0, materials: 0 },
      resources: [], resourcesError: "", resourcesLoading: false, fetchResources: NOOP,
      hasMore: false, loadMore: NOOP, loading: false, loadingMore: false, refresh: NOOP,
      isOwnerView: false, isPublic: true,
      workId: null, worksError: "", section,
      goSection: (key) => setSection(key || "wall"),
      navigate: NOOP, backToWall: () => setSection("wall"),
      openAddMaterial: NOOP, openCompose: NOOP, openResource: NOOP, openSeries: NOOP, openWork: NOOP,
      requestDeleteWork: NOOP, selectSeries: NOOP, shareWall: NOOP, shareWork: NOOP, toggleFeature: NOOP,
    };
  }, [payload?.verse?.name, section, structure.materialsLabel, structure.statement, structure.title, structure.verseTitle]);

  return (
    <DraftPreviewSurface surface={payload?.surface}>
      <section
        className="sw"
        data-recipe="showcase_wall"
        data-showcase-surface="true"
        data-showcase-mode="public"
        data-showcase-layout={layoutId}
        data-design-bound={designStyle ? "true" : undefined}
        data-draft-preview="true"
        style={designStyle || undefined}
      >
        <LayoutRoot model={model} />
      </section>
    </DraftPreviewSurface>
  );
}
