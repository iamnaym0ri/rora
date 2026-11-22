// Reader archive host.
//
// Sits BETWEEN the Reader runtime and the layout branch:
//
//   useReaderRuntime (transport, cache, polling, drafts, normalization, timers,
//                     authority, paging, discussion, Resource access)
//     -> ReaderArchiveHost   (design-style resolution, Paper state, derived
//                             presentation truth, the shared overlay set)
//        -> allowlisted layout registry
//           -> Ink Archive root | Reading Room root | Broadsheet root
//
// EXACTLY ONE runtime is mounted, and it is mounted ABOVE layout resolution, so
// a layout is a re-arrangement and never a second request coordinator, a second
// presence heartbeat, a second refresh timer, a second draft store or a second
// abort/generation model. All three roots receive the SAME grouped contract and
// emit the SAME existing actions.
//
// The host itself holds no authority: it validates the layout id against the
// static registry and otherwise derives presentation truth — which of the six
// dependency states each region is in, which controls the server actually
// authorizes, and how pending / result / conflict / offline are expressed in
// text rather than in colour alone.

import { useEffect, useMemo, useRef, useState } from "react";
import { createVerseTaskWatcher } from "../../utils/verseTaskCelebration.js";
import axios from "../../axios.jsx";
import { createVerseResourcesClient } from "../../api/verseResourcesCore.js";

import { useVerse, useVerseManifest, useVerseRuntime as useVerseShellRuntime } from "../../verseContext.js";
import {
  buildTopicFacets,
  featuredWorks,
  sortByPublished,
  worksForTopic,
} from "./reader/readerWork.js";
import { readerPresentationStyle } from "./reader/readerPresentationTokens.js";
import useReaderRuntime from "./reader/useReaderRuntime.js";
import useVerseWorkWatch from "../../platform/useVerseWorkWatch.js";
import useVerseLiveStats from "../../verses/useVerseLiveStats.js";
import { notifyVerseWorkPosted } from "../../platform/verseRefresh.js";
import ReaderOverlays from "./reader/parts/ReaderOverlays.jsx";
import ReaderLayoutUnavailable from "./reader/presentation/ReaderLayoutUnavailable.jsx";
import { readerLayoutIdFromProjection } from "./reader/presentation/readerLayoutCatalog.js";
import { resolveReaderLayout } from "./reader/presentation/readerLayoutRegistry.js";
import "../../verse.css";
// The cascade order is declared HERE, once, so it can never depend on which
// root a Verse happens to mount: shared tokens + primitives first, then the
// three layout sheets. Each layout sheet is scoped to its own root class
// (`.rd-ink`, `.rd-reading-room`, `.rd-broadsheet`), so no alternative selector
// can reach canonical output.
import "../../verse-reader.css";
import "../../verse-reader-ink-archive.css";
import "../../verse-reader-reading-room.css";
import "../../verse-reader-broadsheet.css";
import "../../verse-reader-phone.css";
import "../../verse-reader-secondary-phone.css";

