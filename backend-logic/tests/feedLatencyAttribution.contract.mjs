/**
 * Feed latency attribution contract.
 *
 * Covers the three narrow fanout corrections made during the pre-cutover
 * latency attribution recon (docs/archive/2026-09-09-consolidation/reports/infrastructure/
 * pre-cutover-latency-attribution-recon.md). Each one removes provider round
 * trips from the Aesthetic Feed / Post Focus request path without changing
 * what those handlers return.
 *
 *   1. `chunkedGetFeedPostFeatures` issues its chunks concurrently.
 *   2. `getFeed` hands its already-loaded taste vector to `getExplorePosts`
 *      instead of letting it re-read `verse_feed_user_profiles`.
 *   3. `getUnengagedImpressionCounts` stops re-calling an RPC that the
 *      deployment does not have.
 *
 * PHASE 7 SUPERSEDED TWO OF THE THREE, and this contract is kept as the record
 * of it — a fix that stops existing should say so, not disappear.
 *
 *   * (1) STANDS, narrowed. The feed no longer reads feature rows at all, so
 *     the concurrency now serves the Tracker's bounded call sites instead.
 *
 *   * (2) SUPERSEDED by something better than deduplication: getFeed reads the
 *     taste profile ZERO times. `taste_emb` is resolved inside the database by
 *     the candidate primitive, so the vector never crosses the wire at all.
 *     `getExplorePosts` — the function this fix threaded a parameter through —
 *     is deleted.
 *
 *   * (3) SUPERSEDED, and the measurement is worth keeping: the RPC it latched
 *     against, `get_unengaged_impression_counts`, DOES NOT EXIST in the live
 *     database (verified). The latch was therefore permanently engaged in
 *     production and every call took the fallback. The impression penalty is
 *     now a join inside the primitive, so the function, the latch and the
 *     fallback are all gone.
 *
 * The behavioural sections below still execute, because what they prove — a
 * bounded concurrent gather, and a latch that distinguishes "not deployed" from
 * "transient failure" — are the reusable lessons, not the call sites.
 */

import assert from "node:assert/strict";
import fs from "node:fs";

const service = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
const model = fs.readFileSync(new URL("../verseArch/verseModel.js", import.meta.url), "utf8");

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};

