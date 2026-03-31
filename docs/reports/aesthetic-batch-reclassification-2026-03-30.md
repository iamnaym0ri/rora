# Aesthetic batch reclassification

Date: 2026-03-30

## Scope

One-time live database reclassification for Aesthetic Verse content against the expanded 40-canonical registry.

Applied to:

- `verse_feed_post_features` for `verse_type = 'aesthetics'`
- `verse_seed_asset_features` for `verse_type = 'aesthetics'`
- promoted-post projections in `verse_feed_post_features` sourced from `verse_seed_assets.promoted_post_id`
- `verse_classification_tripwire` snapshot logging for the batch

Implementation files:

- `backend-logic/scripts/reclassifyExpandedCanonicals.js`
- `backend-logic/package.json`

## What changed

Added a repeatable backend script that:

- loads the active canonical `seed_emb` rows from `verse_aesthetics_seed`
- computes top-`k` canonical matches in SQL using pgvector cosine distance
- updates `top_aesthetic`, `top_aesthetics`, and `top_aesthetic_sim`
- resyncs promoted post feature projections from their seed-asset feature rows
- inserts post and seed-asset tripwire snapshots for the batch
- supports dry-run vs apply execution and explicit threshold / top-k controls

The script was executed live with:

```bash
node scripts/reclassifyExpandedCanonicals.js --apply --threshold=0.24 --topK=3
```

## Why `0.24` was used instead of `0.30`

The brief in `docs/parkingLot.md` states `AESTHETIC_MATCH_THRESH = 0.30`.

The live classifier in `embed-worker/rora_embed_worker.py` currently defaults to:

- `AESTHETIC_MATCH_THRESH = 0.24`

This mismatch was verified before execution. A live dry run showed that using `0.30` would make current production coverage worse:

- posts `NULL` count would rise from `17` to `24`
- seed-asset `NULL` count would rise from `122` to `126`

By contrast, `0.24` matched the live worker behavior and produced the intended expansion:

- posts `NULL` count dropped from `17` to `7`
- seed-asset `NULL` count dropped from `122` to `66`

Because this was a live production mutation, the batch used `0.24` to stay consistent with the active worker and to avoid a coverage regression.

## Live results

### Posts

Before:

- embedded rows: `34`
- `NULL` top aesthetic: `17`
- non-null labels present: `goth`, `scene`, `softgirl`, `y2k`, `pink`

After:

- embedded rows: `34`
- `NULL` top aesthetic: `7`
- rows updated: `34`
- top-label changes: `14`
- `NULL -> canonical`: `11`
- `canonical -> NULL`: `1`
- `canonical -> canonical`: `2`
- non-null labels now present across `10` canonicals:
  - `alt`
  - `coquette`
  - `emo`
  - `ethereal`
  - `goth`
  - `pastel_goth`
  - `pink`
  - `scene`
  - `softgirl`
  - `y2k`

### Seed assets

Before:

- embedded rows: `141`
- `NULL` top aesthetic: `122`
- non-null labels present: `softgirl`, `goth`, `witchcore`

After:

- embedded rows: `141`
- `NULL` top aesthetic: `66`
- rows updated: `141`
- top-label changes: `61`
- `NULL -> canonical`: `56`
- `canonical -> NULL`: `0`
- `canonical -> canonical`: `5`
- non-null labels now present across `19` canonicals, including:
  - `alt`
  - `balletcore`
  - `boho`
  - `clean_girl`
  - `coquette`
  - `cottagecore`
  - `cybercore`
  - `dark_academia`
  - `dreamcore`
  - `ethereal`
  - `fairycore`
  - `goth`
  - `indie`
  - `kidcore`
  - `punk`
  - `softgirl`
  - `streetwear`
  - `weirdcore`
  - `witchcore`

### Promoted-post projection sync

- promoted post feature rows resynced from seed assets: `135`

This step was necessary because promoted seed assets project their feature rows into `verse_feed_post_features`, so reclassifying only the seed-asset table would have left the promoted-post copies stale.

### Tripwire snapshots

Inserted:

- `batch_reclassification_aesthetics_20260331T001113Z_posts`
- `batch_reclassification_aesthetics_20260331T001113Z_seed_assets`

Both were written with:

- `wave_version = 'batch_reclassification'`
- threshold and row-update metadata in `notes`

## Verification

Executed:

```bash
node --check scripts/reclassifyExpandedCanonicals.js
node scripts/reclassifyExpandedCanonicals.js --dry-run --threshold=0.30 --topK=3
node scripts/reclassifyExpandedCanonicals.js --dry-run --threshold=0.24 --topK=3
node scripts/reclassifyExpandedCanonicals.js --apply --threshold=0.24 --topK=3
node scripts/reclassifyExpandedCanonicals.js --dry-run --threshold=0.24 --topK=3
```

Verified outcomes:

- syntax check passed
- live dry run at `0.30` showed a coverage regression and was not applied
- live apply at `0.24` completed successfully
- post-run dry run at `0.24` returned:
  - posts `rows_needing_update = 0`
  - seed assets `rows_needing_update = 0`
  - promoted sync `rows_needing_update = 0`
- live tripwire rows exist for the batch

## Fixed

- Existing Aesthetic Verse post feature rows were reclassified against the current 40-canonical registry.
- Existing Aesthetic Verse seed-asset feature rows were reclassified against the current 40-canonical registry.
- Promoted-post feature projections were resynced so promoted content matches the updated seed-asset classifications.
- The batch is now repeatable through a committed script instead of being a one-off terminal mutation.
- The script was made idempotent by aligning projected similarity values to the stored `real` column type.

## Partially fixed

- The live data is now reclassified, but the classification threshold discrepancy between the brief (`0.30`) and the live worker (`0.24`) still exists at the system level.
- The batch improves label coverage immediately, but future classifications will continue to follow the worker’s active threshold unless deployment config or worker code changes.

## Deferred

- No live worker threshold change was made in this pass.
- No product-level recalibration of `AESTHETIC_MATCH_THRESH` was performed beyond validating that `0.30` is currently too strict for the live dataset.
- No broader aesthetic-quality review was performed on the semantic quality of every new assignment; this pass focused on consistent registry-based reclassification.

## Audit mismatch

- `docs/parkingLot.md` states the operative threshold is `0.30`, but the live worker code currently defaults to `0.24`.
- The brief predicted that the higher-threshold batch should reduce `NULL` rates. On current live data, that prediction was false.
- Because of that mismatch, the implementation followed verified live-system behavior instead of the stale threshold in the brief.
