#!/usr/bin/env node
/**
 * Build the batched GROUP A re-authoring brief — the 34 existing bundles that
 * have prompts but were written to a looser standard than Fable's 61.
 *
 *   node scripts/buildGroupABatches.mjs
 *
 * ─── Two design decisions worth knowing ────────────────────────────────────
 *
 * 1. BATCHED AT 11-12. The 61-dict delivery failed to transmit as one payload
 *    and only succeeded when split into five. Group A's output is the same shape
 *    per bundle, so it is split on the size that is now proven to survive.
 *
 * 2. BATCHED BY CONFUSABILITY, NOT ALPHABET. Two aesthetics that collide need
 *    their negatives written against each other, which an author can only do
 *    with both in front of them. `dark_academia` and `light_academia` in
 *    different batches would get two negatives written blind. So batches are
 *    formed by greedy clustering over old-to-old lexical proximity.
 *
 * The neighbour evidence comes from /tmp/collide.json — a TF-IDF proxy, NOT a
 * CLIP measurement, and the document says so where it is used. It generates
 * candidates worth writing against; it does not assert a similarity value.
 */
import fs from "node:fs";

const OUT_DIR = "../docs/reports/groupA";
const COLLIDE = JSON.parse(fs.readFileSync("/tmp/collide.json", "utf8"));
const BATCHES = 3;

