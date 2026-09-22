// Reader, rendered from an outreach draft's configuration alone.
//
// Builds the SAME grouped contract `readerArchiveBlock.jsx` hands its layout
// roots — server / semantic / presentation / actions / derived / identity — but
// from the preview payload instead of the Reader runtime: no works, no
// references, no curator identity, no counts, every capability false. The root
// the draft's own layout key resolves to is mounted inside the preview context,
// which turns its content regions into structural placeholders.
//
// Actions are inert. The only ones that do anything move the LOCAL view (which
// section or topic is showing); none reaches the network, the URL or history.

import { useMemo, useRef, useState } from "react";

import { buildTopicFacets } from "../blocks/features/reader/readerWork.js";
import { readerPresentationStyle } from "../blocks/features/reader/readerPresentationTokens.js";
import ReaderLayoutUnavailable from "../blocks/features/reader/presentation/ReaderLayoutUnavailable.jsx";
import { readerLayoutIdFromProjection } from "../blocks/features/reader/presentation/readerLayoutCatalog.js";
import { resolveReaderLayout } from "../blocks/features/reader/presentation/readerLayoutRegistry.js";
import DraftPreviewSurface from "./DraftPreviewSurface.jsx";
import { makeInertActions } from "./draftPreviewModel.js";
import "../verse.css";
import "../verse-reader.css";
import "../verse-reader-ink-archive.css";
import "../verse-reader-reading-room.css";
import "../verse-reader-broadsheet.css";

const NO_CAPABILITIES = Object.freeze({
  canManageWorks: false,
  canEditArchiveIdentity: false,
  canEditCuratorProfile: false,
  canEditNotes: false,
  canEditFavourites: false,
  canEditOwnProfile: false,
  canManageReferences: false,
  canShare: false,
});

const QUIET_DISCUSSION = Object.freeze({ workId: null, threads: [], cursor: null, loading: false, error: "", text: "", replyTo: null, busy: false });
const NOOP = () => {};

export default function ReaderDraftPreview({ payload }) {
  const structure = payload?.structure || {};
  const [nav, setNav] = useState({ section: "archive", topic: "all", workId: null, invalid: false });
  const mainRef = useRef(null);

  const topicPresets = useMemo(
    () => (Array.isArray(structure.topics) ? structure.topics.filter(Boolean) : []),
    [structure.topics],
  );
  const topics = useMemo(() => buildTopicFacets([], topicPresets), [topicPresets]);

  const actions = useMemo(() => makeInertActions({
    setSection: (section) => setNav((current) => ({ ...current, section: section || "archive", workId: null })),
    setTopic: (topic) => setNav((current) => ({ ...current, section: "archive", topic: topic || "all" })),
  }), []);

  const identity = useMemo(() => ({
    verseTitle: structure.verseTitle || payload?.verse?.name || "Reader Archive",
    archiveTitle: structure.title || structure.verseTitle || payload?.verse?.name || "Reader Archive",
    archiveDescription: structure.description || payload?.verse?.tagline
      || "A quiet publishing archive for written work and references.",
    // The curator is a role here, never a person: no name, avatar or biography.
    curator: { displayName: "Curator", avatar: null },
    curatorBio: "",
    curatorLinks: [],
    curatorFavourites: [],
    notes: [],
  }), [payload?.verse?.name, payload?.verse?.tagline, structure.description, structure.title, structure.verseTitle]);

  const server = useMemo(() => ({
    runtime: null,
    works: [], archivedWorks: [], savedWorks: [], resources: [],
    loading: false, paging: false, nextCursor: null,
    archivedCursor: null, archivedPaging: false, resourceCursor: null, resourcesPaging: false,
    error: "", worksError: "", resourcesError: "",
    dependencies: { works: "empty", resources: "empty", archived: "empty" },
    online: true,
  }), []);
  const semantic = useMemo(() => ({ capabilities: NO_CAPABILITIES, topicPresets, setupTasks: [] }), [topicPresets]);
  const presentation = useMemo(() => ({
    nav, activeWork: null, compose: null, draft: null, dirty: false, draftError: "", pending: {},
    discard: null, confirmAction: null, identityEditor: null, curatorEditor: null, profileOverlay: null,
    discussion: QUIET_DISCUSSION, setupVisible: false, textNote: null, toast: "", notice: null,
  }), [nav]);
  const derived = useMemo(() => ({
    sortedWorks: [], featured: [], topics, filteredWorks: [], attachedResources: [],
    stats: { works: 0, topics: topics.length, references: 0, featured: 0 },
    countsKnown: true, referenceCountKnown: true,
    worksState: "empty", resourcesState: "empty", archivedState: "empty",
    worksPending: false, fatal: false, activeMutationPending: false,
  }), [topics]);
  const workRowCtx = useMemo(() => ({ capabilities: NO_CAPABILITIES, pending: {}, actions, curatorName: "Curator" }), [actions]);
  const designStyle = useMemo(() => readerPresentationStyle(payload?.presentation?.surfaces), [payload?.presentation?.surfaces]);
  const ui = useMemo(() => ({ recipeLabel: structure.recipeLabel || "Reader", surfaceLabel: structure.surfaceLabel || "Archive" }), [structure.recipeLabel, structure.surfaceLabel]);

  const resolved = resolveReaderLayout(readerLayoutIdFromProjection(payload?.presentation?.layoutKey));
  if (!resolved.entry) {
    return (
      <DraftPreviewSurface surface={payload?.surface}>
        <ReaderLayoutUnavailable diagnostic={resolved.diagnostic} />
      </DraftPreviewSurface>
    );
  }
  const Root = resolved.entry.Root;
  return (
    <DraftPreviewSurface surface={payload?.surface}>
      <Root
        server={server}
        semantic={semantic}
        presentation={presentation}
        actions={actions}
        derived={derived}
        identity={identity}
        workRowCtx={workRowCtx}
        paperMode={false}
        setPaperMode={NOOP}
        setupOpen={false}
        onToggleSetupOpen={NOOP}
        resolvedDesignStyle={designStyle}
        focusRefs={{ mainRef }}
        overlays={null}
        layoutId={resolved.entry.id}
        ui={ui}
      />
    </DraftPreviewSurface>
  );
}
