#!/usr/bin/env node
/**
 * Render the GROUP A half of the re-authoring brief — the 34 existing bundles
 * that need refinement — with no database dependency.
 *
 *   node scripts/renderGroupABrief.mjs
 *
 * ─── Why this is separate ───────────────────────────────────────────────────
 *
 * The full re-authoring brief needs two things from Postgres: sample images for
 * the six aesthetics that have no prompts (Group B), and measured
 * canonical-to-canonical cosine similarities so each bundle's negatives can be
 * aimed at its real neighbours.
 *
 * Group A needs neither. Its bundles live in `aestheticBuilder/expand_canonicals.py`,
 * and the confusions Wave 1 itself declared are recoverable from the negative
 * prompts it already wrote. So this half ships while the database is away, and
 * the measured neighbour list is folded in as an amendment when it returns.
 *
 * What is NOT substituted: the measured list is evidence of the CURRENT
 * geometry and the declared list is evidence of a 2023 author's intent. They
 * are different things and the document says so rather than passing one off as
 * the other.
 */
import fs from "node:fs";

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=").slice(1).join("=") ?? d;
const PY = arg("py", "../aestheticBuilder/expand_canonicals.py");
const OUT = arg("out", "../docs/reports/canonical-reauthoring-brief-groupA.md");

const ORPHANS = ["goth", "grunge", "pink", "scene", "softgirl", "y2k"];

