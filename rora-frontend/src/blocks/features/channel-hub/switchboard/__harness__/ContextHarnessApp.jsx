// Channel Hub Switchboard — FIXTURE-ONLY R5B context harness (Phase 4A-R5B).
//
// TEST-ONLY. Mounted only by switchboard-context-harness.html (a dev-server page
// that is NOT a `vite build` input). It renders the REAL context presentation
// (SwitchboardContextPane + People/Material/Reference views + the mast context
// island that owns the triggers) against controller-shaped states and, for
// lifecycle scenes, against a REAL R5A controller driven by an in-memory fixture
// transport. It makes NO backend request and never pretends a typed intent
// succeeded.

import { cloneElement, Profiler, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHANNEL_HUB_CONTEXT_SCENES } from "../../contracts/fixtures/contextScenes.js";
import {
  parseChannelHubContextPayload,
  adaptPeopleContextToPresentation,
  adaptMaterialContextToPresentation,
  adaptReferenceContextToPresentation,
} from "../../runtime/context/contextContract.js";
import { createChannelHubContextController } from "../../runtime/context/contextController.js";
import SwitchboardDomainMast from "../SwitchboardDomainMast.jsx";
import SwitchboardStage from "../SwitchboardStage.jsx";
import SwitchboardContextPane from "../SwitchboardContextPane.jsx";

import "../switchboard.tokens.css";
import "../switchboard.shell.css";
import "../switchboard.mast.css";
import "../switchboard.stage.css";
import "../switchboard.context.css";
import "../switchboard.states.css";
import "../switchboard.responsive.css";
import "./contextHarness.css";

const SCENES = CHANNEL_HUB_CONTEXT_SCENES;
const VERSE = SCENES.verses[0]; // { verseId: 41, roomId: 501, channelId: 601 }

function presentationFor(paneKey, data) {
  if (paneKey === "people") return adaptPeopleContextToPresentation(data, Date.parse(SCENES.generatedAt));
  if (paneKey === "material") return adaptMaterialContextToPresentation(data);
  return adaptReferenceContextToPresentation(data);
}

function rawPage(paneKey, page = 0) {
  const map = paneKey === "people" ? SCENES.peoplePages : paneKey === "material" ? SCENES.materialPages : SCENES.referencePages;
  return map[VERSE.verseId][page];
}

// Build a controller-shaped pane snapshot for a static state.
function paneFrom(paneKey, { state = "ready", page = 0, httpStatus = null, appending = false, empty = false } = {}) {
  const expected = { verseId: VERSE.verseId, roomId: VERSE.roomId, channelId: VERSE.channelId };
  if (state === "loading") return { state: "loading", data: null, presentation: null, nextCursor: null, inFlight: true, loadedAt: null, generatedAt: null, error: null, lastRefreshReason: "open" };
  if (state === "denied" || state === "unavailable" || (state === "offline" && empty)) {
    return { state, data: null, presentation: null, nextCursor: null, inFlight: false, loadedAt: null, generatedAt: null, error: httpStatus ? { status: httpStatus } : null, lastRefreshReason: "open" };
  }
  // Strict parsers reject foreign fields, so only clear THIS pane's own array.
  const arrayKey = paneKey === "people" ? "members" : paneKey === "material" ? "resources" : "references";
  const source = empty
    ? { ...rawPage(paneKey, 0), [arrayKey]: [], nextCursor: null }
    : rawPage(paneKey, page);
  const data = parseChannelHubContextPayload(paneKey, source, expected);
  const presentation = presentationFor(paneKey, data);
  const rows = paneKey === "people" ? data.members : paneKey === "material" ? data.resources : data.references;
  return {
    state: rows.length ? state : "empty",
    data,
    presentation,
    nextCursor: data.nextCursor || null,
    inFlight: appending,
    loadedAt: 1,
    generatedAt: data.generatedAt,
    error: httpStatus ? { status: httpStatus } : null,
    lastRefreshReason: appending ? "pagination" : "open",
  };
}

