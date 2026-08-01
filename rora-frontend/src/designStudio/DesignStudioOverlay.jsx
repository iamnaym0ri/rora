// Variant Layer — Design Studio DS-R3 — global overlay.
//
// The whole Studio, materialized from a validated Shape Contract and two static
// registries. It is recipe-agnostic by construction: this file names no recipe,
// no surface, no property and no preset, and it branches on capability rather
// than identity. Feed it a twenty-nine-property chat contract or a
// four-property note contract and the same component tree renders both.
//
// DS-R3 boundary: local draft only. Nothing here persists, fetches, stores,
// polls, or infers actor authority.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { ContractDrawer } from "./ContractDrawer.jsx";
import {
  ApplyReviewDialog,
  DiscardDialog,
  DraftActionBar,
} from "./DraftActionBar.jsx";
import { Inspector } from "./Inspector.jsx";
import { PresetBrowser } from "./PresetBrowser.jsx";
import { PreviewCanvas } from "./PreviewCanvas.jsx";
import { RegistryPreviewBoundary } from "./RegistryPreviewBoundary.jsx";
import { StudioHeader } from "./StudioHeader.jsx";
import { STUDIO_EVENTS, studioEvent } from "./state/designStudioEvents.js";
import {
  PRESETS_SECTION_ID,
  STUDIO_CONTRACT_STATES,
  propertyAppliesInSelectedFrame,
  selectedPresentationClass,
  targetToConcreteScope,
} from "./state/designStudioMaterializer.js";
import {
  concreteScopeKey,
} from "../../../shared/designStudio/logic/scopeSchema.mjs";
import {
  DRAFT_LABELS,
  applyCanonicalBase,
  applyPreset,
  applyResetOperation,
  applySectionReset,
  applySetOperation,
  applyUndo,
  applyRedo,
  collectIssues,
  createInitialDraftState,
  createResolutionContext,
  deviationCount,
  draftLabelState,
  isDirty,
  operationAt,
  operationOriginAtScope,
  resolveComposition,
  resolveSurface,
  sectionLocalChangeCount,
} from "./state/designStudioDraftStore.js";
import { describeTarget } from "./state/designStudioProvenance.js";

import "./designStudio.css";
import "./designStudio.responsive.css";

const VIEWPORTS = Object.freeze({
  DESKTOP: "desktop",
  TABLET: "tablet",
  PHONE: "phone",
  ZOOM: "zoom",
});

// Width alone cannot tell a 720px tablet from a desktop at 200% zoom, and it
// does not need to: what changes is how much room a persistent design-map rail
// can take. Below 768 the rail would starve the workspace, so the map moves
// behind a menu — which is exactly the 200%-zoom recomposition. At 768 and up
// the labelled rail stays visible, which is the tablet requirement.
function viewportFor(width) {
  if (width <= 599) return VIEWPORTS.PHONE;
  if (width < 768) return VIEWPORTS.ZOOM;
  if (width < 1024) return VIEWPORTS.TABLET;
  return VIEWPORTS.DESKTOP;
}