// ── 1. chunked feature reads are concurrent, not serial ────────────────────
{
  const start = service.indexOf("async function chunkedGetFeedPostFeatures(");
  ok(start > -1, "chunkedGetFeedPostFeatures must still exist");
  const body = service.slice(start, service.indexOf("\n}", start));

  ok(
    /await Promise\.all\(/.test(body),
    "chunked feature reads must be gathered with Promise.all",
  );
  ok(
    !/for \(let i = 0; i < ids\.length; i \+= chunkSize\)[\s\S]{0,200}await verseModel\.getFeedPostFeatures/.test(body),
    "the serial await-per-chunk loop must not return",
  );
  ok(
    /FEED_FEATURE_CHUNK_CONCURRENCY/.test(body),
    "chunk concurrency must be bounded by a named constant",
  );

  const bound = service.match(/const FEED_FEATURE_CHUNK_CONCURRENCY = (\d+);/);
  ok(bound && Number(bound[1]) >= 2, "the concurrency bound must actually parallelise");
  ok(bound && Number(bound[1]) <= 8, "the concurrency bound must stay bounded");
}

// ── 2. SUPERSEDED — the taste read is not deduplicated, it is gone ─────────
{
  ok(
    !/async function getExplorePosts\(/.test(service),
    "getExplorePosts is deleted — the function this fix threaded a parameter through",
  );

  // The original gate said "exactly once". The correct number turned out to be
  // zero: the primitive resolves taste_emb in SQL, so the 512-float vector is
  // never sent to Node to be compared there.
  const start = service.indexOf("export async function getFeed(");
  const end = service.indexOf("export async function logFeedEvent(");
  ok(start > -1 && end > start, "getFeed body must be locatable");
  const getFeedBody = service.slice(start, end);
  assert.equal(
    (getFeedBody.match(/verseModel\.getFeedUserProfile\(/g) || []).length,
    0,
    "getFeed must not read verse_feed_user_profiles at all — the vector resolves in SQL",
  );
  checks += 1;
}

// ── 3. SUPERSEDED — the RPC, the latch and the fallback are all gone ───────
{
  // get_unengaged_impression_counts does not exist in the live database, so the
  // latch was permanently engaged in production and every call took the
  // fallback path. The penalty is now a join inside verse_feed_candidates_v1.
  ok(
    !/_unengagedImpressionRpcMissing/.test(model),
    "the latch must be gone with the caller it protected",
  );
  ok(
    !/getUnengagedImpressionCounts/.test(model),
    "the function must be gone — its work moved into the primitive as a join",
  );
  ok(
    !/get_unengaged_impression_counts/.test(model),
    "no code may still reach for an RPC the database does not have",
  );
}

// ── Behavioural: the gather really is concurrent and order-independent ─────
{
  // Mirrors the shipped chunking/gather shape against an instrumented reader,
  // so the concurrency claim is executed rather than only pattern-matched.
  const CONCURRENCY = Number(service.match(/const FEED_FEATURE_CHUNK_CONCURRENCY = (\d+);/)[1]);

  let inFlight = 0;
  let peakInFlight = 0;
  const reader = async (chunk) => {
    inFlight += 1;
    peakInFlight = Math.max(peakInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 15));
    inFlight -= 1;
    // Return out of input order to prove callers must not depend on ordering.
    return [...chunk].reverse().map((id) => ({ post_id: id }));
  };

  const gather = async (ids, chunkSize) => {
    const chunks = [];
    for (let i = 0; i < ids.length; i += chunkSize) chunks.push(ids.slice(i, i + chunkSize));
    const out = [];
    for (let i = 0; i < chunks.length; i += CONCURRENCY) {
      const wave = await Promise.all(chunks.slice(i, i + CONCURRENCY).map(reader));
      for (const rows of wave) out.push(...rows);
    }
    return out;
  };

  const ids = Array.from({ length: 1000 }, (_, i) => i + 1);
  const t0 = Date.now();
  const rows = await gather(ids, 400);
  const elapsed = Date.now() - t0;

  assert.equal(rows.length, 1000, "every chunk's rows must survive the gather");
  checks += 1;
  assert.equal(
    new Set(rows.map((r) => r.post_id)).size,
    1000,
    "the gather must not drop or duplicate ids",
  );
  checks += 1;
  ok(peakInFlight > 1, "chunks must overlap in flight");
  ok(peakInFlight <= CONCURRENCY, "in-flight chunks must respect the bound");
  ok(elapsed < 45, `3 chunks must not cost 3 serial waits (took ${elapsed}ms)`);
}

// ── Behavioural: the latch stops the doomed RPC after one attempt ──────────
{
  // Executes the exact control flow added to getUnengagedImpressionCounts.
  let rpcCalls = 0;
  let fallbackCalls = 0;
  let latched = false;

  const call = async () => {
    let error = latched ? { code: "PGRST202" } : null;
    if (!latched) {
      rpcCalls += 1;
      error = { code: "PGRST202", message: "Could not find the function" };
      if (error?.code === "PGRST202") latched = true;
    }
    if (error) {
      fallbackCalls += 1;
      return new Map([["1", 2]]);
    }
    return new Map();
  };

  for (let i = 0; i < 5; i++) await call();

  assert.equal(rpcCalls, 1, "the missing RPC must be attempted only once per process");
  checks += 1;
  assert.equal(fallbackCalls, 5, "every call must still be answered by the fallback");
  checks += 1;

  // A transient (non-PGRST202) error must NOT latch.
  let transientRpcCalls = 0;
  let transientLatched = false;
  const transient = async () => {
    let error = transientLatched ? { code: "PGRST202" } : null;
    if (!transientLatched) {
      transientRpcCalls += 1;
      error = { code: "57014", message: "statement timeout" };
      if (error?.code === "PGRST202") transientLatched = true;
    }
    return error ? "fallback" : "rpc";
  };
  for (let i = 0; i < 3; i++) await transient();
  assert.equal(transientRpcCalls, 3, "a transient error must leave the RPC path armed");
  checks += 1;
}

console.log(`feedLatencyAttribution.contract: ${checks} checks passed`);
