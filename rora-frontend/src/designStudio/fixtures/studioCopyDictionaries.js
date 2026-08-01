// Variant Layer — Design Studio DS-R3 — recipe-owned copy dictionaries.
//
// Contracts carry stable keys, never prose, so the human words live here — in
// fixture/recipe-owned data injected into the shell. The generic Studio source
// contains none of these strings: swap the dictionary and the same components
// speak about a completely different recipe.

// Recipe-owned reading order for the design map. See the materializer's
// recorded deviation: the contract canonicalizes surfaces alphabetically and
// declares no display order, so the recipe supplies one here as ordinary
// presentation data.
export const SWITCHBOARD_SECTION_ORDER = Object.freeze([
  "verse_shell",
  "domain_mast",
  "floor",
  "channel_node",
  "stage",
  "composer",
  "context_pane",
  "profile_card",
]);

export const MINIMAL_SECTION_ORDER = Object.freeze(["canvas"]);

export const SWITCHBOARD_COPY = Object.freeze({
  "recipe.synthetic_switchboard_recipe": "Channel Hub · Switchboard",
  "verse.name": "Night Signal",

  "surface.verse_shell": "Verse",
  "surface.domain_mast": "Domain mast",
  "surface.floor": "Floor",
  "surface.channel_node": "Channel cards",
  "surface.stage": "Stage",
  "surface.composer": "Composer",
  "surface.context_pane": "Context pane",
  "surface.profile_card": "Profile card",

  "switchboard.label.shellBackground": "Verse backdrop",
  "switchboard.label.shellSunkenSurface": "Sunken surface",
  "switchboard.label.mastSurface": "Mast surface",
  "switchboard.label.mastIdentityFontFamily": "Identity face",
  "switchboard.label.mastIdentityColor": "Identity color",
  "switchboard.label.floorSurface": "Floor surface",
  "switchboard.label.floorHairline": "Hairline",
  "switchboard.label.roomHeadingColor": "Room heading",
  "switchboard.label.nodeBackground": "Card surface",
  "switchboard.label.nodeBorderColor": "Card border",
  "switchboard.label.nodeElevation": "Lift",
  "switchboard.label.nodeRadius": "Card radius",
  "switchboard.label.nodeSelectedEdge": "Selected edge",
  "switchboard.label.nodeSelectedSurface": "Selected card surface",
  "switchboard.label.titleColor": "Channel name color",
  "switchboard.label.titleFontFamily": "Channel name face",
  "switchboard.label.titleSize": "Channel name size",
  "switchboard.label.titleWeight": "Channel name weight",
  "switchboard.label.topicColor": "Topic text",
  "switchboard.label.unreadAccent": "Unread badge",
  "switchboard.label.stageSurface": "Stage surface",
  "switchboard.label.stageMastSurface": "Stage header surface",
  "switchboard.label.messageBodyColor": "Message text",
  "switchboard.label.messageAuthorColor": "Author name",
  "switchboard.label.composerSurface": "Composer surface",
  "switchboard.label.composerRadius": "Composer radius",
  "switchboard.label.contextSurface": "Pane surface",
  "switchboard.label.profileCardSurface": "Profile card surface",
  "switchboard.label.profileCardRadius": "Profile card radius",

  "help.switchboard.label.unreadAccent": "Unread counts render on the Floor, so this colour is checked against the Floor surface.",
  "help.switchboard.label.nodeSelectedSurface": "The surface behind the channel you are currently reading.",

  "switchboard.preset.midnight.label": "Midnight",
  "switchboard.preset.midnight.description": "Near-black shell · cool indigo signal",
  "switchboard.preset.foundry.label": "Foundry",
  "switchboard.preset.foundry.description": "Warm industrial dark · border-led hierarchy",
  "switchboard.preset.porcelain.label": "Porcelain",
  "switchboard.preset.porcelain.description": "Cool light · glazed blue ink",
  "switchboard.preset.terrace.label": "Terrace",
  "switchboard.preset.terrace.description": "Warm clay light · rounded and open",
  "switchboard.preset.signal.label": "Signal",
  "switchboard.preset.signal.description": "Dark console · green telemetry",
  "switchboard.preset.vellum.label": "Vellum",
  "switchboard.preset.vellum.description": "Cream paper · serif warmth",
  "switchboard.preset.basalt.label": "Basalt",
  "switchboard.preset.basalt.description": "Monochrome stone · quiet grey",
  "switchboard.preset.emberCourt.label": "Ember Court",
  "switchboard.preset.emberCourt.description": "Plum dark · ember gold court",
  "switchboard.preset.meridian.label": "Meridian",
  "switchboard.preset.meridian.description": "Deep teal · horizon gold line",
  "switchboard.preset.kiosk.label": "Kiosk",
  "switchboard.preset.kiosk.description": "High-contrast utilitarian light",

  "font.specimen": "Night Signal",
  "font.archivo": "Archivo",
  "font.cormorantGaramond": "Cormorant Garamond",
  "font.ibmPlexMono": "IBM Plex Mono",
  "font.ibmPlexSans": "IBM Plex Sans",
  "font.inter": "Inter",
  "font.montserrat": "Montserrat",
  "font.newsreader": "Newsreader",
  "font.spaceGrotesk": "Space Grotesk",
  "font.spectral": "Spectral",

  "shadow.flat": "Flat",
  "shadow.hairline": "Hairline",
  "shadow.lifted": "Lifted",
});

export const MINIMAL_COPY = Object.freeze({
  "recipe.synthetic_minimal_recipe": "Specimen Note",
  "verse.name": "Test Verse 7",

  "surface.canvas": "Note card",

  "minimal.label.noteSurface": "Note surface",
  "minimal.label.noteTextColor": "Note text",
  "minimal.label.noteFontFamily": "Note face",
  "minimal.label.noteRadius": "Corner radius",

  "font.specimen": "Specimen Note",
  "font.ibmPlexMono": "IBM Plex Mono",
  "font.ibmPlexSans": "IBM Plex Sans",
  "font.newsreader": "Newsreader",
});
