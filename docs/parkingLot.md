TASK: Pre-phase 2/3 codebase preparation and cleanup.

This is NOT an implementation task.
Do not implement any new feature logic.
Do not implement the verse instance model yet.
Do not implement the compiler yet.

Your job is to investigate, clean up, and harden the 
specific areas of the codebase that phases 2 and 3 
will modify. The goal is to make those changes land 
as cleanly as possible with the least risk of 
silent regressions.

Read this entire brief before touching anything.

At the end, produce a written report covering every 
area you investigated, what you found, what you 
changed, and what you flagged for phase 2/3 to be 
aware of.

===================================================
CONTEXT
===================================================

Phase 2 will:
- Add verse_id awareness to fetchSubAccountUser()
- Rewrite subAccCreation() to also write verse_memberships
- Update resolveVerseIdByName() to use slug column
- Update the verse enter flow to check membership
- Update hub join/leave to accept verseId
- Scope chat APIs by verseId
- Remove hardcoded VERSE_CATALOG

Phase 3 will:
- Add a new templateCompiler/ module
- Wire compiler output into the creation endpoint

The areas most likely to cause silent regressions are:
- Anything that calls fetchSubAccountUser()
- Anything that calls subAccCreation()
- The verse enter flow
- The hub join/leave flow
- Anything that hardcodes verseType as the primary 
  identity for a piece of data

===================================================
AREA 1 — AUDIT ALL CALL SITES OF 
fetchSubAccountUser()
===================================================

Find every call site of fetchSubAccountUser() across 
the entire codebase.

For each call site document:
- File and line number
- What the caller does with the return value
- Whether it handles a null/missing return gracefully
  or assumes the subaccount always exists
- Whether it passes verseType only or also has 
  verseId available in scope

Then do the following cleanup:

1. Any call site that does not handle a null return 
   gracefully — meaning it would throw or behave 
   incorrectly if fetchSubAccountUser returns null 
   or undefined — add a safe guard. Either an early 
   return with a clear error, or a null check before 
   the subaccount is used.

   This matters because phase 2 will change when 
   and how subaccounts are found, and call sites 
   that assume they always get a result will break 
   silently.

2. Do not change the function signature yet.
   Do not change what it queries yet.
   Only harden the call sites.

===================================================
AREA 2 — AUDIT ALL CALL SITES OF 
subAccCreation()
===================================================

Find every call site of subAccCreation() across 
the entire codebase.

For each call site document:
- File and line number
- What params it passes
- What it does with the return value
- Whether it is called inside a transaction or 
  standalone

Then do the following cleanup:

1. Confirm the function itself has consistent 
   error handling. If it can fail silently 
   (no throw, no error return) fix that — it should 
   always either return the created subaccount or 
   throw a clear error.

2. Any call site that does not handle a failure 
   from subAccCreation — add error handling.

3. Document which call sites are in the hub flow 
   vs the verse entry flow vs other flows. 
   Phase 2 needs to know exactly which call sites 
   need verseId added vs which should remain 
   template-only.

===================================================
AREA 3 — VERSE ENTER FLOW AUDIT AND CLEANUP
===================================================

Files:
- backend-logic/verseArch/verseService.js:4596-4693
- backend-logic/verseArch/verseController.js:39

Do the following:

1. Trace the full enter flow from controller to 
   service to model. Document every step, every 
   DB call, and every assumption it makes.

2. Identify every place that aliases verseName 
   to verseType without validation. Document 
   exactly where this happens.

3. Identify whether the flow currently validates 
   that the numeric verseId in the URL actually 
   corresponds to the verseName in the body.
   If it does not validate this, add a validation 
   step now:
   - Load the verse row by verseId
   - Confirm the row's slug matches verseName
   - If not, return 400 with a clear error message
   This is a correctness fix that should exist 
   regardless of phase 2.

4. Identify whether there is any auth check 
   confirming the requesting user has permission 
   to enter this verse. Document what exists 
   and what is absent.