// ── the existing 34 ────────────────────────────────────────────────────────
const src = fs.readFileSync("../aestheticBuilder/expand_canonicals.py", "utf8");
const rx = /\{\s*"seed_key":\s*"([a-z_]+)",\s*"title":\s*"([^"]*)",\s*"positive":\s*\[([\s\S]*?)\],\s*"negative":\s*\[([\s\S]*?)\],\s*"tags":\s*\[([\s\S]*?)\],?\s*\}/g;
const S = (b) => [...b.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
const OLD = {};
for (let m; (m = rx.exec(src)) !== null; )
  OLD[m[1]] = { key: m[1], title: m[2], positive: S(m[3]), negative: S(m[4]), tags: S(m[5]) };

// ── the 61 new, for the "what you are now competing with" table ────────────
const results = fs.readFileSync("../docs/reports/fable-rerun/batchResults.md", "utf8");
const NEWKEYS = [...results.matchAll(/"seed_key":\s*"([a-z_]+)"/g)].map((m) => m[1]);
const NEWTITLE = {};
for (const m of results.matchAll(/"seed_key":\s*"([a-z_]+)",\s*"title":\s*"([^"]*)"/g)) NEWTITLE[m[1]] = m[2];

const ORPHANS = ["goth", "grunge", "pink", "scene", "softgirl", "y2k"];
const ALL_CANON = [...Object.keys(OLD), ...ORPHANS].sort();

// Confusions Wave 1 itself declared, recovered from its own negatives.
// Ambiguous keys ("pink" the colour) count only when used as a name; longest key
// wins so `goth` does not match inside "pastel goth".
const AMBIGUOUS = new Set(["pink", "scene", "coastal", "indie", "preppy"]);
const NAMED_AS = "(?:aesthetic|fashion|style|outfit|girl|core|look|vibe|energy|palette|room|interior)";
function declared(b) {
  let hay = " " + b.negative.join(" || ").toLowerCase() + " ";
  const hits = [];
  for (const k of ALL_CANON.filter((k) => k !== b.key).sort((x, y) => y.length - x.length)) {
    const w = k.replace(/_/g, "[ _]");
    if (!new RegExp(`\\b${w}\\b`).test(hay)) continue;
    if (AMBIGUOUS.has(k) &&
        !(new RegExp(`\\b${w}\\b\\s+${NAMED_AS}\\b`).test(hay) || new RegExp(`(?:^|\\|\\|)\\s*${w}\\b`).test(hay)))
      continue;
    hits.push(k);
    hay = hay.replace(new RegExp(`\\b${w}\\b`, "g"), " ");
  }
  return hits.sort();
}

// ── cluster into batches by mutual confusability ───────────────────────────
const keys = Object.keys(OLD).sort();
const simTo = (a, b) => (COLLIDE[a]?.old ?? []).find(([, k]) => k === b)?.[0] ?? 0;
const pairSim = (a, b) => Math.max(simTo(a, b), simTo(b, a));
const target = Math.ceil(keys.length / BATCHES);
const left = new Set(keys), groups = [];
while (left.size) {
  // Seed each batch with whichever remaining bundle has the strongest partner,
  // then pull in its nearest neighbours until the batch is full.
  let seed = [...left][0], best = -1;
  for (const k of left) {
    const s = Math.max(0, ...[...left].filter((o) => o !== k).map((o) => pairSim(k, o)));
    if (s > best) { best = s; seed = k; }
  }
  const g = [seed]; left.delete(seed);
  while (g.length < target && left.size) {
    let pick = null, bs = -1;
    for (const c of left) {
      const s = Math.max(...g.map((m) => pairSim(m, c)));
      if (s > bs) { bs = s; pick = c; }
    }
    g.push(pick); left.delete(pick);
  }
  groups.push(g.sort());
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const words = (s) => s.trim().split(/\s+/).length;

const PREAMBLE = (n, total, list) => `# Rora canonical re-authoring — Group A, batch ${n} of ${total}

**Refine ${list.length} existing aesthetics. Return ${list.length} Python dicts. Only these ${list.length}.**

## What this is

You have already authored 61 new aesthetic bundles for Rora. They passed
verification: correct dimension order, every prompt inside the token budget, all
negatives affirmative and aimed at a measured neighbour, no collisions with the
existing vocabulary. That work is done and is not revisited here.

This is the other half of the same vocabulary. Rora's canonical set is going from
40 to 100. Your 61 are the new ones. The existing 40 split into:

- **34 bundles that have prompts** — written much earlier, to a looser standard.
  **These are your job now.**
- **6 that have no prompts at all** (\`goth\`, \`grunge\`, \`pink\`, \`scene\`,
  \`softgirl\`, \`y2k\`) — handled separately, later.

Everything in the original authoring brief about CLIP, the 77-token limit, the six
dimensions, and how negative correction works applies here unchanged. The short
version is repeated below so this document stands alone.

## Why they need refining

The existing 34 were not built the way your 61 were. They were not clustered from
real unlabelled content, not researched per-aesthetic, and not written against a
measured neighbour list. They are approximate where yours are dense.

If your 61 ship at your standard and these 34 stay as they are, the vocabulary is
half sharp and half vague — and both halves compete in the same similarity space.
The vague half will lose content it should win and steal content it should not.
**The 100 have to read as one body of work.**

## The constraint that makes this harder than the 61

**Every one of these is labelling live content right now.**

Your 61 were written into empty space — nothing depended on them yet. These 34
already own images. A refined \`alt\` that no longer labels the images \`alt\`
currently labels has been **broken, not improved**.

So the failure mode here is **drift**, not vagueness. Refine toward precision
*within the aesthetic's existing identity*. If your research says the current
prompts describe the wrong thing entirely, say so in the changelog rather than
silently redefining it — that is a decision for the humans, not a refinement.

## What refinement means

1. **Fix dimension coverage.** Exactly one prompt per dimension, in order:
   outfit → setting → palette & light → objects → beauty → cultural reference.
   Wave 1 was inconsistent. Bundles carrying only five are flagged inline; work
   out which dimension is absent and write it. A five-prompt centroid is not just
   less detailed — each prompt carries one **fifth** of the weight instead of one
   sixth, so whatever is present is over-represented against every other
   aesthetic in the space.

2. **Research the aesthetic as it is now.** Several have moved since these were
   written. \`mob_wife\` and \`clean_girl\` are recent and fast-moving;
   \`coquette\` and \`balletcore\` have both broadened. A 2023 reading of a 2026
   aesthetic is a real defect.

3. **Stop the prompts naming themselves.** This is the largest measured defect in
   Wave 1 and the sharpest difference between the two halves of the vocabulary:

   | | prompts opening with their own aesthetic name |
   |---|---|
   | **your 61** | 5 of 366 — **1%** |
   | **these 34** | 100 of 194 — **51%** |

   Wave 1 writes \`"dark academia outfit with brown tweed blazer, cream turtleneck,
   plaid wool skirt..."\`. You write \`"brown tweed blazer, cream turtleneck, plaid
   wool skirt..."\`. The garments are the same; the first two words are the defect.

   **Why it actively costs accuracy, not just style.** These text centroids are
   compared against **image** embeddings. A photograph of a tweed blazer in a
   library contains no words — nothing in it corresponds to the token sequence
   "dark academia". Spending the opening tokens on the label anchors the vector
   toward the *text concept* of the aesthetic and away from the *visual evidence*
   it has to match. It is dead weight in the one place the budget is tightest, and
   it does it six times over in the bundles listed below.

   Each entry states how many of its prompts do this. Strip the label; spend the
   recovered room on what is actually photographable.

4. **Tighten.** Every existing prompt is already inside the length limit, so
   length is not the problem — **density is**. Replace abstraction with detail you
   could point a camera at.

5. **Rewrite the negatives.** This is where most of the real work is — see below.

5. **Preserve the \`seed_key\` exactly.** It is a live foreign key. Titles and
   tags may change; keys may not.

## The negatives are the main event

Every existing negative was written against a **40-aesthetic** space. You have
just added 61. Pairs that sat comfortably apart at 40 now have new neighbours
sitting between them, and Wave 1's negatives were written against aesthetics that
**did not exist yet**.

Each entry below gives you three things:

- **Wave 1's declared confusions** — recovered from the negatives it wrote. This
  is evidence of what the original author was *worried about*, not of current
  geometry. Treat it as history. It is often stale.
- **New-vocabulary neighbours** — which of *your own 61* share the most
  distinctive vocabulary with this bundle. **This is a lexical proxy, not a CLIP
  measurement** (rare shared terms weighted up, common ones down). It generates
  candidates worth checking; it does not assert a similarity value. Your own
  knowledge of what you wrote outranks it.
- **Existing neighbours** — the nearest other bundles inside the old 40.

The rule for a negative is unchanged and is the whole craft: **name only what the
neighbour has that this one does not.** Never the shared ground. For
\`dark_academia\` against \`goth\`: name lace, eyeliner, chains, nightclub — never
"dark moody interiors", which dark academia legitimately owns.

Two negatives, both **affirmative descriptions of a neighbouring aesthetic**. Zero
use of *not / no / avoid / without*, and no disguised negation either — no "rather
than", "instead of", "unlike". CLIP has no reliable representation of negation:
\`"not goth"\` embeds *near* \`"goth"\`.

### The mechanism, so the constraints make sense

Your six positives are encoded and **averaged** into one 512-d centroid, then
L2-normalised. They are not six alternative matches — a prompt that wanders drags
the centroid by one sixth, and nothing ignores a weak prompt.

Your two negatives are averaged into a second centroid and **subtracted**:
\`corrected = positive − 0.3 × negative\`, renormalised. Applied **only** when a
pair exceeds cosine 0.45, escalating to 0.4 past 0.55. Negatives are insurance:
free when unused, decisive when needed.

## Say what you changed

One changelog line per bundle: what you replaced and why. A bundle you judge
already correct comes back **unchanged** with \`# no change needed\` — that is a
valid, useful answer and more honest than a cosmetic rewrite. Do not manufacture
changes to look thorough.

## Output format

\`\`\`python
{
    "seed_key": "...",      # UNCHANGED from the input
    "title": "...",
    "positive": ["", "", "", "", "", ""],   # 6, one per dimension, in order
    "negative": ["", ""],                    # 2, affirmative, overlap-only
    "tags": [...],                           # 8-10 lowercase
},  # changelog: one line
\`\`\`

---

`;

const TAIL = (n, total, list) => {
  const L = ["---", "", "## Before you send", "",
    `- [ ] Exactly ${list.length} dicts; every \`seed_key\` byte-identical to its input.`,
    "- [ ] 6 positives each, one per dimension, in order — including any that arrived with five.",
    "- [ ] Every prompt under ~55 words; density improved, not length.",
    "- [ ] No prompt opens by naming its own aesthetic.",
    "- [ ] 2 negatives each: affirmative, overlap-only, no negation and no disguised negation.",
    "- [ ] 8–10 lowercase tags.", "- [ ] Nothing unphotographable anywhere.",
    "- [ ] One changelog line per bundle; `# no change needed` is valid.",
    "- [ ] No bundle redefined into a different aesthetic — drift is the failure mode.", ""];
  L.push("## When you are done", "");
  if (n < total) {
    L.push("End your response with exactly this line, on its own:", "", "```",
      `Group A batch ${n} of ${total} complete — ready for batch ${n + 1}.`, "```", "",
      "Say it only after the full list is written. If you had to omit any bundle, name it",
      "on the line above instead, so the gap is visible rather than inferred.");
  } else {
    L.push("End your response with exactly this line, on its own:", "", "```",
      `Group A batch ${total} of ${total} complete — all 34 bundles refined.`, "```", "",
      "Then the 61 new, these 34, and the 6 undefined ones become one 100-bundle payload:",
      "all encoded, the full **4,950-pair** similarity matrix computed, negative correction",
      "applied wherever a pair exceeds 0.45, and the corpus reclassified against the result.");
  }
  return L.join("\n") + "\n";
};

let idx = 0;
for (const g of groups) {
  idx++;
  const L = [PREAMBLE(idx, groups.length, g)];
  L.push(`## The ${g.length} bundles for this batch`, "");
  for (const k of g) {
    const b = OLD[k], c = COLLIDE[k] ?? { new: [], old: [] };
    L.push(`### \`${k}\` — ${b.title}`, "");
    if (b.positive.length !== 6)
      L.push(`- **⚠ ${b.positive.length} positives, not 6.** A dimension is missing — identify it and write it.`);
    const selfNamed = b.positive.filter((p) => new RegExp(`^${k.replace(/_/g, "[ _]")}\\b`, "i").test(p)).length;
    if (selfNamed)
      L.push(`- **⚠ ${selfNamed} of ${b.positive.length} prompts open by naming this aesthetic** — strip the label, keep the detail.`);
    const d = declared(b);
    L.push(`- **Wave 1 declared** (history, often stale): ${d.length ? d.join(", ") : "nothing identifiable"}`);
    L.push(`- **new-vocabulary neighbours** (lexical proxy — candidates, not measurements): ${c.new.map(([s, n]) => `${n} ${s}`).join(", ")}`);
    L.push(`- **nearest in the old 40**: ${c.old.map(([s, n]) => `${n} ${s}`).join(", ")}`);
    L.push(`- **existing tags**: ${b.tags.join(", ")}`, "", "**Current bundle:**", "", "```python");
    L.push('"positive": [');
    b.positive.forEach((p, i) => {
      const dim = ["outfit", "setting", "palette & light", "objects", "beauty", "cultural reference"][i] ?? "?";
      L.push(`    "${p}",  # ${i + 1} — ${dim}${words(p) < 12 ? "  ⚠ thin" : ""}`);
    });
    L.push("],", '"negative": [');
    for (const n of b.negative) L.push(`    "${n}",`);
    L.push("],", "```", "");
  }
  L.push("---", "", "## The 61 you already wrote", "",
    "For reference, so you can aim negatives at them by name. These are settled and are",
    "not edited here:", "", "```");
  for (let i = 0; i < NEWKEYS.length; i += 3)
    L.push(NEWKEYS.slice(i, i + 3).map((x) => x.padEnd(22)).join("").trimEnd());
  L.push("```", "");
  L.push(TAIL(idx, groups.length, g));
  const f = `${OUT_DIR}/groupA-batch-${idx}-of-${groups.length}.md`;
  fs.writeFileSync(f, L.join("\n"));
  console.log(`${f}  — ${g.length} bundles, ${L.join("\n").length} chars`);
  console.log(`   ${g.join(", ")}`);
}
