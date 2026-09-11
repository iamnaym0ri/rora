// Variant Layer — Design Studio — the REAL Reader Shape Contract.
//
// PRODUCTION AUTHORITY. It binds to the real recipe identity
// (`editorial_journal` / `reader` / version `1`) and declares exactly the eleven
// presentation coordinates the owner approved — no more, no fewer.
//
// It was built from post-polish truth: every base value below is transcribed
// from what `verse-reader.css` actually renders after the final polish pass, and
// every surface maps to a real renderer AND a real preview. The contract records
// the presentation; it did not dictate it.
//
// What it is NOT:
//   · it is not an instance binding. Registering a contract in source stamps
//     nothing: `runtime_flags.designStudio` is untouched on every existing
//     recipe instance, so every current Reader Verse stays unbound, receives no
//     Design Studio command, and behaves exactly as before;
//   · it is not layout, structure, content, behaviour, role, privacy,
//     permission or data. Those are structurally refused by
//     `immutableInvariants` and `protectedSemanticKeys`;
//   · it carries no CSS, selector, class name, import path, URL, actor ID,
//     target ID or executable data of any kind.
//
// THE CONTENT BOUNDARY, stated once and enforced by the property set:
//
//   Official Verse name       -> Verse identity content; Command authority
//   Archive display name      -> Reader archive content; archive identity writer
//   Archive description       -> Reader archive content
//   Curator bio + links       -> Verse-scoped subaccount/profile content
//   Work/topic/reference data -> content / Resource authorities
//   ELEVEN visual coordinates -> Config Core / Design Studio presentation only
//
// Not one content field appears below. The archive display name's SIZE, FACE
// and COLOUR are coordinates; its TEXT is not, and there is no property through
// which it could become one.

import { parseSealedShapeContractSnapshot } from "../../logic/shapeContractSchema.mjs";
import { createDesignStudioRegistryAuthorities } from "../../logic/registryAuthorities.mjs";
import {
  READER_CANONICAL_BASE,
  READER_DISPLAY_FONT_KEYS,
  READER_DISPLAY_NAME_SCALE_BOUNDS,
  READER_IDENTITY_FONT_KEYS,
  READER_PRESETS,
  READER_UI_FONT_KEYS,
} from "./readerPresetCatalog.mjs";

export const READER_ARCHETYPE_KEY = "editorial_journal";
export const READER_RECIPE_KEY = "reader";
export const READER_RECIPE_VERSION = "1";
export const READER_CONTRACT_SCHEMA_VERSION = "1.3.0";
export const READER_CAPABILITY_VERSION = "1.1.0";

// Reading order for the Studio's design map: outward-in, exactly how an owner
// describes their own archive.
export const READER_SURFACE_ORDER = Object.freeze([
  "reader_shell",
  "top_mast",
  "archive_identity",
  "topic_rail",
  "curator_card",
  "featured_work",
  "works",
]);

// ── Presentation classes ────────────────────────────────────────────────────
//
// The Reader recomposes at 900px (mast to two rows) and 680px (curator card and
// profile stack), but NO coordinate becomes inapplicable at any of them: the
// canvas, the mast bed, the identity face/colour/scale, the rail bed, the
// curator paint and the two title faces all render at every certified frame.
// The recipe therefore declares ONE class, and says so explicitly rather than
// leaving the region absent — omission can never silently mean "everywhere".
//
// The class → layout rule mapping is recipe-owned renderer knowledge, named here
// only by `authorityKey` and implemented once, in `verse-reader.css`.
export const READER_CLASS_AUTHORITY_KEY = "reader.presentationClass.v1";
export const READER_ALL_FRAMES_CLASS = "all_frames";
const ALL_LAYOUTS = [READER_ALL_FRAMES_CLASS];

