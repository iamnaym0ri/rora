#!/usr/bin/env node
/**
 * Render the re-authoring brief from the data `buildReauthoringBrief.mjs` cached.
 *
 *   node scripts/buildReauthoringBrief.mjs          # collects, caches to /tmp
 *   node scripts/renderReauthoringBrief.mjs         # renders the document
 *
 * Split so the wording can be revised without re-querying, the same way the
 * authoring brief is split from its proposal generator.
 */
import fs from "node:fs";

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=").slice(1).join("=") ?? d;
const IN = arg("in", "/tmp/reauthor-data.json");
const OUT = arg("out", "../docs/reports/canonical-reauthoring-brief.md");
const { canon, bundles, usageBy, nearBy, evidence } = JSON.parse(fs.readFileSync(IN, "utf8"));

const ORPHANS = ["goth", "grunge", "pink", "scene", "softgirl", "y2k"];
const refinable = canon.filter((c) => bundles[c.seed_key]).map((c) => c.seed_key);
const orphans = canon.filter((c) => !bundles[c.seed_key]).map((c) => c.seed_key);
const totalLabelled = Object.values(usageBy).reduce((a, b) => a + b, 0);

const share = (k) => {
  const n = usageBy[k] ?? 0;
  return `${n} labelled${totalLabelled ? ` (${((n / totalLabelled) * 100).toFixed(1)}% of labelled corpus)` : ""}`;
};

const HEAD = `# Canonical Re-Authoring Brief — the existing 40

**You have already written 60 new aesthetics. This is the other half: the 40
that already exist.**

Read \`canonical-prompt-authoring-brief.md\` first if you have not. Everything it
says about CLIP, the 77-token limit, the six dimensions, and how negatives work
applies here unchanged and is not repeated. **Section 5 of that document — the
three rules for negatives — is the most important thing to carry over.**

What follows is only what is *different* about this job.

---

## Why this exists

The 60 you authored were found by clustering images the vocabulary fails to
serve. They will be dense, researched, and consistent.

The existing 40 were not made that way, and they are not one population:

| | count | provenance | your job |
|---|---|---|---|
| **Group A** | ${refinable.length} | Prompt bundles exist in \`expand_canonicals.py\` (a batch called "Wave 1") | **Refine** |
| **Group B** | ${orphans.length} | **No prompts exist anywhere.** Legacy originals. | **Author from scratch** |

If the 60 land at your quality and these 40 stay as they are, the vocabulary
becomes uneven in a way that shows: half the aesthetics will be sharply defined
and half will be approximate, competing in the same similarity space. The 100
have to be one body of work.

---

# GROUP B — the ${orphans.length} with no definition

**${orphans.join(" · ")}**

These predate the documented expansion. Their vectors exist in the database and
label live content, but **no prompt, no method, and no provenance survives**.
Nobody can say what they were meant to mean.

## Do not trust what they currently label

This is the single most important instruction in this document.

A vector with no documented definition attracts whatever it attracts. The images
these six currently label are **evidence of what an undocumented vector pulls
in — not evidence that the label is correct.** Several of them are among the
most-used labels in the corpus, which makes a wrong definition expensive rather
than harmless.

So: **research has the final say.** For each of the six —

1. **Look at the sample images below.** They are deliberately spread across the
   similarity range rather than taken from the top, because the strongest
   matches look right by construction and tell you nothing. The weak end is
   where you find out whether the label is coherent.
2. **Judge coherence.** Do these images look like one aesthetic? If they look
   like two or three things stapled together, the existing vector is a blend
   and you should define the aesthetic the NAME actually refers to in the
   world — not the average of what it currently catches.
3. **Research the name properly.** \`softgirl\`, \`y2k\`, \`scene\`, \`goth\`,
   \`grunge\` and \`pink\` all have real, documented histories, communities and
   visual canons. Several have shifted meaningfully in the last few years —
   \`y2k\` as revived on TikTok is not \`y2k\` as lived in 2001, and you should
   decide which one this platform means.
4. **Then write the bundle**, to the same standard as your 60.

A **mean pairwise similarity** is given for each: how alike the images it
currently labels are to each other. Higher means the label is catching one
coherent thing; lower means it is catching several. Use it as a hint about how
much to trust the current labelling, not as a verdict.

`;

