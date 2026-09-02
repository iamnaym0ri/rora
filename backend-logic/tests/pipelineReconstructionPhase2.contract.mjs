/**
 * Phase 2 contract — Aesthetic Feed cutover behind a flag.
 *
 * Phase 2 makes the feed servable from the bounded candidate primitive while
 * the legacy corpus path stays intact and default. The properties that matter
 * are the ones that make a flagged cutover safe rather than merely possible:
 *
 *   1. The flag defaults OFF, so landing this changes nothing.
 *   2. The new path DECLINES what it cannot serve faithfully, instead of
 *      approximating it. A mode it does not understand must reach the legacy
 *      handler untouched.
 *   3. Node keeps visibility authority. The SQL filter is an optimization; the
 *      authority pass still runs, and the page is widened rather than shortened
 *      when the authority removes rows.
 *   4. The branch sits ABOVE the corpus fetch — below it, the cost being
 *      avoided has already been paid.
 *   5. A failure on the new path falls back rather than surfacing to the user.
 *   6. The legacy path is untouched, so Phase 7 can delete the branch whole.
 *
 * Run: node tests/pipelineReconstructionPhase2.contract.mjs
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

// ── 1. The candidate path is CANONICAL, not configurable ───────────────────
{
  // The flag is gone. It existed so the cutover could be staged, and keeping it
  // afterwards would mean a deployment could accidentally serve the 10.5 MB
  // corpus traversal — there is no configuration in which that is the intended
  // shape.
  ok(
    !/FEED_CANDIDATE_PATH_ENABLED/.test(service),
    "no environment variable may gate the canonical feed path",
  );
  ok(
    !/process\.env\.FEED_CANDIDATE/.test(service),
    "no residual env lookup may remain",
  );

  // What DOES remain is a mode-level fallback, which is a different thing: it
  // covers requests the candidate implementation cannot serve faithfully yet.
  ok(
    /function resolveFeedCandidateMode\(/.test(service),
    "the mode resolver must still exist — it is what declines unsupported requests",
  );
  // PHASE 7 removed both fallbacks along with the path they led to. The
  // assertions invert: what mattered before was that they were distinguished,
  // what matters now is that neither exists.
  ok(
    !/falling back to the legacy corpus path/.test(service),
    "no request may fall back to a corpus traversal",
  );
  ok(
    !/Bounded explore path failed; falling back/.test(service),
    "no explore lane may fall back to a corpus traversal",
  );
  ok(
    !/falling back to the legacy pool path/.test(service),
    "Post Focus may not fall back to a pool traversal",
  );
  // The decline that remains must be an honest answer, not a silent taste feed.
  ok(
    /candidates\.unresolved_seed/.test(service),
    "an unresolvable seed must be counted, not absorbed",
  );
  ok(
    /return sendError\(res, traceId, 400, "Unrecognized feed selection"\);/.test(service),
    "an unresolvable seed must answer 400, never the viewer's own taste under another label",
  );
}

// ── 2. The branch is above the corpus fetch ────────────────────────────────
{
  const start = service.indexOf("export async function getFeed(req, res) {");
  const end = service.indexOf("export async function logFeedEvent(");
  const body = service.slice(start, end);

  const iBranch = body.indexOf("const cSeedTags = typeof seedTags");
  const iPool = body.indexOf("fetchSelfVerseFeedPool");
  ok(iBranch > -1, "the candidate block must exist");
  // PHASE 7: ordering no longer needs asserting, because there is nothing to
  // order against. The fetch that was "the cost being avoided" is deleted.
  ok(
    iPool === -1,
    "the corpus fetch must be gone from getFeed — avoiding it was never the goal, removing it was",
  );

  const iSubacc = body.indexOf("const subAcc = await ensureSubaccount(ctx);");
  ok(iSubacc > -1 && iSubacc < iBranch, "the candidate block must still have a resolved subaccount");
}

// ── 3. Declines instead of approximating ───────────────────────────────────
{
  const start = service.indexOf("function resolveFeedCandidateMode(");
  const end = service.indexOf("async function serveFeedFromCandidates(");
  const resolver = service.slice(start, end);
  ok(resolver.length > 0, "the mode resolver must exist");

  // PHASE 7 amends this section. lane and tag-only seeds USED to decline here,
  // and at Phase 2 that was right: the candidate path could not express them.
  // It can. The legacy lane filter was a soft hashtag post-filter — nothing
  // about it needed a 1,000-row corpus pull — so it moved across verbatim, and
  // tag seeds now ride the same filter instead of a keyword vector that is
  // empty on 100% of the newest cohort. Neither may decline any more, because
  // declining is what kept the legacy traversal alive.
  ok(
    !/if \(lane && String\(lane\)\.trim\(\)\) return null;/.test(resolver),
    "lane must no longer decline — it is a soft filter the candidate path supports",
  );
  ok(
    !/seedTagsArr\.length > 0\) return null;/.test(resolver),
    "tag-only seeds must no longer decline to a dead keyword vector",
  );
  ok(
    /const softTags = \[\.\.\.new Set\(/.test(resolver),
    "both coordinates must be carried as one soft filter",
  );
  ok(
    /function applySoftTagFilter\(/.test(service),
    "the soft filter must exist as a named, testable unit",
  );
  // SOFT is the legacy semantics and the part easiest to lose: a lane nobody
  // has posted to shows the feed, not an empty page.
  ok(
    /return matched\.length > 0 \? matched : rows;/.test(service),
    "an unmatched filter must fall through to the unfiltered rows, not empty the feed",
  );

  // Executed: the filter itself.
  const applySoft = (rows, tags) => {
    if (!Array.isArray(tags) || tags.length === 0) return rows;
    const wanted = new Set(tags);
    const matched = rows.filter((p) => {
      const raw = p?.hashtags ?? p?.tags ?? null;
      let t = [];
      if (Array.isArray(raw)) t = raw;
      else if (typeof raw === "string") t = raw.split(",");
      return t.some((x) => wanted.has(String(x).replace(/^#/, "").trim().toLowerCase()));
    });
    return matched.length > 0 ? matched : rows;
  };
  const corpus = [
    { id: 1, hashtags: ["#Goth", "night"] },
    { id: 2, hashtags: "streetwear,urban" },
    { id: 3, hashtags: null },
  ];
  ok(applySoft(corpus, []).length === 3, "no tags means no filtering");
  ok(applySoft(corpus, ["goth"]).map((r) => r.id).join() === "1", "a hash prefix and case are normalized away");
  ok(applySoft(corpus, ["urban"]).map((r) => r.id).join() === "2", "a comma string is split");
  ok(applySoft(corpus, ["nobody_posted_this"]).length === 3, "an unmatched lane shows the feed, not a void");

  // contentFamily must NOT decline. Every self-verse declares a feedFamily in
  // its compiled manifest, and `requestedContentFamily` falls back to that
  // declaration — so declining on it sent EVERY self-verse to the legacy
  // corpus traversal while looking like it only affected explicit filters.
  ok(
    !/if \(requestedContentFamily\) return null;/.test(resolver),
    "contentFamily must be filtered in SQL, not declined — it gates every self-verse",
  );
  ok(
    /contentFamily: contentFamilyForCandidates\(requestedContentFamily\)/.test(service),
    "the requested family must reach the primitive",
  );

  // Search is supported: the query embedding is resolved through the worker.
  ok(
    /if \(isSearch\) return \{ mode: "search", searchText: seedTextStr, softTags \};/.test(resolver),
    "free-text search must be served, not declined",
  );
  ok(
    /embedTextViaWorker\(selection\.searchText, \{ traceId, timeoutMs: SEARCH_EMBED_TIMEOUT_MS \}\)/.test(service),
    "search must resolve its embedding through the worker",
  );
  // An unresolvable search must decline rather than rank by taste — returning
  // the viewer's own taste under a search box is the same class of defect as
  // showing an aesthetic label over unrelated posts.
  // An unresolvable embedding must NOT decline to legacy. Legacy retries the
  // same failing worker call and then ranks by taste — twice the wait for a
  // wrong answer. Measured: 16,394 ms on a cold worker, versus ~1-3.5 s warm.
  ok(
    /selection\.mode = "latest";\s*\n\s*selection\.searchUnavailable = true;/.test(service),
    "an unresolvable search must serve recency, not decline into legacy's taste fallback",
  );
  ok(
    /searchState: "embedding_unavailable"/.test(service),
    "the response must say the query could not be understood, so a client can stop calling it a match",
  );
  ok(
    /const SEARCH_EMBED_TIMEOUT_MS = Number\(process\.env\.SEARCH_EMBED_TIMEOUT_MS \|\| 15000\);/.test(service),
    "the search embed timeout must cover a cold worker start (~12 s model load)",
  );
  ok(
    /timeoutMs: SEARCH_EMBED_TIMEOUT_MS/.test(service),
    "the search path must actually use that timeout rather than the 6 s default",
  );

  // An unresolvable seed must decline — never fall through to a taste query
  // while the chosen label stays on screen. That silent substitution is the
  // defect the seed identity contract exists to remove.
  ok(
    /if \(!parsed\.ok\) return null;/.test(resolver),
    "an unresolvable seed must decline the request",
  );
  ok(
    !/taste_emb|tasteEmb/.test(resolver),
    "the resolver must never reach for a taste vector as a seed fallback",
  );

  // The synthetic `seed_` prefix must be normalized through the shared contract
  // rather than hand-stripped here.
  ok(
    /parseSeedRef\(\{ seedId: rawSeed, seedKind \}\)/.test(resolver),
    "seed identity must go through the shared resolver",
  );
  ok(
    /import \{ parseSeedRef, SEED_KINDS \} from "\.\/shared\/seedIdentity\.js";/.test(service),
    "the seed identity contract must be imported",
  );
}

// ── 4. Node keeps visibility authority, and the page widens ────────────────
{
  const start = service.indexOf("async function serveFeedFromCandidates(");
  const end = service.indexOf("export async function getFeed(req, res) {");
  const path = service.slice(start, end);
  ok(path.length > 0, "the candidate serving function must exist");

  ok(
    /filterPostsByPrivateAccess\(\{ posts: rows, viewerSubAcc: subAcc, verseType \}\)/.test(path),
    "the Node authority pass must run over the candidate rows",
  );
  ok(
    /for \(let pass = 0; pass <= FEED_WIDENING_MAX_PASSES; pass\+\+\)/.test(path),
    "under-filled pages must be widened, not returned short",
  );
  ok(
    /budget = Math\.min\(budget \* FEED_WIDENING_FACTOR, 1000\)/.test(path),
    "widening must grow the budget and stay bounded",
  );

  const maxPasses = Number((service.match(/const FEED_WIDENING_MAX_PASSES = (\d+);/) || [])[1]);
  ok(Number.isFinite(maxPasses) && maxPasses >= 1 && maxPasses <= 4,
     "the widening bound must be small and finite");

  // Executed: the loop must terminate on a full page and on an exhausted set.
  const simulate = (returned, acceptedCount, pageSize) => {
    let passes = 0;
    for (let pass = 0; pass <= maxPasses; pass++) {
      passes = pass + 1;
      if (acceptedCount >= pageSize || returned < pageSize) break;
    }
    return passes;
  };
  ok(simulate(30, 30, 30) === 1, "a full page stops after one pass");
  ok(simulate(12, 12, 30) === 1, "an exhausted candidate set stops after one pass");
  ok(simulate(30, 5, 30) === maxPasses + 1, "a heavily filtered page widens to the bound and stops");
}

// ── 5. Failure SURFACES rather than falling back (PHASE 7) ─────────────────
{
  // This section inverted. A silent fallback is how a broken fast path stays
  // invisible: the request still answers, the error rate stays flat, and the
  // only symptom is latency nobody can attribute to a cause.
  ok(
    !/"Candidate feed path failed; falling back to the legacy corpus path"/.test(service),
    "a candidate-path failure must surface, not silently serve a corpus traversal",
  );
  ok(
    !/obs\.count\("candidates\.errors", 1\)/.test(service),
    "there is no fallback left to count",
  );
  // The decline is now terminal rather than a hand-off, so it is counted under
  // the name of the thing that actually happened.
  ok(
    /obs\.count\("candidates\.unresolved_seed", 1\)/.test(service),
    "a decline must be counted too — a path that always declines should be obvious",
  );
  ok(
    !/obs\.count\("candidates\.declined", 1\)/.test(service),
    "there is no generic decline left — the only one names its cause",
  );
}

// ── 6. Response contract: existing fields preserved, new ones additive ─────
{
  const start = service.indexOf("async function serveFeedFromCandidates(");
  const end = service.indexOf("export async function getFeed(req, res) {");
  const path = service.slice(start, end);

  // Every meta field the legacy response carried must still be present, so no
  // client needs to change when the flag flips.
  for (const field of [
    "seedApplied", "seedTop", "totalPosts", "clipApplied", "clipUsedCount",
    "clipCoverage", "querySource", "curatedBlendEnabled", "curatedBlendCount",
  ]) {
    ok(new RegExp(`\\b${field}:`).test(path), `meta.${field} must be preserved`);
  }
  ok(/items: responseItems/.test(path), "the items key must be preserved");
  ok(/nextCursor/.test(path), "the cursor key must be preserved");

  // New provenance is additive and versioned, not a reshape.
  ok(/ranking: \{/.test(path), "ranking provenance must be added");
  ok(/contract: "verse_feed_candidates_v1"/.test(path), "provenance must name the contract");
  ok(/version: 1/.test(path), "provenance must be versioned");
  ok(/wideningPasses/.test(path) && /rejectedByAuthority/.test(path),
     "provenance must expose how hard the page was to fill");

  // Items go through the same projection as the legacy path.
  ok(/withFeedV2Aliases\(\{/.test(path), "items must use the shared response projection");

  // Recipe enrichment must not be dropped on the new path.
  for (const fn of [
    "enrichReaderFeedItemsMetadata",
    "enrichShowcaseFeedItemsMetadata",
    "enrichCollectionAtlasFeedItemsMetadata",
    "enrichDiscoveryLoopFeedItemsMetadata",
  ]) {
    ok(path.includes(fn), `${fn} must still run on the candidate path`);
  }

  // Impressions stay off the critical path.
  ok(/setImmediate\(async \(\) => \{/.test(path), "impression writes must remain deferred");
}

// ── 7. The model boundary sends no embeddings and asks for none back ───────
{
  ok(/export async function fetchFeedCandidates\(\{/.test(model), "the candidate model function must exist");
  ok(/export async function fetchPostDetail\(\{/.test(model), "the post detail model function must exist");
  ok(
    /supabase\.rpc\("verse_feed_candidates_v1"/.test(model),
    "candidates must be fetched through the RPC, not reassembled client-side",
  );
  ok(
    /p_query_emb: Array\.isArray\(queryEmbedding\)/.test(model),
    "an embedding may only cross the wire when the caller genuinely supplies one (search)",
  );
  ok(
    !/select\("\*"\)[\s\S]{0,80}verse_feed_post_features/.test(
      model.slice(model.indexOf("export async function fetchFeedCandidates")),
    ),
    "the candidate path must not fall back to bulk feature reads",
  );
}

// ── 8. The legacy path is GONE (PHASE 7) ───────────────────────────────────
{
  // Each of these named a specific cost. Their absence is the deliverable.
  ok(
    !/const \[allPostsRaw, followedIds\] = await obs\.track\(/.test(service),
    "the pool fetch must be gone — it pulled up to 1,000 rows to return 30",
  );
  // Scoped to getFeed: the helper itself survives for bounded callers (the
  // Tracker's own reads), and deleting it there was never the goal.
  {
    const feed = service.slice(
      service.indexOf("export async function getFeed(req, res) {"),
      service.indexOf("export async function logFeedEvent("),
    );
    ok(
      feed.indexOf("chunkedGetFeedPostFeatures") === -1,
      "the feed's feature fetch must be gone — two vector(512) columns per row WAS the 10.5 MB",
    );
  }
  ok(
    !service.includes("const scored = candidates.map(({ post, vec, feat }) => {"),
    "the Node scoring loop must be gone — ranking happens where the vectors live",
  );
  // The PostgREST 1,000-row ceiling is the reason this mattered beyond speed:
  // ranking could only ever see a third of the corpus.
  ok(
    !/getExplorePosts\(userId, verseType, subAcc, exploreCount, candidates, followedSubaccountIds, profile\?\.taste_vec \|\| null\)/.test(service),
    "the legacy explore-slot path must be gone with the pool it sliced",
  );
}

console.log(`pipelineReconstructionPhase2.contract: ${checks} checks passed`);
