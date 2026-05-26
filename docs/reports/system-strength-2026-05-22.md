# System Strength After Recipe Persistence Pass

Date: 2026-05-22

Honest read on the state of the recipe ↔ database relationship after the
verse-recipe-instance persistence pass and the follow-up execution of the
seven architecture suggestions. Calibrated, not a marketing summary.

## Genuinely stronger

- The DB can finally **answer the brief's six questions** (which recipe, which
  variant, which starter, which rows came from it, drifted?, migrated?).
  Before, that information was implicit JSON in `verses.builder_config`.
  Now it's a normalized row with a partial-unique guard ensuring one
  active instance per verse.
- **Create is atomic.** The `create_verse_with_recipe_instance` RPC means
  a partial failure mid-create can't leave an orphan recipe instance,
  unstamped rooms, or rooms without a verse. Smoke-tested end-to-end
  against the live DB.
- **History is recoverable.** The 4 existing recipe verses were
  backfilled — no orphans, no ambiguous origins (all 38 rows classified
  cleanly).
- **Drift is computable in O(1)** via the SHA-256 manifest hash. The
  recipe catalog can now evolve and instances can detect they're stale
  without re-walking `starterStructure`.
- **Chat messages won't silently vanish anymore** for Channel Hub
  recipes — the `CHANNEL_ID_REQUIRED` gate closes that failure class at
  the API edge, not just at the routing layer.

## Still weak

- **Schema is ready on `rora_posts` / `verse_boards` / `verse_board_items`
  / `verse_channel_pins` / `verse_channel_access_requests` /
  `verse_dismissed_suggestions`, but the insert paths don't stamp
  `recipe_instance_id` yet.** Those columns are 100% NULL today. The DB
  is prepared for the relationship; the application isn't writing it.
- **The migrate endpoint is wired but untested.** No integration test,
  no smoke run. It will work or it won't; we don't know.
- **The frontend hasn't been touched.** `recipe_instance` in the create
  response, `drift` in `/recipeState`, the new `CHANNEL_ID_REQUIRED`
  error code — the UI doesn't consume any of these yet, so users don't
  see the strengthening yet.
- **Drift is computed on demand, not on a schedule.** If no owner hits
  `/recipeState`, `drift_state` on the instance row never updates.
- **Bigint widening is half-done.** `verse_recipe_instances.verse_id`
  is `bigint`, `verses.verse_id` is still `integer`. Postgres tolerates
  the mismatch (the FK works via implicit cast), but it is an
  inconsistency that should be reconciled in a focused pass.
- **SQL file history is gone from the repo.** Recoverable from `git
  log` on the deleted paths but no longer human-browsable. This was an
  explicit user directive but worth noting as a documentation cost.

## Where to point next

In priority order:

1. **Wire stamping into the insert paths** for posts, boards, board
   items, pins, access requests, and dismissed suggestions. Schema is
   ready; this is a 1–2 hour code change across `verseService.js` and
   `verseModel.js`.
2. **Write an integration test** that exercises `POST /verses/create`
   end-to-end and asserts the new `recipe_instance` shape in the
   response, plus a separate test for `POST /verses/:id/recipe/migrate`.
3. **Update the frontend** to consume `recipe_instance` and `drift` from
   `/recipeState`, and to surface `CHANNEL_ID_REQUIRED` as a meaningful
   error instead of a generic 400.
4. **Finish bigint widening (suggestion #7)** as its own focused pass:
   drop and reconstruct the 17 RLS policies that reference
   `verses.verse_id`, alter the 3 remaining `integer` columns, restore
   the policies from `pg_policies` snapshots.
5. **Optional:** a scheduled drift recomputation job that walks every
   active recipe instance and refreshes `drift_state` so the owner
   overview can show drift without first being hit by the owner.
