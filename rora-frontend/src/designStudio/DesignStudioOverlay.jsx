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

import {
  DesignMapRail,
  DesignMapSheet,
  SurfaceMenuBar,
} from "./DesignMap.jsx";
import {
  ApplyReviewDialog,
  DiscardDialog,
  DraftActionBar,
} from "./DraftActionBar.jsx";
import { Inspector } from "./Inspector.jsx";
import { PresetBrowser } from "./PresetBrowser.jsx";
import { PreviewStage } from "./PreviewStage.jsx";
import { RegistryPreviewBoundary } from "./RegistryPreviewBoundary.jsx";
import { StudioHeader, StudioHistoryControls } from "./StudioHeader.jsx";
import { StudioGlyphTile } from "./StudioIcons.jsx";
import {
  STUDIO_MODES,
  StudioBody,
  StudioBoot,
  StudioPlate,
  useStudioPlate,
} from "./StudioPlate.jsx";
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
} from "./core/logic/scopeSchema.mjs";
import {
  nextDesignIssue,
} from "./core/logic/designIssues.mjs";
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
import {
  idleTargetAuthorityState,
  surfaceRequiresTargetAuthority,
} from "./runtime/targetAuthorityDemand.mjs";

import "./designStudio.css";

// The inspector is a full-height column, never a keyboard-resizable bottom
// sliver, so its width is allocated by the composition rather than dragged.
const SPLIT_INSPECTOR = Object.freeze({ min: 268, max: 330, ratio: 0.44 });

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
  closeRequestRef,
  initialScene = {},
  forcedMode = null,
  initialOverrideDocument = null,
  persistence = null,
  targetAuthorityStates = {},
  onSectionDemand = () => {},
  onTargetRetry = () => {},
}) {
  const { plateRef, composition: plate } = useStudioPlate({ forcedMode });
  const mode = plate.mode;
  const isWide = mode === STUDIO_MODES.WIDE;
  const isFlow = mode === STUDIO_MODES.FLOW;
  const rootRef = plateRef;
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
  const [zoom, setZoom] = useState("fit");
  // The flow composition owns one pane at a time; `sheetOpen` is the design map.
  const [task, setTask] = useState(initialScene.task || "preview");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [peekPresetKey, setPeekPresetKey] = useState(undefined);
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
  const requiresTargetAuthority = surfaceRequiresTargetAuthority(section);
  const targetAuthorityState = requiresTargetAuthority
    ? targetAuthorityStates[section?.surfaceKey] || idleTargetAuthorityState()
    : null;

  useEffect(() => {
    if (section?.surfaceKey && requiresTargetAuthority) onSectionDemand(section.surfaceKey);
  }, [onSectionDemand, requiresTargetAuthority, section?.surfaceKey]);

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
    const remoteTargetsUnavailable = targetAuthorityState?.status === "empty"
      || targetAuthorityState?.status === "unavailable";
    return section.targets
      .filter((target) => !remoteTargetsUnavailable
        || (target.scopeKind !== "group" && target.scopeKind !== "entity"))
      .map((target) => {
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
  }, [section, copy, targetAuthority, targetAuthorityState?.status]);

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

  // ── Issue navigation ──────────────────────────────────────────────────────
  // Selecting the summary, or cycling with the issue control, moves the Studio
  // to the surface that owns the problem and hands focus to its card. Nothing
  // is edited by navigating.
  const [focusIssueId, setFocusIssueId] = useState(null);

  // The contract is the only thing that knows what a coordinate is called and
  // which surface owns it. The generic shell resolves it once, here, and the
  // issue copy is handed the result rather than constructing any key itself.
  const resolveCoordinate = useCallback((coordinate) => {
    if (!coordinate) return null;
    const owner = materialized.sections
      .find((entry) => entry.surfaceKey === coordinate.surfaceKey) || null;
    const property = owner?.properties
      .find((entry) => entry.propertyKey === coordinate.propertyKey) || null;
    if (!owner || !property) return null;
    return {
      label: copy.label(property.labelKey),
      surfaceLabel: copy.label(owner.labelKey),
      sectionId: owner.sectionId,
    };
  }, [materialized.sections, copy]);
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
    // The reviewed change list is carried into APPLYING so the dialog can stay
    // on screen and show progress instead of disappearing at the moment of
    // commit — which is exactly when a person most wants to see what happened.
    setApplyState((current) => ({
      status: "applying",
      message: "Applying one design revision…",
      review: current.review,
    }));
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

  // The value a bed ACTUALLY resolves to right now, so a repair suggestion is
  // computed against the same colour the resolver judged — never a cached or
  // eyeballed one.
  const effectiveValueAt = useCallback((coordinate) => {
    if (!coordinate) return undefined;
    return composition?.[coordinate.surfaceKey]?.[coordinate.propertyKey];
  }, [composition]);

  // Moving to an issue changes only which surface is on screen and where focus
  // lands. It never edits, resets, or reorders anything.
  const goToIssue = useCallback((issue) => {
    if (!issue) return;
    const sectionId = issues.sectionIdForSurface(issue.surfaceKey);
    if (sectionId) setSectionId(sectionId);
    setFocusIssueId(issue.issueId);
    if (isFlow) setTask("edit");
  }, [issues, isFlow]);

  const goToCoordinate = useCallback((coordinate) => {
    const owner = resolveCoordinate(coordinate);
    if (!owner) return;
    setSectionId(owner.sectionId);
    setFocusIssueId(null);
    if (isFlow) setTask("edit");
  }, [resolveCoordinate, isFlow]);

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

  // The Verse host owns native Back/backdrop dismissal; all of those paths
  // use the same dirty guard as the Studio's Close control.
  useEffect(() => {
    if (!closeRequestRef) return undefined;
    const dismiss = () => {
      if (dialogOpen) keepEditing();
      else if (sheetOpen) setSheetOpen(false);
      else if (applyState.review) setApplyState(current => ({ ...current, review: null }));
      else requestClose();
    };
    closeRequestRef.current = dismiss;
    return () => { if (closeRequestRef.current === dismiss) closeRequestRef.current = null; };
  }, [closeRequestRef, dialogOpen, sheetOpen, applyState.review, keepEditing, requestClose]);

  // ── Focus and keyboard ownership ──────────────────────────────────────────

  useEffect(() => {
    invokerRef.current = typeof document === "undefined" ? null : document.activeElement;
    return () => {
      // Close restores the exact element that opened the Studio.
      const invoker = invokerRef.current;
      if (invoker && typeof invoker.focus === "function" && invoker.isConnected) invoker.focus();
    };
  }, []);

  // Initial focus waits for the first measurement, because the composition — and
  // therefore whether a design-map rail exists at all — is not known until the
  // plate has been measured. It lands once, on the current design-map item or
  // the surface-menu button, and never steals focus again on a later resize.
  const focusPlaced = useRef(false);
  useEffect(() => {
    if (focusPlaced.current || !plate.measured) return;
    const root = rootRef.current;
    const target = root?.querySelector('button[data-section][aria-current="true"]')
      || root?.querySelector("button[data-section]")
      || root?.querySelector("[data-design-map-trigger]");
    if (!target) return;
    focusPlaced.current = true;
    target.focus();
  }, [plate.measured, rootRef]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const onKeyDown = (event) => {
      // Escape hierarchy: popover → sheet/dialog → Studio close. The inner
      // layers stop propagation themselves; these guards are the belt to that
      // brace, so a stray Escape can never close the Studio out from under one.
      if (dialogOpen || sheetOpen) return;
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
  }, [dialogOpen, sheetOpen, requestClose, undo, redo]);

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

  // Each frame is annotated with the presentation class it belongs to, so the
  // frame popover states up front which coordinates a frame can actually apply.
  const classOfFrame = useMemo(
    () => (materialized.responsiveClasses
      ? (frameKey) => {
        const classKey = selectedPresentationClass(contract, frameKey);
        return classKey ? copy.label(`class.${classKey}`) : undefined;
      }
      : null),
    [contract, copy, materialized.responsiveClasses],
  );

  const toggleCompare = useCallback(() => {
    emit(STUDIO_EVENTS.COMPARE_TOGGLED, { compare: !compare });
    setCompare(!compare);
  }, [compare, emit]);

  const chooseSection = useCallback((nextSectionId) => {
    emit(STUDIO_EVENTS.SECTION_SELECTED, { sectionId: nextSectionId });
    setSectionId(nextSectionId);
    setSheetOpen(false);
    setPeekPresetKey(undefined);
    if (isFlow) setTask(nextSectionId === PRESETS_SECTION_ID ? "edit" : "preview");
  }, [emit, isFlow]);

  // Hovering or arrowing a preset row peeks it into the live specimen without
  // creating a draft event. `undefined` means "no peek"; `null` peeks the base.
  const peekSurfaces = useMemo(() => {
    if (peekPresetKey === undefined) return null;
    if (peekPresetKey === null) return baseComposition;
    return surfacesForPreset(peekPresetKey);
  }, [peekPresetKey, baseComposition, surfacesForPreset]);

  const peekViewModel = useMemo(() => (peekSurfaces
    ? {
      surfaces: applyFrameFilter(peekSurfaces),
      content: previewContent,
      state: previewState,
      frame,
    }
    : null), [applyFrameFilter, peekSurfaces, previewContent, previewState, frame]);

  // While a peek is on screen the specimen is NOT the draft, so the plinth may
  // not label it with the draft's name. It says what it is actually showing.
  const peekLabel = useMemo(() => {
    if (peekPresetKey === undefined) return null;
    if (peekPresetKey === null) return "Recipe default · preview";
    const preset = materialized.presets.find((entry) => entry.presetKey === peekPresetKey);
    return preset ? `${copy.label(preset.labelKey)} · preview` : null;
  }, [peekPresetKey, materialized.presets, copy]);

  const mapProps = {
    materialized,
    copy,
    selectedSectionId: sectionId,
    onSelectSection: chooseSection,
    issues,
    sectionChangeCounts,
    presetDirty: !!draft.presetKey,
  };

  const historyControls = (
    <StudioHistoryControls
      canUndo={draft.history.length > 0}
      canRedo={draft.future.length > 0}
      onUndo={undo}
      onRedo={redo}
      compare={compare}
      onToggleCompare={toggleCompare}
    />
  );

  const header = (
    <StudioHeader
      headingId="dsx-title"
      verseName={verseName}
      recipeLabel={copy.label(materialized.recipeLabelKey)}
      labelState={labelState}
      presetLabel={presetLabel}
      issueCount={issues.total}
      onClose={requestClose}
      mode={mode}
      onOpenMap={isWide ? null : () => setSheetOpen(true)}
      sheetOpen={sheetOpen}
      // On a flow plate the history controls move into the context row so Close
      // is never crowded out of the header.
      history={isFlow ? null : historyControls}
    />
  );

  const surfaceMenu = (
    <SurfaceMenuBar
      label={sectionLabel}
      meta={isPresets
        ? String(materialized.presets.length)
        : section?.propertyCount === 1 ? "1 VALUE" : `${section?.propertyCount || 0} VALUES`}
      issueCount={issues.total}
      onOpen={() => setSheetOpen(true)}
      trailing={isFlow ? historyControls : null}
    />
  );

  const stage = previewKey ? (
    <PreviewStage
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
      classOfFrame={classOfFrame}
      compare={compare}
      zoom={zoom}
      onZoomChange={setZoom}
      viewModel={peekViewModel || canvasViewModel}
      baseViewModel={baseViewModel}
      draftLabel={peekLabel || draftLabelText}
      specimenLabel={isPresets ? "Whole composition · specimen" : `${sectionLabel} · specimen`}
      scopeLabel={isPresets
        ? "Entire Verse"
        : targetAuthorityState?.status === "unavailable"
          ? `${selectedTarget?.label || "Entire Verse"} (authority unavailable)`
          : selectedTarget?.label || null}
      short={plate.short}
      truthLabel={persistence
        ? "Preview · not applied"
        : "Preview · not saved"}
    />
  ) : null;

  const inspectorBody = isPresets ? (
    <PresetBrowser
      presets={materialized.presets}
      copy={copy}
      baseSurfaces={baseComposition}
      surfacesForPreset={surfacesForPreset}
      selectedPresetKey={draft.presetKey}
      modified={deviationCount(draft) > 0}
      onSelectPreset={(key) => { setPeekPresetKey(undefined); onSelectPreset(key); }}
      onSelectBase={() => { setPeekPresetKey(undefined); onSelectBase(); }}
      onPeek={setPeekPresetKey}
      isClean={!dirty}
    />
  ) : section ? (
    <Inspector
      section={section}
      sectionLabel={sectionLabel}
      copy={copy}
      controlRegistry={controlRegistry}
      targets={targets}
      selectedTargetId={selectedTarget?.id || ""}
      onTargetChange={(next) => {
        emit(STUDIO_EVENTS.TARGET_CHANGED, { targetId: next });
        setTargetId(next);
      }}
      targetConsequence={selectedTarget?.consequence || ""}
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
      targetLabels={selectedTarget ? {
        groupKindLabel: selectedTarget.groupKind || "room",
        groupLabel: selectedTarget.labelText || "",
        entityKindLabel: selectedTarget.entityKind || "channel",
      } : {}}
      onSet={onSet}
      onReset={onReset}
      onResetSection={onResetSection}
      hasLocalChanges={(sectionChangeCounts[section.sectionId] || 0) > 0}
      localChangeCount={sectionChangeCounts[section.sectionId] || 0}
      selectedTarget={selectedTarget}
      targetAuthorityState={targetAuthorityState}
      requiresTargetAuthority={requiresTargetAuthority}
      onRetryTargets={() => onTargetRetry(section.surfaceKey)}
      frameApplies={frameApplies}
      frameLabel={frameLabel}
      issues={issues.issues}
      resolveCoordinate={resolveCoordinate}
      effectiveValueAt={effectiveValueAt}
      focusIssueId={focusIssueId}
      onGoToCoordinate={goToCoordinate}
    />
  ) : null;

  const inspectorWidth = mode === STUDIO_MODES.SPLIT
    ? Math.round(Math.min(
      SPLIT_INSPECTOR.max,
      Math.max(SPLIT_INSPECTOR.min, plate.width * SPLIT_INSPECTOR.ratio),
    ))
    : undefined;

  const inspectorColumn = (
    <aside
      className="dsx-insp"
      aria-label={isPresets ? "Presets" : `${sectionLabel} properties`}
      data-landmark="region: inspector"
      style={inspectorWidth ? { width: inspectorWidth } : undefined}
    >
      {inspectorBody}
    </aside>
  );

  const tabs = isFlow ? (
    <div className="dsx-tabs" role="tablist" aria-label="Studio task">
      <button
        type="button"
        role="tab"
        aria-selected={task === "preview"}
        onClick={() => setTask("preview")}
      >
        Preview
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={task === "edit"}
        onClick={() => setTask("edit")}
      >
        {isPresets ? "Presets" : "Edit"}
        {issues.total > 0 && <span className="dsx-warn" aria-hidden="true">!</span>}
      </button>
    </div>
  ) : null;

  const actionBar = (
    <DraftActionBar
      dirty={dirty}
      issueCount={issues.total}
      indeterminateCount={issues.indeterminate}
      localChangeCount={draft.operations.length}
      draftLabel={draftLabelText}
      compact={isFlow}
      persistence={persistence ? { ...persistence, online } : null}
      applyStatus={applyState.status}
      applyMessage={applyState.message}
      onDiscard={() => {
        emit(STUDIO_EVENTS.DRAFT_DISCARD_REQUESTED, {});
        setDialogOpen(true);
      }}
      onReview={reviewChanges}
      onReload={persistence?.reload}
      readabilityCount={issues.readability}
      distinctionCount={issues.distinction}
      contractCount={issues.contract}
      // Cycles deterministically: from nothing it opens the first issue, and
      // from an open one it advances to the next and wraps.
      onGoToFirstIssue={issues.issues.length > 0
        ? () => goToIssue(nextDesignIssue(issues.issues, focusIssueId))
        : null}
    />
  );

  // The dialog stays mounted through APPLYING so the progress state has
  // somewhere to render and the confirm button can disable in place, rather
  // than the dialog vanishing the instant the user commits.
  const applyReviewDialog = ["ready", "applying"].includes(applyState.status)
    && applyState.review ? (
    <ApplyReviewDialog
      review={applyState.review}
      revision={persistence?.revision}
      applying={applyState.status === "applying"}
      onCancel={() => setApplyState({
        status: "idle",
        message: "Review cancelled. Your preview remains local.",
        review: null,
      })}
      onConfirm={confirmApply}
    />
  ) : null;

  const overlays = (
    <>
      {sheetOpen && !isWide && (
        <DesignMapSheet {...mapProps} onClose={() => setSheetOpen(false)} />
      )}
      {dialogOpen && <DiscardDialog onKeep={keepEditing} onDiscard={confirmDiscard} />}
      {applyReviewDialog}
    </>
  );

  if (materialized.state === STUDIO_CONTRACT_STATES.EMPTY) {
    return (
      <StudioPlate plateRef={plateRef} composition={plate}>
        {header}
        <div className="dsx-body">
          <div className="dsx-work">
            <div className="dsx-notice full">
              <StudioGlyphTile name="info" tone="iris" />
              <h3>This recipe does not offer visual editing after creation.</h3>
              <p>Nothing is missing — the contract simply declares no post-creation properties.</p>
            </div>
          </div>
        </div>
        {actionBar}
        {applyReviewDialog}
      </StudioPlate>
    );
  }

  return (
    <StudioPlate plateRef={plateRef} composition={plate}>
      {header}
      {plate.measured ? (
        // `data-ready` drives one soft reveal on the first measured commit, so
        // the composition arrives rather than snapping in. It is a CSS animation
        // with a resting end state, so reduced motion simply skips it.
        <StudioBody
          mode={mode}
          rail={<DesignMapRail {...mapProps} />}
          menu={isWide ? null : surfaceMenu}
          tabs={tabs}
        >
          {isFlow
            ? (task === "preview" ? stage : inspectorColumn)
            : <>{stage}{inspectorColumn}</>}
        </StudioBody>
      ) : (
        // One pre-measurement commit. Mounting a composition here would mount a
        // lazy preview chunk that the resolved composition may not even use — so
        // this paints the composition's SHAPE, not its content.
        <StudioBoot mode={forcedMode || undefined} />
      )}
      {actionBar}
      {overlays}
    </StudioPlate>
  );
}
