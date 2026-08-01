// Channel Hub Switchboard — HARNESS scene → shell-props mapper (Phase 4A-R3A).
//
// FIXTURE_ONLY / TEST-ONLY. This file lives under __harness__ and is imported
// ONLY by the dev-only fixture viewer (switchboard-harness.html) and the R3A
// Playwright/contract tests. It is NEVER imported by the production app entry
// (src/main.jsx) and never enters `vite build` (the harness html is not a build
// input). It imports R1B fixtures — proof of isolation is in the R3A report.
//
// It maps a built R1B scene into the SwitchboardShell's frontend-shape props,
// using the pure adapter preview for the divergent People/Presence/Command
// shapes. No network, no live service, no authority.

import {
  buildSceneCatalog,
  syntheticVerseName,
  syntheticDisplayName,
  syntheticTopic,
  FIXTURE_EPOCH_MS,
} from "../../contracts/fixtures/index.js";
import {
  adaptPeopleBackendToFrontend,
  adaptPresenceBackendToFrontend,
} from "../switchboardPresentationAdapter.js";
import {
  makeIntent,
  INTENT,
  postingStateLabel,
  channelIsReadable,
} from "../switchboardViewModel.js";
// R4B: the composer is controller-driven; render R3A fixture composer states
// through the production adapter so the harness/tests match live presentation.
import { mapComposerViewModel } from "../../runtime/send/composerPresentationAdapter.js";

const NOOP_COMPOSER_ACTIONS = Object.freeze({
  changeDraft: () => {}, setReply: () => {}, send: () => {}, retry: () => {},
  cancel: () => {}, abandon: () => {}, selectFiles: () => {}, removeAttachment: () => {}, retryAttachment: () => {},
});

// Deterministic "now" for relative timestamps (6-day window + 1h).
export const HARNESS_NOW_MS = FIXTURE_EPOCH_MS + 6 * 24 * 3600 * 1000 + 3600 * 1000;

const NETWORK_MAP = {
  initial: "initial",
  loading: "loading",
  empty: "empty",
  stale: "stale",
  offline: "offline",
  recoverable_error: "recoverable_error",
  typed_denial: "typed_denial",
};

function findChannelById(wall, channelId) {
  if (!wall || channelId == null) return null;
  for (const room of wall.rooms || []) {
    for (const ch of room.channels || []) {
      if (channelIsReadable(ch) && ch.id === channelId) return { ...ch, roomId: room.id };
    }
  }
  return null;
}

function verseWidePresence(scene) {
  const a = scene.adapters;
  if (a.presenceFrontend) return a.presenceFrontend;
  if (a.presenceBackend) return adaptPresenceBackendToFrontend(a.presenceBackend);
  if (a.peopleBackend?.activePresence) {
    return { version: 1, verseId: scene.verseId, activeCount: a.peopleBackend.activePresence.activeCount || 0 };
  }
  return null;
}

function peopleEnvelope(scene) {
  const a = scene.adapters;
  if (a.peopleFrontend) return a.peopleFrontend;
  if (a.peopleBackend) return adaptPeopleBackendToFrontend(a.peopleBackend);
  return null;
}

function initialSelection(scene) {
  const sem = scene.semantic;
  if (sem?.expect?.view === "channel") {
    // Resolve the resolved channel from the semantic probe (deep link or resume).
    const target = sem.urlCandidate?.channelId
      ? { roomId: sem.urlCandidate.roomId, channelId: sem.urlCandidate.channelId }
      : sem.resumePointer
        ? { roomId: sem.resumePointer.roomId, channelId: sem.resumePointer.channelId }
        : null;
    if (target) return { view: "channel", ...target };
  }
  if (sem?.expect?.view === "floor") {
    return { view: "floor", fallbackReason: sem.expect.fallbackReason || null };
  }
  // Default: if the scene carries a stage, open it; else the floor.
  if (scene.adapters.stage) {
    return { view: "channel", roomId: scene.adapters.stage.roomId, channelId: scene.adapters.stage.channelId };
  }
  return { view: "floor" };
}

function selectedChannelFor(scene, wall, selection) {
  if (selection?.view === "channel") {
    return (
      findChannelById(wall, selection.channelId)
      // stage-only scenes: synthesize identity from the stage envelope
      || (scene.adapters.stage
        ? { id: scene.adapters.stage.channelId, roomId: scene.adapters.stage.roomId, name: "Fixture channel", kind: "talk", topic: null, postingState: "enabled", readPolicy: "members" }
        : null)
    );
  }
  return null;
}

function findControl(scene, predicate) {
  const fe = scene.controls?.frontend || [];
  const hit = fe.find((c) => predicate(c.slot));
  return hit ? hit.control : null;
}

function memberControl(scene, predicate) {
  const fe = scene.controls?.memberFrontend || [];
  const hit = fe.find((c) => predicate(c.slot));
  return hit ? hit.control : null;
}

