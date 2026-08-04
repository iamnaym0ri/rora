// Variant Layer — Design Studio DS-R5 — recipe-owned copy and render vocabulary.
//
// A Shape Contract carries stable `labelKey` strings, never prose, and a
// typography control cannot invent which CSS stack a declared font key means.
// Both are recipe-owned knowledge, so they live here — beside the literal
// loader maps — instead of inside the generic Studio shell, which must stay
// free of every recipe, surface, property and preset name.
//
// Lookup is by the contract's own recipe key, so the runtime passes a value it
// already has and never names a recipe itself.

import {
  CHANNEL_HUB_FONT_STACKS,
} from "../core/recipes/channelHub/channelHubTokenProjection.mjs";

const CHANNEL_HUB_DICTIONARY = Object.freeze({
  "recipe.channel_hub": "Channel Hub",

  "class.wide_desktop": "wide desktop",
  "class.compact": "tablet & phone",

  // ── Typography vocabulary ────────────────────────────────────────────────
  // A face is chosen by how it FEELS, so the list is grouped by character and
  // every row is set in its own family. Five near-identical greys in a flat
  // column read as one choice repeated; a serif beside a mono beside a
  // geometric sans reads as a real decision.
  //
  // The category assignment is reviewed recipe knowledge, not a guess: each key
  // names the classification the face actually belongs to, and the Studio's
  // generic control only reads it through the copy adapter.
  "font.specimen": "Aa Bb Cc 123",
  "font.archivo": "Archivo",
  "font.cormorantGaramond": "Cormorant Garamond",
  "font.ibmPlexMono": "IBM Plex Mono",
  "font.ibmPlexSans": "IBM Plex Sans",
  "font.inter": "Inter",
  "font.montserrat": "Montserrat",
  "font.newsreader": "Newsreader",
  "font.spaceGrotesk": "Space Grotesk",
  "font.spectral": "Spectral",
  "font.spaceMono": "Space Mono",
  "font.deliusSwashCaps": "Delius Swash Caps",
  "font.pacifico": "Pacifico",

  "fontCategory.inter": "grotesk",
  "fontCategory.archivo": "grotesk",
  "fontCategory.ibmPlexSans": "humanist",
  "fontCategory.montserrat": "geometric",
  "fontCategory.spaceGrotesk": "geometric",
  "fontCategory.newsreader": "serif",
  "fontCategory.spectral": "serif",
  "fontCategory.cormorantGaramond": "displaySerif",
  "fontCategory.ibmPlexMono": "mono",
  "fontCategory.spaceMono": "mono",
  "fontCategory.deliusSwashCaps": "expressive",
  "fontCategory.pacifico": "expressive",

  "fontCategory.label.grotesk": "Neutral grotesk",
  "fontCategory.label.humanist": "Humanist sans",
  "fontCategory.label.geometric": "Geometric sans",
  "fontCategory.label.serif": "Editorial serif",
  "fontCategory.label.displaySerif": "Display serif",
  "fontCategory.label.mono": "Technical mono",
  "fontCategory.label.expressive": "Expressive display",

  "surface.verse_shell": "Verse shell",
  "surface.domain_mast": "Verse identity",
  "surface.floor": "The Floor",
  "surface.channel_node": "Channel cards",
  "surface.stage": "Channel stage",
  "surface.composer": "Composer",
  "surface.context_pane": "Context islands",
  "surface.profile_overlay": "Member profile",

  // One line per surface, so the inspector can say what it is you are editing
  // before it says which four values you may change. Optional by contract: a
  // recipe that declares no blurb simply renders none.
  "blurb.surface.verse_shell": "The outer Hub bed every other surface sits on.",
  "blurb.surface.domain_mast": "The masthead that carries the Verse name.",
  "blurb.surface.floor": "The channel column beside the stage.",
  "blurb.surface.channel_node": "One card per channel on the Floor.",
  "blurb.surface.stage": "The reading surface and its channel masthead.",
  "blurb.surface.composer":
    "Contract-fixed. It previews so you can read your changes against it.",
  "blurb.surface.context_pane": "The docked islands beside the stage.",
  "blurb.surface.profile_overlay":
    "Recipe-owned presentation. It previews; it is never edited here.",

  "channelHub.label.hubBackground": "Hub background",
  "help.channelHub.label.hubBackground":
    "The outer surface behind the whole recipe on wide desktop. Solid, or a gradient with exactly two colours.",
  "channelHub.label.compactBackground": "Compact background",
  "help.channelHub.label.compactBackground":
    "One solid colour for both the outer shell and the open channel on tablet, phone and 200% zoom.",
  "channelHub.label.interfaceFontFamily": "Interface font",
  "help.channelHub.label.interfaceFontFamily":
    "Labels, metadata, the composer and supporting controls. Members’ own messages always keep the recipe’s reading face.",
  "channelHub.label.verseTitleFontFamily": "Verse title font",
  "help.channelHub.label.verseTitleFontFamily":
    "The Verse name only. It is the one display-sized role here, so it can carry an expressive face the denser titles cannot.",
  "channelHub.label.verseTitleColor": "Verse title colour",
  "help.channelHub.label.verseTitleColor":
    "Any colour you like, as long as the name stays readable on the surface behind it.",
  "channelHub.label.floorBackground": "Floor background",
  "help.channelHub.label.floorBackground":
    "The desktop Floor bed behind the channel cards — the cards have their own colour.",
  "channelHub.label.cardBackground": "Channel card background",
  "help.channelHub.label.cardBackground":
    "The resting card. Selected and hovered cards are derived from it automatically so selection stays visible.",
  "channelHub.label.cardTitleFontFamily": "Channel card title font",
  "channelHub.label.cardTitleSize": "Channel card title size",
  "channelHub.label.cardTitleColor": "Channel card title colour",
  "channelHub.label.stageBackground": "Channel background",
  "help.channelHub.label.stageBackground":
    "The open channel’s bed, including its empty state. Message bubbles and their content are never affected.",
  "channelHub.label.channelTitleFontFamily": "Channel title font",
  "channelHub.label.channelTitleColor": "Channel title colour",
  "channelHub.label.islandBackground": "Context island colour",
  "help.channelHub.label.islandBackground":
    "One colour shared by the People/Material/Reference controls and the panel they open.",

  "channelHub.preset.midnight.label": "Midnight",
  "channelHub.preset.midnight.description": "Near-black and expressive, with a serif voice.",
  "channelHub.preset.foundry.label": "Foundry",
  "channelHub.preset.foundry.description": "Warm industrial dark, led by strong edges.",
  "channelHub.preset.porcelain.label": "Porcelain",
  "channelHub.preset.porcelain.description": "Cool light neutral with ink text.",
  "channelHub.preset.terrace.label": "Terrace",
  "channelHub.preset.terrace.description": "Warm light clay, human and unhurried.",
  "channelHub.preset.signal.label": "Signal",
  "channelHub.preset.signal.description": "Cool technical dark for dense communities.",
  "channelHub.preset.vellum.label": "Vellum",
  "channelHub.preset.vellum.description": "Warm paper light, reading first.",
  "channelHub.preset.basalt.label": "Basalt",
  "channelHub.preset.basalt.description": "Calm cool stone, separated by luminance.",
  "channelHub.preset.emberCourt.label": "Ember Court",
  "channelHub.preset.emberCourt.description": "Regal warmth with a restrained gradient.",
  "channelHub.preset.meridian.label": "Meridian",
  "channelHub.preset.meridian.description": "An airy dim middle ground.",
  "channelHub.preset.kiosk.label": "Kiosk",
  "channelHub.preset.kiosk.description": "Utilitarian maximum legibility.",
});

const RECIPE_VOCABULARIES = Object.freeze({
  channel_hub: Object.freeze({
    dictionary: CHANNEL_HUB_DICTIONARY,
    fontStacks: CHANNEL_HUB_FONT_STACKS,
    shadows: Object.freeze({}),
  }),
});

const EMPTY = Object.freeze({
  dictionary: Object.freeze({}),
  fontStacks: Object.freeze({}),
  shadows: Object.freeze({}),
});

/**
 * The reviewed copy and render vocabulary for one recipe. An unknown recipe
 * yields empty vocabularies, and the copy adapter then humanizes contract keys
 * — honest, and never an invented word.
 */
export function studioRecipeVocabulary(recipeKey) {
  return RECIPE_VOCABULARIES[recipeKey] || EMPTY;
}
