import { RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  createProductionRegistryCatalogProjection,
} from "../core/registryCatalog.mjs";
import {
  parseSealedShapeContractSnapshot,
} from "../core/logic/shapeContractSchema.mjs";
import { DesignStudioOverlay } from "../DesignStudioOverlay.jsx";
import { designStudioClient } from "../designStudioClient.js";
import { createDesignControlRegistry } from "../registries/controlRegistry.js";
import { createDesignPreviewRegistry } from "../registries/previewRegistry.js";
import { createStudioControlLoaderMap } from "../registries/studioControlLoaders.js";
import { createProductionPreviewLoaderMap } from "../registries/studioPreviewLoaders.js";
import { studioRecipeVocabulary } from "../registries/studioRecipeCopy.js";
import { materializeContract } from "../state/designStudioMaterializer.js";
import { createStudioCopy } from "../state/designStudioCopy.js";
import { createRuntimeTargetAuthority } from "./runtimeTargetAuthority.js";
import { createProductionRuntimeAuthorities } from "./productionRuntimeAuthorities.mjs";
import {
  runTargetAuthorityRequest,
  shouldRequestTargetAuthority,
} from "./targetAuthorityDemand.mjs";

function classify(error) {
  const status = Number(error?.response?.status || 0);
  const code = error?.response?.data?.code || (error?.code === "ERR_NETWORK" ? "offline" : null);
  return {
    status,
    code: code || "dependency_unavailable",
    message: error?.response?.data?.message || "Design Studio could not be loaded.",
  };
}

// A notice still fills the plate, so it inherits the Studio's own chrome rather
// than rendering unstyled inside a Command-shaped panel.
function RuntimeNotice({ message, onClose, onRetry, title = "Design Studio is unavailable" }) {
  return (
    <div className="dsx" data-studio-runtime-notice>
      <div className="st-canvasmsg full" role="status">
        <div className="g" aria-hidden="true">◫</div>
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="row">
          {onRetry && <button type="button" className="st-barbtn" onClick={onRetry} aria-label="Retry"><RefreshCw size={20} aria-hidden="true" /></button>}
          <button type="button" className="st-barbtn" onClick={onClose} aria-label="Close"><X size={20} aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  );
}

