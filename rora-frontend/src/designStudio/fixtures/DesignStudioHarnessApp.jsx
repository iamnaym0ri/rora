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
} from "../core/logic/presentationOverridesSchema.mjs";
import { FIXTURE_CONTRACTS, buildFixtureScene } from "./studioFixtureScenes.js";
import { FIXTURE_MARKER } from "./previewContent.js";
import {
  DESIGN_STUDIO_PLATE,
  DESIGN_STUDIO_SHELL,
} from "../../main/utils/designStudioOverlayShell.mjs";
import "./designStudioHarnessPlate.css";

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
          // …and its reviewed successor, so the corrected large-text threshold
          // and the widened typography can be read in a browser before any
          // Verse is moved to them.
          : value("contract") === "channelHubV2"
            ? FIXTURE_CONTRACTS.CHANNEL_HUB_V2
            : value("contract") === "reader"
              ? FIXTURE_CONTRACTS.READER
              : value("contract") === "showcase"
                ? FIXTURE_CONTRACTS.SHOWCASE
              : FIXTURE_CONTRACTS.SWITCHBOARD,
    fault: value("fault"),
    sectionId: value("section"),
    targetId: value("target"),
    presetKey: value("preset"),
    frame: value("frame", "desktop_1440"),
    previewState: value("state", "default"),
    compare: value("compare") === "1",
    dialogOpen: value("dialog") === "1",
    task: value("task", "preview"),
    // A composition override, for pinning a board to one mode regardless of the
    // plate the emulated viewport happens to produce.
    forcedMode: value("mode"),
    // The plate is the production shape and therefore the default. `plate=0`
    // renders the Studio bare, to isolate an interior defect from its plate.
    plate: value("plate") !== "0",
    persistenceMode: value("persistence"),
    targetAuthorityMode: value("targetAuthority"),
  };
}

// The production shape: the Studio is an overlay panel inside the Verse runtime,
// not a page. Sizing comes from the SAME shell constant `verseNav.jsx` opens the
// real Studio with, so the harness cannot certify a plate production never gets.
function PlateHost({ enabled, children }) {
  const [phone, setPhone] = useState(() => (typeof window === "undefined"
    ? false
    : window.innerWidth <= DESIGN_STUDIO_PLATE.phoneMaxWidth));

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const sync = () => setPhone(window.innerWidth <= DESIGN_STUDIO_PLATE.phoneMaxWidth);
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  if (!enabled) {
    return (
      <div className="dsx-harness-bare" data-harness data-fixture-marker={FIXTURE_MARKER}>
        {children}
      </div>
    );
  }

  return (
    <div
      className={`dsx-harness-runtime${phone ? " is-phone" : ""}`}
      data-harness
      data-fixture-marker={FIXTURE_MARKER}
    >
      <div
        className="v-overlay-root variant-modal"
        role="dialog"
        aria-modal="true"
        aria-label={DESIGN_STUDIO_SHELL.ariaLabel}
      >
        <div className="v-overlay-backdrop backdrop-blur" />
        <div
          className="v-overlay-panel v-overlay-panel--design-studio"
          data-design-studio-plate
          style={{
            width: DESIGN_STUDIO_SHELL.width,
            maxWidth: DESIGN_STUDIO_SHELL.maxWidth,
            height: DESIGN_STUDIO_SHELL.height,
            maxHeight: DESIGN_STUDIO_SHELL.maxHeight,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export function DesignStudioHarnessApp({ search = typeof window === "undefined" ? "" : window.location.search }) {
  const scene = useMemo(() => readScene(search), [search]);
  const [events, setEvents] = useState([]);
  const [closed, setClosed] = useState(false);
  const persistenceCalls = useRef([]);
  const targetAuthorityRetries = useRef([]);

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
        if (scene.persistenceMode === "applyNetwork") {
          fail("dependency_unavailable", 503);
        }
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
      targetAuthorityRetries: [...targetAuthorityRetries.current],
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
    <PlateHost enabled={scene.plate}>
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
        forcedMode={scene.forcedMode}
        persistence={persistence}
        targetAuthorityStates={scene.targetAuthorityMode === "unavailable" && scene.sectionId
          ? {
              [scene.sectionId]: {
                status: "unavailable",
                code: "dependency_unavailable",
                message: "Authorized targets could not be loaded. Your local draft is preserved.",
              },
            }
          : {}}
        onTargetRetry={(surfaceKey) => targetAuthorityRetries.current.push(surfaceKey)}
        onEvent={(event) => setEvents((log) => [...log.slice(-199), event])}
        onClose={() => setClosed(true)}
      />
    </PlateHost>
  );
}
