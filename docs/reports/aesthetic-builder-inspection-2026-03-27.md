# Aesthetic Builder Inspection

## Summary
- This report supersedes the earlier inspection that targeted the wrong subsystem.
- The actual durable weekly builder logic lives in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js).
- That script does implement a real emergent-to-canonical pipeline:
  - it finds unclassified visual clusters
  - mints them as active `emergent` rows in `public.verse_aesthetics_seed`
  - promotes stable, large, cohesive emergents to `canonical`
  - reclassifies matched post and seed-asset feature rows onto the promoted canonical key
- Aesthetic Discovery in Aesthetic Verse does not use a hardcoded backend canonical list. It reads active aesthetics from the DB, so newly promoted canonicals become eligible for the discovery rail automatically.
- There are still two important caveats:
  - the in-memory canonical registry used for text-side aesthetic matching refreshes every 5 minutes
  - the frontend has a static fallback list if the discovery API fails, so new canonicals will not appear in fallback mode until that fallback is updated

## Actual Cron Target
- The durable builder is [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L1).
- The script is designed to run as its own service cron and its header comment describes the intended flow:
  - rotate stale emergents
  - pull posts with `top_aesthetic IS NULL`
  - cluster by embedding similarity
  - create emergent seeds
  - promote stable/strong emergents to canonical on later runs
- The script writes a run summary into `public.verse_aesthetic_builder_runs` via [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L620).

## Live State Inspected
- Read-only inspection of the live `public.verse_aesthetics_seed` table on 2026-03-27 showed:
  - `6` active `canonical` rows
  - `0` active `emergent` rows
- The active canonicals currently present are:
  - `goth`
  - `grunge`
  - `pink`
  - `scene`
  - `softgirl`
  - `y2k`
- That means the code supports durable emergents, but none were active in the live registry at inspection time.

## How The Builder Determines A New Aesthetic Should Form
### 1. Candidate pool selection
- The builder does not start from all content.
- It starts from `public.verse_builder_feature_sources` in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L248).
- A row is eligible only if it is:
  - in the requested `verse_type`
  - still unclassified: `top_aesthetic is null`
  - embedded: `img_emb is not null`
  - recent enough for the active window
- By default the pool is post-only, but seed assets can be included if `INCLUDE_SEED_ASSETS` is enabled in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L80) and [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L264).
- This means a “new aesthetic” is formed only from content the system could not already assign to an existing canonical aesthetic.

### 2. Similarity graph construction
- The script loads the candidate pool, parses embeddings, and builds a union-find clustering graph in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L657).
- For each candidate, it runs a pgvector nearest-neighbor query against the same unclassified pool in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L269).
- It links two items only when similarity clears `LINK_SIM_THRESH`, configured at [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L78).
- After graph construction, the script takes connected components and drops any group smaller than `MIN_CLUSTER_SIZE` from [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L67) and [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L724).

### 3. Cluster cohesion and novelty gates
- Passing the size gate is not enough.
- For each candidate cluster, the script computes:
  - a centroid embedding
  - similarity statistics between members and the centroid
  - nearest existing canonical aesthetics
- It then rejects clusters if:
  - there are no usable stats
  - `p10 < MIN_EMERGENT_P10`
  - `mean < MIN_EMERGENT_MEAN` when that mean gate is enabled
  - nearest canonical similarity is too high: `bestCanonSim >= NOVELTY_MAX_CANON_SIM`
- Those gates are enforced in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L790).
- This is the real answer to “how it determines to form a new aesthetic”:
  - large enough cluster
  - cohesive enough cluster
  - novel enough cluster relative to existing canonical aesthetics

### 4. Naming and durable emergent upsert
- Once a cluster passes size, cohesion, and novelty gates, the script:
  - derives a stable `seed_key` from the centroid
  - optionally calls an external naming API
  - falls back to a derived readable name if needed
  - stores sample source metadata, cohesion stats, nearest canonical info, and run tracking into `meta`
