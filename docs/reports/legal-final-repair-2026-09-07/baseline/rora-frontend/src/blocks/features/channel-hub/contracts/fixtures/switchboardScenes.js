// Channel Hub Switchboard — canonical scenario catalog (Phase 4A-R1B).
//
// FIXTURE_ONLY. Each scene is a coherent whole-scene composition with a
// vocabulary descriptor (scenario metadata, kept OUT of the adapter payloads),
// an actor label, viewport set, acceptance tags, the safe adapter payloads it
// exercises, and its expected visible / hidden / unavailable / deferred behavior.
//
// Scene metadata (actor, controlTruth, presentation, responsive) is NEVER
// authority. It cannot enter an adapter payload — the R1A adapter validator bans
// those keys, and the privacy/authority tests assert the separation.

import {
  HUB_FIXTURE_VOCABULARY_VERSION,
  HUB_DENSE_FIXTURE_MINIMUMS,
} from "../fixtureVocabulary.js";
import { HUB_ACTION_INTENT, HUB_CONTROL_TRUTH } from "../adapterContracts.js";
import { HUB_FALLBACK_REASON } from "../semanticState.js";
import { createIdSpace, deepFreeze } from "./fixtureFactory.js";
import {
  buildWallAdapter,
  buildStageAdapter,
  buildPeopleFrontend,
  buildPeopleBackend,
  buildPresenceFrontend,
  buildPresenceBackend,
  buildMaterialAdapter,
  buildReferencesAdapter,
  buildCommandFrontend,
  buildCommandBackend,
  buildSendAction,
  buildSendReceipt,
  frontendControl,
  BACKEND_CONTROL_TRUTH,
} from "./adapterFixtures.js";

export const SCENE_CATALOG_VERSION = 1;

const DEFAULT_DESCRIPTOR = Object.freeze({
  version: HUB_FIXTURE_VOCABULARY_VERSION,
  fixtureOnly: true,
  load: "normal",
  content: "link",
  actor: "member",
  channel: "readable",
  network: "initial",
  navigation: "first",
  controlTruth: "real",
  responsive: "1440",
  presentation: "canonical_metadata",
  scale: { channels: 8, messages: 80, members: 24 },
});

function desc(overrides = {}) {
  const merged = { ...DEFAULT_DESCRIPTOR, ...overrides };
  if (merged.load === "dense") {
    merged.scale = { ...HUB_DENSE_FIXTURE_MINIMUMS, ...(overrides.scale || {}) };
  } else if (overrides.scale) {
    merged.scale = { ...DEFAULT_DESCRIPTOR.scale, ...overrides.scale };
  } else {
    merged.scale = { ...DEFAULT_DESCRIPTOR.scale };
  }
  return merged;
}

// A standard three-room readable wall for populated scenes.
function normalWallSpec(overrides = {}) {
  return {
    cursor: null,
    nextCursor: true,
    rooms: [
      { channels: [{ withUnread: true, withPresence: true }, { withMedia: true }, {}] },
      { channels: [{ readPolicy: "mod", withUnread: true }, {}] },
      { channels: [{ withPresence: true }, {}] },
    ],
    ...overrides,
  };
}

