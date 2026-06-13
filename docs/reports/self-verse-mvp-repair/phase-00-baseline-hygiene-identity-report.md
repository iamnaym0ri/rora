# Phase 0 - Baseline, Hygiene, and Identity Report

## Verdict

YELLOW

## Executive Summary

Phase 0 completed the required baseline ingestion, code inspection, repeatable read-only identity invariant probe, repair folder/index, and this report. The corrected truth is that `aesthetic_club` is the single base self-verse template key, not a recipe. The only structured recipe currently in the registry and live recipe instance table is `chat_community.channel_hub`. The live read-only probe found 18 active Verses, 14 active self-verses, 5 active `channel_hub` recipe instances, 9 recipe-less base-template self-verses, 7 fixture candidates, and 3 active membership/subaccount mismatches. No live data was mutated.

## Scope

Phase 0 scope was baseline, hygiene, read-only probing, documentation/reporting, and a proposed data repair plan. It did not begin Phase 1, alter identity creation behavior, change runtime routing, refactor Main, repair live database rows, archive fixtures, or expand recipes.

## Executor

Codex 5.5 High.

## Baseline Files Ingested

- `docs/reports/self-verse-recipe-mvp-current-state-2026-06-11.md`
- `docs/reports/self-verse-platform-integration-map-2026-06-11.md`
- `docs/parking2.md`
- `docs/parking3.md`
- Hard audit verdict located and ingested: `docs/reports/self-verse-mvp-strategy-audit-2026-06-11.md`

No expected baseline file was missing.

## Files Inspected

- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/selfVerse/selfVerseIdentity.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/roraArch/models/identityModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/shared/verseRuntimeContext.js`
- `backend-logic/verseArch/shared/verseContentSubstrate.js`
- `backend-logic/verseArch/services/recipeInstanceService.js`
- `backend-logic/shared/db.js`
- `backend-logic/shared/logger.js`
- `backend-logic/package.json`
- `package.json`
- Existing probe pattern: `scripts/probes/channelHubLiveRoundTrip.mjs`

## Files Changed

- `scripts/audits/selfVerseIdentityInvariantProbe.mjs`
- `backend-logic/package.json`
- `package.json`
- `docs/reports/self-verse-mvp-repair/README.md`
- `docs/reports/self-verse-mvp-repair/phase-00-baseline-hygiene-identity-report.md`
- `docs/reports/self-verse-mvp-repair/phase-00-data-repair-plan.md`

## Scripts Added

Added `scripts/audits/selfVerseIdentityInvariantProbe.mjs`.

Added npm aliases:

```txt
npm --prefix backend-logic run audit:selfverse:identity
npm run audit:selfverse:identity
```

The backend alias runs `node ../scripts/audits/selfVerseIdentityInvariantProbe.mjs`.

## Commands Run

Material commands:

```txt
sed -n '1,260p' docs/parkingLot.md
sed -n '261,620p' docs/parkingLot.md
git status --short
find .. -name AGENTS.md -print
sed -n '1,220p' AGENTS.md
rg -n "hard audit|Hard Audit|HARD AUDIT|audit verdict|verdict" docs backend-logic scripts -S
sed -n ... required baseline docs and hard audit files
wc -l required baseline docs and hard audit file
find scripts -maxdepth 3 -type f
sed -n ... required code areas
rg -n ... recipe, membership, and identity paths
node --check scripts/audits/selfVerseIdentityInvariantProbe.mjs
npm --prefix backend-logic run audit:selfverse:identity
date -u '+%Y-%m-%dT%H:%M:%SZ'
date '+%Y-%m-%d %H:%M:%S %Z'
ls -la docs/reports/self-verse-mvp-repair
mkdir -p docs/reports/self-verse-mvp-repair
```

Important command outcomes:

- First syntax check failed due an env-parser quote typo; fixed before any successful probe.
- First sandboxed probe failed with `TypeError: fetch failed`; rerun with approved network access.
- First network-approved probe reached Supabase but failed because live `verses.created_at` does not exist; script was made schema-tolerant with `select("*")`.
- Final probe succeeded at `2026-06-12T04:21:45.020Z`.

## Tests Run

```txt
node --check scripts/audits/selfVerseIdentityInvariantProbe.mjs
```

Result: passed after the env-parser fix.

```txt
npm --prefix backend-logic run audit:selfverse:identity
```

Result: passed after the schema-tolerance fix. This is a read-only live probe, not a unit test.

## Read-Only Live Probes Run

Final successful probe:

```txt
npm --prefix backend-logic run audit:selfverse:identity
```

Result:

```txt
Environment: production
total verses: 18
active self-verses: 14
active recipe instances: 5
active channel_hub recipe instances: 5
identity invariant ok: false
mismatch count: 3
fixture candidate count: 7
```

No insert/update/delete/archive mutation was performed.

## Template / Archetype / Recipe / Instance Definitions

Template: `template_key` controls compiler lineage. Current compiler accepts only `aesthetic_club` for self-verses.

Archetype: product posture selected in `builder_config.archetype` and emitted into manifest runtime defaults. Current archetypes include `hybrid_club`, `media_social`, `boards_collections`, `chat_community`, `editorial_journal`, and `gallery_showcase`.

Recipe: structured overlay selected by `builder_config.recipe` and emitted as `compiled_payload.manifest.recipe.key`. Current registry contains `chat_community.channel_hub` only.

Recipe instance: durable row in `verse_recipe_instances` for a created recipe-backed Verse. Active rows should correspond to a real recipe key and live seeded resources.

## aesthetic_club Classification

Confirmed base template.

Evidence:

- `compiler.cjs` rejects any `templateKey` other than `aesthetic_club`.
- `templates/aesthetic_club.cjs` describes itself as the single template the compiler accepts.
- All 14 active self-verses have `template_key = aesthetic_club`.
- 9 active self-verses are recipe-less base-template self-verses.
- `verse_recipe_instances` contains 0 `aesthetic_club` rows.

`aesthetic_club` must not be renamed and must not be treated as a recipe.

## Recipe Registry Truth

Current recipe registry truth: `chat_community.channel_hub` only.

Live `verse_recipe_instances` truth:

| id | verse_id | archetype | recipe | mode | variant | starter | status |
|---|---:|---|---|---|---|---|---|
| 704f42b4-dc85-49bc-a82c-fe83fdde2e07 | 151 | chat_community | channel_hub | large | public_community | topic_network | active |
| 9371f7bb-e6cc-4663-b08e-89560f88c83d | 152 | chat_community | channel_hub | medium | private_club | topic_network | active |
| 25540c57-b7ad-4a23-b044-454a1d8a64a6 | 153 | chat_community | channel_hub | medium | study_project_group | staff_and_stage | active |
| 41c96811-130d-418e-9590-89194a0ac662 | 154 | chat_community | channel_hub | large | public_community | topic_network | active |
| cf4cac29-186a-4607-95ff-9ac1c9770bae | 158 | chat_community | channel_hub | large | public_community | topic_network | active |

## Verse Classification Results

Confirmed/refuted statements:

1. `aesthetic_club` is the current base self-verse template key: confirmed.
2. `aesthetic_club` is not a recipe: confirmed.
3. The compiler currently accepts `aesthetic_club` as the single base template key: confirmed.
4. The recipe registry currently contains only `chat_community.channel_hub`: confirmed.
5. Recipe identity lives in `builder_config.recipe`, `compiled_payload.manifest.recipe.key`, and `verse_recipe_instances`: confirmed.
6. `verse_recipe_instances` currently contains `channel_hub` rows only: confirmed.
7. Recipe-less self-verses are base-template self-verses, not `aesthetic_club` recipe instances: confirmed.
8. Active self-verse memberships should resolve through `verse_id` and `subaccount_id`, not legacy `versetype`: confirmed by code intent, but live data has 3 mismatch rows.
9. Known membership/subaccount mismatches must be repaired or formally blocked before Phase 1: confirmed; Phase 0 proposes repair but did not mutate data.

Counts:

```txt
active self-verses: 14
template_key distribution: aesthetic_club = 14
builder_config.recipe distribution: channel_hub = 5, none = 9
manifest.recipe.key distribution: channel_hub = 5, none = 9
base_template_only self-verses: 9
```

## Identity Invariant Results

Result: failed.

```txt
active memberships checked: 40
mismatch count: 3
mismatch type: subaccount_points_to_other_verse = 3
missing_subaccount_id: 0
subaccount_not_found: 0
subaccount_points_to_other_user: 0
inactive_subaccount_for_active_membership: 0
duplicate_active_subaccounts_for_user_verse: 0
duplicate_active_memberships_for_user_verse: 0
```

## Membership/Subaccount Mismatch Details

| Membership id | Membership verse_id | Membership user_id | Role | Membership subaccount_id | Subaccount verse_id | Subaccount user_id | Type |
|---:|---:|---:|---|---:|---:|---:|---|
| 303 | 138 | 28 | owner | 192 | 137 | 28 | subaccount_points_to_other_verse |
| 318 | 139 | 28 | member | 192 | 137 | 28 | subaccount_points_to_other_verse |
| 320 | 140 | 28 | owner | 192 | 137 | 28 | subaccount_points_to_other_verse |

The shared subaccount is active and valid for verse `137`; it must not be overwritten to repair another membership.

## Self-Verse Subaccount versetype Findings

Active self-verse subaccounts checked: 9.

All active self-verse subaccounts currently have `versetype = aesthetic_club`.

Rows:

```txt
192 user 28 verse 137 aesthetic_club
211 user 213 verse 139 aesthetic_club
215 user 30 verse 140 aesthetic_club
216 user 28 verse 145 aesthetic_club
221 user 28 verse 151 aesthetic_club
222 user 28 verse 152 aesthetic_club
223 user 28 verse 153 aesthetic_club
224 user 28 verse 154 aesthetic_club
226 user 28 verse 158 aesthetic_club
```

This is expected current behavior and was not changed in Phase 0.

## Fixture/Test Verse Candidates

Fixture candidates: 7.

| verse_id | slug | owner_user_id | Recommended action | Reasons |
|---:|---|---:|---|---|
| 11 | phase8-intimate-1775434347968 | null | archive_candidate | phase slug, missing builder archetype, recipe-less base-template |
| 12 | phase8-electric-1775434347968 | null | archive_candidate | phase slug, missing builder archetype, recipe-less base-template |
| 13 | phase8-public-1775434347968 | null | archive_candidate | phase slug, missing builder archetype, recipe-less base-template |
| 14 | phase8-multi-1775434347968 | null | archive_candidate | phase slug, missing builder archetype, recipe-less base-template |
| 137 | joshua-verse | 28 | needs_owner_review | missing builder archetype, recipe-less base-template, owner owns 9 active self-verses |
| 138 | grunge-v | 28 | needs_owner_review | missing builder archetype, recipe-less base-template, owner owns 9 active self-verses |
| 140 | rora-verse | 28 | needs_owner_review | missing builder archetype, recipe-less base-template, owner owns 9 active self-verses |

No fixture was archived, deleted, or flagged.

## Documentation Corrections Applied

This report and the repair README explicitly document the corrected template/recipe layering:

- `aesthetic_club` is the base template key.
- `channel_hub` is the only structured recipe today.
- Recipe-less self-verses are base-template self-verses.

Existing baseline files were not edited because they are user-modified/untracked inputs in this worktree. Their stale claims are called out here instead:

- `docs/reports/self-verse-platform-integration-map-2026-06-11.md` says live self-verses with recipe `aesthetic_club`; corrected truth is template key, not recipe.
- `docs/parking2.md` and `docs/parking3.md` contain pre-correction strategy/audit prompts that treat `aesthetic_club` as needing recipe classification; the classification is now complete.

## Data Repairs Performed

None. Phase 0 was not authorized to perform live database mutations.

## Data Repairs Proposed But Not Performed

Created `docs/reports/self-verse-mvp-repair/phase-00-data-repair-plan.md`.

Preferred repair: create or restore correct subaccounts for `(user_id, verse_id)` for membership ids `303`, `318`, and `320`, then update those membership rows to the corrected subaccount ids. Do not rewrite subaccount `192`, because it is valid for verse `137`.

## Risks Remaining

- 3 active membership/subaccount mismatches remain live.
- 7 fixture candidates remain unresolved.
- Several baseline/strategy docs outside the repair folder still contain stale `aesthetic_club` recipe wording.
- Phase 1 can use the probe and report as baseline, but must not assume the identity invariant is clean.
- The live `verses` table does not expose a `created_at` column to the probe, so fixture created-at cluster detection is limited.

## Blocked Items

- Live data repair is blocked by Phase 0 authority and requires owner approval or a higher-risk executor.
- Fixture archival/flagging is blocked on owner review.
- Phase 1 GREEN readiness is blocked until active membership/subaccount mismatches are repaired or formally approved for deferral.
- Renaming, aliasing, or promoting `aesthetic_club` is blocked because it is the load-bearing base template key, not a recipe.

## Phase 1 Readiness

YELLOW.

Phase 1 can ingest a clear baseline and run the repeatable invariant probe, but it should begin only with caution because identity data is not clean. Phase 1 must either repair the 3 mismatches first or explicitly treat them as a blocker before relying on membership/subaccount joins as canonical truth.

## Recommended Next Action

Approve and execute Option A from `phase-00-data-repair-plan.md` with a higher-risk executor, then re-run `npm --prefix backend-logic run audit:selfverse:identity` and require mismatch count `0` before Phase 1 proceeds as GREEN.

## Appendix A - Raw Probe JSON

```json
{
  "checkedAt": "2026-06-12T04:21:45.020Z",
  "environment": "production",
  "verseCounts": {
    "total": 18,
    "active": 18,
    "predefined": 4,
    "selfVerse": 14,
    "activeSelfVerse": 14,
    "activeSelfVerseByTemplateKey": {
      "aesthetic_club": 14
    },
    "activeSelfVerseByArchetype": {
      "chat_community": 6,
      "hybrid_club": 8
    },
    "activeSelfVerseByBuilderRecipe": {
      "(none)": 9,
      "channel_hub": 5
    },
    "activeSelfVerseByManifestRecipe": {
      "(none)": 9,
      "channel_hub": 5
    },
    "activeSelfVerseBaseTemplateOnly": 9
  },
  "recipeInstanceCounts": {
    "total": 5,
    "active": 5,
    "byStatusAndRecipe": {
      "active:channel_hub": 5
    },
    "rows": [
      {
        "id": "25540c57-b7ad-4a23-b044-454a1d8a64a6",
        "verse_id": 153,
        "archetype_key": "chat_community",
        "recipe_key": "channel_hub",
        "mode": "medium",
        "variant": "study_project_group",
        "starter": "staff_and_stage",
        "status": "active",
        "created_at": "2026-05-22T07:01:50.332873+00:00"
      },
      {
        "id": "41c96811-130d-418e-9590-89194a0ac662",
        "verse_id": 154,
        "archetype_key": "chat_community",
        "recipe_key": "channel_hub",
        "mode": "large",
        "variant": "public_community",
        "starter": "topic_network",
        "status": "active",
        "created_at": "2026-05-22T07:01:51.800571+00:00"
      },
      {
        "id": "704f42b4-dc85-49bc-a82c-fe83fdde2e07",
        "verse_id": 151,
        "archetype_key": "chat_community",
        "recipe_key": "channel_hub",
        "mode": "large",
        "variant": "public_community",
        "starter": "topic_network",
        "status": "active",
        "created_at": "2026-05-22T07:01:46.357827+00:00"
      },
      {
        "id": "9371f7bb-e6cc-4663-b08e-89560f88c83d",
        "verse_id": 152,
        "archetype_key": "chat_community",
        "recipe_key": "channel_hub",
        "mode": "medium",
        "variant": "private_club",
        "starter": "topic_network",
        "status": "active",
        "created_at": "2026-05-22T07:01:48.534519+00:00"
      },
      {
        "id": "cf4cac29-186a-4607-95ff-9ac1c9770bae",
        "verse_id": 158,
        "archetype_key": "chat_community",
        "recipe_key": "channel_hub",
        "mode": "large",
        "variant": "public_community",
        "starter": "topic_network",
        "status": "active",
        "created_at": "2026-06-10T08:24:39.549576+00:00"
      }
    ]
  },
  "verseClassifications": [
    {
      "verse_id": 1,
      "slug": "aesthetics",
      "template_key": "aesthetics",
      "builder_config_archetype": null,
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": null,
      "status": "active",
      "owner_user_id": null,
      "created_at": null,
      "is_predefined": true,
      "classification": [
        "predefined"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 2,
      "slug": "tech",
      "template_key": "tech",
      "builder_config_archetype": null,
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": null,
      "status": "active",
      "owner_user_id": null,
      "created_at": null,
      "is_predefined": true,
      "classification": [
        "predefined"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 3,
      "slug": "anime",
      "template_key": "anime",
      "builder_config_archetype": null,
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": null,
      "status": "active",
      "owner_user_id": null,
      "created_at": null,
      "is_predefined": true,
      "classification": [
        "predefined"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 4,
      "slug": "car",
      "template_key": "car",
      "builder_config_archetype": null,
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": null,
      "status": "active",
      "owner_user_id": null,
      "created_at": null,
      "is_predefined": true,
      "classification": [
        "predefined"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 11,
      "slug": "phase8-intimate-1775434347968",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "hybrid_club",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": null,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 12,
      "slug": "phase8-electric-1775434347968",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "hybrid_club",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": null,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 13,
      "slug": "phase8-public-1775434347968",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "hybrid_club",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": null,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 14,
      "slug": "phase8-multi-1775434347968",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "hybrid_club",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": null,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 137,
      "slug": "joshua-verse",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "hybrid_club",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 138,
      "slug": "grunge-v",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "hybrid_club",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 139,
      "slug": "music-verse",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "hybrid_club",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 213,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 140,
      "slug": "rora-verse",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "hybrid_club",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 145,
      "slug": "spiders",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "chat_community",
      "builder_config_recipe": null,
      "compiled_payload_manifest_recipe_key": null,
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "base_template_only"
      ],
      "recipe_instance": null
    },
    {
      "verse_id": 151,
      "slug": "chatc",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "chat_community",
      "builder_config_recipe": "channel_hub",
      "compiled_payload_manifest_recipe_key": "channel_hub",
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "recipe_instance_present",
        "manifest_recipe_present",
        "builder_recipe_present"
      ],
      "recipe_instance": {
        "id": "704f42b4-dc85-49bc-a82c-fe83fdde2e07",
        "recipe_key": "channel_hub",
        "status": "active"
      }
    },
    {
      "verse_id": 152,
      "slug": "myv",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "chat_community",
      "builder_config_recipe": "channel_hub",
      "compiled_payload_manifest_recipe_key": "channel_hub",
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "recipe_instance_present",
        "manifest_recipe_present",
        "builder_recipe_present"
      ],
      "recipe_instance": {
        "id": "9371f7bb-e6cc-4663-b08e-89560f88c83d",
        "recipe_key": "channel_hub",
        "status": "active"
      }
    },
    {
      "verse_id": 153,
      "slug": "secv",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "chat_community",
      "builder_config_recipe": "channel_hub",
      "compiled_payload_manifest_recipe_key": "channel_hub",
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "recipe_instance_present",
        "manifest_recipe_present",
        "builder_recipe_present"
      ],
      "recipe_instance": {
        "id": "25540c57-b7ad-4a23-b044-454a1d8a64a6",
        "recipe_key": "channel_hub",
        "status": "active"
      }
    },
    {
      "verse_id": 154,
      "slug": "cvx",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "chat_community",
      "builder_config_recipe": "channel_hub",
      "compiled_payload_manifest_recipe_key": "channel_hub",
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "recipe_instance_present",
        "manifest_recipe_present",
        "builder_recipe_present"
      ],
      "recipe_instance": {
        "id": "41c96811-130d-418e-9590-89194a0ac662",
        "recipe_key": "channel_hub",
        "status": "active"
      }
    },
    {
      "verse_id": 158,
      "slug": "verse",
      "template_key": "aesthetic_club",
      "builder_config_archetype": "chat_community",
      "builder_config_recipe": "channel_hub",
      "compiled_payload_manifest_recipe_key": "channel_hub",
      "compiled_payload_manifest_family": "aesthetic_club",
      "status": "active",
      "owner_user_id": 28,
      "created_at": null,
      "is_predefined": false,
      "classification": [
        "recipe_instance_present",
        "manifest_recipe_present",
        "builder_recipe_present"
      ],
      "recipe_instance": {
        "id": "cf4cac29-186a-4607-95ff-9ac1c9770bae",
        "recipe_key": "channel_hub",
        "status": "active"
      }
    }
  ],
  "identityInvariant": {
    "ok": false,
    "checkedActiveMemberships": 40,
    "mismatches": [
      {
        "type": "subaccount_points_to_other_verse",
        "membership": {
          "id": 303,
          "verse_id": 138,
          "user_id": 28,
          "subaccount_id": 192,
          "status": "active",
          "role": "owner"
        },
        "subaccount": {
          "id": 192,
          "user_id": 28,
          "verse_id": 137,
          "versetype": "aesthetic_club",
          "active": true,
          "deactivated_at": null,
          "purged_at": null
        }
      },
      {
        "type": "subaccount_points_to_other_verse",
        "membership": {
          "id": 318,
          "verse_id": 139,
          "user_id": 28,
          "subaccount_id": 192,
          "status": "active",
          "role": "member"
        },
        "subaccount": {
          "id": 192,
          "user_id": 28,
          "verse_id": 137,
          "versetype": "aesthetic_club",
          "active": true,
          "deactivated_at": null,
          "purged_at": null
        }
      },
      {
        "type": "subaccount_points_to_other_verse",
        "membership": {
          "id": 320,
          "verse_id": 140,
          "user_id": 28,
          "subaccount_id": 192,
          "status": "active",
          "role": "owner"
        },
        "subaccount": {
          "id": 192,
          "user_id": 28,
          "verse_id": 137,
          "versetype": "aesthetic_club",
          "active": true,
          "deactivated_at": null,
          "purged_at": null
        }
      }
    ],
    "mismatchCounts": {
      "subaccount_points_to_other_verse": 3
    }
  },
  "selfVerseSubaccountKeyCheck": {
    "count": 9,
    "rows": [
      {
        "subaccount_id": 192,
        "user_id": 28,
        "verse_id": 137,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      },
      {
        "subaccount_id": 211,
        "user_id": 213,
        "verse_id": 139,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      },
      {
        "subaccount_id": 215,
        "user_id": 30,
        "verse_id": 140,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      },
      {
        "subaccount_id": 216,
        "user_id": 28,
        "verse_id": 145,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      },
      {
        "subaccount_id": 221,
        "user_id": 28,
        "verse_id": 151,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      },
      {
        "subaccount_id": 222,
        "user_id": 28,
        "verse_id": 152,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      },
      {
        "subaccount_id": 223,
        "user_id": 28,
        "verse_id": 153,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      },
      {
        "subaccount_id": 224,
        "user_id": 28,
        "verse_id": 154,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      },
      {
        "subaccount_id": 226,
        "user_id": 28,
        "verse_id": 158,
        "versetype": "aesthetic_club",
        "active": true,
        "status": "active"
      }
    ],
    "versetypeCounts": {
      "aesthetic_club": 9
    }
  },
  "fixtureCandidates": [
    {
      "verse_id": 11,
      "slug": "phase8-intimate-1775434347968",
      "owner_user_id": null,
      "created_at": null,
      "fixture_candidate": true,
      "reason": [
        "slug matches phaseN-* test pattern",
        "builder_config.archetype is missing/null",
        "recipe-less base-template self-verse"
      ],
      "recommended_action": "archive_candidate"
    },
    {
      "verse_id": 12,
      "slug": "phase8-electric-1775434347968",
      "owner_user_id": null,
      "created_at": null,
      "fixture_candidate": true,
      "reason": [
        "slug matches phaseN-* test pattern",
        "builder_config.archetype is missing/null",
        "recipe-less base-template self-verse"
      ],
      "recommended_action": "archive_candidate"
    },
    {
      "verse_id": 13,
      "slug": "phase8-public-1775434347968",
      "owner_user_id": null,
      "created_at": null,
      "fixture_candidate": true,
      "reason": [
        "slug matches phaseN-* test pattern",
        "builder_config.archetype is missing/null",
        "recipe-less base-template self-verse"
      ],
      "recommended_action": "archive_candidate"
    },
    {
      "verse_id": 14,
      "slug": "phase8-multi-1775434347968",
      "owner_user_id": null,
      "created_at": null,
      "fixture_candidate": true,
      "reason": [
        "slug matches phaseN-* test pattern",
        "builder_config.archetype is missing/null",
        "recipe-less base-template self-verse"
      ],
      "recommended_action": "archive_candidate"
    },
    {
      "verse_id": 137,
      "slug": "joshua-verse",
      "owner_user_id": 28,
      "created_at": null,
      "fixture_candidate": true,
      "reason": [
        "builder_config.archetype is missing/null",
        "recipe-less base-template self-verse",
        "owner_user_id 28 owns 9 active self-verses"
      ],
      "recommended_action": "needs_owner_review"
    },
    {
      "verse_id": 138,
      "slug": "grunge-v",
      "owner_user_id": 28,
      "created_at": null,
      "fixture_candidate": true,
      "reason": [
        "builder_config.archetype is missing/null",
        "recipe-less base-template self-verse",
        "owner_user_id 28 owns 9 active self-verses"
      ],
      "recommended_action": "needs_owner_review"
    },
    {
      "verse_id": 140,
      "slug": "rora-verse",
      "owner_user_id": 28,
      "created_at": null,
      "fixture_candidate": true,
      "reason": [
        "builder_config.archetype is missing/null",
        "recipe-less base-template self-verse",
        "owner_user_id 28 owns 9 active self-verses"
      ],
      "recommended_action": "needs_owner_review"
    }
  ],
  "warnings": [
    "identity invariant failed with 3 mismatch record(s)"
  ]
}
```

## Appendix B - Relevant Output Logs

Final successful probe summary:

```txt
Self-Verse Identity Invariant Probe
Checked at: 2026-06-12T04:21:45.020Z
Environment: production

Verse counts:
  total=18
  active=18
  predefined=4
  selfVerse=14
  activeSelfVerse=14
  activeSelfVerseByTemplateKey={"aesthetic_club":14}
  activeSelfVerseByBuilderRecipe={"(none)":9,"channel_hub":5}
  activeSelfVerseByManifestRecipe={"(none)":9,"channel_hub":5}

Recipe instances:
  total=5
  active=5
  byStatusAndRecipe={"active:channel_hub":5}

Identity invariant:
  ok=false
  checkedActiveMemberships=40
  mismatchCount=3
  mismatchCounts={"subaccount_points_to_other_verse":3}

Self-verse subaccount versetype:
  activeRows=9
  versetypeCounts={"aesthetic_club":9}

Fixture candidates:
  count=7
```

Earlier non-final outputs:

```txt
node --check scripts/audits/selfVerseIdentityInvariantProbe.mjs
SyntaxError from env-parser quote typo

npm --prefix backend-logic run audit:selfverse:identity
TypeError: fetch failed

npm --prefix backend-logic run audit:selfverse:identity
selfVerseIdentityInvariantProbe failed: column verses.created_at does not exist
```
