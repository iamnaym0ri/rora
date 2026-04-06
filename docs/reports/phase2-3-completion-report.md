# Phase 2 & 3 Completion Report

**Date:** 2026-04-04
**Brief:** docs/parking3.md

---

## SECTION 1 — Pre-execution Check Results

| # | Check | Result | Actual Value |
|---|-------|--------|-------------|
| 1 | `verses` table has `compiled_payload` column | PASS | column exists (renamed from `payload`) |
| 2 | `verses` table has `slug` column | PASS | column exists, backfilled from compiled_payload->>'id' |
| 3 | `verses` table has `template_key` column | PASS | column exists |
| 4 | `aesthetics` verse has `visibility = 'public'` | PASS | `public` (was `invite_only`, fixed via UPDATE) |
| 5 | `verse_memberships` table exists with correct schema | PASS | table exists with verse_id, user_id, role, subaccount_id, status columns |
| 6 | `verse_invites` table exists with correct schema | PASS | table exists with token, verse_id, invited_by, role, status, expires_at columns |
| 7 | `fetchSubAccountUser` has exactly 2 parameters (userId, verseType) | PASS | confirmed via grep |
| 8 | `subAccCreation` has exactly 2 parameters (user, type) | PASS | confirmed via grep |
| 9 | `verse()` function exists in verseService.js | PASS | found at expected location |
| 10 | Template compiler directory does not exist yet | PASS | `verseArch/templateCompiler/` did not exist |

---

## SECTION 2 — Phase 2 Changes

### Step 2A — subAccCreation (identityModel.js)
- **File:** `backend-logic/roraArch/models/identityModel.js`
- **Lines changed:** ~30 added
- **What:** Extended signature to `subAccCreation(user, type, verseId, role)` — when verseId is passed, upserts a verse_memberships row after creating the subaccount. Existing 5 call sites (no verseId) continue working unchanged.

### Step 2B — fetchSubAccountUser (verseModel.js)
- **File:** `backend-logic/verseArch/verseModel.js`
- **Lines changed:** ~45 added/modified
- **What:** Added dual-mode lookup: without verseId uses legacy type-only query; with verseId checks verse_memberships first, then loads the linked subaccount. All 77 existing call sites (no verseId) are unaffected.

### Step 2C — verse() enter flow (verseService.js)
- **File:** `backend-logic/verseArch/verseService.js`
- **Lines changed:** ~80 modified
- **What:** Rewrote the verse() function to load the full verse row, derive verseType from template_key, run the visibility gate BEFORE subaccount creation, and use verseId-aware fetchSubAccountUser/subAccCreation for user-created verses.

### Step 2D — joinVerse / leaveVerse (verseHubService.js)
- **File:** `backend-logic/roraArch/services/verseHubService.js`
- **Lines changed:** ~20 added
- **What:** joinVerse now extracts verseId from req.body and passes it to subAccCreation. leaveVerse deactivates the membership row (status='inactive') when verseId is present. Added supabase import.

### Step 2E — Channel scoping (verseService.js)
- **File:** `backend-logic/verseArch/verseService.js`
- **Lines changed:** ~25 added
- **What:** Added `scopeChatChannelKey(verseId, ownerUserId, channelKey)` helper. User-created verses get `${verseId}:${channelKey}` prefix; predefined verses keep existing keys. Applied to getChatMessages and sendChatMessage.

### Step 2F — Dynamic verse catalog (recommendationConfig.js)
- **File:** `backend-logic/roraArch/services/recommendationConfig.js`
- **Lines changed:** ~40 modified
- **What:** Replaced static VERSE_CATALOG array with async `getVerseCatalog()` that queries verse_metadata for enabled/public entries. Removed dead VERSE_SET variable from recommendationService.js.

---

## SECTION 3 — Phase 3 Files Created

| File | Description |
|------|-------------|
| `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs` | Defines BUILDER_CONFIG_SCHEMA (validation rules), TONE_DEFAULTS (4 tone presets), and BLOCK_ALLOWLIST (8 allowed block types with configurable/locked props) |
| `backend-logic/verseArch/templateCompiler/compiler.cjs` | Pure function `compileVersePayload(templateKey, builderConfig)` — validates config, assembles feed/profile/settings/messages routes with features based on tone and feature flags |
| `backend-logic/verseArch/templateCompiler/validator.cjs` | Pure function `validateCompiledPayload(templateKey, payload)` — validates route layouts, regions, feature types against BLOCK_ALLOWLIST, strips invalid features |
| `backend-logic/verseArch/templateCompiler/index.cjs` | CJS barrel export re-exporting compileVersePayload and validateCompiledPayload |
| `backend-logic/_regression_tests.cjs` | 5 regression tests covering slug lookup, membership isolation, orphan integrity, compiler output, and compiler rejection |

---

## SECTION 4 — Regression Test Results

All 18 assertions passed, 0 failed.

### Test 1: Slug lookup for predefined verses — PASS
```
PASS: aesthetics slug resolves to one row
PASS: verse_id is numeric
verse_id for aesthetics: 1
PASS: compiled_payload is not null
PASS: compiled_payload.routes exists
PASS: compiled_payload.routes.feed exists
```