5. Clean up any dead code, commented-out blocks, 
   or TODO comments in this flow. Do not change 
   logic, only remove debris.

===================================================
AREA 4 — HUB JOIN/LEAVE FLOW AUDIT AND CLEANUP
===================================================

Files:
- backend-logic/roraArch/services/verseHubService.js
  lines 181-301 (join), 568-649 (leave)
- backend-logic/roraArch/models/verseHubModel.js
  lines 121-178, 421-482

Do the following:

1. Trace the full join flow from request to DB write.
   Document every step.

2. Trace the full leave flow from request to DB write.
   Document every step.

3. Identify every place verseType is used as the 
   sole identity for a join/leave operation. 
   Mark each one with a comment:
   // PHASE-2: needs verseId awareness
   Do not change the logic. Only mark it so phase 2 
   knows exactly where to operate.

4. Check whether the join flow is idempotent.
   If a user calls join twice for the same verse,
   does it error, silently duplicate, or handle 
   gracefully? If it is not idempotent, fix it.

5. Check whether the leave flow has the same 
   idempotency — calling leave on a verse you 
   are not in should not throw. Fix if needed.

6. Clean up dead code and TODO comments in 
   these flows. Do not change logic.

===================================================
AREA 5 — verseModel.js IDENTITY FUNCTIONS
===================================================

Files:
- backend-logic/verseArch/verseModel.js

Focus on:
- fetchSubAccountUser() lines 329-338
- resolveVerseIdByName() lines 341-353
- fetchVersePayload() or equivalent lines 318-326

Do the following:

1. For resolveVerseIdByName():
   It currently queries by payload->>'id' 
   (the old JSON slug).
   The verses table now has a real slug column 
   from migration 42.
   
   UPDATE this function now to query by slug 
   column instead of payload->>'id'.
   
   This is safe to do before phase 2 because the 
   slug column was backfilled with the same values 
   as payload->>'id' during migration 42. 
   The query result will be identical. 
   This is a pure cleanup that removes the brittle 
   JSON lookup.

2. For fetchVersePayload() or equivalent:
   It currently loads a column called payload.
   Migration 42 renamed that column to compiled_payload.
   
   UPDATE this function now to query compiled_payload
   instead of payload. 
   
   Check every other place in verseModel.js and 
   verseService.js that references the payload 
   column by name and update those references too.
   This is a required fix — the column no longer 
   exists under the old name.

3. For fetchSubAccountUser():
   Do not change the query logic yet.
   Do add a JSDoc comment above it documenting 
   exactly what it returns and what it returns 
   when no subaccount is found (null? undefined? 
   empty object?). Phase 2 needs this to be clear.

===================================================
AREA 6 — compiled_payload COLUMN RENAME SWEEP
===================================================

Migration 42 renamed the payload column to 
compiled_payload on the verses table.

This means any backend code that references 
.payload or ["payload"] when reading from the 
verses table is now broken.

Do a full sweep of:
- backend-logic/verseArch/verseModel.js
- backend-logic/verseArch/verseService.js
- backend-logic/roraArch/ (all files)

Find every reference to the payload column 
being read from or written to the verses table.

Update every one of them to use compiled_payload.

This is not optional. These references are 
currently broken against the live schema.

Document every file and line you updated.

===================================================
AREA 7 — VERSE CAPABILITY GATE AND 
STATIC REGISTRIES
===================================================

Files:
- backend-logic/roraArch/contracts/verseCapabilityGate.js
  lines 25-80
- backend-logic/roraArch/contracts/statePanelRegistry.js
  lines 33-220

Do the following:

1. In verseCapabilityGate.js:
   Add a comment block at the top of the capability 
   map explaining:
   // PHASE-2-NOTE: this map currently hardcodes 
   // capabilities for the four founder verse types.
   // Phase 2 will make this template-driven.
   // Until then, user-created verses will fall 
   // through to the default/fallback capability tier.
   
   Confirm a fallback/default capability tier exists 
   for unknown verse keys. If it does not exist, 
   add a sensible default tier that permits basic 
   feed, chat, and settings capabilities.
   
   Do not restructure the gate. Just add the fallback 
   and the comment.

