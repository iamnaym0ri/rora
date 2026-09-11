#!/usr/bin/env node
/**
 * Build the GROUP B brief — the six original aesthetics that were never given
 * prompt bundles, rebuilt to the standard of the 61 new and the 34 rebuilt.
 *
 *   node scripts/buildGroupBBrief.mjs
 *
 * These six are not "empty". Each has a single bag-of-words `seed_text` in
 * verse_aesthetics_seed that is its ENTIRE definition — one short string encoded
 * into one vector, against the six-prompt averaged centroids everything else now
 * has. That asymmetry is the whole story, and the evidence below is assembled to
 * let an author see it rather than take it on trust.
 *
 * Two evidence tracks, because they answer different questions:
 *
 *   - STRATIFIED samples (ntile across the similarity range) answer "is what this
 *     label currently holds one coherent thing?" — the top matches always look
 *     right by construction, so the edges are where the truth is.
 *   - NEAREST-BY-VECTOR, regardless of which aesthetic won the image, answers
 *     "what is this vector actually pointing at?" A seed can aim at a real cluster
 *     and win nothing, because a properly-authored neighbour outranks it on every
 *     image. Without this track, `pink` looks like a dead aesthetic; with it,
 *     `pink` is visibly a broken vector pointing at dreamcore/weirdcore territory.
 */
import fs from "node:fs";

const OUT = "../docs/reports/groupB/groupB-brief.md";
const EV = JSON.parse(fs.readFileSync("/tmp/reauthor-data.json", "utf8")).evidence;
const CTX = JSON.parse(fs.readFileSync("/tmp/groupB-context.json", "utf8"));
const NEAR = JSON.parse(fs.readFileSync("/tmp/groupB-nearest.json", "utf8"));

const LABELLED = 1557, TOTAL = 3003;

const grab = (f) => [...new Set([...fs.readFileSync(f, "utf8")
  .matchAll(/"seed_key":\s*"([a-z_]+)"/g)].map((m) => m[1]))].sort();
const NEWKEYS = grab("../docs/reports/fable-rerun/batchResults.md");
const REBUILT = grab("../docs/reports/groupA/groupA-results.md");
const col = (arr) => { const o = []; for (let i = 0; i < arr.length; i += 4)
  o.push(arr.slice(i, i + 4).map((x) => x.padEnd(22)).join("").trimEnd()); return o.join("\n"); };
const RANK = { softgirl: 3, goth: 6, scene: null, y2k: null, grunge: null, pink: null };