const groupB = ORPHANS.filter((k) => evidence[k]).map((k) => {
  const e = evidence[k];
  const L = [];
  L.push(`## ${k}`);
  L.push("");
  L.push(`- **currently**: ${share(k)}`);
  L.push(`- **internal coherence**: mean pairwise similarity ${e.coherence ?? "n/a"} across ${e.compared} comparisons`);
  L.push(`- **nearest canonicals**: ${nearBy[k] || "none measured"}`);
  L.push("");
  L.push(`**Sample of what it labels now** (spread across the match range, strongest first):`);
  L.push("");
  for (const img of e.images) L.push(`- \`sim ${img.sim ?? "—"}\` ${img.img}`);
  L.push("");
  L.push("```python");
  L.push("{");
  L.push(`    "seed_key": "${k}",`);
  L.push(`    "title": "",  # research the established name; keep seed_key as-is so existing labels survive`);
  L.push('    "positive": [');
  for (const d of ["outfit", "setting / interior", "palette & light", "objects", "beauty / grooming", "cultural reference"]) {
    L.push(`        "",  # ${d}`);
  }
  L.push("    ],");
  L.push('    "negative": [');
  const n = (nearBy[k] || "").split(",").map((s) => s.trim().split(" ")[0]).filter(Boolean);
  L.push(`        "",  # describe ${n[0] || "nearest confusion"} AFFIRMATIVELY — only the surface it has that this does not`);
  L.push(`        "",  # describe ${n[1] || "second confusion"} AFFIRMATIVELY — same rule`);
  L.push("    ],");
  L.push('    "tags": [],');
  L.push("},");
  L.push("```");
  L.push("");
  return L.join("\n");
}).join("\n");

const shortBundlesEarly = refinable.filter((k) => bundles[k].positive.length < 6);
const GROUP_A_HEAD = `
---

# GROUP A — the ${refinable.length} to refine

These have working bundles. **The failure mode here is the opposite of Group B:
not vagueness, but drift.**

A refined \`alt\` that no longer labels the images \`alt\` currently labels has
been broken, not improved. Every one of these is carrying live content, and the
share is given per entry so you can see which ones move the most ground.

## What refinement means

For each bundle below:

1. **Audit the six dimensions.** Wave 1 bundles were written to a looser
   standard. Some double up — two outfit prompts and no objects; a palette
   prompt that is really a mood prompt. Every bundle must end with exactly one
   prompt per dimension, in the documented order.

   **${shortBundlesEarly.length} of them are measurably short a dimension** — they carry only five
   positives. These are flagged inline and listed here so you can plan for
   them:

   \`\`\`
   ${shortBundlesEarly.join(", ")}
   \`\`\`

   For these, work out which dimension is absent and write it. Note that a
   five-prompt centroid is not merely less detailed — each prompt carries one
   *fifth* of the weight instead of one sixth, so whatever is there is
   over-represented relative to every other aesthetic in the space.
2. **Research the aesthetic as it is NOW.** Several of these moved after Wave 1
   was written — \`mob_wife\` and \`clean_girl\` are recent and fast-moving,
   \`coquette\` and \`balletcore\` have both broadened. If the bundle describes a
   2023 reading of a 2026 aesthetic, update it.
3. **Tighten.** Check every prompt against the 77-token limit. Replace
   abstraction with photographable detail. Cut anything that is not visual.
4. **Rewrite the negatives against the NEW neighbourhood.** This is the part
   most likely to need real work — see below.
5. **Preserve the \`seed_key\`.** It is a foreign key in live data. Titles and
   tags may change; keys may not.

## The negatives need the most attention

Every existing negative was written against a **40-aesthetic** space. Your 60
new ones roughly double the density. Pairs that sat comfortably apart at 40 will
cross the 0.45 confusion threshold simply because the neighbourhood got crowded,
and Wave 1's negatives were never tested against neighbours that did not exist
yet.

Each entry lists its **measured nearest canonicals with actual cosine
similarities** — that is the real, current geometry. Where you can already see a
new aesthetic of yours landing near one of these, write the negative against
*that* too.

## Say what you changed

For each of the ${refinable.length}, give a one-line changelog: what you replaced and why.
A bundle you judge already correct should be returned unchanged with "no change
needed" — that is a valid and useful answer, and more honest than a cosmetic
rewrite.

`;

