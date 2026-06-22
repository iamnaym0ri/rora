# RORA VERSE RESOURCES

# R6 — PRIVATE RESOURCE STORAGE + SIGNED URL ACCESS + LIVE E2E CERTIFICATION

# Agent: Claude Code / Claude Opus

# Mode: Storage security implementation + backend access gate + verification pass

# Scope:

# Private resource file storage

# Signed URL generation

# Permission-gated file access

# Resource file visibility semantics

# Public-safe legacy compatibility

# Live/dev multi-member E2E verification if safe environment exists

# Output report:

# docs/reports/platform-reconstruction/verse-resources-r6-private-storage-live-e2e-report.md

---

## 0. ABSOLUTE INSTRUCTION

You are implementing a storage hardening phase for Verse Resources.

This phase exists because R5 certified Verse Resources V1 with caveats:

* files are public-safe only
* no signed/private file access exists
* no live/dev multi-member E2E was run

Your job is to fix the storage privacy limitation and, if a safe non-production environment exists, run the missing live/dev E2E certification.

Do not build Hearth resources.
Do not build Open Hours resources.
Do not build boards integration.
Do not build saved/share.
Do not build analytics dashboards.
Do not build semantic/global search.
Do not build dedup/versioning.
Do not build cross-verse clone/import/template resources.
Do not build Verse Studio resource upload management.
Do not run production write probes.
Do not upload private files to production.
Do not claim private storage is complete unless permission-gated signed URLs are actually implemented and tested.

This phase is about:

* private bucket / private storage path
* signed expiring URLs
* permission-gated file access
* compatibility with existing public-safe files
* live/dev certification if safe

---

## 1. CURRENT SYSTEM CONTEXT

Verse Resources completed:

### R1

Backend substrate:

* `verse_resources`
* `verse_resource_links`
* resource model/service/routes
* public-safe upload
* permission evaluator
* audit
* cleanup helper

### R2

Command Panel resource library:

* create link/text/file
* edit/archive/delete
* public-safe file warning
* diagnostics/unavailable state

### R3

Channel Hub runtime adapter:

* channel resource shelf
* attach/detach
* channel delete cleanup

### R4

Moderation/reporting:

* `target_type = resource`
* report from shelf/library
* remove/restore resource moderation status

### R5

Certification + platform awareness:

* local contracts/build/visual proof passed
* platform awareness added
* final verdict: V1 certified with caveats
* blocker to GREEN: no live/dev multi-member DB E2E
* main product caveat: public-safe-only file storage

R6 addresses the storage caveat and then attempts the missing live/dev verification.

---

## 2. READ THIS CONTEXT FIRST

Before implementation, read these reports if present:

docs/reports/platform-reconstruction/verse-resources-r0-decision-lock-report.md
docs/reports/platform-reconstruction/verse-resources-r1-core-backend-report.md
docs/reports/platform-reconstruction/verse-resources-r2-command-panel-library-report.md
docs/reports/platform-reconstruction/verse-resources-r3-channel-hub-runtime-report.md
docs/reports/platform-reconstruction/verse-resources-r4-moderation-reporting-report.md
docs/reports/platform-reconstruction/verse-resources-r5-certification-platform-awareness-report.md
docs/reports/platform-context/verse-resources-current-state-report.md

If any report is missing or malformed, continue by inspecting the actual source code and list the issue in the final report.

Treat R0-R5 as binding.

---

## 3. REQUIRED CONTEXT RE-GATHERING

Before modifying code, inspect storage, resource, and permission code.

### 3.1 Storage helpers

Inspect:

backend-logic/shared/mediaUpload.js
backend-logic/shared/storageUrl.js
backend-logic/shared/supabaseAdmin.js
backend-logic/middlewares/multer.js

Search for:

uploadToBucket
getPublicUrl
createSignedUrl
signedUrl
signed_url
private bucket
rora-media
storage_object_key
storage_public_url

Confirm:

