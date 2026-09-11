// Translation Layer V2 — the `chat_community.channel_hub` adapter.
//
// D1 findings that shape it:
//
//   1. Channel creation IS a supported programmatic writer.
//      `createVerseChannelHandler` (`POST /verses/:id/rooms/:roomId/channels`)
//      is owner-gated and reachable through `requestBridge`, exactly as
//      `createVerseInstance` is. So the blueprint's "verify whether channel
//      creation has a supported programmatic writer or only a UI action" resolves
//      to: it has one. No gap to report.
//
//   2. A generated Channel Hub is born with rooms already. The creation RPC
//      takes `p_room_seeds` and the recipe starter seeds them, so the scaffold
//      step does not create rooms — it names CHANNELS inside the room the Verse
//      already has. Creating a second room beside the starter's would be the
//      adapter overriding the recipe, which is not its job.
//
//   3. Messages, members and presence are NEVER fabricated. Channels are
//      containers; a container with manufactured conversation in it is a lie
//      about a community. Nothing here writes a message.
//
//   4. Like Showcase, the hub's own identity is compiled from `builder_config`,
//      so there is no post-creation identity writer to call.
//
//   5. Its contract carries a `length` coordinate (`channel_node.cardTitleSize`,
//      13–17px step 0.5) — a value kind Reader's contract does not have, and one
//      the V1 validator could not judge. Core gained it for this adapter.

import {
  CHANNEL_HUB_LAYOUT_ARCHETYPE_KEY,
  CHANNEL_HUB_LAYOUT_ENTRIES,
  CHANNEL_HUB_LAYOUT_RECIPE_KEY,
  CHANNEL_HUB_LAYOUT_RECIPE_VERSION,
  CHANNEL_HUB_CANONICAL_LAYOUT,
} from "../../../channelHub/layoutSelection.js";
import { createVerseChannelHandler } from "../../../verseService.js";
import * as verseModel from "../../../verseModel.js";
import {
  assembleChoiceSpace,
  catalogDefaultsFor,
  contractFor,
  defaultContractHashFor,
  SELF_VERSE_TEMPLATE_KEY,
} from "../../core/choiceSpace.mjs";
import { callHandler } from "../../core/requestBridge.mjs";

export const CHANNEL_HUB_RECIPE_ID =
  `${CHANNEL_HUB_LAYOUT_ARCHETYPE_KEY}.${CHANNEL_HUB_LAYOUT_RECIPE_KEY}`;

// Copied verbatim from `rora-frontend/src/designStudio/registries/studioRecipeCopy.js`.
const PRESET_COPY = Object.freeze({
  "channelHub.preset.midnight.v1": { label: "Midnight", description: "Near-black and expressive, with a serif voice." },
  "channelHub.preset.foundry.v1": { label: "Foundry", description: "Warm industrial dark, led by strong edges." },
  "channelHub.preset.porcelain.v1": { label: "Porcelain", description: "Cool light neutral with ink text." },
  "channelHub.preset.terrace.v1": { label: "Terrace", description: "Warm light clay, human and unhurried." },
  "channelHub.preset.signal.v1": { label: "Signal", description: "Cool technical dark for dense communities." },
  "channelHub.preset.vellum.v1": { label: "Vellum", description: "Warm paper light, reading first." },
  "channelHub.preset.basalt.v1": { label: "Basalt", description: "Calm cool stone, separated by luminance." },
  "channelHub.preset.emberCourt.v1": { label: "Ember Court", description: "Regal warmth with a restrained gradient." },
  "channelHub.preset.meridian.v1": { label: "Meridian", description: "An airy dim middle ground." },
  "channelHub.preset.kiosk.v1": { label: "Kiosk", description: "Utilitarian maximum legibility." },
});

