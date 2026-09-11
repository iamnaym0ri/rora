// Channel Hub Profile Overlay — FIXTURE_ONLY deterministic scenes.
//
// TEST-ONLY. This module is reached exclusively from `profile-harness.html`,
// which is not a `vite build` input, so nothing here enters the production
// bundle.
//
// Every scene is a REAL server envelope shape driven through the REAL safe
// adapter — the harness never hand-builds a view model, so a scene that renders
// here proves the adapter accepts it. Fixture provenance is deterministic: no
// clock, no randomness, no network, and no real member data.

import { toProfileView } from "../profileContract.js";
import { PROFILE_STATE } from "../profileController.js";

const GENERATED_AT = "2026-07-30T00:00:00.000Z";

// Fixture pictures are SAME-ORIGIN files served by the Vite dev server, not
// `data:` URIs — the production safe adapter refuses `data:` sources outright,
// so a data-URI fixture would silently prove nothing about picture rendering.
// They are byte-stable, so screenshot diffs measure layout rather than network
// luck, and they never reach `dist` because nothing in the production entry
// imports them.
const FIXTURE_BASE = "/src/blocks/features/channel-hub/profile/__harness__";
const AVATAR = `${FIXTURE_BASE}/fixture-avatar.svg`;
const BANNER = `${FIXTURE_BASE}/fixture-banner.svg`;

function envelope({
  displayName = "Rhea Sundermann",
  publicIdentifier = "ch-41-501",
  avatar = "available",
  banner = "available",
  bio = "Night-shift signal operator. I keep the quiet channels tidy and I answer faster than I should.",
  music = { note: "Mostly ambient at 3am.", favoriteArtists: ["Grouper", "Tim Hecker", "Loscil"], favoriteGenres: ["ambient", "drone", "modern classical"] },
  displayRole = "member",
  membershipState = "active",
  presence = "active",
  joinedAt = "2026-03-04T10:00:00.000Z",
  paint = null,
  relationship = "member",
  editableFields = [],
  availableActions = [],
  bioAvailability = null,
  musicAvailability = null,
  subaccountId = 7001,
} = {}) {
  return {
    kind: "channel_hub.member_profile",
    version: 1,
    verseId: 41,
    subaccountId,
    identity: {
      displayName,
      ...(publicIdentifier ? { publicIdentifier } : {}),
      avatarAvailability: avatar,
      ...(avatar === "available"
        ? { avatarDescriptor: { mediaRef: "a1b2c3d4a1b2c3d4", rendition: "avatar.sq", src: AVATAR } }
        : {}),
      bannerAvailability: banner,
      ...(banner === "available"
        ? { bannerDescriptor: { mediaRef: "b1b2c3d4b1b2c3d4", rendition: "banner.wide", src: BANNER } }
        : {}),
    },
    content: {
      ...(bio ? { bio } : {}),
      ...(bioAvailability ? { bioAvailability } : {}),
      ...(music ? { music } : {}),
      ...(musicAvailability ? { musicAvailability } : {}),
    },
    membership: {
      ...(displayRole ? { displayRole } : {}),
      membershipState,
      ...(joinedAt ? { joinedAt } : {}),
      ...(presence ? { presence } : {}),
    },
    appearance: paint
      ? { appearanceSource: "member_override", profileBackgroundPaint: paint }
      : { appearanceSource: "recipe_default" },
    viewer: { relationship, editableFields, availableActions },
    freshness: { generatedAt: GENERATED_AT, profileRevision: 4 },
  };
}

const OWNER_ACTIONS = [
  { id: "member.mute", label: "Mute member", severity: "elevated", confirm: true },
  { id: "member.kick", label: "Remove from Verse", severity: "destructive", confirm: true },
  { id: "member.ban", label: "Ban member", severity: "destructive", confirm: true },
];

const MOD_ACTIONS = [
  { id: "member.mute", label: "Mute member", severity: "elevated", confirm: true },
  { id: "member.kick", label: "Remove from Verse", severity: "destructive", confirm: true },
];

const SELF_ACTIONS = [{ id: "profile.edit", label: "Edit profile", severity: "primary" }];

const SELF_FIELDS = [
  "identity.displayName",
  "identity.avatar",
  "identity.banner",
  "content.bio",
  "content.music",
  "appearance.profileBackgroundPaint",
];