export default function ReaderArchiveBlock({ verseId: verseIdProp, ui = {}, data = {}, behavior = {} }) {
  const verse = useVerse();
  const manifest = useVerseManifest();
  const shellRuntime = useVerseShellRuntime();
  const verseId = verse.verseId ?? shellRuntime.verseId ?? verseIdProp ?? null;
  const verseType = shellRuntime.verseType || manifest?.verseType || data.verseType || behavior.verseType || "";
  const model = useReaderRuntime({ verseId, verseType, manifest, emitIntent: verse.emitIntent });
  const {
    runtime, works, resources, dependencies,
  } = model.server;
  const { capabilities, setupTasks } = model.semantic;
  const { nav, activeWork, pending } = model.presentation;
  const actions = model.actions;
  const [paperMode, setPaperMode] = useState(false);
  // Release 2.2.19k (owner, H2): a work posted here, or one the server says finished screening, refreshes the
  // archive; a work still being checked is re-read until it is ready.
  useVerseWorkWatch({ verseId, works: activeWork ? [...works, activeWork] : works, recheck: actions.recheckWorks,
    refresh: () => actions.load({ quiet: true }), enabled: Boolean(verseId) });
  // Refinement list 02 (owner, 22 Nov 2026): live stats in place; a reconnect or a return re-reads once, quietly.
  useVerseLiveStats({ verseId, enabled: Boolean(verseId), refreshShown: () => actions.load({ quiet: true }) });
  // A new work is confirmed when its editor closes onto it (saveDraft opens the work it published).
  const composeMode = model.presentation.compose?.mode || null;
  const lastComposeMode = useRef(composeMode);
  useEffect(() => {
    const was = lastComposeMode.current;
    lastComposeMode.current = composeMode;
    if (was === "create" && !composeMode && activeWork?.id) notifyVerseWorkPosted(verseId, activeWork.id);
  }, [activeWork?.id, composeMode, verseId]);
  const [setupOpen, setSetupOpen] = useState(false);
  const mainRef = useRef(null);

  // Applied design is presentation, not privilege: every reader of the archive
  // gets it. `recipeState.presentation` is resolved server-side and is null
  // unless this recipe instance carries an exact frozen contract binding.
  const designStyle = useMemo(
    () => readerPresentationStyle(verse?.recipeState?.presentation?.surfaces),
    [verse?.recipeState?.presentation],
  );

  // Structural layout. Resolved ABOVE the roots and BELOW the runtime, so
  // switching layouts is a creation/reload concern and never a live remount of
  // dirty runtime state. Absent ⇒ canonical; unknown ⇒ typed unavailable.
  const resolvedLayout = resolveReaderLayout(
    readerLayoutIdFromProjection(verse?.recipeState?.layoutKey),
  );

  const sortedWorks = useMemo(() => sortByPublished(works), [works]);
  const featured = useMemo(() => featuredWorks(works), [works]);
  const topics = useMemo(() => buildTopicFacets(works, model.semantic.topicPresets), [works, model.semantic.topicPresets]);
  const filteredWorks = useMemo(() => worksForTopic(sortedWorks, nav.topic), [nav.topic, sortedWorks]);
  // PS-FUNC-ANDROID-474: a file attached to a work need not be in the Verse
  // library list (a private file staged in the composer has no library
  // placement). Each missing one is read through Resource Core, which decides
  // whether this viewer may see it; a refused one simply stays absent.
  const resourceReader = useMemo(() => createVerseResourcesClient(axios), []);
  const missingResourceIds = useMemo(() => {
    const listed = new Set(resources.map((resource) => String(resource.id)));
    return [...new Set((activeWork?.resourceIds || []).map(String))].filter((id) => !listed.has(id)).slice(0, 12);
  }, [activeWork, resources]);
  const missingResourceKey = verseId && missingResourceIds.length ? `${verseId}:${missingResourceIds.join(",")}` : "";
  const [workResources, setWorkResources] = useState({ key: "", items: [] });
  useEffect(() => {
    if (!missingResourceKey) return undefined;
    let live = true;
    Promise.allSettled(missingResourceIds.map((id) => resourceReader.getResource(verseId, id))).then((results) => {
      if (!live) return;
      const items = results.map((result) => (result.status === "fulfilled" ? result.value?.resource : null))
        .filter((resource) => resource && resource.id != null && missingResourceIds.includes(String(resource.id)));
      setWorkResources({ key: missingResourceKey, items });
    });
    return () => { live = false; };
    // missingResourceKey names exactly the ids and Verse read here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingResourceKey, resourceReader]);
  const attachedResources = useMemo(() => {
    const ids = new Set((activeWork?.resourceIds || []).map(String));
    const extra = workResources.key === missingResourceKey ? workResources.items : [];
    const seen = new Set();
    return [...resources, ...extra].filter((resource) => {
      const id = String(resource.id);
      if (!ids.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [activeWork, resources, workResources, missingResourceKey]);

  const worksState = dependencies.works;
  const resourcesState = dependencies.resources;
  const archivedState = dependencies.archived;
  const worksPending = worksState === "loading";
  // Counts are only truthful once the projection they summarise has arrived.
  const countsKnown = worksState !== "loading" && worksState !== "failed";
  const referenceCountKnown = resourcesState !== "loading" && resourcesState !== "failed";

  // TWO identities. `verseTitle` is the official Verse name shown in the chrome;
  // `archiveTitle` is the archive display name shown in the body masthead and
  // edited through "Edit archive identity". They may differ, and the archive
  // name's rendered size can never exceed the Verse title's (each layout sheet
  // derives both from one ramp).
  const identity = useMemo(() => {
    const verseTitle = runtime?.identity?.verseTitle || ui.title || "Reader Archive";
    const archiveTitle = runtime?.identity?.title || ui.archiveDisplayName || verseTitle;
    const archiveDescription = runtime?.identity?.description ?? (ui.subtitle || ui.description
      || "A quiet publishing archive for written work and references.");
    // Curator identity is the exact Verse owner's active subaccount. When the
    // server has not projected one yet it stays a stable role label — it never
    // degrades into the archive's own name.
    const curator = runtime?.identity?.curator?.displayName
      ? runtime.identity.curator
      : { displayName: "Curator", avatar: runtime?.identity?.curator?.avatar || null };
    return {
      verseTitle,
      archiveTitle,
      archiveDescription,
      curator,
      curatorBio: String(curator.bio || "").trim(),
      curatorLinks: Array.isArray(curator.links) ? curator.links : [],
      curatorFavourites: (curator.favouriteWorkIds || [])
        .map((id) => works.find((work) => work.id === String(id))).filter(Boolean),
      notes: runtime?.identity?.notes || [],
    };
  }, [runtime, ui.title, ui.archiveDisplayName, ui.subtitle, ui.description, works]);

  // Only a failure that leaves the archive with no identity AND no content is
  // allowed to replace the whole surface.
  const fatal = Boolean(model.server.error) && !runtime && works.length === 0;
  const activeMutationPending = activeWork
    ? Boolean(pending[`${activeWork.id}:archive`] || pending[`${activeWork.id}:restore`] || pending[`${activeWork.id}:delete`])
    : false;

  // The SHARED Verse celebration, identical across every recipe's checklist.
  // Seed it only after the owner-facing projections have settled. Otherwise an
  // async identity load looks like a completed task and leaks owner setup copy
  // into a visitor's quiet first-run state.
  const celebrateRef = useRef(null);
  if (celebrateRef.current === null) celebrateRef.current = createVerseTaskWatcher();
  const setupCelebrationReady = capabilities.canManageWorks
    && Boolean(runtime)
    && worksState !== "loading"
    && resourcesState !== "loading";
  useEffect(() => {
    if (setupCelebrationReady) celebrateRef.current(setupTasks);
  }, [setupCelebrationReady, setupTasks]);

  const derived = useMemo(() => ({
    sortedWorks, featured, topics, filteredWorks, attachedResources,
    stats: {
      works: works.length,
      topics: topics.filter((topic) => topic.count > 0).length,
      references: resources.length,
      featured: featured.length,
    },
    countsKnown, referenceCountKnown, worksState, resourcesState, archivedState,
    worksPending, fatal, activeMutationPending,
  }), [sortedWorks, featured, topics, filteredWorks, attachedResources, works.length,
    resources.length, countsKnown, referenceCountKnown, worksState, resourcesState,
    archivedState, worksPending, fatal, activeMutationPending]);

  // The one context every shared work row reads: resolved capabilities, the
  // pending map, the curator fallback name and the existing action set. It
  // carries no role, no identifier and no transport.
  const curatorName = identity.curator.displayName;
  const workRowCtx = useMemo(() => ({
    capabilities, pending, actions, curatorName,
  }), [capabilities, pending, actions, curatorName]);

  // Authored once, mounted once, rendered by whichever root is resolved. It has
  // to be a DIRECT child of the root's `.rd` element: `ReaderDialog` makes the
  // archive inert by walking the scrim's sibling elements.
  const overlays = (
    <ReaderOverlays
      presentation={model.presentation}
      actions={actions}
      works={works}
      verseTitle={identity.verseTitle}
    />
  );

  if (!resolvedLayout.entry) {
    return <ReaderLayoutUnavailable diagnostic={resolvedLayout.diagnostic} onRetry={verse?.refreshRecipeState} />;
  }

  const Root = resolvedLayout.entry.Root;
  return (
    <Root
      server={model.server}
      semantic={model.semantic}
      presentation={model.presentation}
      actions={actions}
      derived={derived}
      identity={identity}
      workRowCtx={workRowCtx}
      paperMode={paperMode}
      setPaperMode={setPaperMode}
      setupOpen={setupOpen}
      onToggleSetupOpen={() => setSetupOpen((value) => !value)}
      resolvedDesignStyle={designStyle}
      focusRefs={{ mainRef }}
      overlays={overlays}
      layoutId={resolvedLayout.entry.id}
      ui={ui}
    />
  );
}