// Channel Hub's own bounds, from Channel Hub's own authorities — and they are
// materially TIGHTER than Reader's, which is exactly why they are not shared:
//
//   scaffoldLabel <- `createVerseChannelHandler` clamps `name` at 40 and the
//                    channel `slug` at 40, and enforces
//                    `/^[a-z0-9][a-z0-9_-]*$/` — note the UNDERSCORE, which
//                    Reader's topic-key pattern does not allow.
//   scaffoldMax   <- a starter community already ships channels; four generated
//                    ones on top is a crowded hub nobody asked for.
const CHANNEL_HUB_BOUNDS = Object.freeze({
  displayName: 80,
  bio: 300,
  scaffoldLabel: 40,
  scaffoldKey: 40,
  scaffoldKeyPattern: /^[a-z0-9][a-z0-9_-]*$/,
  scaffoldMin: 0,
  scaffoldMax: 4,
});

const CHANNEL_HUB_SCAFFOLD = Object.freeze({
  supported: true,
  noun: "channel",
  pluralNoun: "channels",
  guidance: "channel names this community would actually need on day one",
  example: '"introductions" is a channel, "welcome everyone!" is a message',
});

export function buildChannelHubChoiceSpace({ contractHash } = {}) {
  const contract = contractFor({
    archetypeKey: CHANNEL_HUB_LAYOUT_ARCHETYPE_KEY,
    recipeKey: CHANNEL_HUB_LAYOUT_RECIPE_KEY,
    recipeVersion: CHANNEL_HUB_LAYOUT_RECIPE_VERSION,
    contractHash,
  });
  if (!contract) {
    throw new Error(`No production Channel Hub contract registered for hash ${contractHash || "(none supplied)"}`);
  }
  return assembleChoiceSpace({
    recipeId: CHANNEL_HUB_RECIPE_ID,
    templateKey: SELF_VERSE_TEMPLATE_KEY,
    contract,
    layouts: CHANNEL_HUB_LAYOUT_ENTRIES.map((entry) => ({
      id: entry.id,
      label: entry.label,
      summary: entry.summary,
      intent: entry.intent,
      isCanonical: entry.canonical === true,
    })),
    canonicalLayoutId: CHANNEL_HUB_CANONICAL_LAYOUT,
    presetCopy: PRESET_COPY,
    bounds: CHANNEL_HUB_BOUNDS,
    scaffold: CHANNEL_HUB_SCAFFOLD,
  });
}

export function channelHubCatalogDefaults() {
  return catalogDefaultsFor({
    archetypeKey: CHANNEL_HUB_LAYOUT_ARCHETYPE_KEY,
    recipeKey: CHANNEL_HUB_LAYOUT_RECIPE_KEY,
    fallbackStyleProfile: "community",
  });
}

export function defaultChannelHubContractHash() {
  return defaultContractHashFor({
    archetypeKey: CHANNEL_HUB_LAYOUT_ARCHETYPE_KEY,
    recipeKey: CHANNEL_HUB_LAYOUT_RECIPE_KEY,
    recipeVersion: CHANNEL_HUB_LAYOUT_RECIPE_VERSION,
  });
}

