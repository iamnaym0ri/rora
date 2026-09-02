/**
 * Phase 8 contract — acceptance gates and semantic regression.
 *
 * Phase 8 is where the reconstruction is judged. A measurement harness that is
 * easy to pass is worse than none, because it converts an open question into a
 * false answer, so what this contract mostly guards is the harness's HONESTY:
 *
 *   - the gates must carry the real pre-reconstruction numbers, so nobody can
 *     quietly relax a target and call it met;
 *   - the acceptance run must report the DEPLOYED SHA, because a gate measured
 *     against a build that predates the reconstruction says nothing about it;
 *   - the Verse-open measurement must be CONCURRENT, because the sequential
 *     shape never reached the 12s client timeout and would pass trivially;
 *   - the benchmark must warn that it writes impressions, since a previous run
 *     wrote ~4,140 rows for one account and polluted the very table Trending
 *     would use as an exposure denominator;
 *   - the semantic suite must check the things that were UNTRUE, not just the
 *     things that were slow.
 *
 * Run: node tests/pipelineReconstructionPhase8.contract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";

const gates = fs.readFileSync(
  new URL("./performance/feedAcceptanceGates.mjs", import.meta.url),
  "utf8",
);
const semantic = fs.readFileSync(
  new URL("./performance/semanticRegression.mjs", import.meta.url),
  "utf8",
);
const baseline = fs.readFileSync(
  new URL("./performance/feedLatencyBaseline.mjs", import.meta.url),
  "utf8",
);

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};

/**
 * Prose assertions match against a normalized view: comment markers stripped
 * and whitespace collapsed. Block comments wrap, so a sentence that reads as
 * one phrase in the file is "dedicated benchmark\n * account" to a regex.
 * Matching the raw text made three assertions fail for formatting rather than
 * for substance, which is exactly the kind of noise that trains people to
 * loosen assertions until they stop catching anything.
 */
const prose = (src) => src.replace(/^\s*(\*|\/\/)\s?/gm, " ").replace(/\s+/g, " ");
const gatesProse = prose(gates);
const semanticProse = prose(semantic);

// ── 1. The gates carry the real measured baseline ──────────────────────────
{
  // These are the numbers from the latency recon. Hard-coding them means a
  // later edit that relaxes a target is visible in the diff rather than buried
  // in a report nobody re-reads.
  for (const [key, before, max] of [
    ["feed_min", 2326, 600],
    ["feed_p50", 3265, 800],
    ["feed_p95", 5001, 1500],
    ["focus_p50", 3826, 400],
    ["ordinary_p50", 1301, 600],
    ["open_wall_max", 15888, 1500],
  ]) {
    ok(
      new RegExp(`key: "${key}"[^}]*before: ${before}[^}]*max: ${max}`).test(gates),
      `the ${key} gate must keep its measured before (${before}) and target (${max})`,
    );
  }
  // The response-size gate must NOT claim the 10.5 MB provider baseline. That
  // number is Railway-to-Supabase traffic, invisible to a client harness, and
  // comparing it against an 86 KB response produced a false "PASS (−99%)" on a
  // build that predates the reconstruction.
  ok(
    /key: "feed_bytes"[^}]*before: 87_642[^}]*max: 150 \* 1024/.test(gates),
    "the response-size gate must use the measured RESPONSE baseline, not provider traffic",
  );
  ok(
    !/feed_bytes[^}]*10_500_000/.test(gates),
    "the provider-traffic figure must not be used as a response-size baseline",
  );
  ok(
    /not provider traffic/.test(gates),
    "the gate's label must say what it does not measure",
  );

  // Executed: a target must never be looser than what was already measured, or
  // the gate would pass on the unfixed system.
  const parsed = [...gates.matchAll(/before: ([\d_]+),\s*max: ([^,]+),\s*unit: "[^"]+",\s*kind: "(\w+)"/g)].map((m) => ({
    before: Number(m[1].replace(/_/g, "")),
    max: Function(`return ${m[2]}`)(),
    kind: m[3],
  }));
  ok(parsed.length >= 7, "every gate must declare a before, a max and a kind");

  // An IMPROVEMENT gate whose target is looser than the measured baseline would
  // pass on the unfixed system and prove nothing.
  const improvements = parsed.filter((g) => g.kind === "improvement");
  ok(improvements.length >= 6, "the latency gates must be declared as improvements");
  ok(
    improvements.every((g) => g.max < g.before),
    "no improvement gate may target a value the unfixed system already met",
  );

  // A NON-REGRESSION gate is legitimately looser — it asserts a value does not
  // grow. It must be labelled as such rather than smuggled in among the
  // improvement gates, which is how the response-size gate briefly reported a
  // false "PASS (−99%)".
  const nonRegression = parsed.filter((g) => g.kind === "non_regression");
  ok(nonRegression.length >= 1, "a non-regression gate must be declared explicitly");
}

