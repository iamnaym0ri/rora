// Variant Layer — Design Studio DS-R5 — the REAL Channel Hub Shape Contract.
//
// PRODUCTION AUTHORITY. This is the first non-synthetic, frozen, registered
// Shape Contract in the repository. It binds to the real recipe identity
// (`chat_community` / `channel_hub` / version `1`) and declares exactly the
// fourteen presentation coordinates the owner approved — no more, no fewer.
//
// What it is NOT:
//   · it is not an instance binding. Registering a contract in source stamps
//     nothing: `runtime_flags.designStudio` is untouched on every existing
//     recipe instance, so every current Channel Hub Verse stays unbound,
//     receives no Design Studio command, and behaves exactly as before;
//   · it is not layout, visibility, permission, membership, moderation,
//     posting policy, behaviour, message content or profile content. Those are
//     structurally refused by `immutableInvariants` and
//     `protectedSemanticKeys`;
//   · it carries no CSS, selector, class name, import path, URL, actor ID,
//     target ID or executable data of any kind.
//
// Responsive truth is declarative. `presentation.responsiveApplicability`
// states which coordinates apply to which presentation class, so the Studio
// cannot claim a wide-desktop paint applies on a phone, and the recipe cannot
// hide an inapplicable value in CSS while the contract says otherwise.

import { parseSealedShapeContractSnapshot } from "../../logic/shapeContractSchema.mjs";
import { createDesignStudioRegistryAuthorities } from "../../logic/registryAuthorities.mjs";
import {
  CHANNEL_HUB_CANONICAL_BASE,
  CHANNEL_HUB_CARD_TITLE_BOUNDS,
  CHANNEL_HUB_DISPLAY_FONT_KEYS,
  CHANNEL_HUB_PRESETS,
  CHANNEL_HUB_UI_FONT_KEYS,
} from "./channelHubPresetCatalog.mjs";

export const CHANNEL_HUB_ARCHETYPE_KEY = "chat_community";
export const CHANNEL_HUB_RECIPE_KEY = "channel_hub";
export const CHANNEL_HUB_RECIPE_VERSION = "1";
export const CHANNEL_HUB_CONTRACT_SCHEMA_VERSION = "1.3.0";
export const CHANNEL_HUB_CAPABILITY_VERSION = "1.1.0";

// Reading order for the Studio's design map: outward-in, exactly how an owner
// describes their own Verse.
export const CHANNEL_HUB_SURFACE_ORDER = Object.freeze([
  "verse_shell",
  "domain_mast",
  "floor",
  "channel_node",
  "stage",
  "composer",
  "context_pane",
  "profile_overlay",
]);

// ── Presentation classes ────────────────────────────────────────────────────
// The class → layout rule mapping is recipe-owned renderer knowledge, named
// here only by `authorityKey` and implemented once, in CSS, by the container
// query in `switchboard.design.css` (`@container sbw`, boundary 1280px). That
// boundary is not invented by DS-R5: `switchboard.responsive.css` already owns
// it at 1279.98px, chosen so both canonical desktop captures (1440 and 1280)
// stay byte-identical. 200% zoom halves the effective CSS px width and
// therefore lands in `compact` by the same single rule — no user-agent test,
// no JS width check, no second source of truth.
export const CHANNEL_HUB_CLASS_AUTHORITY_KEY = "channelHub.presentationClass.v1";
export const CHANNEL_HUB_WIDE_CLASS = "wide_desktop";
export const CHANNEL_HUB_COMPACT_CLASS = "compact";

const WIDE_ONLY = [CHANNEL_HUB_WIDE_CLASS];
const COMPACT_ONLY = [CHANNEL_HUB_COMPACT_CLASS];
const ALL_LAYOUTS = [CHANNEL_HUB_COMPACT_CLASS, CHANNEL_HUB_WIDE_CLASS];

const verseScope = { kind: "verse" };
// Verse scope only for real v1. No room / group / channel / member-specific
// presentation override is authorized, so no dynamic target adapter exists.
const VERSE_ONLY = [verseScope];

const COLOR6 = { kind: "color", formats: ["hex6"] };
// The owner's rule is exactly two opaque stops for any gradient. The schema
// family allows 2–5, so the two-stop ceiling is enforced by the recipe's own
// authoring guard and by the DS-R5 contract test — a third stop never appears
// in a base value or a preset entry, and the Studio's paint editor is bounded
// to the same two by `channelHubPaintBounds`.
const PAINT = {
  kind: "paint",
  modes: ["linear_gradient", "radial_gradient", "solid"],
  formats: ["hex6"],
};
const UI_FONT = { kind: "fontFamily", values: [...CHANNEL_HUB_UI_FONT_KEYS] };
const DISPLAY_FONT = { kind: "fontFamily", values: [...CHANNEL_HUB_DISPLAY_FONT_KEYS] };