// A deterministic in-memory transport over the fixtures. It logs every call so
// request-count/scope assertions can read window.__CTX_REQUESTS__.
function makeFixtureTransport() {
  return async ({ pane, verseId, roomId, channelId, cursor, signal }) => {
    (window.__CTX_REQUESTS__ = window.__CTX_REQUESTS__ || []).push({ pane, verseId, roomId, channelId, cursor: cursor || null });
    await new Promise((resolve) => setTimeout(resolve, 8));
    if (signal?.aborted) { const err = new Error("aborted"); err.aborted = true; throw err; }
    const page = cursor ? 1 : 0;
    return parseChannelHubContextPayload(pane, rawPage(pane, page), { verseId, roomId, channelId });
  };
}

// Live scene: real controller + fixture transport. Proves lazy loading, one
// active request per pane, coalescing, pagination cursor, and one surface owner.
function LiveScene({ mode, modal }) {
  const controllerRef = useRef(null);
  if (!controllerRef.current) {
    controllerRef.current = createChannelHubContextController({
      transport: makeFixtureTransport(),
      // R6B can freeze freshness time for deterministic high-contention
      // request counts. All earlier harnesses retain real time when unset.
      now: () => (Number.isFinite(window.__CTX_NOW_MS__) ? window.__CTX_NOW_MS__ : Date.now()),
    });
    // Match the production hook's request-free initial bind: the first captured
    // snapshot already owns its scope, so remount stress measures the recipe
    // rather than an avoidable harness-only scope correction.
    controllerRef.current.bind({
      verseId: VERSE.verseId,
      actorUserId: 7,
      roomId: VERSE.roomId,
      channelId: VERSE.channelId,
      presentationKey: "switchboard",
    });
  }
  const controller = controllerRef.current;
  const [snapshot, setSnapshot] = useState(() => controller.getSnapshot());
  const [open, setOpen] = useState(null);

  useEffect(() => {
    controller.bind({ verseId: VERSE.verseId, actorUserId: 7, roomId: VERSE.roomId, channelId: VERSE.channelId, presentationKey: "switchboard" });
    const unsubscribe = controller.subscribe(setSnapshot);
    controller.start();
    return () => { unsubscribe(); controller.stop(); };
  }, [controller]);

  const actions = useMemo(() => ({
    open: (pane) => { setOpen(pane); void controller.open(pane); },
    close: () => { setOpen(null); controller.close(); },
    append: (pane) => { void controller.append(pane); },
    refresh: (pane) => { void controller.refresh(pane); },
    action: (intent) => { (window.__CTX_INTENTS__ = window.__CTX_INTENTS__ || []).push(intent); },
  }), [controller]);

  return (
    <ContextRegion
      openContext={open}
      panes={snapshot.panes}
      actions={actions}
      onTrigger={(pane) => (open === pane ? actions.close() : actions.open(pane))}
      onClose={actions.close}
      mode={mode}
      modal={modal}
    />
  );
}

// Static scene: render the real views against a controller-shaped pane snapshot.
function StaticScene({ paneKey, pane, mode, modal }) {
  const [open, setOpen] = useState(paneKey);
  const panes = useMemo(() => ({ people: null, material: null, reference: null, [paneKey]: pane }), [paneKey, pane]);
  const actions = useMemo(() => ({
    open: (p) => setOpen(p), close: () => setOpen(null), append: () => {}, refresh: () => {},
    action: (intent) => { (window.__CTX_INTENTS__ = window.__CTX_INTENTS__ || []).push(intent); },
  }), []);
  return (
    <ContextRegion
      openContext={open}
      panes={panes}
      actions={actions}
      onTrigger={(p) => (open === p ? setOpen(null) : setOpen(p))}
      onClose={() => setOpen(null)}
      mode={mode}
      modal={modal}
      availability={{ people: paneKey === "people", material: paneKey === "material", reference: paneKey === "reference" }}
    />
  );
}