function ready(payload, { stale = false, notice = null } = {}) {
  const view = toProfileView(payload);
  return {
    state: view && (view.membership.membershipState === "removed" || view.viewer.relationship === "unavailable")
      ? PROFILE_STATE.PERMANENT_UNAVAILABLE
      : PROFILE_STATE.READY_VIEW,
    target: { verseId: 41, subaccountId: payload.subaccountId },
    view,
    notice,
    stale,
    editRequested: false,
    isOpen: true,
  };
}

export const PROFILE_SCENES = Object.freeze({
  // ── Viewer matrix ──────────────────────────────────────────────────────
  self: {
    label: "Self · full",
    snapshot: ready(envelope({ relationship: "self", editableFields: SELF_FIELDS, availableActions: SELF_ACTIONS })),
  },
  ownerViewingMember: {
    label: "Owner → member",
    snapshot: ready(envelope({ relationship: "owner", availableActions: OWNER_ACTIONS })),
  },
  moderatorViewingMember: {
    label: "Moderator → member",
    snapshot: ready(envelope({ relationship: "moderator", availableActions: MOD_ACTIONS })),
  },
  member: {
    label: "Ordinary member",
    snapshot: ready(envelope({ relationship: "member" })),
  },
  restricted: {
    label: "Restricted viewer",
    snapshot: ready(envelope({
      relationship: "restricted",
      avatar: "absent",
      banner: "absent",
      bio: null,
      music: null,
      joinedAt: null,
      presence: null,
    })),
  },
  removed: {
    label: "Removed target · tombstone",
    snapshot: ready(envelope({
      relationship: "unavailable",
      displayName: "Former member",
      membershipState: "removed",
      avatar: "absent",
      banner: "absent",
      bio: null,
      music: null,
      publicIdentifier: null,
      displayRole: null,
      presence: null,
      joinedAt: null,
    })),
  },

  // ── Content matrix ─────────────────────────────────────────────────────
  minimal: {
    label: "Minimal · no banner, avatar, bio or music",
    snapshot: ready(envelope({
      displayName: "Ko",
      avatar: "absent",
      banner: "absent",
      bio: null,
      music: null,
      presence: null,
      relationship: "member",
    })),
  },
  ownerRole: {
    label: "Owner chip · dense music",
    snapshot: ready(envelope({
      displayName: "Idris Vale",
      displayRole: "owner",
      publicIdentifier: "ch-41-900",
      music: {
        note: "Records that sound like weather.",
        favoriteArtists: ["Grouper", "Tim Hecker", "Loscil", "Stars of the Lid", "William Basinski"],
        favoriteGenres: ["ambient", "drone", "modern classical", "field recording", "minimalism"],
      },
    })),
  },
  longContent: {
    label: "Long name, identifier and biography",
    snapshot: ready(envelope({
      displayName: "Aleksandrina Constantinescu-Whitfield the Third",
      publicIdentifier: "ch-41-000000000000000000501-anon-9f3c2e",
      bio: "I run the late shift on the quiet channels and I have opinions about everything that happens after midnight. "
        + "If a thread goes sideways I will usually be the one who notices first, and I will absolutely tell you about it "
        + "at length, with citations, in a tone that suggests I have been awake for a very long time. This biography is "
        + "deliberately long so the five-line clamp and its in-place expand can be proven at every viewport we support.",
    })),
  },
  withheld: {
    label: "Moderation withheld",
    snapshot: ready(envelope({
      relationship: "member",
      banner: "unavailable",
      bio: null,
      bioAvailability: "unavailable",
      music: null,
      musicAvailability: "unavailable",
    })),
  },

  // ── Canvas ─────────────────────────────────────────────────────────────
  canvasSolid: {
    label: "Canvas · solid",
    snapshot: ready(envelope({
      relationship: "member",
      paint: { mode: "solid", color: "#141018" },
    })),
  },
  canvasLinear: {
    label: "Canvas · linear gradient",
    snapshot: ready(envelope({
      relationship: "member",
      paint: {
        mode: "linear_gradient",
        angle: 135,
        stops: [
          { position: 0, color: "#160E12" },
          { position: 0.55, color: "#101018" },
          { position: 1, color: "#0A1014" },
        ],
      },
    })),
  },
  canvasRadial: {
    label: "Canvas · radial gradient",
    snapshot: ready(envelope({
      relationship: "member",
      paint: {
        mode: "radial_gradient",
        shape: "ellipse",
        focalPoint: { x: 0.3, y: 0.2 },
        stops: [{ position: 0, color: "#1C1420" }, { position: 1, color: "#08080B" }],
      },
    })),
  },
  canvasRejected: {
    label: "Canvas · rejected paint falls back to inherited",
    // An unsanctioned colour and an out-of-range angle. The adapter refuses the
    // whole paint, so the surface renders its inherited treatment.
    snapshot: ready(envelope({
      relationship: "member",
      paint: { mode: "linear_gradient", angle: 361, stops: [{ position: 0, color: "oklch(0.9 0 0)" }, { position: 1, color: "#FFFFFF" }] },
    })),
  },

  // ── System states ──────────────────────────────────────────────────────
  loading: {
    label: "Loading",
    snapshot: {
      state: PROFILE_STATE.LOADING,
      target: { verseId: 41, subaccountId: 7001 },
      view: null,
      notice: null,
      stale: false,
      editRequested: false,
      isOpen: true,
    },
  },
  stale: {
    label: "Offline with known content · stale",
    snapshot: ready(envelope({ relationship: "member" }), {
      stale: true,
      notice: { tone: "polite", word: "OFFLINE", text: "You're offline. Showing what was last loaded." },
    }),
  },
  denied: {
    label: "Permanent denial",
    snapshot: {
      state: PROFILE_STATE.PERMANENT_UNAVAILABLE,
      target: { verseId: 41, subaccountId: 7001 },
      view: null,
      notice: { tone: "assertive", word: "UNAVAILABLE", text: "This profile isn't available to you." },
      stale: false,
      editRequested: false,
      isOpen: true,
    },
  },
  notAMember: {
    label: "Applicant · no subaccount",
    snapshot: {
      state: PROFILE_STATE.PERMANENT_UNAVAILABLE,
      target: null,
      view: null,
      notice: { tone: "polite", word: "NOT A MEMBER", text: "This person doesn't have a profile in this Verse yet." },
      stale: false,
      editRequested: false,
      isOpen: true,
    },
  },

  // ── Edit mode ──────────────────────────────────────────────────────────
  // Each of these opens straight into the editor so a frame can be captured
  // without a scripted interaction.
  editClean: {
    label: "EDIT · clean",
    startEditing: true,
    snapshot: ready(envelope({ relationship: "self", editableFields: SELF_FIELDS, availableActions: SELF_ACTIONS })),
  },
  editCanvas: {
    label: "EDIT · canvas studio",
    startEditing: true,
    snapshot: ready(envelope({
      relationship: "self",
      editableFields: SELF_FIELDS,
      availableActions: SELF_ACTIONS,
      paint: {
        mode: "linear_gradient",
        angle: 135,
        stops: [{ position: 0, color: "#160E12" }, { position: 1, color: "#0A1014" }],
      },
    })),
  },
  editSaving: {
    label: "EDIT · save pending",
    startEditing: true,
    editState: PROFILE_STATE.SAVE_PENDING,
    snapshot: ready(envelope({ relationship: "self", editableFields: SELF_FIELDS, availableActions: SELF_ACTIONS })),
  },
  editConflict: {
    label: "EDIT · revision conflict",
    startEditing: true,
    editState: PROFILE_STATE.SAVE_CONFLICT,
    conflictRevision: 9,
    snapshot: ready(envelope({ relationship: "self", editableFields: SELF_FIELDS, availableActions: SELF_ACTIONS })),
  },
  editFailed: {
    label: "EDIT · save failed",
    startEditing: true,
    editState: PROFILE_STATE.SAVE_FAILED,
    saveError: { field: "content.bio", message: "Too long by 12 characters. Trim to 400 or fewer." },
    snapshot: ready(envelope({ relationship: "self", editableFields: SELF_FIELDS, availableActions: SELF_ACTIONS })),
  },
  editOffline: {
    label: "EDIT · offline with draft",
    startEditing: true,
    editState: PROFILE_STATE.OFFLINE_WITH_DRAFT,
    snapshot: ready(envelope({ relationship: "self", editableFields: SELF_FIELDS, availableActions: SELF_ACTIONS })),
  },
  editAuthorityLost: {
    label: "EDIT · authority lost",
    startEditing: true,
    editState: PROFILE_STATE.AUTHORITY_LOST,
    snapshot: ready(envelope({ relationship: "self", editableFields: SELF_FIELDS, availableActions: SELF_ACTIONS })),
  },
  editNarrowFields: {
    label: "EDIT · only one granted field",
    startEditing: true,
    snapshot: ready(envelope({
      relationship: "self",
      editableFields: ["content.bio"],
      availableActions: SELF_ACTIONS,
    })),
  },
});

export const PROFILE_SCENE_KEYS = Object.freeze(Object.keys(PROFILE_SCENES));
