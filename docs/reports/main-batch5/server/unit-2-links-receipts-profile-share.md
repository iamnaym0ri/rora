# MAIN-B5 server unit 2: link pages and deep links, receipted edits, profile share, saves, attachments

**Branch:** `server/main-batch5`. This continues server-source #329 (`bf9bbc79`).
**Status:** consumable **server-source**, not the complete backend candidate. Nothing is deployed, migrated or installed. This report claims no review or owner acceptance.

**Implementation commits:**

| Commit | Contract |
|---|---|
| `3dd48e06` | C5-9.15, C5-9.16 |
| `5cc70d42` | C5-1.4 |
| `e7c8eb20` | C5-10.3, C5-5.2 |

The documentation and legal-binding commit follows them. Contracts: [contracts.md](../contracts.md). Production steps so far: [release-steps-draft.md](release-steps-draft.md).

## Findings (read-only evidence, 2026-10-18)

| Finding | Evidence |
|---|---|
| **Shared links unfurl bare.** `https://rorasocial.com/s/...` and `app.rorasocial.com/s/...` return the SPA shell to crawlers too: title "Rora", no Open Graph tags. The backend's card route exists only on `api.rorasocial.com`. | `curl -A Discordbot/2.0` on both hosts, compared with the API host |
| **Share links are built on `https://rorasocial.com`.** | Railway variables, read-only, with only the four URL keys printed: `FRONTEND_ORIGIN = FRONTEND_URL = https://rorasocial.com`; `PUBLIC_SHARE_BASE_URL` and `PUBLIC_SITE_URL` unset. Both hosts serve the same Vercel build (same `index-UO564uYs.js`). |
| **Android App Links can't verify on the installed phones.** Both phones run debug-signed builds with certificate SHA-256 `2883ac87…` (B4 install receipts), but the live `assetlinks.json` lists only `4B:7C:F5:6F…`. | Live `assetlinks.json` on both hosts; `origin/android/main-batch4` install receipts |
| **Android declares App Links only for `app.rorasocial.com`** (`${webLinkHost}` from `VITE_MOBILE_SITE_ORIGIN`), not the canonical `rorasocial.com`. | `rora-frontend/android/app/src/main/AndroidManifest.xml`, `build.gradle` |
| **The receipts table only covers inserts.** Edits (`mutate_owned_*_comment_v1`, which are UPDATEs) leave no receipt, and `profile_verse_comments` has no operation columns. | Live catalog: the `record_client_operation_v1` trigger on `rora_posts`, `rora_comments` and `main_messages` only; the receipt kind CHECK has 3 kinds |
| **Latent save gap.** Joined-feed saves of Verse posts use `<verse_type>_post`, which `savedPostId` didn't recognise. Such saves skipped the access check and were listed from client snapshots. Live data has 10 `post` and 4 `reader_work` saves, none affected yet. | `feedSavedIdentity.js`, `savedPostId`, live `saved_content` counts |
| **Profile links matched usernames as ILIKE patterns** (`%`, `_`), and a hidden account's profile still resolved. | `shareModel.getProfileForShare`, `resolveShareTarget` |

## Results by requirement

| ID | Result | Evidence |
|---|---|---|
| **B5-09.15** | Implemented, server and website hosting. A readable public item gets the full card (`og:*`, `twitter:*`, App Links meta, absolute image). A public Verse's members-only post gets that Verse's card; everything else gets one generic `noindex` card. Video items never become `og:image`. There is no meta refresh, and the web link can't loop. The website rewrites crawler user agents on `/s/*` to the API card (`card=1`). | `mainBatch5LinkPages.test.mjs` (11) |
| **B5-09.16** | Contract published: origins, route and ID grammar, the app and web resolution path (C5-9.3 packet), and the association-file content. `assetlinks.json` gains the debug signer; AASA gains the `?rora_web=1` exclusion. Android must add the canonical host to its App Links filter. The owner deploys the website from R. | contracts.md C5-9.16; the website diffs |
| **B5-10.1** | Profile links share the same grammar, cards and hosting. Hidden profiles don't resolve; usernames match literally. | Link-page tests (profile cases) |
| **B5-01.4** | Implemented, server side. Keyed comment edits and Profile comment creates and edits are receipted in the same transaction, replay-safe and readable status-first. Unkeyed calls are unchanged; keyed calls fail closed before the migration. Native Reader and Showcase discussion edits (`verseArch`) are not changed. | `mainBatch5CommentReceipts.test.mjs` (8); pg proof 10/10 |
| **B5-10.3** | Implemented, server side. Recipient search for any user (main Search rules, `canSend` from the messaging policy). A profile can be sent to any user whose policy accepts the sender. The DM profile card is built for each reader. | `mainBatch5ShareSend.test.mjs` (profile: 6); `mainBatch5ProfileCardsSaves.test.mjs` (search 2, cards 3) |
| **B5-11.4** | Confirmed, no server change: one message keeps the client's attachment order (≤3), and the fingerprint binds the order. The limit of 3 is unchanged. | Existing `mainBatch4MainMessageAttachments.test.mjs` ("three stored files resolve in selected order"; the order-binding test) |
| **B5-05.2** | Confirmed for every type, with the access gap fixed. Shown to fail without the fix and pass with it. | `mainBatch5ProfileCardsSaves.test.mjs` (save: 2) |

