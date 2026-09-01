#!/usr/bin/env node
/**
 * Synthesize the master 101-aesthetic canonical payload.
 *
 *   node scripts/synthesizeCanonical101.mjs            # validate + report
 *   node scripts/synthesizeCanonical101.mjs --emit     # also write the master module
 *
 * Merges the three delivered halves into one payload for the reclassification:
 *
 *   docs/reports/fable-rerun/batchResults.md    61 new aesthetics
 *   docs/reports/groupA/groupA-results.md       34 rebuilt originals
 *   docs/reports/groupB/groupB-results.md        6 rebuilt originals  <- last to arrive
 *
 * Runs before Group B exists: it reports what is present, validates it, and names
 * what is still outstanding rather than failing. Only --emit requires all 101.
 */
import fs from "node:fs";

const ROOT = "/home/iamnaym0ri/projects/rora";
const EMIT = process.argv.includes("--emit");
const SOURCES = [
  { name: "the 61 new",      file: `${ROOT}/docs/reports/fable-rerun/batchResults.md`, expect: 61 },
  { name: "Group A rebuilt", file: `${ROOT}/docs/reports/groupA/groupA-results.md`,    expect: 34 },
  { name: "Group B rebuilt", file: `${ROOT}/docs/reports/groupB/groupB-results.md`,    expect: 5  },
];

/**
 * RETIRED — seeds deliberately dropped during authoring, with the reasoning on
 * record. Tracked explicitly so a missing bundle is never mistaken for a
 * truncated delivery: the expected total is derived from this list, not assumed.
 *
 * `pink` was retired in the Group B pass. It kept 0 of the 12 images nearest its
 * own vector, and those images resolved to dreamcore, weirdcore, cybercore and
 * alt — none pink-adjacent — which is the signature of a bare colour word rather
 * than an aesthetic. Every genuine pink cluster is already held by a sharp
 * bundle: barbiecore, coquette, softgirl, pastel_goth, rose_baroque. No bundle
 * cedes territory to pink in its negatives, so retiring it breaks no boundary.
 */
const RETIRED = { pink: "bare colour word; territory already held by barbiecore, coquette, softgirl, pastel_goth, rose_baroque" };
const TARGET = 101 - Object.keys(RETIRED).length;

/**
 * Pull every Python dict literal out of a markdown file.
 *
 * Bracket-counting rather than regex: a regex cannot balance brackets, and the
 * prompts contain commas, apostrophes and (in cultural-reference lines) quoted
 * titles. String literals are skipped wholesale so a bracket inside a prompt
 * cannot terminate the scan early.
 */
