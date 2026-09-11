// Translation Layer V2 — the `gallery_showcase.showcase_wall` adapter.
//
// This is the CHEAPEST of the three adapters, and the reason is worth recording
// because it is the strongest evidence that the core generalization worked: it
// declares **no resolver steps at all**.
//
// Two D1 findings drive that:
//
//   1. Showcase's own identity — the wall display name and the wall statement —
//      is compiled from `builder_config` (`compiler.cjs` → `wallDisplayName`
//      from `showcase.title`, `subtitle` from `tagline || description`) and
//      projected by `projectWallIdentity`. There is no post-creation identity
//      writer to call because there is nothing left to write: it all lands at
//      creation. Unlike Reader, which owns a separate `updateReaderCuratorProfile`.
//
//   2. Showcase has NO creatable container. A "series" is a metadata field on a
//      Work, exactly as a Reader topic is — so a series materialises from work
//      metadata and cannot exist before the first work. And a Showcase Work
//      cannot be created empty: `createShowcaseWork` throws
//      `SHOWCASE_MEDIA_REQUIRED` ("A work image is required") before anything
//      else. Generation produces no images, ever. So a generated Showcase is a
//      prepared gallery awaiting its first hanging, with `scaffold.supported`
//      false and the framing prompt told to return `[]`.
//
// Reader's bodiless-draft trick does not transfer, and the honest answer is to
// say so rather than manufacture an image.

import {
  SHOWCASE_LAYOUT_ARCHETYPE_KEY,
  SHOWCASE_LAYOUT_ENTRIES,
  SHOWCASE_LAYOUT_RECIPE_KEY,
  SHOWCASE_LAYOUT_RECIPE_VERSION,
  SHOWCASE_CANONICAL_LAYOUT,
} from "../../../showcase/layoutSelection.js";
import {
  assembleChoiceSpace,
  catalogDefaultsFor,
  contractFor,
  defaultContractHashFor,
  SELF_VERSE_TEMPLATE_KEY,
} from "../../core/choiceSpace.mjs";

export const SHOWCASE_RECIPE_ID = `${SHOWCASE_LAYOUT_ARCHETYPE_KEY}.${SHOWCASE_LAYOUT_RECIPE_KEY}`;

// Copied verbatim from `rora-frontend/src/designStudio/registries/studioRecipeCopy.js`,
// which is the real copy authority. The backend cannot import it (the Studio
// import allowlist forbids it), so it is restated here — the same arrangement
// Reader's adapter uses, and for the same reason.
const PRESET_COPY = Object.freeze({
  "showcase.preset.nocturneGallery.v1": {
    label: "Nocturne Gallery",
    description: "The polished graphite gallery character, tuned for night.",
  },
  "showcase.preset.whiteCube.v1": {
    label: "White Cube",
    description: "Cool, clear exhibition walls with architectural type.",
  },
  "showcase.preset.vermilionSalon.v1": {
    label: "Vermilion Salon",
    description: "Warm dramatic red and ink with an editorial voice.",
  },
  "showcase.preset.cobaltRoom.v1": {
    label: "Cobalt Room",
    description: "A deep blue exhibition room with crisp labels.",
  },
  "showcase.preset.paperArchive.v1": {
    label: "Paper Archive",
    description: "Warm paper planes and considered archival typography.",
  },
  "showcase.preset.mossAtelier.v1": {
    label: "Moss Atelier",
    description: "Earthy studio greens with quiet editorial headings.",
  },
  "showcase.preset.inkMonochrome.v1": {
    label: "Ink Monochrome",
    description: "Strict black and white with one modern type voice.",
  },
  "showcase.preset.lilacExhibition.v1": {
    label: "Lilac Exhibition",
    description: "Restrained violet rooms with soft editorial contrast.",
  },
});

