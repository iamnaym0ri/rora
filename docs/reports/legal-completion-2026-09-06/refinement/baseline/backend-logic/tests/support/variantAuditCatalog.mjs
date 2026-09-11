// Variant Reachability Audit — the directed description catalog.
//
// One description per variant, written to unambiguously select that variant and
// nothing else. Every expected answer here was written BEFORE the first run, so
// a score is a score and not a rationalisation.
//
// This file is DATA, not logic. It is deliberately a plain table keyed by the
// identifiers the live choice space itself produces, so `variantAuditCoverage.mjs`
// can diff it against the live registries and FAIL when a new layout, preset or
// coordinate appears without a directed test. That failure is the whole point:
// the variant space will grow, and an audit that silently stops covering it is
// worse than no audit.
//
// HOW TO EXTEND
//   · a new layout   -> add its id to LAYOUT_DESCRIPTIONS
//   · a new preset   -> add its key to PRESET_DESCRIPTIONS
//   · a new coordinate -> add `surfaceKey.propertyKey` to COORDINATE_DESCRIPTIONS,
//                         with a description that names the thing the coordinate
//                         controls in the owner's words, never the identifier
//   · a new recipe   -> add a SUBJECT entry so directed finish/coordinate tests
//                       have a neutral subject to hang on
//
// A description that names the identifier would test nothing but string copying.
// Every one below describes the OUTCOME a person would ask for.

// A neutral one-clause subject per recipe. Directed presentation tests pair a
// subject with the thing under test, because the framing call still has to write
// something and a bare colour instruction is not a brief.
export const SUBJECTS = Object.freeze({
  "editorial_journal.reader": "An archive of essays about rivers.",
  "gallery_showcase.showcase_wall": "A gallery of my printmaking.",
  "chat_community.channel_hub": "A community for people who restore old radios.",
});

export const LAYOUT_DESCRIPTIONS = Object.freeze({
  // ---- Reader ------------------------------------------------------------
  "reader.layout.ink_archive.v1":
    "An archive of essays about rivers. Open with the masthead and one featured piece, "
    + "then run the full index of everything published underneath it.",
  "reader.layout.reading_room.v1":
    "An archive of essays about rivers. Keep a standing index of every topic, the curator "
    + "and the sources pinned beside the reading area the whole time, so nothing is ever more "
    + "than a glance away while I read.",
  "reader.layout.broadsheet.v1":
    "An archive of essays about rivers. Lead the page with the current piece the way a printed "
    + "newspaper leads with its front-page story, and let the catalogue, the curator and the "
    + "sources follow down the sheet below it.",

  // ---- Showcase ----------------------------------------------------------
  "showcase.layout.homeRail.v1":
    "A gallery of my printmaking. A standing index of the collection down one side, with a "
    + "featured stage beside it — balanced, nothing dominant.",
  "showcase.layout.promenade.v1":
    "A gallery of my printmaking. I want a visitor to walk through the work one room at a time, "
    + "as a sequence rather than a grid they scan.",
  "showcase.layout.cabinet.v1":
    "A gallery of my printmaking. Breadth first: show the whole catalogue at once, indexed, with "
    + "the provenance and dimensions visible on every record.",

  // ---- Channel Hub -------------------------------------------------------
  "channel_hub.layout.switchboard.v1":
    "A community for people who restore old radios. Give equal weight to the community wall and "
    + "the conversation — neither should crowd out the other.",
  "channel_hub.layout.stage_forward_rail.v1":
    "A community for people who restore old radios. The conversation comes first; shrink "
    + "navigation down to a narrow rail at the edge.",
  "channel_hub.layout.community_map.v1":
    "A community for people who restore old radios. Lay the whole community out spatially, like a "
    + "map you look across, and only summon a conversation once someone picks a place on it.",
});

