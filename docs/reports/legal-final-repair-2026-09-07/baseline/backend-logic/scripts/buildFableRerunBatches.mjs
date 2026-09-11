#!/usr/bin/env node
/**
 * Build the batched re-run prompts for Fable.
 *
 *   node scripts/buildFableRerunBatches.mjs --batches=5
 *
 * ─── Why this exists ────────────────────────────────────────────────────────
 *
 * Fable completed the full research pass over the 70 gap candidates — merges,
 * drops, renames to established names, and the load-bearing distinction for
 * each hard case — and then could not TRANSMIT the result: `complete_task`
 * failed with an internal `block_active` error and truncated the output every
 * time it tried to send ~60 Python dicts in one response.
 *
 * So the decisions survive and the payload does not. The correct re-run does
 * not repeat the research: it hands Fable back its own settled conclusions and
 * asks only for the authoring, in batches small enough to transmit.
 *
 * Each batch file is SELF-CONTAINED — full spec, full evidence — because each
 * is a separate turn and nothing may depend on what the previous one held.
 */
import fs from "node:fs";

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=").slice(1).join("=") ?? d;
const BATCHES = Number(arg("batches", 5));
const OUTDIR = arg("outdir", "../docs/reports/fable-rerun");
const PROPOSALS = arg("proposals", "docs/reports/canonical-gap-proposals.md");

// Fable's final list, in its own order.
const FINAL = `mall_goth neon_retrofuture whimsigoth brick_loft gold_leaf fishnet_grunge cream_formalism
cafe_racer avant_basics grandmillennial burgundy_rococo art_studio copper_minimal rust_baroque
neon_ringmaster rust_damask urban_decay schoolgirl_lit concrete_reverie holochrome stairwell_dream
cream_neutral lavender_noir crystal_night southern_gothic goth_colonial rust_hour pop_minimalist
film_cameras neon_grid butter_bedroom emerald_ceremony polished_contrast brick_gothic ruin_bright
pierrot dead_doll cyber_denim library_pale parametric_pale prairie_reverie cognac_classical
cabinet_curiosities tarnished_gilt fallen_angel_rock museum_attic street_amp forest_fawn tenniscore
sharp_candy leopard_sour library_spiral daisy_picnic signal_loss indie_sleaze gilt_damask horned_metal
rose_baroque stone_drama ink_study pavement_blonde`.split(/\s+/).filter(Boolean);

// `pavement_blonde` (candidate #49) is REINSTATED. Fable's delivery note
// accounted for 9 removals but made 10 — this was the tenth, dropped with no
// recorded reason. A drop may well have been right, but an undocumented one
// cannot be audited, so it comes back with the question attached: author it, or
// say why it should not exist. Either answer closes the gap.

// seed_key -> the candidate number(s) it came from. Merges carry two.
const ORIGIN = {
  whimsigoth: [3], grandmillennial: [10], pierrot: [46], tenniscore: [64],
  avant_basics: [9], southern_gothic: [28], indie_sleaze: [60],
  cafe_racer: [8, 20], brick_loft: [4, 30],
  art_studio: [12], copper_minimal: [13], schoolgirl_lit: [18],
  cream_neutral: [24], film_cameras: [33], stairwell_dream: [22],
  cabinet_curiosities: [56],
};

