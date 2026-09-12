# Verse Hub and Discord repairs — September 12, 2026

**Implemented locally; compatible SQL applied to production. Application code was not pushed or deployed.** Audit-only findings remain separate in [report.md](report.md). Baseline `7d26fa1202f15da3fca3f024273b2eda8b88cf15`; pre-existing `docs/parking.md` and `docs/parking2.html` edits preserved.

## Verse Hub: diagnosis and changes

The creator persisted server state, but the already-mounted owned list fetched mainly when entering its tab. It had no shared creation/lifecycle invalidation and swallowed load errors. Joined desktop content also mixed discovery/recommendation candidates into what should be a membership list. Existing ordering favored alphabet/artwork/favourite-click order; the database's owned `created_at` projection used the owner's membership join time. The favourite endpoint required joined membership and wrote the entire settings document, blocking an ownership-only favourite and allowing concurrent preference writes to lose each other.

Changes are in `src/main/sections/VersesSection.jsx`, `src/main/utils/verseHubOrder.js`, `src/api/verseHubInvalidation.js`, `src/axios.jsx`, `src/main/MainShell.jsx` and the backend Hub/settings/recommendation models/services:

- Successful generation/create, join/leave, archive/restore, transfer, inbox acceptance and persona activation/deactivation invalidate authenticated Hub/owned data and shell settings. Focus/visibility refresh covers return from another tab. Events carry no records or account data.
- Request generations and actor checks reject stale results; lists/preferences reset when the account changes. A pending favourite is scoped to its actor/attempt. Background refresh cannot overwrite that write. Background Hub hydration retains the creation dialog instead of unmounting it.
- Desktop and phone use the same eligible-list ordering, with search applied to the same complete result. Joined lists contain active joined items; My lists contain actual owned items only. No system Verse is injected into My.
- Joined-subaccount/membership and owned-ID validation queries fetch all transport pages (250 rows per page) before sorting. The owned RPC returns its logical JSON list without client page truncation. Archived/deactivated identities are excluded. Instance IDs prevent two Verses using the same template from sharing a preference.
- The existing star control is reused on desktop owned cards and the existing phone path. Labels and pressed state are explicit; the owned star stops card navigation. Optimistic set/unset rolls back with feedback on failure, serializes rapid writes for the current actor and reconciles canonical state.
- `set_verse_favourite_v1` locks one user's settings row and updates the existing preference fields atomically. Active ownership OR active membership/subaccount authorizes setting true; an outsider cannot grant access by starring. Unset can clear stale preferences. The existing route and response fields remain; an optional Boolean `favourited` supports idempotent set/unset, while omitted input preserves legacy toggle behavior. Existing rate limiter: 60/minute. No second preference table/browser-only store was added.
- Settings ID validation now accepts owned active IDs for favourites only; default/pinned eligibility still requires membership. A private favourite no longer emits a public-like recommendation event.

**Creation entry points:** desktop Hub Create and phone Create both render the active `VerseGenerateFlow`; initial assembly and “Assemble a different version” use `/verses/generate`. Replacement drops the superseded Verse through existing server lifecycle behavior. The uncertain-response recovery branch resolves a durable Verse and now invalidates too. The legacy `VerseCreatorFlow` component has no consuming import in current source; `/verses/create` remains covered by the shared success interceptor for compatibility. Failure publishes no invented row.

**Order contract:** default first, then explicit pins in their established order, then the viewer's favourites, then other eligible items. Being predefined alone does not confer pin status. A default/favourite duplicate stays in the default group. Within non-pin groups, My uses `verses.created_at` descending; Joined uses `verse_memberships.joined_at` descending. Missing/invalid legacy timestamps sort last, with a stable numeric-aware identity tie-break; no render-time or `updated_at` fallback. The legacy favourite-order field is service-owned, not a user drag-order contract, so it does not override recency. Duplicate join retry keeps join time; actual rejoin advances it.

| Synthetic example | Before | After |
|---|---|---|
| Owned: 2020 favourite, newer ordinary, newly persisted Verse | Cached list omitted new Verse; alphabetic fallback | Old favourite → new persisted Verse → newer ordinary; after unstarring, pure creation recency |
| Joined: explicit default, 2020 favourite, newest ordinary | Artwork/discovery mixing and persona creation chronology | Default → old favourite → newest ordinary; equal dates use stable identity |
| Owner without membership | Favourite rejected as “must be joined” | One durable private favourite; no membership manufactured |
| Delayed pre-create response | Could replace freshly loaded data | Older generation ignored |