// The exactly-two-stop bound the Studio's paint editor must honour for every
// paint coordinate this recipe declares.
export const CHANNEL_HUB_PAINT_STOP_BOUNDS = Object.freeze({ min: 2, max: 2 });

function property({
  propertyKey,
  valueSchema,
  controlKey,
  accessibility = { constraintKeys: [] },
}) {
  return {
    propertyKey,
    labelKey: `channelHub.label.${propertyKey}`,
    valueSchema,
    controlKey,
    allowedScopes: VERSE_ONLY,
    // Creation stays recipe-default-only: the Creator offers no Channel Hub
    // design step, and DS-R5 activates none.
    availability: { creation: "recipe_default_only", postCreation: "available" },
    inheritance: { reset: "delete_delta" },
    dependencies: [],
    accessibility,
    baseRequired: true,
    omission: "omit",
    compatibility: { introducedIn: "1.1.0" },
  };
}

function textOn(propertyKey, { surfaceKey } = {}) {
  return {
    constraintKeys: ["text.readable"],
    contrastAgainst: surfaceKey === undefined ? { propertyKey } : { surfaceKey, propertyKey },
    minimumContrastRatio: 4.5,
  };
}

function surface({ surfaceKey, properties, protectedSemanticKeys, entityKind }) {
  void entityKind;
  return {
    surfaceKey,
    rendererKey: `channelHub.renderer.${surfaceKey}.v1`,
    previewKey: `channelHub.preview.${surfaceKey}.v1`,
    targetScopes: VERSE_ONLY,
    // Deep clone: base values contain nested paint objects, and a caller that
    // edits a raw contract must never reach back into the shared catalog.
    baseValues: structuredClone(CHANNEL_HUB_CANONICAL_BASE[surfaceKey] || {}),
    properties,
    protectedSemanticKeys,
  };
}

function applicability(surfaceKey, propertyKey, classKeys) {
  return { surfaceKey, propertyKey, classKeys };
}