* current bucket names
* whether any signed URL helper exists
* whether Supabase admin client can call signed URL methods
* how object keys are generated
* how upload MIME/size validation works
* how existing public storage paths should remain compatible

### 3.2 Resource backend

Inspect:

backend-logic/verseArch/resources/resourceTypeRegistry.js
backend-logic/verseArch/resources/verseResourceModel.js
backend-logic/verseArch/resources/verseResourceService.js
backend-logic/verseArch/resources/verseResourceController.js
backend-logic/verseArch/resources/verseResourceRoutes.js
backend-logic/verseArch/resources/verseResourcePermissions.js
backend-logic/verseArch/resources/verseResourceSchemas.js

Confirm:

* file creation flow
* shaped resource response
* permission evaluator
* `canViewResource`
* `canManageResource`
* visibility filtering
* storage fields currently stored
* public-safe warning fields

### 3.3 Frontend resource surfaces

Inspect:

rora-frontend/src/api/verseResources.js
rora-frontend/src/api/verseResourcesCore.js
rora-frontend/src/api/channelResourceShelf.js
rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx
rora-frontend/src/blocks/features/channelResourceShelf.jsx
rora-frontend/src/blocks/features/actionSheetBlock.jsx
rora-frontend/src/commands/providers/resourceCommands.js

Confirm:

* how file URLs are opened
* where public-safe warning appears
* where storage status appears
* how resource detail opens files
* how Channel Hub opens files
* how diagnostics describe storage

### 3.4 Tests

Inspect:

backend-logic/tests/verseResourcesContract.mjs
backend-logic/tests/verseResourcesEndToEndContract.mjs
backend-logic/tests/verseResourceModerationContract.mjs
backend-logic/tests/verseChannelResourceCleanup.contract.mjs
rora-frontend/src/commands/**tests**/verseResources.contract.mjs
rora-frontend/src/commands/**tests**/channelResources.contract.mjs
rora-frontend/src/commands/**tests**/verseResourceReporting.contract.mjs
rora-frontend/tests/visual/verse-resources-command-panel.spec.ts
rora-frontend/tests/visual/verse-resources-channel-hub.spec.ts

Extend rather than duplicate.

---

## 4. STORAGE DESIGN REQUIREMENTS

R6 must move resource file access from “public-safe only” to “permission-gated signed URL” for private-capable file resources.

### 4.1 Bucket strategy

Choose and implement one safe strategy.

Preferred:

* keep existing `rora-media` public bucket for legacy/public-safe media
* add/use a private resource bucket, for example:
  `rora-resource-private`
  or repo-conventional equivalent

Do not move existing public files automatically unless migration tooling is deliberately built.

### 4.2 Resource storage modes

Introduce explicit storage mode semantics.

Possible modes:

public
private

or if existing code already has `storage_access_mode`, use:

public
private

Rules:

* public resources may continue to use public URLs if intended
* owner_only/members file resources should use private storage
* private file resources should not expose permanent public URLs
* private files must be accessed only through a signed URL endpoint
* legacy/public-safe files remain supported

If schema lacks a storage access field, add one through migration.

Possible new/updated fields:

storage_access_mode text DEFAULT 'public'
signed_url_expires_in_seconds int optional config
storage_public_url nullable for public files only

Do not break existing rows.

### 4.3 Signed URL helper

Add a backend helper.

Suggested file:

backend-logic/shared/resourceStorage.js

or repo-conventional equivalent.

It should support:

uploadResourceObject({ file, accessMode, resourceType, actor, verseId })
createResourceSignedUrl({ bucket, objectKey, expiresInSeconds })
deleteResourceObject if existing lifecycle supports deletion later
normalizeStorageMetadata

Signed URL helper must:

* use Supabase storage signed URL API
* return short-lived URLs
* never produce signed URLs without a resource permission check upstream
* be mockable/testable

Recommended expiry:

60 seconds to 5 minutes