// Per-aesthetic reading of the measured evidence. Each states what the numbers
// show and what it leaves open — never a conclusion the author should be making.
const READ = {
  softgirl: { verdict: "**Load-bearing and uncontested.** 223 posts is the 3rd largest aesthetic on the platform, and it keeps 12 of the 12 images nearest its own vector. Nothing is taking its content away.",
    open: "The risk here is the opposite of the others: a keyword string this generic (\"pastel cozy minimal cute gentle\") may be acting as a catch-all that absorbs any soft-toned image rather than describing a specific aesthetic. Coherence 0.512 is the lowest of the four measurable ones, which is consistent with a broad net. Decide whether softgirl is genuinely this large or whether it is over-collecting, and write the bundle that describes the real aesthetic — the reclassification will show the difference." },
  goth: { verdict: "**Load-bearing and uncontested.** 61 posts, 6th largest, keeps 12 of 12 nearest images. Its nearest canonical is dark_romance at 0.273 — comfortably clear.",
    open: "Coherence 0.466 is the loosest of the four. Worth establishing whether this is holding trad goth, or trad goth plus several sub-branches (Victorian, romantic, post-punk, nu) that a sharper bundle should either unify deliberately or leave to its neighbours." },
  scene: { verdict: "**Small but the tightest cluster measured.** 18 posts, coherence **0.607** — the highest of all six. It keeps 10 of 12. The label is picking out something real and specific.",
    open: "Its nearest canonical is `pink` at 0.328 — another Group B member — and then kidcore 0.278 and punk 0.232. Since you are authoring both scene and pink in this pass, their mutual boundary is yours to set. Scene has strong real-world referents (2007–2012 MySpace, coon tails, kandi, Hello Kitty) and the emo rebuild in Group A already names scene as one of its two negatives, so the line from emo's side is drawn — honour it from scene's." },
  y2k: { verdict: "**Contested.** 7 posts, coherence 0.594 (tight), but it keeps only 6 of the 12 images nearest its own vector — losing the others to barbiecore and pastel_goth, plus some that fall below the floor entirely.",
    open: "y2k is a large, well-documented real-world aesthetic that should be winning far more than 7 posts. The current keyword string leans hard on \"chrome glossy cyber metallic futuristic\", which is the Matrix/tech-y2k reading only. The fashion reading — low-rise, baby tees, butterfly clips, Von Dutch, flip phones, juicy velour — is entirely absent, and that is very likely where the missing content is. Research both and decide what y2k means here." },
  grunge: { verdict: "**Broken vector.** 1 post. Its nearest images top out at sim 0.246 and it keeps 1 of 12 — losing to dark_academia and indie, and to nothing at all.",
    open: "Losing to dark_academia and indie is the diagnostic: those are muted-vintage-warm aesthetics, not grunge. \"rust chains flash distortion band merch distressed\" is producing a vector that lands in worn-and-warm territory rather than 90s Seattle. Grunge is one of the most photographable aesthetics in existence (flannel, thermals, Doc Martens, Nirvana, Sub Pop, Cobain, thrift layering) and it should not be at 1 post. **Treat the 1-post count as evidence about the string, not about the aesthetic.**" },
  pink: { verdict: "**Broken vector, and the clearest case of it.** 1 post, and it keeps **0 of the 12** images nearest its own vector — every one goes to dreamcore, weirdcore, cybercore or alt.",
    open: "Those four are not pink-adjacent in any sense, which tells you the vector is not pointing at pink content at all. \"pink dreamy glossy bows blush sweet sparkle\" is four abstractions and one colour word, and the abstractions are dominating. This is also the entry that most needs an identity decision from you: `pink` as a bare colour may not be an aesthetic at all — barbiecore, coquette, softgirl and rose_baroque already own the pink-adjacent territory with real bundles. **A reasoned recommendation to retire this seed is a valid and useful answer.** If you keep it, it needs a specific identity that the other four do not already serve." },
};