// ── Parse the existing bundles ─────────────────────────────────────────────
const src = fs.readFileSync(PY, "utf8");
const re = /\{\s*"seed_key":\s*"([a-z_]+)",\s*"title":\s*"([^"]*)",\s*"positive":\s*\[([\s\S]*?)\],\s*"negative":\s*\[([\s\S]*?)\],\s*"tags":\s*\[([\s\S]*?)\],?\s*\}/g;
const strs = (b) => [...b.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
const bundles = {};
let m;
while ((m = re.exec(src)) !== null) {
  bundles[m[1]] = { key: m[1], title: m[2], positive: strs(m[3]), negative: strs(m[4]), tags: strs(m[5]) };
}
const keys = Object.keys(bundles).sort();
const ALL_CANON = [...keys, ...ORPHANS].sort();

// Which aesthetics does a bundle's own negatives already push against? Recovered
// by looking for canonical names inside the negative prose — this is what the
// Wave 1 author believed the confusions were.
//
// Two traps, both measured against the real corpus rather than guessed at:
//
//   1. Some keys are ordinary English. "blush pink", "pastel pink" and "pink and
//      teal gradients" are colours, not references to the `pink` aesthetic. So a
//      key on the AMBIGUOUS list only counts when it is used as a NAME — trailed
//      by a word like "aesthetic"/"fashion"/"girl", or opening the clause.
//
//   2. Short keys nest inside long ones: `goth` matches inside "pastel goth",
//      which is `pastel_goth`. Longest key wins, and the characters it consumed
//      are removed before the shorter keys are tested.
//
// Without these, 6 of 22 matches were wrong in the direction that matters most —
// a bogus neighbour sends the author to write a negative against the wrong
// aesthetic, which is worse than listing none.
const AMBIGUOUS = new Set(["pink", "scene", "coastal", "indie", "preppy"]);
const NAMED_AS = "(?:aesthetic|fashion|style|outfit|girl|core|look|vibe|energy|palette|room|interior)";

function declaredConfusions(b) {
  let hay = " " + b.negative.join(" || ").toLowerCase() + " ";
  const hits = [];
  // Longest first, so `pastel_goth` claims "pastel goth" before `goth` sees it.
  const ordered = ALL_CANON.filter((k) => k !== b.key).sort((x, y) => y.length - x.length);
  for (const k of ordered) {
    const word = k.replace(/_/g, "[ _]");
    const plain = new RegExp(`\\b${word}\\b`);
    if (!plain.test(hay)) continue;
    if (AMBIGUOUS.has(k)) {
      const asName = new RegExp(`\\b${word}\\b\\s+${NAMED_AS}\\b`).test(hay)
                  || new RegExp(`(?:^|\\|\\|)\\s*${word}\\b`).test(hay);
      if (!asName) continue;
    }
    hits.push(k);
    hay = hay.replace(new RegExp(`\\b${word}\\b`, "g"), " ");
  }
  return hits.sort();
}

const shortOnes = keys.filter((k) => bundles[k].positive.length < 6);
const words = (s) => s.trim().split(/\s+/).length;
const longOnes = keys.filter((k) => bundles[k].positive.some((p) => words(p) > 55));

const HEAD = `# Canonical Re-Authoring Brief — Group A (the ${keys.length} to refine)

**You have already written the 60 new aesthetics. This is the other half of the
vocabulary: the ones that already exist.**

Read \`canonical-prompt-authoring-brief.md\` first if you have not. Everything it
says about CLIP, the 77-token limit, the six dimensions, and how negatives work
applies here unchanged and is not repeated. **Its Section 5 — the three rules for
negatives — is the most important thing to carry over.**

What follows is only what is *different* about this job.

---

## Why this exists

The 60 you authored were found by clustering images the vocabulary fails to
serve. They are dense, researched, and consistent.

The existing 40 were not made that way. ${keys.length} of them come from a single earlier
batch ("Wave 1") written to a looser standard; the other 6 have no recorded
prompts at all and are handled in a separate document.

If your 60 land at your quality and these ${keys.length} stay as they are, the vocabulary
becomes uneven in a way that shows: half the aesthetics sharply defined, half
approximate, competing in the same similarity space. The 100 have to be one body
of work.

## The failure mode here is DRIFT, not vagueness

Every one of these is carrying live content right now. A refined \`alt\` that no
longer labels the images \`alt\` currently labels has been **broken, not
improved**.

That constraint does not exist for your 60 and it is the whole difficulty of
this job. Refine toward precision, not toward a different aesthetic.

## What refinement means

1. **Fix the dimension coverage.** Every bundle must end with exactly one prompt
   per dimension, in the documented order: outfit → setting → palette & light →
   objects → beauty → cultural reference. Wave 1 was inconsistent about this.

   **${shortOnes.length} bundles are measurably short a dimension** — they carry only five
   positives:

   \`\`\`
   ${shortOnes.join(", ")}
   \`\`\`

   These are flagged inline. Work out which dimension is absent and write it.
   Note that a five-prompt centroid is not merely less detailed: each prompt
   carries one **fifth** of the weight instead of one sixth, so whatever is
   present is over-represented relative to every other aesthetic in the space.

2. **Research the aesthetic as it is NOW.** Several moved after Wave 1 was
   written — \`mob_wife\` and \`clean_girl\` are recent and fast-moving,
   \`coquette\` and \`balletcore\` have both broadened. If a bundle describes a
   2023 reading of a 2026 aesthetic, update it.

3. **Tighten.** Replace abstraction with photographable detail. Cut anything not
   visual. ${longOnes.length === 0
    ? "Every existing prompt is already inside the ~55-word limit, so length is not the problem here — density is."
    : `These exceed the ~55-word limit and must be cut: ${longOnes.join(", ")}.`}

4. **Rewrite the negatives.** See below — this is where most of the real work is.

5. **Preserve the \`seed_key\`.** It is a live foreign key. Titles and tags may
   change; keys may not.

## The negatives need the most attention

Every existing negative was written against a **40-aesthetic** space. Your 60 new
ones roughly double the density. Pairs that sat comfortably apart at 40 will
cross the 0.45 confusion threshold simply because the neighbourhood got crowded,
and Wave 1's negatives were never tested against neighbours that did not exist
yet.

Each entry below lists the **confusions Wave 1 itself declared** — recovered from
the negative prompts it wrote. Treat that as evidence of *intent*, not of current
geometry: it tells you what the original author was worried about, which may no
longer be what matters.

> **Amendment pending.** The measured canonical-to-canonical cosine similarities
> — the real, current geometry — were unavailable when this document was
> generated (the database was unreachable). They will be supplied as an
> amendment. Where a bundle's declared confusions look stale to you, say so and
> write against what your research and your own 60 tell you instead.

For each bundle, ask the question that governs every negative: **what does the
neighbour have that this one genuinely does not?** That, and only that, goes in.
Never the shared ground.

## Say what you changed

Give a one-line changelog per bundle: what you replaced and why. A bundle you
judge already correct should be returned unchanged with **"no change needed"** —
that is a valid and useful answer, and more honest than a cosmetic rewrite.

## Output format

One Python list, same shape as your 60, ready for \`NEW_AESTHETICS\`:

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

# THE ${keys.length} BUNDLES

`;

const body = keys.map((k) => {
  const b = bundles[k];
  const dc = declaredConfusions(b);
  const L = [];
  L.push(`## \`${k}\` — ${b.title}`);
  L.push("");
  if (b.positive.length !== 6) {
    L.push(`- **⚠ ${b.positive.length} positives, not 6.** A dimension is missing — work out which and write it.`);
  }
  L.push(`- **confusions Wave 1 declared**: ${dc.length ? dc.join(", ") : "none identifiable from its negatives"}`);
  L.push(`- **existing tags**: ${b.tags.join(", ")}`);
  L.push("");
  L.push("**Current bundle:**");
  L.push("");
  L.push("```python");
  L.push('"positive": [');
  b.positive.forEach((p, i) => {
    const dim = ["outfit", "setting", "palette & light", "objects", "beauty", "cultural reference"][i] ?? "?";
    L.push(`    "${p}",  # ${i + 1} — reads as: ${dim}?`);
  });
  L.push("],");
  L.push('"negative": [');
  for (const p of b.negative) L.push(`    "${p}",`);
  L.push("],");
  L.push("```");
  L.push("");
  return L.join("\n");
}).join("\n");

const TAIL = `---

## Before you send

- [ ] All ${keys.length} returned; every \`seed_key\` byte-identical to its input.
- [ ] Exactly 6 positives per bundle, one per dimension, in order — including the
      ${shortOnes.length} that arrived with five.
- [ ] Every prompt under ~55 words.
- [ ] Exactly 2 negatives, affirmative, overlap-only, no negation words.
- [ ] 8–10 lowercase tags.
- [ ] Nothing unphotographable anywhere.
- [ ] One changelog line per bundle; "no change needed" is valid.

If the response would be too long to transmit, **split it into batches yourself**
and end each with which bundles it contained and which remain. A named gap is
recoverable; a truncated list silently corrupts the payload.

## What happens next

Your 60, these ${keys.length}, and the 6 undefined ones are combined into one 100-bundle
payload for \`aestheticBuilder/expand_canonicals.py\`. It encodes all of them,
computes the full **4,950-pair** similarity matrix, applies negative correction
wherever a pair exceeds 0.45, escalates past 0.55, and reports whatever still
collides.

Then the corpus is reclassified, with a stability gate: any canonical that
relabels a large share of its own existing content is reviewed before it ships.
Group A moving a lot would mean a refinement went too far — which is the failure
this brief exists to prevent.
`;

fs.writeFileSync(OUT, HEAD + body + TAIL);
console.log(`wrote ${OUT} — ${(HEAD + body + TAIL).length} chars`);
console.log(`  bundles: ${keys.length}`);
console.log(`  short a dimension: ${shortOnes.length} (${shortOnes.join(", ")})`);
console.log(`  over 55 words: ${longOnes.length || "none"}`);
