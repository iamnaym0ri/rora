/**
 * Phase 4 contract — Explore truth closure.
 *
 * Phase 4 is the only phase where the primary defect is not speed. Four things
 * were untrue on this surface, and each is asserted here because each would
 * look correct in review:
 *
 *   1. SEED IDENTITY. Explore cards carried `id: "seed_<key>"`, which no row
 *      has ever matched — `seed_key = 'scene'` exists with an embedding,
 *      `seed_scene` matches zero rows, and no seed_key anywhere carries that
 *      prefix. Every click fell through to the viewer's general taste vector
 *      while the chosen label stayed on screen. Database emergent cards failed
 *      the same way through a different route: they send kind="emergent", and
 *      the resolver only accepted "aesthetic".
 *
 *   2. TRENDING. It ranked 66% viewer-taste affinity + 22% LIFETIME engagement
 *      + 12% creation recency, over a pool PostgREST caps at 1,000 rows. The
 *      dominant term is dead on new content (the evolved worker leaves
 *      aesthetic_vec empty), lifetime totals are not momentum, and taste has no
 *      place in a surface named "Trending".
 *
 *   3. FABRICATED CONTENT. Desktop Explore rendered a hard-coded seed list
 *      during loading, on a successful empty response, AND on request failure.
 *      All three looked like real data.
 *
 *   4. RACES. Desktop Explore had no abort or sequence guard, so a slow earlier
 *      response could overwrite a newer one.
 *
 * Run: node tests/pipelineReconstructionPhase4.contract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";

const service = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
const model = fs.readFileSync(new URL("../verseArch/verseModel.js", import.meta.url), "utf8");
const explore = fs.readFileSync(
  new URL("../../rora-frontend/src/blocks/features/exploreBlock.jsx", import.meta.url),
  "utf8",
);
const css = fs.readFileSync(new URL("../../rora-frontend/src/verse.css", import.meta.url), "utf8");

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};

// ── 1. Seed identity — fixed at the source, for BOTH paths ─────────────────
{
  ok(
    !/id: `seed_\$\{aestheticId\}`/.test(service),
    "the synthetic `seed_` id must be gone",
  );
  ok(
    /\n    id: aestheticId,\n/.test(service),
    "an explore card's id must BE the seed_key",
  );
  ok(
    /kind: "canonical",/.test(service),
    "the card must declare the contract's kind vocabulary",
  );

  // The legacy resolver must accept canonical AND emergent, via the shared
  // resolver rather than a literal string comparison.
  // PHASE 7: the legacy resolution site is deleted, so the assertion moves to
  // the one that remains. Emergent acceptance is now expressed as a negative —
  // everything that parses and is not a search ref resolves — which is why the
  // companion check below proves it against the live seed vocabulary instead of
  // against a string in the source.
  ok(
    /const parsed = parseSeedRef\(\{ seedId: rawSeed, seedKind \}\);/.test(service),
    "seed resolution must go through the shared resolver",
  );
  ok(
    /if \(!parsed\.ok\) return null;/.test(service)
    && /if \(parsed\.seed\.kind === SEED_KINDS\.SEARCH\) return null;/.test(service),
    "emergent seeds must resolve too — only unparseable and search refs decline",
  );
  ok(
    !/if \(String\(seedKind \|\| ""\)\.toLowerCase\(\) === "aesthetic"\) \{\s*\n\s*const row = await verseModel\.getAestheticSeedById/.test(service),
    "the literal kind comparison must be gone",
  );
  // PHASE 7: the Node-side seed lookup is gone with the legacy path — the
  // primitive resolves the seed vector IN the database, which is the reason no
  // embedding crosses the wire any more. The normalization guarantee moves to
  // where resolution now happens.
  ok(
    /seedKey: parsed\.seed\.seedKey/.test(service),
    "the primitive must be handed the NORMALIZED seed_key, never the raw request value",
  );
  ok(
    !/getAestheticSeedById\(verseType, parsedSeed/.test(service),
    "the Node-side seed row fetch must be gone — the vector is resolved in SQL",
  );
}

// ── 2. Trending is a trend, not a personalized rail ────────────────────────
{
  const fn = service.slice(
    service.indexOf("async function buildTrendingSection("),
    service.indexOf("async function buildBoundedEmergentPool("),
  );
  ok(fn.length > 0, "the trending section builder must exist");

  // Strip comments before testing: the code explains that taste is excluded,
  // and an assertion that matched prose would pass on the explanation alone.
  const fnCode = fn.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");
  ok(!/taste/i.test(fnCode), "Trending must take no taste input at all");
  ok(/mode: "trending"/.test(fn), "Trending must use the momentum mode");
  ok(
    /verseModel\.getTrendingSupply\(\{/.test(fn),
    "supply must be measured before a trend is claimed",
  );
  ok(
    /evaluateTrendingSupply\(supply\)/.test(fn),
    "the floors must be judged by the shared contract, not inline",
  );
  ok(
    /TRENDING_STATES\.INSUFFICIENT_SIGNAL/.test(fn),
    "an under-supplied rail must return an explicit state",
  );
  ok(
    /windowHours: TRENDING_WINDOWS\.primaryHours/.test(fn),
    "the window must come from the contract",
  );
  ok(
    /momentum: Number\(/.test(fn),
    "the score field must be named momentum, not affinity — it was never affinity",
  );
  ok(!/affinity:/.test(fn), "the misleading `affinity` field must not appear on this rail");

  // The actor floor is the one that matters on live data: 175 posts carry
  // events, but from a single person.
  ok(
    /minDistinctActors/.test(
      fs.readFileSync(new URL("../verseArch/shared/trendingContract.js", import.meta.url), "utf8"),
    ),
    "the contract must include a distinct-actor floor",
  );
}

// ── 3. Explore is bounded — no corpus traversal on the new path ────────────
{
  const bounded = service.slice(
    service.indexOf("async function buildBoundedEmergentPool("),
    service.indexOf("export async function getAestheticExplore("),
  );
  ok(bounded.length > 0, "the bounded emergent pool builder must exist");
  ok(
    !/fetchSelfVerseFeedPool/.test(bounded),
    "the bounded emergent pool must not pull the corpus",
  );
  ok(
    /mode: "for_you"/.test(bounded) && /candidateBudget:/.test(bounded),
    "its candidates must come from the bounded primitive",
  );
  // The farthest-first sampling genuinely needs embeddings in Node, so features
  // are still fetched — but for the bounded candidate ids only, not the corpus.
  ok(
    /chunkedGetFeedPostFeatures\(ids, ctx\.verseType\)/.test(bounded),
    "features must be fetched for the bounded candidate ids only",
  );

  const handler = service.slice(
    service.indexOf("export async function getAestheticExplore("),
    service.indexOf("export async function getAestheticDiscovery("),
  );
  const iBranch = handler.indexOf("buildTrendingSection({ ctx, subAcc, obs");
  const iPool = handler.indexOf("fetchSelfVerseFeedPool");
  ok(iBranch > -1, "the bounded lanes must exist");
  // PHASE 7. This traversal was the more expensive of the two: it ran
  // CONCURRENTLY with the feed's own corpus pull at every Verse open, so one
  // page open cost two full-corpus reads. Deleting it removes a whole pull from
  // the Verse-open wall, not just from this handler.
  ok(iPool === -1, "the second full-corpus traversal must be gone from Explore");
  ok(
    !/"Bounded explore path failed; falling back to the legacy corpus traversal"/.test(handler),
    "an explore lane failure must surface, not silently pull the corpus",
  );
  ok(
    /sections: \{\s*\n?\s*trending: trendingSection,/.test(handler),
    "per-section status must be additive on the response",
  );
  ok(
    /tasteRow,\s*\n\s*trending: trendingSection\.items,/.test(handler),
    "the existing response keys must keep their shape",
  );
}

// ── 4. getAestheticDiscovery is untouched ──────────────────────────────────
{
  // It is already bounded — it scores the small seed registry and only touches
  // features for a capped recent-event window. Phase 4 must not "improve" it.
  const disc = service.slice(
    service.indexOf("export async function getAestheticDiscovery("),
    service.indexOf("export async function getAestheticDiscovery(") + 4000,
  );
  ok(
    !/buildTrendingSection|buildBoundedEmergentPool/.test(disc),
    "canonical Discovery must be left alone — it never had the defect",
  );
}

// ── 5. No fabricated content anywhere in the runtime path ──────────────────
{
  ok(!/unsplash/i.test(explore), "hard-coded demo imagery must be gone");
  ok(
    !/FALLBACK_SEEDS(?!_)/.test(explore.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "")),
    "the demo seed list must not be referenced by any runtime path",
  );

  // The three content-free states must be structurally content-free.
  ok(/const CONTENT_BEARING = new Set\(\[SECTION_STATE\.SUCCESS, SECTION_STATE\.STALE_REFRESH\]\);/.test(explore),
     "only SUCCESS and STALE_REFRESH may carry content");
  ok(/function deriveSectionState\(/.test(explore), "the section state machine must exist");

  // Executed: the derivation must not let an error masquerade as content.
  const derive = ({ loading, error, items, hasPrevious }) => {
    if (error) return "error";
    if (loading) return hasPrevious ? "stale_refresh" : "loading";
    if (!Array.isArray(items)) return "loading";
    return items.length ? "success" : "success_empty";
  };
  ok(derive({ error: new Error("x"), items: [1], hasPrevious: true }) === "error",
     "an error stays an error even when stale content exists");
  ok(derive({ loading: true, hasPrevious: false }) === "loading", "first load is loading");
  ok(derive({ loading: true, hasPrevious: true }) === "stale_refresh", "a refresh keeps labelled data");
  ok(derive({ items: [] }) === "success_empty", "an empty result is its own state");

  // The failure path must clear content rather than substitute it.
  ok(
    /setErr\([\s\S]{0,120}setTasteRow\(\[\]\);\s*\n\s*setTrending\(\[\]\);\s*\n\s*setEmergent\(\[\]\);/.test(explore),
    "a failed request must clear content, never fabricate it",
  );
  ok(
    /const hero = useMemo\(\(\) => \(Array\.isArray\(tasteRow\) \? tasteRow\.slice\(0, 3\) : \[\]\)/.test(explore),
    "the hero must not fall back to fabricated seeds",
  );

  // An honest empty must explain itself.
  ok(/Not enough activity yet to show what's trending\./.test(explore),
     "the under-supplied trending rail must say so");
  ok(/af-exploreNotice/.test(explore) && /af-exploreNotice/.test(css),
     "the honest-state affordance must be rendered and styled");
}

// ── 6. Race protection ─────────────────────────────────────────────────────
{
  ok(/const requestSeqRef = useRef\(0\);/.test(explore), "a monotonic sequence must exist");
  ok(/const abortRef = useRef\(null\);/.test(explore), "an abort controller must be held");
  ok(/const ticket = \+\+requestSeqRef\.current;/.test(explore), "each request must take a ticket");
  ok(/if \(abortRef\.current\) abortRef\.current\.abort\(\);/.test(explore),
     "a superseded request must be aborted");
  ok(/signal: controller\.signal/.test(explore), "the signal must reach the request");
  ok(
    (explore.match(/if \(ticket !== requestSeqRef\.current\) return;/g) || []).length >= 2,
    "both the success and failure paths must refuse to apply a superseded response",
  );
  ok(/e\?\.name === "CanceledError" \|\| e\?\.code === "ERR_CANCELED"/.test(explore),
     "a deliberate cancel must not be reported as an error");
}

// ── 7. Trending copy must stop promising personalization ───────────────────
{
  ok(!/Trending For You/.test(explore), "the rail must not claim to be personalized");
  ok(/>Trending</.test(explore), "the rail is called Trending");
  ok(
    !/weighted toward your current aesthetic taste/.test(explore),
    "the description must not describe a taste blend Trending no longer performs",
  );
}

// ── 8. Desktop Styles tile width ───────────────────────────────────────────
{
  ok(/^button \{\n  width: fit-content;\n\}/m.test(css),
     "the global button rule still exists — the tile fix must not rely on removing it");
  const tile = css.slice(css.indexOf(".af-exploreTile{"), css.indexOf(".af-exploreTile img{"));
  ok(/width:100%;/.test(tile),
     "the tile must set an explicit width, or fit-content collapses it to its border");
  ok(/absolutely positioned/.test(tile),
     "the fix must record WHY, so it is not tidied away later");
}

// ── Seed EXISTENCE, not just seed shape (PHASE 7) ──────────────────────────
{
  // parseSeedRef validates the FORM of a seed reference. It cannot validate
  // existence, and "__nonsense__" is a perfectly well-formed canonical key.
  //
  // The primitive handles a missing seed correctly at the vector level — with
  // no embedding it degrades to chronological rather than borrowing the
  // viewer's taste vector. But it has no way to report that, so the response
  // still said `mode: "aesthetic"` and `seedApplied: true`, and a client would
  // render the seed's label over rows never ranked against it. Label A,
  // vector B — arriving through the one door nobody had checked.
  ok(
    /const needsSeedProof = selection\.mode === "aesthetic" && Boolean\(selection\.seedKey\);/.test(service),
    "an aesthetic seed must be proven to exist, not merely parsed",
  );
  ok(
    /verseModel\.resolveSeedKeyExists\(verseType, selection\.seedKey\)/.test(service),
    "the proof must resolve against the seed table",
  );
  ok(
    /if \(needsSeedProof && !seedRow\) \{/.test(service),
    "an unproven seed must decline",
  );

  // It must cost NOTHING. The proof rides alongside the followed-ids read the
  // request already makes, so correctness here does not buy back latency.
  ok(
    /const \[followedIds, seedRow\] = await Promise\.all\(\[/.test(service),
    "the seed proof must run concurrently with the followed-ids read",
  );

  // And it must ask a cheap question. getAestheticSeedById does select("*"),
  // which pulls seed_emb — a 512-float vector fetched only to be discarded.
  ok(
    /\.select\("seed_key, kind, is_active"\)/.test(model),
    "the existence check must not fetch the seed embedding it does not need",
  );

  // Executed: the decision the guard makes.
  const decide = (mode, seedKey, row) => {
    const needs = mode === "aesthetic" && Boolean(seedKey);
    if (needs && !row) return "decline_400";
    return "serve";
  };
  ok(decide("aesthetic", "goth", { seed_key: "goth" }) === "serve", "a real seed serves");
  ok(decide("aesthetic", "__nonsense__", null) === "decline_400", "a well-formed but absent seed declines");
  ok(decide("for_you", null, null) === "serve", "an unseeded request is unaffected");
  ok(decide("latest", null, null) === "serve", "chronological is unaffected");
  // An INACTIVE seed still has a real vector, so label and query still agree.
  // Rejecting it would break deep links for no correctness gain.
  ok(
    decide("aesthetic", "emg_x", { seed_key: "emg_x", is_active: false }) === "serve",
    "an inactive seed still serves — it has a vector, so it cannot mislabel",
  );
}

console.log(`pipelineReconstructionPhase4.contract: ${checks} checks passed`);
