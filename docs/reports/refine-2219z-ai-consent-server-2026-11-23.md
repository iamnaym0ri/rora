# 2.2.19z (server, #2679): the AI setup consent, stored per account

The owner asked on 23 Nov that the one-time "Your Verse is built with AI" sheet show **once per account, on any device**.
This adds the server side; android builds the client against the same contract (#2680).

- Branch: `server/refine`. Code commit: `99761cce2`. Ships with 2.2.19z.
- No migration and no new table. No production write in this turn.

| Item | State |
|---|---|
| Routes (contract) | **Fixed**, `99761cce2` |
| Storage + erasure | **Fixed**: the existing per-account settings store, which erasure already purges |
| Tests (contract, idempotency, auth, CSRF, erasure) | **Fixed**: 15/15 |

## Routes

Both routes live at `roraArch/mainController.js:1581-1582`, mounted at `/rora/main`.

- **`GET /rora/main/verse-create/ai-consent`**
  - Answers `200 { consented, consentedAt, copyVersion }` for the session's account (`consentedAt` and `copyVersion`
    are `null` when there is no consent).
  - Middleware: `requireAuth`, then the rate limit `ai-consent-read` (60 per minute per account).
  - Sends `Cache-Control: private, no-store`.
  - A store failure answers `503 { code: "ai_consent_unavailable" }`. A failure never reads as "not consented"; the
    client shows the sheet when the GET fails.
- **`POST /rora/main/verse-create/ai-consent` `{ copyVersion }`**
  - Answers `200 { consented: true, consentedAt }`.
  - Middleware: `requireAuth`, then the rate limit `ai-consent` (20 per minute), then `validate(aiSetupConsentSchema)`
    (`copyVersion` must match `^[a-z0-9-]{1,40}$`, else 400). The global CSRF double-submit applies; no exemption
    covers the path.
  - **Idempotent:**
    - the first `consentedAt` is always kept;
    - the same `copyVersion` writes nothing;
    - a newer `copyVersion` replaces the stored one. Newer means it sorts after the stored version, which holds
      because the versions are dated (`ai-setup-2026-11-23`). The time it was accepted is kept as `copyVersionAt`,
      which is not exposed;
    - an older `copyVersion` never downgrades the stored one.
- **Per account:** the account is always the session's user (`req.user`). A body field can't choose it. The consent
  belongs to neither a persona nor a device.
- **No server enforcement on Assemble.** The client asks before it sends, so an old client keeps working.

## Storage, and why

The consent lives in the account's existing settings row, `rora_main_settings.settings.aiSetupConsent =
{ consentedAt, copyVersion, copyVersionAt }`.

- Rules: `roraArch/contracts/aiSetupConsent.js`. Handlers: `roraArch/services/aiSetupConsentService.js`. Schema:
  `roraArch/schemas/aiSetupConsentSchema.js`.
- **Writes** go only through `settingsModel.updateSettingsDocument`, the optimistic read-modify-write that every
  settings writer uses. If another save lands at the same moment, it is re-applied, never lost; the tests drive such a
  conflict. An account without a settings row gets one, through the same `save_main_settings_choices_v1`.
- **The settings answers are unchanged:**
  - `GET /settings` and `PATCH /settings` leave the section out (`settingsService.js:384`, `:579`), so a client that
    saves the whole document can never carry it back;
  - a settings patch that names `aiSetupConsent` is refused as an unknown section (it isn't in `mainSettingsSchema`);
  - the other document writers (the Verse root settings, the account-name sync and the rest) copy the stored document,
    so they keep the section.
- **Why not a new table:** account erasure (`purge_account_database_v2`) takes its table list from
  `DELETION_MANIFEST` in the API, and it raises `unclassified_account_reference` for any account foreign key that the
  list doesn't name. A new table would therefore need an erasure-manifest change. Every erasure would also fail between
  the migration and the API deploy. The settings row avoids both.

## Erasure coverage

- `rora_main_settings` is in the erasure manifest as `{ table: "rora_main_settings", columns: ["user_id"], disposition:
  PURGE }` (`contracts/accountDeletion.js:122`).
- In the live catalog (checked read-only on 23 Nov), it has the foreign key `rora_main_settings_user_id_fkey`:
  `user_id -> rora(id) ON DELETE CASCADE`.
- So the consent goes with the account and its settings. Account-deletion semantics are unchanged: no new row type, no
  new disposition.

Live check: 42 settings rows, none with `aiSetupConsent` yet.

## Legal bindings

`mainController.js` and `settingsService.js` are bound in `shared/legal/release.json`. Their hashes were re-recorded, and
`assertLegalArtifactIntegrity({ verifySources: true })` passes.

## Tests

All runs use `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x` from `backend-logic/`.

- `npx vitest run tests/aiSetupConsent2219z.test.mjs`: **15 passed**. It covers:
  - the rule, the regex and the idempotency, through the real settings-document updater, including a concurrent save
    and a first row;
  - the handlers: 200, 401 and 503, no-store, and per account (a body `userId` is ignored);
  - the real router: `requireAuth` first, then the rate limit, the schema on the POST, and the handler last; a bad
    `copyVersion` is 400;
  - `requireAuth` without a session is 401;
  - CSRF: no exemption in `server.js` covers the path, and a POST without the token is 403;
  - GET and PATCH `/settings` leave the section out and keep it stored, and a patch naming it is 400;
  - the erasure-manifest entry.
- `npx vitest run tests/parentLockSettings.test.mjs tests/minorMode014.test.mjs tests/release2218DefaultVerse.test.mjs
  tests/release2218VerseProfileMedia.test.mjs tests/parentLinkRoutes.test.mjs`: **61 passed** (the settings service and
  router callers).
- `npx vitest run tests/textScreeningGate.test.mjs tests/minorModeUnknownAgeExit.test.mjs tests/appVersionGate.test.mjs
  tests/release2219kAccountSwitchRoutes.test.mjs`: **65 passed** (the route-inventory tests).
- `node tests/verseContainmentCoverage.contract.mjs`: 13 of 14. The 1 failure ("the containment gate is mounted BEFORE
  any other middleware") was there before this change.

## Unresolved

- None for this item. It deploys with the 2.2.19z API. The stored record is part of the account's settings row, so it
  goes with the account and is readable by its owner only through this GET.