const verseScope = { kind: "verse" };
// Verse scope only for real v1. No per-work / per-topic / per-member
// presentation override is authorized, so no dynamic target adapter exists and
// none is declared — the generic schema could express group/entity precedence,
// and the Reader deliberately does not.
const VERSE_ONLY = [verseScope];

const COLOR6 = { kind: "color", formats: ["hex6"] };
// The owner approved SOLID and LINEAR for the curator card and nothing else.
// `radial_gradient` is absent from the mode list, so a radial paint — like an
// image, a URL, a conic gradient or a CSS string — is refused by the value
// schema itself rather than by a downstream check.
const CURATOR_PAINT = {
  kind: "paint",
  modes: ["linear_gradient", "solid"],
  formats: ["hex6"],
};
const UI_FONT = { kind: "fontFamily", values: [...READER_UI_FONT_KEYS] };
const DISPLAY_FONT = { kind: "fontFamily", values: [...READER_DISPLAY_FONT_KEYS] };
const IDENTITY_FONT = { kind: "fontFamily", values: [...READER_IDENTITY_FONT_KEYS] };

function property({
  propertyKey,
  valueSchema,
  controlKey,
  accessibility = { constraintKeys: [] },
}) {
  return {
    propertyKey,
    labelKey: `reader.label.${propertyKey}`,
    // Deep clone. The value-schema constants below are shared across every
    // property that declares the same family, so handing one out by reference
    // would let a caller that edits a raw contract reach back into the shared
    // object and silently corrupt every later `rawReaderContract()` — including
    // the one the hash is derived from.
    valueSchema: structuredClone(valueSchema),
    controlKey,
    allowedScopes: VERSE_ONLY,
    // Creation stays recipe-default-only: the Creator offers no Reader design
    // step, and this brief activates none.
    availability: { creation: "recipe_default_only", postCreation: "available" },
    inheritance: { reset: "delete_delta" },
    dependencies: [],
    accessibility: structuredClone(accessibility),
    baseRequired: true,
    omission: "omit",
    compatibility: { introducedIn: "1.1.0" },
  };
}

/**
 * Normal-text contrast. 4.5:1 against the named bed.
 */
function textOn(propertyKey, { surfaceKey, minimumContrastRatio = 4.5 } = {}) {
  return {
    constraintKeys: ["text.readable"],
    contrastAgainst: surfaceKey === undefined ? { propertyKey } : { surfaceKey, propertyKey },
    minimumContrastRatio,
  };
}

function surface({ surfaceKey, properties, protectedSemanticKeys }) {
  return {
    surfaceKey,
    rendererKey: `reader.renderer.${surfaceKey}.v1`,
    previewKey: `reader.preview.${surfaceKey}.v1`,
    targetScopes: VERSE_ONLY,
    // Deep clone: base values contain a nested paint object, and a caller that
    // edits a raw contract must never reach back into the shared catalog.
    baseValues: structuredClone(READER_CANONICAL_BASE[surfaceKey] || {}),
    properties,
    protectedSemanticKeys,
  };
}

function applicability(surfaceKey, propertyKey) {
  return { surfaceKey, propertyKey, classKeys: ALL_LAYOUTS };
}