## Discord: transaction and changes

The current product uses full-page redirect OAuth, not a popup. The trace is Settings Connect → authenticated start/session intent → Discord authorization → Passport code/identity handling → stable OAuth identity row → authenticated status → Settings. The reported owner's particular round trip was not recreated with their real account; the failure modes were reproduced using captured provider transport and synthetic browser/API state.

Original frontend success feedback trusted callback parameters before checking persistence. Hydration lacked actor/request fencing, so an older disconnected response could win after callback refresh; callback parameters could also be consumed before the authenticated user hydrated. Returning to Settings did not reliably reconcile status. Existing own-link callbacks returned early without refreshing missing profile metadata. Disconnect removed the identity before a separate best-effort connector cleanup, permitting false complete-cleanup success.

Changes in `SettingsPage.jsx` and the existing `SettingsProviderRow.jsx`:

- Authenticated `/auth/connect/status` remains authority. Mount, callback, focus/pageshow and explicit refresh reconcile it. Pending callback confirmation waits for an accepted current response, including when a later refresh supersedes the initial callback request.
- Actor/request guards prevent stale hydration from winning; account changes clear old state. Callback outcome parameters are removed after authenticated handling. No client message or query string can establish a durable connection.
- Loading shows Checking; an unknown failed lookup shows Unavailable, with Refresh. A fetch failure retains a known saved link and says it is the last saved status. Success/share feedback waits for `connected:true`. A false-success parameter plus disconnected API shows that the connection was not saved.
- Stable permitted account ID is available when provider email is absent. Connected means a saved Rora link, not a continuously verified Discord session. There is no invented reconnect-required status without a corresponding durable provider state.
- After successful authenticated/password-verified disconnect, the displayed link clears at the durable boundary. Failures remain errors. Reconnect follows the real redirect navigation path and rehydrates.

Backend changes preserve existing service signatures and duplicate policy:

- Discord's custom Passport session state uses 32 random bytes, 15-minute expiry, constant-time comparison and initiating-account checks. Consumption is saved before code exchange; cancellation explicitly verifies/consumes too because Passport otherwise exits early. Server session intent wins over query intent, and link completion rechecks the initiating Rora user. The store uses the existing session architecture; provider authorization codes supply their own single-use exchange boundary. Sequential replay and changed-account tests pass; no claim of a distributed session-store load test is made.
- Stable `(provider, provider_user_id)` and `(user_id, provider)` uniqueness stay in place. Another Rora account's Discord identity is refused rather than transferred or merged. A failed durable link write cannot emit connected success; existing own links refresh profile metadata without deleting the identity on optional provider failure.
- Status is self-scoped, `Cache-Control: no-store`, and returns only connection metadata, including additive `accountId`; no provider token/secret.
- `disconnect_oauth_identity_v1` removes the OAuth identity and derived social connector in one transaction. A cleanup error rolls back both. Password reauthentication, lockout prevention and rate limits stay intact.
- Actual login scopes remain `identify email`; the existing optional profile feature uses `connections` only in connect flow and only fetches when granted. No guild/contact/message/activity collection was added. Audit A06 separately addresses explanation, default audience and scope timing. Discord tokens exist only during server callback and are discarded; Rora has no stored Discord token to use after unlink. Removing Rora's link does not revoke the separate authorization visible in Discord's account settings.

Provider reference, accessed September 12, 2026: [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2). This is a confidential code flow; no PKCE requirement/support conclusion was invented from an unrelated public-client flow. The full provider-console round trip remains an environment-only check below.

## Live SQL and verification

`backend-logic/scripts/repairVerseHub.mjs --apply` uses the backend `.env` privately, checks the expected host/database/role, existing ledger and exact old RPC definition, then runs one compatible transaction with lock/statement timeouts. No new standalone migration file was created.

Applied ledger: `2026-09-12:hub-and-discord-contracts-v1`, recorded `2026-09-12T19:24:13.409Z`; SQL SHA-256 `0fda9c206a75b22ca074b8247bed56cb0f6d4e7dfd559d49ba8208d1a12da660`. It installs service-role-only favourite/disconnect RPCs and corrects owned creation time in `get_my_verses(bigint)`, retaining the response shape. The first attempt failed with SQL syntax 42601 and rolled back; the missing separator was corrected before successful application. A later ledger read matched. Old application code can coexist with this SQL; the new backend requires these functions.

