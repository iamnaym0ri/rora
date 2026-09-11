#!/usr/bin/env node
/**
 * Build the prompt-authoring brief from the gap proposals.
 *
 *   node scripts/proposeCanonicalGaps.mjs propose ...      # produces the proposals
 *   node scripts/buildPromptAuthoringBrief.mjs             # turns them into the brief
 *
 * The proposals are evidence — clusters, measured neighbours, representative
 * images. The BRIEF is that evidence plus everything an author needs to know
 * about the machine consuming their prompts: the 77-token limit, the fact that
 * six positives are AVERAGED rather than OR-ed, and the reason negatives must
 * be written as affirmative descriptions of the neighbour rather than as
 * negations (CLIP has no reliable representation of "not").
 *
 * Kept separate from the proposal generator because the proposals cost ~70
 * vision-model calls and the brief costs none — so the wording can be revised
 * as many times as it needs without paying for the clustering again.
 */
import fs from "node:fs";

const IN = process.argv.find((a) => a.startsWith("--in="))?.split("=")[1]
  || "docs/reports/canonical-gap-proposals.md";
const src = fs.readFileSync(IN, "utf8");
const blocks = src.split(/^## /m).slice(1);
const out = [];
for (const b of blocks) {
  const title = b.split("\n")[0].trim();
  const m = (re) => (b.match(re) || [])[1]?.trim() || null;
  out.push({
    heading: title,
    index: Number(title.split(".")[0]),
    name: title.split(". ").slice(1).join(". "),
    size: m(/\*\*cluster size\*\*: (\d+)/),
    gaps: m(/\*\*cluster size\*\*: \d+\s+\(([^)]+)\)/),
    near: m(/\*\*near existing\*\*: (.*)/),
    looks: m(/\*\*what it looks like\*\*: (.*)/),
    tags: m(/\*\*suggested tags\*\*: (.*)/),
    image: m(/\*\*representative\*\*: (.*)/),
    seedKey: m(/seed_key: (.*)/),
  });
}
const entries = out;
console.log("parsed " + entries.length + " candidates from " + IN);



const EXISTING = "alt, angelcore, balletcore, barbiecore, boho, clean_girl, coquette, cottagecore, cybercore, dark_academia, dark_romance, dreamcore, emo, ethereal, fairycore, goblincore, goth, grunge, indie, kidcore, light_academia, minimalist, mob_wife, normcore, old_money, pastel_goth, pink, preppy, punk, royalcore, scene, softgirl, steampunk, streetwear, vaporwave, vintage_retro, weirdcore, witchcore, y2k";

