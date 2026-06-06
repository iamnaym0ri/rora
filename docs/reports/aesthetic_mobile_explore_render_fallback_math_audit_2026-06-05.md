# Aesthetic Mobile Explore Render Fallback + Ranking Math Audit

Date: 2026-06-05

## Summary

Implemented a frontend-only resilience fix for the Aesthetic Verse mobile Explore page. The page now keeps rendering usable Trending and Discover rails when `/verses/aesthetics/explore` returns sparse or unusable arrays, without changing backend contracts or database state.

Also audited the current backend ranking math for Trending and Discover aesthetics. The current math is functional, but it is not optimal for the product goal: Trending is too taste-weighted, and Discover aesthetics does not strongly enough target genuinely new or under-interacted clusters.

## Fixed

- Mobile Explore now falls back to `GET /verses/feed?mode=media&limit=10` when the explore payload has no openable trending posts.
- Editorial seed items are filtered out of the fallback Trending rail so tapping a fallback card still opens a real post focus item.
- Mobile Explore now falls back from empty `emergent` rows to the backend `tasteRow`, then to discovery rows, before using the existing local fallback aesthetics.
- The style rail label changes to `Discover aesthetics` when it is using fallback rows instead of true emergent rows.
- `OPEN_POST_FOCUS` from Explore now refuses editorial seed items instead of trying to open them as post IDs.
- Added focused Playwright coverage for sparse explore payloads.

## Partially Fixed

- The frontend no longer makes the rails appear dead when the explore endpoint is sparse or partially failed.
- The backend may still return only a small Discover aesthetics set because production currently has only 1 active emergent seed and sparse image/text embedding coverage for cluster discovery.

## Deferred

- No backend ranking formula was changed in this pass.
- No Supabase rows or migrations were changed.
- No broader screenshot baseline pass was run.

## Ranking Math Audit

### Trending

Current backend path: `backend-logic/verseArch/verseService.js#getAestheticExplore`.

Current scoring:

- With taste: `0.66 * tasteAffinity + 0.22 * engagementNorm + 0.12 * recency`
- Without taste: `0.88 * engagementNorm + 0.12 * recency`

Problems:

- A feed item can become "trending" mostly because it matches the viewer's taste. That is better described as personalized recommendation, not trend.
- Engagement is normalized only within the current candidate pool, so scores can shift depending on what rows happened to be fetched.
- Recency has a 96-hour half-life and only 12% weight, so older engaged posts can linger too long.
- Saves/shares and hide/downstream negative signals are not clearly part of the score.
- No author/aesthetic diversity cap prevents the rail from collapsing into visually repetitive results.

Recommended backend fix:

- Compute a base trend score first, then use taste only as a reranker.
- Suggested shape:
  - `engagementVelocity = log1p(2*likes + 3*comments + 4*saves + 0.25*views) / sqrt(ageHours + 2)`
  - `freshness = exp(-ageHours / 36)`
  - `trendScore = 0.68*engagementVelocity + 0.22*freshness + 0.10*qualityFloor`
  - `finalScore = 0.78*trendScore + 0.17*tasteAffinity + 0.05*diversityBonus - seenPenalty - hiddenPenalty`
- Apply light caps: max 2 posts per author and max 3 posts per primary aesthetic in the rail.

### Discover Aesthetics

Current scoring:

- Merges active DB emergent seeds with farthest-first embedding picks.
- Ranks with tag overlap, embedding affinity, and a novelty constant.

Problems:

- The formula rewards overlap with existing taste, but the desired product behavior is "new clusters or clusters the user has not interacted with."
- `novelty` is mostly a fixed kind bonus, not a measured distance from the user's interaction history.
- Embedding-derived discovery depends on image/text embeddings; production had sparse `img_emb`/`txt_emb` coverage during this audit.
- Cluster strength/cohesion and available post count are not explicit ranking factors.

Recommended backend fix:

- Track the user's interacted aesthetics and recent exposure set, then score cluster candidates by measured novelty plus enough bridge affinity to avoid random results.
- Suggested shape:
  - `noveltyToUser = 1 - max(sim(seedEmb, userRecentTasteEmb), tagOverlap(seedTags, userTasteTags))`
  - `bridgeAffinity = max(sim(seedEmb, userLongTermTasteEmb), tagOverlap(seedTags, adjacentTasteTags))`
  - `clusterStrength = normalized(clusterSize * cohesion * activePostCount)`
  - `freshness = exp(-clusterAgeHours / 168)`
  - `score = 0.38*noveltyToUser + 0.24*clusterStrength + 0.18*bridgeAffinity + 0.12*freshness + 0.08*visualDiversity`
- Penalize clusters already searched, tapped, hidden, or heavily represented in the viewer's recent feed.
- Keep a bridge-affinity floor so discovery is surprising but not irrelevant.

## Files Touched

- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneExplore.jsx`
- `rora-frontend/tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts`
- `docs/reports/aesthetic_mobile_explore_render_fallback_math_audit_2026-06-05.md`

## Verification

- Passed: `npx eslint src/verses/aestheticPhone/AestheticPhoneExplore.jsx`
- Passed: `npx playwright test tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts --grep "Explore falls back|Explore users segment"`
- Passed: `git diff --check -- rora-frontend/src/verses/aestheticPhone/AestheticPhoneExplore.jsx rora-frontend/tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts`

## Audit Mismatch Items

- The current UI has Trending posts and Discover aesthetics. It does not have a separate Discover posts rail.
- The ranking math improvement is proposed, not implemented, because this pass was scoped to the render issue first.
