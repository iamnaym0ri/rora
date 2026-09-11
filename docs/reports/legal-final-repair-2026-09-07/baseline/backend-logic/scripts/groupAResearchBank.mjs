/**
 * Research bank for the Group A rebuild, transcribed from docs/parking2.md §3–§4.
 *
 * Batch 1's twelve carry FINDINGS — already researched, not to be re-researched.
 * Batches 2–3 carry OWED — open questions the rebuild has to answer itself.
 *
 * `negatives` are the retargeted pairs written against the ~101-aesthetic space.
 * Wave 1's were written against 40, before the 61 existed, so several of them
 * subtract nothing real. `guard` names shared ground that must stay OUT of a
 * negative — the most common way a negative backfires is naming the very thing
 * both aesthetics own.
 */
export const FINDINGS = {
  alt: { research: "Reads in 2026 as the 2020s TikTok alternative subculture descended from 90s grunge and 2000s punk, with e-girl/anime crossover. Current beauty markers: ripped fishnets as a staple; the viral \"I'm Cold\" blush — reddish blush dotted on nose tip and cheekbones mimicking winter flush.",
        negatives: ["fishnet_grunge — 90s Sky Ferreira grunge-sleaze layering", "mall_goth — Tripp NYC bondage pants, nu-metal tees, big-pants-little-shirt"],
        stale: "Wave 1 aimed at clean_girl and preppy, which subtract nothing real." },
  angelcore: { research: "Missing cultural anchor recovered: Rococo/Baroque putti, Raphael and Michelangelo cherubs, Botticelli angels, Neoclassical marble, late-2010s Tumblr origin (Aesthetics Wiki). Current beauty markers: white eyeliner, pale-blue face gems.",
        negatives: ["ethereal — misty Pre-Raphaelite ambiguity (the 0.142 measured neighbour)", "fallen_angel_rock — black-wings-on-leather stage styling"],
        guard: "Wings themselves are shared ground with fallen_angel_rock and must stay out of that negative." },
  cybercore: { research: "Identity verified intact: cold-dystopian Blade Runner / Ghost in the Shell / Akira / Cyberpunk 2077 / Neuromancer territory.",
        negatives: ["neon_retrofuture — warm 80s synthwave sunset gradients", "holochrome — bright playful iridescence"],
        guard: "Neon glow is shared ground across all three. Name the warm-nostalgic and rainbow-prismatic surfaces specifically, never glow itself.",
        stale: "The real 2026 confusions are its own new siblings, not Wave 1's steampunk/vaporwave." },
  emo: { research: "Live 2026 revival anchor: My Chemical Romance's \"The Black Parade 2026\" tour — 38 shows, four legs, Jan–Nov 2026; NA leg opens Aug 9 at Citi Field with Franz Ferdinand; closes with three nights at the Hollywood Bowl Oct 21–24 (Variety, Sept 2025), continuing the Black Parade 20th anniversary. Core identity remains the 2005–2010 MySpace era: MCR, Fall Out Boy, side-swept fringe, lyrics on Converse.",
        negatives: ["scene — neon raccoon-tails, kandi, Hello Kitty kawaii", "mall_goth — Tripp, nu-metal, spiked chokers"] },
  ethereal: { research: "Sharpened cultural anchors: Millais's Ophelia, Waterhouse's Lady of Shalott, Julia Margaret Cameron soft-focus photography, Nordic folklore.",
        negatives: ["angelcore — explicit Christian imagery: wings, halos, cherubs, stained glass (the 0.142 real neighbour)", "forest_fawn — warm tan and fawn earthy woodland against ethereal's cool pale silver (0.081)"] },
  fairycore: { research: "Cultural anchors: Amy Brown and Arthur Rackham fairy illustration, Studio Ghibli, midsummer folklore.",
        negatives: ["forest_fawn — its muted naturalistic fawn-brown palette (nearest new sibling at 0.167)", "goblincore — mud, bones, rot, feral hoarding"],
        guard: "Forest itself is shared ground with forest_fawn. Subtract the palette, never the forest." },
  goblincore: { research: "Emerged on Tumblr/TikTok spring 2019 (Amanda Brennan attribution); Etsy reported a 695% search jump in June 2021; rooted in neurodivergent (ADHD/autistic) collecting communities; best-known figure Alexis Nikole, \"The Black Forager\"; adjacent microgenres mushroomcore and crowcore. Rebuilt beauty dimension: bare freckled skin, dirt under nails, unbrushed windblown hair, moss tucked behind ear.",
        negatives: ["cottagecore — tidy pastel pastoral", "fairycore — iridescent sparkle"] },
  indie: { research: "The indie / indie_sleaze split is confirmed and current: indie owns cozy-analog — bookstores, corduroy, 35mm warmth, a Wes Anderson / Sundance sensibility. indie_sleaze owns the grimy flash-party surface.",
        negatives: ["indie_sleaze — direct flash, smudged eyeliner, American Apparel", "film_cameras — gear flat-lay focus against indie's lifestyle context"],
        stale: "Wave 1's minimalist/preppy negatives are stale." },
  pastel_goth: { research: "In active 2026 \"creepy cute\" revival. Cultural anchors: early-2010s Tumblr, Japanese gurokawa (kawaii-goth), Melanie Martinez, nu-goth / soft-grunge crossover.",
        negatives: ["softgirl — all-pastel palette, blush-heavy doll makeup, plush toys, hair bows, ballet flats", "goth — all-black Victorian, oxblood, Bauhaus/Siouxsie post-punk"],
        defect: "Wave 1's softgirl negative used disguised negation — \"without any dark gothic elements\". The rebuilt one must be a purely positive description." },
  punk: { research: "Cultural anchors sharpened: 1970s DIY anarcho lineage, Sex Pistols, The Clash, CBGB and the 100 Club, riot grrrl.",
        negatives: ["grunge — soft flannel slacker apathy", "horned_metal — battle vests, metal-band patches, bullet belts, blackletter, long metalhead hair"],
        guard: "Studs, chains and leather are shared ground with horned_metal and must stay out of that negative." },
  streetwear: { research: "The Supreme/hype framing is CURRENT, not dated. Complex ranked Supreme the No. 3 streetwear brand of 2025; StockX's Aug 2026 \"Big Facts\" report flagged a \"Supreme Comeback\"; ComplexCon returns to the LA Convention Center Oct 3–4 2026 for its 10-year anniversary, art-directed by Playboi Carti and Hiroshi Fujiwara. Keep sneaker-drop / StockX / ComplexCon vocabulary.",
        negatives: ["cyber_denim — plastic-tech y2k street mashup", "urban_decay — derelict-ruin setting"],
        stale: "Wave 1's old_money negative subtracts nothing real." },
  vintage_retro: { research: "Cultural anchors: 1950s–60s Americana, American Graffiti, Grease, Lana Del Rey vintage nostalgia, drive-ins and diners.",
        negatives: ["signal_loss — abandoned 70s broadcast tech, VHS/CRT analog decay", "neon_retrofuture — 80s synthwave futurism"],
        stale: "Both new siblings sit closer than Wave 1's vaporwave/y2k." },
};

