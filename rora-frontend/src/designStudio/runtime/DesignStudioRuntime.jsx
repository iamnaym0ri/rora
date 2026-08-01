import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  createProductionRegistryCatalogProjection,
} from "../../../../shared/designStudio/registryCatalog.mjs";
import {
  parseSealedShapeContractSnapshot,
} from "../../../../shared/designStudio/logic/shapeContractSchema.mjs";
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

function exactDescriptor(descriptor, verseId) {
  return descriptor?.status === "available"
    && descriptor?.owner === "design_studio"
    && descriptor?.intent?.type === "OPEN_DESIGN_STUDIO"
    && Number(descriptor.intent.verseId) === Number(verseId)
    && descriptor.binding
    && typeof descriptor.binding.contractHash === "string";
}

function productionAuthorities(catalog) {
  const controls = new Map(catalog.controlDefinitions.map((entry) => [entry.key, entry]));
  const previews = new Map(catalog.previewDefinitions.map((entry) => [entry.key, entry]));
  const renderers = new Map(catalog.rendererDefinitions.map((entry) => [entry.key, entry]));
  const payloads = new Map(catalog.profilePayloadDefinitions.map((entry) => [
    `${entry.key}@${entry.version}`,
    entry,
  ]));
  return {
    controlKeyAuthority: {
      has(key, schema) {
        const definition = controls.get(key);
        if (!definition || definition.testOnly || definition.status === "deprecated") return false;
        if (!definition.supportedValueKinds.includes(schema?.kind)) return false;
        return !["number", "length"].includes(schema.kind)
          || definition.supportedUnits.includes(schema.unit);
      },
    },
    previewKeyAuthority: {
      has(key, recipeKey, surfaceKey) {
        const definition = previews.get(key);
        return !!definition
          && !definition.testOnly
          && definition.recipeCompatibility.includes(recipeKey)
          && definition.surfaceCompatibility.includes(surfaceKey);
      },
    },
    rendererKeyAuthority: {
      has(key, recipeKey) {
        const definition = renderers.get(key);
        return !!definition
          && !definition.testOnly
          && definition.recipeCompatibility.includes(recipeKey);
      },
    },
    profilePayloadAuthority: {
      supports(key, version) {
        const definition = payloads.get(`${key}@${version}`);
        return !!definition && !definition.testOnly;
      },
    },
    safeProfileVocabulary: {
      display_name: { audiences: ["self", "member", "public"] },
      avatar: { audiences: ["self", "member", "public"] },
      bio: { audiences: ["self", "member", "public"] },
    },
  };
}

function classify(error) {
  const status = Number(error?.response?.status || 0);
  const code = error?.response?.data?.code || (error?.code === "ERR_NETWORK" ? "offline" : null);
  return {
    status,
    code: code || "dependency_unavailable",
    message: error?.response?.data?.message || "Design Studio could not be loaded.",
  };
}

function RuntimeNotice({ message, onClose, onRetry }) {
  return (
    <div className="st" data-studio-runtime-notice>
      <div className="st-canvasmsg full" role="status">
        <div className="g" aria-hidden="true">◫</div>
        <h2>Design Studio is unavailable</h2>
        <p>{message}</p>
        <div className="row">
          {onRetry && <button type="button" className="st-barbtn" onClick={onRetry}>RETRY</button>}
          <button type="button" className="st-barbtn" onClick={onClose}>CLOSE</button>
        </div>
      </div>
    </div>
  );
}

export default function DesignStudioRuntime({
  verseId,
  descriptor,
  onClose,
  client = designStudioClient,
}) {
  const [generation, setGeneration] = useState(0);
  const [bootstrap, setBootstrap] = useState(null);
  const [failure, setFailure] = useState(null);
  const [targetPages, setTargetPages] = useState({});
  const targetRequests = useRef(new Map());
  const generationRef = useRef(generation);

  useEffect(() => {
    generationRef.current = generation;
    for (const request of targetRequests.current.values()) {
      request.controller.abort();
    }
    targetRequests.current.clear();
    if (!exactDescriptor(descriptor, verseId)) {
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
    setTargetPages({});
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
  }, [client, descriptor, generation, verseId]);

  const catalog = useMemo(() => createProductionRegistryCatalogProjection(), []);
  const authorities = useMemo(() => productionAuthorities(catalog), [catalog]);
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

  const loadTargets = useCallback((surfaceKey) => {
    if (!bootstrap || targetPages[surfaceKey] || targetRequests.current.has(surfaceKey)) return;
    const controller = new AbortController();
    const request = { controller, generation };
    targetRequests.current.set(surfaceKey, request);
    client.listTargets(verseId, { surfaceKey, signal: controller.signal })
      .then((page) => {
        if (
          !controller.signal.aborted
          && generationRef.current === request.generation
        ) {
          setTargetPages((current) => ({ ...current, [surfaceKey]: page }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (targetRequests.current.get(surfaceKey) === request) {
          targetRequests.current.delete(surfaceKey);
        }
      });
  }, [bootstrap, client, generation, targetPages, verseId]);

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
    return <RuntimeNotice message="Loading the authorized design contract…" onClose={onClose} />;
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
    onApplied: (result) => setBootstrap((current) => ({
      ...current,
      configRevision: result.configRevision,
      overrideDocument: result.overrideDocument,
      lastOutcome: result.replayed ? "replayed" : "accepted",
    })),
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
      verseName={`Verse ${verseId}`}
      eligibility="production"
      initialOverrideDocument={bootstrap.overrideDocument}
      persistence={persistence}
      onSectionDemand={loadTargets}
      onClose={onClose}
    />
  );
}