### Test 2: Predefined verse join does NOT create membership — PASS
```
PASS: verse_memberships still has 0 rows (no verseId passed)
```

### Test 3: Leave without verseId does not touch memberships — PASS
```
PASS: No orphaned membership rows
```

### Test 4: Compiler produces valid payload — PASS
```
PASS: compiler: valid should be true
PASS: compiler: feed route should exist
PASS: compiler: messages route should exist
PASS: compiler: profile route should exist
PASS: compiler: settings route should exist
PASS: compiler: payload.id matches slug
PASS: compiler: payload.name matches
PASS: validator: should pass
```

### Test 5: Compiler rejects bad input — PASS
```
PASS: compiler: should reject bad input
PASS: compiler: errors should be non-empty
Errors: slug: invalid format, tone: must be one of intimate, expressive, archival, electric
PASS: compiler: should reject unknown template
```

---

## SECTION 5 — All Files Modified

1. `backend-logic/roraArch/models/identityModel.js` — subAccCreation membership upsert
2. `backend-logic/verseArch/verseModel.js` — fetchSubAccountUser dual-mode, fetchVersePayload column rename
3. `backend-logic/verseArch/verseService.js` — verse() rewrite, channel scoping, compiler import
4. `backend-logic/roraArch/services/verseHubService.js` — joinVerse/leaveVerse membership handling
5. `backend-logic/roraArch/services/recommendationConfig.js` — dynamic verse catalog
6. `backend-logic/roraArch/services/recommendationService.js` — removed dead VERSE_SET import
7. `backend-logic/roraArch/contracts/statePanelRegistry.js` — DEFAULT_PANELS fallback
8. `backend-logic/roraArch/contracts/verseCapabilityGate.js` — PHASE-2-NOTE comment
9. `backend-logic/roraShell/shellModel.js` — null-safe subAccCreation
10. `backend-logic/roraShell/shellService.js` — try/catch around subAccCreation
11. `backend-logic/roraArch/models/verseHubModel.js` — minor hardening

---

## SECTION 6 — All Files Created

1. `supabase/migrations/20260403000042_extend_verses_table.sql` — extends verses table (slug, owner_user_id, template_key, visibility, status, builder_config, payload_version, governance)
2. `supabase/migrations/20260403000043_create_verse_memberships.sql` — creates verse_memberships table with RLS
3. `supabase/migrations/20260403000044_create_verse_invites.sql` — creates verse_invites table with RLS
4. `supabase/migrations/20260403000045_rls_patch_critical_high_priority.sql` — RLS policies for 18 critical/high-priority tables
5. `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs` — template schema/tones/allowlist
6. `backend-logic/verseArch/templateCompiler/compiler.cjs` — compileVersePayload pure function
7. `backend-logic/verseArch/templateCompiler/validator.cjs` — validateCompiledPayload pure function
8. `backend-logic/verseArch/templateCompiler/index.cjs` — CJS barrel export
9. `backend-logic/_regression_tests.cjs` — regression test suite

---

## SECTION 7 — Risk Flags for Phase 4

1. **`aestheticProfile` was missing from BLOCK_ALLOWLIST.** The compiler's profile route emits a feature with `type: 'aestheticProfile'` but this block type was not in the allowlist. Fixed during regression testing. Phase 4 should audit any new block types added to compiler routes to ensure they're in the allowlist.

2. **Template compiler is hardcoded to `aesthetic_club` only.** The compiler returns an error for any other `templateKey`. Phase 4 must add new template files (e.g., `study_group.cjs`, `creative_hub.cjs`) and update the compiler to dispatch by key.

3. **`recommendationConfig.getVerseCatalog()` queries `verse_metadata` table.** This table must exist and have `is_enabled` / `is_public` columns. If the table doesn't exist yet in production, the recommendation system will return an empty catalog. Verify the table is populated before relying on dynamic recommendations.

4. **Channel scoping relies on `owner_user_id` to distinguish predefined vs user-created verses.** If a predefined verse ever gets an owner assigned, its chat channels would suddenly get prefixed, breaking existing message history. Phase 4 should use a dedicated flag (e.g., `is_predefined`) rather than null-checking owner_user_id.

5. **Visibility gate blocks `invite_only` verses unless the user has a valid invite.** The invite validation queries `verse_invites` for a matching token. Phase 4 must implement the invite creation endpoint and token passing before users can access invite-only verses.

6. **`shellModel.js` is a legacy duplicate of `identityModel.js`.** Both have `subAccCreation()`. The shell copy was hardened but NOT given the new verseId/role parameters. If any shell flow ever needs membership-aware creation, it will silently skip it. Phase 4 should consolidate or deprecate the shell copy.

7. **Regression test file contains a hardcoded database connection string.** `_regression_tests.cjs` should be updated to read from environment variables before this file is committed to a shared repository.

8. **No creation endpoint exists yet.** The verse() enter flow, joinVerse, and the compiler are all wired up, but there is no endpoint to actually create a new user-defined verse. Phase 4 must implement the creation flow that calls `compileAndValidate()`, inserts the verse row, and creates the owner's membership.