Choose a reasonable constant and document.

### 4.4 Permission-gated access endpoint

Add endpoint:

GET /verses/:id/resources/:resourceId/access

or:

POST /verses/:id/resources/:resourceId/access

Use existing route style.

Behavior:

* require auth
* load resource by verse_id + resourceId
* check `canViewResource`
* check status/moderation_status
* if resource is public:
  return public URL/access info
* if resource is private:
  generate signed URL
  return signed URL + expiry
* do not leak existence if viewer cannot view

Response:

{
ok: true,
access: {
mode: "public" | "private",
url: "...",
expiresAt: "...",
expiresInSeconds: 120,
mimeType,
originalFilename
}
}

For private files:

* no permanent URL in normal resource list response
* signed URL only through this endpoint

### 4.5 Upload behavior

Update resource file upload:

* links/text unchanged
* file/image/pdf upload chooses storage mode based on visibility or explicit request

Recommended v1 rule after R6:

* visibility = public:
  public storage allowed
* visibility = members or owner_only:
  private bucket required
* if private bucket unavailable:
  fail clearly, do not fallback to public silently

Alternative stricter rule:

* all new file/image/pdf resources go to private bucket
* public resources still use signed URLs or optionally public URLs

Choose one and document.

The safest product rule:

all new resource file uploads use private storage,
access endpoint handles all file opens,
public visibility only controls who can request access.

This is cleaner if feasible.

### 4.6 Existing public-safe rows

Do not break existing resources that already have public URLs.

For old rows:

* `storage_access_mode` may be missing/null/public
* they remain openable through existing public URL or access endpoint
* UI still labels them public-safe
* migration/backfill can set them to public if needed

Do not pretend old public files are private.

### 4.7 Public-file warning update

Update copy.

Before R6:

files use public storage; anyone with raw URL may open

After R6:

* private resources use expiring access links
* older/public resources may still use public storage if marked public
* do not upload sensitive files unless resource is marked private/signed-access enabled

Copy should be precise.

Example:

Private resource files are opened through short-lived access links. Public or legacy public-safe files may still use public URLs.

Do not claim all old files are private.

---

## 5. DATABASE / MIGRATION REQUIREMENTS

Inspect current schema before deciding if migration is required.

Likely migration needed:

backend-logic/scripts/sql/<date>_verse_resource_private_storage.sql

Possible migration:

ALTER TABLE verse_resources
ADD COLUMN IF NOT EXISTS storage_access_mode text NOT NULL DEFAULT 'public';

ADD CHECK:
storage_access_mode IN ('public','private')

Optional:

signed_url_required boolean generated? probably not needed
storage_provider text default 'supabase'
storage_bucket already exists
storage_object_key already exists
storage_public_url already exists

Backfill:

existing file/image/pdf rows default to `public`
link/text rows can remain `public` or null depending model

No destructive migration.

If Supabase bucket creation cannot be represented in SQL safely, document required manual Supabase storage step:

create private bucket `<bucket-name>`
public access disabled
service role can upload/read
client cannot list/read directly

Do not pretend the bucket exists if it must be manually created.

---

## 6. BACKEND IMPLEMENTATION REQUIREMENTS

### 6.1 Resource model

Update model to support:

storage_access_mode
private storage metadata
safe shaping:
public URL omitted for private files in list/detail
signed URL never stored
signed URL never persisted

### 6.2 Resource service

Update service to support:

* upload to private bucket for private file resources
* access endpoint permission check
* signed URL generation
* legacy public-safe fallback
* no visibility widening
* no raw private URL leakage
* owner/member/visitor access rules

### 6.3 Resource controller/routes

Add:

GET or POST /verses/:id/resources/:resourceId/access

Wire to service.

### 6.4 Resource schemas

Validate:

* optional storage_access_mode if user-facing
* visibility/access rules
* private files require file-backed types
* no invalid mode

### 6.5 Moderation snapshots

Update if needed:

* resource snapshots should include storage_access_mode
* do not include signed URL
* do not include raw private URL
* public-safe flag should reflect actual access mode

### 6.6 Audit

Emit or update audit metadata for:

resource_created
resource_updated

Include:

storage_access_mode
private_storage_enabled boolean

Do not fail mutations if audit fails.

---

## 7. FRONTEND IMPLEMENTATION REQUIREMENTS

### 7.1 Resource file opening

Update file open behavior.

Instead of opening `storage.publicUrl` directly for all files:

* call resource access endpoint
* receive URL
* open URL
* handle expiry/access denied/errors

Use access endpoint for all file/image/pdf resources if possible.

### 7.2 Command Panel

Update:

* upload form copy
* storage status diagnostics
* resource detail storage chip
* public/private mode display
* warnings

If upload mode is user-selectable:

* public
* members/private
* owner-only/private

But avoid confusing UI. Visibility may be enough.

### 7.3 Channel Hub shelf

Update:

* file-backed card open action calls access endpoint
* show private/expiring access label for private files
* legacy public files remain public-safe label

### 7.4 Moderation queue

Update snapshot display if storage_access_mode exists.

Do not show signed URLs.

### 7.5 Platform awareness

Update R5 awareness/status:

* private resource storage available if implemented
* signed URL access available
* public legacy files supported
* private files no longer unavailable

Do not falsely say private storage available unless bucket/helper/access endpoint all work.

---

## 8. LIVE/DEV E2E VERIFICATION REQUIREMENTS

After implementation, attempt the R5 missing live/dev gate.

Only run this if a safe non-production DB/storage environment is explicitly available.

Do not write to production.

Required live/dev steps:

1. owner creates private members file resource
2. owner creates owner_only private file resource
3. owner attaches members resource to channel
4. member sees members resource
5. member opens file through signed URL
6. member cannot see/open owner_only file
7. visitor cannot open members/owner_only file
8. member reports resource
9. owner/mod removes resource through moderation
10. member no longer sees/opens resource
11. owner/mod restores resource
12. member sees/opens resource again
13. channel archive/delete removes channel link
14. resource row remains
15. signed URL expires or at least returns a short expiry

If no safe environment exists, produce exact manual verification steps and keep verdict YELLOW.

---

## 9. TESTING REQUIREMENTS

### 9.1 Backend tests

Add/extend tests for:

* private storage mode accepted
* public storage mode preserved for legacy/public rows
* private upload does not store public URL
* access endpoint checks canViewResource
* member gets signed URL for members resource
* member denied owner_only resource
* visitor denied members resource
* removed/deleted resource denied
* signed URL helper called only after permission passes
* signed URL not persisted
* moderation snapshot has no signed URL/raw private URL
* existing R1-R5 contracts still pass

### 9.2 Frontend tests

Add/extend tests for:

* file card calls access endpoint
* private file open uses returned signed URL
* access denied shows error
* public/legacy file behavior still works
* upload copy no longer says all files are public if private mode works
* no private file copy appears unless backend says available
* diagnostics show private storage available/deferred correctly

### 9.3 Visual tests

Add/extend:

* private file upload/status copy
* signed-access file card
* access denied state
* updated platform awareness storage status

---

## 10. VALIDATION COMMANDS

Run existing resource tests:

```bash
node backend-logic/tests/verseResourcesContract.mjs
node backend-logic/tests/verseChannelResourceCleanup.contract.mjs
node backend-logic/tests/verseResourceModerationContract.mjs
node backend-logic/tests/verseResourcesEndToEndContract.mjs
```

Run new storage tests:

```bash
node backend-logic/tests/verseResourcePrivateStorageContract.mjs
```

Run frontend tests:

```bash
node rora-frontend/src/commands/__tests__/verseResources.contract.mjs
node rora-frontend/src/commands/__tests__/channelResources.contract.mjs
node rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs
node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs
```

Run new frontend storage tests if added.

