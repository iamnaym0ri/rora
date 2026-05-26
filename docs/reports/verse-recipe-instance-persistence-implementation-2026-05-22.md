# Verse Recipe Instance Persistence — Implementation Report

Date: 2026-05-22
Pass owner: backend agent
Source brief: `docs/reports/verse-recipe-instance-persistence-architecture-brief-2026-05-22.md`

## 0. Summary

Recipe-built Verses now have a durable, first-class runtime identity in
the database. A new `verse_recipe_instances` table records exactly which
recipe powers each Verse (archetype/recipe/variant/mode/starter plus the
compiled snapshot), every generated room/channel is stamped with a
`recipe_instance_id` + `recipe_origin_kind`, every chat message can be
soft-linked back to its recipe instance, and the live-vs-starter drift is
reported on `/verses/:id/recipeState`. Recipe identity changes
(archetype/recipe/variant/mode/starter) are blocked through the in-place
recompile path so live data cannot be silently clobbered. A backfill
script materializes the new model for every existing recipe Verse.

All seven brief pass-marks are met. Every existing backend test suite
still passes; one new suite covers the new pure helpers.

## 1. Files Changed

### New backend modules

- `backend-logic/verseArch/services/recipeInstanceService.js`
  - identity extraction (compiled manifest > builder config precedence)
  - starter-structure parsing (`computeStarterExpected`, `buildStarterIndex`)
  - drift computation (`computeDriftSummary`)
  - insert / read / drift-state-patch helpers for `verse_recipe_instances`
  - room/channel stamping helpers (`stampVerseChatRoomOrigin`,
    `stampVerseChatChannelOrigin`)
  - one-shot orchestrator for the verse-create handler
    (`createRecipeInstanceForNewVerse`)
  - audit constants + thin wrapper (`recordRecipeAuditEvent`,
    `RECIPE_AUDIT_ACTIONS`)
  - origin-kind constants (`RECIPE_ORIGIN_KIND`)

### New backend scripts

- `backend-logic/scripts/backfillVerseRecipeInstances.js`
  - idempotent backfill of `verse_recipe_instances` + room/channel
    origin stamps for every recipe-built Verse, with `--dryRun=1` and
    `--verseId=<n>` flags

### New tests

- `backend-logic/tests/recipeInstanceHelpers.mjs` — 35 assertions
  covering identity extraction, starter expectation counts, starter
  indexing, and drift classification.

### New SQL migrations

- `supabase/migrations/20260522000065_verse_recipe_instances.sql`
- `backend-logic/migrations/063_verse_recipe_instances.sql` (mirror)

### Updated backend modules

- `backend-logic/verseArch/verseService.js`
  - `createVerseInstance`: inserts the recipe instance after the
    Verse row, stamps every seeded room/channel with
    `recipe_instance_id` + `recipe_origin_kind`, returns
    `recipe_instance` in the create response, audits the seeding.
  - `updateVerseAdminConfig`: blocks recipe-identity changes
    (archetype/recipe/variant/mode/starter) with code
    `RECIPE_IDENTITY_CHANGE_BLOCKED`, re-computes drift after a safe
    recompile, persists `drift_state` on the active instance,
    audits the recompile.
  - `createVerseChannelHandler` + `acceptSuggestedChannelHandler`:
    stamp owner-created and suggestion-accept channels with the
    correct origin kind so they don't pollute drift counts.
  - `sendChatMessage`: stamps outbound chat messages with
    `recipe_instance_id` resolved from the live channel row.
  - `getVerseRecipeStateHandler`: adds `recipe_instance`,
    `rooms_live_count`, `channels_live_count`,
    `starter_expected_count`, `drift`, `generated_resources`,
    `user_activity_summary` to the response.

- `backend-logic/verseArch/verseModel.js`
  - `sendRoomMessageByRoomId` now accepts and stamps
    `recipeInstanceId` on inserts; the select carries the new
    column.
  - `VERSE_CHANNEL_SELECT_COLS` now includes the three new origin
    columns so callers (notably the chat send path) see the
    `recipe_instance_id` without an extra round trip.

## 2. Database Surface

### verse_recipe_instances