const L = [];
L.push(`# Rora canonical rebuild — Group B, the final six

**Author 6 Python dicts. Only these 6.**

## Where this sits

You have now written the whole vocabulary except this. The full set is 101:

| | count | state |
|---|---|---|
| the new aesthetics you authored | 61 | delivered, verified, zero spec issues |
| the existing set you rebuilt | 34 | delivered, verified, self-naming 51% → 0% |
| **these** | **6** | **the last piece** |

When these six land, all 101 are encoded together, the full similarity matrix is
computed, negative correction is applied wherever a pair exceeds 0.45, and the
entire corpus is reclassified against the result.

## Why these six were left for last

They are the **originals** — the seeds the aesthetic system was first built on,
written before the six-dimension format existed. They were never given prompt
bundles.

What they have instead is a single bag-of-words string. Here is the complete
current definition of every one of them:

\`\`\`
goth      "goth black lace cathedral silver dark noir vamp"
grunge    "grunge rust chains flash distortion band merch distressed"
pink      "pink dreamy glossy bows blush sweet sparkle"
scene     "scene neon emo myspace hair striped rawr alt"
softgirl  "soft girl pastel cozy minimal cute blush bows gentle"
y2k       "y2k chrome glossy cyber glam flash metallic futuristic"
\`\`\`

That is not an excerpt. That is the entire input to each vector.

Every defect the other 95 bundles were written to avoid is present in all six at
once: **no dimensional coverage** (no setting, no palette, no objects, no beauty,
no cultural reference — only adjectives); **every one self-names** in its opening
token, a 100% rate against Wave 1's 51% and your 61's 1%; **abstractions
throughout** — "dreamy", "sweet", "gentle", "cozy", "glam" are exactly the
emotions-as-concepts the specification forbids, and they cannot be photographed;
and **no negatives at all**, so no negative correction is available to any of them
no matter how badly they collide.

## Why they still matter enormously

These six hold **311 of 1,557 labelled posts — 20.0% of all classified content**,
more than any other group of six in the vocabulary. \`softgirl\` alone is the **3rd
largest aesthetic on the platform**; \`goth\` is 6th.

So this is not cleanup at the margins. One fifth of everything classified is
currently held by definitions this thin, and rewriting them will move more content
than any other single change in this program.

(For accuracy: 20% is a large plurality, not a majority — and the six are very
unevenly split, which the evidence below makes plain.)

## Your job here is research first, authoring second

This is not a formatting pass. **Research all six the way you researched the 70
candidates** — the pass where you ran web searches per aesthetic, established real
referents, resolved what each one actually is in 2026, and made merge, rename and
drop decisions on the evidence. That depth is what produced bundles the
verification found zero defects in, and it is what these six have never had.

For each of the six, establish:

- **What it actually is** — origin, era, the subculture or scene it came from,
  named people, bands, films, brands, places. These are all public aesthetics with
  real referents; find them.
- **What it is in 2026 specifically** — several of these are revivals or have moved
  since they were named. A 2015 reading of a live aesthetic is a defect.
- **Where its boundary sits** against its measured neighbours, listed per entry.
- **What is photographable about it** across all six dimensions — not just outfit,
  which is where thin definitions always stop.

### Use the images — they are the primary evidence

Every entry carries image URLs, **103 across the six**. They are not decoration and
they are not a sample to skim: they are the only direct evidence of what this
platform's content actually looks like under each label, and they outrank your
priors about the aesthetic wherever the two disagree.

**Open them and look at them.** Both tracks, deliberately:

- The **stratified samples** show what the label currently holds across its whole
  similarity range. If the top image and the bottom image are plainly different
  aesthetics, the label is incoherent and you have found that out by looking.
- The **nearest-by-vector** images show what the seed is pointing at, annotated
  with which aesthetic actually won each one. When a seed loses an image, look at
  it and ask whether the winner deserved it. Sometimes it did — that is a real
  boundary. Sometimes it plainly did not, and that image is content this seed
  should be winning back.

Where the images contradict the seed's keyword string, **the images win**. The
string is the thing being replaced.

## Read the numbers carefully — they do not mean what they look like

Four of the six hold almost nothing: scene 18 posts, y2k 7, grunge 1, pink 1.

**Do not read a low count as evidence that the aesthetic is not real.** Each of
these seeds is a single weak vector competing against 95 properly-authored
centroids. A seed can point straight at a genuine cluster and still win nothing,
because a sharper neighbour outranks it on every image in that cluster.

To let you tell those two cases apart, every entry carries two independent
evidence tracks:

- **Stratified samples** — 8 images spread across the similarity range of what the
  label currently holds, chosen by ntile rather than by rank. The strongest
  matches always look correct by construction; the edges are where a label's
  incoherence shows. These answer: *is what this holds one thing?*
- **Nearest by vector** — the images closest to the seed's own embedding
  **regardless of which aesthetic won them**, each annotated with the winner.
  These answer: *what is this vector actually pointing at?*

The second track is what separates a dead aesthetic from a broken string. \`pink\`
wins 0 of the 12 images nearest its own vector, and loses all of them to
dreamcore, weirdcore, cybercore and alt — aesthetics with no pink relationship
whatsoever. That is not a dead aesthetic. That is a vector aimed at the wrong
place.

## Your latitude here

For the 61 you worked from clustered evidence. For the 34 you rebuilt to a known
identity. **Here you also get to question the label itself.**

These six were named years ago by whoever set the system up. Some are solid
public aesthetics with real referents. At least one — \`pink\` — is a bare colour
word competing against barbiecore, coquette, softgirl and rose_baroque, all of
which already own pink-adjacent territory with real bundles.

**A reasoned recommendation to retire a seed is a valid answer**, delivered as a
short prose note in place of that dict. Do not stretch to justify a label the
evidence does not support. Equally, do not retire one merely because it currently
holds few posts — that is exactly the misreading the two evidence tracks exist to
prevent.

## The specification

Unchanged from the 61 and the 34.

- \`seed_key\`: **byte-identical to the input.** Live foreign key. Titles and tags may change.
- \`positive\`: **exactly 6**, one per dimension, in this order:
  1. **outfit** — garments, fabrics, silhouettes, footwear, accessories. Name materials.
  2. **setting / interior** — where it physically happens. Architecture, furniture, location.
  3. **palette & light** — *named* colours (not "warm tones" — say "oxblood, char grey, brass"), light quality, film stock, time of day, weather.
  4. **objects** — props and still-life. What is on the desk, in the bag, on the shelf.
  5. **beauty / grooming** — hair, makeup, nails, skin finish, eyewear, tattoos, piercings.
  6. **cultural reference** — named artists, films, books, subcultures, decades, places, scenes.
- Each positive **under ~55 words**, and that is a **ceiling, not a target**. Your
  61 ran a median of 16 words and the 34 rebuilt ran the same; tight prompts make
  sharp vectors. Padding toward the limit makes the vector worse.
- Everything **photographable**. No emotions-as-concepts, no marketing language.
- **No prompt opens by naming its own aesthetic.** A photograph contains no words,
  so label tokens anchor the vector toward the *text concept* and away from the
  visual evidence it has to match. All six currently do this in their opening
  token; none of your rebuilt 34 do.
- \`negative\`: **exactly 2**, each an **affirmative description of a neighbouring
  aesthetic**, naming **only the overlap surface** — what the neighbour has that
  this one does not, never the shared ground. Zero negation and zero disguised
  negation: no *not / no / avoid / without*, no *rather than / instead of /
  unlike / free of*.
- \`tags\`: 8–10 lowercase, concrete, searchable.

### The mechanism

Six positives are encoded and **averaged** into one 512-d centroid, L2-normalised.
Not six alternative matches — a prompt that wanders drags the centroid by one
sixth, and nothing ignores a weak prompt.

The two negatives are averaged and **subtracted**: \`corrected = positive − 0.3 ×
negative\`, renormalised. Applied **only** when a pair exceeds cosine 0.45,
escalating to 0.4 past 0.55. Free when unused, decisive when needed.

### Reading the similarity numbers

These are **text-to-image** cosines, which run far lower than text-to-text. A
labelled post sitting at 0.30 is a confident match. Do not read 0.35 as a weak
result — for a text centroid against a photograph it is strong. The
canonical-to-canonical figures under "measured neighbours" are on the same
text-to-image scale and are similarly compressed.

Classification passes **two** gates, which matters for reading the "unclassified"
entries below:

- an absolute **floor of 0.20** — is this close enough at all?
- a **margin of 0.02** between the best and second-best match — is this closer
  than the runner-up, or a coin-flip?

So an image can clear the floor comfortably and still end up unclassified because
two aesthetics finished within 0.02 of each other. Several of the unclassified
images below sit at 0.23 or above; they were refused for the photo finish, not for
being distant. Those are precisely the contested images a sharper bundle wins —
which is much of what is at stake in this pass.

## Output format

\`\`\`python
{
    "seed_key": "...",      # BYTE-IDENTICAL to the input
    "title": "...",
    "positive": ["", "", "", "", "", ""],   # 6, one per dimension, in order
    "negative": ["", ""],                    # 2, affirmative, overlap-only
    "tags": [...],                           # 8-10 lowercase
},  # rebuild note: identity anchor + load-bearing distinction
\`\`\`

Or, to retire one, a short prose note in place of that dict saying why the
evidence does not support keeping it.

## The bar, concretely

This is \`emo\` as you rebuilt it in Group A — delivered, verified, zero defects.
It is the standard these six must match, and it is worth reading closely before
you start:

\`\`\`python
{
    "seed_key": "emo",
    "title": "Emo",
    "positive": [
        "black skinny jeans, studded belt, fitted band t-shirt, black Converse with lyrics handwritten on the rubber, rubber bracelets, fingerless gloves",
        "bedroom walls covered in band posters, fairy lights strung over dark walls, polaroids pinned on twine, black curtains, acoustic guitar in the corner",
        "deep black, white, dark red accents, moody low lamplight, harsh MySpace-era webcam flash, high-contrast angled self-portraits",
        "messenger bag covered in band pins and patches, notebooks of handwritten lyrics, cassette tapes, wired earbuds, checkered wristbands, guitar picks",
        "heavy black eyeliner on both lids, straightened jet-black side-swept fringe covering one eye, black nail polish, pale skin, snakebite lip piercings",
        "2005-2010 MySpace era, My Chemical Romance's Black Parade and its 2026 anniversary tour, Fall Out Boy, Warped Tour crowds",
    ],
    "negative": [
        "neon rainbow raccoon-tail hair extensions, teased crunchy volume, kandi bead bracelets, Hello Kitty accessories, hyper-bright party colors",
        "baggy Tripp NYC bondage pants with chains, nu-metal Slipknot tees, spiked chokers, dim 2000s shopping mall corridors",
    ],
    "tags": ["emo", "eyeliner", "skinny_jeans", "side_fringe", "converse", "myspace", "band_pins", "mcr", "studded_belt", "snakebites"],
},  # rebuild note: anchored to 2005-2010 MySpace emo with the live MCR Black Parade 2026 revival as current cultural proof; vs scene the line is monochrome melancholy vs neon kandi brightness, vs mall_goth fitted-skinny vs baggy Tripp — the side fringe and eyeliner both siblings share stay out of the negatives
\`\`\`

Note what it does. Not one prompt opens with the word "emo". Every dimension is
specific enough to photograph — *lyrics handwritten on the Converse rubber*, not
"personalised shoes". The cultural line carries dated, checkable proper nouns. And
the first negative **is \`scene\`** — one of the six you are about to write —
described entirely through what scene has that emo does not, without ever naming
it, while the side fringe and eyeliner the two genuinely share are deliberately
left out.

That last point is a live constraint, not an illustration: **the emo/scene
boundary is already drawn from emo's side.** Your \`scene\` bundle has to honour it
from the other side rather than re-cut it.

---

# THE SIX
`);

