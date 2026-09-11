# Discovery Loop ranking — dormant by decision

`discoveryLoopRankingService.js` is complete, contract-tested, and **unreachable
in production**. That is deliberate, not an oversight, and this file records why
so the next reader does not "fix" it by wiring it up.

## What is actually true

- `getDiscoveryLoopRankedFeed(...)` has **no caller anywhere in the repository**
  outside `backend-logic/tests/discoveryLoopRankingServiceContract.mjs` and
  `backend-logic/scripts/discoveryLoopPhase5AdaptiveLiveProof.mjs`.
- Self-Verse feeds are served by `fetchSelfVerseFeedPool` →
  `all_verse_posts_with_users_and_likes_v2`, which never consults the ranker.
- `DISCOVERY_LOOP_RANKING_ENABLED` is therefore **moot**. The flag is checked
  only when a caller passes `respectFlag: true`, and there is no caller. "Default
  off" is doubly enforced by the absence of a call site.

So the ranker reads the Phase 4A signal tables and the Phase 4B feature tables,
and nothing reads the ranker.

## Why it stays dormant

Its inputs do not exist yet. Measured live:

| Table | Rows |
|---|---:|
| `self_verse_target_features` | **0** |
| `self_verse_media_clusters` | **0** |
| `self_verse_target_feature_jobs` | 2, both `pending`, oldest 2026-07-09 |

Wiring a ranker whose semantic inputs are empty would not produce adaptive
ranking. It would produce the *transparent lane ordering it already has*, routed
through several hundred lines of scoring that silently contribute nothing — and
the first symptom of a genuine defect would then be indistinguishable from
"features have not arrived yet".

Phase 6 fixed the **producer** (drain, lease reclaim, backoff, dead-letter,
coverage health). It deliberately did not wire the **consumer**.

## What has to be true before wiring it

1. `self_verse_target_features` is non-empty and growing for the verses in
   question — i.e. the drain from Phase 6 is actually deployed and running.
2. A per-verse **feature coverage** threshold is defined, and the ranker
   **fails open** to lane ordering below it. `getFeatureJobHealth()` in
   `selfVerseMediaFeatureModel.js` is the metric that makes that gate possible;
   it did not exist before Phase 6.
3. The output change is reviewed the way the Phase 2 feed cutover was — a
   before/after ranking diff on real data, not an assumption that adaptive is
   better.
4. Someone owns the product decision. This is a change to what members see in
   their own Verse, not a performance fix.

## What NOT to do

- Do not enable `DISCOVERY_LOOP_RANKING_ENABLED` expecting it to change
  anything. It cannot: nothing calls the gated function.
- Do not delete the service. It is correct, tested, and its inputs are now on a
  path to existing.
- Do not confuse it with **Recommendation V2**
  (`roraArch/services/recommendationV2Service.js`). That is a different scope —
  verse-level recommendations across the platform, live and healthy at
  `GET /rora/main/verses/recommendations`, measured p50 235 ms. The similar
  vocabulary is a naming hazard, not a relationship.
