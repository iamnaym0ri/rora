# Aesthetic Discovery Novelty Ranking Report

Date: 2026-06-05

## Summary

Updated Aesthetic Verse discovery ranking so discovery surfaces prefer aesthetics and emergent clusters the user has not recently interacted with, while keeping enough taste bridge that recommendations remain relevant.

Trending was intentionally left taste-relevant. The product goal is not global viral trending; it is trending within the user's taste range.

## Fixed

- Replaced the old emergent discovery score, which mostly rewarded taste overlap, with a novelty-oriented score.
- Discovery now reads recent `verse_feed_events` for the viewer and builds positive and negative recent interaction vectors.
- `hide`/negative events now penalize matching discovery candidates.
- Recent positive interactions penalize matching discovery candidates, so the surface is less likely to repeat aesthetics the user just engaged with.
- Cluster strength now considers DB cluster metadata, matched post volume, matched post engagement, and source-post engagement where available.
- Freshness now uses seed `updated_at` or source post timestamps.
- `GET /verses/aesthetics/explore` keeps the same response contract, but ranks `emergent` with novelty, cluster strength, bridge affinity, freshness, diversity, seen penalty, and negative penalty.
- `GET /verses/aesthetic/discovery` now uses the same novelty-aware scoring across active canonical and emergent aesthetics.
- `verseModel` now selects `updated_at` for active aesthetic seed rows so freshness can be scored without a schema change.

## Partially Fixed

- Production currently has only 1 active emergent seed. The new scoring is ready for more clusters, but the visible breadth of the "Discover new aesthetics" rail still depends on the aesthetic builder producing active emergent seeds.
- Embedding-backed discovery still benefits from more `img_emb`/`txt_emb` coverage. The algorithm falls back to tags and metadata when embeddings are absent.

## Deferred

- No change was made to Trending formula because the requested product behavior is taste-relevant trending.
- No Supabase writes or migrations were made.
- No new persistence table was added for explicit cluster dismissals; the implementation uses existing feed events.

## Files Touched

- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `docs/reports/aesthetic_discovery_novelty_ranking_report_2026-06-05.md`

## Verification

- Passed: `node --check verseArch/verseService.js && node --check verseArch/verseModel.js`
- Passed: direct live-service invocation of `getAestheticExplore` for sampled Aesthetic user `214`; returned `12` trending posts and `1` emergent discovery row.
- Passed: direct live-service invocation of `getAestheticDiscovery` for sampled Aesthetic user `214`; returned `12` discovery rows.
- Passed: `git diff --check -- backend-logic/verseArch/verseService.js backend-logic/verseArch/verseModel.js`

## Audit Mismatch Items

- The backend currently has sparse emergent-cluster inventory, so this improves ranking quality more than row count.
- The previous report proposed making Trending more global; that recommendation is superseded by the clarified requirement that Trending should remain within the viewer's taste range.