const ORDER = ["softgirl", "goth", "scene", "y2k", "grunge", "pink"];
for (const k of ORDER) {
  const e = EV[k], c = CTX[k], n = NEAR[k] ?? [], r = READ[k];
  const share = (100 * (c.posts.n ?? 0) / LABELLED).toFixed(1);
  L.push(`\n## \`${k}\` — ${c.seed.title}\n`);
  L.push(`**Current entire definition:** \`"${c.seed.seed_text}"\`  \n**Current tags:** ${(c.seed.seed_tags ?? []).join(", ") || "—"}\n`);
  L.push(`| measure | value |`);
  L.push(`|---|---|`);
  L.push(`| posts currently labelled | **${c.posts.n}** — ${share}% of all classified content${RANK[k] ? `, **rank ${RANK[k]}** of the whole vocabulary` : ""} |`);
  L.push(`| confidence of those posts | ${c.posts.min_sim ?? "—"} – ${c.posts.max_sim ?? "—"} (mean ${c.posts.mean_sim ?? "—"}), floor is 0.20 |`);
  L.push(`| cluster coherence | ${e.coherence ?? "not measurable — too few members"}${e.coherence ? ` (mean pairwise across ${e.compared} pairs)` : ""} |`);
  L.push(`| keeps its own nearest images | **${n.filter((x) => x.won_by === k).length} of ${n.length}** |`);
  L.push(`| measured nearest canonicals | ${c.neighbours.map((x) => `${x.seed_key} ${x.sim}`).join(", ")} |`);
  L.push("");
  L.push(`**What the evidence says.** ${r.verdict}`);
  L.push("");
  L.push(`**What it leaves open for you.** ${r.open}`);
  L.push("");
  if (e.images?.length) {
    L.push(`**Stratified samples** — what this label currently holds, spread across its similarity range (not the top ${e.images.length}):\n`);
    for (const im of e.images) L.push(`- sim ${im.sim} — ${im.img}`);
    L.push("");
  } else {
    L.push(`**Stratified samples:** none available — too few labelled assets to stratify. The nearest-by-vector track below is the only visual evidence for this seed, and that itself is a finding.\n`);
  }
  if (n.length) {
    L.push(`**Nearest by vector** — closest images to this seed's own embedding, regardless of which aesthetic won them:\n`);
    for (const im of n) {
      // An unclassified image is NOT necessarily below the 0.20 floor — it may
      // have cleared it and then failed the 0.02 top1-top2 margin, which refuses
      // a photo finish on purpose. Say "unclassified" and let the number speak.
      const tag = im.won_by === k
        ? "**kept**"
        : im.won_by
          ? `lost to *${im.won_by}*${im.won_sim ? ` at ${im.won_sim}` : ""}`
          : `*unclassified*${im.won_sim ? ` — best match only ${im.won_sim}` : ""}`;
      L.push(`- sim ${im.sim} — ${tag} — ${im.img}`);
    }
    L.push("");
  }
}

