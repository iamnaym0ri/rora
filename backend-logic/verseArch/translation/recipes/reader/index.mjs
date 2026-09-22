// Translation Layer V2 — the `editorial_journal.reader` adapter.
//
// Everything Reader-specific lives here and nowhere else. Core knows only the
// uniform interface below:
//
//   id / templateKey / label / classification   who this recipe is, and when to pick it
//   buildChoiceSpace()                          the closed menu, from live authorities
//   catalogDefaults()                           the builder values the Creator computes
//   buildBuilderConfig()                        field-by-field creation payload
//   promptCopy                                  the recipe's own voice in both calls
//   steps[]                                     ordered resolver steps, own writers
//   summarize()                                 what the caller is told was made
//
// Its bounds are pinned to READER's OWN metadata authority, never copied from
// another recipe's. The V1 recon found per-coordinate font allowlists differing
// inside a single recipe; assuming content bounds match across recipes would be
// reckless.

import {
  READER_LAYOUT_ARCHETYPE_KEY,
  READER_LAYOUT_ENTRIES,
  READER_LAYOUT_RECIPE_KEY,
  READER_LAYOUT_RECIPE_VERSION,
  READER_CANONICAL_LAYOUT,
} from "../../../reader/layoutSelection.js";
import { updateReaderCuratorProfile } from "../../../recipes/readerRuntimeService.js";
import { createAestheticPost } from "../../../verseService.js";
import {
  assembleChoiceSpace,
  catalogDefaultsFor,
  contractFor,
  defaultContractHashFor,
  SELF_VERSE_TEMPLATE_KEY,
} from "../../core/choiceSpace.mjs";
import { callHandler } from "../../core/requestBridge.mjs";

export const READER_RECIPE_ID = `${READER_LAYOUT_ARCHETYPE_KEY}.${READER_LAYOUT_RECIPE_KEY}`;

// Copied VERBATIM from `rora-frontend/src/designStudio/registries/studioRecipeCopy.js`,
// which is the real copy authority. The contract carries only
// `labelKey`/`descriptionKey`, and the backend cannot import the frontend copy
// (the Studio import allowlist forbids it), so it is restated here — the same
// arrangement the other two adapters use. Verbatim matters: an "improved"
// description here would be this layer quietly disagreeing with the product.
const PRESET_COPY = Object.freeze({
  "reader.preset.ivoryDossier.v1": {
    label: "Ivory Dossier",
    description: "A paper-light archive with restrained editorial type.",
  },
  "reader.preset.scholarlySlate.v1": {
    label: "Scholarly Slate",
    description: "Cool graphite with a precise technical voice.",
  },
  "reader.preset.independentPress.v1": {
    label: "Independent Press",
    description: "High-contrast editorial ink with an expressive archive identity.",
  },
  "reader.preset.fieldNotes.v1": {
    label: "Field Notes",
    description: "Low-chroma olive and ochre with a filing-first rail.",
  },
  "reader.preset.highLegibility.v1": {
    label: "High Legibility",
    description: "Maximum plane separation and the clearest sanctioned type roles.",
  },
  "reader.preset.emberStudy.v1": {
    label: "Ember Study",
    // Verbatim from the copy authority, deliberately. An earlier draft here
    // enriched this description on the assumption that Ember Study's 0/6
    // showing in V1 was a weak-description problem. F3 tested that directly:
    // it is chosen 3/3 for a night-reading brief with THIS text. The
    // description was never the cause — V1 simply had no such description
    // among its ten.
    description: "Warm dark study tones with a quiet archival glow.",
  },
});

// Reader's own bounds, from Reader's own authorities.
//
//   displayName / bio  <- `readerRuntimeService` READER_PROFILE_BOUNDS / READER_CURATOR_BOUNDS
//   scaffoldLabel      <- `readerMetadata` MAX_TOPIC (a container name becomes a topic)
//   scaffoldKey        <- `readerMetadata` MAX_TOPIC_KEY
//
// Pinned by `tests/translationPlanValidator.mjs`, which fails if either
// authority moves.
const READER_BOUNDS = Object.freeze({
  displayName: 80,
  bio: 400,
  scaffoldLabel: 80,
  scaffoldKey: 80,
  scaffoldKeyPattern: /^[a-z0-9][a-z0-9-]*$/,
  scaffoldMin: 0,
  scaffoldMax: 6,
});

// A room with one shelf is not scaffolding and a room with a dozen is furniture
// the owner did not ask for. Zero is legitimate.
const READER_SCAFFOLD = Object.freeze({
  supported: true,
  noun: "topic",
  pluralNoun: "topics",
  guidance: "topic names the owner is likely to file work under",
  example: '"Fieldwork" is a shelf, "What I Saw at Low Tide" is an essay',
});