const HEAD = `# Canonical Prompt Bundles — Research & Authoring Brief

**You are writing 60 prompt bundles that will become machine-readable definitions of visual aesthetics.**

This document is self-contained. It assumes you know nothing about this system.
Read all of Part I before writing anything: the prompts you are about to write
are consumed by a neural network, not by a person, and several things that make
prose good make these prompts worse.

---

# PART I — THE BRIEF

## 1. What this is for

Rora is a social platform organised around visual aesthetics. Its "Aesthetics
Verse" holds ~6,000 images. Every image is passed through **CLIP** (a
vision-language model) which turns it into a 512-dimensional vector. Each named
aesthetic is *also* a 512-dimensional vector. An image is labelled with an
aesthetic when their vectors are close enough in cosine distance.

The platform currently has **40 named aesthetics**. Roughly 44% of the corpus
either matches none of them or sits ambiguously between two. That gap is the
problem you are solving: **60 new aesthetics, taking the vocabulary to 100.**

You are not naming them — that is done, from measured image clusters. You are
writing the **prompt bundles** that define what each one means to the model.

## 2. What a "canonical aesthetic" actually is

A canonical aesthetic is a single 512-d unit vector, computed like this:

\`\`\`
    6 positive prompts  ──►  CLIP text encoder  ──►  6 × 512-d vectors
                                                          │
                                            arithmetic mean of the 6
                                                          │
                                                  L2 normalize
                                                          │
                                                  positive centroid
\`\`\`

That centroid is stored in Postgres as \`verse_aesthetics_seed.seed_emb\`. At
classification time, an image's vector is compared to every canonical's vector
by cosine similarity. Highest wins, if it clears the floor.

**The consequence you must internalise:** your six prompts are *averaged*. They
do not act as six independent rules or six alternative matches. They are summed
into one point in space. A prompt that wanders off-topic drags the centroid
off-topic by one sixth. There is no mechanism that ignores a weak prompt.

## 3. The model you are writing for

- **Model**: OpenCLIP \`ViT-B-32\`, pretrained \`laion2b_s34b_b79k\`
- **Text encoder limit**: **77 tokens** (~55-60 English words). Over the limit,
  the pipeline splits the prompt at its midpoint, encodes both halves, and
  averages them — which produces a *blurrier* vector than a prompt that fits.
  **Keep every prompt under ~55 words.** This is the single easiest way to
  produce a weak bundle.
- **Trained on**: LAION-2B, ~2 billion web image-text pairs. It has genuinely
  seen fashion editorials, interior photography, Tumblr aesthetics, film stills,
  product shots. Its vocabulary for visual culture is broad and current-ish, but
  it is trained on **alt-text and captions**, not on essays.

### What this means for how you write

CLIP responds to **concrete visual nouns and adjectives**. It does not reward
literary quality, and it is actively harmed by abstraction.

| Write this | Not this |
|---|---|
| "cracked oxblood leather jacket, silver safety pins, torn fishnet" | "an attitude of rebellion and defiance" |
| "overexposed flash photography, harsh shadows, blown highlights" | "a raw and unfiltered mood" |
| "pale sage walls, unfinished pine, linen curtains, morning haze" | "an atmosphere of calm and simplicity" |

Rule of thumb: **if you cannot photograph it, do not write it.** Emotions,
values, and eras-as-concepts contribute nothing. Emotions expressed as
*photographic technique* do contribute — "harsh direct flash" is real,
"rebellious energy" is not.

### Negation does not work

**CLIP has no reliable representation of negation.** The prompt
\`"not goth"\` embeds *close to* \`"goth"\`, because the tokens that carry meaning
are the ones you were trying to exclude. This is the most important mechanical
fact in this document, and it governs how negatives work (§5).

## 4. The six positive prompts — one per dimension

Six prompts, each covering a **different dimension** of the aesthetic. Not six
paraphrases. The dimensions exist because an aesthetic that lives only in
clothing is not distinguishable from one that lives only in interiors, and CLIP
needs the whole surface to place it.

| # | Dimension | What it must contain |
|---|---|---|
| 1 | **Outfit** | Specific garments, fabrics, silhouettes, footwear, accessories. Name materials. |
| 2 | **Setting / interior** | Where this aesthetic physically happens. Architecture, furniture, location type. |
| 3 | **Palette & light** | Named colours (not "warm tones" — say "oxblood, char grey, brass"). Light quality, film stock, time of day, weather. |
| 4 | **Objects** | The props and still-life. What is on the desk, in the bag, on the shelf. |
| 5 | **Beauty / grooming** | Hair, makeup, nails, skin finish, eyewear, tattoos, piercings. |
| 6 | **Cultural reference** | Named artists, films, books, subcultures, decades, places, music scenes. CLIP knows a surprising number of proper nouns from LAION captions. |

Each prompt should read like a **dense caption**, not a sentence. Commas are
fine. Articles and connectives are mostly wasted tokens.

## 5. The negatives — read this section twice

This is where bundles most often fail, and where the nuance is.

### What negatives do mechanically

Negatives are **not** filters and they are **not** exclusions. They are a vector
subtraction:

\`\`\`
    2 negative prompts ──► CLIP ──► mean ──► negative centroid
                                                    │
    corrected_centroid = positive_centroid − 0.3 × negative_centroid
                                                    │
                                            L2 normalize
\`\`\`

You are pushing your aesthetic's point **away** from a neighbouring point in
512-d space.

### They are CONDITIONAL

The subtraction is only applied if your aesthetic collides with another one —
cosine similarity **> 0.45** against any other canonical, existing or new. If
there is no collision, your negatives are never used at all.

If a corrected pair is *still* above **0.55**, the weight escalates from 0.3
to 0.4 and it recomputes.

So negatives are **insurance**. Writing them well costs nothing when unused and
saves the aesthetic when needed. Write them as though they will be used.

### The three rules that follow from the math

**Rule 1 — Write negatives as AFFIRMATIVE descriptions of the thing you are
being confused with.** Never as negations.

Because \`"not goth"\` embeds near \`"goth"\`, subtracting it would subtract the
wrong thing — you would push *away from the words you wrote*, which include
"goth" itself as the dominant token. You want a clean vector pointing at the
neighbour, so you describe the neighbour plainly and let the subtraction do the
work.

\`\`\`
✅  "goth fashion with black lace, heavy eyeliner, chains, punk jewelry, nightclub energy"
❌  "not goth, no black lace, avoid heavy eyeliner"
\`\`\`

**Rule 2 — Describe the OVERLAP, not the whole neighbour.** Subtract only the
surface you share and want to disown.

Consider \`dark_academia\` vs \`goth\`. Both are dark, both use black, both are
moody. If your negative describes *all* of goth including "dark moody
interiors", you subtract the darkness that dark academia legitimately owns, and
your centroid drifts toward beige. The real negative names only the
**goth-specific** surface: lace, eyeliner, chains, nightclub. The shared
darkness is left alone.

Ask yourself: *"What does the neighbour have that mine genuinely does not?"*
That, and only that, goes in the negative.

**Rule 3 — Two negatives, and they should name the two nearest real
confusions.** Every candidate below carries a measured \`near\` list — those are
the aesthetics whose vectors are *actually* closest to that image cluster in
production. That list is evidence, not a suggestion. Pick your two from it
unless your research shows a better candidate.

### The failure mode to avoid

An over-strong negative distorts the aesthetic away from its own subject. If
after correction your aesthetic no longer describes the images it came from, the
negative was too broad. Keep negatives **narrow and specific** — one clause
about garments, one about mood/venue is usually enough per negative prompt.

## 6. What already exists — do not duplicate

These 39 canonicals are live. Your bundles must be **distinguishable from all of
them** (the 0.45 confusion gate is checked against every one):

\`\`\`
${EXISTING}
\`\`\`

If your research suggests a candidate below is really just one of these under
another name, **say so in your delivery notes rather than writing a bundle for
it**. A redundant canonical is worse than a missing one: it splits a cluster in
half and both halves get weaker.

## 7. How your work will be validated

After you deliver, the bundles go through \`expand_canonicals.py\`:

1. Every prompt is encoded; centroids are computed.
2. **Pairwise similarity** is computed against all canonicals.
3. Pairs **> 0.45** are flagged as confusion → negative correction applied.
4. Pairs still **> 0.55** → escalated correction at weight 0.4.
5. Anything still colliding is reported for human review.

Then classification is re-run: an image is labelled when cosine ≥ **0.20** AND
the winner beats the runner-up by ≥ **0.02**. That margin rule is why
distinctiveness matters more than coverage — an aesthetic that is *close to*
everything wins nothing, because it never clears the margin.

## 8. Your research protocol, per aesthetic

For each of the 60, before writing:

1. **Look at the representative image URL.** It is the single most typical image
   from a real cluster of user/editorial content. Everything you write should be
   true of it.
2. **Research the name and the visual territory.** Where does this aesthetic
   live — Pinterest, TikTok, Tumblr, fashion editorial, a film, a subculture, a
   decade? Who are its reference points? What do practitioners actually wear,
   photograph, and collect?
3. **Read the measured \`near\` list.** These are the aesthetics you will be
   confused with. Your job is to find the line between them.
4. **Identify the load-bearing distinction** — the one or two visual facts that
   separate this from its nearest neighbour. Those facts should appear in
   *several* of your six positives, not just one.
5. **Then write the bundle.**

Names below are drafted by a vision model from the representative image. **You
may rename** if research shows the cluster has a real, established name in the
wild — an established name is worth more than a coined one, because CLIP has
seen it in captions. If you rename, keep the \`seed_key\` snake_case and say what
you changed.

## 9. Delivery format

Deliver a Python list of dicts, ready to paste into \`NEW_AESTHETICS\` in
\`aestheticBuilder/expand_canonicals.py\`:

\`\`\`python
{
    "seed_key": "dead_doll",              # lowercase snake_case, <=32 chars, unique
    "title": "Dead Doll",                 # human-facing display name
    "positive": [
        "...",  # 1 outfit
        "...",  # 2 setting
        "...",  # 3 palette & light
        "...",  # 4 objects
        "...",  # 5 beauty / grooming
        "...",  # 6 cultural reference
    ],
    "negative": [
        "...",  # affirmative description of nearest confusion
        "...",  # affirmative description of second confusion
    ],
    "tags": ["...", "..."],               # 8-10 lowercase search terms
},
\`\`\`

## 10. The gold standard

This is a live canonical from the existing 40. Match this density and
specificity.

\`\`\`python
{
    "seed_key": "dark_academia",
    "title": "Dark Academia",
    "positive": [
        "dark academia outfit with brown tweed blazer, cream turtleneck, plaid wool skirt, brown leather oxford shoes, antique watch",
        "dark wood library interior with floor-to-ceiling bookshelves, green banker's lamp, leather armchair, old university study room",
        "moody autumn photography in deep browns, olive greens, warm amber, aged sepia tones, overcast rainy atmosphere",
        "leather-bound journals, fountain pen on parchment, stacked old hardcover books, brass desk instruments, crumpled paper",
        "dark academia beauty, natural brow emphasis, soft matte skin, minimal lip tint, tortoiseshell glasses, tousled scholarly hair",
        "dark academia lifestyle inspired by Oxford colleges, classical Greek philosophy texts, Donna Tartt's The Secret History, candlelit studying",
    ],
    "negative": [
        "goth fashion with black lace, heavy eyeliner, chains, punk jewelry, and nightclub energy",
        "light academia with bright white linens, sunlit rooms, pale pastel colors, and airy cheerful mood",
    ],
    "tags": ["dark_academia", "tweed", "library", "scholarly", "moody", "autumn", "sepia", "oxford", "journal", "candlelit"],
},
\`\`\`

Note what the negatives do here: goth is named by **lace, eyeliner, chains,
nightclub** — the goth-specific surface — and *not* by "dark" or "moody", which
dark academia shares and keeps. Light academia is named by **brightness**, its
one true opposition. Each negative is one clause of garments plus one of mood.

---

# PART II — THE 60 AESTHETICS

70 candidates are listed. **Deliver 60.** The extra 10 are headroom so you can
drop the ones your research shows are redundant or incoherent.

**Known issues to resolve as part of your job:**

- **"brick warmth" appears twice** (#4 and #30). Almost certainly one aesthetic
  split across two clusters. Merge them or drop one.
- **#48 and #60 are unnamed.** The naming model's own guard rejected its
  proposals as restatements of a neighbouring aesthetic. Research the image; if
  it is genuinely distinct, name it. If not, drop it.
- **Seven \`neon *\` candidates** (#2, #15, #37, #40, #47, #52, #66). Some are
  real distinctions; some are the same lighting condition on different subjects.
  Thin them — the 0.45 gate will catch the rest, but it is cheaper to decide now.

### Reading each entry

- **cluster size** — how many real images formed this group. Larger = better
  evidenced. The gap breakdown says *why* they are unserved:
  \`below_floor\` = nothing in the vocabulary comes close (unclaimed territory);
  \`ambiguous\` = two canonicals fit equally (an undrawn distinction).
- **near existing** — measured nearest canonicals. **Your negatives come from here.**
- **what it looks like / suggested tags** — a vision model's read of the
  representative image. Treat as a starting hypothesis, not a conclusion.
- **representative** — the actual image. Look at it.

---
`;