Production synthetic proof established owned creation timestamp without membership, persisted owner-only favourite and scoped disconnect cleanup. A separate production transaction proved duplicate join retry retains its time and deactivate/rejoin advances it; that entire fixture transaction rolled back. Test-owned preview/account fixtures were deleted in `finally`. Receipts without personal data: [observations.json](evidence/observations.json).

| Check | Result and scope |
|---|---|
| Node unit/transport: `node --test backend-logic/tests/oauthStateStore.test.mjs backend-logic/tests/discordTransport.test.mjs rora-frontend/tests/unit/verseHubOrder.test.mjs` | 12 passed: scopes/URL/code transport via installed strategy, nonce/expiry/wrong state/session failure/replay, sorting/search/dedup/page-boundary and lifecycle invalidation |
| Backend Vitest: `discordConnection`, `oauthAccountLink`, `verseHubPagination`, one worker | 47 passed: write failure, duplicate identity, actor binding, anonymous/self-only status, reauthenticated disconnect failure and complete pagination |
| `node backend-logic/tests/verseHubRepairs.pgproof.mjs` | 9 passed on disposable PostgreSQL 18.4: concurrent/idempotent favourites, outsider/inactive/archive/transfer/isolation, grants, disconnect rollback and timestamp patch drift |
| Browser: `npx playwright test tests/visual/parking-repairs.spec.ts --workers=1` in frontend | All six scenarios passed across final full/targeted runs. Desktop cached creation, failure/retry/replacement, favourite rollback/reload, old-response race; Discord redirect/hydration/disconnect/reconnect/false-success; phone ordering/create; cookie-cleared account switching and restored account state. HTTP/provider responses are synthetic, not live Discord |
| `node backend-logic/tests/authOAuthContract.mjs` | 72/72 passed; the cleanup assertion now names the transactional RPC, backed by DB rollback proof |
| Existing audit workflow Vitest: privacy response, legal case, essential retention, signup birthday/eligibility, log privacy | 28 passed with captured-only transport/private temporary fixtures |
| `node backend-logic/tests/legalLifecyclePgProof.mjs` | 8 passed: recovery deadlines, ownership/archive, concurrent claims, failure/retry and completion/restore safeguards; proves SQL behavior, not production scheduling |
| Task backend syntax | 17 task JS/MJS files passed `node --check` |
| Scoped frontend ESLint | No errors. One baseline `SettingsPage` missing-dependency warning remains; introduced ref warnings were resolved |
| `npm --prefix rora-frontend run build` | Required Command Panel prebuild checks pass, Vite production build passes, private-data-plane bundle assertion passes with zero forbidden findings. Existing large-chunk warning remains |
| Older broad contracts | Settings 74/76 and self-Verse identity static assertion fail against baseline source too; documented audit mismatches, not marked fixed or concealed |

Browser test development caught a transient dialog-unmount regression in the first invalidation implementation and a callback/user-hydration race; both were corrected and retested. A replacement-flow fixture initially asserted before its asynchronous write; it now waits for that durable mock response. The phone test uses the existing “Owned” label, not an invented UI label.

Screenshots were visually inspected and contain only fixtures: [desktop new favourite](evidence/hub-after.png), [phone old favourite before newer ordinary](evidence/hub-phone.png), [Discord API-backed connected state](evidence/discord-after.png). No CSS/layout/scaling, navigation, recipes, Variant Layer or public-media architecture changes were made.

## Handoff and remaining environment checks

Implementation commit: `0c39bd56cec0427ba4ab13e7950547778f02173c`. This handoff is committed separately so it can cite that immutable source revision. No push/deploy occurred.

Remaining environment-only proof: deploy the reviewed frontend/backend together in a separately authorized release, then use an authorized test Discord account to complete the actual Discord authorization/callback with production cookies/redirect allowlist, reload/sign out/in, cancel and reconnect without touching the owner's real link. Confirm provider-console app functionality/scopes and remote authorization semantics. Local `.env` did not contain Discord client credentials; public start behavior and captured Passport transport do not establish a full provider exchange.

Post-release smoke should also confirm cached Hub create, active join/leave, inbox transfer acceptance, favourite and archive refresh against the deployed code. The live SQL receipt does not prove deployment or repair audit A01/A02. Existing legal document selection, activation flag and prerequisites remain unchanged; source-hash maintenance is integrity bookkeeping, not legal approval.
