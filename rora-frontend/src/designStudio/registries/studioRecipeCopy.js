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
import {
  READER_FONT_STACKS,
} from "../core/recipes/reader/readerTokenProjection.mjs";
import {
  SHOWCASE_FONT_STACKS,
} from "../core/recipes/showcase/showcaseTokenProjection.mjs";
import {
  SHOWCASE_RECIPE_SWATCHES,
} from "../core/recipes/showcase/showcasePresetCatalog.mjs";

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

const READER_DICTIONARY = Object.freeze({
  "recipe.reader": "Reader",
  "class.all_frames": "every Reader layout",

  "font.specimen": "Archive Aa 123",
  "font.archivo": "Archivo",
  "font.cormorantGaramond": "Cormorant Garamond",
  "font.ibmPlexMono": "IBM Plex Mono",
  "font.ibmPlexSans": "IBM Plex Sans",
  "font.inter": "Inter",
  "font.jetBrainsMono": "JetBrains Mono",
  "font.montserrat": "Montserrat",
  "font.newsreader": "Newsreader",
  "font.spaceGrotesk": "Space Grotesk",
  "font.spaceMono": "Space Mono",
  "font.spectral": "Spectral",
  "font.courgette": "Courgette",
  "font.deliusSwashCaps": "Delius Swash Caps",
  "font.pacifico": "Pacifico",

  "fontCategory.archivo": "grotesk",
  "fontCategory.inter": "grotesk",
  "fontCategory.ibmPlexSans": "humanist",
  "fontCategory.montserrat": "geometric",
  "fontCategory.spaceGrotesk": "geometric",
  "fontCategory.newsreader": "serif",
  "fontCategory.spectral": "serif",
  "fontCategory.cormorantGaramond": "displaySerif",
  "fontCategory.ibmPlexMono": "mono",
  "fontCategory.jetBrainsMono": "mono",
  "fontCategory.spaceMono": "mono",
  "fontCategory.courgette": "expressive",
  "fontCategory.deliusSwashCaps": "expressive",
  "fontCategory.pacifico": "expressive",

  "fontCategory.label.grotesk": "Neutral grotesk",
  "fontCategory.label.humanist": "Humanist sans",
  "fontCategory.label.geometric": "Geometric sans",
  "fontCategory.label.serif": "Editorial serif",
  "fontCategory.label.displaySerif": "Display serif",
  "fontCategory.label.mono": "Technical mono",
  "fontCategory.label.expressive": "Expressive display",

  "surface.reader_shell": "Reader shell",
  "surface.top_mast": "Top mast",
  "surface.archive_identity": "Archive identity",
  "surface.topic_rail": "Topic rail",
  "surface.curator_card": "Curator card",
  "surface.featured_work": "Featured work",
  "surface.works": "Works index",
  "surface.discussion": "Discussion",

  "blurb.surface.reader_shell": "The archive canvas and its compact interface voice.",
  "blurb.surface.top_mast": "The fixed mast carrying the official Verse identity.",
  "blurb.surface.archive_identity": "The archive display name beneath the official Verse name.",
  "blurb.surface.topic_rail": "The scrollable filing rail shared by every topic.",
  "blurb.surface.curator_card": "The curator summary; biography, links and picture remain profile content.",
  "blurb.surface.featured_work": "Contract-fixed composition using the shared work-title voice.",
  "blurb.surface.works": "The work index and its shared editorial title face.",
  "blurb.surface.discussion": "The per-work response bed; participation rules and content stay fixed.",

  "reader.label.readerBackground": "Reader background",
  "help.reader.label.readerBackground": "The archive canvas. Supporting ink and hairlines are derived for readability.",
  "reader.label.interfaceFontFamily": "Interface font",
  "help.reader.label.interfaceFontFamily": "Mast controls, labels, metadata and topic chips. Long-form reading text stays fixed.",
  "reader.label.mastBackground": "Mast background",
  "reader.label.verseTitleColor": "Verse title colour",
  "help.reader.label.verseTitleColor": "The official Verse name only; the name itself remains identity content.",
  "reader.label.displayNameFontFamily": "Archive name font",
  "reader.label.displayNameColor": "Archive name colour",
  "reader.label.displayNameScale": "Archive name scale",
  "help.reader.label.displayNameScale": "A bounded share of the official Verse-title ramp; it can never outgrow that title.",
  "reader.label.railBackground": "Topic rail background",
  "help.reader.label.railBackground": "One bed for the rail; chip ink, borders and selection are derived automatically.",
  "reader.label.cardBackground": "Curator card background",
  "help.reader.label.cardBackground": "A solid or two-stop linear paint. Action beds and readable ink are derived from it.",
  "reader.label.curatorNameFontFamily": "Curator name font",
  "reader.label.workTitleFontFamily": "Work title font",
  "reader.label.discussionBackground": "Discussion background",
  "help.reader.label.discussionBackground": "The response surface only; comments, availability, moderation and paging do not change.",

  "reader.preset.ivoryDossier.label": "Ivory Dossier",
  "reader.preset.ivoryDossier.description": "A paper-light archive with restrained editorial type.",
  "reader.preset.scholarlySlate.label": "Scholarly Slate",
  "reader.preset.scholarlySlate.description": "Cool graphite with a precise technical voice.",
  "reader.preset.independentPress.label": "Independent Press",
  "reader.preset.independentPress.description": "High-contrast editorial ink with an expressive archive identity.",
  "reader.preset.fieldNotes.label": "Field Notes",
  "reader.preset.fieldNotes.description": "Low-chroma olive and ochre with a filing-first rail.",
  "reader.preset.highLegibility.label": "High Legibility",
  "reader.preset.highLegibility.description": "Maximum plane separation and the clearest sanctioned type roles.",
  "reader.preset.emberStudy.label": "Ember Study",
  "reader.preset.emberStudy.description": "Warm dark study tones with a quiet archival glow.",
});