function ContextRegion({ openContext, panes, actions, onTrigger, onClose, mode, modal, availability }) {
  const avail = availability || { people: true, material: true, reference: true };
  return (
    <div
      className="sbw sbw-shell"
      data-context={openContext || "none"}
      data-context-phase={openContext ? "open" : "none"}
      data-phone-view="channel"
    >
      {/* The triggers live in the mast's context island (D-036), which is also
          what the modal isolation makes inert — so the harness must mount the
          real mast, not a stage-owned copy of the group. */}
      <SwitchboardDomainMast
        domain={{ verseId: VERSE.verseId, name: "Fixture Verse" }}
        contextLabel="general"
        contextAvailability={avail}
        contextTitle="general"
        openContext={openContext}
        onOpenContext={(id) => onTrigger(id)}
      />
      <div className="sbw-body">
        <div className="sbw-stagewrap">
          <SwitchboardStage
            view="channel"
            stage={{ messages: [], messageState: "ready" }}
            identity={{ name: "general", kind: "talk", topic: "Deterministic context proof", postingState: "enabled", readPolicy: "members" }}
            domain={{ verseId: VERSE.verseId, name: "Fixture Verse" }}
          />
        </div>
        <SwitchboardContextPane
          openContext={openContext}
          mode={mode}
          modal={modal ?? null}
          contextPanes={panes}
          contextActions={actions}
          verseId={VERSE.verseId}
          onClose={onClose}
        />
      </div>
    </div>
  );
}

const STATIC_SCENES = {
  "people-loaded": () => <StaticScene paneKey="people" pane={paneFrom("people")} />,
  "people-empty": () => <StaticScene paneKey="people" pane={paneFrom("people", { empty: true })} />,
  "people-appending": () => <StaticScene paneKey="people" pane={paneFrom("people", { appending: true })} />,
  "people-stale": () => <StaticScene paneKey="people" pane={paneFrom("people", { state: "stale", httpStatus: 503 })} />,
  "people-ratelimited": () => <StaticScene paneKey="people" pane={paneFrom("people", { state: "stale", httpStatus: 429 })} />,
  "people-denied": () => <StaticScene paneKey="people" pane={paneFrom("people", { state: "denied", httpStatus: 403 })} />,
  "people-unavailable": () => <StaticScene paneKey="people" pane={paneFrom("people", { state: "unavailable", httpStatus: 503 })} />,
  "people-loading": () => <StaticScene paneKey="people" pane={paneFrom("people", { state: "loading" })} />,
  "material-loaded": () => <StaticScene paneKey="material" pane={paneFrom("material")} />,
  "material-empty": () => <StaticScene paneKey="material" pane={paneFrom("material", { empty: true })} />,
  "material-denied": () => <StaticScene paneKey="material" pane={paneFrom("material", { state: "denied", httpStatus: 403 })} />,
  "reference-loaded": () => <StaticScene paneKey="reference" pane={paneFrom("reference")} />,
  "reference-empty": () => <StaticScene paneKey="reference" pane={paneFrom("reference", { empty: true })} />,
  "reference-unavailable": () => <StaticScene paneKey="reference" pane={paneFrom("reference", { state: "unavailable", httpStatus: 503 })} />,
};

export default function ContextHarnessApp() {
  const params = new URLSearchParams(window.location.search);
  const scene = params.get("scene") || "live";
  const mode = params.get("mode") === "sheet" ? "sheet" : "pane";
  // R6A: optional deterministic modality override so the modal Tab trap can be
  // proven width-independently. Absent => the pane self-detects from layout.
  const modalParam = params.get("modal");
  const modal = modalParam === "1" ? true : modalParam === "0" ? false : null;
  const [mounted, setMounted] = useState(true);

  // R6B lifecycle stress seam. The page itself stays mounted while the complete
  // Switchboard fixture subtree is repeatedly removed/recreated, allowing
  // observer/listener teardown to be measured in one browser document.
  useEffect(() => {
    window.__CTX_SET_MOUNTED__ = setMounted;
    return () => { delete window.__CTX_SET_MOUNTED__; };
  }, []);
  const recordCommit = useCallback((_id, phase) => {
    (window.__CTX_RENDER_COMMITS__ = window.__CTX_RENDER_COMMITS__ || []).push(phase);
  }, []);

  const raw = scene === "live" ? <LiveScene /> : (STATIC_SCENES[scene] || STATIC_SCENES["people-loaded"])();
  const body = cloneElement(raw, { mode, modal });

  return (
    <div className="ctxh-root" data-scene={scene}>
      <p className="ctxh-watermark">FIXTURE_ONLY — NOT PRODUCTION UI · scene: {scene} · mode: {mode} · modal: {String(modal)}</p>
      <Profiler id="switchboard-context" onRender={recordCommit}>
        <div className="ctxh-stage">{mounted ? body : null}</div>
      </Profiler>
    </div>
  );
}