const body = entries.map((e) => {
  const near = (e.near || "").split(",").map((s) => s.trim()).filter(Boolean);
  const lines = [];
  lines.push(`## ${e.index}. ${e.name}`);
  lines.push("");
  lines.push(`- **cluster size**: ${e.size}${e.gaps ? `  (${e.gaps})` : ""}`);
  lines.push(`- **near existing**: ${e.near || "none measured"}`);
  if (e.looks) lines.push(`- **vision model's read**: ${e.looks}`);
  if (e.tags) lines.push(`- **candidate tags**: ${e.tags}`);
  if (e.image) lines.push(`- **representative image**: ${e.image}`);
  lines.push("");
  lines.push("```python");
  lines.push("{");
  lines.push(`    "seed_key": "${e.seedKey || "TBD"}",`);
  lines.push(`    "title": "${e.name.replace(/\b\w/g, (m) => m.toUpperCase())}",`);
  lines.push('    "positive": [');
  for (const d of ["outfit", "setting / interior", "palette & light", "objects", "beauty / grooming", "cultural reference"]) {
    lines.push(`        "",  # ${d}`);
  }
  lines.push("    ],");
  lines.push('    "negative": [');
  if (near.length) {
    lines.push(`        "",  # describe ${near[0]} AFFIRMATIVELY — only the surface it has that this does not`);
    lines.push(`        "",  # describe ${near[1] || "the second nearest confusion"} AFFIRMATIVELY — same rule`);
  } else {
    lines.push('        "",  # nearest confusion, described affirmatively');
    lines.push('        "",  # second confusion, described affirmatively');
  }
  lines.push("    ],");
  lines.push('    "tags": [],');
  lines.push("},");
  lines.push("```");
  lines.push("");
  return lines.join("\n");
}).join("\n");