const SHOWCASE_DICTIONARY = Object.freeze({
  "recipe.showcase_wall": "Showcase",
  "class.all_frames": "every Showcase layout",

  "font.specimen": "Gallery Aa 123",
  "font.archivo": "Archivo",
  "font.cormorantGaramond": "Cormorant Garamond",
  "font.ibmPlexSans": "IBM Plex Sans",
  "font.inter": "Inter",
  "font.montserrat": "Montserrat",
  "font.newsreader": "Newsreader",
  "font.spaceGrotesk": "Space Grotesk",
  "font.spectral": "Spectral",
  "fontCategory.archivo": "grotesk",
  "fontCategory.inter": "grotesk",
  "fontCategory.ibmPlexSans": "humanist",
  "fontCategory.montserrat": "geometric",
  "fontCategory.spaceGrotesk": "geometric",
  "fontCategory.newsreader": "serif",
  "fontCategory.spectral": "serif",
  "fontCategory.cormorantGaramond": "displaySerif",
  "fontCategory.label.grotesk": "Neutral grotesk",
  "fontCategory.label.humanist": "Humanist sans",
  "fontCategory.label.geometric": "Geometric sans",
  "fontCategory.label.serif": "Editorial serif",
  "fontCategory.label.displaySerif": "Display serif",

  "surface.showcase_shell": "Showcase shell",
  "surface.home_rail": "Home Rail",
  "surface.rail_sections": "Rail destinations",
  "surface.wall_canvas": "Wall canvas",
  "surface.verse_identity": "Verse identity",
  "surface.featuring_heading": "Featuring heading",
  "surface.works_heading": "Works heading",
  "surface.work_plate": "Work plate & reel",
  "surface.work_detail_story": "Work detail & Story",
  "surface.series": "Series",
  "surface.artist": "Artist / About",
  "surface.studio_materials": "Studio Materials",
  "surface.composer": "Composer",
  "surface.work_discussion": "Work discussion",
  "surface.composition": "Whole composition",

  "blurb.surface.showcase_shell": "The compact interface voice shared by Showcase chrome.",
  "blurb.surface.home_rail": "The full navigation rail and its identity title.",
  "blurb.surface.rail_sections": "One shared visual role for every destination card.",
  "blurb.surface.wall_canvas": "The exhibition wall behind every main destination.",
  "blurb.surface.verse_identity": "The official Verse name; its words remain identity content.",
  "blurb.surface.featuring_heading": "The Featuring label only, never a Work record title.",
  "blurb.surface.works_heading": "The Works collection heading only.",
  "blurb.surface.work_plate": "Protected composition inheriting wall and interface roles.",
  "blurb.surface.work_detail_story": "Protected Work and long-form reading presentation.",
  "blurb.surface.series": "Protected Series composition.",
  "blurb.surface.artist": "Protected profile content and composition.",
  "blurb.surface.studio_materials": "Protected Resource-backed material composition.",
  "blurb.surface.composer": "Protected creation behavior and geometry.",
  "blurb.surface.work_discussion": "Protected comments, moderation and discussion behavior.",
  "blurb.surface.composition": "The complete gallery hierarchy using synthetic content.",

  "showcase.label.interfaceFontFamily": "Interface font",
  "help.showcase.label.interfaceFontFamily": "Navigation, buttons, form labels and ordinary Showcase chrome. Story prose stays fixed.",
  "showcase.label.railBackground": "Home Rail background",
  "help.showcase.label.railBackground": "Any solid hex colour; supporting rail ink and borders adapt automatically.",
  "showcase.label.railTitleFontFamily": "Home Rail title font",
  "showcase.label.sectionBackground": "Destination card background",
  "showcase.label.sectionTitleFontFamily": "Destination title font",
  "showcase.label.sectionTitleColor": "Destination title colour",
  "help.showcase.label.sectionTitleColor": "Keep every destination name readable against its shared card background.",
  "showcase.label.wallBackground": "Wall background",
  "help.showcase.label.wallBackground": "The canvas behind main destinations; media pixels are never recoloured.",
  "showcase.label.verseTitleFontFamily": "Verse title font",
  "showcase.label.verseTitleColor": "Verse title colour",
  "showcase.label.worksTitleFontFamily": "Works heading font",
  "showcase.label.worksTitleColor": "Works heading colour",
  "showcase.label.featuringTitleFontFamily": "Featuring heading font",
  "showcase.label.featuringTitleColor": "Featuring heading colour",

  "showcase.preset.nocturneGallery.label": "Nocturne Gallery",
  "showcase.preset.nocturneGallery.description": "The polished graphite gallery character, tuned for night.",
  "showcase.preset.whiteCube.label": "White Cube",
  "showcase.preset.whiteCube.description": "Cool, clear exhibition walls with architectural type.",
  "showcase.preset.vermilionSalon.label": "Vermilion Salon",
  "showcase.preset.vermilionSalon.description": "Warm dramatic red and ink with an editorial voice.",
  "showcase.preset.cobaltRoom.label": "Cobalt Room",
  "showcase.preset.cobaltRoom.description": "A deep blue exhibition room with crisp labels.",
  "showcase.preset.paperArchive.label": "Paper Archive",
  "showcase.preset.paperArchive.description": "Warm paper planes and considered archival typography.",
  "showcase.preset.mossAtelier.label": "Moss Atelier",
  "showcase.preset.mossAtelier.description": "Earthy studio greens with quiet editorial headings.",
  "showcase.preset.inkMonochrome.label": "Ink Monochrome",
  "showcase.preset.inkMonochrome.description": "Strict black and white with one modern type voice.",
  "showcase.preset.lilacExhibition.label": "Lilac Exhibition",
  "showcase.preset.lilacExhibition.description": "Restrained violet rooms with soft editorial contrast.",
});