// Showcase's own bounds, from Showcase's own authorities — never copied from
// Reader's, which differ (Reader's curator bio is 400; the wall statement is
// projected at 1200 but WRITTEN through the 100-character builder tagline).
//
//   displayName <- `showcase.title` in the builder schema, projected as
//                  `wallDisplayName` and sliced at 200 by `projectWallIdentity`.
//                  Held to 80 so a gallery name stays a name.
//   bio         <- `showcase.description`, the browse-card description.
const SHOWCASE_BOUNDS = Object.freeze({
  displayName: 80,
  bio: 300,
  // Present for shape completeness only; nothing may use them, because the
  // scaffold is unsupported and the validator rejects a non-empty list.
  scaffoldLabel: 120,
  scaffoldKey: 120,
  scaffoldKeyPattern: /^[a-z0-9][a-z0-9-]*$/,
  scaffoldMin: 0,
  scaffoldMax: 0,
});

const SHOWCASE_SCAFFOLD = Object.freeze({
  supported: false,
  noun: "series",
  pluralNoun: "series",
  guidance: "(unsupported — a Showcase series exists only once a work is hung in it)",
  example: "",
  // Kept as prose so the report and the prompt can both say WHY, not just no.
  unsupportedReason:
    "A Showcase series is metadata on a Work, and a Showcase Work cannot be created "
    + "without an image (createShowcaseWork → SHOWCASE_MEDIA_REQUIRED). Generation "
    + "produces no images, so there is no honest way to create one.",
});

export function buildShowcaseChoiceSpace({ contractHash } = {}) {
  const contract = contractFor({
    archetypeKey: SHOWCASE_LAYOUT_ARCHETYPE_KEY,
    recipeKey: SHOWCASE_LAYOUT_RECIPE_KEY,
    recipeVersion: SHOWCASE_LAYOUT_RECIPE_VERSION,
    contractHash,
  });
  if (!contract) {
    throw new Error(`No production Showcase contract registered for hash ${contractHash || "(none supplied)"}`);
  }
  return assembleChoiceSpace({
    recipeId: SHOWCASE_RECIPE_ID,
    templateKey: SELF_VERSE_TEMPLATE_KEY,
    contract,
    layouts: SHOWCASE_LAYOUT_ENTRIES.map((entry) => ({
      id: entry.id,
      label: entry.label,
      summary: entry.summary,
      intent: entry.intent,
      isCanonical: entry.canonical === true,
    })),
    canonicalLayoutId: SHOWCASE_CANONICAL_LAYOUT,
    presetCopy: PRESET_COPY,
    bounds: SHOWCASE_BOUNDS,
    scaffold: SHOWCASE_SCAFFOLD,
  });
}

export function showcaseCatalogDefaults() {
  return catalogDefaultsFor({
    archetypeKey: SHOWCASE_LAYOUT_ARCHETYPE_KEY,
    recipeKey: SHOWCASE_LAYOUT_RECIPE_KEY,
    fallbackStyleProfile: "minimal",
  });
}

export function defaultShowcaseContractHash() {
  return defaultContractHashFor({
    archetypeKey: SHOWCASE_LAYOUT_ARCHETYPE_KEY,
    recipeKey: SHOWCASE_LAYOUT_RECIPE_KEY,
    recipeVersion: SHOWCASE_LAYOUT_RECIPE_VERSION,
  });
}

/**
 * The builder config, field by field.
 *
 * `showcase.title` and `showcase.description` are load-bearing here in a way
 * they are not for Reader: the compiler reads `showcase.title` into the wall's
 * own `wallDisplayName`, and `tagline` into the wall STATEMENT. So the identity
 * framing the model produced is written HERE, at creation, and the adapter needs
 * no identity step afterwards.
 *
 * The feed fields do NOT differ from Reader's, and that surprised me: a gallery
 * is image-first in every way that matters, but `feedFamily`/`feedCompositionMode`
 * are not where that lives. See the note at those fields.
 */