// Fable's own research findings, verbatim in substance — restated per bundle so
// the author does not have to hold the whole delivery note in context.
const FINDINGS = {
  mall_goth: "Hot Topic–era nu-metal look — band tees (Marilyn Manson/Slipknot/Korn), plaid, chains, platform boots. Distinguished from *punk* (DIY/anarchy) and *alt* (broad) by mall-retail commerciality and nu-metal references.",
  whimsigoth: "Stevie Nicks/Kate Bush, Tim Burton, Sabrina; celestial motifs, velvet, tarot, crystals, trailing plants. The \"witch\" between boho's fairy and goth's vampire. Distinct from *witchcore* (earthier) and *dark_romance*.",
  grandmillennial: "Chintz, toile, needlepoint, brass, skirted tables, salon-hung frames — curated maximalism vs. minimalism. Distinct from *old_money* (restraint) and *boho* (global-eclectic).",
  cafe_racer: "Ton-up-boys British 1950s–60s, waxed cotton, asymmetric-zip leather, vintage helmets, chrome tanks. Distinct from *punk* and *streetwear*. MERGED from candidates #8 and #20.",
  pierrot: "Commedia dell'arte sad clown, white ruffle collar, powdered face, painted black tears, David Bowie \"Ashes to Ashes.\" Distinct from *kidcore* (bright/childish) and *weirdcore*.",
  tenniscore: "Pleated skirts, sweater vests, all-white with green/navy, *Challengers*/Zendaya, tennis bracelets. Distinct from *preppy* (broader) and *softgirl*.",
  avant_basics: "Rick Owens / Yohji Yamamoto / Ann Demeulemeester — black asymmetric drape, elongated silhouettes, béton-brut palette. Distinct from *minimalist* (clean/bright) and *balletcore*.",
  indie_sleaze: "Late-2000s Cobrasnake party look — harsh on-camera flash, skinny jeans, band tees, American Apparel, LCD Soundsystem/Crystal Castles. Distinct from *cybercore* and *grunge*.",
  cabinet_curiosities: "Wunderkammer — brass instruments, taxidermy, celestial globes, gilt frames on teal shelving. Distinct from *steampunk* (mechanical) and *indie*.",
  southern_gothic: "Renamed from \"cemetery baroque\" to the established literary/visual tradition.",
  brick_loft: "MERGED from candidates #4 and #30, which were the same aesthetic split across two clusters.",
};

// ── Parse the original proposal evidence ───────────────────────────────────
const src = fs.readFileSync(PROPOSALS, "utf8");
const byNum = {};
for (const block of src.split(/^## /m).slice(1)) {
  const head = block.split("\n")[0].trim();
  const num = Number(head.split(".")[0]);
  const m = (re) => (block.match(re) || [])[1]?.trim() || null;
  byNum[num] = {
    num,
    original: head.split(". ").slice(1).join(". "),
    size: m(/\*\*cluster size\*\*: (\d+)/),
    gaps: m(/\*\*cluster size\*\*: \d+\s+\(([^)]+)\)/),
    near: m(/\*\*near existing\*\*: (.*)/),
    looks: m(/\*\*what it looks like\*\*: (.*)/),
    tags: m(/\*\*suggested tags\*\*: (.*)/),
    image: m(/\*\*representative\*\*: (.*)/),
    key: m(/seed_key: (.*)/),
  };
}
// Anything not explicitly remapped keeps its original derived key.
const byKey = {};
for (const e of Object.values(byNum)) if (e.key) byKey[e.key] = e;

function evidenceFor(key) {
  const nums = ORIGIN[key];
  if (nums) return nums.map((n) => byNum[n]).filter(Boolean);
  return byKey[key] ? [byKey[key]] : [];
}