**Overall:**
- 33 Vitest files and **756 tests pass**, with `privPortalMount` 10/10. [Log](evidence/vitest-unit2.txt).
- Disposable PostgreSQL 17.6: comment receipts 10/10 ([log](evidence/comment-receipts-pgproof.txt)) and report reasons 7/7 ([log](evidence/report-reasons-pgproof-unit2.txt)).

## Migration C5-1.4 (written, proven, not applied)

`backend-logic/scripts/sql/MAIN_B5_2026-10-18_comment_operation_receipts.sql`, with its rollback.
- **Live catalog read first:** `client_operation_receipts` and its CHECK, PK and RLS; `client_operation_tombstones`; the receipt trigger and its function body; both v1 functions and their ACLs; `profile_verse_comments` columns, constraints, grants and RLS; the purge function (it doesn't reference either table).
- **The proof runs over the live function bodies** (`tests/fixtures/mainBatch5LiveCommentFunctions.sql`, captured with `pg_get_functiondef`). Checks:
  - the CHECK is validated and existing receipts are intact;
  - the receipt is written atomically with the edit;
  - a replay changes nothing;
  - **three concurrent submissions of one operation commit exactly once**;
  - not-found, invalid and keyed-delete calls write no receipt; unkeyed calls equal v1; a short fingerprint is refused;
  - a keyed Profile create is receipted by the existing trigger, and a duplicate inserts nothing;
  - a keyed Profile edit receipts once;
  - **runtime identity:** `service_role` executes the v2 functions and `anon`/`authenticated` can't; the table ACL and RLS are unchanged;
  - the migration re-runs to the same end state;
  - the rollback refuses while data uses the new shape, and restores the old schema otherwise.
- **Order:** migrate, then deploy.

## Files outside `backend-logic`

- `rora-frontend/vercel.json`, `rora-frontend/public/.well-known/apple-app-site-association` and `rora-frontend/public/.well-known/assetlinks.json`: the website hosting and association files. My role brief lists the association files under my B5 responsibilities. They are outside `rora-frontend/src/**`, which is android's shared client, and outside Verse-lane territory.
- `shared/legal/release.json`: two changed bindings refreshed (`mainController.js`, `mainContentService.js`). 346 bindings, `activationAllowed=false`; only the four inherited readiness items remain.

## Changed existing contracts (required by B5)

- **Crawler responses on `/s/*`:** a refused or missing item is now a `200` generic card instead of an error page.
- **Profile links** no longer treat `%` and `_` as wildcards, and hidden accounts' profiles return `404`.
- **Keyed requests** on the three comment routes gain `committed`, `operationId` and `replayed`.
- **`/feed/share`** accepts `contentType: "profile"` for any user whose messaging policy allows the sender.
- **`savedPostId`** recognises `<verse_type>_post`.

## Test environment notes (inherited, identical on the base)

- Privileged suites need placeholder `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- Contract scripts failing identically on the base: `verseContainmentCoverage` 13/14, `verseInviteDeepLink` 17/18, Collection Atlas 16/17, Showcase 10/11, Discovery Loop 19/21, `settingsContract` 74/76.

No production write, real share, message, comment, save or link open was made. The `/s/` probes used a nonexistent profile name, which records no share-open.

## Open (next server units)

- **C5-12.x:** the Library sections and Aesthetic public (sensitive; touches `verseArch/shared/legacyVerseCatalog.js`).
- **C5-14.x:** Deactivate (sensitive).
- **C5-2.2 / C5-16.7:** refresh contracts.
- **C5-8.1:** confirm the title fonts.
- **Then:** server-complete and assembly.