function useViewport(forced) {
  const [viewport, setViewport] = useState(() =>
    forced || viewportFor(typeof window === "undefined" ? 1440 : window.innerWidth));
  useEffect(() => {
    if (forced) {
      setViewport(forced);
      return undefined;
    }
    const onResize = () => setViewport(viewportFor(window.innerWidth));
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [forced]);
  return viewport;
}

const INSPECTOR_BOUNDS = Object.freeze({ min: 220, max: 460, initial: 308, step: 24 });

export function DesignStudioOverlay({
  contract,
  materialized,
  controlRegistry,
  previewRegistry,
  targetAuthority,
  copy,
  previewContent,
  verseName,
  compositionPreviewKey = null,
  eligibility = "test",
  onEvent = () => {},
  onClose = () => {},
  initialScene = {},
  forcedViewport = null,
  initialOverrideDocument = null,
  persistence = null,
  onSectionDemand = () => {},
}) {
  const viewport = useViewport(forcedViewport);
  const rootRef = useRef(null);
  const invokerRef = useRef(null);

  const startSection = initialScene.sectionId
    || (materialized.hasPresets ? PRESETS_SECTION_ID : materialized.sections[0]?.sectionId);
  const [sectionId, setSectionId] = useState(startSection);
  // A scene may open with a preset already expanded so evidence and browser
  // assertions start from a deterministic draft rather than a click sequence.
  const [draft, setDraft] = useState(() => {
    const empty = createInitialDraftState(contract);
    if (!initialScene.presetKey) return empty;
    return applyPreset(empty, {
      contract,
      presetKey: initialScene.presetKey,
      target: { scopeKind: "verse" },
      eligibility,
    });
  });
  const [frame, setFrame] = useState(initialScene.frame || "desktop_1440");
  const [previewState, setPreviewState] = useState(initialScene.previewState || "default");
  const [compare, setCompare] = useState(!!initialScene.compare);
  const [dialogOpen, setDialogOpen] = useState(!!initialScene.dialogOpen);
  const [phoneStage, setPhoneStage] = useState(initialScene.phoneStage || "list");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [inspectorHeight, setInspectorHeight] = useState(INSPECTOR_BOUNDS.initial);
  const [applyState, setApplyState] = useState(() => ({
    status: persistence?.initialOutcome || "idle",
    message: persistence?.initialOutcome === "replayed"
      ? "These changes were already applied safely."
      : persistence?.initialOutcome === "accepted"
        ? "Design changes applied to this Verse."
        : null,
    review: null,
  }));
  const [online, setOnline] = useState(() =>
    persistence
      ? persistence.online !== false
        && (typeof navigator === "undefined" ? true : navigator.onLine)
      : true);
  const persistenceRequest = useRef(null);
  const idempotency = useRef(null);

  const emit = useCallback((type, payload) => onEvent(studioEvent(type, payload)), [onEvent]);

  const resolution = useMemo(
    () => createResolutionContext({
      contract,
      targetAuthority,
      overrides: initialOverrideDocument,
    }),
    [contract, initialOverrideDocument, targetAuthority],
  );
  const baseDraft = useMemo(() => createInitialDraftState(contract).draft, [contract]);

  const section = materialized.sections.find((entry) => entry.sectionId === sectionId) || null;
  const isPresets = sectionId === PRESETS_SECTION_ID;

  useEffect(() => {
    if (section?.surfaceKey) onSectionDemand(section.surfaceKey);
  }, [onSectionDemand, section?.surfaceKey]);

  useEffect(() => {
    if (!persistence || typeof window === "undefined") return undefined;
    const refresh = () => setOnline(persistence.online !== false && navigator.onLine);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, [persistence]);

  useEffect(() => {
    if (!persistence) return;
    if (!online) {
      setApplyState({
        status: "offline",
        message: "You are offline. Your local preview is preserved and nothing can be applied.",
        review: null,
      });
    } else {
      setApplyState((current) => current.status === "offline"
        ? { status: "idle", message: null, review: null }
        : current);
    }
  }, [online, persistence]);

  useEffect(() => () => persistenceRequest.current?.abort(), []);

  // Target vocabulary for the selected section, phrased from real semantics.
  const targets = useMemo(() => {
    if (!section) return [];
    const sectionLabel = copy.label(section.labelKey);
    const isGlobalSurface = section.declaredScopeIds.length === 1
      && section.declaredScopeIds[0] === "verse";
    return section.targets.map((target) => {
      const described = describeTarget({
        target,
        sectionLabel,
        isGlobalSurface,
        entityLabel: target.labelText,
        groupLabel: target.labelText,
      });
      const parentGroup = target.scopeKind === "entity"
        ? targetAuthority.parentGroupFor?.(target.entityId)
        : null;
      return { ...target, ...described, parentGroup };
    });
  }, [section, copy, targetAuthority]);

  const [targetId, setTargetId] = useState(null);
  useEffect(() => {
    if (targets.length === 0) return;
    if (!targets.some((target) => target.id === targetId)) {
      setTargetId(initialScene.targetId && targets.some((t) => t.id === initialScene.targetId)
        ? initialScene.targetId
        : targets[0].id);
    }
  }, [targets, targetId, initialScene.targetId]);
  const selectedTarget = targets.find((target) => target.id === targetId) || targets[0] || null;

  const issues = useMemo(
    () => collectIssues({ resolution, draft: draft.draft, sections: materialized.sections }),
    [resolution, draft.draft, materialized.sections],
  );
  const labelState = draftLabelState(draft);
  const presetDescriptor = materialized.presets
    .find((preset) => preset.presetKey === draft.presetKey) || null;
  const presetLabel = presetDescriptor ? copy.label(presetDescriptor.labelKey) : "";
  const dirty = isDirty(draft);

  const classifyPersistenceFailure = useCallback((error) => {
    const code = error?.response?.data?.code
      || (!online || error?.code === "ERR_NETWORK" ? "offline" : "error");
    const messages = {
      stale_revision:
        "This Verse’s design changed elsewhere. Reload the latest design before applying these preview changes.",
      invalid_target: "A selected target is no longer available. Your local preview is preserved.",
      invalid_resource: "A selected Resource is no longer authorized. Your local preview is preserved.",
      rate_limited: "Too many review requests. Wait a moment, then try again.",
      dependency_unavailable: "Design Studio is temporarily unavailable. Your local preview is preserved.",
      offline: "You are offline. Your local preview is preserved and nothing was applied.",
      stale_binding: "The design contract changed. Close and reopen Design Studio.",
      idempotency_conflict: "This Apply retry no longer matches the reviewed changes.",
      error: "The server could not review these changes. Your local preview is preserved.",
    };
    return {
      status: code === "stale_revision"
        ? "conflict"
        : ["invalid_target", "invalid_resource"].includes(code)
          ? "blocked"
          : ["rate_limited", "dependency_unavailable", "offline"].includes(code)
            ? code
            : "error",
      message: messages[code] || messages.error,
      review: null,
    };
  }, [online]);

  const reviewChanges = useCallback(async () => {
    if (
      !persistence
      || !dirty
      || issues.total > 0
      || issues.indeterminate > 0
      || !online
    ) {
      if (!online) {
        setApplyState({
          status: "offline",
          message: "You are offline. Your local preview is preserved and nothing was applied.",
          review: null,
        });
      }
      return;
    }
    persistenceRequest.current?.abort();
    const controller = new AbortController();
    persistenceRequest.current = controller;
    setApplyState({ status: "reviewing", message: "Reviewing changes with the server…", review: null });
    try {
      const review = await persistence.dryRun({
        operations: draft.operations,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (review?.status !== "ready" || review?.blocking) {
        setApplyState({
          status: "blocked",
          message: "The server found a blocking validation issue. Nothing was applied.",
          review: null,
        });
        return;
      }
      setApplyState({
        status: "ready",
        message: "Server review passed. Confirm to create one new design revision.",
        review,
      });
    } catch (error) {
      if (!controller.signal.aborted) setApplyState(classifyPersistenceFailure(error));
    }
  }, [classifyPersistenceFailure, dirty, draft.operations, issues, online, persistence]);

  const confirmApply = useCallback(async () => {
    if (!persistence || applyState.status !== "ready") return;
    const signature = JSON.stringify({
      revision: persistence.revision,
      operations: draft.operations,
    });
    if (idempotency.current?.signature !== signature) {
      const key = globalThis.crypto?.randomUUID?.();
      if (!key) {
        setApplyState({
          status: "dependency_unavailable",
          message: "This browser cannot create a safe Apply key. Nothing was applied.",
          review: null,
        });
        return;
      }
      idempotency.current = { signature, key };
    }
    persistenceRequest.current?.abort();
    const controller = new AbortController();
    persistenceRequest.current = controller;
    setApplyState({ status: "applying", message: "Applying one design revision…", review: null });
    try {
      const result = await persistence.apply({
        operations: draft.operations,
        idempotencyKey: idempotency.current.key,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const status = result?.replayed ? "replayed" : "accepted";
      setApplyState({
        status,
        message: result?.replayed
          ? "These changes were already applied safely."
          : "Design changes applied to this Verse.",
        review: null,
      });
      setDraft(createInitialDraftState(contract));
      persistence.onApplied?.(result);
    } catch (error) {
      if (!controller.signal.aborted) setApplyState(classifyPersistenceFailure(error));
    }
  }, [
    applyState.status,
    classifyPersistenceFailure,
    contract,
    draft.operations,
    persistence,
  ]);

  const sectionChangeCounts = useMemo(() => {
    const counts = {};
    for (const entry of materialized.sections) {
      counts[entry.sectionId] = sectionLocalChangeCount(draft, entry);
    }
    return counts;
  }, [draft, materialized.sections]);

  const resolved = useMemo(() => {
    if (!section || !selectedTarget) return null;
    return resolveSurface({
      resolution,
      draft: draft.draft,
      target: selectedTarget,
      surfaceKey: section.surfaceKey,
    });
  }, [resolution, draft.draft, section, selectedTarget]);

  const composition = useMemo(
    () => resolveComposition({ resolution, draft: draft.draft }),
    [resolution, draft.draft],
  );
  const baseComposition = useMemo(
    () => resolveComposition({ resolution, draft: baseDraft }),
    [resolution, baseDraft],
  );

  // ── Transitions ───────────────────────────────────────────────────────────

  const onSet = useCallback((property, value, options = {}) => {
    emit(STUDIO_EVENTS.OPERATION_SET_REQUESTED, {
      propertyKey: property.propertyKey,
      surfaceKey: property.surfaceKey,
      targetId: selectedTarget?.id,
    });
    setDraft((current) => applySetOperation(current, {
      contract,
      property,
      definition: controlRegistry.get(property.controlKey),
      target: selectedTarget,
      value,
      eligibility,
      gestureKey: options.gestureKey || null,
    }));
  }, [contract, controlRegistry, selectedTarget, eligibility, emit]);

  const onReset = useCallback((property) => {
    emit(STUDIO_EVENTS.OPERATION_DELETE_REQUESTED, {
      propertyKey: property.propertyKey,
      surfaceKey: property.surfaceKey,
      targetId: selectedTarget?.id,
    });
    setDraft((current) => applyResetOperation(current, {
      contract,
      property,
      target: selectedTarget,
    }));
  }, [contract, selectedTarget, emit]);

  const onResetSection = useCallback(() => {
    if (!section) return;
    emit(STUDIO_EVENTS.SECTION_RESET_REQUESTED, { sectionId: section.sectionId });
    setDraft((current) => applySectionReset(current, { contract, section }));
  }, [contract, section, emit]);

  const onSelectPreset = useCallback((presetKey) => {
    emit(STUDIO_EVENTS.PRESET_SELECTED, { presetKey });
    setDraft((current) => applyPreset(current, {
      contract,
      presetKey,
      target: { scopeKind: "verse" },
      eligibility,
    }));
  }, [contract, eligibility, emit]);

  const onSelectBase = useCallback(() => {
    emit(STUDIO_EVENTS.PRESET_BASE_SELECTED, {});
    setDraft((current) => applyCanonicalBase(current, { contract }));
  }, [contract, emit]);

  const undo = useCallback(() => {
    emit(STUDIO_EVENTS.HISTORY_UNDO_REQUESTED, {});
    setDraft((current) => applyUndo(current, { contract }));
  }, [contract, emit]);

  const redo = useCallback(() => {
    emit(STUDIO_EVENTS.HISTORY_REDO_REQUESTED, {});
    setDraft((current) => applyRedo(current, { contract }));
  }, [contract, emit]);

  const requestClose = useCallback(() => {
    emit(STUDIO_EVENTS.CLOSE_REQUESTED, { dirty });
    if (dirty) {
      setDialogOpen(true);
      return;
    }
    emit(STUDIO_EVENTS.CLOSED, {});
    onClose();
  }, [dirty, emit, onClose]);

  const confirmDiscard = useCallback(() => {
    emit(STUDIO_EVENTS.DRAFT_DISCARD_CONFIRMED, {});
    setDraft((current) => applyCanonicalBase(current, { contract }));
    setDialogOpen(false);
    emit(STUDIO_EVENTS.CLOSED, {});
    onClose();
  }, [contract, emit, onClose]);

  const keepEditing = useCallback(() => {
    emit(STUDIO_EVENTS.DRAFT_KEEP_EDITING, {});
    setDialogOpen(false);
  }, [emit]);

  // ── Focus and keyboard ownership ──────────────────────────────────────────

  useEffect(() => {
    invokerRef.current = typeof document === "undefined" ? null : document.activeElement;
    const root = rootRef.current;
    const current = root?.querySelector('[aria-current="true"]')
      || root?.querySelector("button[data-section]");
    current?.focus();
    return () => {
      // Close restores the exact element that opened the Studio.
      const invoker = invokerRef.current;
      if (invoker && typeof invoker.focus === "function" && invoker.isConnected) invoker.focus();
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const onKeyDown = (event) => {
      if (dialogOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
        return;
      }
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...root.querySelectorAll(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
      )].filter((node) => node.offsetParent !== null || node === document.activeElement);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    root.addEventListener("keydown", onKeyDown);
    return () => root.removeEventListener("keydown", onKeyDown);
  }, [dialogOpen, requestClose, undo, redo]);

  // ── Render helpers ────────────────────────────────────────────────────────

  const previewDefinition = useMemo(() => {
    const key = isPresets ? compositionPreviewKey : section?.previewKey;
    if (!key) return null;
    try {
      return previewRegistry.get(key);
    } catch {
      return null;
    }
  }, [isPresets, compositionPreviewKey, section, previewRegistry]);

  // A preview only offers the frames and states it declares, so a selection
  // carried over from another surface is clamped rather than left dangling with
  // nothing highlighted.
  useEffect(() => {
    if (!previewDefinition) return;
    if (!previewDefinition.supportedFrames.includes(frame)) {
      setFrame(previewDefinition.supportedFrames[0]);
    }
    if (!previewDefinition.supportedStates.includes(previewState)) {
      setPreviewState(previewDefinition.supportedStates.includes("default")
        ? "default"
        : previewDefinition.supportedStates[0]);
    }
  }, [previewDefinition, frame, previewState]);

  const previewKey = isPresets ? compositionPreviewKey : section?.previewKey;
  const previewSurfaceKey = isPresets
    ? materialized.sections[0]?.surfaceKey
    : section?.surfaceKey;

  // A preview must show what the frame it is rendering would ACTUALLY show. A
  // value the contract says does not apply to this presentation class is
  // withheld from the specimen entirely, so the preview cannot promise an
  // effect the real renderer will never produce.
  const applyFrameFilter = useCallback((surfaces) => {
    if (!materialized.responsiveClasses) return surfaces;
    const filtered = {};
    for (const [surfaceKey, values] of Object.entries(surfaces || {})) {
      filtered[surfaceKey] = Object.fromEntries(
        Object.entries(values || {}).filter(([propertyKey]) =>
          propertyAppliesInSelectedFrame(contract, { surfaceKey, propertyKey }, frame)),
      );
    }
    return filtered;
  }, [contract, frame, materialized.responsiveClasses]);

  const canvasViewModel = useMemo(() => ({
    surfaces: applyFrameFilter(isPresets || !section
      ? composition
      : {
        ...composition,
        [section.surfaceKey]: Object.fromEntries(
          Object.entries(resolved?.properties || {}).map(([key, entry]) => [key, entry.value]),
        ),
      }),
    content: previewContent,
    state: previewState,
    frame,
  }), [applyFrameFilter, composition, resolved, section, isPresets, previewContent, previewState, frame]);

  const baseViewModel = useMemo(() => ({
    surfaces: applyFrameFilter(baseComposition),
    content: previewContent,
    state: previewState,
    frame,
  }), [applyFrameFilter, baseComposition, previewContent, previewState, frame]);

  const Thumbnail = useCallback(({ surfaces }) => (
    <RegistryPreviewBoundary
      previewKey={compositionPreviewKey}
      previewRegistry={previewRegistry}
      recipeKey={materialized.recipeKey}
      surfaceKey={previewSurfaceKey}
      contract={contract}
      viewModel={{ surfaces, content: previewContent, state: "default", frame: "phone_320" }}
    />
  ), [compositionPreviewKey, previewRegistry, materialized.recipeKey, previewSurfaceKey, contract, previewContent]);

  const surfacesForPreset = useCallback((presetKey) => {
    const expanded = applyPreset(createInitialDraftState(contract), {
      contract,
      presetKey,
      target: { scopeKind: "verse" },
      eligibility,
    });
    return resolveComposition({ resolution, draft: expanded.draft });
  }, [contract, eligibility, resolution]);

  const draftLabelText = labelState === DRAFT_LABELS.CLEAN
    ? "Recipe default"
    : labelState === DRAFT_LABELS.CUSTOM
      ? "Custom"
      : labelState === DRAFT_LABELS.PRESET_MODIFIED
        ? `${presetLabel} · modified`
        : presetLabel;

  const sectionLabel = section ? copy.label(section.labelKey) : "Presets";

  // Contract-driven responsive applicability. Nothing here is recipe-specific:
  // the class vocabulary, the frame→class mapping and the per-property class
  // list all come from the validated contract, so a recipe that declares no
  // region behaves exactly as it did before.
  const presentationClassKey = useMemo(
    () => selectedPresentationClass(contract, frame),
    [contract, frame],
  );
  const frameApplies = useMemo(
    () => (materialized.responsiveClasses
      ? (property) => propertyAppliesInSelectedFrame(contract, property, frame)
      : null),
    [contract, frame, materialized.responsiveClasses],
  );
  const frameLabel = presentationClassKey ? copy.label(`class.${presentationClassKey}`) : null;

  const header = (
    <StudioHeader
      verseName={verseName}
      recipeLabel={copy.label(materialized.recipeLabelKey)}
      labelState={labelState}
      presetLabel={presetLabel}
      issueCount={issues.total}
      canUndo={draft.history.length > 0}
      canRedo={draft.future.length > 0}
      onUndo={undo}
      onRedo={redo}
      compare={compare}
      onToggleCompare={() => {
        emit(STUDIO_EVENTS.COMPARE_TOGGLED, { compare: !compare });
        setCompare(!compare);
      }}
      onClose={requestClose}
      showMenu={viewport === VIEWPORTS.ZOOM}
      onToggleMenu={() => setDrawerOpen((open) => !open)}
      compact={viewport === VIEWPORTS.PHONE}
      headingId="st-heading"
    />
  );

  const canvas = previewKey ? (
    <PreviewCanvas
      previewKey={previewKey}
      previewDefinition={previewDefinition}
      previewRegistry={previewRegistry}
      contract={contract}
      recipeKey={materialized.recipeKey}
      surfaceKey={previewSurfaceKey}
      frame={frame}
      state={previewState}
      onFrameChange={(next) => {
        emit(STUDIO_EVENTS.PREVIEW_FRAME_CHANGED, { frame: next });
        setFrame(next);
      }}
      onStateChange={(next) => {
        emit(STUDIO_EVENTS.PREVIEW_STATE_CHANGED, { state: next });
        setPreviewState(next);
      }}
      compare={compare}
      viewModel={canvasViewModel}
      baseViewModel={baseViewModel}
      draftLabel={draftLabelText}
      targetLabel={!isPresets && selectedTarget ? selectedTarget.label : null}
      phone={viewport === VIEWPORTS.PHONE}
      truthLabel={persistence
        ? "AUTHORIZED PREVIEW · LOCAL UNTIL APPLIED"
        : "FIXTURE PREVIEW · LOCAL ONLY · NOTHING IS SAVED"}
    />
  ) : null;

  const inspector = isPresets ? (
    <PresetBrowser
      presets={materialized.presets}
      copy={copy}
      Thumbnail={Thumbnail}
      baseSurfaces={baseComposition}
      surfacesForPreset={surfacesForPreset}
      selectedPresetKey={draft.presetKey}
      modified={deviationCount(draft) > 0}
      onSelectPreset={onSelectPreset}
      onSelectBase={onSelectBase}
      isClean={!dirty}
    />
  ) : section && selectedTarget ? (
    <Inspector
      section={section}
      sectionLabel={sectionLabel}
      copy={copy}
      controlRegistry={controlRegistry}
      targets={targets}
      selectedTargetId={selectedTarget.id}
      onTargetChange={(next) => {
        emit(STUDIO_EVENTS.TARGET_CHANGED, { targetId: next });
        setTargetId(next);
      }}
      targetConsequence={selectedTarget.consequence}
      resolvedProperties={resolved?.properties || {}}
      operationFor={(property) => operationAt(draft, {
        surfaceKey: property.surfaceKey,
        propertyKey: property.propertyKey,
        target: selectedTarget,
      })}
      effectiveOriginFor={(property) => operationOriginAtScope(
        draft,
        resolved?.properties?.[property.propertyKey]?.scope,
        property.propertyKey,
      )}
      effectiveIsEditingScopeFor={(property) => {
        const effective = resolved?.properties?.[property.propertyKey]?.scope;
        if (!effective) return false;
        const editing = targetToConcreteScope(selectedTarget);
        return concreteScopeKey(effective) === concreteScopeKey(editing);
      }}
      presetLabel={presetLabel}
      targetLabels={{
        groupKindLabel: selectedTarget.groupKind || "room",
        groupLabel: selectedTarget.labelText || "",
        entityKindLabel: selectedTarget.entityKind || "channel",
      }}
      onSet={onSet}
      onReset={onReset}
      onResetSection={onResetSection}
      hasLocalChanges={(sectionChangeCounts[section.sectionId] || 0) > 0}
      selectedTarget={selectedTarget}
      frameApplies={frameApplies}
      frameLabel={frameLabel}
    />
  ) : null;

  const actionBar = (
    <DraftActionBar
      dirty={dirty}
      issueCount={issues.total}
      indeterminateCount={issues.indeterminate}
      compact={viewport === VIEWPORTS.PHONE}
      onDiscard={() => {
        emit(STUDIO_EVENTS.DRAFT_DISCARD_REQUESTED, {});
        setDialogOpen(true);
      }}
      persistence={persistence ? { ...persistence, online } : null}
      applyStatus={applyState.status}
      applyMessage={applyState.message}
      onReview={reviewChanges}
      onReload={persistence?.reload}
    />
  );

  const applyReviewDialog = applyState.status === "ready" && applyState.review ? (
    <ApplyReviewDialog
      review={applyState.review}
      onCancel={() => setApplyState({
        status: "idle",
        message: "Review cancelled. Your preview remains local.",
        review: null,
      })}
      onConfirm={confirmApply}
    />
  ) : null;

  const drawer = (
    <ContractDrawer
      materialized={materialized}
      copy={copy}
      selectedSectionId={sectionId}
      onSelectSection={(next) => {
        emit(STUDIO_EVENTS.SECTION_SELECTED, { sectionId: next });
        setSectionId(next);
        if (viewport === VIEWPORTS.PHONE) setPhoneStage("edit");
        if (viewport === VIEWPORTS.ZOOM) setDrawerOpen(false);
      }}
      issues={issues}
      sectionChangeCounts={sectionChangeCounts}
      presetDirty={!!draft.presetKey}
      rail={viewport === VIEWPORTS.TABLET && !railCollapsed ? false : viewport === VIEWPORTS.TABLET}
      overlayOpen={viewport === VIEWPORTS.ZOOM ? drawerOpen : null}
      onToggleRail={viewport === VIEWPORTS.DESKTOP
        ? () => setRailCollapsed((value) => !value)
        : undefined}
    />
  );

  const onDividerKeyDown = (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    setInspectorHeight((height) => {
      const next = event.key === "ArrowUp"
        ? height + INSPECTOR_BOUNDS.step
        : height - INSPECTOR_BOUNDS.step;
      return Math.min(INSPECTOR_BOUNDS.max, Math.max(INSPECTOR_BOUNDS.min, next));
    });
  };

  if (materialized.state === STUDIO_CONTRACT_STATES.EMPTY) {
    return (
      <div className="st" ref={rootRef} data-studio-root>
        {header}
        <div className="st-body">
          <div className="st-canvasmsg full">
            <div className="g" aria-hidden="true">◫</div>
            <h2>This recipe does not offer visual editing after creation.</h2>
            <p>Nothing is missing — the contract simply declares no post-creation properties.</p>
          </div>
        </div>
        {actionBar}
        {applyReviewDialog}
      </div>
    );
  }

  if (viewport === VIEWPORTS.PHONE) {
    return (
      <div className="st st--phone" ref={rootRef} data-studio-root data-viewport="phone">
        {header}
        {phoneStage === "list" ? drawer : (
          <>
            <div className="st-pbackrow">
              <button
                type="button"
                className="st-pback"
                onClick={() => setPhoneStage("list")}
              >
                ‹ ALL SECTIONS
              </button>
              <b>{sectionLabel}</b>
            </div>
            {canvas}
            {inspector}
          </>
        )}
        {actionBar}
        {applyReviewDialog}
        {dialogOpen && <DiscardDialog onKeep={keepEditing} onDiscard={confirmDiscard} />}
      </div>
    );
  }

  return (
    <div
      className={`st${viewport === VIEWPORTS.ZOOM ? " st--zoom" : ""}${
        viewport === VIEWPORTS.TABLET ? " st--tablet" : ""}${railCollapsed ? " st--rail" : ""}`}
      ref={rootRef}
      data-studio-root
      data-viewport={viewport}
    >
      {header}
      <div className="st-body">
        {drawer}
        <div className="st-work">
          {canvas}
          {!isPresets && (
            <div
              className="st-div"
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize inspector"
              aria-valuenow={inspectorHeight}
              aria-valuemin={INSPECTOR_BOUNDS.min}
              aria-valuemax={INSPECTOR_BOUNDS.max}
              tabIndex={0}
              onKeyDown={onDividerKeyDown}
              onDoubleClick={() => setInspectorHeight(INSPECTOR_BOUNDS.initial)}
            />
          )}
          <div
            className="st-insp-shell"
            style={isPresets ? undefined : { height: `${inspectorHeight}px` }}
          >
            {inspector}
          </div>
          {actionBar}
        </div>
      </div>
      {dialogOpen && <DiscardDialog onKeep={keepEditing} onDiscard={confirmDiscard} />}
      {applyReviewDialog}
    </div>
  );
}