export function buildShowcaseBuilderConfig({ plan, identity, catalogDefaults }) {
  return {
    name: identity.name,
    slug: identity.slug,
    tagline: plan.content.tagline,
    description: plan.content.description,

    archetype: "gallery_showcase",
    recipe: "showcase_wall",
    styleProfile: catalogDefaults.styleProfile,

    showcase: {
      // The WALL's display name — distinct from the Verse name, and the reason
      // Showcase needs no post-creation identity writer.
      title: plan.content.identity.displayName,
      description: plan.content.identity.bio,
      heroImageUrl: "",
      backgroundImageUrl: "",
      browseAnimationUrl: "",
      stats: [
        { label: "Launch state", value: "Ready" },
        { label: "Owner setup", value: "Command Panel" },
      ],
    },

    tone: plan.structure.tone,
    privacy: identity.privacy,
    hero: { type: "palette", value: plan.structure.heroPalette },
    accent_color: catalogDefaults.accentColor,

    feedSort: "latest",
    features: { boards: false, chat_room: false, discovery_rail: false },
    // These match what a HAND-BUILT Showcase actually carries (verified against
    // live verse 215): `text_image` / `text_first`, identical to Reader and
    // Channel Hub. They are not what makes a Showcase a Showcase — the recipe
    // identity and the layout are. An earlier draft here guessed
    // `image_first`/`media_first` on the reasoning that a gallery is
    // image-first; neither is a member of the compiler's enums
    // (`FEED_CONTENT_FAMILIES`, `FEED_COMPOSITION_MODES`) and the gate returned
    // COMPILE_ERROR on all three plans. Match the Creator, do not reason about it.
    feedFamily: "text_image",
    feedCompositionMode: "text_first",

    layoutPreset: "three_region",
    useDrawer: true,
    navbarPreset: "control",

    defaultSurface: catalogDefaults.defaultSurface,
    navbar: { slots: { left: [{ type: "title" }], center: [], right: [{ type: "profile" }] } },

    recipeLayout: plan.structure.layoutId,

    chatRooms: [],
  };
}

export const showcaseAdapter = Object.freeze({
  id: SHOWCASE_RECIPE_ID,
  templateKey: SELF_VERSE_TEMPLATE_KEY,
  label: "Showcase",

  classification: Object.freeze({
    summary: "A curated gallery wall: work shown for its own sake, hung and captioned by one curator.",
    ownerReason: "The description centers on visual or physical work that people will come to view.",
    suitedTo: Object.freeze([
      "photography, illustration, design, craft, art, a portfolio",
      "anything whose primary object is an IMAGE or an object someone looks at",
      "a body of work presented in series, with materials and provenance",
    ]),
    notSuitedTo: Object.freeze([
      "prose someone reads start to finish — that is an archive",
      "conversation between members — that is a community",
    ]),
  }),

  buildChoiceSpace: buildShowcaseChoiceSpace,
  catalogDefaults: showcaseCatalogDefaults,
  buildBuilderConfig: buildShowcaseBuilderConfig,

  promptCopy: Object.freeze({
    noun: "Showcase Verse",
    shortNoun: "gallery",
    structureIntro: "You choose the shape and finish of a Showcase Verse — a curated gallery wall — from a fixed menu.",
    framingIntro: "You frame a Showcase Verse — a curated gallery wall — for an artist who is"
      + " about to hang their first work in it. The gallery is EMPTY and stays empty: you"
      + " describe the room. You never invent the work, and you never describe an image.",
    descriptionAsk: "what this gallery shows and whose work it holds",
    identityAsk: "a display name for the gallery itself",
    identityBioAsk: "describing WHAT THE GALLERY SHOWS — the kind of work, the materials, the remit",
  }),

  // NO STEPS. Everything Showcase can be given at generation time is given at
  // creation time. See the header.
  steps: Object.freeze([]),

  summarize({ plan, created, presentation }) {
    return {
      name: created.name,
      layoutId: plan.structure.layoutId,
      layoutKey: created.layoutKey,
      presetKey: plan.presentation.presetKey,
      overrideCount: plan.presentation.overrides.length,
      presentation,
      scaffold: [],
      identity: plan.content.identity.displayName,
      tagline: plan.content.tagline,
    };
  },
});

export default showcaseAdapter;