const SPEC = `## The specification — every dict must satisfy this

- \`seed_key\`: exactly as given below. It is fixed; do not rename.
- \`positive\`: **exactly 6**, one per dimension, **in this order**:
  1. **outfit** — garments, fabrics, silhouettes, footwear, accessories. Name materials.
  2. **setting / interior** — where it physically happens. Architecture, furniture, location.
  3. **palette & light** — *named* colours (not "warm tones" — say "oxblood, char grey, brass"), light quality, film stock, time of day, weather.
  4. **objects** — props and still-life. What is on the desk, in the bag, on the shelf.
  5. **beauty / grooming** — hair, makeup, nails, skin finish, eyewear, tattoos, piercings.
  6. **cultural reference** — named artists, films, books, subcultures, decades, places, scenes.
- Each positive **under ~55 words**. The CLIP text encoder caps at 77 tokens; over it the prompt is split at its midpoint and averaged, which blurs the vector.
- Everything must be **photographable**. No emotions-as-concepts, no marketing language, no abstraction. If you cannot photograph it, do not write it.
- \`negative\`: **exactly 2**, each an **affirmative description of a neighbouring aesthetic**. Zero use of *not / no / avoid / without* — CLIP has no reliable representation of negation, so \`"not goth"\` embeds *near* \`"goth"\`.
- Each negative names **only the overlap surface** — what the neighbour has that this one does not. Never the shared ground. (For \`dark_academia\` vs \`goth\`: name lace, eyeliner, chains, nightclub — **not** "dark moody interiors", which dark academia legitimately owns.)
- Draw negatives from the measured **near** list given per bundle. That list is production evidence of what each cluster actually collides with.
- \`tags\`: 8–10 lowercase, concrete, searchable.

### The mechanism, so the constraints make sense

Your six positives are encoded and **averaged** into one 512-d centroid, then L2-normalised. They are not six alternative matches — a prompt that wanders drags the centroid by one sixth, and nothing ignores a weak prompt.

Your two negatives are averaged into a second centroid and **subtracted**: \`corrected = positive − 0.3 × negative\`, renormalised. This is applied **only if** your aesthetic collides with another (cosine > 0.45), and escalates to 0.4 if still above 0.55. So negatives are insurance: free when unused, decisive when needed.`;

fs.mkdirSync(OUTDIR, { recursive: true });
// Even-ish batches: 61 across 5 becomes 13/12/12/12/12, not 13/13/13/13/9.
const sizes = Array.from({ length: BATCHES }, (_, i) =>
  Math.floor(FINAL.length / BATCHES) + (i < FINAL.length % BATCHES ? 1 : 0));
const offsets = sizes.reduce((acc, n) => (acc.push((acc.at(-1) ?? 0) + n), acc), [0]);
let missing = [];