// The catalog. Order matters only for deterministic verseId assignment.
const SCENE_SPECS = [
  // ---- 8.1 Core domain scenes ----
  {
    id: "SB-CORE-OWNER-NORMAL-1440",
    group: "core",
    title: "Owner · normal · populated · 1440",
    descriptor: desc({ actor: "owner", load: "normal", responsive: "1440" }),
    actor: "owner",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["canonical", "domain-first", "command-single", "context-contextual"],
    wall: normalWallSpec(),
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 8, controls: [{ truth: BACKEND_CONTROL_TRUTH.REAL, intent: "send_message" }] },
    peopleBackend: { memberCount: 8, activeCount: 3 },
    material: { count: 2, roomIndex: 0, channelIndex: 0 },
    references: { roomIndex: 0, channelIndex: 0, count: 2 },
    commandBackend: { commandCount: 3 },
    controlsFE: [
      { slot: "create_channel_owner", truth: HUB_CONTROL_TRUTH.REAL, intent: HUB_ACTION_INTENT.OPEN_COMMAND },
      { slot: "retry", truth: HUB_CONTROL_TRUTH.HONESTLY_UNAVAILABLE, reason: "Retry has no authoritative duplicate suppression until R4." },
    ],
    expect: {
      visible: ["domain mast", "living node wall", "primary stage", "contextual People/Material/Reference", "single universal Command launcher"],
      hidden: ["permanent member rail"],
      unavailable: ["retry", "reactions", "mark unread", "attachment promotion"],
      deferred: ["secondary dock (R7)"],
    },
  },
  {
    id: "SB-CORE-MEMBER-BUSY-UNREAD-1440",
    group: "core",
    title: "Member · busy · unread variation · 1440",
    descriptor: desc({ actor: "member", load: "busy", responsive: "1440" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["lively", "unread-noncolor", "no-fake-activity"],
    wall: {
      nextCursor: true,
      rooms: [
        { channels: [{ withUnread: true, withPresence: true }, { withUnread: true, withMedia: true }, { withUnread: true }] },
        { channels: [{ withUnread: true, withPresence: true }, {}] },
      ],
    },
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 12, controls: [{ truth: BACKEND_CONTROL_TRUTH.REAL, intent: "send_message" }] },
    presenceBackend: { roomIndex: 0, channelIndex: 0, activeCount: 6, miniCount: 4 },
    expect: {
      visible: ["unread embers with non-color pairing", "bounded presence minis"],
      hidden: [],
      unavailable: [],
      deferred: ["dock"],
    },
  },
  {
    id: "SB-CORE-BURST-DENSE-1440",
    group: "core",
    title: "Burst · dense · 1440",
    descriptor: desc({ actor: "member", load: "dense", content: "attachment", responsive: "1440" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["good-complexity", "virtualization", "bounded-density", "no-overflow"],
    // 30 readable channels across 6 rooms of 5 — demonstrates 30-channel density
    // within schema caps. Descriptor.scale declares the full R2 stress target
    // (30 channels / 500 messages / 200 members); payloads stay bounded.
    wall: {
      nextCursor: true,
      rooms: Array.from({ length: 6 }, () => ({
        channels: Array.from({ length: 5 }, (_unused, c) => ({
          withUnread: c % 2 === 0,
          withPresence: c % 3 === 0,
          withMedia: c % 4 === 0,
        })),
      })),
    },
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 100, withAttachment: true, nextCursor: true, controls: [{ truth: BACKEND_CONTROL_TRUTH.REAL, intent: "send_message" }] },
    peopleBackend: { memberCount: 100, activeCount: 12, activeMiniCount: 12 },
    presenceBackend: { roomIndex: 0, channelIndex: 0, activeCount: 12, miniCount: 12 },
    expect: {
      visible: ["channel differentiation", "media hints", "bounded member minis"],
      hidden: [],
      unavailable: [],
      deferred: ["dock"],
    },
  },
  {
    id: "SB-CORE-BURST-1440",
    group: "core",
    title: "Burst · lively (not dense) · 1440",
    descriptor: desc({ actor: "member", load: "burst", responsive: "1440" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["lively", "energetic-not-desperate", "no-fake-activity"],
    wall: {
      nextCursor: true,
      rooms: [
        { channels: [{ withUnread: true, withPresence: true, withMedia: true }, { withUnread: true, withPresence: true }, { withUnread: true }] },
        { channels: [{ withUnread: true, withPresence: true }, { withMedia: true }] },
      ],
    },
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 20, controls: [{ truth: BACKEND_CONTROL_TRUTH.REAL, intent: "send_message" }] },
    presenceBackend: { roomIndex: 0, channelIndex: 0, activeCount: 9, miniCount: 6 },
    expect: {
      visible: ["louder wall from real activity", "JUMP-style unread awareness"],
      hidden: ["fabricated activity or motion"],
      unavailable: [],
      deferred: ["dock"],
    },
  },
  {
    id: "SB-CORE-FIRST-ENTRY-OWNER-EMPTY",
    group: "core",
    title: "First-entry owner · empty (calm setup)",
    descriptor: desc({ actor: "owner", load: "empty", network: "empty", navigation: "first" }),
    actor: "owner",
    viewports: ["1440", "390"],
    phaseOwner: "R3",
    acceptanceTags: ["calm-empty", "truthful-setup", "no-fake-activity"],
    wall: { rooms: [{ channels: [{ quiet: true }] }] },
    controlsFE: [
      { slot: "owner_setup", truth: HUB_CONTROL_TRUTH.REAL, intent: HUB_ACTION_INTENT.OPEN_COMMAND },
    ],
    semantic: { mode: "resolve", urlCandidate: "none", resume: null, authorize: "deny", expect: { view: "floor", entryMode: "first", fallbackReason: null } },
    expect: {
      visible: ["calm empty floor", "truthful owner setup guidance"],
      hidden: ["fake members", "fake messages", "fabricated activity"],
      unavailable: [],
      deferred: [],
    },
  },
  {
    id: "SB-CORE-FIRST-ENTRY-VISITOR-SPARSE",
    group: "core",
    title: "First-entry visitor · sparse",
    descriptor: desc({ actor: "visitor", load: "empty", network: "empty", navigation: "first" }),
    actor: "visitor",
    viewports: ["1440", "390"],
    phaseOwner: "R3",
    acceptanceTags: ["visitor", "no-owner-setup", "no-attention-begging"],
    wall: { rooms: [{ channels: [{ quiet: true }, { quiet: true }] }] },
    semantic: { mode: "resolve", urlCandidate: "none", resume: null, authorize: "deny", expect: { view: "floor", entryMode: "first", fallbackReason: null } },
    expect: {
      visible: ["domain as a whole"],
      hidden: ["owner-only setup controls", "attention-begging empty copy"],
      unavailable: [],
      deferred: [],
    },
  },
  {
    id: "SB-CORE-RETURNING-MEMBER-RESUME",
    group: "core",
    title: "Returning member · authorized resume",
    descriptor: desc({ actor: "member", navigation: "resume" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["resume", "server-reauthorized"],
    semantic: { mode: "resolve", urlCandidate: "none", resume: { roomIndex: 1, channelIndex: 1 }, authorize: "grant_exact", expect: { view: "channel", entryMode: "resume", fallbackReason: null } },
    expect: { visible: ["last authorized channel resumed"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-CORE-AUTHORIZED-DEEP-LINK",
    group: "core",
    title: "Authorized deep link wins over resume",
    descriptor: desc({ actor: "member", navigation: "valid_deep_link" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["deep-link", "precedence"],
    semantic: { mode: "resolve", urlCandidate: { roomIndex: 0, channelIndex: 1 }, resume: { roomIndex: 2, channelIndex: 0 }, authorize: "grant_exact", expect: { view: "channel", entryMode: "deep_link", fallbackReason: null } },
    expect: { visible: ["exact deep-link channel target"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-CORE-INVALID-ARCHIVED-FALLBACK",
    group: "core",
    title: "Invalid / archived target → first-entry floor",
    descriptor: desc({ actor: "member", channel: "archived", navigation: "archived_target", network: "typed_denial" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["fallback", "content-free-explanation"],
    semantic: { mode: "resolve", urlCandidate: { roomIndex: 0, channelIndex: 0 }, resume: null, authorize: "deny_archived", expect: { view: "floor", entryMode: "first", fallbackReason: HUB_FALLBACK_REASON.ARCHIVED_TARGET } },
    expect: { visible: ["safe floor", "content-free explanation"], hidden: ["archived target content"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-CORE-CROSS-VERSE-FALLBACK",
    group: "core",
    title: "Cross-Verse target → fail-closed floor (no leak)",
    descriptor: desc({ actor: "member", navigation: "cross_verse_id", network: "typed_denial" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["cross-verse", "no-leak", "fail-closed"],
    semantic: { mode: "resolve", urlCandidate: { roomIndex: 0, channelIndex: 0 }, resume: null, authorize: "deny_cross_verse", expect: { view: "floor", entryMode: "first", fallbackReason: HUB_FALLBACK_REASON.CROSS_VERSE_TARGET } },
    expect: { visible: ["safe floor"], hidden: ["foreign names/snippets/minis/resource/policy labels"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-NAV-INVALID-ID-FALLBACK",
    group: "core",
    title: "Malformed URL id → floor",
    descriptor: desc({ actor: "member", navigation: "invalid_id", network: "typed_denial" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["invalid-id", "fail-closed"],
    semantic: { mode: "resolve", urlCandidate: "malformed", resume: null, authorize: "deny", expect: { view: "floor", entryMode: "first", fallbackReason: HUB_FALLBACK_REASON.INVALID_ID } },
    expect: { visible: ["safe floor"], hidden: ["any target content"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-NAV-HISTORY-BACK",
    group: "core",
    title: "Browser Back — no trap, global exit allowed",
    descriptor: desc({ actor: "member", navigation: "back" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["native-history", "no-back-trap"],
    semantic: { mode: "history", cause: "history_traversal", expect: { method: "none", trapBack: false, allowGlobalExit: true } },
    expect: { visible: ["native back to prior floor/channel"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-NAV-HISTORY-FORWARD",
    group: "core",
    title: "Channel switch — push, no trap",
    descriptor: desc({ actor: "member", navigation: "forward" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["native-history", "push"],
    semantic: { mode: "history", cause: "user_navigation", from: "", target: { roomIndex: 0, channelIndex: 0 }, expect: { method: "push", trapBack: false, allowGlobalExit: true } },
    expect: { visible: ["forward/push navigation"], hidden: [], unavailable: [], deferred: [] },
  },

  // ---- 8.2 Policy and privacy scenes ----
  {
    id: "SB-POLICY-PRIVATE-MEMBER",
    group: "policy",
    title: "Private channel · authorized member",
    descriptor: desc({ actor: "member", channel: "private_member", content: "long_messages" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R2",
    acceptanceTags: ["private-authorized", "exact-permitted-content"],
    wall: { rooms: [{ channels: [{ readPolicy: "members", withUnread: true }] }] },
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 6, controls: [{ truth: BACKEND_CONTROL_TRUTH.REAL, intent: "send_message" }] },
    expect: { visible: ["exact permitted safe content"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-POLICY-PRIVATE-OUTSIDER",
    group: "policy",
    title: "Private channel · outsider (omit or content-free locked)",
    descriptor: desc({ actor: "outsider", channel: "private_outsider", content: "restricted_item", network: "typed_denial", controlTruth: "permission_hidden" }),
    actor: "outsider",
    viewports: ["1440"],
    phaseOwner: "R2",
    acceptanceTags: ["private-outsider", "content-free", "no-leak"],
    // Two readable rooms plus a locked placeholder proving omission vs content-free lock.
    wall: {
      rooms: [
        { channels: [{ withUnread: true }, { locked: true }] },
        { channels: [{ locked: true }] },
      ],
    },
    semantic: { mode: "resolve", urlCandidate: { roomIndex: 1, channelIndex: 0 }, resume: null, authorize: "deny_private", expect: { view: "floor", entryMode: "first", fallbackReason: HUB_FALLBACK_REASON.PRIVATE_DENIED } },
    expect: {
      visible: ["readable channels only"],
      hidden: ["private channel content, people, media, resources, labels, hidden counts"],
      unavailable: [],
      deferred: [],
    },
  },
  {
    id: "SB-POLICY-POSTING-DISABLED-READONLY",
    group: "policy",
    title: "Posting disabled / read-only stage",
    descriptor: desc({ actor: "member", channel: "posting_disabled", controlTruth: "honestly_unavailable" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["read-only", "no-fake-send"],
    wall: { rooms: [{ channels: [{ postingState: "read_only" }, { postingState: "disabled" }] }] },
    stage: {
      roomIndex: 0,
      channelIndex: 0,
      messageCount: 5,
      controls: [{ id: "fixture.control.compose", label: "Send", truth: BACKEND_CONTROL_TRUTH.UNAVAILABLE, reason: "Posting is disabled in this channel." }],
    },
    controlsFE: [
      { slot: "compose", truth: HUB_CONTROL_TRUTH.HONESTLY_UNAVAILABLE, reason: "Posting is disabled in this channel." },
    ],
    expect: { visible: ["readable stage"], hidden: [], unavailable: ["composer send"], deferred: [] },
  },
  {
    id: "SB-POLICY-TYPED-DENIAL",
    group: "policy",
    title: "Typed denial · generic fail-closed",
    descriptor: desc({ actor: "denied", channel: "private_outsider", network: "typed_denial", controlTruth: "permission_hidden", content: "restricted_item" }),
    actor: "denied",
    viewports: ["1440", "390"],
    phaseOwner: "R3",
    acceptanceTags: ["typed-denial", "content-free", "fail-closed"],
    semantic: { mode: "resolve", urlCandidate: { roomIndex: 0, channelIndex: 0 }, resume: null, authorize: "deny_private", expect: { view: "floor", entryMode: "first", fallbackReason: HUB_FALLBACK_REASON.PRIVATE_DENIED } },
    expect: { visible: ["generic content-free denial"], hidden: ["any protected content"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-POLICY-INACTIVE-MEMBER",
    group: "policy",
    title: "Inactive member (no presence/role implication)",
    descriptor: desc({ actor: "inactive", channel: "readable", controlTruth: "permission_hidden" }),
    actor: "inactive",
    viewports: ["1440"],
    phaseOwner: "R5",
    acceptanceTags: ["inactive-membership", "membership-not-presence"],
    peopleBackend: { memberCount: 5, activeCount: 2 },
    peopleFrontend: { memberCount: 5, includeInactive: true },
    expect: { visible: ["membership listing"], hidden: ["active-presence implication for inactive member"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-POLICY-ARCHIVED-CHANNEL",
    group: "policy",
    title: "Archived channel not selectable",
    descriptor: desc({ actor: "member", channel: "archived", navigation: "archived_target", network: "typed_denial" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["archived", "not-selectable", "safe-fallback"],
    wall: { rooms: [{ channels: [{ withUnread: true }] }] },
    semantic: { mode: "resolve", urlCandidate: { roomIndex: 0, channelIndex: 5 }, resume: null, authorize: "deny_archived", expect: { view: "floor", entryMode: "first", fallbackReason: HUB_FALLBACK_REASON.ARCHIVED_TARGET } },
    expect: { visible: ["safe floor fallback"], hidden: ["archived content as active target"], unavailable: [], deferred: [] },
  },

  // ---- 8.3 Content stress scenes ----
  {
    id: "SB-CONTENT-LONG-NAMES",
    group: "content",
    title: "Long domain/room/channel/member names",
    descriptor: desc({ content: "long_names", channel: "readable" }),
    actor: "owner",
    viewports: ["1440", "320"],
    phaseOwner: "R3",
    acceptanceTags: ["truncation", "no-identity-collision"],
    wall: { rooms: [{ channels: [{ long: true, withUnread: true }, { long: true }] }] },
    peopleBackend: { memberCount: 4, activeCount: 1 },
    expect: { visible: ["deterministic truncation/wrapping"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-CONTENT-LONG-MESSAGE",
    group: "content",
    title: "Long message preview vs full stage message",
    descriptor: desc({ content: "long_messages" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["bounded-preview", "full-stage-content"],
    wall: { rooms: [{ channels: [{ long: true, withUnread: true }] }] },
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 4, long: true, controls: [] },
    expect: { visible: ["bounded wall preview", "complete authorized stage content"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-CONTENT-ATTACHMENT-MEDIA",
    group: "content",
    title: "Supported attachment / media preview (metadata only)",
    descriptor: desc({ content: "attachment", channel: "readable" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R2",
    acceptanceTags: ["media-metadata-only", "no-signed-url"],
    wall: { rooms: [{ channels: [{ withMedia: true, withUnread: true }] }] },
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 5, withAttachment: true, controls: [] },
    material: { count: 2, roomIndex: 0, channelIndex: 0 },
    expect: { visible: ["safe media metadata (kind/type/id)"], hidden: ["signed URL", "private asset access"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-CONTENT-LINK",
    group: "content",
    title: "Link content distinct from Resource placement",
    descriptor: desc({ content: "link" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["link-vs-resource"],
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 3, controls: [] },
    material: { count: 1, roomIndex: 0, channelIndex: 0 },
    expect: {
      visible: ["textual link presence in a stage message", "Resource placement in MATERIAL"],
      hidden: [],
      unavailable: [],
      deferred: [],
    },
  },
  {
    id: "SB-CONTENT-REMOVED-RESTRICTED",
    group: "content",
    title: "Removed / restricted item — honest tombstone",
    descriptor: desc({ content: "removed_item", channel: "read_only" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R2",
    acceptanceTags: ["tombstone", "no-removed-content-leak"],
    wall: { rooms: [{ channels: [{ removed: true, withUnread: true }] }] },
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 4, removed: true, controls: [] },
    expect: { visible: ["authorless tombstone marker"], hidden: ["removed content"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-CONTENT-MIXED-CHANNELS",
    group: "content",
    title: "Mixed channel purposes (one Verse, not separate apps)",
    descriptor: desc({ actor: "moderator", load: "busy", channel: "readable" }),
    actor: "moderator",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["one-verse", "channel-differentiation"],
    wall: {
      rooms: [
        { channels: [{ withUnread: true }, { readPolicy: "mod", postingState: "read_only" }] },
        { channels: [{ withMedia: true }, { postingState: "disabled" }] },
      ],
    },
    expect: { visible: ["text / media / announcement / discussion channels as nodes in one Verse"], hidden: [], unavailable: [], deferred: [] },
  },

  // ---- 8.4 Network and failure scenes ----
  {
    id: "SB-NET-INITIAL-LOADING",
    group: "network",
    title: "Initial loading skeleton",
    descriptor: desc({ network: "loading", load: "empty" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["single-skeleton", "no-unauthorized-flash"],
    expect: { visible: ["one coherent startup skeleton"], hidden: ["flash of unauthorized fixture content"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-NET-STALE",
    group: "network",
    title: "Stale but usable (explicit freshness)",
    descriptor: desc({ network: "stale", load: "normal" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R2",
    acceptanceTags: ["stale-marked", "no-fake-presence"],
    wall: { cursor: true, nextCursor: true, rooms: [{ channels: [{ withUnread: true }, {}] }] },
    expect: { visible: ["explicit freshness/staleness status"], hidden: ["pretended current presence"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-NET-OFFLINE",
    group: "network",
    title: "Offline (cached/synthetic, send not falsely available)",
    descriptor: desc({ network: "offline", controlTruth: "honestly_unavailable" }),
    actor: "member",
    viewports: ["1440", "390"],
    phaseOwner: "R4",
    acceptanceTags: ["offline-marked", "send-not-available"],
    controlsFE: [{ slot: "compose", truth: HUB_CONTROL_TRUTH.HONESTLY_UNAVAILABLE, reason: "Offline — send is unavailable." }],
    expect: { visible: ["clearly-marked offline state"], hidden: [], unavailable: ["send"], deferred: [] },
  },
  {
    id: "SB-NET-RECOVERABLE-ERROR",
    group: "network",
    title: "Recoverable read error (truthful retry only where owned)",
    descriptor: desc({ network: "recoverable_error", controlTruth: "error" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R3",
    acceptanceTags: ["error-truthful", "retry-only-where-owned"],
    controlsFE: [{ slot: "wall_reload", truth: HUB_CONTROL_TRUTH.ERROR, reason: "The wall summary could not be loaded." }],
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 3, controls: [{ id: "fixture.control.reload", label: "Reload", truth: BACKEND_CONTROL_TRUTH.ERROR, reason: "The stage could not be loaded." }] },
    expect: { visible: ["truthful recoverable error"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-NET-FAILED-SEND",
    group: "network",
    title: "Failed optimistic send (R4 contract only)",
    descriptor: desc({ network: "recoverable_error", content: "long_messages", controlTruth: "retry" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R4",
    acceptanceTags: ["failed-send", "same-action-key", "retry-deferred"],
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 4, controls: [{ id: "fixture.control.retry", label: "Retry", truth: BACKEND_CONTROL_TRUTH.RETRY, intent: "send_message" }] },
    controlsFE: [{ slot: "retry", truth: HUB_CONTROL_TRUTH.RETRY, intent: HUB_ACTION_INTENT.SEND_MESSAGE }],
    send: { roomIndex: 0, channelIndex: 0, body: "Synthetic failed send body.", reply: true },
    receipt: { status: "failed" },
    expect: {
      visible: ["NOT SENT state", "retry reuses same action key/target/reply/attachment"],
      hidden: [],
      unavailable: ["authoritative duplicate suppression (until R4)"],
      deferred: ["real retry effect (R4)"],
    },
  },
  {
    id: "SB-NET-RECONNECT",
    group: "network",
    title: "Reconnect transition (documented, no live socket)",
    descriptor: desc({ network: "stale", load: "normal" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R4",
    acceptanceTags: ["reconnect-doc", "no-live-socket"],
    wall: { rooms: [{ channels: [{ withUnread: true }] }] },
    expect: { visible: ["reconnect transition expectations documented"], hidden: [], unavailable: [], deferred: [] },
  },

  // ---- 8.5 Context surfaces ----
  {
    id: "SB-CTX-PEOPLE",
    group: "context",
    title: "People — membership vs active presence distinct",
    descriptor: desc({ actor: "member", load: "normal" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R5",
    acceptanceTags: ["membership-vs-presence", "role-label-display-only"],
    peopleBackend: { memberCount: 10, activeCount: 4, activeMiniCount: 4 },
    peopleFrontend: { memberCount: 10 },
    presenceBackend: { roomIndex: 0, channelIndex: 0, activeCount: 4, miniCount: 4 },
    presenceFrontend: { activeCount: 4, miniCount: 4 },
    expect: {
      visible: ["membership count/list", "separately-labeled active presence", "owner/mod/member display labels"],
      hidden: ["membership presented as live presence"],
      unavailable: [],
      deferred: [],
    },
  },
  {
    id: "SB-CTX-MATERIAL",
    group: "context",
    title: "Material — Resource placements (existing vocabulary)",
    descriptor: desc({ actor: "member", content: "attachment" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R5",
    acceptanceTags: ["resource-placement", "existing-authority-vocab"],
    material: { count: 4, roomIndex: 0, channelIndex: 0, controls: [{ id: "fixture.control.promote", label: "Promote attachment", truth: BACKEND_CONTROL_TRUTH.UNAVAILABLE, reason: "Attachment promotion has no complete Resource lifecycle yet." }] },
    expect: { visible: ["channel/Verse Resource placement metadata"], hidden: [], unavailable: ["attachment promotion"], deferred: [] },
  },
  {
    id: "SB-CTX-REFERENCE",
    group: "context",
    title: "Reference — pins/references distinct from Resources & messages",
    descriptor: desc({ actor: "member" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R5",
    acceptanceTags: ["reference-distinct"],
    references: { roomIndex: 0, channelIndex: 0, count: 4 },
    material: { count: 2, roomIndex: 0, channelIndex: 0 },
    expect: { visible: ["pins/references as a distinct concept"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-CTX-COMMAND-HANDOFF",
    group: "context",
    title: "Universal Command handoff (typed deep links only)",
    descriptor: desc({ actor: "owner" }),
    actor: "owner",
    viewports: ["1440"],
    phaseOwner: "R5",
    acceptanceTags: ["single-command", "typed-intent-only", "no-recipe-panel"],
    commandFrontend: { intent: HUB_ACTION_INTENT.OPEN_COMMAND },
    commandBackend: { commandCount: 4 },
    expect: {
      visible: ["typed deep-link/intent payloads to the existing provider"],
      hidden: ["a Channel-Hub-owned Command panel interior"],
      unavailable: [],
      deferred: [],
    },
  },
  {
    id: "SB-CTX-OWNER-CONTRAST",
    group: "context",
    title: "Owner operational contrast (more entry points, not granted)",
    descriptor: desc({ actor: "owner", controlTruth: "real" }),
    actor: "owner",
    viewports: ["1440"],
    phaseOwner: "R5",
    acceptanceTags: ["owner-contrast", "no-fixture-grant"],
    controlsFE: [
      { slot: "create_channel", truth: HUB_CONTROL_TRUTH.REAL, intent: HUB_ACTION_INTENT.OPEN_COMMAND },
      { slot: "member_manage", truth: HUB_CONTROL_TRUTH.REAL, intent: HUB_ACTION_INTENT.OPEN_COMMAND },
    ],
    // The same controls are permission-hidden for a member (proving labels are not authority).
    memberControlsFE: [
      { slot: "create_channel", truth: HUB_CONTROL_TRUTH.PERMISSION_HIDDEN },
      { slot: "member_manage", truth: HUB_CONTROL_TRUTH.PERMISSION_HIDDEN },
    ],
    expect: {
      visible: ["more truthful owner entry points"],
      hidden: ["owner controls for members (permission-hidden)"],
      unavailable: [],
      deferred: [],
    },
  },

  // ---- 8.6 Canonical presentation scenes ----
  {
    id: "SB-PRES-NO-METADATA",
    group: "presentation",
    title: "Missing historical metadata → canonical Switchboard",
    descriptor: desc({ presentation: "no_metadata" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R7C",
    acceptanceTags: ["canonical", "no-metadata"],
    presentation: { axis: "no_metadata", expectedKey: "channel_hub_switchboard_v2" },
    expect: { visible: ["Switchboard runtime"], hidden: ["retired Channel Hub renderer"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-PRES-UNKNOWN-METADATA",
    group: "presentation",
    title: "Unknown historical metadata → canonical Switchboard",
    descriptor: desc({ presentation: "unknown_metadata" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R7C",
    acceptanceTags: ["canonical", "unknown-metadata-inert"],
    presentation: { axis: "unknown_metadata", expectedKey: "channel_hub_switchboard_v2" },
    expect: { visible: ["Switchboard runtime"], hidden: ["retired Channel Hub renderer"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-PRES-OBSOLETE-ENV",
    group: "presentation",
    title: "Obsolete environment value cannot change presentation",
    descriptor: desc({ presentation: "obsolete_env_value" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R7C",
    acceptanceTags: ["canonical", "environment-inert"],
    presentation: { axis: "obsolete_env_value", expectedKey: "channel_hub_switchboard_v2" },
    expect: { visible: ["Switchboard runtime"], hidden: ["retired Channel Hub renderer"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-PRES-CANONICAL",
    group: "presentation",
    title: "Canonical public key → Switchboard",
    descriptor: desc({ presentation: "canonical_metadata" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R7C",
    acceptanceTags: ["canonical", "repository-owned"],
    presentation: { axis: "canonical_metadata", expectedKey: "channel_hub_switchboard_v2" },
    expect: { visible: ["Switchboard runtime"], hidden: ["retired Channel Hub renderer"], unavailable: [], deferred: [] },
  },

  // ---- 10 Responsive recomposition scenes ----
  {
    id: "SB-RESP-1280-COMPACT",
    group: "responsive",
    title: "1280 compact desktop (pane overlays)",
    descriptor: desc({ responsive: "1280", load: "normal" }),
    actor: "member",
    viewports: ["1280"],
    phaseOwner: "R3",
    acceptanceTags: ["pane-overlay", "wall-stage-legible"],
    wall: normalWallSpec(),
    expect: { visible: ["living wall + stage", "context pane overlays"], hidden: [], unavailable: [], deferred: ["dock only if R7 budget supports"] },
  },
  {
    id: "SB-RESP-1024-TABLET",
    group: "responsive",
    title: "1024 tablet/compact",
    descriptor: desc({ responsive: "1024", load: "normal" }),
    actor: "member",
    viewports: ["1024"],
    phaseOwner: "R3",
    acceptanceTags: ["compact-header", "no-inaccessible-control"],
    wall: normalWallSpec(),
    expect: { visible: ["compact header", "coherent wall/stage balance"], hidden: ["split dock"], unavailable: [], deferred: [] },
  },
  {
    id: "SB-RESP-768-RIBBON",
    group: "responsive",
    title: "768 narrow tablet (wall → live ribbon)",
    descriptor: desc({ responsive: "768", load: "busy" }),
    actor: "member",
    viewports: ["768"],
    phaseOwner: "R6",
    acceptanceTags: ["live-ribbon", "stage-primary", "overlays"],
    wall: normalWallSpec(),
    expect: { visible: ["wall as live ribbon", "stage primary", "context surfaces as overlays/sheets"], hidden: [], unavailable: [], deferred: [] },
  },
  {
    id: "SB-RESP-390-PHONE",
    group: "responsive",
    title: "390 phone (bar + chips + floor + sheets + Exit)",
    descriptor: desc({ responsive: "390", load: "normal" }),
    actor: "member",
    viewports: ["390"],
    phaseOwner: "R6",
    acceptanceTags: ["phone-shell", "explicit-exit", "no-desktop-rail"],
    wall: { rooms: [{ channels: [{ withUnread: true }, {}] }] },
    stage: { roomIndex: 0, channelIndex: 0, messageCount: 5, controls: [{ truth: BACKEND_CONTROL_TRUTH.REAL, intent: "send_message" }] },
    expect: {
      visible: ["domain bar", "channel chip strip", "floor/home + channel stage", "bottom sheets", "explicit global Exit"],
      hidden: ["desktop rail squeezed onto mobile"],
      unavailable: [],
      deferred: ["dock (absent below 1280)"],
    },
  },
  {
    id: "SB-RESP-320-SMALL",
    group: "responsive",
    title: "320 small phone (44px targets, no overflow)",
    descriptor: desc({ responsive: "320", content: "long_names", load: "normal" }),
    actor: "member",
    viewports: ["320"],
    phaseOwner: "R6",
    acceptanceTags: ["44px", "no-horizontal-overflow", "exit-reachable"],
    wall: { rooms: [{ channels: [{ long: true, withUnread: true }] }] },
    expect: {
      visible: ["all critical actions reachable at 44px", "long content safe"],
      hidden: ["horizontal page overflow", "clipped Exit/navigation"],
      unavailable: [],
      deferred: [],
    },
  },
  {
    id: "SB-RESP-ZOOM-200",
    group: "responsive",
    title: "200% zoom (phone-equivalent composition)",
    descriptor: desc({ responsive: "zoom_200", load: "normal" }),
    actor: "member",
    viewports: ["zoom_200"],
    phaseOwner: "R6",
    acceptanceTags: ["zoom-adopts-phone", "focus-order-coherent"],
    wall: { rooms: [{ channels: [{ withUnread: true }] }] },
    expect: { visible: ["phone-equivalent composition", "coherent keyboard/focus order"], hidden: ["truncated desktop geometry"], unavailable: [], deferred: [] },
  },

  // ---- 8.7 Deferred design scenes (REFERENCE_ONLY — never runtime fixtures) ----
  {
    id: "SB-DEFERRED-R7-DOCK-REFERENCE",
    group: "deferred",
    title: "DEFERRED_R7_DOCK_REFERENCE (not a runtime fixture)",
    descriptor: desc({ controlTruth: "deferred" }),
    actor: "member",
    viewports: ["1440"],
    phaseOwner: "R7",
    reference: true,
    acceptanceTags: ["deferred", "no-active-dock", "no-second-composer"],
    controlsFE: [{ slot: "dock", truth: HUB_CONTROL_TRUTH.DEFERRED, reason: "The secondary dock is authorized no earlier than R7." }],
    dockReference: {
      note: "Design exploration shows a second live thread. R1A's semantic validator intentionally rejects an active dock; state stays {status:'inactive', target:null}.",
      constraints: ["not a runtime fixture", "not contract-valid active state", "no second composer or subscription", "revisit only after R7 authorization"],
    },
    expect: {
      visible: ["reference note only"],
      hidden: ["active dock", "second composer", "second subscription"],
      unavailable: [],
      deferred: ["secondary dock (R7)"],
    },
  },
];

// Build a single scene deterministically from its spec.
export function buildScene(spec, index) {
  const verseId = 40001 + index;
  const ctx = { sceneId: spec.id, verseId, ids: createIdSpace(verseId) };

  const adapters = {};
  if (spec.wall) adapters.wall = buildWallAdapter(ctx, spec.wall);
  if (spec.stage) adapters.stage = buildStageAdapter(ctx, spec.stage);
  if (spec.peopleFrontend) adapters.peopleFrontend = buildPeopleFrontend(ctx, spec.peopleFrontend);
  if (spec.peopleBackend) adapters.peopleBackend = buildPeopleBackend(ctx, spec.peopleBackend);
  if (spec.presenceFrontend) adapters.presenceFrontend = buildPresenceFrontend(ctx, spec.presenceFrontend);
  if (spec.presenceBackend) adapters.presenceBackend = buildPresenceBackend(ctx, spec.presenceBackend);
  if (spec.material) adapters.material = buildMaterialAdapter(ctx, spec.material);
  if (spec.references) adapters.references = buildReferencesAdapter(ctx, spec.references);
  if (spec.commandFrontend) adapters.commandFrontend = buildCommandFrontend(ctx, spec.commandFrontend);
  if (spec.commandBackend) adapters.commandBackend = buildCommandBackend(ctx, spec.commandBackend);

  const controls = {};
  if (spec.controlsFE) {
    controls.frontend = spec.controlsFE.map((c) => ({
      slot: c.slot,
      control: frontendControl(ctx, 0, 0, c),
    }));
  }
  if (spec.memberControlsFE) {
    controls.memberFrontend = spec.memberControlsFE.map((c) => ({
      slot: c.slot,
      control: frontendControl(ctx, 0, 0, c),
    }));
  }

  const built = {
    id: spec.id,
    group: spec.group,
    title: spec.title,
    verseId,
    actor: spec.actor,
    viewports: [...spec.viewports],
    phaseOwner: spec.phaseOwner,
    reference: spec.reference === true,
    acceptanceTags: [...(spec.acceptanceTags || [])],
    descriptor: { ...spec.descriptor, scale: { ...spec.descriptor.scale } },
    adapters,
    controls,
    expect: {
      visible: [...(spec.expect?.visible || [])],
      hidden: [...(spec.expect?.hidden || [])],
      unavailable: [...(spec.expect?.unavailable || [])],
      deferred: [...(spec.expect?.deferred || [])],
    },
  };
  if (spec.send) built.send = buildSendAction(ctx, spec.send);
  if (spec.receipt) {
    built.receipt = buildSendReceipt(ctx, {
      actionKey: built.send ? built.send.actionKey : undefined,
      status: spec.receipt.status,
    });
  }
  if (spec.semantic) built.semantic = buildSemanticProbe(ctx, spec.semantic);
  if (spec.presentation) built.presentation = { ...spec.presentation };
  if (spec.dockReference) built.dockReference = JSON.parse(JSON.stringify(spec.dockReference));
  return built;
}

// Resolve structural room/channel indices in a semantic probe into concrete IDs,
// so the contract test can drive resolveHubSemanticState/decideHubHistoryTransition
// with a synthetic authorizeTarget and assert the expected resolution.
function buildSemanticProbe(ctx, semantic) {
  const probe = { mode: semantic.mode, expect: { ...semantic.expect } };
  if (semantic.mode === "resolve") {
    probe.verseId = ctx.verseId;
    probe.authorize = semantic.authorize;
    if (semantic.urlCandidate === "none") {
      probe.urlCandidate = { present: false, valid: true, roomId: null, channelId: null };
    } else if (semantic.urlCandidate === "malformed") {
      probe.urlCandidate = "?room=abc&channel=-4";
    } else if (semantic.urlCandidate && typeof semantic.urlCandidate === "object") {
      probe.urlCandidate = {
        present: true,
        valid: true,
        roomId: ctx.ids.room(semantic.urlCandidate.roomIndex),
        channelId: ctx.ids.channel(semantic.urlCandidate.roomIndex, semantic.urlCandidate.channelIndex),
      };
    }
    if (semantic.resume) {
      probe.resumePointer = {
        roomId: ctx.ids.room(semantic.resume.roomIndex),
        channelId: ctx.ids.channel(semantic.resume.roomIndex, semantic.resume.channelIndex),
      };
    } else {
      probe.resumePointer = null;
    }
  } else if (semantic.mode === "history") {
    probe.cause = semantic.cause;
    probe.fromSearch = semantic.from || "";
    if (semantic.target) {
      probe.toTarget = {
        view: "channel",
        roomId: ctx.ids.room(semantic.target.roomIndex),
        channelId: ctx.ids.channel(semantic.target.roomIndex, semantic.target.channelIndex),
      };
    } else {
      probe.toTarget = { view: "floor" };
    }
  }
  return probe;
}

// The full built catalog, deterministic and deeply frozen for isolation.
export function buildSceneCatalog() {
  return SCENE_SPECS.map((spec, index) => deepFreeze(buildScene(spec, index)));
}

export const SCENE_SPEC_INDEX = Object.freeze(
  SCENE_SPECS.map((spec, index) => Object.freeze({ id: spec.id, group: spec.group, index }))
);

export const SCENE_IDS = Object.freeze(SCENE_SPECS.map((spec) => spec.id));

// Raw specs are exported for coverage tests (descriptors + expectations) without
// forcing a full deterministic build.
export const RAW_SCENE_SPECS = SCENE_SPECS;