// The other 95, so a negative can be aimed at anything real rather than only at
// the handful each entry's measured-neighbour row happens to list.
L.push(`---

## The other 95 aesthetics in the vocabulary

Your two negatives should normally come from the **measured nearest canonicals**
listed in each entry above — that row is real geometry, not a guess. But those
figures are text-to-image cosines against the OLD thin seeds; once all 101 are
re-encoded the neighbourhood shifts. If your research says a bundle's true
confusion is something the measured row does not name, aim there instead and say
so in the rebuild note.

Everything available to aim at:

**The 61 you authored**

\`\`\`
${col(NEWKEYS)}
\`\`\`

**The 34 you rebuilt**

\`\`\`
${col(REBUILT)}
\`\`\`

Plus the six in this document. **101 total.**

## Before you send

- [ ] All six researched — real referents, 2026 state, named people/bands/films/brands.
- [ ] Every image URL opened and looked at; where images and keyword string disagree, images won.
- [ ] 6 dicts (or fewer, with a reasoned retirement note for each one dropped).
- [ ] Every \`seed_key\` byte-identical to its input.
- [ ] 6 positives each, one per dimension, in order.
- [ ] No prompt opens by naming its own aesthetic — all six currently do.
- [ ] Prompts tight, around 16–20 words. The ~55 ceiling is not a target.
- [ ] 2 negatives each: affirmative, overlap surface only, no negation and no disguised negation.
- [ ] No negative names shared ground.
- [ ] 8–10 lowercase tags. Nothing unphotographable anywhere.
- [ ] A rebuild note on every bundle: identity anchor + load-bearing distinction.
- [ ] \`scene\` and \`pink\` are mutual nearest neighbours at 0.328 and you are
      authoring both — set that boundary deliberately from both sides.
- [ ] \`scene\` honours the emo/scene line already drawn from emo's side.
- [ ] Each bundle would be indistinguishable in craft from the \`emo\` exemplar above.

## What happens next

Your six complete the 101. Then:

1. **Recompute** — all 101 encoded into text centroids.
2. **Gate pairwise** — the full **5,050-pair** matrix, negative correction applied
   above 0.45 and escalated past 0.55.
3. **Reclassify** the corpus — all 3,003 posts, of which 1,557 currently carry a label.
4. **Diff and review churn per key** — anything that moves a large share of its own
   content gets a human look before it ships.

Step 4 matters most for these six specifically: they hold 20% of all classified
content, so they will produce the largest movement in the diff. That movement is
the point — it is what fixing a one-line definition looks like — but it is
reviewed rather than assumed correct.

## When you are done

End your response with exactly this line, on its own:

\`\`\`
Group B complete — all 6 delivered, vocabulary at 101.
\`\`\`

If you retired any seed, say so on the line above instead, naming which and why.
`);

fs.mkdirSync("../docs/reports/groupB", { recursive: true });
fs.writeFileSync(OUT, L.join("\n"));
const txt = L.join("\n");
console.log(`wrote ${OUT} — ${txt.length} chars`);
console.log(`  aesthetics: ${ORDER.length}`);
console.log(`  image URLs: ${(txt.match(/https:\/\//g) ?? []).length}`);