const RECIPE_VOCABULARIES = Object.freeze({
  channel_hub: Object.freeze({
    dictionary: CHANNEL_HUB_DICTIONARY,
    fontStacks: CHANNEL_HUB_FONT_STACKS,
    shadows: Object.freeze({}),
  }),
  reader: Object.freeze({
    dictionary: READER_DICTIONARY,
    fontStacks: READER_FONT_STACKS,
    shadows: Object.freeze({}),
  }),
  showcase_wall: Object.freeze({
    dictionary: SHOWCASE_DICTIONARY,
    fontStacks: SHOWCASE_FONT_STACKS,
    shadows: Object.freeze({}),
    colorSwatches: SHOWCASE_RECIPE_SWATCHES,
  }),
});

const EMPTY = Object.freeze({
  dictionary: Object.freeze({}),
  fontStacks: Object.freeze({}),
  shadows: Object.freeze({}),
  colorSwatches: Object.freeze([]),
});

/**
 * The reviewed copy and render vocabulary for one recipe. An unknown recipe
 * yields empty vocabularies, and the copy adapter then humanizes contract keys
 * — honest, and never an invented word.
 */
export function studioRecipeVocabulary(recipeKey) {
  return RECIPE_VOCABULARIES[recipeKey] || EMPTY;
}