- It then upserts the cluster into `public.verse_aesthetics_seed` as `kind='emergent'` through [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L305) and [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L937).
- Stability is tracked by incrementing:
  - `runs_seen`
  - `first_seen_at`
  - `last_seen_at`
- That means emergents are not ephemeral in this cron path. They are durable registry rows with memory across runs.

### 5. Rotation of stale emergents
- After writing current-run emergents, the script deactivates previously active emergents that were not refreshed in this run using [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L234) and [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L953).
- So the builder’s emergent layer is intentionally refreshed and pruned over time, not accumulated forever.

## How The Builder Determines Promotion From Emergent To Canonical
### 1. Promotion source set
- The promotion pass starts after the emergent-writing phase in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L958).
- It reads active `emergent` rows from `public.verse_aesthetics_seed` and evaluates them one by one.

### 2. Promotion gates
- An emergent is not promoted unless it clears all of these gates:
  - `runs_seen >= PROMOTE_MIN_RUNS`
  - `member_count >= PROMOTE_MIN_SIZE`
  - `stats.p10 >= PROMOTE_MIN_P10`
  - `seed_emb` exists
- These thresholds come from:
  - [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L85)
  - [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L86)
  - [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L87)
- The actual gate checks are in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L981).

### 3. Duplicate-canonical merge protection
- Even if an emergent clears the size and stability thresholds, it is still checked against the nearest existing canonical aesthetic.
- If the nearest canonical similarity is at or above `PROMOTE_CANON_DUP_SIM`, the builder does not promote it.
- Instead it deactivates the emergent as a merge into the existing canonical via [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L358) and [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L996).
- This is the builder’s dedupe guard against canonicals that are effectively the same concept.

