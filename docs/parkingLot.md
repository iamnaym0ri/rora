Implement a second-pass upgrade to the licensed asset fetcher for Rora Aesthetic Verse.

## Context

The current Pexels-based fetcher works for insertion and queueing, but it has two major problems:

1. It was originally missing worker wake logic after enqueue
2. It keeps rediscovering the same results because it is not novelty-aware enough

The product goal is NOT to keep fetching the same handful of aesthetics or the same top search results forever.
The goal is to build a broad, rotating, novelty-aware imported seed corpus so the algorithm and builder can see many different aesthetic clusters and classify across a wide aesthetic space.

We are Pexels-only for now.
Openverse remains disabled.

## What I want now

Upgrade the fetcher logic so that each run produces a fresh, diverse, rotating batch across many aesthetics and does not keep hammering the same first-page results.

Also add/fix worker wake logic so the queued seed jobs are actually processed automatically after enqueue.

Do NOT rewrite unrelated systems.
Do NOT remove dedupe.
Do NOT collapse imported assets into normal posts.

---

## Requirements

### 1. Fix worker wake logic
After the fetcher finishes inserting new seed assets and queue rows, it must attempt to wake the embedding worker automatically.

Use env vars:
- `EMBED_WORKER_URL`
- `EMBED_WORKER_TOKEN`

Implement a post-enqueue call to the worker process endpoint, matching the existing worker auth pattern already used elsewhere in the repo if possible.

Behavior:
- if no new jobs were inserted, skip the wake call
- if new jobs were inserted, call the worker process endpoint
- log wake success/failure clearly
- do not crash the whole cron if the wake call fails, but surface it loudly in logs

### 2. Keep Pexels-only
Do not add Openverse support in this pass.
Respect:
- `FETCH_SOURCE_PEXELS_ENABLED=true`
- `FETCH_SOURCE_OPENVERSE_ENABLED=false`

### 3. Add novelty-aware fetch rotation
This is the main task.

The fetcher must stop behaving like:
- same few queries
- same page
- same top results
- same duplicates forever

Instead, it must deliberately rotate across:
- many aesthetic families
- many query variants within each family
- advancing pages/cursors
- recently used vs not recently used queries

### 4. Build a rich aesthetic seed registry
Replace the narrow hardcoded or shallow query seed setup with a richer registry of aesthetic families and query variants.

Build a maintainable registry structure for Pexels queries, something like:

- `grunge`
- `goth`
- `scene`
- `cybercore`
- `y2k`
- `dark academia`
- `light academia`
- `egirl`
- `emo`
- `punk`
- `soft girl`
- `coquette`
- `alt fashion`
- `streetwear`
- `minimalist`
- `rustic`
- `cottagecore`
- `fairycore`
- `angelcore`
- `weirdcore`
- `dreamcore`
- `kidcore`
- `vaporwave`
- `synthwave`
- `techwear`
- `boho`
- `indie sleaze`
- `vintage`
- `retro pop`
- `editorial fashion`
- `industrial`
- `romantic goth`
- `dark feminine`
- `maximalist`
- `clean girl`
- `soft grunge`
- `mall goth`
- `goblincore`
- `clowncore`
- `metalhead`
- `preppy`
- `avant garde fashion`
- `harajuku`
- `visual kei`
- `luxury streetwear`
- `baroque interior`
- `moody interior`
- `cyberpunk fashion`
- `urban decay`
- `neon nightlife`
- `romantic academia`
- `witchy fashion`
- `pastel goth`
- `biker style`
- `rockstar aesthetic`
- `old money`
- `futurist style`
- `editorial portrait`
- `underground club fashion`

Each family should support multiple query variants, not just one exact string.
Examples:
- `"dark academia outfit"`, `"dark academia fashion"`, `"dark academia aesthetic"`, `"dark academia room"`
- `"goth outfit"`, `"goth makeup"`, `"goth fashion editorial"`, `"goth room decor"`
- `"cybercore fashion"`, `"cyberpunk streetwear"`, `"neon futuristic outfit"`, `"digital dystopia style"`

Do not hardcode just 5 aesthetics. Make the registry broad and easy to extend.

### 5. Add fetch-state persistence
Add a small persistence layer so the fetcher remembers where it left off instead of starting from the same place every time.

