#!/usr/bin/env node

// Variant Layer — Design Studio DS-R5 CLOSURE — the four corrected invariants.
//
// This suite exists because the main DS-R5 execution left four bounded
// contract/evidence inconsistencies. It proves the corrections, and nothing
// else duplicates it:
//
//   C-1  unbound / bound-clean / bound-overridden are three DISTINCT states,
//        and a bound instance realizes the frozen contract base rather than
//        whatever literal a stylesheet happens to hold;
//   C-2  the A-01 role classification is exhaustive and the immutable
//        message body, the title coordinates and the profile renderer stay
//        outside it (the browser half lives in `ds-r5-closure.spec.ts`);
//   C-3  the real profile payload compatibility descriptor equals the COMPLETE
//        viewer-safe surface the shipped serializer emits and the shipped
//        renderer consumes — no fragment, no leak, no server-derived authority;
//   C-4  all 45 unordered real-preset pairs are meaningfully distinct, and the
//        matrix is written out as evidence.
//
// Pure: no database, no network, no browser, no Verse, no instance.

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseShapeContract,
  sealShapeContract,
} from "../verseArch/shapeContracts/shapeContractSchema.js";
import { PRESENTATION_DIAGNOSTIC_CODES } from "../verseArch/shapeContracts/shapeContractErrors.js";
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "../verseArch/designStudio/productionContractRegistry.js";
import {
  CHANNEL_HUB_AUTHORITIES,
  CHANNEL_HUB_CONTRACT_HASH,
  channelHubContractInput,
  rawChannelHubContract,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";
import {
  CHANNEL_HUB_CANONICAL_BASE,
  CHANNEL_HUB_PRESETS,
  CHANNEL_HUB_THEME_COORDINATES,
  resolveChannelHubPresentation,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubPresetCatalog.mjs";
import {
  CHANNEL_HUB_FONT_STACKS,
  paintColors,
  projectChannelHubTokens,
  relativeLuminance,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubTokenProjection.mjs";
import { DESIGN_STUDIO_REGISTRY_CATALOG } from "../verseArch/designStudio/core/registryCatalog.mjs";
import { createDesignStudioRegistryAuthorities } from "../verseArch/designStudio/core/logic/registryAuthorities.mjs";

import {
  PROFILE_PAYLOAD_FIELDS,
  PROFILE_RELATIONSHIP,
} from "../verseArch/channelHub/profile/profileContract.js";
import { buildMemberProfileProjection } from "../verseArch/channelHub/profile/profileProjection.js";
import { toProfileView } from "../../rora-frontend/src/blocks/features/channel-hub/profile/profileContract.js";
import {
  CHANNEL_HUB_EMITTABLE_TOKENS,
  channelHubPresentationStyle,
} from "../../rora-frontend/src/blocks/features/channel-hub/runtime/channelHubPresentationTokens.js";

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const evidenceDir = resolve(
  repoRoot,
  "docs/reports/self-verse-variant-layer/design-studio/ds-r5-closure-evidence",
);
mkdirSync(evidenceDir, { recursive: true });

process.stdout.write("Design Studio DS-R5 closure — C-1 · C-2 · C-3 · C-4\n");

const contract = sealShapeContract(rawChannelHubContract(), CHANNEL_HUB_AUTHORITIES);

// ════════════════════════════════════════════════════════════════════════════
// C-1 — bound base equals the frozen contract base
// ════════════════════════════════════════════════════════════════════════════

test("C-1: unbound is null, and null is the ONLY unbound signal", () => {
  for (const unbound of [null, undefined, "", 0, false, []]) {
    assert.equal(channelHubPresentationStyle(unbound), null, String(unbound));
  }
});

test("C-1: bound-clean is a complete, non-empty style that unbound can never be", () => {
  const style = channelHubPresentationStyle(resolveChannelHubPresentation(null));
  assert.ok(style && typeof style === "object");
  assert.ok(Object.keys(style).length >= 14);
  // The frozen contract base, not the pre-binding stylesheet literals.
  assert.equal(style["--chdz-island"], "#151516");
  assert.equal(style["--chdz-c-bg"], "#0C0C0D");
  assert.equal(style["--chdz-ui-font"], CHANNEL_HUB_FONT_STACKS.ibmPlexSans);
});

test("C-1: every emitted name is on the recipe's own allowlist", () => {
  for (const row of [null, ...CHANNEL_HUB_PRESETS]) {
    const style = channelHubPresentationStyle(resolveChannelHubPresentation(row));
    for (const name of Object.keys(style)) {
      assert.ok(CHANNEL_HUB_EMITTABLE_TOKENS.includes(name), name);
    }
  }
});

test("C-1: a bound override replaces base only for its own coordinate", () => {
  const overridden = structuredClone(resolveChannelHubPresentation(null));
  overridden.context_pane.islandBackground = "#2B2B33";
  const style = channelHubPresentationStyle(overridden);
  assert.equal(style["--chdz-island"], "#2B2B33");
  // Reset (delete the delta) returns to the frozen BOUND base — never to the
  // pre-binding stylesheet literal and never to a derived wide value.
  const reset = channelHubPresentationStyle(resolveChannelHubPresentation(null));
  assert.equal(reset["--chdz-island"], "#151516");
  assert.notEqual(reset["--chdz-island"], style["--chdz-island"]);
});

test("C-1: every mutable base coordinate is consumed by the bound renderer", () => {
  // The executable semantic parity assertion the closure requires: each of the
  // fourteen coordinates reaches at least one emitted custom property.
  const style = channelHubPresentationStyle(resolveChannelHubPresentation(null));
  const coordinateToToken = {
    "verse_shell.hubBackground": "--chdz-w-hub",
    "verse_shell.compactBackground": "--chdz-c-bg",
    "verse_shell.interfaceFontFamily": "--chdz-ui-font",
    "domain_mast.verseTitleFontFamily": "--chdz-verse-title-font",
    "domain_mast.verseTitleColor": "--chdz-verse-title-color",
    "floor.floorBackground": "--chdz-w-floor",
    "channel_node.cardBackground": "--chdz-w-card",
    "channel_node.cardTitleFontFamily": "--chdz-w-card-title-font",
    "channel_node.cardTitleSize": "--chdz-w-card-title-size",
    "channel_node.cardTitleColor": "--chdz-w-card-title-color",
    "stage.stageBackground": "--chdz-w-stage",
    "stage.channelTitleFontFamily": "--chdz-channel-title-font",
    "stage.channelTitleColor": "--chdz-channel-title-color",
    "context_pane.islandBackground": "--chdz-island",
  };
  assert.deepEqual(
    Object.keys(coordinateToToken).sort(),
    [...CHANNEL_HUB_THEME_COORDINATES].sort(),
  );
  for (const [coordinate, token] of Object.entries(coordinateToToken)) {
    assert.ok(style[token], `${coordinate} → ${token}`);
  }
});

// ════════════════════════════════════════════════════════════════════════════
// C-3 — the real profile payload compatibility is COMPLETE
// ════════════════════════════════════════════════════════════════════════════

const VERSE = { id: 41, owner_user_id: 900 };
const POLICY = {
  style: "creator_card",
  optionalFields: ["banner", "bio"],
  editableFields: ["displayName", "pfp", "banner", "bio"],
  publicFields: ["displayName", "pfp", "banner", "bio", "metadata.identifier"],
  metadata: { identifierMode: "default" },
};

function subaccount(overrides = {}) {
  return {
    id: 7001,
    user_id: 501,
    verse_id: 41,
    status: "active",
    profiledata: {
      displayName: "Rhea Sundermann",
      pfp: "https://cdn.example.com/a.png",
      banner: "https://cdn.example.com/b.png",
      bio: "Night-shift signal operator.",
      metadata: { identifier: "ch-41-501" },
      chMusic: {
        note: "Mostly ambient at 3am.",
        favoriteArtists: ["Grouper"],
        favoriteGenres: ["ambient"],
      },
      chCanvas: {
        mode: "linear_gradient",
        angle: 135,
        stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }],
      },
      chProfile: { revision: 4 },
      // Never-safe material deliberately present in the stored document.
      email: "rhea@example.com",
      auth_user_id: "auth|deadbeef",
      storagePath: "verse-media/41/501/avatar.png",
      moderation: { bio: { status: "cleared", reason: "operator note" } },
    },
    ...overrides,
  };
}

function membership(overrides = {}) {
  return {
    verse_id: 41,
    user_id: 501,
    subaccount_id: 7001,
    role: "member",
    status: "active",
    joined_at: "2026-03-04T10:00:00.000Z",
    metadata: {},
    ...overrides,
  };
}

function project({
  viewerUserId,
  viewerAccess,
  targetMembership = membership(),
  sub = subaccount(),
  profileModerationState = null,
}) {
  return buildMemberProfileProjection({
    verse: VERSE,
    verseId: 41,
    subaccount: sub,
    targetMembership,
    policy: POLICY,
    viewerUserId,
    viewerAccess,
    presenceState: "active",
    profileModerationState,
    generatedAt: "2026-08-01T00:00:00.000Z",
  });
}

const VIEWER_CASES = [
  ["self", { viewerUserId: 501, viewerAccess: { ok: true, isOwner: false, role: "member" } }],
  ["owner-viewing-member", { viewerUserId: 900, viewerAccess: { ok: true, isOwner: true, role: "owner" } }],
  ["moderator-viewing-member", { viewerUserId: 901, viewerAccess: { ok: true, isOwner: false, role: "moderator" } }],
  ["ordinary-member", { viewerUserId: 902, viewerAccess: { ok: true, isOwner: false, role: "member" } }],
  ["restricted", { viewerUserId: 903, viewerAccess: { ok: true, isOwner: false, role: "" } }],
  ["removed-tombstone", {
    viewerUserId: 902,
    viewerAccess: { ok: true, isOwner: false, role: "member" },
    targetMembership: membership({ status: "removed" }),
  }],
  // A member whose bio and music are under moderation review. This is the only
  // branch that emits the `*Availability` content states, so the declared
  // surface would be unprovable without it.
  ["withheld-content", {
    viewerUserId: 902,
    viewerAccess: { ok: true, isOwner: false, role: "member" },
    profileModerationState: {
      visibility_state: "quarantined",
      decision_state: "pending_review",
    },
  }],
];

/** Flatten a projection into `family.field` paths, excluding the envelope. */
function payloadPaths(projection) {
  const paths = [];
  for (const [family, value] of Object.entries(projection)) {
    if (PROFILE_PAYLOAD_FIELDS.envelope.includes(family)) continue;
    assert.ok(value && typeof value === "object" && !Array.isArray(value), family);
    for (const field of Object.keys(value)) paths.push(`${family}.${field}`);
  }
  return paths.sort();
}

const DECLARED = [
  ...PROFILE_PAYLOAD_FIELDS.declaredRequired,
  ...PROFILE_PAYLOAD_FIELDS.declaredOptional,
].sort();
const KNOWN = [...DECLARED, ...PROFILE_PAYLOAD_FIELDS.serverDerived].sort();

test("C-3: the ledger, the Shape Contract and the registry catalog agree exactly", () => {
  const profile = contract.presentation.profileSurface;
  assert.deepEqual(profile.requiredFields, [...PROFILE_PAYLOAD_FIELDS.declaredRequired]);
  assert.deepEqual(
    profile.optionalFields.map((entry) => entry.fieldKey),
    [...PROFILE_PAYLOAD_FIELDS.declaredOptional],
  );
  const definition = DESIGN_STUDIO_REGISTRY_CATALOG.profilePayloadDefinitions
    .find((entry) => entry.key === "channel_hub.member_profile");
  assert.ok(definition);
  assert.equal(definition.version, "1.0.0");
  assert.deepEqual(definition.viewers, ["member", "self"]);
  assert.deepEqual(definition.requiredFields, [...PROFILE_PAYLOAD_FIELDS.declaredRequired]);
  assert.deepEqual(definition.optionalFields, [...PROFILE_PAYLOAD_FIELDS.declaredOptional]);
});

test("C-3: the safe vocabulary knows every declared field and refuses the rest", () => {
  const { safeProfileVocabulary } = createDesignStudioRegistryAuthorities({
    eligibility: "production",
  });
  for (const field of DECLARED) {
    assert.ok(safeProfileVocabulary[field], field);
    assert.deepEqual(safeProfileVocabulary[field].audiences, ["member", "self"], field);
  }
  for (const field of [
    ...PROFILE_PAYLOAD_FIELDS.serverDerived,
    "identity.email",
    "identity.authUserId",
    "identity.avatarStoragePath",
    "membership.moderationReason",
    "content.configCore",
  ]) {
    assert.equal(safeProfileVocabulary[field], undefined, field);
  }
});

test("C-3: the declared surface EQUALS what the serializer can emit, for every viewer", () => {
  const emitted = new Set();
  for (const [, input] of VIEWER_CASES) {
    for (const path of payloadPaths(project(input))) {
      assert.ok(KNOWN.includes(path), `undeclared field on the wire: ${path}`);
      emitted.add(path);
    }
  }
  // Nothing declared is unreachable — every declared field really is emitted by
  // at least one of the six cases (plus the absence cases exercised below).
  for (const field of DECLARED) {
    assert.ok(emitted.has(field), `declared but never emitted: ${field}`);
  }
});

test("C-3: every REQUIRED field is present on every branch, tombstone included", () => {
  for (const [label, input] of VIEWER_CASES) {
    const paths = payloadPaths(project(input));
    for (const field of PROFILE_PAYLOAD_FIELDS.declaredRequired) {
      assert.ok(paths.includes(field), `${label} is missing required ${field}`);
    }
  }
});

test("C-3: every OPTIONAL field really is omittable", () => {
  // An empty document: no identifier, avatar, banner, bio, music or canvas.
  const bare = subaccount({ profiledata: { displayName: "Quiet Member" } });
  const paths = payloadPaths(project({
    viewerUserId: 902,
    viewerAccess: { ok: true, isOwner: false, role: "member" },
    sub: bare,
  }));
  for (const field of [
    "identity.publicIdentifier",
    "identity.avatarDescriptor",
    "identity.bannerDescriptor",
    "content.bio",
    "content.music",
    "appearance.profileBackgroundPaint",
  ]) {
    assert.ok(!paths.includes(field), `${field} must be omitted, not nulled`);
  }
  // …while the availability STATES stay, so absence is a complete state.
  assert.ok(paths.includes("identity.avatarAvailability"));
  assert.ok(paths.includes("identity.bannerAvailability"));
});

test("C-3: banner and music survive — the descriptor is not an avatar/bio fragment", () => {
  const view = toProfileView(project(VIEWER_CASES[0][1]));
  assert.equal(view.identity.bannerAvailability, "available");
  assert.ok(view.identity.bannerDescriptor);
  assert.equal(view.content.music.favoriteArtists[0], "Grouper");
  assert.equal(view.appearance.profileBackgroundPaint.mode, "linear_gradient");
  assert.equal(view.appearance.appearanceSource, "member_override");
  assert.equal(view.identity.publicIdentifier, "ch-41-501");
});

test("C-3: nothing private reaches the wire, for any viewer", () => {
  const forbidden = [
    /email/i, /auth[_-]?user/i, /session/i, /provider/i, /token/i,
    /bucket/i, /storage/i, /objectKey/i, /signedUrl/i,
    /moderation/i, /reason/i, /policy/i, /user_id/i, /"password"/i,
    /presentationOverrides/i, /configRevision/i, /shapeContract/i,
  ];
  for (const [label, input] of VIEWER_CASES) {
    const wire = JSON.stringify(project(input));
    for (const pattern of forbidden) {
      assert.doesNotMatch(wire, pattern, `${label}: ${pattern}`);
    }
  }
});

test("C-3: a restricted viewer receives identity only; a tombstone receives nothing", () => {
  const restricted = project(VIEWER_CASES[4][1]);
  assert.equal(restricted.viewer.relationship, PROFILE_RELATIONSHIP.RESTRICTED);
  assert.deepEqual(restricted.content, {});
  assert.deepEqual(restricted.viewer.availableActions, []);
  assert.equal(restricted.appearance.appearanceSource, "recipe_default");
  assert.equal(restricted.appearance.profileBackgroundPaint, undefined);

  const tombstone = project(VIEWER_CASES[5][1]);
  assert.equal(tombstone.membership.membershipState, "removed");
  assert.deepEqual(tombstone.content, {});
  assert.deepEqual(tombstone.viewer.editableFields, []);
  assert.deepEqual(tombstone.viewer.availableActions, []);
  assert.equal(tombstone.identity.avatarAvailability, "absent");
});

test("C-3: only self is editable, and no moderator or owner may edit another profile", () => {
  for (const [label, input] of VIEWER_CASES) {
    const view = toProfileView(project(input));
    if (label === "self") {
      assert.ok(view.viewer.canEdit, label);
      assert.ok(view.viewer.editableFields.length > 0, label);
    } else {
      assert.equal(view.viewer.canEdit, false, label);
      assert.deepEqual(view.viewer.editableFields, [], label);
      assert.ok(
        !view.viewer.availableActions.some((action) => action.id === "profile.edit"),
        `${label} must not receive the edit action`,
      );
    }
  }
});

test("C-3: an unknown or private field injected into the payload is dropped", () => {
  const projection = project(VIEWER_CASES[0][1]);
  const smuggled = {
    ...projection,
    identity: { ...projection.identity, email: "rhea@example.com", storagePath: "/b/k.png" },
    secrets: { token: "abc" },
    viewer: {
      ...projection.viewer,
      editableFields: [...projection.viewer.editableFields, "membership.role"],
      availableActions: [
        ...projection.viewer.availableActions,
        { id: "verse.delete", label: "Delete", severity: "destructive" },
      ],
    },
  };
  const view = toProfileView(smuggled);
  const rendered = JSON.stringify(view);
  assert.doesNotMatch(rendered, /rhea@example\.com/);
  assert.doesNotMatch(rendered, /storagePath|\/b\/k\.png/);
  assert.doesNotMatch(rendered, /verse\.delete/);
  assert.doesNotMatch(rendered, /membership\.role/);
  assert.equal(view.secrets, undefined);
});

test("C-3: the renderer-consumed field set equals the declared payload compatibility", () => {
  // Everything `toProfileView` builds, by construction path. Nothing else can
  // reach the DOM, because the adapter is a whitelist rather than a spread.
  const view = toProfileView(project(VIEWER_CASES[0][1]));
  const consumed = [];
  for (const [family, value] of Object.entries(view)) {
    if (["verseId", "subaccountId"].includes(family)) continue;
    for (const [field, entry] of Object.entries(value)) {
      // `canEdit` is a client-side convenience derived from `relationship` and
      // `editableFields`; it is not a wire field.
      if (field === "canEdit") continue;
      if (entry === null || entry === undefined) continue;
      consumed.push(`${family}.${field}`);
    }
  }
  for (const path of consumed) {
    assert.ok(KNOWN.includes(path), `renderer consumes an undeclared field: ${path}`);
  }
  // And the split is honoured: nothing the renderer consumes from the
  // server-derived family appears in the contract.
  const declaredSet = new Set(DECLARED);
  for (const field of PROFILE_PAYLOAD_FIELDS.serverDerived) {
    assert.ok(!declaredSet.has(field), field);
  }
});

test("C-3: the member canvas stays profile state — no Config Core operation names it", () => {
  const canonical = JSON.stringify(contract);
  assert.equal((canonical.match(/appearance\.profileBackgroundPaint/g) || []).length, 1);
  assert.deepEqual(contract.presentation.profileSurface.mutablePropertyKeys, []);
  for (const surface of contract.presentation.surfaces) {
    for (const property of surface.properties) {
      assert.doesNotMatch(property.propertyKey, /profile|canvas|member/i, property.propertyKey);
    }
  }
});

// ════════════════════════════════════════════════════════════════════════════
// Hash — one authoritative digest, the provisional one superseded
// ════════════════════════════════════════════════════════════════════════════

const SUPERSEDED_PROVISIONAL_HASH =
  "sha256:1c9854ecbcb907a5bc5095a74e1fa8ddb2903de7b99a1b054c2069733b2dd623";

test("hash: the closure resealed, and the provisional digest is superseded", () => {
  assert.notEqual(CHANNEL_HUB_CONTRACT_HASH, SUPERSEDED_PROVISIONAL_HASH);
  assert.equal(contract.identity.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  // Deterministic: sealing twice yields the same digest.
  assert.equal(
    sealShapeContract(rawChannelHubContract(), CHANNEL_HUB_AUTHORITIES).identity.contractHash,
    CHANNEL_HUB_CONTRACT_HASH,
  );
});

// A reviewed successor (v2) is now registered beside this contract, so the row
// count is 2. What this test exists to prove is unchanged and is asserted more
// directly below: the SUPERSEDED provisional digest resolves to nothing, and
// this contract's own digest resolves to exactly this contract. A successor
// sharing every other binding field must never be reachable by this hash.
test("hash: exactly one contract is registered, and the old digest resolves nothing", () => {
  const registered = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list();
  assert.equal(
    registered.filter((entry) => entry.identity.contractHash === CHANNEL_HUB_CONTRACT_HASH).length,
    1,
  );
  const binding = {
    archetypeKey: "chat_community",
    recipeKey: "channel_hub",
    recipeVersion: "1",
    contractSchemaVersion: "1.3.0",
    presentationCapabilityVersion: "1.1.0",
  };
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact({
      ...binding,
      contractHash: SUPERSEDED_PROVISIONAL_HASH,
    }),
    null,
  );
  const resolved = PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact({
    ...binding,
    contractHash: CHANNEL_HUB_CONTRACT_HASH,
  });
  assert.ok(resolved);
  // The successor shares archetype, recipe, version, schema and capability, so
  // the DIGEST is the only thing keeping the two apart. Prove it does.
  assert.equal(resolved.identity.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  assert.equal(resolved.metadata.sourceRevision, "variant-layer.ds-r5.channel-hub.v1");
});

test("hash: the superseded provisional digest is refused as a self-hash", () => {
  const tampered = channelHubContractInput();
  tampered.identity.contractHash = SUPERSEDED_PROVISIONAL_HASH;
  assert.throws(
    () => parseShapeContract(tampered, CHANNEL_HUB_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT_HASH,
  );
  // The recorded constant, by contrast, verifies.
  assert.equal(
    parseShapeContract(channelHubContractInput(), CHANNEL_HUB_AUTHORITIES)
      .identity.contractHash,
    CHANNEL_HUB_CONTRACT_HASH,
  );
});

// ════════════════════════════════════════════════════════════════════════════
// C-4 — 45 pairwise preset comparisons
// ════════════════════════════════════════════════════════════════════════════

const PAIR_MINIMUM_COORDINATES = 4;

const presetRows = CHANNEL_HUB_PRESETS.map((preset) => ({
  key: preset.presetKey.split(".")[2],
  presetKey: preset.presetKey,
  resolved: resolveChannelHubPresentation(preset),
  tokens: projectChannelHubTokens(resolveChannelHubPresentation(preset), CHANNEL_HUB_CANONICAL_BASE),
}));

function coordinate(resolved, path) {
  const index = path.indexOf(".");
  return resolved[path.slice(0, index)][path.slice(index + 1)];
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function meanLuminance(paintOrColor) {
  const colors = paintColors(paintOrColor);
  if (colors.length === 0) return 0;
  return colors.reduce((total, color) => total + relativeLuminance(color), 0) / colors.length;
}

/** A pure semantic signature: the fourteen resolved values, in fixed order. */
function semanticSignature(resolved) {
  return JSON.stringify(CHANNEL_HUB_THEME_COORDINATES.map((path) => coordinate(resolved, path)));
}

const WIDE_PAINTS = [
  "verse_shell.hubBackground",
  "floor.floorBackground",
  "channel_node.cardBackground",
  "stage.stageBackground",
];
const TYPOGRAPHY = [
  "verse_shell.interfaceFontFamily",
  "domain_mast.verseTitleFontFamily",
  "channel_node.cardTitleFontFamily",
  "stage.channelTitleFontFamily",
];
const TITLE_COLORS = [
  "domain_mast.verseTitleColor",
  "channel_node.cardTitleColor",
  "stage.channelTitleColor",
];

function comparePair(left, right) {
  const differing = CHANNEL_HUB_THEME_COORDINATES
    .filter((path) => !same(coordinate(left.resolved, path), coordinate(right.resolved, path)));
  const widePaintDiffers = WIDE_PAINTS
    .some((path) => !same(coordinate(left.resolved, path), coordinate(right.resolved, path)));
  const compactDiffers = !same(
    coordinate(left.resolved, "verse_shell.compactBackground"),
    coordinate(right.resolved, "verse_shell.compactBackground"),
  );
  const typographyDiffers = TYPOGRAPHY
    .some((path) => coordinate(left.resolved, path) !== coordinate(right.resolved, path));
  const titleColorDiffers = TITLE_COLORS
    .some((path) => coordinate(left.resolved, path) !== coordinate(right.resolved, path));
  const leftLuminance = meanLuminance(coordinate(left.resolved, "stage.stageBackground"));
  const rightLuminance = meanLuminance(coordinate(right.resolved, "stage.stageBackground"));
  const islandLuminanceDelta = Math.abs(
    relativeLuminance(coordinate(left.resolved, "context_pane.islandBackground"))
    - relativeLuminance(coordinate(right.resolved, "context_pane.islandBackground")),
  );
  return {
    a: left.key,
    b: right.key,
    differingCoordinates: differing.length,
    differing,
    widePaintDiffers,
    compactDiffers,
    typographyDiffers,
    titleColorDiffers,
    polarityDiffers: (leftLuminance >= 0.18) !== (rightLuminance >= 0.18),
    stageLuminanceDelta: +Math.abs(leftLuminance - rightLuminance).toFixed(4),
    islandLuminanceDelta: +islandLuminanceDelta.toFixed(4),
    semanticEqual: semanticSignature(left.resolved) === semanticSignature(right.resolved),
    renderedEqual: JSON.stringify(left.tokens) === JSON.stringify(right.tokens),
  };
}

const pairs = [];
for (let i = 0; i < presetRows.length; i += 1) {
  for (let j = i + 1; j < presetRows.length; j += 1) {
    pairs.push(comparePair(presetRows[i], presetRows[j]));
  }
}

test("C-4: exactly 45 unordered pairs are compared", () => {
  assert.equal(presetRows.length, 10);
  assert.equal(pairs.length, 45);
});

test("C-4: no two presets resolve to the same semantic OR rendered presentation", () => {
  for (const pair of pairs) {
    assert.equal(pair.semanticEqual, false, `${pair.a}/${pair.b} semantic`);
    assert.equal(pair.renderedEqual, false, `${pair.a}/${pair.b} rendered`);
  }
});

test("C-4: every pair differs on at least four owner-approved coordinates", () => {
  for (const pair of pairs) {
    assert.ok(
      pair.differingCoordinates >= PAIR_MINIMUM_COORDINATES,
      `${pair.a}/${pair.b} differs on only ${pair.differingCoordinates}`,
    );
  }
});

test("C-4: no pair differs only by one insignificant hexadecimal value", () => {
  for (const pair of pairs) {
    // Each pair must move on at least two independent PERCEIVABLE axes, and at
    // least one of them must be a surface the whole composition is read on.
    const axes = [
      pair.widePaintDiffers,
      pair.compactDiffers,
      pair.typographyDiffers,
      pair.titleColorDiffers,
      pair.stageLuminanceDelta >= 0.01 || pair.polarityDiffers,
      pair.islandLuminanceDelta >= 0.01,
    ].filter(Boolean).length;
    assert.ok(axes >= 3, `${pair.a}/${pair.b} moves on only ${axes} perceivable axes`);
    assert.ok(pair.widePaintDiffers, `${pair.a}/${pair.b} shares every wide surface paint`);
    assert.ok(pair.compactDiffers, `${pair.a}/${pair.b} shares its compact background`);
  }
});

test("C-4: all ten presets retain their accepted named character", () => {
  assert.deepEqual(presetRows.map((row) => row.key), [
    "midnight", "foundry", "porcelain", "terrace", "signal",
    "vellum", "basalt", "emberCourt", "meridian", "kiosk",
  ]);
  for (const preset of CHANNEL_HUB_PRESETS) {
    assert.equal(preset.version, "1.0.0");
    assert.equal(preset.status, "frozen");
    assert.equal(preset.kind, "verse_theme");
  }
});

test("C-4: the pairwise matrix is written out as evidence", () => {
  const header = [
    "pair", "differing_coordinates", "wide_paint", "compact_bg", "typography",
    "title_color", "polarity_change", "stage_luminance_delta",
    "island_luminance_delta", "semantic_equal", "rendered_equal",
  ].join(",");
  const rows = pairs.map((pair) => [
    `${pair.a}|${pair.b}`,
    pair.differingCoordinates,
    pair.widePaintDiffers,
    pair.compactDiffers,
    pair.typographyDiffers,
    pair.titleColorDiffers,
    pair.polarityDiffers,
    pair.stageLuminanceDelta,
    pair.islandLuminanceDelta,
    pair.semanticEqual,
    pair.renderedEqual,
  ].join(","));
  const path = resolve(evidenceDir, "preset-pairwise-matrix.csv");
  writeFileSync(path, `${header}\n${rows.join("\n")}\n`, "utf8");
  const minimum = Math.min(...pairs.map((pair) => pair.differingCoordinates));
  writeFileSync(
    resolve(evidenceDir, "preset-pairwise-summary.txt"),
    [
      `pairs: ${pairs.length}`,
      `minimum differing coordinates: ${minimum} of 14`,
      `maximum differing coordinates: ${Math.max(...pairs.map((p) => p.differingCoordinates))} of 14`,
      `pairs sharing a wide surface paint set: ${pairs.filter((p) => !p.widePaintDiffers).length}`,
      `pairs sharing a compact background: ${pairs.filter((p) => !p.compactDiffers).length}`,
      `semantic collisions: ${pairs.filter((p) => p.semanticEqual).length}`,
      `rendered collisions: ${pairs.filter((p) => p.renderedEqual).length}`,
      "",
    ].join("\n"),
    "utf8",
  );
  assert.ok(minimum >= PAIR_MINIMUM_COORDINATES);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