// Measured, not asserted: several Wave 1 bundles are short a dimension, and
// naming which ones turns "audit the six dimensions" from a chore into a list.
const shortBundles = refinable.filter((k) => bundles[k].positive.length < 6);

const groupA = refinable.map((k) => {
  const b = bundles[k];
  const L = [];
  L.push(`## ${k} — ${b.title}`);
  L.push("");
  L.push(`- **currently**: ${share(k)}`);
  L.push(`- **nearest canonicals**: ${nearBy[k] || "none measured"}`);
  L.push(`- **existing tags**: ${b.tags.join(", ")}`);
  if (b.positive.length !== 6) {
    L.push(`- **⚠ has ${b.positive.length} positives, not 6** — a dimension is missing. Work out which and write it.`);
  }
  L.push("");
  L.push("**Current bundle:**");
  L.push("");
  L.push("```python");
  L.push('    "positive": [');
  for (const p of b.positive) L.push(`        "${p}",`);
  L.push("    ],");
  L.push('    "negative": [');
  for (const p of b.negative) L.push(`        "${p}",`);
  L.push("    ],");
  L.push("```");
  L.push("");
  return L.join("\n");
}).join("\n");

const TAIL = `
---

# DELIVERY

Return **all 40** as one Python list, same format as your 60, ready to paste into
\`NEW_AESTHETICS\`:

\`\`\`python
{
    "seed_key": "...",      # UNCHANGED from the input — it is a live foreign key
    "title": "...",
    "positive": [ "", "", "", "", "", "" ],   # 6, one per dimension, in order
    "negative": [ "", "" ],                    # 2, affirmative, overlap-only
    "tags": [ ... ],                           # 8-10 lowercase
},
\`\`\`

Plus two short notes:

1. **Group B rationale** — for each of the ${orphans.length}, what your research concluded the
   aesthetic actually is, and whether the current labelling looked coherent or
   like a blend. If you concluded a name means something different from what it
   currently attracts, say so plainly: that is a finding, and it explains the
   relabelling that will follow.
2. **Group A changelog** — one line per bundle. "No change needed" is a valid
   entry.

## Checklist

- [ ] All ${canon.length} returned; every \`seed_key\` byte-identical to its input.
- [ ] Exactly 6 positives per bundle, one per dimension, in order.
- [ ] Every prompt under ~55 words.
- [ ] Exactly 2 negatives, affirmative, naming only the overlap surface.
- [ ] Negatives written against the CURRENT neighbourhood, including your 60.
- [ ] No abstraction, no emotion-as-concept, nothing unphotographable.
- [ ] Group B: research conclusion recorded per aesthetic.
- [ ] Group A: changelog line per bundle.

## What happens next

Your 60 and these 40 are combined into one 100-bundle payload for
\`aestheticBuilder/expand_canonicals.py\`. It encodes all of them, computes the
full **4,950-pair** similarity matrix, applies negative correction wherever a
pair exceeds 0.45, escalates past 0.55, and reports whatever still collides.

Then the whole corpus is reclassified against the new vocabulary, with a
stability gate: any canonical that relabels a large share of its own existing
content gets reviewed before it ships. Group B is expected to move content —
that is the point. Group A moving a lot would mean a refinement went too far.
`;

fs.writeFileSync(OUT, HEAD + groupB + GROUP_A_HEAD + groupA + TAIL);
console.log(`wrote ${OUT} — ${(HEAD + groupB + GROUP_A_HEAD + groupA + TAIL).length} chars`);
console.log(`  Group B (author):  ${orphans.length}`);
console.log(`  Group A (refine):  ${refinable.length}`);