export function rawChannelHubContract() {
  return {
    identity: {
      archetypeKey: CHANNEL_HUB_ARCHETYPE_KEY,
      recipeKey: CHANNEL_HUB_RECIPE_KEY,
      recipeVersion: CHANNEL_HUB_RECIPE_VERSION,
      contractSchemaVersion: CHANNEL_HUB_CONTRACT_SCHEMA_VERSION,
      presentationCapabilityVersion: CHANNEL_HUB_CAPABILITY_VERSION,
      rendererKey: "channelHub.recipeRenderer.v1",
      status: "frozen",
    },
    structure: {
      grammarKey: "channelHub.switchboardComposition.v2",
      entityKinds: [{ key: "room" }, { key: "channel" }],
      relationships: [{ parentKind: "room", childKind: "channel" }],
      surfaces: [
        { surfaceKey: "verse_shell", placementKey: "recipeOwned.shell" },
        { surfaceKey: "domain_mast", placementKey: "recipeOwned.mast" },
        { surfaceKey: "floor", placementKey: "recipeOwned.floor" },
        { surfaceKey: "channel_node", placementKey: "recipeOwned.node", entityKind: "channel" },
        { surfaceKey: "stage", placementKey: "recipeOwned.stage" },
        { surfaceKey: "composer", placementKey: "recipeOwned.composer" },
        { surfaceKey: "context_pane", placementKey: "recipeOwned.contextIsland" },
        { surfaceKey: "profile_overlay", placementKey: "recipeOwned.profileOverlay" },
      ],
      immutableInvariants: [
        "entities.cannotCreateDeleteReorder",
        "focusRing.recipeOwned",
        "layoutTopology.immutable",
        "membershipPermissions.immutable",
        "messageBodyTypography.immutable",
        "motion.recipeOwned",
        "postingCapability.immutable",
        "profileContentPrivacy.immutable",
        "responsiveComposition.rendererOwned",
        "spacingAndDensity.immutable",
      ],
    },
    presentation: {
      capabilityVersion: CHANNEL_HUB_CAPABILITY_VERSION,
      rendererKey: "channelHub.recipeRenderer.v1",
      baseTokenSetKey: "channelHub.switchboard.base.v2",
      surfaces: [
        surface({
          surfaceKey: "verse_shell",
          properties: [
            // W-01 — the outer Channel Hub / Verse shell behind the composition.
            property({
              propertyKey: "hubBackground",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
            // C-01 — one shared solid for the compact outer shell AND the
            // compact channel bed. The two regions cannot diverge, and a wide
            // gradient is never sampled or averaged into this value.
            property({
              propertyKey: "compactBackground",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
            // A-01 — recipe interface text. Member-authored message BODIES keep
            // the immutable canonical message font (messageBodyTypography).
            property({
              propertyKey: "interfaceFontFamily",
              valueSchema: UI_FONT,
              controlKey: "typography.family.v1",
            }),
          ],
          protectedSemanticKeys: [
            "commandAvailability",
            "focusRing",
            "layoutTopology",
            "motionDuration",
          ],
        }),
        surface({
          surfaceKey: "domain_mast",
          properties: [
            // A-05
            property({
              propertyKey: "verseTitleFontFamily",
              valueSchema: DISPLAY_FONT,
              controlKey: "typography.family.v1",
            }),
            // A-06 — read on the outer Hub bed.
            property({
              propertyKey: "verseTitleColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("hubBackground", { surfaceKey: "verse_shell" }),
            }),
          ],
          protectedSemanticKeys: ["bannerMedia", "commandAvailability", "focusRing", "presenceState"],
        }),
        surface({
          surfaceKey: "floor",
          properties: [
            // W-02 — the desktop Floor bed, excluding individual cards.
            property({
              propertyKey: "floorBackground",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
          ],
          protectedSemanticKeys: ["channelOrder", "focusRing", "presenceState", "roomHeading"],
        }),
        surface({
          surfaceKey: "channel_node",
          entityKind: "channel",
          properties: [
            // W-04 — the resting card bed. Selected and hovered beds are
            // derived from it by one fixed recipe rule so selection stays
            // visible on every approved paint.
            property({
              propertyKey: "cardBackground",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
            // W-05 / W-06 / W-07
            property({
              propertyKey: "cardTitleFontFamily",
              valueSchema: DISPLAY_FONT,
              controlKey: "typography.family.v1",
            }),
            property({
              propertyKey: "cardTitleSize",
              valueSchema: { ...CHANNEL_HUB_CARD_TITLE_BOUNDS },
              controlKey: "length.range.v1",
            }),
            property({
              propertyKey: "cardTitleColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("cardBackground"),
            }),
          ],
          protectedSemanticKeys: [
            "focusRing",
            "policyChip",
            "presenceState",
            "selectionEdge",
            "unreadCount",
          ],
        }),
        surface({
          surfaceKey: "stage",
          properties: [
            // W-03 — the selected channel bed, including the empty/message
            // field but never the message bubbles or their content.
            property({
              propertyKey: "stageBackground",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
            // A-02 / A-03
            property({
              propertyKey: "channelTitleFontFamily",
              valueSchema: DISPLAY_FONT,
              controlKey: "typography.family.v1",
            }),
            property({
              propertyKey: "channelTitleColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("stageBackground"),
            }),
          ],
          protectedSemanticKeys: [
            "focusRing",
            "messageBodyFont",
            "messageOrder",
            "tombstoneTruth",
          ],
        }),
        // The composer carries no mutable property. It is declared because it
        // is a real fixed-text and contrast consumer of the stage bed, and a
        // contract that omitted it would be describing a smaller recipe than
        // the one that ships.
        surface({
          surfaceKey: "composer",
          properties: [],
          protectedSemanticKeys: [
            "attachmentCapability",
            "composerGeometry",
            "focusRing",
            "postingCapability",
          ],
        }),
        surface({
          surfaceKey: "context_pane",
          properties: [
            // A-04 — ONE canonical value projected to BOTH the top
            // People/Material/Reference control island and the right context
            // pane. No gradient: island text, focus, selected and policy states
            // all have to stay legible on it.
            property({
              propertyKey: "islandBackground",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
          ],
          protectedSemanticKeys: ["focusRing", "memberActions", "resourceAccess"],
        }),
        // The profile overlay is recipe-owned and declared, but member profile
        // state is NOT Config Core presentation state: it has zero Verse-wide
        // mutable properties, and the member canvas stays a subaccount
        // appearance override written by the profile authority.
        surface({
          surfaceKey: "profile_overlay",
          properties: [],
          protectedSemanticKeys: [
            "memberActions",
            "memberCanvas",
            "profileBadges",
            "profileFields",
            "profilePrivacy",
          ],
        }),
      ],
      crossSurfaceDependencyAllowlist: [
        // A-06 reads on the wide outer Hub bed…
        {
          fromSurfaceKey: "domain_mast",
          fromPropertyKey: "verseTitleColor",
          toSurfaceKey: "verse_shell",
          toPropertyKey: "hubBackground",
        },
        // …and on the compact shared bed.
        {
          fromSurfaceKey: "domain_mast",
          fromPropertyKey: "verseTitleColor",
          toSurfaceKey: "verse_shell",
          toPropertyKey: "compactBackground",
        },
        // A-03 reads on the wide stage bed (same-surface) and on the compact
        // shared bed (cross-surface).
        {
          fromSurfaceKey: "stage",
          fromPropertyKey: "channelTitleColor",
          toSurfaceKey: "verse_shell",
          toPropertyKey: "compactBackground",
        },
      ],
      profileSurface: {
        surfaceKey: "profile_overlay",
        rendererKey: "channelHub.renderer.profile_overlay.v1",
        payloadContractKey: "channel_hub.member_profile",
        payloadContractVersion: "1.0.0",
        // Every profile route is authenticated, so there is no `public`
        // audience. Owner / moderator / restricted / removed / unavailable are
        // server-derived RELATIONSHIP and STATE coordinates, not payload
        // audiences, and the client never computes any of them.
        viewerScopes: ["member", "self"],
        // The COMPLETE viewer-safe field surface of the shipped profile
        // serializer, in its own shipped paths. Required is exactly what
        // `buildMemberProfileProjection` emits on every branch — including the
        // tombstone — so a renderer bound to this contract can rely on it.
        //
        // `viewer.relationship`, `viewer.editableFields` and
        // `viewer.availableActions` are deliberately absent: they are
        // server-derived authority, and the safe profile vocabulary refuses
        // them, so this contract can never become the place that decides who
        // may edit or act on a member's profile.
        requiredFields: [
          "identity.displayName",
          "identity.avatarAvailability",
          "identity.bannerAvailability",
          "membership.membershipState",
          "appearance.appearanceSource",
          "freshness.generatedAt",
          "freshness.profileRevision",
        ],
        optionalFields: [
          { fieldKey: "identity.publicIdentifier", absence: { mode: "omit" } },
          { fieldKey: "identity.avatarDescriptor", absence: { mode: "omit" } },
          { fieldKey: "identity.bannerDescriptor", absence: { mode: "omit" } },
          { fieldKey: "content.bio", absence: { mode: "omit" } },
          { fieldKey: "content.bioAvailability", absence: { mode: "omit" } },
          { fieldKey: "content.music", absence: { mode: "omit" } },
          { fieldKey: "content.musicAvailability", absence: { mode: "omit" } },
          { fieldKey: "membership.displayRole", absence: { mode: "omit" } },
          { fieldKey: "membership.joinedAt", absence: { mode: "omit" } },
          { fieldKey: "membership.presence", absence: { mode: "omit" } },
          { fieldKey: "appearance.profileBackgroundPaint", absence: { mode: "omit" } },
        ],
        placementKey: "recipeOwned.profileOverlay",
        sizeClass: "standard",
        responsiveBehaviorKey: "channelHub.profileRecompose.v1",
        // Deliberately empty. Profile appearance precedence stays
        // recipe default → member override → local unsaved preview; there is no
        // Verse-resolved profile treatment and no fifteenth control.
        mutablePropertyKeys: [],
      },
      surfaceOrder: [...CHANNEL_HUB_SURFACE_ORDER],
      responsiveApplicability: {
        authorityKey: CHANNEL_HUB_CLASS_AUTHORITY_KEY,
        classes: [
          { classKey: CHANNEL_HUB_WIDE_CLASS, frames: ["desktop_1280", "desktop_1440"] },
          {
            classKey: CHANNEL_HUB_COMPACT_CLASS,
            frames: ["phone_320", "phone_390", "tablet_768", "tablet_1024", "zoom_200"],
          },
        ],
        properties: [
          applicability("verse_shell", "hubBackground", WIDE_ONLY),
          applicability("verse_shell", "compactBackground", COMPACT_ONLY),
          applicability("verse_shell", "interfaceFontFamily", ALL_LAYOUTS),
          applicability("domain_mast", "verseTitleFontFamily", ALL_LAYOUTS),
          applicability("domain_mast", "verseTitleColor", ALL_LAYOUTS),
          applicability("floor", "floorBackground", WIDE_ONLY),
          applicability("channel_node", "cardBackground", WIDE_ONLY),
          applicability("channel_node", "cardTitleFontFamily", WIDE_ONLY),
          applicability("channel_node", "cardTitleSize", WIDE_ONLY),
          applicability("channel_node", "cardTitleColor", WIDE_ONLY),
          applicability("stage", "stageBackground", WIDE_ONLY),
          applicability("stage", "channelTitleFontFamily", ALL_LAYOUTS),
          applicability("stage", "channelTitleColor", ALL_LAYOUTS),
          applicability("context_pane", "islandBackground", ALL_LAYOUTS),
        ],
        // The pairs a single `accessibility.contrastAgainst` cannot express: an
        // all-layout foreground whose bed is a different coordinate once the
        // composition recomposes.
        contrastPairs: [
          {
            classKey: CHANNEL_HUB_COMPACT_CLASS,
            foreground: { surfaceKey: "domain_mast", propertyKey: "verseTitleColor" },
            background: { surfaceKey: "verse_shell", propertyKey: "compactBackground" },
            minimumContrastRatio: 4.5,
          },
          {
            classKey: CHANNEL_HUB_COMPACT_CLASS,
            foreground: { surfaceKey: "stage", propertyKey: "channelTitleColor" },
            background: { surfaceKey: "verse_shell", propertyKey: "compactBackground" },
            minimumContrastRatio: 4.5,
          },
        ],
      },
      namedPresets: CHANNEL_HUB_PRESETS.map((preset) => ({
        ...preset,
        surfaceCompatibility: [...preset.surfaceCompatibility],
        allowedScopes: preset.allowedScopes.map((scope) => ({ ...scope })),
        entries: structuredClone(preset.entries),
        inheritance: {
          inherited: preset.inheritance.inherited.map((entry) => ({ ...entry })),
          excluded: preset.inheritance.excluded.map((entry) => ({ ...entry })),
        },
        compatibility: { ...preset.compatibility },
      })),
    },
    behavioralMetadata: {
      visualOnly: true,
      logicalMutationCapabilities: "not_implemented",
      creationBoundaryKey: "creator.visualDefaultsOnly",
      postCreationBoundaryKey: "configCore.designStudioApply",
      profileContentAuthorityKey: "accountProfile.channelHubSafeProjection",
    },
    compatibility: {
      configSchemaVersions: [1],
      resolverVersions: ["design_presentation_resolver_v1"],
      controlRegistryVersion: "1",
      previewRegistryVersion: "1",
      unknownVersionPolicy: "fail_closed",
    },
    metadata: {
      sourceRevision: "variant-layer.ds-r5.channel-hub.v1",
      testOnly: false,
      freezeState: { canonicalEligible: true, newInstanceEligible: true },
    },
  };
}

// The sealed self-hash of `rawChannelHubContract()`.
//
// The digest is sha256 and needs Node, so it is recorded here as a constant and
// re-derived on every backend test run: the DS-R5 contract suite seals the raw
// contract with the real hashing implementation and asserts byte equality with
// this string. Editing the contract without regenerating the constant fails
// that suite immediately — the frozen contract can never silently drift.
// The DS-R5 closure resealed this contract when the profile payload
// compatibility descriptor was completed from three abbreviated field keys to
// the full eighteen-field viewer-safe surface. The superseded provisional
// digest was `sha256:1c9854ec…dd623`; it was never committed, deployed, or
// stamped on any recipe instance, so nothing external depended on it.
export const CHANNEL_HUB_CONTRACT_HASH =
  "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c";

const PRODUCTION_AUTHORITIES = createDesignStudioRegistryAuthorities({
  eligibility: "production",
});

export const CHANNEL_HUB_AUTHORITIES = Object.freeze({
  controlKeyAuthority: PRODUCTION_AUTHORITIES.controlKeyAuthority,
  previewKeyAuthority: PRODUCTION_AUTHORITIES.previewKeyAuthority,
  rendererKeyAuthority: PRODUCTION_AUTHORITIES.rendererKeyAuthority,
  profilePayloadAuthority: PRODUCTION_AUTHORITIES.profilePayloadAuthority,
  safeProfileVocabulary: PRODUCTION_AUTHORITIES.safeProfileVocabulary,
});

/**
 * The registry input: the raw contract plus its recorded self-hash. The Node
 * registry re-parses and re-verifies the digest, so a tampered hash cannot be
 * registered.
 */
export function channelHubContractInput() {
  const raw = rawChannelHubContract();
  return {
    ...raw,
    identity: { ...raw.identity, contractHash: CHANNEL_HUB_CONTRACT_HASH },
  };
}

/**
 * Browser-safe snapshot. It runs the identical structural parse as the Node
 * `parseShapeContract` — unknown fields, foreign registry keys, bad scopes and
 * unsupported versions all still fail closed — and only skips recomputing the
 * sha256 self-hash, whose format is still enforced. It grants no authority.
 */
export function makeChannelHubContractSnapshot() {
  return parseSealedShapeContractSnapshot(channelHubContractInput(), CHANNEL_HUB_AUTHORITIES);
}