for (let b = 0; b < BATCHES; b++) {
  const slice = FINAL.slice(offsets[b], offsets[b] + sizes[b]);
  if (!slice.length) continue;
  const L = [];
  L.push(`# Rora canonical bundles — batch ${b + 1} of ${BATCHES}`);
  L.push("");
  L.push(`**Produce ${slice.length} Python dicts. Only these ${slice.length}. Nothing else.**`);
  L.push("");
  L.push("## Context");
  L.push("");
  L.push("You previously completed the full research pass over 70 candidate aesthetics for");
  L.push("Rora, a platform that organises content by visual aesthetic using CLIP embeddings.");
  L.push("You made every merge, drop and rename decision and recorded your findings — but the");
  L.push("delivery call failed with an internal `block_active` error and truncated the payload");
  L.push("before the dicts could be transmitted.");
  L.push("");
  L.push("**Your decisions are final and are not up for revision.** The `seed_key`s are");
  L.push("settled, the renames to established names are settled, the drops are settled. Do not");
  L.push("re-litigate them, do not propose alternatives, do not re-research what you already");
  L.push("concluded. This turn is authoring only.");
  L.push("");
  L.push("The work is split into " + BATCHES + " batches so each response transmits. This is batch " + (b + 1) + ".");
  L.push("");
  L.push(SPEC);
  L.push("");
  L.push("## Output format");
  L.push("");
  L.push("A single Python list, ready to paste into `NEW_AESTHETICS` in");
  L.push("`aestheticBuilder/expand_canonicals.py`. No prose before or after it beyond a one-line");
  L.push("research note per bundle as a trailing comment.");
  L.push("");
  L.push("```python");
  L.push("[");
  L.push("    {");
  L.push('        "seed_key": "...",');
  L.push('        "title": "...",');
  L.push('        "positive": ["", "", "", "", "", ""],');
  L.push('        "negative": ["", ""],');
  L.push('        "tags": [...],');
  L.push("    },  # research note: one line");
  L.push("]");
  L.push("```");
  L.push("");
  L.push("---");
  L.push("");
  L.push(`## The ${slice.length} bundles for this batch`);
  L.push("");

  for (const key of slice) {
    const ev = evidenceFor(key);
    if (!ev.length) missing.push(key);
    const nears = [...new Set(ev.flatMap((e) => (e.near || "").split(",").map((s) => s.trim())).filter(Boolean))];
    L.push(`### \`${key}\``);
    L.push("");
    if (key === "pavement_blonde") {
      L.push("- **⚠ REINSTATED.** Your delivery note documented 9 removals but made 10; this");
      L.push("  was the tenth, dropped with no recorded reason. Either author it as a full");
      L.push("  bundle, or state plainly why it should not be a canonical — a redundancy with");
      L.push("  an existing aesthetic, an incoherent cluster, or too thin to define. Both are");
      L.push("  acceptable answers; an undocumented drop is not.");
    }
    if (FINDINGS[key]) L.push(`- **your research finding**: ${FINDINGS[key]}`);
    for (const e of ev) {
      L.push(`- **from candidate #${e.num} "${e.original}"** — cluster of ${e.size}${e.gaps ? ` (${e.gaps})` : ""}`);
      if (e.looks) L.push(`  - vision read: ${e.looks}`);
      if (e.image) L.push(`  - representative image: ${e.image}`);
    }
    if (nears.length) L.push(`- **measured near** (draw your two negatives from here): ${nears.join(", ")}`);
    if (!ev.length) L.push(`- ⚠ no cluster evidence found for this key — author from your own research note above.`);
    L.push("");
  }

  L.push("---");
  L.push("");
  L.push("## Before you send");
  L.push("");
  L.push(`- [ ] Exactly ${slice.length} dicts, matching the \`seed_key\`s above exactly.`);
  L.push("- [ ] 6 positives each, one per dimension, in order.");
  L.push("- [ ] Every prompt under ~55 words.");
  L.push("- [ ] 2 negatives each, affirmative, overlap-only, no negation words.");
  L.push("- [ ] 8–10 lowercase tags.");
  L.push("- [ ] Nothing unphotographable anywhere.");
  L.push("- [ ] The list is complete and closed — if you are running short of room, send fewer");
  L.push("      complete dicts rather than a truncated list, and say which you omitted.");
  L.push("");
  // The handoff line. Without it the operator has to guess whether a short
  // response was finished or truncated — which is exactly the ambiguity that
  // made the first run's failure hard to read.
  if (b + 1 < BATCHES) {
    L.push("## When you are done");
    L.push("");
    L.push(`End your response with exactly this line, on its own:`);
    L.push("");
    L.push("```");
    L.push(`Batch ${b + 1} of ${BATCHES} complete — ready for batch ${b + 2}.`);
    L.push("```");
    L.push("");
    L.push("Say it only after the full list is written. If you had to omit any bundle, name");
    L.push("it on the line above instead, so the gap is visible rather than inferred.");
    L.push("");
  } else {
    L.push("## When you are done");
    L.push("");
    L.push("This is the final batch. End your response with exactly this line, on its own:");
    L.push("");
    L.push("```");
    L.push(`Batch ${BATCHES} of ${BATCHES} complete — all ${FINAL.length} bundles delivered.`);
    L.push("```");
    L.push("");
    L.push("If any bundle across the whole run was omitted or dropped, list those keys on the");
    L.push("line above with one line of reasoning each.");
    L.push("");
  }

  const file = `${OUTDIR}/batch-${b + 1}-of-${BATCHES}.md`;
  fs.writeFileSync(file, L.join("\n"));
  console.log(`wrote ${file} — ${slice.length} bundles`);
}

if (missing.length) console.log(`\n⚠ no evidence matched for: ${missing.join(", ")}`);
else console.log("\nall 60 keys matched to cluster evidence");