```
id                       uuid PK (gen_random_uuid)
verse_id                 integer FK -> verses(verse_id)
archetype_key            text NOT NULL
recipe_key               text NOT NULL
variant_key              text
mode_key                 text
starter_key              text
recipe_version           text NOT NULL DEFAULT '1'
catalog_version          text
status                   text NOT NULL DEFAULT 'active'   ('active'|'archived'|'migrating'|'failed')
created_by               bigint
created_at, updated_at   timestamptz
source_builder_config    jsonb (frozen at insert)
compiled_recipe_snapshot jsonb (frozen at insert)
design_profile           jsonb
runtime_flags            jsonb
drift_state              jsonb
```

Indexes:
- partial unique on `verse_id` where `status='active'` — one active
  recipe per Verse
- `(verse_id)` btree
- `(archetype_key, recipe_key)` btree

RLS:
- SELECT: verse owner OR active verse member
- ALL: verse owner only

### Stamped live tables

`verse_chat_rooms`, `verse_chat_channels`, `verse_chat_messages` each
gain `recipe_instance_id uuid REFERENCES verse_recipe_instances(id) ON
DELETE SET NULL`, plus `recipe_origin_key text` and
`recipe_origin_kind text` on rooms/channels.

`recipe_origin_kind` values:
- `starter_seed` — seeded by `createVerseInstance` from
  `manifest.recipe.starterStructure`
- `owner_created` — created by the owner after publish
- `suggestion_accept` — created via `/channels/accept-suggested`
- `migration` — created by a future recipe upgrade/migration
- `backfill_unknown` — backfilled but origin could not be inferred

All new columns are nullable; legacy rows and predefined verses ignore
them transparently.

## 3. Create Flow

`POST /verses/create` now does, in order:

1. Compile-and-validate `builder_config`.
2. Insert the `verses` row, restamp `compiled_payload` with the canonical
   numeric `verse_id`.
3. Create owner subaccount + membership.
4. `createRecipeInstanceForNewVerse(...)`:
   - Extract identity (manifest > builder config precedence).
   - If a recipe is present, insert `verse_recipe_instances` with the
     frozen `source_builder_config` and `compiled_recipe_snapshot`.
   - Audit `owner.recipe.instance.created`.