export function rawReaderContract() {
  return {
    identity: {
      archetypeKey: READER_ARCHETYPE_KEY,
      recipeKey: READER_RECIPE_KEY,
      recipeVersion: READER_RECIPE_VERSION,
      contractSchemaVersion: READER_CONTRACT_SCHEMA_VERSION,
      presentationCapabilityVersion: READER_CAPABILITY_VERSION,
      rendererKey: "reader.recipeRenderer.v1",
      status: "frozen",
    },
    structure: {
      grammarKey: "reader.archiveComposition.v1",
      entityKinds: [{ key: "work" }, { key: "topic" }],
      relationships: [{ parentKind: "topic", childKind: "work" }],
      surfaces: [
        { surfaceKey: "reader_shell", placementKey: "recipeOwned.shell" },
        { surfaceKey: "top_mast", placementKey: "recipeOwned.mast" },
        { surfaceKey: "archive_identity", placementKey: "recipeOwned.masthead" },
        { surfaceKey: "topic_rail", placementKey: "recipeOwned.topicRail" },
        { surfaceKey: "curator_card", placementKey: "recipeOwned.curator" },
        { surfaceKey: "featured_work", placementKey: "recipeOwned.featured", entityKind: "work" },
        { surfaceKey: "works", placementKey: "recipeOwned.worksIndex", entityKind: "work" },
      ],
      immutableInvariants: [
        // No layout mutation is authorized for Reader v1: the mast geometry,
        // the desktop 95% composition, the responsive recomposition, the
        // curator-card placement, the Works placement and the featured-card
        // geometry are all fixed presentation.
        "archiveIdentityContent.immutable",
        "curatorProfileContent.immutable",
        "entities.cannotCreateDeleteReorder",
        "focusRing.recipeOwned",
        "layoutTopology.immutable",
        "membershipPermissions.immutable",
        "motion.recipeOwned",
        "navigationOrder.immutable",
        "readingTypography.immutable",
        "responsiveComposition.rendererOwned",
        "sectionHeadingScale.immutable",
        "spacingAndDensity.immutable",
        "verseIdentityContent.immutable",
        "workLifecycle.immutable",
      ],
    },
    presentation: {
      capabilityVersion: READER_CAPABILITY_VERSION,
      rendererKey: "reader.recipeRenderer.v1",
      baseTokenSetKey: "reader.inkArchive.base.v2",
      surfaces: [
        surface({
          surfaceKey: "reader_shell",
          properties: [
            // 1 — the whole Reader canvas. Arbitrary sanctioned hex; the
            // renderer derives and repairs the base text and hairline roles
            // from it, so an unusual but legible colour stays usable.
            property({
              propertyKey: "readerBackground",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
            // 2 — general Reader interface text. The long-form READING body
            // keeps its immutable canonical face; this is chrome only.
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
            "paperReadingMode",
            "readingMeasure",
          ],
        }),
        surface({
          surfaceKey: "top_mast",
          properties: [
            // 3 — the mast bed.
            property({
              propertyKey: "mastBackground",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
            // 4 — the official Verse title's colour. Its TEXT is Verse identity
            // content and is refused by `verseIdentityContent.immutable`; only
            // the colour is a coordinate, and it is read on the mast bed.
            //
            // The mast title renders at `clamp(23px, 1.9vw, 31px)` weight 600 —
            // BELOW the 24px large-text threshold at its phone floor — so it is
            // held to the full 4.5:1 normal-text floor rather than to 3:1.
            property({
              propertyKey: "verseTitleColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("mastBackground"),
            }),
          ],
          protectedSemanticKeys: [
            "commandLauncherReservation",
            "focusRing",
            "mastGeometry",
            "navigationOrder",
            "verseTitleContent",
          ],
        }),
        surface({
          surfaceKey: "archive_identity",
          properties: [
            // 5 / 6 / 7 — the archive DISPLAY name's face, colour and size.
            // The name itself, and the archive description under it, are
            // content owned by the archive identity writer.
            property({
              propertyKey: "displayNameFontFamily",
              valueSchema: IDENTITY_FONT,
              controlKey: "typography.family.v1",
            }),
            property({
              propertyKey: "displayNameColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("readerBackground", { surfaceKey: "reader_shell" }),
            }),
            // A bounded RATIO of the official Verse title's own ramp, capped at
            // 1. That cap is the contract's expression of the owner rule that
            // the archive display name may never exceed the Verse title: at the
            // ceiling they are equal, and both sides read one ramp, so no frame
            // can invert the hierarchy.
            property({
              propertyKey: "displayNameScale",
              valueSchema: { ...READER_DISPLAY_NAME_SCALE_BOUNDS },
              controlKey: "number.range.v1",
            }),
          ],
          protectedSemanticKeys: [
            "archiveDescriptionContent",
            "archiveDisplayNameContent",
            "focusRing",
            "mastheadGeometry",
          ],
        }),
        surface({
          surfaceKey: "topic_rail",
          properties: [
            // 8 — ONE semantic rail surface, not one colour per chip. Chip
            // text, border, hover, focus and the selected treatment are derived
            // from this bed by the recipe so they stay legible on whatever it
            // becomes, and selection keeps a non-colour signal.
            property({
              propertyKey: "railBackground",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
          ],
          protectedSemanticKeys: [
            "chipSelectionSignal",
            "focusRing",
            "stickyAllBehavior",
            "topicScrollBehavior",
            "topicVocabulary",
          ],
        }),
        surface({
          surfaceKey: "curator_card",
          properties: [
            // 9 — the one paint coordinate in the recipe: solid or a two-stop
            // linear gradient. The stats bed, the Share/Edit button beds, every
            // border, the avatar bed and the card ink are DERIVED from it and
            // are not owner coordinates.
            property({
              propertyKey: "cardBackground",
              valueSchema: CURATOR_PAINT,
              controlKey: "paint.surface.v1",
            }),
            // 10 — the curator display name's face. The name, the biography and
            // the links are subaccount PROFILE CONTENT and can never enter
            // presentation state.
            property({
              propertyKey: "curatorNameFontFamily",
              valueSchema: IDENTITY_FONT,
              controlKey: "typography.family.v1",
            }),
          ],
          protectedSemanticKeys: [
            "curatorBio",
            "curatorLinks",
            "curatorPicture",
            "derivedActionBeds",
            "focusRing",
            "profilePrivacy",
            "statsPlacement",
          ],
        }),
        // Featured work carries NO mutable property: the owner approved no
        // featured-specific coordinate, and it inherits the work-title face and
        // the shell's background/font roles. It is declared because it is a real
        // bed that carries a work title and a clamped preview — a contract that
        // omitted it would describe a smaller recipe than the one that ships,
        // and its preview would have no surface to bind to.
        surface({
          surfaceKey: "featured_work",
          properties: [],
          protectedSemanticKeys: [
            "cardGeometry",
            "excerptClamp",
            "featureAuthority",
            "focusRing",
          ],
        }),
        surface({
          surfaceKey: "works",
          properties: [
            // 11 — the work-title face, shared by the index row and the
            // featured card so one archive never has two title voices.
            property({
              propertyKey: "workTitleFontFamily",
              valueSchema: DISPLAY_FONT,
              controlKey: "typography.family.v1",
            }),
          ],
          protectedSemanticKeys: [
            "focusRing",
            "sectionHeadingScale",
            "visibilityBadges",
            "workBodyTypography",
            "workLifecycleControls",
          ],
        }),
      ],
      crossSurfaceDependencyAllowlist: [
        // The archive display name is read on the Reader canvas.
        {
          fromSurfaceKey: "archive_identity",
          fromPropertyKey: "displayNameColor",
          toSurfaceKey: "reader_shell",
          toPropertyKey: "readerBackground",
        },
      ],
      // The curator surface is a REAL profile surface: the curator card and the
      // Curator page both render the Verse-scoped subaccount projection. It is
      // declared here so the contract states, normatively, where that content
      // comes from — and `mutablePropertyKeys: []` states just as normatively
      // that NONE of it is presentation state. There is no Config Core
      // operation that can reach a curator biography or a curator link, and no
      // preset can express one.
      profileSurface: {
        surfaceKey: "curator_card",
        rendererKey: "reader.renderer.curator_card.v1",
        payloadContractKey: "reader.curator_profile",
        payloadContractVersion: "1.0.0",
        // Every Reader runtime route requires an active membership, so there is
        // no `public` audience.
        viewerScopes: ["member", "self"],
        // The projection emits a display name on every branch, falling back to
        // the literal role label rather than to the archive's own name.
        requiredFields: ["display_name"],
        optionalFields: [
          { fieldKey: "avatar", absence: { mode: "omit" } },
          { fieldKey: "bio", absence: { mode: "omit" } },
          { fieldKey: "links", absence: { mode: "omit" } },
        ],
        placementKey: "recipeOwned.curator",
        sizeClass: "expanded",
        responsiveBehaviorKey: "reader.curatorRecompose.v1",
        // Deliberately empty. Curator appearance is the Verse-wide curator-card
        // coordinates declared above; there is no per-member Reader override and
        // no twelfth control.
        mutablePropertyKeys: [],
      },
      surfaceOrder: [...READER_SURFACE_ORDER],
      responsiveApplicability: {
        authorityKey: READER_CLASS_AUTHORITY_KEY,
        classes: [
          {
            classKey: READER_ALL_FRAMES_CLASS,
            frames: [
              "desktop_1440", "desktop_1280", "tablet_1024", "tablet_768",
              "phone_390", "phone_320", "zoom_200",
            ],
          },
        ],
        properties: [
          applicability("reader_shell", "readerBackground"),
          applicability("reader_shell", "interfaceFontFamily"),
          applicability("top_mast", "mastBackground"),
          applicability("top_mast", "verseTitleColor"),
          applicability("archive_identity", "displayNameFontFamily"),
          applicability("archive_identity", "displayNameColor"),
          applicability("archive_identity", "displayNameScale"),
          applicability("topic_rail", "railBackground"),
          applicability("curator_card", "cardBackground"),
          applicability("curator_card", "curatorNameFontFamily"),
          applicability("works", "workTitleFontFamily"),
        ],
        // Every foreground in this recipe reads on the same bed in every class,
        // because no coordinate changes bed under recomposition. There is
        // therefore nothing a per-class pair could say that the property-level
        // `contrastAgainst` does not already say.
        contrastPairs: [],
      },
      namedPresets: READER_PRESETS.map((preset) => ({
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
      profileContentAuthorityKey: "verseSubaccount.readerCuratorSafeProjection",
    },
    compatibility: {
      configSchemaVersions: [1],
      resolverVersions: ["design_presentation_resolver_v1"],
      controlRegistryVersion: "1",
      previewRegistryVersion: "1",
      unknownVersionPolicy: "fail_closed",
    },
    metadata: {
      sourceRevision: "variant-layer.reader.final-polish.v1",
      testOnly: false,
      freezeState: { canonicalEligible: true, newInstanceEligible: true },
    },
  };
}

// The sealed self-hash of `rawReaderContract()`.
//
// The digest is sha256 and needs Node, so it is recorded here as a constant and
// re-derived on every backend test run: the Reader contract suite seals the raw
// contract with the real hashing implementation and asserts byte equality with
// this string. Editing the contract without regenerating the constant fails that
// suite immediately — the frozen contract can never silently drift.
export const READER_CONTRACT_HASH =
  "sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9";

const PRODUCTION_AUTHORITIES = createDesignStudioRegistryAuthorities({
  eligibility: "production",
});

export const READER_AUTHORITIES = Object.freeze({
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
export function readerContractInput() {
  const raw = rawReaderContract();
  return {
    ...raw,
    identity: { ...raw.identity, contractHash: READER_CONTRACT_HASH },
  };
}

/**
 * Browser-safe snapshot. It runs the identical structural parse as the Node
 * `parseShapeContract` — unknown fields, foreign registry keys, bad scopes and
 * unsupported versions all still fail closed — and only skips recomputing the
 * sha256 self-hash, whose format is still enforced. It grants no authority.
 */
export function makeReaderContractSnapshot() {
  return parseSealedShapeContractSnapshot(readerContractInput(), READER_AUTHORITIES);
}