export function buildReaderChoiceSpace({ contractHash } = {}) {
  const contract = contractFor({
    archetypeKey: READER_LAYOUT_ARCHETYPE_KEY,
    recipeKey: READER_LAYOUT_RECIPE_KEY,
    recipeVersion: READER_LAYOUT_RECIPE_VERSION,
    contractHash,
  });
  if (!contract) {
    throw new Error(`No production Reader contract registered for hash ${contractHash || "(none supplied)"}`);
  }
  return assembleChoiceSpace({
    recipeId: READER_RECIPE_ID,
    templateKey: SELF_VERSE_TEMPLATE_KEY,
    contract,
    layouts: READER_LAYOUT_ENTRIES.map((entry) => ({
      id: entry.id,
      label: entry.label,
      summary: entry.summary,
      intent: entry.intent,
      isCanonical: entry.canonical === true,
    })),
    canonicalLayoutId: READER_CANONICAL_LAYOUT,
    presetCopy: PRESET_COPY,
    bounds: READER_BOUNDS,
    scaffold: READER_SCAFFOLD,
  });
}

export function readerCatalogDefaults() {
  return catalogDefaultsFor({
    archetypeKey: READER_LAYOUT_ARCHETYPE_KEY,
    recipeKey: READER_LAYOUT_RECIPE_KEY,
    fallbackStyleProfile: "editorial",
  });
}

export function defaultReaderContractHash() {
  return defaultContractHashFor({
    archetypeKey: READER_LAYOUT_ARCHETYPE_KEY,
    recipeKey: READER_LAYOUT_RECIPE_KEY,
    recipeVersion: READER_LAYOUT_RECIPE_VERSION,
  });
}

/**
 * Construct the builder config one field at a time.
 *
 * Every value is either the human's (name/slug/privacy), a validated plan value
 * (tone/heroPalette/tagline/description/layout), or a catalog-derived constant
 * that the Creator also sends. Nothing is copied wholesale from anywhere.
 *
 * The non-obvious constants are the Creator's own derivations for Reader, kept
 * identical so a generated Verse and a hand-built one compile to the same
 * shape: Reader's recipe metadata reports `structureType: multi_region`, which
 * is what drives the three-region/drawer/control-navbar trio.
 */