const TAIL = `
---

# PART III — DELIVERY CHECKLIST

Before you hand back, verify every bundle against this list:

- [ ] Exactly **6 positives**, one per dimension, in the documented order.
- [ ] Every positive is **under ~55 words** (77-token limit; over it, the prompt
      is split and blurred).
- [ ] No positive contains abstraction, emotion-as-concept, or marketing language.
      Everything is photographable.
- [ ] Exactly **2 negatives**, each an **affirmative description** of a
      neighbouring aesthetic. No "not", "avoid", "without", "no".
- [ ] Each negative names only the **overlap surface** — what the neighbour has
      that this one does not — never the shared ground.
- [ ] Negatives are drawn from the measured \`near\` list unless research
      justified otherwise.
- [ ] \`seed_key\` is lowercase snake_case, ≤32 chars, unique across your 60 AND
      not colliding with the 39 existing canonicals.
- [ ] 8–10 lowercase \`tags\`, concrete and searchable.
- [ ] **60 bundles delivered**, with a short note listing which of the 70 you
      dropped and why.

For any candidate you renamed, merged, or dropped, say so and say why. That
reasoning is as useful as the bundles.
`;

const OUT = process.argv.find((a) => a.startsWith("--out="))?.split("=")[1]
  || "../docs/reports/canonical-prompt-authoring-brief.md";
fs.writeFileSync(OUT, HEAD + "\n" + body + TAIL);
console.log("wrote " + OUT + " — " + (HEAD + body + TAIL).length + " chars, " + entries.length + " candidates");