### 4. Canonical promotion and source reclassification
- If the emergent passes the thresholds and is not treated as a duplicate, the builder promotes it by updating the row to `kind='canonical'` through [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L346) and [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L1004).
- Immediately after promotion, it reclassifies cluster member sources in [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js#L571):
  - `public.verse_feed_post_features.top_aesthetic`
  - `public.verse_seed_asset_features.top_aesthetic`
- That means promotion is not only a registry change. It also pushes the newly canonical aesthetic back into post and seed-asset feature classification state.

## How Aesthetic Discovery Picks Up New Canonicals
### 1. Discovery endpoint reads the DB registry directly
- Aesthetic discovery is built in [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js#L9133).
- It fetches active aesthetics using `getAllActiveAesthetics(...)` in [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js#L9153) and [verseModel.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseModel.js#L1368).
- That means newly promoted canonicals become eligible for discovery as soon as they are active rows in `public.verse_aesthetics_seed`.
- Discovery does not need a separate hardcoded backend allowlist update.

### 2. How discovery mixes canonicals into the filter rail
- The discovery endpoint scores each active aesthetic against the user’s taste vector using:
  - direct key match
  - tag overlap
- That scoring logic is in [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js#L9156).
- Selection behavior:
  - if the user has little or no taste state, the endpoint sorts canonicals before emergents in [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js#L9189)
  - if the user has taste state, it builds an aligned half and an exploratory half, preferring emergents first in the exploratory pool in [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js#L9195)
- So a new canonical is added to the same discovery pool as the rest of the canonicals and competes on the same scoring rules.

### 3. Frontend discovery rail behavior
- The frontend discovery rail is [aestheticDiscovery.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\aestheticDiscovery.jsx).
- It calls `/verses/aesthetic/discovery` via the configured endpoint at [aestheticDiscovery.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\aestheticDiscovery.jsx#L168).
- It normalizes and renders whatever the API returns, using `normalizeDiscoveryList(...)` at [aestheticDiscovery.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\aestheticDiscovery.jsx#L103) and [aestheticDiscovery.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\aestheticDiscovery.jsx#L209).
- Clicking one of those items applies the same aesthetic filter action via [aestheticDiscovery.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\aestheticDiscovery.jsx#L433).
- From the normal successful API path, a newly promoted canonical will appear alongside the rest of the canonical filter cards as soon as the endpoint includes it.

## Important Caveats
### Canonical classifier refresh lag
- The in-memory canonical registry used by the verse service refreshes every 5 minutes in [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js#L57) and [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js#L222).
- That refresh only loads canonical rows through `getActiveCanonicalAesthetics(...)`.
- Practical implication:
  - discovery can show a newly promoted canonical immediately from the DB-backed endpoint
  - but text-side classification vocabulary and other canonical-cache consumers may lag until the next refresh cycle

### Static frontend fallback rail
- The frontend still has a hardcoded fallback list in [aestheticDiscovery.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\aestheticDiscovery.jsx#L8).
- If the discovery API fails, the UI shows that fallback list instead of the live DB-backed list in [aestheticDiscovery.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\aestheticDiscovery.jsx#L580).
- Practical implication:
  - new canonicals do show up in the normal healthy path
  - they do not show up in fallback mode unless the fallback list is updated too

### Runtime emergent suggestions still exist
- The weekly builder is the durable emergent pipeline, but the verse service also still has a runtime emergent generator in [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js#L934).
- That runtime generator is a separate path used for explore-style emergent suggestions.
- It is not the same thing as the durable cron-backed registry mutation path in `aestheticBuilder/discoverEmergentSeeds.js`.

## Direct Answer
- How does the builder determine to form a new aesthetic?
  - It clusters recent unclassified embedded sources, then only mints a new emergent aesthetic when the cluster is large enough, cohesive enough, and not too close to an existing canonical.
- How does it determine to promote emergent to canonical?
  - It requires enough repeated appearances across runs, enough members, enough cohesion, and no near-duplicate canonical conflict.
- When a new canonical is added, how does Aesthetic Discovery include it among canonical filters?
  - The discovery endpoint reads active aesthetics from `public.verse_aesthetics_seed`, scores them with the user’s taste profile, and the frontend renders those returned rows into the same filter rail as the other aesthetics.

## Fixed
- The inspection target is now corrected. This report is based on the real weekly cron script in `aestheticBuilder/`.

## Partially Fixed
- The earlier report was incomplete because it analyzed the runtime verse-side mechanisms without the real cron target.
- That analytical gap is corrected here, but the old conclusion was materially wrong about autonomous promotion until this reinspection.

## Deferred
- No code changes were made to the builder, discovery, or frontend in this pass.
- I did not inspect Railway’s external schedule configuration directly. The user-supplied statement that this runs weekly was accepted as operational context, while the code inspection focused on the cron payload itself.

## Audit Mismatch
- Live DB inspection confirmed the registry shape and current active rows, but there were no active emergents at the time of inspection, so the promotion path was validated from code rather than by observing a live promoted row in-flight.
- The repo still contains a separate runtime emergent generation path in `verseService.js`, so product behavior can reflect both durable cron-backed emergents and temporary runtime emergent suggestions depending on the endpoint.

## Verification
- Repository inspection:
  - [discoverEmergentSeeds.js](c:\Users\Joshua\projects\rora\aestheticBuilder\discoverEmergentSeeds.js)
  - [verseService.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseService.js)
  - [verseModel.js](c:\Users\Joshua\projects\rora\backend-logic\verseArch\verseModel.js)
  - [aestheticDiscovery.jsx](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\aestheticDiscovery.jsx)
  - [042_seed_assets_editorial_lane.sql](c:\Users\Joshua\projects\rora\backend-logic\migrations\042_seed_assets_editorial_lane.sql)
- Live DB inspection via the repo-configured `DATABASE_URL`:
  - counts by `kind` and `is_active`
  - sample active rows
  - column inspection for `public.verse_aesthetics_seed`
- No tests or builds were run because this was a read-only inspection and report correction pass.