export function buildReaderBuilderConfig({ plan, identity, catalogDefaults }) {
  return {
    name: identity.name,
    slug: identity.slug,
    tagline: plan.content.tagline,
    description: plan.content.description,

    archetype: "editorial_journal",
    recipe: "reader",
    styleProfile: catalogDefaults.styleProfile,

    showcase: {
      title: identity.name,
      description: plan.content.description || plan.content.tagline,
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
    feedFamily: "text_image",
    feedCompositionMode: "text_first",

    // Reader is multi-region; these three travel together.
    layoutPreset: "three_region",
    useDrawer: true,
    navbarPreset: "control",

    defaultSurface: catalogDefaults.defaultSurface,
    navbar: { slots: { left: [{ type: "title" }], center: [], right: [{ type: "profile" }] } },

    // The Reader layout authority validates this at the creation boundary; an
    // unregistered value never reaches here because the plan validator already
    // refused it.
    recipeLayout: plan.structure.layoutId,

    chatRooms: [],
  };
}

// -------------------------------------------------------------- the steps ---

async function stepIdentityFraming({ plan, actor, verseId, ResolverFailure }) {
  try {
    await updateReaderCuratorProfile({
      verseId,
      userId: actor.id,
      patch: {
        displayName: plan.content.identity.displayName,
        bio: plan.content.identity.bio,
      },
    });
  } catch (error) {
    throw new ResolverFailure(
      "identity",
      "identity_failed",
      error?.message || "The archive identity could not be saved.",
      { verseId, detail: error?.code || null },
    );
  }
  return { displayName: plan.content.identity.displayName };
}

/**
 * Reader scaffold: one EMPTY, OWNER-ONLY draft per named topic.
 *
 * This is not a work and it is not a shortcut around the doctrine. Reader has no
 * topic writer at all — topics MATERIALISE from `metadata.reader.topic` on
 * works, so an empty archive has no topic scaffolding to hold. A draft is
 * literally how a Reader topic comes into existence.
 *
 * Two repository facts make it safe (both verified, B3):
 *
 *   1. `createAestheticPost` exempts Reader from its "must include media or
 *      caption" rule — "a Reader work is text-first and needs no caption/media:
 *      the title/excerpt carries the entry". So a BODILESS draft is creatable.
 *      No `caption` is sent. Nothing is authored.
 *   2. `rora_posts.visibility` carries an OWNER-ONLY state, enforced centrally by
 *      `selfVerseVisibilityPolicy.evaluateSelfVersePostVisibility` at BOTH the
 *      list boundary and the single-item boundary. Such a draft is invisible to
 *      members and to the public — it cannot appear under the owner's
 *      authorship because it does not appear at all. The value written is
 *      `private`; see the note at the write site for why not `owner_only`.
 *
 * The title is the TOPIC NAME, deliberately. An essay title would be authored
 * content wearing a container's clothes.
 */
async function stepScaffold({ plan, actor, verseId, ResolverFailure }) {
  const created = [];

  for (const [index, container] of (plan.content.scaffold || []).entries()) {
    const reader = {
      kind: "work",
      // The container's name, not a title for something written.
      title: container.label,
      topic: container.label,
      ...(container.key ? { topicKey: container.key } : {}),
      featured: false,
      discussionEnabled: true,
    };

    const meta = {
      verseId,
      verseType: "self_verse",
      // NO caption. A scaffold entry has no body, by doctrine and by design.
      //
      // `private`, not `owner_only`, and the difference is a real platform
      // finding rather than a preference. `selfVerseVisibilityPolicy`
      // normalizes BOTH to the same OWNER_ONLY semantic — but the column does
      // not: `rora_posts_visibility_check` allows only
      // `public | followers | verse_only | private`. Writing `owner_only`
      // fails at insert with a 23514, which is how the gate found it. The
      // WRITABLE vocabulary is narrower than the POLICY vocabulary; `private`
      // is the value that satisfies both.
      visibility: "private",
      hashtags: [],
      contentFamily: "text_only",
      layoutFamily: "column",
      focusMode: "reader",
      // Track A / A2c — a positive marker, so a scaffold container can never
      // be mistaken for a published work. Nothing else can tell them apart:
      // a container carries `reader.kind = "work"` and a stamped
      // `reader.publishedAt` exactly as a real work does. It sits OUTSIDE
      // `reader`, whose key set is closed (`READER_FIELD_KEYS`).
      readerScaffold: true,
      reader,
    };

    const { status, body } = await callHandler(createAestheticPost, {
      user: actor,
      // `meta` travels as a JSON string exactly as the multipart route delivers
      // it; `verseId`/`verseType` are also lifted to the body so the runtime
      // context builder (which only reads an OBJECT meta) still resolves them.
      body: { meta: JSON.stringify(meta), verseId, verseType: "self_verse" },
      files: [],
      verseRuntimeContext: true,
    });

    if (status !== 200 || !body?.ok || !body?.postId) {
      throw new ResolverFailure(
        "scaffold",
        "scaffold_failed",
        body?.error || `Container ${index + 1} could not be created.`,
        { verseId, detail: { index, code: body?.code || null } },
      );
    }

    created.push({ draftId: String(body.postId), label: container.label });
  }

  return created;
}

// ------------------------------------------------------------- the adapter --

export const readerAdapter = Object.freeze({
  id: READER_RECIPE_ID,
  templateKey: SELF_VERSE_TEMPLATE_KEY,
  label: "Reader",

  // What the cross-recipe classifier is told. Deliberately about the SHAPE of
  // the thing the person described, never about the technology.
  classification: Object.freeze({
    summary: "A quiet, text-first publishing archive: writing filed under topics, read start to finish.",
    ownerReason: "The description centers on writing that people will read and return to.",
    suitedTo: Object.freeze([
      "essays, articles, field notes, research writing, criticism, a journal",
      "anything whose primary object is prose someone reads",
      "an archive whose value is that past pieces stay findable",
    ]),
    notSuitedTo: Object.freeze([
      "images or objects shown for their own sake — that is a gallery",
      "conversation between members — that is a community",
    ]),
  }),

  buildChoiceSpace: buildReaderChoiceSpace,
  catalogDefaults: readerCatalogDefaults,
  buildBuilderConfig: buildReaderBuilderConfig,

  promptCopy: Object.freeze({
    noun: "Reader Verse",
    shortNoun: "archive",
    structureIntro: "You choose the shape and finish of a Reader Verse — a quiet publishing archive — from a fixed menu.",
    framingIntro: "You frame a Reader Verse — a quiet, text-first publishing archive — for someone"
      + " who is about to start writing in it. The archive is EMPTY and stays empty: you"
      + " describe the room and name its shelves. You never write what goes on them.",
    descriptionAsk: "what this archive is FOR and what will be collected in it",
    identityAsk: "a display name for the archive's keeper",
    identityBioAsk: "describing THE ARCHIVE'S REMIT — what it collects, why, and for whom",
  }),

  steps: Object.freeze([
    Object.freeze({ key: "identity", run: stepIdentityFraming }),
    Object.freeze({ key: "scaffold", run: stepScaffold }),
  ]),

  summarize({ plan, created, presentation, stepResults }) {
    return {
      name: created.name,
      layoutId: plan.structure.layoutId,
      layoutKey: created.layoutKey,
      presetKey: plan.presentation.presetKey,
      overrideCount: plan.presentation.overrides.length,
      presentation,
      // Containers, named. Never contents.
      scaffold: (stepResults.scaffold || []).map((entry) => ({ label: entry.label })),
      identity: stepResults.identity?.displayName || plan.content.identity.displayName,
      tagline: plan.content.tagline,
    };
  },
});

export default readerAdapter;