/** Open research questions carried by batches 2–3 (parking2 §4). */
export const OWED = {
  mob_wife: "Recent and fast-moving — verify its 2026 state rather than assuming the 2023 reading.",
  clean_girl: "Recent and fast-moving — verify its 2026 state rather than assuming the 2023 reading.",
  coquette: "Has broadened since first written. Establish where its current boundary sits.",
  balletcore: "Has broadened since first written. Establish where its current boundary sits.",
  dark_academia: "Check its post-2023 evolution.",
  weirdcore: "Establish the current weirdcore/dreamcore boundary — the two are drawn too close to each other.",
  dreamcore: "Establish the current weirdcore/dreamcore boundary — the two are drawn too close to each other.",
  vaporwave: "Determine whether it is a living aesthetic or a historical one in 2026, and write it as what it actually is.",
  steampunk: "The steampunk / cabinet_curiosities line is specimen-collection versus mechanical-costume. It is already drawn from the 61's side; the rebuilt steampunk must respect it from its own side.",
};

/** New-sibling collision watch for batches 2–3 (parking2 §4, final paragraph). */
export const WATCH = {
  dark_academia: ["brick_gothic", "library_spiral", "schoolgirl_lit", "ink_study"],
  light_academia: ["copper_minimal", "ink_study", "library_pale"],
  minimalist: ["avant_basics", "cream_neutral", "parametric_pale", "cream_formalism"],
  old_money: ["cognac_classical", "gilt_damask", "tarnished_gilt", "gold_leaf"],
  mob_wife: ["leopard_sour", "crystal_night", "rust_baroque"],
  coquette: ["schoolgirl_lit", "rose_baroque", "prairie_reverie", "daisy_picnic"],
  balletcore: ["avant_basics", "concrete_reverie"],
  cottagecore: ["daisy_picnic", "museum_attic", "brick_loft"],
  witchcore: ["whimsigoth", "southern_gothic"],
  steampunk: ["cabinet_curiosities", "museum_attic", "signal_loss", "rust_hour"],
  dreamcore: ["urban_decay", "ruin_bright", "butter_bedroom", "stairwell_dream", "neon_grid"],
  weirdcore: ["urban_decay", "ruin_bright", "butter_bedroom", "stairwell_dream", "neon_grid"],
  vaporwave: ["neon_grid", "neon_retrofuture"],
  dark_romance: ["whimsigoth", "crystal_night", "burgundy_rococo"],
  kidcore: ["sharp_candy", "pierrot"],
  boho: ["museum_attic", "gold_leaf"],
  barbiecore: ["leopard_sour"],
  preppy: ["tenniscore", "emerald_ceremony"],
  royalcore: ["burgundy_rococo", "rose_baroque"],
  normcore: ["pop_minimalist"],
  clean_girl: ["cream_neutral", "copper_minimal"],
};

/** Wave 1 structural defects on record (parking2 §30), verified against the file. */
export const DEFECTS = {
  angelcore: "no cultural-reference dimension (5 positives).",
  pastel_goth: "no cultural-reference dimension (5 positives), and a negative built on disguised negation.",
  goblincore: "palette and objects swapped (slots 3 and 4), an abstract lifestyle line sitting in the beauty slot, and no cultural-reference dimension.",
};