// ── 2. A gate result is meaningless without the deployed SHA ───────────────
{
  ok(/deployedSha/.test(gates), "the run must report which build it measured");
  ok(
    /A failing gate is only meaningful against a deployment that CONTAINS the/.test(gatesProse),
    "a failing run must say that the deployed SHA decides what the failure means",
  );
  // Matched on the unambiguous phrase alone — the surrounding sentence wraps
  // across comment lines, and a regex spanning that wrap is brittle for no gain.
  ok(
    /measures the DEPLOYED build/.test(gatesProse),
    "the header must be explicit that this measures what is deployed, not what is committed",
  );
}

// ── 3. The Verse-open measurement must be concurrent ───────────────────────
{
  // Measured sequentially the feed peaks around 6.5s and never trips the 12s
  // client timeout. Measured as the browser issues it, the wall reached
  // 14,837 ms and 15,888 ms. A sequential harness would pass this gate while
  // the user-visible failure continued.
  ok(
    /await Promise\.all\(LANES\.map\(\(p\) => request\("GET", p\)\)\)/.test(gates),
    "Verse-open lanes must be fired concurrently",
  );
  ok(
    /actually reached the 12s client timeout/.test(gatesProse),
    "the harness must record why concurrency is the measurement that matters",
  );
  ok(/measured\.open_wall_max = Math\.max\(\.\.\.walls\)/.test(gates),
     "the wall gate must use the WORST round, not the median");
}

// ── 4. The harness admits its own side effect ──────────────────────────────
{
  ok(
    /THIS BENCHMARK WRITES IMPRESSIONS/.test(gatesProse),
    "the harness must warn that it writes impressions",
  );
  ok(
    /4,140 rows/.test(gatesProse),
    "it must quantify the pollution actually observed, not merely mention the risk",
  );
  ok(
    /Prefer a dedicated benchmark account/.test(gatesProse),
    "it must say how to avoid the pollution",
  );
}

// ── 5. The historical baseline stays comparable ────────────────────────────
{
  // feedLatencyBaseline.mjs is the managed-vs-OVH instrument. Its value comes
  // from being unchanged across the cutover, so the acceptance gates are a
  // SEPARATE file rather than edits to it.
  ok(
    /Re-run this file unchanged after the OVH cutover/.test(prose(baseline)),
    "the historical baseline must still declare that it is not to be edited",
  );
  ok(
    !/GATES/.test(baseline),
    "the acceptance gates must not have been bolted onto the historical baseline",
  );
}

// ── 6. The semantic suite checks what was UNTRUE ───────────────────────────
{
  // Each of these corresponds to a specific defect, not to a generic property.
  ok(
    /every sampled seed resolves to ITS OWN row, including the legacy seed_ form/.test(semantic),
    "it must prove label and query agree, including for the legacy synthetic id",
  );
  ok(
    /an unresolvable seed returns an explicit reason and no vector/.test(semantic),
    "it must prove an unresolvable seed never yields a vector",
  );
  ok(
    /no seed_key actually carries the legacy prefix/.test(semantic),
    "it must confirm the normalization is not masking a real collision",
  );
  ok(
    /relevance floor/.test(semantic) && /RELEVANCE_FLOOR/.test(semantic),
    "it must enforce the filter's relevance floor",
  );
  ok(
    /filters reach unlabelled posts/.test(semantic),
    "it must prove filters are not label-gated — 41% of embedded rows are unlabelled",
  );
  ok(
    /TRENDING_USES_VIEWER_TASTE === false/.test(semantic),
    "it must assert Trending takes no taste input",
  );
  ok(
    /no future-dated post is ranked as trending/.test(semantic),
    "it must prove the eligibility rule holds",
  );
  ok(
    /related honours the requested count/.test(semantic),
    "it must prove related is bounded by output rather than corpus",
  );
  ok(
    /has_embedding = false/.test(semantic),
    "it must prove a featureless post is detectable, not silently served chronological results",
  );
  ok(
    /no response column carries an embedding/.test(semantic) &&
      /no non-visible post leaks into any mode/.test(semantic),
    "it must prove containment",
  );

  // It must be runnable WITHOUT a deploy — that is the whole reason it exists
  // separately from the gates.
  ok(
    /verse_feed_candidates_v1/.test(semantic),
    "the semantic suite must exercise the primitives directly",
  );
  ok(
    !/api\.rorasocial\.com/.test(semantic),
    "the semantic suite must not depend on the deployed API",
  );
  ok(/READ-ONLY/.test(semanticProse), "the semantic suite must declare itself read-only");
}

// ── 7. Both harnesses fail loudly ──────────────────────────────────────────
{
  for (const [name, src] of [["gates", gates], ["semantic", semantic]]) {
    ok(/process\.exit\(.*2\)/.test(src), `${name} must exit non-zero when a check fails`);
    ok(/process\.exit\(1\)/.test(src), `${name} must distinguish a setup failure from a real failure`);
  }
  ok(
    /if \(failed\) console\.log\(`failed: \$\{failures\.join\("; "\)\}`\)/.test(semantic),
    "the semantic suite must name what failed, not just count it",
  );
}

console.log(`pipelineReconstructionPhase8.contract: ${checks} checks passed`);