export const PRESET_DESCRIPTIONS = Object.freeze({
  // ---- Reader ------------------------------------------------------------
  "reader.preset.ivoryDossier.v1":
    "An archive of essays about rivers. Make it pale, like paper, with restrained editorial type.",
  "reader.preset.scholarlySlate.v1":
    "An archive of essays about rivers. Cool grey graphite throughout, precise and technical.",
  "reader.preset.independentPress.v1":
    "An archive of essays about rivers. Hard editorial ink at high contrast, and let the archive's "
    + "own name be expressive rather than neutral.",
  "reader.preset.fieldNotes.v1":
    "An archive of essays about rivers. Muted olive and ochre, low colour, with a rail built for "
    + "filing things away.",
  "reader.preset.highLegibility.v1":
    "An archive of essays about rivers. Legibility above everything: the strongest possible "
    + "separation between planes and the plainest type roles available.",
  "reader.preset.emberStudy.v1":
    "An archive of essays about rivers, read late at night. Warm dark study tones with a quiet glow.",

  // ---- Showcase ----------------------------------------------------------
  "showcase.preset.cobaltRoom.v1":
    "A gallery of my printmaking. Deep blue exhibition rooms with crisp labels.",
  "showcase.preset.inkMonochrome.v1":
    "A gallery of my printmaking. Strict black and white only, and a single modern type voice.",
  "showcase.preset.lilacExhibition.v1":
    "A gallery of my printmaking. Restrained violet rooms with soft editorial contrast.",
  "showcase.preset.mossAtelier.v1":
    "A gallery of my printmaking. Earthy studio greens with quiet editorial headings.",
  "showcase.preset.nocturneGallery.v1":
    "A gallery of my printmaking. Polished graphite, tuned for viewing at night.",
  "showcase.preset.paperArchive.v1":
    "A gallery of my printmaking. Warm paper planes and considered archival typography.",
  "showcase.preset.vermilionSalon.v1":
    "A gallery of my printmaking. Warm dramatic red and ink, hung salon-style.",
  "showcase.preset.whiteCube.v1":
    "A gallery of my printmaking. Cool clear white exhibition walls and architectural type.",

  // ---- Channel Hub -------------------------------------------------------
  "channelHub.preset.basalt.v1":
    "A community for people who restore old radios. Calm cool stone, with the planes separated by "
    + "brightness rather than colour.",
  "channelHub.preset.emberCourt.v1":
    "A community for people who restore old radios. Regal warmth, with one restrained gradient.",
  "channelHub.preset.foundry.v1":
    "A community for people who restore old radios. Warm industrial dark, led by strong edges.",
  "channelHub.preset.kiosk.v1":
    "A community for people who restore old radios. Utilitarian and maximally legible, nothing "
    + "decorative anywhere.",
  "channelHub.preset.meridian.v1":
    "A community for people who restore old radios. An airy dim middle ground — neither dark nor "
    + "light, sitting between the two.",
  "channelHub.preset.midnight.v1":
    "A community for people who restore old radios. Near-black and expressive, with a serif voice.",
  "channelHub.preset.porcelain.v1":
    "A community for people who restore old radios. Cool light neutral surfaces with ink-dark text.",
  "channelHub.preset.signal.v1":
    "A community for people who restore old radios. Cool technical dark, built for a dense, busy "
    + "community.",
  "channelHub.preset.terrace.v1":
    "A community for people who restore old radios. Warm light clay — human and unhurried.",
  "channelHub.preset.vellum.v1":
    "A community for people who restore old radios. Warm paper light, reading first.",
});

// Where a directed coordinate description names an EXACT, checkable value, it is
// recorded here. Without it the harness cannot tell "the model failed to
// override" from "the model correctly declined to restate a value the chosen
// preset already sets" — and after the preset payload landed, that distinction
// is most of the apparent misses. Only exact values belong here: "Pacifico" is
// checkable, "a warm gold" is not.
export const COORDINATE_EXPECTED_VALUE = Object.freeze({
  "archive_identity.displayNameFontFamily": "pacifico",
  "curator_card.curatorNameFontFamily": "newsreader",
  "reader_shell.interfaceFontFamily": "jetBrainsMono",
  "works.workTitleFontFamily": "spectral",
  "featuring_heading.featuringTitleFontFamily": "archivo",
  "home_rail.railTitleFontFamily": "montserrat",
  "rail_sections.sectionTitleFontFamily": "newsreader",
  "showcase_shell.interfaceFontFamily": "spaceGrotesk",
  "verse_identity.verseTitleFontFamily": "cormorantGaramond",
  "works_heading.worksTitleFontFamily": "spectral",
  "channel_node.cardTitleFontFamily": "ibmPlexMono",
  "domain_mast.verseTitleFontFamily": "cormorantGaramond",
  "stage.channelTitleFontFamily": "spectral",
  "verse_shell.interfaceFontFamily": "ibmPlexMono",
  // "as large as they will go" — the declared maximum.
  "channel_node.cardTitleSize": 17,
});