2. In statePanelRegistry.js:
   Same treatment. Add a comment block:
   // PHASE-2-NOTE: this registry currently hardcodes 
   // panel definitions for the four founder verse types.
   // Phase 2 will make this instance-driven.
   // Until then, user-created verses will use the 
   // default panel set.
   
   Confirm a default panel set exists for unknown 
   verse keys. If not, add one based on the most 
   generic existing set.

===================================================
AREA 8 — recommendationConfig.js ISOLATION
===================================================

File:
- backend-logic/roraArch/services/recommendationConfig.js
  lines 12-52

The VERSE_CATALOG array hardcodes the four verse keys.

Do the following:

1. Do not remove VERSE_CATALOG yet.
   Instead, add a comment above it:
   // PHASE-2-NOTE: replace this static array with 
   // a DB-backed query against verse_metadata.
   // This is a known phase 2 task.

2. Audit every place VERSE_CATALOG is consumed.
   Document the file and line of each consumer.
   Check whether any consumer would break if 
   VERSE_CATALOG contained additional keys beyond 
   the four current ones. If a consumer would break 
   (for example if it has hardcoded switch/case 
   logic that does not handle unknown keys), 
   add a default/fallback case now.

===================================================
AREA 9 — GENERAL CODEBASE HEALTH IN SCOPE FILES
===================================================

For all files listed in this brief, while you are 
already reading them:

1. Remove any console.log statements that are 
   clearly debug artifacts (not intentional 
   operational logging). 

2. Remove commented-out code blocks that are 
   clearly dead (not TODO or FIXME markers, 
   just old commented code).

3. Do not refactor function structure.
   Do not rename anything beyond what is 
   explicitly listed in area 5 and 6.
   Do not change business logic.
   Only remove debris.

===================================================
REPORT FORMAT
===================================================

When all work is complete, produce a written report 
with these sections:

SECTION 1 — compiled_payload rename sweep
List every file and line updated.

SECTION 2 — fetchSubAccountUser call sites
Full inventory: file, line, graceful null handling 
(yes/no), verseId available in scope (yes/no).
List every site hardened.

SECTION 3 — subAccCreation call sites
Full inventory: file, line, flow type 
(hub/entry/other), error handling (yes/no).
List every site hardened.

SECTION 4 — verse enter flow findings
What was found, what was fixed, what phase 2 
needs to know.

SECTION 5 — hub join/leave findings
What was found, what was fixed, list of every 
line marked with PHASE-2 comment.

SECTION 6 — resolveVerseIdByName update
Confirm the function now uses slug column.
Confirm it was tested.

SECTION 7 — capability gate and panel registry
Confirm fallback tiers exist. Confirm comments added.

SECTION 8 — recommendationConfig
List every consumer of VERSE_CATALOG found.
Confirm fallback handling added where needed.

SECTION 9 — dead code removed
List every file and what was removed.

SECTION 10 — phase 2/3 risk flags
List anything found during this pass that phase 2 
or 3 should be careful about that was not already 
known. Be honest. If something looks risky, say so.

===================================================
IMPORTANT RULES
===================================================

- Do not implement any phase 2 or phase 3 logic.
  The PHASE-2-NOTE comments are markers, not 
  invitations to implement.

- The only functional code changes permitted are:
  a) compiled_payload column reference updates 
     (area 6 — these are broken right now)
  b) resolveVerseIdByName slug column update 
     (area 5 — this is a safe cleanup)
  c) Null/error handling hardening on call sites 
     (areas 1 and 2)
  d) Enter flow verseId/verseName validation 
     (area 3 item 3 — this is a correctness fix)
  e) Join/leave idempotency fixes 
     (area 4 items 4 and 5)
  f) Capability gate and panel registry fallbacks 
     (area 7)

- Everything else is comments, documentation, 
  and debris removal.

- Do not apply migrations. Do not create new 
  migration files.

- End with the full written report. 
  The report is a required deliverable, 
  not optional.