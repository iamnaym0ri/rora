#!/usr/bin/env node
/**
 * Build the batched GROUP A **REBUILD** briefs — the 34 existing prompted
 * canonicals, rewritten from scratch to the standard of the 61 new bundles.
 *
 *   node scripts/buildGroupARebuild.mjs
 *
 * Supersedes buildGroupABatches.mjs, which framed the job as refinement. Per
 * docs/parking2.md that framing is abandoned: refinement produced bundles sitting
 * between two standards, and in a shared similarity space the contested images
 * drift toward whichever centroid is sharper. Wave 1 text is demoted here from
 * material-to-preserve to reference-only.
 *
 * Batch 1's twelve are fixed by the research bank — parking2 §3 researched exactly
 * those keys, so that composition cannot be reshuffled. Batches 2–3 are clustered
 * by mutual confusability so aesthetics that collide are authored together.
 */
import fs from "node:fs";
import { FINDINGS, OWED, WATCH, DEFECTS } from "./groupAResearchBank.mjs";

const OUT_DIR = "../docs/reports/groupA";
const COLLIDE = JSON.parse(fs.readFileSync("/tmp/collide.json", "utf8"));

const src = fs.readFileSync("../aestheticBuilder/expand_canonicals.py", "utf8");
const rx = /\{\s*"seed_key":\s*"([a-z_]+)",\s*"title":\s*"([^"]*)",\s*"positive":\s*\[([\s\S]*?)\],\s*"negative":\s*\[([\s\S]*?)\],\s*"tags":\s*\[([\s\S]*?)\],?\s*\}/g;
const S = (b) => [...b.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
const OLD = {};
for (let m; (m = rx.exec(src)) !== null; )
  OLD[m[1]] = { key: m[1], title: m[2], positive: S(m[3]), negative: S(m[4]), tags: S(m[5]) };

const results = fs.readFileSync("../docs/reports/fable-rerun/batchResults.md", "utf8");
const NEWKEYS = [...results.matchAll(/"seed_key":\s*"([a-z_]+)"/g)].map((m) => m[1]);

// Batch 1 is pinned to the twelve the research bank covers.
const B1 = Object.keys(FINDINGS).sort();
const rest = Object.keys(OLD).filter((k) => !B1.includes(k)).sort();
const simTo = (a, b) => (COLLIDE[a]?.old ?? []).find(([, k]) => k === b)?.[0] ?? 0;
const pair = (a, b) => Math.max(simTo(a, b), simTo(b, a));
const half = Math.ceil(rest.length / 2);
const left = new Set(rest), groups = [B1];
while (left.size) {
  let seed = [...left][0], best = -1;
  for (const k of left) {
    const s = Math.max(0, ...[...left].filter((o) => o !== k).map((o) => pair(k, o)));
    if (s > best) { best = s; seed = k; }
  }
  const g = [seed]; left.delete(seed);
  while (g.length < half && left.size) {
    let pick = null, bs = -1;
    for (const c of left) {
      const s = Math.max(...g.map((m) => pair(m, c)));
      if (s > bs) { bs = s; pick = c; }
    }
    g.push(pick); left.delete(pick);
  }
  groups.push(g.sort());
}
const TOTAL = groups.length;

const PRE = (n, list) => `# Rora canonical **rebuild** — Group A, batch ${n} of ${TOTAL}

**Rebuild ${list.length} existing aesthetics from scratch. Return ${list.length} Python dicts. Only these ${list.length}.**

## What changed since you last saw this

An earlier version of this brief asked you to *refine* these bundles — to improve
the existing prompts while keeping their phrasing. **That approach is abandoned.**
It produced bundles sitting between two standards: better than the originals, but
below your 61 in density. In a shared similarity space that is the worst outcome,
because an ambiguous image near a boundary drifts toward whichever centroid is
**sharper**. A vocabulary that is half sharp and half preserved loses exactly the
contested images it most needs to win.

So these are **rebuilt from scratch, to the same standard as your 61**. The
existing prompts below are **reference material** — evidence of what each
aesthetic is and which images it currently owns. They are not scaffolding. You are
under no obligation to keep a single sentence of them.

## Why rebuilding is safe

The worry behind "refinement" was drift: these 34 are labelling live content, and
a rebuilt bundle might stop labelling the images it currently owns.

That worry does not survive contact with the mechanism. **Refining never protected
the labels either.** The moment any prompt set is re-encoded the vector moves and
content reclassifies; conservative phrasing only kept the new vector *near* the old
one, it never pinned it. There is no version of this job that leaves the
classifications untouched.

And the identity anchor for these 34 was never Wave 1's phrasing. \`alt\`,
\`punk\`, \`emo\`, \`dark_academia\` are established public concepts with
real-world referents. **Rebuild to the aesthetic, not to the old text** — which is
what a correct refinement would have converged on anyway.

Drift is handled empirically rather than by caution: after recompute, we diff
classifications on currently-labelled images and review churn per key. Anything
that moves gets a human look. Drift becomes a measurement instead of a fear —
which is exactly why you are free to write the best possible bundle here.

## The specification

Identical to the one you wrote the 61 against.

- \`seed_key\`: **byte-identical to the input.** It is a live foreign key.
  Titles and tags may change; keys may not.
- \`positive\`: **exactly 6**, one per dimension, in this order:
  1. **outfit** — garments, fabrics, silhouettes, footwear, accessories. Name materials.
  2. **setting / interior** — where it physically happens. Architecture, furniture, location.
  3. **palette & light** — *named* colours (not "warm tones" — say "oxblood, char grey, brass"), light quality, film stock, time of day, weather.
  4. **objects** — props and still-life. What is on the desk, in the bag, on the shelf.
  5. **beauty / grooming** — hair, makeup, nails, skin finish, eyewear, tattoos, piercings.
  6. **cultural reference** — named artists, films, books, subcultures, decades, places, scenes.
- Each positive **under ~55 words**, and note that this is a **ceiling, not a
  target**. A tight 16-word prompt is a sharp vector; your own gold-standard
  bundles run 16–20 words. Padding to approach the limit makes the vector worse.
- Everything **photographable**. No emotions-as-concepts, no marketing language.
- **No prompt opens by naming its own aesthetic.** A photograph contains no words,
  so label tokens anchor the vector toward the *text concept* and away from the
  visual evidence it must match. This is the single largest defect in the existing
  set — **100 of their 194 prompts do it, against 5 of your 366**. Named proper
  nouns in dimension 6 are encouraged; the defect is only a bundle naming *itself*
  as filler.
- \`negative\`: **exactly 2**, each an **affirmative description of a neighbouring
  aesthetic**, naming **only the overlap surface** — what the neighbour has that
  this one does not, never the shared ground. Zero negation, and zero disguised
  negation: no *not / no / avoid / without*, and no *rather than / instead of /
  unlike / free of*.
- \`tags\`: 8–10 lowercase, concrete, searchable.

### The mechanism

Your six positives are encoded and **averaged** into one 512-d centroid, then
L2-normalised. They are not six alternative matches — a prompt that wanders drags
the centroid by one sixth, and nothing ignores a weak prompt.

Your two negatives are averaged into a second centroid and **subtracted**:
\`corrected = positive − 0.3 × negative\`, renormalised. Applied **only** when a
pair exceeds cosine 0.45, escalating to 0.4 past 0.55. Negatives are insurance:
free when unused, decisive when needed.

## The rebuild note

One line per bundle, as a trailing comment, stating **the identity anchor you
chose** and **the load-bearing distinction** against its nearest neighbour.

\`# no change needed\` is no longer a valid answer — everything here is rebuilt.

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

---

`;

const TAIL = (n, list) => {
  const L = ["---", "", "## Before you send", "",
    `- [ ] Exactly ${list.length} dicts; every \`seed_key\` byte-identical to its input.`,
    "- [ ] 6 positives each, one per dimension, in order.",
    "- [ ] No prompt opens by naming its own aesthetic.",
    "- [ ] Prompts tight — around 16–20 words. The ~55 ceiling is not a target.",
    "- [ ] 2 negatives each: affirmative, overlap surface only, no negation and no disguised negation.",
    "- [ ] No negative names shared ground — check the guards called out inline.",
    "- [ ] 8–10 lowercase tags. Nothing unphotographable anywhere.",
    "- [ ] A rebuild note on every bundle: identity anchor + load-bearing distinction.", "",
    "## What happens to your output", "",
    "Your 61, these 34, and the 6 still-undefined ones become one ~100-bundle payload.",
    "It is then:", "",
    "1. **Recomputed** — all bundles encoded into text centroids.",
    "2. **Gated pairwise** — the full similarity matrix across ~100 aesthetics, with",
    "   negative correction applied wherever a pair exceeds 0.45 and escalated past 0.55.",
    "3. **Diffed against live content** — every currently-labelled image reclassified",
    "   and compared to its existing label.",
    "4. **Reviewed per key for churn** — any aesthetic that moves a large share of its",
    "   own content gets a human look before it ships.",
    "",
    "Step 4 is why you can rebuild freely: drift is measured after the fact, not",
    "guessed at beforehand. Write the sharpest bundle you can.", "",
    "## When you are done", ""];
  if (n < TOTAL) {
    L.push("End your response with exactly this line, on its own:", "", "```",
      `Group A batch ${n} of ${TOTAL} complete — ready for batch ${n + 1}.`, "```", "",
      "Say it only after the full list is written. If you had to omit any bundle, name it",
      "on the line above instead, so the gap is visible rather than inferred.");
  } else {
    L.push("End your response with exactly this line, on its own:", "", "```",
      `Group A batch ${TOTAL} of ${TOTAL} complete — all 34 bundles rebuilt.`, "```");
  }
  return L.join("\n") + "\n";
};

const words = (s) => s.trim().split(/\s+/).length;
let idx = 0;
for (const g of groups) {
  idx++;
  const L = [PRE(idx, g)];

  if (idx === 1) {
    L.push("## Research already done — do not repeat it", "",
      "These twelve were researched in an earlier pass. The findings below are settled",
      "and carry directly into the rebuild. **Do not re-research them**; spend the effort",
      "on writing the sharpest possible bundle from what is already established.", "",
      "The **retargeted negatives** are strong defaults. They were written against the",
      "~101-aesthetic space; the existing negatives were written against 40, before your",
      "61 existed, so several of them subtract nothing real.", "");
  } else {
    L.push("## Research this batch owes", "",
      "Unlike batch 1, these have no prior research pass. Research each aesthetic as it",
      "stands in 2026, the way you did for the 61. Specific open questions are noted",
      "inline where they exist.", "");
  }

  L.push(`## The ${g.length} bundles for this batch`, "");
  for (const k of g) {
    const b = OLD[k], c = COLLIDE[k] ?? { new: [], old: [] }, f = FINDINGS[k];
    L.push(`### \`${k}\` — ${b.title}`, "");
    if (f) {
      L.push(`- **research (settled)**: ${f.research}`);
      L.push(`- **retargeted negatives**: ${f.negatives.map((x) => `**${x.split(" — ")[0]}** — ${x.split(" — ").slice(1).join(" — ")}`).join("; ")}`);
      if (f.guard) L.push(`- **⚠ shared ground**: ${f.guard}`);
      if (f.stale) L.push(`- **stale**: ${f.stale}`);
      if (f.defect) L.push(`- **⚠ Wave 1 defect**: ${f.defect}`);
    } else {
      if (OWED[k]) L.push(`- **research owed**: ${OWED[k]}`);
      if (WATCH[k]) L.push(`- **new-sibling collision watch**: ${WATCH[k].join(", ")}`);
      L.push(`- **new-vocabulary neighbours** (lexical proxy — candidates, not measurements): ${c.new.slice(0, 4).map(([s, n]) => `${n} ${s}`).join(", ")}`);
      L.push(`- **nearest in the old set**: ${c.old.map(([s, n]) => `${n} ${s}`).join(", ")}`);
    }
    if (DEFECTS[k]) L.push(`- **⚠ structural defect on record**: ${DEFECTS[k]}`);
    const sn = b.positive.filter((p) => new RegExp(`^${k.replace(/_/g, "[ _]")}\\b`, "i").test(p)).length;
    if (sn) L.push(`- **self-naming**: ${sn} of ${b.positive.length} existing prompts open by naming this aesthetic.`);
    L.push("", `**Existing bundle — reference only, ${b.positive.length} positives. Nothing here needs to survive:**`, "", "```python");
    L.push('"positive": [');
    b.positive.forEach((p, i) => {
      const dim = ["outfit", "setting", "palette & light", "objects", "beauty", "cultural reference"][i] ?? "?";
      L.push(`    "${p}",  # ${i + 1} — sits in the ${dim} slot (${words(p)}w)`);
    });
    L.push("],", '"negative": [');
    for (const n of b.negative) L.push(`    "${n}",`);
    L.push("],", `"tags": [${b.tags.map((t) => `"${t}"`).join(", ")}],`, "```", "");
  }

  L.push("---", "", "## The 61 you already wrote", "",
    "Settled, not edited here — listed so you can aim negatives at them by name.", "", "```");
  for (let i = 0; i < NEWKEYS.length; i += 3)
    L.push(NEWKEYS.slice(i, i + 3).map((x) => x.padEnd(22)).join("").trimEnd());
  L.push("```", "");
  L.push(TAIL(idx, g));

  const f = `${OUT_DIR}/groupA-rebuild-batch-${idx}-of-${TOTAL}.md`;
  fs.writeFileSync(f, L.join("\n"));
  console.log(`${f}  — ${g.length} bundles, ${L.join("\n").length} chars`);
  console.log(`   ${g.join(", ")}`);
}
console.log(`\ntotal: ${groups.reduce((a, g) => a + g.length, 0)} bundles across ${TOTAL} batches`);
