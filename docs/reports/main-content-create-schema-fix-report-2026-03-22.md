# Main Content Create Schema Fix Report

Date: 2026-03-22
Scope: Investigate why the Main post feature was not working properly and fix the active create-content contract mismatch.

## Fixed

1. The `/rora/main/content/create` validation schema now accepts the active composer payload shape.
   Evidence:
   - `backend-logic/roraArch/schemas/createContentSchema.js:19-49`

2. The same schema still accepts legacy snake_case fields and normalizes both shapes into the camelCase body that `mainContent.createContent` already reads.
   Evidence:
   - `backend-logic/roraArch/schemas/createContentSchema.js:37-49`

## Partially Fixed

None.

## Deferred

None.

## Audit Mismatch

Before this fix, the active Main composer path and the backend route validator disagreed about field names:

- active frontend composer sends:
  - `postType`
  - `textContent`
  - `caption`
  - `allowLikes`
  - `allowComments`
  - `replyPermission`
  - `blocks`

- backend validation previously expected:
  - `post_type`
  - `text_content`

Because the validation middleware replaces `req.body` with the parsed schema output, the unknown camelCase keys were being stripped before `mainContent.createContent` ran. That left `postType` undefined at service time and caused create requests to fail the service guard.

Evidence:
- `rora-frontend/src/main/composer/hooks/useContentCreate.js:14-66`
- `backend-logic/middlewares/validate.js:12-23`
- `backend-logic/roraArch/services/mainContentService.js:101-112`

## Root Cause

The active post feature uses the new composer flow:
- frontend calls `/rora/main/content/create`
- route validation was still legacy-shaped
- service logic was already updated for camelCase

That mismatch broke the submit path.

## Verification

1. Direct schema verification with representative payloads:
   - camelCase payload like the active composer sends: parse success
   - snake_case payload like older callers may send: parse success

2. Confirmed active caller:
   - `rora-frontend/src/main/composer/hooks/useContentCreate.js:57`

## Files Changed

- `backend-logic/roraArch/schemas/createContentSchema.js`
- `docs/reports/main-content-create-schema-fix-report-2026-03-22.md`
