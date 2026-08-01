// Variant Layer — Design Studio DS-R3 — fixture harness.
//
// The only thing that mounts the Studio anywhere in this repository, and it is
// not a production entry point: it is served from a standalone HTML page that is
// deliberately not a Vite build input, so the Studio cannot reach a bundle.
//
// The scene is read from the query string so every certification screenshot and
// every browser assertion is reproducible from a URL. There is no network call,
// no storage access, no timer and no clock anywhere in this tree.

import { useEffect, useMemo, useRef, useState } from "react";

import { DesignStudioOverlay } from "../DesignStudioOverlay.jsx";
import {
  applyPresentationOverrideOperations,
  createEmptyPresentationOverrides,
} from "../../../../shared/designStudio/logic/presentationOverridesSchema.mjs";
import { FIXTURE_CONTRACTS, buildFixtureScene } from "./studioFixtureScenes.js";
import { FIXTURE_MARKER } from "./previewContent.js";

function readScene(search) {
  const params = new URLSearchParams(search || "");
  const value = (key, fallback = null) => params.get(key) || fallback;
  return {
    contractKey: value("contract") === "minimal"
      ? FIXTURE_CONTRACTS.MINIMAL
      : value("contract") === "resource"
        ? FIXTURE_CONTRACTS.RESOURCE
        // DS-R5 — the real frozen Channel Hub contract.
        : value("contract") === "channelHub"
          ? FIXTURE_CONTRACTS.CHANNEL_HUB
          : FIXTURE_CONTRACTS.SWITCHBOARD,
    fault: value("fault"),
    sectionId: value("section"),
    targetId: value("target"),
    presetKey: value("preset"),
    frame: value("frame", "desktop_1440"),
    previewState: value("state", "default"),
    compare: value("compare") === "1",
    dialogOpen: value("dialog") === "1",
    phoneStage: value("stage", "list"),
    forcedViewport: value("viewport"),
    persistenceMode: value("persistence"),
  };
}

export function DesignStudioHarnessApp({ search = typeof window === "undefined" ? "" : window.location.search }) {
  const scene = useMemo(() => readScene(search), [search]);
  const [events, setEvents] = useState([]);
  const [closed, setClosed] = useState(false);
  const persistenceCalls = useRef([]);

  const fixture = useMemo(
    () => buildFixtureScene({ contractKey: scene.contractKey, fault: scene.fault }),
    [scene.contractKey, scene.fault],
  );
  const persistence = useMemo(() => {
    if (!scene.persistenceMode) return null;
    const fail = (code, status) => {
      const error = new Error(code);
      error.response = { status, data: { code, message: code } };
      throw error;
    };
    return {
      enabled: true,
      online: scene.persistenceMode !== "offline",
      revision: 4,
      binding: {
        archetypeKey: fixture.contract.identity.archetypeKey,
        recipeKey: fixture.contract.identity.recipeKey,
        recipeVersion: fixture.contract.identity.recipeVersion,
        contractSchemaVersion: fixture.contract.identity.contractSchemaVersion,
        presentationCapabilityVersion: fixture.contract.identity.presentationCapabilityVersion,
        contractHash: fixture.contract.identity.contractHash,
      },
      async dryRun({ operations }) {
        persistenceCalls.current.push("dry-run");
        if (scene.persistenceMode === "conflict") fail("stale_revision", 409);
        if (scene.persistenceMode === "rate") fail("rate_limited", 429);
        return {
          status: "ready",
          blocking: false,
          operationCount: operations.length,
          affectedSurfaces: [...new Set(operations.map((entry) => entry.scope.surfaceKey))],
          affectedTargets: [...new Set(operations.map((entry) => JSON.stringify(entry.scope)))],
          diagnostics: [],
        };
      },
      async apply({ operations, idempotencyKey }) {
        persistenceCalls.current.push(`apply:${idempotencyKey}`);
        const overrideDocument = applyPresentationOverrideOperations(
          createEmptyPresentationOverrides(fixture.contract),
          operations,
          fixture.contract,
        );
        return {
          status: scene.persistenceMode === "replay" ? "replayed" : "accepted",
          replayed: scene.persistenceMode === "replay",
          configRevision: 5,
          overrideDocument,
        };
      },
      onApplied(result) {
        persistenceCalls.current.push(result.replayed ? "applied:replayed" : "applied:accepted");
      },
      reload() {
        persistenceCalls.current.push("reload");
      },
    };
  }, [fixture, scene.persistenceMode]);

  // A live read model for the browser suite: loader invocations and typed
  // events, always current rather than snapshotted at the last render. It is a
  // harness affordance only — no Studio component knows it exists.
  useEffect(() => {
    window.__designStudioR3Log = () => ({
      events: events.map((entry) => entry.type),
      controlLoaders: fixture.controlLoaders.invocations(),
      previewLoaders: fixture.previewLoaders.invocations?.() || [],
      persistenceCalls: [...persistenceCalls.current],
    });
    return () => { delete window.__designStudioR3Log; };
  }, [fixture, events]);

  if (closed) {
    return (
      <div className="st-harness-closed" data-harness-closed>
        <p>Studio closed. Focus returned to the launcher.</p>
        <button type="button" data-harness-launch onClick={() => setClosed(false)}>
          Open Design Studio
        </button>
      </div>
    );
  }

  return (
    <div className="st-harness" data-harness data-fixture-marker={FIXTURE_MARKER}>
      <DesignStudioOverlay
        contract={fixture.contract}
        materialized={fixture.materialized}
        controlRegistry={fixture.controlRegistry}
        previewRegistry={fixture.previewRegistry}
        targetAuthority={fixture.targetAuthority}
        copy={fixture.copy}
        previewContent={fixture.previewContent}
        verseName={fixture.verseName}
        compositionPreviewKey={fixture.compositionPreviewKey}
        eligibility="test"
        initialScene={scene}
        forcedViewport={scene.forcedViewport}
        persistence={persistence}
        onEvent={(event) => setEvents((log) => [...log.slice(-199), event])}
        onClose={() => setClosed(true)}
      />
    </div>
  );
}