Implement either:
- a new table like `verse_seed_fetch_state`
or
- another clean persistent state mechanism already consistent with the repo

Preferred approach:
Create a new DB table.

Suggested shape:
- `id`
- `source_platform`
- `verse_type`
- `family_key`
- `query_variant`
- `last_page`
- `last_run_at`
- `duplicate_streak`
- `cooldown_until`
- `times_used`
- `last_result_count`
- `created_at`
- `updated_at`

Unique key around:
- `source_platform`
- `verse_type`
- `family_key`
- `query_variant`

Use it to remember which page/variant was used recently.

### 6. Rotation logic
Each fetch run should:

#### A. Choose a rotating subset of aesthetic families
Not the same families every run.

Implement something like:
- weighted round-robin
- least-recently-used family selection
- or another deterministic novelty-first selection

#### B. Choose a query variant within each family
Prefer variants that:
- were used least recently
- are not on cooldown
- have not recently produced duplicate-heavy results

#### C. Advance pages
Do NOT keep fetching page 1 forever.

For each selected query variant:
- use the remembered page
- if results are mostly duplicates, advance page
- if page is exhausted or poor quality, rotate the variant or family
- persist the new page/state

#### D. Fill the run with unique assets
Keep fetching across families/variants/pages until:
- `FETCH_MAX_PER_RUN` unique inserts are achieved
or
- attempt budget is exhausted

### 7. Duplicate-heavy fallback logic
Implement smarter fallback behavior.

If a query/page returns mostly duplicates:
- increment duplicate streak
- advance page
- if still duplicate-heavy after several attempts, put that variant on cooldown
- move to another variant/family

Do not keep wasting a full daily run on the same dead search branch.

### 8. Diversity constraints per run
Each run should not end up dominated by one family.

Add soft constraints like:
- cap inserts per family per run
- ensure multiple families are represented
- prefer diversity before depth

This matters because the goal is algorithm training breadth, not just a grunge landfill.

### 9. Keep dedupe intact
Do not remove dedupe logic.
We want novelty through better exploration, not duplicate garbage.

### 10. Normalize `verse_type`
Fix the existing mismatch so this flow consistently uses:
- `verse_type = 'aesthetics'`

Do not leave some paths using `aesthetic` and others using `aesthetics`.

### 11. Logging
Improve logs so each run clearly reports:
- selected families
- selected query variants
- pages used
- discovered count
- inserted count
- skipped count
- duplicates encountered
- cooldowns applied
- whether worker wake was attempted
- whether worker wake succeeded

The logs should make it obvious whether novelty progression is working.

### 12. Configurability
Keep the system configurable.

Useful env/config:
- `FETCH_MAX_PER_RUN`
- `FETCH_VARIANTS_PER_RUN`
- `FETCH_FAMILIES_PER_RUN`
- `FETCH_DUPLICATE_STREAK_LIMIT`
- `FETCH_VARIANT_COOLDOWN_HOURS`
- `FETCH_MAX_PAGE_PER_VARIANT`
- `FETCH_MAX_ATTEMPTS_PER_RUN`
- `EMBED_WORKER_URL`
- `EMBED_WORKER_TOKEN`

Keep defaults sensible for production.

### 13. Safety / scope
Do not touch unrelated post logic.
Do not touch curated feed blending unless required by the verse_type fix.
Do not redesign the frontend.
This pass is specifically about:
- wake logic
- novelty rotation
- better ingestion breadth

---

## Deliverables

Implement:
1. worker wake logic in the fetcher
2. novelty-aware family + variant rotation
3. persistent fetch state
4. page progression
5. duplicate-heavy fallback/cooldown logic
6. verse_type normalization to `aesthetics`
7. clearer fetch logs
8. any migration needed for fetch-state persistence

Also provide:
- exact files changed
- any migration file created
- any new env vars required
- concise explanation of the rotation algorithm
- what will now happen differently on run 1, run 2, run 3

---

## Important behavioral goal

After this change, repeated daily runs should no longer just rediscover the same first 20 assets.
They should walk the Pexels search space in a broader rotating way across many aesthetics and variants, while preserving dedupe and waking the worker automatically after enqueue.

Execute now.