Run build:

```bash
npm --prefix rora-frontend run build
```

Run Playwright:

```bash
npx playwright test tests/visual/verse-resources-command-panel.spec.ts
npx playwright test tests/visual/verse-resources-channel-hub.spec.ts
```

Run new storage visual test if added.

No production write probes.

---

## 11. ACCEPTANCE CRITERIA

R6 is GREEN only if:

* private/signed resource file access is implemented
* private files do not expose permanent public URLs
* signed URLs are generated only after permission checks
* signed URLs are short-lived
* old public-safe rows remain supported
* Command Panel file open uses access endpoint
* Channel Hub file open uses access endpoint
* moderation snapshots do not include signed/private raw URLs
* platform diagnostics accurately report private storage status
* tests/build/visual proof pass
* live/dev multi-member E2E is run against a safe non-production environment

R6 is YELLOW if:

* private/signed storage implementation passes local tests but live/dev E2E could not be run
* private bucket requires manual Supabase setup and was documented but not available
* legacy public files supported but not migrated
* visual proof partial but contracts/build pass

R6 is RED if:

* private files still expose public URLs
* signed URLs are generated without permission check
* member can access owner_only file
* removed/deleted resource can be accessed
* public/private copy is misleading
* tests fail
* report missing

---

## 12. REPORT REQUIRED STRUCTURE

Create:

docs/reports/platform-reconstruction/verse-resources-r6-private-storage-live-e2e-report.md

Report must include:

### 1. Verdict

GREEN / YELLOW / RED

### 2. Executive Summary

What was built and what remains.

### 3. Context Re-Gathered

Reports/files inspected.

### 4. Files Changed

All files created/modified.

### 5. Storage Architecture

Explain:

* bucket strategy
* access modes
* signed URL helper
* access endpoint
* legacy public file handling

### 6. Migration / Manual Storage Setup

Explain:

* migration file path if any
* whether applied
* Supabase bucket manual setup if required
* exact bucket policy needed

### 7. Backend Permission Gate

Explain:

* access endpoint
* permission checks
* denied cases
* removed/deleted behavior

### 8. Frontend File Access

Explain:

* Command Panel
* Channel Hub shelf
* error handling
* copy/warnings

### 9. Public vs Private File Behavior

Dedicated section.

Explain:

* new private behavior
* legacy public behavior
* what still remains public

### 10. Moderation Snapshot Privacy

Confirm:

* no signed URL stored
* no raw private URL leaked

### 11. Live/Dev E2E Gate

State:

* run or not run
* environment
* steps
* results
* remaining manual verification

### 12. Tests Run

Commands/results.

### 13. Screenshots / Visual Proof

List screenshots.

### 14. Deferred / Not Implemented

Must include:

* Hearth resources
* Open Hours resources
* boards
* saved/share
* analytics
* semantic search
* dedup/versioning
* cross-verse reuse
* Verse Studio resource manager

### 15. Risks / Caveats

Include:

* bucket setup
* legacy public rows
* signed URL expiry
* revocation limitations
* live/prod verification status

### 16. Final Certification Status

Use:

PRIVATE RESOURCE STORAGE CERTIFIED
or
PRIVATE RESOURCE STORAGE CERTIFIED WITH CAVEATS
or
PRIVATE RESOURCE STORAGE NOT CERTIFIED

### 17. Recommended Next Phase

Recommend one:

* Hearth Resource Adapter
* Open Hours Resource Materials
* Full Hybrid Club Resource Adapter Pack
* Saved/Share Resources
* Cross-Verse Clone/Import/Templates

Do not begin it.

---

## 13. FINAL RESPONSE TO USER

When complete, respond with:

1. Verdict
2. Storage fix summary
3. Migration/manual bucket status
4. Signed URL/access endpoint status
5. Live/dev E2E status
6. Tests run
7. Remaining caveats
8. Recommended next phase
9. Report path

Stop after the report.