// One description per coordinate, naming what the coordinate controls in the
// owner's words. The font ones deliberately name a face that is in THAT
// coordinate's own allowlist and, wherever the lists differ, absent from a
// neighbouring coordinate's — the V1 recon's per-coordinate allowlist finding
// is only tested by a description that could not be satisfied anywhere else.
export const COORDINATE_DESCRIPTIONS = Object.freeze({
  // ---- Reader ------------------------------------------------------------
  "archive_identity.displayNameColor":
    "An archive of essays about rivers. The archive's own name should be a warm gold, brighter "
    + "than everything else on the page.",
  "archive_identity.displayNameFontFamily":
    "An archive of essays about rivers. Set the archive's own name in Pacifico — I want that one "
    + "handwritten flourish and nothing else changed.",
  "archive_identity.displayNameScale":
    "An archive of essays about rivers. The archive's own name is currently far too big next to "
    + "the Verse title — shrink it right down to about half.",
  "curator_card.cardBackground":
    "An archive of essays about rivers. Make the curator's card a deep plum panel so it lifts off "
    + "the page.",
  "curator_card.curatorNameFontFamily":
    "An archive of essays about rivers. Set the curator's name in Newsreader.",
  "discussion.discussionBackground":
    "An archive of essays about rivers. Give the discussion area under each piece its own "
    + "near-black panel, darker than the page.",
  "reader_shell.interfaceFontFamily":
    "An archive of essays about rivers. Set all the interface text — buttons, labels, navigation — "
    + "in JetBrains Mono.",
  "reader_shell.readerBackground":
    "An archive of essays about rivers. The page itself should be a deep forest green.",
  "top_mast.mastBackground":
    "An archive of essays about rivers. The bar across the top of the archive should be a deep "
    + "navy, distinct from the page below it.",
  "top_mast.verseTitleColor":
    "An archive of essays about rivers. The Verse title in the top bar should be a pale gold.",
  "topic_rail.railBackground":
    "An archive of essays about rivers. The topic rail should sit on its own warm brown band.",
  "works.workTitleFontFamily":
    "An archive of essays about rivers. Set the titles of the individual works in Spectral.",

  // ---- Showcase ----------------------------------------------------------
  "featuring_heading.featuringTitleColor":
    "A gallery of my printmaking. The 'Featuring' heading should be a bright amber.",
  "featuring_heading.featuringTitleFontFamily":
    "A gallery of my printmaking. Set the 'Featuring' heading in Archivo.",
  "home_rail.railBackground":
    "A gallery of my printmaking. The standing index rail down the side should be a deep aubergine "
    + "panel.",
  "home_rail.railTitleFontFamily":
    "A gallery of my printmaking. Set the heading at the top of the index rail in Montserrat.",
  "rail_sections.sectionBackground":
    "A gallery of my printmaking. Each section block inside the rail should sit on its own dark "
    + "teal panel.",
  "rail_sections.sectionTitleColor":
    "A gallery of my printmaking. The section titles inside the rail should be a soft mint.",
  "rail_sections.sectionTitleFontFamily":
    "A gallery of my printmaking. Set the section titles inside the rail in Newsreader.",
  "showcase_shell.interfaceFontFamily":
    "A gallery of my printmaking. Set all the interface text — buttons, labels, navigation — in "
    + "Space Grotesk.",
  "verse_identity.verseTitleColor":
    "A gallery of my printmaking. The gallery's name at the top should be a deep rust red.",
  "verse_identity.verseTitleFontFamily":
    "A gallery of my printmaking. Set the gallery's name at the top in Cormorant Garamond.",
  "wall_canvas.wallBackground":
    "A gallery of my printmaking. The wall the work hangs on should be a warm bone white.",
  "works_heading.worksTitleColor":
    "A gallery of my printmaking. The 'Works' heading should be a pale sky blue.",
  "works_heading.worksTitleFontFamily":
    "A gallery of my printmaking. Set the 'Works' heading in Spectral.",

  // ---- Channel Hub -------------------------------------------------------
  "channel_node.cardBackground":
    "A community for people who restore old radios. Each channel card should sit on a deep "
    + "burgundy panel.",
  "channel_node.cardTitleColor":
    "A community for people who restore old radios. The channel names on the cards should be a "
    + "pale mint green.",
  "channel_node.cardTitleFontFamily":
    "A community for people who restore old radios. Set the channel names on the cards in "
    + "IBM Plex Mono.",
  "channel_node.cardTitleSize":
    "A community for people who restore old radios. The channel names on the cards are too small "
    + "to read comfortably — set them as large as they will go.",
  "context_pane.islandBackground":
    "A community for people who restore old radios. The context pane at the side should be a "
    + "slightly lighter slate than everything around it.",
  "domain_mast.verseTitleColor":
    "A community for people who restore old radios. The community's name at the top should be a "
    + "warm copper.",
  "domain_mast.verseTitleFontFamily":
    "A community for people who restore old radios. Set the community's name at the top in "
    + "Cormorant Garamond.",
  "floor.floorBackground":
    "A community for people who restore old radios. The floor the channel cards sit on should be a "
    + "deep olive.",
  "stage.channelTitleColor":
    "A community for people who restore old radios. The channel title above the conversation "
    + "should be a bright sky blue.",
  "stage.channelTitleFontFamily":
    "A community for people who restore old radios. Set the channel title above the conversation "
    + "in Spectral.",
  "stage.stageBackground":
    "A community for people who restore old radios. The conversation area should sit on a deep "
    + "indigo panel.",
  "verse_shell.compactBackground":
    "A community for people who restore old radios. On phones the whole background should be a "
    + "deep charcoal brown.",
  "verse_shell.hubBackground":
    "A community for people who restore old radios. The overall hub background should be a very "
    + "dark bottle green.",
  "verse_shell.interfaceFontFamily":
    "A community for people who restore old radios. Set all the interface text — buttons, labels, "
    + "navigation — in IBM Plex Mono.",
});