export default function DesignStudioRuntime({
  verseId,
  verseName,
  descriptor,
  descriptorAuthorized = false,
  onClose,
  closeRequestRef,
  onAppliedSuccess,
  client = designStudioClient,
}) {
  const [generation, setGeneration] = useState(0);
  const [bootstrap, setBootstrap] = useState(null);
  const [failure, setFailure] = useState(null);
  const [targetPages, setTargetPages] = useState({});
  const [targetAuthorityStates, setTargetAuthorityStates] = useState({});
  const targetRequests = useRef(new Map());
  const targetAuthorityStatesRef = useRef({});
  const generationRef = useRef(generation);

  const publishTargetAuthorityState = useCallback((surfaceKey, nextState) => {
    const next = { ...targetAuthorityStatesRef.current, [surfaceKey]: nextState };
    targetAuthorityStatesRef.current = next;
    setTargetAuthorityStates(next);
  }, []);

  useEffect(() => {
    generationRef.current = generation;
    for (const request of targetRequests.current.values()) {
      request.controller.abort();
    }
    targetRequests.current.clear();
    targetAuthorityStatesRef.current = {};
    setTargetAuthorityStates({});
    setTargetPages({});
    if (descriptorAuthorized !== true || !Number.isSafeInteger(Number(verseId)) || Number(verseId) < 1) {
      setFailure({
        code: "descriptor_required",
        message: "The server did not authorize this Design Studio session.",
      });
      setBootstrap(null);
      return undefined;
    }
    const controller = new AbortController();
    const activeGeneration = generation;
    setBootstrap(null);
    setFailure(null);
    client.bootstrap(verseId, { signal: controller.signal })
      .then((next) => {
        if (controller.signal.aborted || activeGeneration !== generation) return;
        if (
          next?.status !== "available"
          || next?.version !== "design_studio_bootstrap_v1"
          || next?.binding?.contractHash !== descriptor.binding.contractHash
        ) {
          throw new Error("invalid bootstrap");
        }
        setBootstrap(next);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFailure(classify(error));
      });
    return () => controller.abort();
  }, [client, descriptor, descriptorAuthorized, generation, verseId]);

  const catalog = useMemo(() => createProductionRegistryCatalogProjection(), []);
  const authorities = useMemo(() => createProductionRuntimeAuthorities(catalog), [catalog]);
  const controlRegistry = useMemo(() => createDesignControlRegistry({
    catalogProjection: catalog,
    loaderMap: createStudioControlLoaderMap(),
    eligibility: "production",
  }), [catalog]);
  // DS-R5 — production previews now exist, so the real literal loader map is
  // wired in. Construction still imports nothing: selecting one surface pulls
  // exactly one lazy chunk.
  const previewRegistry = useMemo(() => createDesignPreviewRegistry({
    catalogProjection: catalog,
    loaderMap: createProductionPreviewLoaderMap(),
    eligibility: "production",
  }), [catalog]);

  const contract = useMemo(() => {
    if (!bootstrap?.contract) return null;
    try {
      return parseSealedShapeContractSnapshot(bootstrap.contract, authorities);
    } catch {
      return null;
    }
  }, [authorities, bootstrap]);
  const targetAuthority = useMemo(
    () => createRuntimeTargetAuthority(targetPages),
    [targetPages],
  );
  const materialized = useMemo(() => contract ? materializeContract({
    contract,
    controlRegistry,
    previewRegistry,
    targetAuthority,
    eligibility: "production",
    availableAuthorityHooks: bootstrap?.resourceAuthority
      ? ["resourceCore.descriptorAuthority.v1"]
      : [],
  }) : null, [bootstrap, contract, controlRegistry, previewRegistry, targetAuthority]);

  // The whole-composition preview is whichever registered preview declares
  // compatibility with EVERY surface the contract declares. That is a registry
  // property, not a recipe branch, so this stays generic.
  const compositionPreviewKey = useMemo(() => {
    if (!contract) return null;
    const declared = contract.presentation.surfaces.map((entry) => entry.surfaceKey);
    if (declared.length < 2) return null;
    const match = previewRegistry.list().find((definition) =>
      definition.recipeCompatibility.includes(contract.identity.recipeKey)
      && declared.every((surfaceKey) => definition.surfaceCompatibility.includes(surfaceKey)));
    return match ? match.key : null;
  }, [contract, previewRegistry]);

  const loadTargets = useCallback((surfaceKey, { retry = false } = {}) => {
    const pending = targetRequests.current.has(surfaceKey);
    if (
      !bootstrap
      || targetPages[surfaceKey]
      || !shouldRequestTargetAuthority({
        currentState: targetAuthorityStatesRef.current[surfaceKey],
        pending,
        retry,
      })
    ) return;
    const controller = new AbortController();
    const request = { controller, generation };
    targetRequests.current.set(surfaceKey, request);
    runTargetAuthorityRequest({
      load: () => client.listTargets(verseId, { surfaceKey, signal: controller.signal }),
      signal: controller.signal,
      isCurrent: () => generationRef.current === request.generation,
      isOnline: () => typeof navigator === "undefined" ? true : navigator.onLine,
      onPage: (page) => setTargetPages((current) => ({ ...current, [surfaceKey]: page })),
      onState: (nextState) => publishTargetAuthorityState(surfaceKey, nextState),
    })
      .finally(() => {
        if (targetRequests.current.get(surfaceKey) === request) {
          targetRequests.current.delete(surfaceKey);
        }
      });
  }, [bootstrap, client, generation, publishTargetAuthorityState, targetPages, verseId]);

  const retryTargets = useCallback((surfaceKey) => {
    loadTargets(surfaceKey, { retry: true });
  }, [loadTargets]);

  useEffect(() => () => {
    for (const request of targetRequests.current.values()) request.controller.abort();
    targetRequests.current.clear();
  }, []);

  if (failure) {
    return (
      <RuntimeNotice
        message={failure.message}
        onClose={onClose}
        onRetry={failure.code === "descriptor_required"
          ? null
          : () => setGeneration((value) => value + 1)}
      />
    );
  }
  if (!bootstrap) {
    return <RuntimeNotice title="Opening Design Studio" message="Loading your design settings…" onClose={onClose} />;
  }
  if (!contract || !materialized) {
    return (
      <RuntimeNotice
        message="The authorized design contract is not compatible with this Studio build."
        onClose={onClose}
      />
    );
  }

  // Copy and render vocabulary are recipe-owned and looked up by the contract's
  // own recipe key, so this generic runtime names no recipe.
  const vocabulary = studioRecipeVocabulary(contract.identity.recipeKey);
  const copy = createStudioCopy(vocabulary.dictionary, {
    fontStacks: vocabulary.fontStacks,
    shadows: vocabulary.shadows,
    colorSwatches: vocabulary.colorSwatches,
  });
  const persistence = {
    enabled: true,
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    binding: bootstrap.binding,
    revision: bootstrap.configRevision,
    dryRun: ({ operations, signal }) => client.dryRun(verseId, {
      binding: bootstrap.binding,
      expectedRevision: bootstrap.configRevision,
      operations,
      signal,
    }),
    apply: ({ operations, idempotencyKey, signal }) => client.apply(verseId, {
      binding: bootstrap.binding,
      expectedRevision: bootstrap.configRevision,
      operations,
      idempotencyKey,
      signal,
    }),
    onApplied: (result) => {
      setBootstrap((current) => ({
        ...current,
        configRevision: result.configRevision,
        overrideDocument: result.overrideDocument,
        lastOutcome: result.replayed ? "replayed" : "accepted",
      }));
      onAppliedSuccess?.(result);
    },
    reload: () => setGeneration((value) => value + 1),
    initialOutcome: bootstrap.lastOutcome || null,
  };

  return (
    <DesignStudioOverlay
      key={`${verseId}:${bootstrap.configRevision}`}
      contract={contract}
      materialized={materialized}
      controlRegistry={controlRegistry}
      previewRegistry={previewRegistry}
      targetAuthority={targetAuthority}
      copy={copy}
      previewContent={null}
      compositionPreviewKey={compositionPreviewKey}
      verseName={verseName || `Verse ${verseId}`}
      eligibility="production"
      initialOverrideDocument={bootstrap.overrideDocument}
      persistence={persistence}
      targetAuthorityStates={targetAuthorityStates}
      onSectionDemand={loadTargets}
      onTargetRetry={retryTargets}
      onClose={onClose}
      closeRequestRef={closeRequestRef}
    />
  );
}