function deriveComposerState(scene, selectedChannel) {
  if (!scene.adapters.stage) return null;
  const offline = scene.descriptor.network === "offline";
  const postingLabel = postingStateLabel(selectedChannel?.postingState);
  const postingClosed = !!postingLabel;
  const writable = !postingClosed;
  const failedSend = scene.receipt?.status === "failed";

  // A controller-shaped view model matching the fixture, mapped through the
  // production adapter — the R4B composer is controller-driven, so R3A composer
  // scenes present through the same path (no live controller/transport here).
  const sendControl = writable
    ? { truth: "honestly_unavailable", event: "send", reason: "A valid draft is required." }
    : { truth: "honestly_unavailable", event: null, reason: "Posting is unavailable for this channel." };
  const vm = {
    version: 1,
    phase: failedSend ? "failed_terminal" : "idle",
    offline,
    draft: { text: failedSend ? (scene.send?.body || "") : "", replyToMessageId: null, attachments: [] },
    sendControl,
    retryControl: { truth: "honestly_unavailable", event: null, reason: "No retryable send is ready." },
    attachControl: { truth: "honestly_unavailable", event: null, reason: "Private attachment staging is unavailable for this channel." },
    failure: failedSend
      ? { category: "invalid_or_rejected", retryable: false, ambiguous: false, retryAfterMs: null, delivery: "not_sent", reason: "The message was rejected and was not sent." }
      : null,
  };
  return { composer: mapComposerViewModel(vm), actions: NOOP_COMPOSER_ACTIONS };
}

// Map a built scene → SwitchboardShell props. `httpErrorStatus` (harness-only)
// injects a typed R2 error for the network-error review scenes.
export function sceneToShellProps(scene, { httpErrorStatus = null } = {}) {
  const wall = scene.adapters.wall || null;
  const selection = initialSelection(scene);
  const selectedChannel = selectedChannelFor(scene, wall, selection);

  const network = { state: NETWORK_MAP[scene.descriptor.network] || "ready" };
  if (scene.semantic?.expect?.fallbackReason) network.fallbackReason = scene.semantic.expect.fallbackReason;
  if (httpErrorStatus) {
    network.state = httpErrorStatus === 429 ? "recoverable_error" : "typed_denial";
    network.httpError = { status: httpErrorStatus };
  }

  const isOwner = scene.actor === "owner";
  const createControl = findControl(scene, (s) => s.includes("create")) || memberControl(scene, (s) => s.includes("create"));
  const ownerSetupControl = findControl(scene, (s) => s.includes("setup") || s.includes("owner_setup"));

  return {
    domain: {
      verseId: scene.verseId,
      name: syntheticVerseName(scene.id),
      descriptor: syntheticTopic(scene.id, "descriptor"),
      ownerLabel: syntheticDisplayName(scene.id, "owner"),
    },
    wall,
    stage: scene.adapters.stage || null,
    people: peopleEnvelope(scene),
    material: scene.adapters.material || null,
    reference: scene.adapters.references || null,
    presence: verseWidePresence(scene),
    selection,
    stageIdentity: selectedChannel
      ? {
          name: selectedChannel.name,
          kind: selectedChannel.kind,
          topic: selectedChannel.topic,
          postingState: selectedChannel.postingState,
          readPolicy: selectedChannel.readPolicy,
        }
      : null,
    network,
    composerState: deriveComposerState(scene, selectedChannel),
    inviteControl: isOwner ? { truth: "real", action: makeIntent(INTENT.OPEN_COMMAND, { verseId: scene.verseId }) } : null,
    createControl,
    ownerSetupControl,
    nowMs: HARNESS_NOW_MS,
  };
}

// The full harness scene list: the built catalog plus synthetic typed-error
// review scenes (§16.2 requires a typed 503/unavailable frame).
export function buildHarnessScenes() {
  const catalog = buildSceneCatalog();
  const byId = new Map(catalog.map((s) => [s.id, s]));

  const synthetic = [
    { id: "HARNESS-503-UNAVAILABLE", base: "SB-CORE-OWNER-NORMAL-1440", httpErrorStatus: 503, title: "Typed 503 — wall unavailable", group: "network" },
    { id: "HARNESS-429-RATELIMIT", base: "SB-CORE-MEMBER-BUSY-UNREAD-1440", httpErrorStatus: 429, title: "Typed 429 — bounded retry", group: "network" },
    { id: "HARNESS-403-DENIED", base: "SB-POLICY-PRIVATE-OUTSIDER", httpErrorStatus: 403, title: "Typed 403 — access denied", group: "policy" },
  ];

  const rows = catalog.map((scene) => ({
    id: scene.id,
    title: scene.title,
    group: scene.group,
    viewports: scene.viewports,
    reference: scene.reference,
    props: scene.reference ? null : sceneToShellProps(scene),
    scene,
  }));

  for (const syn of synthetic) {
    const base = byId.get(syn.base);
    if (!base) continue;
    // A hard failure (503/403) yields no wall AND no stage so the shell shows a
    // single honest full-panel state — never a per-card fallback. 429 keeps
    // content and layers a bounded-retry banner over it.
    const stripContent = syn.httpErrorStatus !== 429;
    rows.push({
      id: syn.id,
      title: syn.title,
      group: syn.group,
      viewports: ["1440"],
      reference: false,
      props: sceneToShellProps(
        { ...base, adapters: { ...base.adapters, wall: null, ...(stripContent ? { stage: null } : {}) } },
        { httpErrorStatus: syn.httpErrorStatus },
      ),
      scene: base,
    });
  }

  // The R7 live dock is gone: its "see another channel at a glance" job is now
  // carried inline by every wall node's own activity stream, so there is no
  // second surface (and no per-node Dock control) left to stage here.

  return rows;
}