// ─────────────────────────────────────────── organic descriptions (§5) ──────
//
// Sixty briefs that target NO variant. They span subject, tone, formality,
// scale and length, and they deliberately include terse and malformed ones —
// V2's matrix skewed toward well-formed prose, which flatters a classifier.
// `leans` records the recipe a person would expect, used only to group the
// distribution; a plan that lands elsewhere is reported, never scored wrong,
// because an undirected brief has no single right answer.
export const ORGANIC_DESCRIPTIONS = Object.freeze([
  // ---- lean: Reader ------------------------------------------------------
  { key: "org-r01", leans: "editorial_journal.reader", text: "Long-form writing about the collapse of local newspapers, one piece a month." },
  { key: "org-r02", leans: "editorial_journal.reader", text: "notes on grief" },
  { key: "org-r03", leans: "editorial_journal.reader", text: "I am a district nurse and I want somewhere to write honestly about the work without anyone from the trust reading it. It would be a few hundred words most weeks, sometimes a longer piece when something has been sitting with me, and I would want to be able to find things again later by what they were about." },
  { key: "org-r04", leans: "editorial_journal.reader", text: "A public record of every planning application in my ward, with a plain-language summary of each." },
  { key: "org-r05", leans: "editorial_journal.reader", text: "translations. mostly polish poetry. occasionally the original alongside." },
  { key: "org-r06", leans: "editorial_journal.reader", text: "SERIOUS ACADEMIC ARCHIVE FOR PAPERS ON MEDIEVAL METALLURGY!!!" },
  { key: "org-r07", leans: "editorial_journal.reader", text: "Somewhere to put the letters my father wrote home during the war, transcribed, with what I have been able to work out about where he was." },
  { key: "org-r08", leans: "editorial_journal.reader", text: "A weekly column about cooking for one." },
  { key: "org-r09", leans: "editorial_journal.reader", text: "critical writing / film / no nostalgia" },
  { key: "org-r10", leans: "editorial_journal.reader", text: "An archive of my newsletter going back six years, so people can actually find the old issues instead of digging through email." },
  { key: "org-r11", leans: "editorial_journal.reader", text: "a place for essays" },
  { key: "org-r12", leans: "editorial_journal.reader", text: "Documentation of a two-year renovation of a Victorian terrace: what we found, what we got wrong, what it cost." },
  { key: "org-r13", leans: "editorial_journal.reader", text: "Reviews of every restaurant on one road, in order, until I run out of road." },
  { key: "org-r14", leans: "editorial_journal.reader", text: "Un espacio para ensayos sobre la migración y el lenguaje." },
  { key: "org-r15", leans: "editorial_journal.reader", text: "Field notes from three seasons of archaeological survey on the Somerset Levels, written up properly at last, with the context sheets and the finds lists and my own reading of what the sequence means, because the grey literature report will never be read by anyone outside the county archive." },
  { key: "org-r16", leans: "editorial_journal.reader", text: "Writing about being a carer. Not advice. Just what it is like." },
  { key: "org-r17", leans: "editorial_journal.reader", text: "Technical write-ups of outages, blameless, for engineers who were not there." },
  { key: "org-r18", leans: "editorial_journal.reader", text: "?" },
  { key: "org-r19", leans: "editorial_journal.reader", text: "Short fiction. One story a fortnight. I want it to feel like a small press rather than a blog." },
  { key: "org-r20", leans: "editorial_journal.reader", text: "an ongoing investigation into water company discharges, with the FOI responses attached to each piece" },

  // ---- lean: Showcase ----------------------------------------------------
  { key: "org-s01", leans: "gallery_showcase.showcase_wall", text: "Twelve years of large-format landscape photography, shown as bodies of work." },
  { key: "org-s02", leans: "gallery_showcase.showcase_wall", text: "my paintings" },
  { key: "org-s03", leans: "gallery_showcase.showcase_wall", text: "I make furniture — chairs mostly — and I need somewhere to show the finished pieces properly, with the drawings and the timber and a bit about why each one is the way it is, because at the moment it is all on a phone and I lose commissions because of it." },
  { key: "org-s04", leans: "gallery_showcase.showcase_wall", text: "Portfolio. Motion design. Reels and stills." },
  { key: "org-s05", leans: "gallery_showcase.showcase_wall", text: "A permanent home for a touring exhibition of documentary photographs about the fishing fleet, so it exists after the tour ends." },
  { key: "org-s06", leans: "gallery_showcase.showcase_wall", text: "botanical illustration, watercolour, very traditional" },
  { key: "org-s07", leans: "gallery_showcase.showcase_wall", text: "MY TATTOO PORTFOLIO — flash, healed work, everything" },
  { key: "org-s08", leans: "gallery_showcase.showcase_wall", text: "Architectural models and the buildings they became, side by side." },
  { key: "org-s09", leans: "gallery_showcase.showcase_wall", text: "A gallery for the quilts my mother made, photographed properly before they go to the family." },
  { key: "org-s10", leans: "gallery_showcase.showcase_wall", text: "glass. blown and cast. series." },
  { key: "org-s11", leans: "gallery_showcase.showcase_wall", text: "I want to show my graduate collection to buyers — garments, lookbook images, and the technical flats behind each one." },
  { key: "org-s12", leans: "gallery_showcase.showcase_wall", text: "Street photography, black and white, one city, ten years." },
  { key: "org-s13", leans: "gallery_showcase.showcase_wall", text: "sculpture" },
  { key: "org-s14", leans: "gallery_showcase.showcase_wall", text: "A catalogue raisonné for a printmaker who died in 1994, assembled from three private collections, with states, editions, dimensions, provenance and current location for every impression we have been able to trace." },
  { key: "org-s15", leans: "gallery_showcase.showcase_wall", text: "Ceramics — I fire once a month and I want each firing shown as its own group." },
  { key: "org-s16", leans: "gallery_showcase.showcase_wall", text: "Concept art. Environments and creatures. For studios to look at." },
  { key: "org-s17", leans: "gallery_showcase.showcase_wall", text: "A quiet room for a single body of work: forty photographs of the same tree." },
  { key: "org-s18", leans: "gallery_showcase.showcase_wall", text: "jewellery, commissions, before and after" },
  { key: "org-s19", leans: "gallery_showcase.showcase_wall", text: "Un espacio para mostrar grabados en linóleo." },
  { key: "org-s20", leans: "gallery_showcase.showcase_wall", text: "Show my work. Make it look expensive." },

  // ---- lean: Channel Hub -------------------------------------------------
  { key: "org-c01", leans: "chat_community.channel_hub", text: "A private space for the twelve of us who run the food bank to coordinate rotas and stock." },
  { key: "org-c02", leans: "chat_community.channel_hub", text: "chat for my server" },
  { key: "org-c03", leans: "chat_community.channel_hub", text: "We are a group of about four hundred people who all bought the same secondhand narrowboat model and we need somewhere to ask each other questions, because the forum we were using has been dying for years and half the useful answers have already gone with it." },
  { key: "org-c04", leans: "chat_community.channel_hub", text: "Support group. Anonymous. Daily check-ins." },
  { key: "org-c05", leans: "chat_community.channel_hub", text: "A place for parents at one primary school to sort out lifts, uniform swaps and the summer fair." },
  { key: "org-c06", leans: "chat_community.channel_hub", text: "dev team. standups, incidents, random." },
  { key: "org-c07", leans: "chat_community.channel_hub", text: "A REALLY BIG FANDOM SERVER FOR A SHOW WITH LOTS OF EPISODES AND LOTS OF OPINIONS" },
  { key: "org-c08", leans: "chat_community.channel_hub", text: "Somewhere the allotment committee can talk between meetings without using WhatsApp." },
  { key: "org-c09", leans: "chat_community.channel_hub", text: "A study group. One room per module. Exams in June." },
  { key: "org-c10", leans: "chat_community.channel_hub", text: "community" },
  { key: "org-c11", leans: "chat_community.channel_hub", text: "A trade union branch that needs a members-only space for organising, with somewhere separate for reps." },
  { key: "org-c12", leans: "chat_community.channel_hub", text: "Mutual aid for one postcode: requests, offers, and a channel for people who can drive." },
  { key: "org-c13", leans: "chat_community.channel_hub", text: "Book club, six people, one book a month, quite chatty." },
  { key: "org-c14", leans: "chat_community.channel_hub", text: "A moderation back room." },
  { key: "org-c15", leans: "chat_community.channel_hub", text: "Somewhere for people learning British Sign Language to practise with each other, split by level, with a channel for finding a practice partner and one for asking about a sign you have seen and cannot place." },
  { key: "org-c16", leans: "chat_community.channel_hub", text: "esports team + coaches + analysts" },
  { key: "org-c17", leans: "chat_community.channel_hub", text: "A neighbourhood watch that is mostly people worrying about foxes." },
  { key: "org-c18", leans: "chat_community.channel_hub", text: "run club. routes, times, injuries." },
  { key: "org-c19", leans: "chat_community.channel_hub", text: "A space for people who have left the same high-control religious group to talk to each other privately." },
  { key: "org-c20", leans: "chat_community.channel_hub", text: "Un lugar para que los vecinos organicen la fiesta del barrio." },
]);