function extractBundles(raw) {
  const out = [];
  for (const m of raw.matchAll(/\{\s*"seed_key"/g)) {
    let depth = 0, j = m.index, end = -1;
    while (j < raw.length) {
      const ch = raw[j];
      if (ch === '"') { j++; while (j < raw.length && (raw[j] !== '"' || raw[j - 1] === "\\")) j++; }
      else if (ch === "{") depth++;
      else if (ch === "}") { depth--; if (depth === 0) { end = j; break; } }
      j++;
    }
    if (end < 0) continue;
    const body = raw.slice(m.index, end + 1);
    const field = (n) => {
      const r = new RegExp(`"${n}"\\s*:\\s*\\[([\\s\\S]*?)\\]\\s*,`);
      const mm = body.match(r);
      return mm ? [...mm[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]) : null;
    };
    const scalar = (n) => (body.match(new RegExp(`"${n}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`)) ?? [])[1];
    const note = (raw.slice(end + 1, end + 400).match(/#\s*(?:rebuild note|research note|changelog)\s*:\s*([^\n]*)/) ?? [])[1];
    out.push({
      seed_key: scalar("seed_key"), title: scalar("title"),
      positive: field("positive") ?? [], negative: field("negative") ?? [],
      tags: field("tags") ?? [], note: (note ?? "").trim(),
    });
  }
  // A file may restate a bundle (a batch header echoed, a correction appended).
  // Last occurrence wins — a later restatement is a revision, not a duplicate.
  const byKey = new Map();
  for (const b of out) byKey.set(b.seed_key, b);
  return [...byKey.values()];
}

const NEG = /\b(not|no|avoid|without|never|non|lacking|absent)\b|\b(rather than|instead of|unlike|free of|as opposed to|devoid|sans|stripped of)\b/i;
const ABSTRACT = /\b(feeling|emotion|mood of|sense of|energy of|essence|vibe|aura|spirit of|timeless|effortless|curated|iconic|authentic|empower\w+)\b/i;

/**
 * Two severities, because they have different consequences.
 *
 *   BLOCKING  — structural. Wrong prompt counts, negation inside a negative,
 *               missing fields. These corrupt the centroid maths or the negative
 *               correction, so the emit refuses.
 *   ADVISORY  — stylistic. Self-naming, abstraction. Worth surfacing, but the
 *               payload still computes correctly, and these arrive inside work
 *               already delivered and signed off.
 *
 * Dimension 6 is EXEMPT from the self-naming rule. The specification encourages
 * named proper nouns there, and an aesthetic's own name is frequently the correct
 * cultural reference: "Southern Gothic literature of Flannery O'Connor" names a
 * real literary genre. The defect the rule targets is a bundle opening with its
 * own label as filler ("mall goth outfit with..."), which wastes the tokens that
 * matter most against an image that contains no words.
 */
function validate(b) {
  const k = b.seed_key, block = [], advise = [];
  if (!k) return { block: [["(unknown)", "seed_key", "missing"]], advise: [] };
  if (!b.title) block.push([k, "title", "missing"]);
  if (b.positive.length !== 6) block.push([k, "positives", `${b.positive.length} not 6`]);
  if (b.negative.length !== 2) block.push([k, "negatives", `${b.negative.length} not 2`]);
  if (b.tags.length < 8 || b.tags.length > 10) block.push([k, "tags", `${b.tags.length} not 8-10`]);
  const badCase = b.tags.filter((t) => t !== t.toLowerCase());
  if (badCase.length) block.push([k, "tag-case", badCase.join(",")]);
  const selfName = new RegExp(`^${k.replace(/_/g, "[ _]")}\\b`, "i");
  b.positive.forEach((p, i) => {
    const w = p.trim().split(/\s+/).length;
    if (w > 55) block.push([k, `pos${i + 1}-length`, `${w} words`]);
    if (i !== 5 && selfName.test(p)) advise.push([k, `pos${i + 1}-selfname`, p.slice(0, 46)]);
    const a = p.match(ABSTRACT);
    if (a) advise.push([k, `pos${i + 1}-abstract`, `"${a[0]}"`]);
  });
  b.negative.forEach((n, i) => {
    const m = n.match(NEG);
    if (m) block.push([k, `neg${i + 1}-NEGATION`, `"${m[0]}"`]);
    if (n.trim().split(/\s+/).length > 55) block.push([k, `neg${i + 1}-length`, "over 55w"]);
  });
  return { block, advise };
}

// ── load ───────────────────────────────────────────────────────────────────
const all = [], seen = new Map();
let blocking = [], advisory = [], missing = [];
console.log("SOURCES\n" + "=".repeat(74));
for (const s of SOURCES) {
  if (!fs.existsSync(s.file)) {
    console.log(`  ${s.name.padEnd(18)} NOT YET DELIVERED  (expected ${s.expect})`);
    missing.push(s); continue;
  }
  const b = extractBundles(fs.readFileSync(s.file, "utf8"));
  const flag = b.length === s.expect ? "ok" : `** expected ${s.expect} **`;
  console.log(`  ${s.name.padEnd(18)} ${String(b.length).padStart(3)} bundles  ${flag}`);
  for (const x of b) {
    if (seen.has(x.seed_key)) blocking.push([x.seed_key, "CROSS-FILE DUPLICATE", `also in ${seen.get(x.seed_key)}`]);
    else { seen.set(x.seed_key, s.name); all.push(x); }
  }
  for (const v of b.map(validate)) { blocking = blocking.concat(v.block); advisory = advisory.concat(v.advise); }
}

// ── report ─────────────────────────────────────────────────────────────────
console.log(`\nTOTAL: ${all.length} of ${TARGET}  (101 authored slots − ${Object.keys(RETIRED).length} retired)\n` + "=".repeat(74));
for (const [k, why] of Object.entries(RETIRED)) console.log(`  RETIRED  ${k} — ${why}`);
const wrongly = Object.keys(RETIRED).filter((k) => seen.has(k));
if (wrongly.length) blocking.push(...wrongly.map((k) => [k, "RETIRED-BUT-PRESENT", "listed as retired yet delivered"]));
console.log(`BLOCKING (refuses emit): ${blocking.length}`);
for (const [k, w, d] of blocking.slice(0, 30)) console.log(`  ${String(k).padEnd(20)} ${w.padEnd(20)} ${d}`);
console.log(`\nADVISORY (emit proceeds): ${advisory.length}`);
for (const [k, w, d] of advisory.slice(0, 30)) console.log(`  ${String(k).padEnd(20)} ${w.padEnd(20)} ${d}`);

if (all.length) {
  const ws = all.flatMap((b) => b.positive.map((p) => p.trim().split(/\s+/).length)).sort((a, b) => a - b);
  const sn = all.reduce((a, b) => a + b.positive.filter((p) => new RegExp(`^${b.seed_key.replace(/_/g, "[ _]")}\\b`, "i").test(p)).length, 0);
  console.log(`\nword counts : min ${ws[0]}  median ${ws[Math.floor(ws.length / 2)]}  max ${ws[ws.length - 1]}  (ceiling ~55)`);
  console.log(`self-naming : ${sn}/${ws.length}`);
  console.log(`rebuild notes present: ${all.filter((b) => b.note).length}/${all.length}`);
}
if (missing.length) console.log(`\nSTILL OUTSTANDING: ${missing.map((m) => `${m.name} (${m.expect})`).join(", ")}`);

// ── emit ───────────────────────────────────────────────────────────────────
if (!EMIT) { console.log(`\n(dry run — pass --emit to write the master module)`); process.exit(blocking.length ? 1 : 0); }
if (all.length !== TARGET) { console.error(`\nREFUSING TO EMIT: have ${all.length} bundles, need ${TARGET}.`); process.exit(1); }
if (blocking.length) { console.error(`\nREFUSING TO EMIT: ${blocking.length} blocking issues.`); process.exit(1); }

const py = [
  '"""',
  `Master canonical payload — all ${all.length} aesthetics.`,
  "",
  "GENERATED by backend-logic/scripts/synthesizeCanonical101.mjs. Do not hand-edit:",
  "regenerate from the three delivered result files instead.",
  "",
  `  61 new            docs/reports/fable-rerun/batchResults.md`,
  `  34 rebuilt        docs/reports/groupA/groupA-results.md`,
  `   5 rebuilt        docs/reports/groupB/groupB-results.md`,
  "",
  `Retired during authoring: ${Object.entries(RETIRED).map(([k, v]) => `${k} (${v})`).join("; ")}.`,
  "",
  "Every bundle carries exactly 6 positives (one per dimension, in the order",
  "outfit / setting / palette+light / objects / beauty / cultural reference), 2",
  "affirmative negatives naming only a neighbour's non-shared overlap surface, and",
  "8-10 lowercase tags.",
  '"""',
  "",
  "NEW_AESTHETICS = [",
];
for (const b of all.sort((x, y) => x.seed_key.localeCompare(y.seed_key))) {
  const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  py.push("    {");
  py.push(`        "seed_key": ${q(b.seed_key)},`);
  py.push(`        "title": ${q(b.title)},`);
  py.push('        "positive": [');
  for (const p of b.positive) py.push(`            ${q(p)},`);
  py.push("        ],");
  py.push('        "negative": [');
  for (const n of b.negative) py.push(`            ${q(n)},`);
  py.push("        ],");
  py.push(`        "tags": [${b.tags.map(q).join(", ")}],`);
  py.push(`    },${b.note ? `  # ${b.note}` : ""}`);
}
py.push("]", "");
const dest = `${ROOT}/aestheticBuilder/canonical_bundles_101.py`;
fs.writeFileSync(dest, py.join("\n"));
console.log(`\nWROTE ${dest} — ${all.length} bundles, ${py.join("\n").length} chars`);