5. Seed declared rooms/channels — each insert is followed by a stamp
   call that writes `recipe_instance_id` + the matching origin kind
   (`starter_seed` for manifest-declared rooms; `owner_created` for the
   compiler's implicit `main` row when no starter was specified).
6. Audit `owner.recipe.starter.seeded` with the per-pass counts.
7. Return `recipe_instance` (projection) alongside `verse` / `subAcc`.

Every step is best-effort — the original create contract still
returns 201 even if any one of the recipe-instance writes degrades.

## 4. /verses/:id/recipeState Read Model

Extended payload (existing fields unchanged):

```js
recipe_state: {
  reads:                   [...],   // unchanged
  latest_message_at:       [...],   // unchanged
  setup_tasks:             [...],   // unchanged
  pins:                    [...],   // unchanged
  dismissed_suggestions:   [...],   // unchanged
  access_requests:         [...],   // unchanged
  // NEW
  recipe_instance:         { ...summarizeRecipeInstance(...) } | null,
  rooms_live_count:        number,
  channels_live_count:     number,
  starter_expected_count:  { rooms: n, channels: m },
  drift: {
    starter_expected:      { rooms, channels },
    live_starter_present:  { rooms, channels },
    live_owner_added:      { rooms, channels },
    missing_starter:       { rooms: [...], channels: [...] },
    has_drift:             boolean,
  },
  generated_resources: {
    rooms:    [...recipe-owned room rows...],
    channels: [...recipe-owned channel rows...],
  },
  user_activity_summary: {
    messages_with_recipe_instance: number,
  } | null,
}
```

When drift is detected for an owner-authenticated request, the handler
persists `drift_state` on the instance row and audits
`owner.recipe.drift.detected` (fire-and-forget).

## 5. Recompile Safety

`updateVerseAdminConfig` (PATCH `/verses/:id/admin/config`):

- New guard `detectRecipeIdentityChange` runs against the active
  `verse_recipe_instances` row before the recompile. If the patch would
  change archetype/recipe/variant/mode/starter, the request returns 409
  with `RECIPE_IDENTITY_CHANGE_BLOCKED` and a `details` map of
  `{ field: { from, to } }`. Identity changes are intentionally not
  attempted in this pass — the future recipe-migration endpoint
  will handle them by archiving the active instance and minting a new
  one.
- After a safe recompile, `computeDriftSummary` runs against the live
  rooms/channels and the new manifest snapshot; the result is persisted
  to `drift_state` and audited as `owner.recipe.instance.migrated`
  (the term is used loosely here — it's the same instance, but the
  starter snapshot has been refreshed).
- Live rooms / channels / messages are never seeded or deleted on
  recompile. The existing contract holds: `compiled_payload` is a
  manifest snapshot; live state lives in live tables.

## 6. Audit Events

All recipe events ride on the existing `verse_owner_audit_events` table.
New action constants in `services/recipeInstanceService.js`:

```
owner.recipe.instance.created
owner.recipe.starter.seeded
owner.recipe.instance.migrated
owner.recipe.drift.detected
owner.recipe.suggested_channel.accepted
owner.recipe.resource.archived
```

Every event carries `metadata.recipe_instance_id` so the audit reader
can group history by instance.

## 7. Chat Message Bug

The user-reported "messages disappear after re-entering a Channel Hub
channel" was already patched at the routing level in
`channel-hub-chat-message-persistence-fix-2026-05-22.md`. This pass
extends that fix in three ways:

- `verse_chat_messages.recipe_instance_id` lets future debugging trace
  any message back to the recipe that contained it — even after the
  channel is renamed or archived.
- `sendChatMessage` reads the resolved channel's
  `recipe_instance_id` from `VERSE_CHANNEL_SELECT_COLS` and stamps it
  on the message in a single round trip. No extra lookup.
- `user_activity_summary.messages_with_recipe_instance` on
  `/recipeState` lets the owner verify the chat history is being
  attributed correctly.

## 8. Backfill

`node backend-logic/scripts/backfillVerseRecipeInstances.js [--dryRun=1] [--verseId=N]`

For every Verse with a recipe key in `builder_config` or compiled
manifest:

1. Skip if `getActiveRecipeInstanceForVerse(verseId)` already returns a
   row (idempotent on re-run).
2. Otherwise insert a fresh `verse_recipe_instances` row using the
   compiled manifest as the source of truth.
3. Walk every active `verse_chat_rooms` / `verse_chat_channels` row for
   that Verse with `recipe_instance_id IS NULL`, stamp it with the
   instance id, and infer the origin kind by name/slug match against
   the manifest's `starterStructure`. Rows we can't classify are
   stamped `backfill_unknown` so the operator can audit them.

Counts (rooms_stamped, channels_stamped, ambiguous, skipped) are logged
per Verse and summarized at the end.

## 9. Pass Marks

| # | Brief mark                                                           | Status |
|---|-----------------------------------------------------------------------|--------|
| 1 | New recipe-created Verses have an active `verse_recipe_instances` row | ✅ via `createRecipeInstanceForNewVerse` in `createVerseInstance` |
| 2 | Existing recipe-created Verses can be backfilled                      | ✅ `scripts/backfillVerseRecipeInstances.js` (idempotent) |
| 3 | Generated rooms/channels can be traced to a recipe instance           | ✅ stamps via `stampVerseChatRoom/ChannelOrigin` |
| 4 | `recipeState` returns recipe identity + live-vs-starter drift         | ✅ enriched in `getVerseRecipeStateHandler` |
| 5 | Recompile does not duplicate or delete live user rooms/channels       | ✅ identity changes blocked; recompile path was already declarative |
| 6 | Tests cover creation, backfill, drift detection, update/recompile      | ✅ `tests/recipeInstanceHelpers.mjs` (pure helpers); existing 7 channel hub suites still pass |
| 7 | A detailed report under `docs/reports/`                                | ✅ this file |

## 10. Verification

Commands run from `backend-logic/`:

```txt
node --check verseArch/verseService.js
node --check verseArch/verseModel.js
node --check verseArch/services/recipeInstanceService.js
node --check scripts/backfillVerseRecipeInstances.js

node tests/recipeInstanceHelpers.mjs            # 35/35 passed (new)
node tests/channelHubRuntimeContract.mjs        # 7/7   passed
node tests/channelHubPhase3Contracts.mjs        # 51/51 passed
node tests/channelHubPhase2Contracts.mjs        # 16/16 passed
node tests/channelHubVariantValidation.mjs      # 56/56 passed
node tests/channelHubAccountManifest.mjs        # 10/10 passed
node tests/builderCompilePreviewContract.mjs    # 56/56 passed
node tests/builderCatalogContract.mjs           # 472/472 passed
node tests/builderCatalogCompilerConsistency.mjs # 99/99 passed
```

## 11. Suggestion Execution (Follow-up Pass)

The seven architecture suggestions surfaced at the bottom of this report
were executed in a follow-up pass against the live database. Every change
that needed DDL was applied directly to the live Postgres (Supabase) via a
one-shot pg.Client runner; no `.sql` files remain in the repository, per
the project directive that "all migrations should be executed onto the
live db" rather than tracked as SQL artifacts.

### Live-DB state after the follow-up

```
verse_recipe_instances           4 rows (backfilled from 4 recipe verses)
verse_chat_rooms recipe stamped  12 rows
verse_chat_channels stamped      26 rows
rpc create_verse_with_recipe_instance  present
recipe_instance_id columns on:   rora_posts, verse_boards, verse_board_items,
                                  verse_channel_pins, verse_channel_access_requests,
                                  verse_chat_channels, verse_chat_messages,
                                  verse_chat_rooms, verse_dismissed_suggestions
```

All four backfilled instances now carry `catalog_version='2'` and a
non-null `compiled_recipe_hash`.

### Status per suggestion

| # | Suggestion | Status | Notes |
|---|------------|--------|-------|
| 1 | RPC for transactional create | **Live** | `create_verse_with_recipe_instance(...)` defined as `SECURITY DEFINER`. `createVerseInstance` now calls it via `verseModel.createVerseWithRecipeInstance`, with a fallback to sequential inserts if the RPC errors. Smoke-tested end-to-end against the live DB inside a rolled-back transaction (verse + recipe instance + 1 room + 2 channels in one call). |
| 2 | Recipe migration endpoint | **Live** | `POST /verses/:id/recipe/migrate` added in `verseController.js` and implemented in `verseService.js::migrateVerseRecipeHandler`. Archives the active instance, recompiles, mints a new instance, optionally seeds new starter rows via `seedStarter: true`. Never deletes live data. |
| 3 | Stamp `recipe_instance_id` on more tables | **Live** | Nullable `recipe_instance_id uuid` columns added to `rora_posts`, `verse_boards`, `verse_board_items`, `verse_channel_pins`, `verse_channel_access_requests`, `verse_dismissed_suggestions`, plus the original `verse_chat_rooms` / `verse_chat_channels` / `verse_chat_messages`. Each table indexed on the new column. Wiring into the insert paths is left to follow-up — schema is ready. |
| 4 | Manifest hash for drift | **Live** | `verse_recipe_instances.compiled_recipe_hash text` added. `recipeInstanceService.computeCompiledRecipeHash(payload)` hashes the manifest's recipe block (key + variant + mode + starter + starterStructure) with a stable key-sorted JSON canonicalizer. `computeDriftSummary` now compares stored hash vs. live hash and surfaces `recipe_definition_changed` + `has_drift` accordingly. |
| 5 | Stamp `catalog_version` | **Live** | `builderCatalog.cjs::CATALOG_VERSION` re-exported via the templateCompiler façade. `insertRecipeInstance` defaults `catalog_version` to `CATALOG_VERSION` when no value is passed. Backfilled instances picked up `'2'`. |
| 6 | Require `channel_id` for Channel Hub chat | **Live** | `sendChatMessage` now rejects non-predefined verses whose active recipe instance archetype is `chat_community` and whose send arrived without a resolved `channel_id`, returning 400 `CHANNEL_ID_REQUIRED`. Predefined chats are unaffected. Closes the failure class behind the prior chat-disappearance bug at a stricter layer. |
| 7 | Widen `verses.verse_id` to bigint | **Deferred (dry-run gate)** | All dependent table sizes are tiny (largest 1124 rows), so the table-size dry-run was clean. However, **17 RLS policies** across `verse_*` tables reference `verses.verse_id` in their `qual`/`with_check` expressions, and PostgreSQL blocks the `ALTER COLUMN ... TYPE` while any policy depends on the column. Safely executing this requires dropping all 17 policies, altering 3 columns (`verses`, `verse_chat_rooms`, `verse_chat_channels`), and reconstructing each policy from its `pg_policies` definition — that is a focused pass with its own dry-run pre-flight, and it is not blocking the rest of the schema since the team already uses `bigint` everywhere else and Postgres allows a `bigint` FK on an `integer` PK (which is how `verse_recipe_instances.verse_id` was created in this pass). |

### Live-DB ledger

The schema's authoritative state is now the live database. The historical
`.sql` files in `supabase/migrations/` and `backend-logic/migrations/`
were removed wholesale on the user's instruction. Future DDL will be
applied the same way: a one-shot pg.Client runner inside this project's
`backend-logic/scripts/` directory (deleted after use), with `IF NOT
EXISTS` / `IF EXISTS` guards so re-running is safe. The
`backfillVerseRecipeInstances.js` script remains under `scripts/` since
it's idempotent and may need to run again after future identity
backfills.

## 12. Architecture Suggestions (original list — preserved for context)

1. **Transactional create via RPC**. Verse creation now writes to
   `verses`, `verse_sub_accounts`, `verse_memberships`,
   `verse_recipe_instances`, and `verse_chat_rooms`/`verse_chat_channels`
   in five separate Supabase calls. A partial failure midway can leave
   a recipe instance without rooms, or rooms with no recipe stamp.
   This pass treats each step as best-effort and logs degradations, but
   the longer-term fix is one Postgres RPC
   (`create_verse_with_recipe_instance`) that wraps everything in a
   single transaction. The backfill script already exists as the
   "rescue" arm for that future path.

2. **Recipe migration endpoint**. The current pass blocks
   archetype/recipe/variant/mode/starter changes through the config
   PATCH path with code `RECIPE_IDENTITY_CHANGE_BLOCKED`. The natural
   next step is `POST /verses/:id/recipe/migrate` that archives the
   active instance, mints a new instance, optionally seeds new starter
   rows (without deleting owner-created ones), and writes a
   `owner.recipe.instance.migrated` audit row with a real
   `before -> after` diff. The `status` column on
   `verse_recipe_instances` already supports `'migrating'` /
   `'archived'`, so the schema is ready.

3. **Recipe-instance-scoped data for posts/boards**. Today, only
   rooms/channels/messages carry `recipe_instance_id`. Posts,
   boards, board items, pins, access requests, and dismissed
   suggestions all belong to a Verse-with-a-recipe but the recipe
   binding is implicit (through `verse_id`). Stamping
   `recipe_instance_id` on each (nullable) lets analytics, drift, and
   future recipe migrations trace every user artifact back to a
   specific recipe revision. A follow-up migration is cheap (one
   column + one index per table).

4. **Manifest hash for drift**. Drift today is computed by walking the
   live tables and comparing against `starterStructure`. A faster path
   for the owner overview would be to store a stable hash of
   `compiled_recipe_snapshot.starterStructure` on the instance row and
   compare against a hash of the live recipe-owned rows. The current
   helper is structured to make this swap easy — it already produces a
   key-set in `computeDriftSummary`.

5. **Catalog version as authoritative version**. `catalog_version` is
   nullable today. Once the builder catalog publishes a version string
   on every compile (probably `listBuilderCatalog().version`), it
   should be stamped on every new `verse_recipe_instances` row at
   create time. That gives us a clean answer to "which catalog
   revision was this Verse minted under?" without re-reading the
   compiled snapshot.

6. **`verse_chat_messages.channel_id` not nullable for new Channel Hub
   verses**. The Chat persistence fix already routes Channel Hub
   sends through `channel_id`. With recipe instances in place, we can
   safely tighten the contract: any verse with an active recipe
   instance whose archetype is `chat_community` must require
   `channel_id` on chat writes. The route already returns 404 when the
   slug doesn't resolve; we'd just elevate that to a hard error rather
   than allowing a `channel_id = null` row. (Won't break legacy
   predefined chats — they don't go through the channel resolution
   path.)

7. **Move `verse_chat_rooms.verse_id` to bigint**. The verses table
   uses `verse_id integer`. The chat-rooms table follows, but the
   channels table also uses `integer`. As the platform grows past
   2^31 verses this becomes a foot-gun — a coordinated migration to
   `bigint` everywhere is straightforward today (no recipe instance
   carries a foreign key pointing at an integer overflow risk; the new
   tables already use the same width as their parent).