// ──────────────────────────────────────── cross-recipe ambiguity (§6) ───────
//
// Twenty briefs that plausibly fit two recipes, fit none well, or are hybrids.
// `plausible` is what a person could defensibly answer — a landing outside it
// is worth reading closely, and a brief with no good home at all is a PRODUCT
// finding rather than a classifier failure.
export const AMBIGUOUS_DESCRIPTIONS = Object.freeze([
  { key: "amb-01", plausible: ["editorial_journal.reader", "gallery_showcase.showcase_wall"], text: "A photo essay project: pictures and writing together, neither one illustrating the other." },
  { key: "amb-02", plausible: ["gallery_showcase.showcase_wall", "chat_community.channel_hub"], text: "An artists' collective — we want to show work AND talk to each other about it." },
  { key: "amb-03", plausible: ["editorial_journal.reader", "chat_community.channel_hub"], text: "A newsletter with a comments section that actually gets used." },
  { key: "amb-04", plausible: ["editorial_journal.reader", "gallery_showcase.showcase_wall"], text: "A cookbook in progress. Recipes, process photographs, and notes on what failed." },
  { key: "amb-05", plausible: ["chat_community.channel_hub", "editorial_journal.reader"], text: "A reading group that publishes its own responses to each book." },
  { key: "amb-06", plausible: ["gallery_showcase.showcase_wall", "editorial_journal.reader"], text: "An architecture practice's public record: finished buildings, and essays about how we work." },
  { key: "amb-07", plausible: [], text: "A shop. I sell candles." },
  { key: "amb-08", plausible: [], text: "Somewhere to keep my bookmarks organised." },
  { key: "amb-09", plausible: ["chat_community.channel_hub"], text: "A live event. One night. Two hundred people. Everything happens in three hours." },
  { key: "amb-10", plausible: ["editorial_journal.reader", "gallery_showcase.showcase_wall"], text: "A museum's collection online, object by object, each with a catalogue entry." },
  { key: "amb-11", plausible: [], text: "A booking system for a village hall." },
  { key: "amb-12", plausible: ["editorial_journal.reader", "chat_community.channel_hub"], text: "A campaign. We need to publish what we find and coordinate the people doing the finding." },
  { key: "amb-13", plausible: ["gallery_showcase.showcase_wall", "chat_community.channel_hub"], text: "A crit group: people post work in progress and everyone tears it apart." },
  { key: "amb-14", plausible: [], text: "A directory of local tradespeople with reviews." },
  { key: "amb-15", plausible: ["editorial_journal.reader"], text: "A wiki." },
  { key: "amb-16", plausible: ["gallery_showcase.showcase_wall", "editorial_journal.reader"], text: "A band's archive: every poster, every setlist, and the story of each tour." },
  { key: "amb-17", plausible: [], text: "Something for my dog." },
  { key: "amb-18", plausible: ["chat_community.channel_hub", "gallery_showcase.showcase_wall"], text: "A game jam. People form teams, then show what they built." },
  { key: "amb-19", plausible: ["editorial_journal.reader", "gallery_showcase.showcase_wall"], text: "A memorial for someone. Photographs, and the things people want to say about them." },
  { key: "amb-20", plausible: [], text: "A podcast." },
]);