export function buildChannelHubBuilderConfig({ plan, identity, catalogDefaults }) {
  return {
    name: identity.name,
    slug: identity.slug,
    tagline: plan.content.tagline,
    description: plan.content.description,

    archetype: "chat_community",
    recipe: "channel_hub",
    styleProfile: catalogDefaults.styleProfile,

    showcase: {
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
    // A Channel Hub IS its chat. The other two recipes switch it off.
    features: { boards: false, chat_room: true, discovery_rail: false },
    feedFamily: "text_image",
    feedCompositionMode: "text_first",

    layoutPreset: "three_region",
    useDrawer: true,
    navbarPreset: "control",

    defaultSurface: catalogDefaults.defaultSurface,
    navbar: { slots: { left: [{ type: "title" }], center: [], right: [{ type: "profile" }] } },

    recipeLayout: plan.structure.layoutId,

    // Left to the recipe starter, which seeds the room the scaffold step then
    // names channels inside. Declaring rooms here would override the recipe.
    chatRooms: [],
  };
}

// -------------------------------------------------------------- the steps ---

/**
 * Channel Hub scaffold: named, EMPTY channels in the room the recipe starter
 * already created.
 *
 * Containers yes, contents no. Nothing here writes a message, adds a member, or
 * fabricates presence. A channel arrives named, empty and ready.
 *
 * A missing room is not a failure: a Verse whose starter seeded none simply gets
 * no channels, and the owner makes them by hand. Creating a room to hold
 * generated channels would be this adapter overriding the recipe's own starter.
 */
async function stepScaffold({ plan, actor, verseId, ResolverFailure }) {
  const containers = plan.content.scaffold || [];
  if (containers.length === 0) return [];

  const rooms = await verseModel.listVerseRooms({ verseId, userId: actor.id });
  const room = (Array.isArray(rooms) ? rooms : [])
    .filter((entry) => entry?.is_private !== true)
    .sort((a, b) => Number(a.sort_index ?? 0) - Number(b.sort_index ?? 0)
      || Number(a.id) - Number(b.id))[0] || null;

  if (!room?.id) {
    // Honest and non-fatal: the Verse exists and is dressed; it simply has no
    // room to put channels in.
    return { skipped: "no_room", created: [] };
  }

  const created = [];
  for (const [index, container] of containers.entries()) {
    // The channel slug is derived from the label the same way the UI derives it,
    // and validated against Channel Hub's OWN pattern (which permits `_`, unlike
    // Reader's topic keys).
    const slug = container.key
      || container.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

    const { status, body } = await callHandler(createVerseChannelHandler, {
      user: actor,
      params: { id: String(verseId), roomId: String(room.id) },
      body: { slug, name: container.label, kind: "text" },
    });

    // A slug the starter already used is not an error worth failing a whole
    // generation over — the container the model asked for already exists.
    if (status === 409) continue;

    if (status !== 200 && status !== 201) {
      throw new ResolverFailure(
        "scaffold",
        "scaffold_failed",
        body?.error || `Channel ${index + 1} could not be created.`,
        { verseId, detail: { index, code: body?.code || null } },
      );
    }
    created.push({ channelId: String(body?.channel?.id ?? body?.id ?? ""), label: container.label });
  }

  return created;
}

export const channelHubAdapter = Object.freeze({
  id: CHANNEL_HUB_RECIPE_ID,
  templateKey: SELF_VERSE_TEMPLATE_KEY,
  label: "Channel Hub",

  classification: Object.freeze({
    summary: "A community of channels: people talking to each other in named rooms.",
    ownerReason: "The description centers on people gathering and talking with one another.",
    suitedTo: Object.freeze([
      "a club, a group, a fandom, a team, a support space, a server",
      "anything whose primary object is CONVERSATION between members",
      "a space that fails if only one person uses it",
    ]),
    notSuitedTo: Object.freeze([
      "one person's writing, published for readers — that is an archive",
      "one person's work, shown to viewers — that is a gallery",
    ]),
  }),

  buildChoiceSpace: buildChannelHubChoiceSpace,
  catalogDefaults: channelHubCatalogDefaults,
  buildBuilderConfig: buildChannelHubBuilderConfig,

  promptCopy: Object.freeze({
    noun: "Channel Hub Verse",
    shortNoun: "community",
    structureIntro: "You choose the shape and finish of a Channel Hub Verse — a community of channels — from a fixed menu.",
    framingIntro: "You frame a Channel Hub Verse — a community of channels — for someone who is"
      + " about to invite the first people into it. The community is EMPTY and stays empty:"
      + " you describe the place and name its channels. You never write a message, never"
      + " invent a member, and never describe a conversation that has not happened.",
    descriptionAsk: "who this community is for and what people will talk about",
    identityAsk: "a display name for the community",
    identityBioAsk: "describing WHO IT IS FOR and what belongs here — its remit, not its history",
  }),

  steps: Object.freeze([
    Object.freeze({ key: "scaffold", run: stepScaffold }),
  ]),

  summarize({ plan, created, presentation, stepResults }) {
    const scaffold = Array.isArray(stepResults.scaffold)
      ? stepResults.scaffold
      : (stepResults.scaffold?.created || []);
    return {
      name: created.name,
      layoutId: plan.structure.layoutId,
      layoutKey: created.layoutKey,
      presetKey: plan.presentation.presetKey,
      overrideCount: plan.presentation.overrides.length,
      presentation,
      scaffold: scaffold.map((entry) => ({ label: entry.label })),
      identity: plan.content.identity.displayName,
      tagline: plan.content.tagline,
    };
  },
});

export default channelHubAdapter;
