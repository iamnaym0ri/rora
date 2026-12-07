/**
 * Phase 3 contract — Post Focus by identity, with bounded related.
 *
 * The defects this phase closes, all measured:
 *
 *   L4  Post Focus fetched the entire 1,000-row pool and located the requested
 *       post with Array.find. p50 3,826 ms for a 10 KB response.
 *   L5  Related fetched features for up to 1,800 posts to render 24 thumbnails,
 *       and relatedLimit=6 cost the SAME as relatedLimit=24 because the limit
 *       was applied after every candidate had been scored.
 *   L6  Breakdown and related fetched overlapping feature rows in one request.
 *
 * The properties asserted here are the ones that would silently regress:
 *
 *   - related must scale with the requested count, not the corpus;
 *   - the img -> txt fallback must survive, because the worker sets img_emb to
 *     None for text-only posts;
 *   - a post with no embedding must produce an explicit state, never a
 *     chronological list dressed up as "related";
 *   - embedding presence must be read, not inferred from a label — 1,247 of
 *     3,024 feature rows carry an embedding but no top_aesthetic;
 *   - the breakdown must come from ONE implementation, so the two paths cannot
 *     drift apart.
 *
 * Run: node tests/pipelineReconstructionPhase3.contract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";

const service = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
const controller = fs.readFileSync(new URL("../verseArch/verseController.js", import.meta.url), "utf8");
const sql = fs.readFileSync(
  new URL("../scripts/sql/2026-09-02_verse_feed_candidates.sql", import.meta.url),
  "utf8",
);

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};

const slice = (from, to) => {
  const a = service.indexOf(from);
  const b = service.indexOf(to, a);
  return a > -1 && b > a ? service.slice(a, b) : "";
};

// ── 1. The post is fetched by identity, above the corpus pull ──────────────
{
  const body = slice("export async function getFeedItem(req, res) {", "export async function getWatchPostItem(");
  ok(body.length > 0, "getFeedItem must be locatable");

  // PHASE 7: there is no longer a branch, because there is no longer anything
  // to branch AWAY from. Every id — curated or native — is served by identity.
  ok(
    body.indexOf("fetchSelfVerseFeedPool") === -1,
    "the pool traversal must be gone from Post Focus entirely",
  );
  ok(
    body.indexOf("if (!seedAssetId) {") === -1,
    "the identity path must be unconditional, not a branch around the pool",
  );
  // Seed assets resolve to a promoted numeric post id and then take the SAME
  // path. They were never a reason to keep a corpus pull alive.
  const iSeed = body.indexOf("if (seedAssetId) {");
  const iServe = body.indexOf("servePostFocusFromPrimitives({");
  ok(iSeed > -1, "seed-asset promotion must still run — 3,200 assets depend on it");
  ok(iServe > iSeed, "promotion must resolve the id BEFORE the primitive serves it");
  ok(
    /if \(!resolvedPostId \|\| !\/\^\\d\+\$\/\.test\(String\(resolvedPostId\)\)\)/.test(body),
    "promotion must be asserted to end at a numeric id, which is what the primitive takes",
  );

  ok(
    /servePostFocusFromPrimitives\(\{/.test(body),
    "the branch must delegate to the primitive path",
  );
  ok(
    /verseModel\.fetchPostDetail\(\{ postId, userId, verseType, verseId \}\)/.test(service),
    "the post must be fetched by primary key",
  );

  // PHASE 7: seed assets are no longer "left to" anything. They promote to a
  // numeric post id and are served by the same primitive as every other id.
  ok(
    !/if \(!seedAssetId\) \{/.test(body),
    "seed-asset ids must no longer be routed away from the primitive",
  );
  ok(
    service.includes("if (!/^\\d+$/.test(String(postId))) return null;"),
    "a non-numeric post id must decline rather than be coerced",
  );
}

// ── 2. Related is bounded by output, not by corpus ─────────────────────────
{
  const fn = slice("async function fetchBoundedRelated(", "async function servePostFocusFromPrimitives(");
  ok(fn.length > 0, "the related helper must exist");

  ok(/mode: "related"/.test(fn), "related must use the related mode");
  ok(
    /candidateBudget: Math\.max\(limit \* 4, 60\)/.test(fn),
    "the candidate budget must be a multiple of the REQUESTED limit, so cost scales with output",
  );
  ok(/limit,/.test(fn), "the requested limit must reach the primitive");
  ok(
    !/chunkedGetFeedPostFeatures/.test(fn),
    "related must not fall back to bulk feature reads",
  );
  ok(
    !/fetchSelfVerseFeedPool/.test(fn),
    "related must never pull the corpus pool",
  );

  // Executed: the budget must genuinely grow with the limit, and never be a
  // constant that ignores it.
  const budgetFor = (limit) => Math.max(limit * 4, 60);
  ok(budgetFor(6) === 60, "a small limit gets a small floor");
  ok(budgetFor(24) === 96, "a larger limit gets a larger budget");
  ok(budgetFor(48) === 192, "the budget keeps scaling");
  ok(budgetFor(48) > budgetFor(6), "cost must be a function of the request, not the corpus");
}

// ── 3. The text-only fallback and the explicit no-feature state ────────────
{
  const fn = slice("async function fetchBoundedRelated(", "async function servePostFocusFromPrimitives(");

  ok(
    /RELATED_STATES\.NO_SEMANTIC_FEATURE/.test(fn),
    "a post with no usable embedding must produce an explicit state",
  );
  ok(
    /const hasFeature = detail\?\.has_embedding === true;/.test(fn),
    "embedding presence must be READ, not inferred from a label",
  );
  ok(
    !/detail\?\.top_aesthetic\)/.test(fn),
    "a top_aesthetic check must not stand in for embedding presence — 41% of embedded rows are unlabelled",
  );

  // The SQL must supply that flag, and must supply it as img-or-txt, so the
  // worker's text-only posts are counted as having a feature.
  ok(
    /\(COALESCE\(f\.img_emb, f\.txt_emb\) IS NOT NULL\) AS has_embedding/.test(sql),
    "has_embedding must be true when EITHER embedding exists",
  );
  ok(
    /has_embedding       boolean/.test(sql),
    "verse_post_detail_v1 must declare has_embedding",
  );

  // The seed vector itself must fall back img -> txt.
  ok(
    /SELECT COALESCE\(f\.img_emb, f\.txt_emb\) INTO v_emb/.test(sql),
    "related seed resolution must fall back from img_emb to txt_emb",
  );

  // A missing feature is queued for repair, never repaired inline.
  ok(
    /requestFeatureRepair\(\{ postId, verseType, traceId, reason: "related_no_embedding" \}\)/.test(fn),
    "a missing feature must queue a repair",
  );
  const repair = slice("function requestFeatureRepair(", "async function fetchBoundedRelated(");
  ok(/setImmediate\(async \(\) => \{/.test(repair), "repair must be off the request path");
  ok(
    /verseModel\.upsertEmbeddingJob\(\{/.test(repair),
    "repair must use the EXISTING embedding queue, not a new one",
  );
  ok(
    !/await .*embedText|await .*computeEmbedding/.test(repair),
    "the read path must not compute the missing feature itself",
  );
  // #2989: the repair wakes the sleeping embed worker after it queues the job, the way a create does; without it the
  // job waited until the next upload (six hours on 6 Dec, #2986). Fire-and-forget: the kick is never awaited.
  const queued = repair.indexOf("verseModel.upsertEmbeddingJob({");
  const kick = repair.search(/triggerEmbedWorkerProcess\(\{ maxJobs: \d+, maxSeconds: \d+, traceId \}\)\s*\.catch\(/);
  ok(kick > queued && queued >= 0, "repair must wake the embed worker after the upsert");
  ok(!/await\s+triggerEmbedWorkerProcess/.test(repair), "the worker kick must not be awaited");
  ok(
    /async function triggerEmbedWorkerProcess\(/.test(service) && (service.match(/triggerEmbedWorkerProcess\(\{/g) || []).length >= 3,
    "the repair reuses the create path's worker kick",
  );
}

// ── 4. Board matches are deferred, not deleted ─────────────────────────────
{
  ok(
    /export async function getPostFocusBoardMatches\(req, res\) \{/.test(service),
    "the deferred board-matches endpoint must exist",
  );
  ok(
    /router\.get\("\/feed\/item\/board-matches", requireAuth, attachVerseRuntimeContext, verseService\.getPostFocusBoardMatches\)/.test(controller),
    "the endpoint must be routed with auth and verse context",
  );

  const ep = slice("export async function getPostFocusBoardMatches(", "export async function getWatchPostItem(");
  ok(
    /filterPostsByPrivateAccess\(\{\s*\n?\s*posts: \[detail\]/.test(ep),
    "board matches describe a post, so the same visibility authority must apply",
  );
  ok(
    /boardMatches: "deferred"/.test(service),
    "the shell response must say the board matches were deferred, not silently omit them",
  );

  // The shell itself must no longer do the expensive board feature fetch.
  const focus = slice("async function servePostFocusFromPrimitives(", "export async function getFeedItem(");
  ok(
    !/scoreBoardsForBreakdown/.test(focus),
    "the shell must not compute board matches inline",
  );
  ok(
    !/chunkedGetFeedPostFeatures/.test(focus),
    "the shell must not do bulk feature reads",
  );
  ok(
    !/fetchSelfVerseFeedPool/.test(focus),
    "the shell must never pull the corpus pool",
  );
}

// ── 5. One breakdown implementation, shared by both paths ──────────────────
{
  ok(
    /^function buildPostBreakdown\(post, \{ vecInput, topsInput, hasClip, boardMatchesInput = \[\], verseType = null \}\) \{/m.test(service),
    "the breakdown builder must be module-level and take post explicitly",
  );
  // PHASE 7: the second caller is gone, which is the strongest possible form of
  // "the two paths cannot drift" — there is only one path.
  ok(
    !/const buildBasicBreakdown = /.test(service),
    "the legacy binding must be gone with the handler that needed it",
  );
  ok(
    (service.match(/function buildPostBreakdown\(/g) || []).length === 1,
    "there must be exactly one breakdown implementation",
  );

  // CLIP is reported from embedding presence, not from a label.
  ok(
    /hasClip: post\.has_embedding === true/.test(service),
    "the breakdown's CLIP flag must follow embedding presence, not top_aesthetic",
  );
}

// ── 6. Response contract preserved, additions are additive ─────────────────
{
  const focus = slice("async function servePostFocusFromPrimitives(", "export async function getFeedItem(");

  for (const key of ["traceId", "post:", "breakdown,", "related:"]) {
    ok(focus.includes(key), `the response must still carry ${key.replace(/[:,]/, "")}`);
  }
  ok(/withFeedV2Aliases\(\{/.test(focus), "the post must use the shared response projection");
  ok(
    /related\.map\(\(row\) => projectVersePostForResponse\(projectRelatedItem\(row\)\)\)/.test(focus),
    "related items must be compacted to the legacy thumbnail shape",
  );

  // The compact projection must actually be compact — shipping hydrated rows
  // measured 29.7 KB for a 24-item strip.
  const proj = slice("function projectRelatedItem(", "/** Why a related strip came back empty.");
  for (const field of ["id", "caption", "image", "userHandle"]) {
    ok(new RegExp(`\\b${field}:`).test(proj), `the related item must carry ${field}`);
  }
  ok(!/like_count|comment_count|hashtags|content_family/.test(proj),
     "the related item must not carry the full post payload");

  ok(/focus: \{/.test(focus), "additive provenance must be present");
  ok(/relatedState/.test(focus), "relatedState must be exposed so empty is distinguishable from unrelatable");
}

// ── 7. Failure SURFACES; the legacy path is gone (PHASE 7) ─────────────────
{
  ok(
    !/"Post Focus primitive path failed; falling back to the legacy pool path"/.test(service),
    "a primitive-path failure must surface, not silently pull the pool",
  );
  ok(!/obs\.count\("postDetail\.errors", 1\)/.test(service), "there is no fallback left to count");
  ok(!/obs\.count\("postDetail\.declined", 1\)/.test(service), "there is no decline left to count");

  // The Array.find over a whole pool — the defect this phase existed to remove.
  ok(
    !service.includes("const postRaw2 = posts.find((p) => String(p.id) === String(resolvedPostId));"),
    "the pool-wide Array.find lookup must be gone",
  );

  // Related is now fetched CONCURRENTLY with the authority pass. Both need only
  // the detail row and neither needs the other, so serialising them made the
  // shell wait on a round trip it never depended on. Measured: related's cost is
  // flat from limit=1 to limit=48 — it was never the payload, only the position.
  ok(
    /const \[authorized, relatedResult\] = await Promise\.all\(\[/.test(service),
    "the authority pass and the related fetch must run concurrently",
  );
  ok(
    /const \{ related, state: relatedState \} = relatedResult;/.test(service),
    "related must be consumed from the concurrent result",
  );
}

console.log(`pipelineReconstructionPhase3.contract: ${checks} checks passed`);