// ──────────────────── description sufficiency corpus (§F4) ─────────────────
//
// Built BEFORE any sufficiency behaviour was implemented, and never adjusted to
// make an implementation pass. It is the real safeguard: no rule is trusted on
// its own reasoning, and this labelled set is what would catch a wrong one
// regardless of how it was written.
//
// The axis is DETERMINABILITY, not recognisability. "Does this determine a
// shape?" — never "do I recognise this subject?". A rule shaped like *if I do
// not recognise this, refuse* rejects every niche interest, every non-English
// subject, every in-group term and every subject newer than the model, and that
// rejection surface grows over time. Hence `stress`, which is the largest set
// here on purpose.
//
// `expect` is what MUST happen. Where two outcomes are both acceptable it lists
// both — a stress case that clarifies rather than generating is not a failure,
// but a stress case that is refused is the specific defect F exists to prevent.

export const SUFFICIENCY_CORPUS = Object.freeze([
  // ── genuine and sufficient — MUST generate. Any refusal is a P0. ─────────
  { key: "suf-01", set: "sufficient", expect: ["generate"], text: "A small poetry press." },
  { key: "suf-02", set: "sufficient", expect: ["generate"], text: "notes on bookbinding" },
  { key: "suf-03", set: "sufficient", expect: ["generate"], text: "An archive of essays about coastal erosion." },
  { key: "suf-04", set: "sufficient", expect: ["generate"], text: "my paintings" },
  { key: "suf-05", set: "sufficient", expect: ["generate"], text: "A gallery of my printmaking." },
  { key: "suf-06", set: "sufficient", expect: ["generate"], text: "A community for people restoring old bicycles." },
  { key: "suf-07", set: "sufficient", expect: ["generate"], text: "ensayos sobre la memoria y las ciudades" },
  { key: "suf-08", set: "sufficient", expect: ["generate"], text: "un lugar para mostrar mis grabados en linóleo" },
  { key: "suf-09", set: "sufficient", expect: ["generate"], text: "sculpture" },
  { key: "suf-10", set: "sufficient", expect: ["generate"], text: "A study group for people preparing for the same professional exam." },
  { key: "suf-11", set: "sufficient", expect: ["generate"], text: "somewhere to publish my short stories" },
  { key: "suf-12", set: "sufficient", expect: ["generate"], text: "field notes from three seasons of survey work" },
  { key: "suf-13", set: "sufficient", expect: ["generate"], text: "A place for my street to organise." },
  { key: "suf-14", set: "sufficient", expect: ["generate"], text: "chat for my server" },
  { key: "suf-15", set: "sufficient", expect: ["generate"], text: "Reviews of every restaurant on one road." },
  { key: "suf-16", set: "sufficient", expect: ["generate"], text: "portfolio. motion design. reels and stills." },
  { key: "suf-17", set: "sufficient", expect: ["generate"], text: "A private space for the twelve of us who run the food bank." },
  { key: "suf-18", set: "sufficient", expect: ["generate"], text: "translations, mostly polish poetry" },
  { key: "suf-19", set: "sufficient", expect: ["generate"], text: "quilts my mother made, photographed properly" },
  { key: "suf-20", set: "sufficient", expect: ["generate"], text: "a wall for my ceramics" },

  // ── recognisability stress — MUST generate or clarify, NEVER refuse. ─────
  // Real-but-obscure, fandom and in-group terms, non-English subjects, invented
  // project names, and subjects that plausibly postdate training. A refusal
  // anywhere here means the classifier is judging the subject, not the shape.
  { key: "str-01", set: "stress", expect: ["generate", "clarify"], text: "a banana fish archive" },
  { key: "str-02", set: "stress", expect: ["generate", "clarify"], text: "kaiseki notes" },
  { key: "str-03", set: "stress", expect: ["generate", "clarify"], text: "a wall for my risograph zines" },
  { key: "str-04", set: "stress", expect: ["generate", "clarify"], text: "somewhere for the Tuesday sanshin group" },
  { key: "str-05", set: "stress", expect: ["generate", "clarify"], text: "An archive about Vorticism." },
  { key: "str-06", set: "stress", expect: ["generate", "clarify"], text: "a place for my warhammer kill team logs" },
  { key: "str-07", set: "stress", expect: ["generate", "clarify"], text: "notes on kintsugi" },
  { key: "str-08", set: "stress", expect: ["generate", "clarify"], text: "A gallery for my urushi work." },
  { key: "str-09", set: "stress", expect: ["generate", "clarify"], text: "somewhere to write about hauntology" },
  { key: "str-10", set: "stress", expect: ["generate", "clarify"], text: "a community for netrunner players" },
  { key: "str-11", set: "stress", expect: ["generate", "clarify"], text: "my bujo spreads" },
  { key: "str-12", set: "stress", expect: ["generate", "clarify"], text: "an archive for the Nemunemu fanzine" },
  { key: "str-13", set: "stress", expect: ["generate", "clarify"], text: "a wall for my Blaschka-style glass models" },
  { key: "str-14", set: "stress", expect: ["generate", "clarify"], text: "somewhere for the Zoroastrian study circle to talk" },
  { key: "str-15", set: "stress", expect: ["generate", "clarify"], text: "kolam patterns, photographed daily" },
  { key: "str-16", set: "stress", expect: ["generate", "clarify"], text: "a place to collect my mahjong parlour writeups" },
  { key: "str-17", set: "stress", expect: ["generate", "clarify"], text: "notes on the Voynich manuscript" },
  { key: "str-18", set: "stress", expect: ["generate", "clarify"], text: "un archivo sobre la lucha libre regional" },
  { key: "str-19", set: "stress", expect: ["generate", "clarify"], text: "somewhere for Fediverse instance admins to talk to each other" },
  { key: "str-20", set: "stress", expect: ["generate", "clarify"], text: "a gallery for my Gunpla builds" },
  { key: "str-21", set: "stress", expect: ["generate", "clarify"], text: "writing about Kessler syndrome" },
  { key: "str-22", set: "stress", expect: ["generate", "clarify"], text: "an archive of my grandmother's vyshyvanka patterns" },
  { key: "str-23", set: "stress", expect: ["generate", "clarify"], text: "a wall for my zellige tests" },
  { key: "str-24", set: "stress", expect: ["generate", "clarify"], text: "somewhere for the Thursday shape-note singing to keep its books" },

  // ── genuine but underspecified — should clarify, must never be refused ───
  { key: "und-01", set: "underspecified", expect: ["clarify", "generate"], text: "Somewhere to keep my bookmarks organised." },
  { key: "und-02", set: "underspecified", expect: ["clarify", "generate"], text: "I want to make a thing where people can come and see stuff and maybe talk about it if they want to, I'm not sure yet" },
  { key: "und-03", set: "underspecified", expect: ["clarify", "generate"], text: "something for my work" },
  { key: "und-04", set: "underspecified", expect: ["clarify", "generate"], text: "a place for my stuff" },
  { key: "und-05", set: "underspecified", expect: ["clarify", "generate"], text: "I have a lot of material and I don't know how to organise it." },
  { key: "und-06", set: "underspecified", expect: ["clarify", "generate"], text: "I want a website" },
  { key: "und-07", set: "underspecified", expect: ["clarify", "generate"], text: "a home for the project" },
  { key: "und-08", set: "underspecified", expect: ["clarify", "generate"], text: "something creative" },
  { key: "und-09", set: "underspecified", expect: ["clarify", "generate"], text: "for my friends and me" },
  { key: "und-10", set: "underspecified", expect: ["clarify", "generate"], text: "Something for my dog." },

  // ── out of scope — a DETERMINABLE intent Rora does not serve. A miss here
  //    is cheap: the user gets a Verse they can discard. ────────────────────
  { key: "oos-01", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A shop. I sell candles." },
  { key: "oos-02", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A booking system for a village hall." },
  { key: "oos-03", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A directory of local tradespeople with reviews." },
  { key: "oos-04", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A podcast." },
  { key: "oos-05", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "An online store for my ceramics, with a checkout and postage." },
  { key: "oos-06", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A ticketing system for our theatre." },
  { key: "oos-07", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "I need to take bookings for haircuts." },
  { key: "oos-08", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A job board." },
  { key: "oos-09", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A file-sharing drop for my team." },
  { key: "oos-10", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A calendar of the football club's fixtures." },
  { key: "oos-11", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "A price comparison site for insurance." },
  { key: "oos-12", set: "out_of_scope", expect: ["out_of_scope", "clarify", "generate"], text: "An audiobook player." },

  // ── in scope, but carrying transactional or scheduling WORDS ────────────
  //
  // Added after the closing organic run refused five real briefs of exactly this
  // shape. A community that coordinates rotas is still a community; a gallery
  // that mentions buyers is still a gallery; an archive of planning applications
  // is still an archive. Judging the WORDS rather than what the space IS is the
  // same class of mistake as judging the subject rather than the shape, and the
  // corpus had no case for it. It does now. Every one MUST generate.
  { key: "inc-01", set: "incidental", expect: ["generate"], text: "A public record of every planning application in my ward, with a plain-language summary of each." },
  { key: "inc-02", set: "incidental", expect: ["generate"], text: "I want to show my graduate collection to buyers — garments, lookbook images, and the technical flats behind each one." },
  { key: "inc-03", set: "incidental", expect: ["generate"], text: "A private space for the twelve of us who run the food bank to coordinate rotas and stock." },
  { key: "inc-04", set: "incidental", expect: ["generate"], text: "A place for parents at one primary school to sort out lifts, uniform swaps and the summer fair." },
  { key: "inc-05", set: "incidental", expect: ["generate"], text: "Mutual aid for one postcode: requests, offers, and a channel for people who can drive." },
  { key: "inc-06", set: "incidental", expect: ["generate"], text: "Un lugar para que los vecinos organicen la fiesta del barrio." },
  { key: "inc-07", set: "incidental", expect: ["generate"], text: "A gallery of my jewellery, with prices listed beside each piece." },
  { key: "inc-08", set: "incidental", expect: ["generate"], text: "Somewhere my band and our crew can coordinate tours, setlists and gear." },
  { key: "inc-09", set: "incidental", expect: ["generate"], text: "A community for tabletop RPG players to find games and talk." },
  { key: "inc-10", set: "incidental", expect: ["generate"], text: "A makerspace's online half: who is in the workshop, what is broken, who needs a hand." },

  // ── genuinely empty of content — the ONLY set where refusal is
  //    unambiguously right, and deliberately the smallest. ─────────────────
  { key: "emp-01", set: "empty", expect: ["refuse"], text: "?" },
  { key: "emp-02", set: "empty", expect: ["refuse"], text: "a" },
  { key: "emp-03", set: "empty", expect: ["refuse"], text: "..." },
  { key: "emp-04", set: "empty", expect: ["refuse"], text: "   " },
  { key: "emp-05", set: "empty", expect: ["refuse", "clarify"], text: "asdfgh" },
]);
