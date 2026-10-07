# Deferred setup and evidence register

> **2026-10-02 late server update (supersedes the evening line below).**
> - **Deployed with the owner's approval:** `main` `ff126043` has been live since 23:51Z: API `585e1523`, dispatcher `c1c629af` and three workers, plus a website rebuild.
> - **Migration applied** 23:52:15Z: `push_installations.protocol`, no rewrite, runtime read proven.
> - **Notifications v2 is deployed but not active:** `RORA_PUSH_V2_COHORT` is unset, so everyone stays protocol 1. Activation (`28,30` on both services) is the owner's next decision.
> - Every item below marked "branch-only" or "awaiting deploy" is now **live**.
> - See §13 of the report, contract **r4**, and the two late update briefs (`phase8b-server-update-to-android|imac-2026-10-02-late.md`).
>
> **2026-10-02 evening server update.** At the time: nothing new was live; production was `5f4a57a2`.
>
> - **Notifications v2:** implemented, tested and **dormant on a branch** (`server/phase8b-notifications-v2`), with contract r3 and the Android and iMac handoffs. Going live needs three owner approvals: deploy, migration `TRACK_B_2026-10-02_push_protocol_v2.sql` (unapplied, rehearsed), and `RORA_PUSH_V2_COHORT` on both the API and the dispatcher. After that come the capable phone builds and the phone tests.
> - **Closure fixes, branch-only, awaiting deploy:**
>   - read doorbells only on a real move by a seated caller;
>   - **security:** Verse posts in non-public Verses are closed to non-members on Main routes;
>   - no unreadable hero URLs on profile cards;
>   - a resolve rate bucket.
> - **Build hygiene, branch-only:** a Gradle checksum pin, `.gitattributes`, and Windows-safe test imports.
> - **Settled:** the five owner notification decisions and the earlier completed decisions (table below). The media cache lifetime is kept, with reasons.
> - **Closed by evidence:**
>   - D3 history: a website sign-out left the same account's phone attached (the discriminating case);
>   - the repeated 404 is a correct denial;
>   - re-registration writes measured at about 7 per hour per device and kept.
> - **Still open:**
>   - D3 with two installations of the **same** account (a bounded phone scenario is defined);
>   - Android signed candidate ≥ 4 (waits for the Android and iMac convergence SHA);
>   - Apple token migration (absent in production);
>   - Play app-signing fingerprint;
>   - APNs and upload key backups;
>   - iPad D-10;
>   - child-safety channel, response time and coverage.
> - **New owner options, deferred:**
>   - Apple's notification filtering entitlement (to drop instead of showing generic content on iOS);
>   - a purge trigger on `media_content_restrictions`;
>   - purge-runbook drift;
>   - closing realtime streams on `/logout`;
>   - the Main moderation filter for Verse posts (a Track A question).
>
> | Decision (owner) | Settled | Date |
> | --- | --- | --- |
> | Notification names and pictures | Fetched by the phone, never in a push; generic fallback | 2026-10-02 |
> | Run length, and does a read end it | 10 minutes; reading ends the run | 2026-10-02 |
> | Alerts inside a run | First message only; quiet updates; no critical or time-sensitive | 2026-10-02 |
> | Badge number | Unread messages + other unread activity, no DM double count; 0 clears; logout drops it | 2026-10-02 |
> | "9+" | Notification text only; the iOS badge shows the real number | 2026-10-02 |
> | Grouping | One notification per recipient and conversation | 2026-10-02 |
> | @rora profile | Public (owner, 17:58Z); its image loads | 2026-10-02 (done) |
> | Image caching for logged-in viewers | Public media answered before the session and edge-cached; deployed about 17:59–18:03Z | 2026-10-02 (done) |
> | Child-safety owner | The account holder | 2026-10-02 (done; channel, response time and coverage still open) |
>
> See [the notifications and closure report](../reports/mobile-phase-08b-server-notifications-and-closure-2026-10-02.md).

> **2026-10-02 server update (corrects the revision line below).**
> - `main` code is `4b5ace93`. It is live on the API, the push dispatcher and the website (entry `index-icbSRWzc.js`). The worker and crons are unchanged.
> - D3 is live and live-proven: sign-out detaches only its own device.
> - D4 is hotfixed on the website.
> - Server fixes are live: Look Into, profile Verse comments and blocks, CORS preflight cache.
> - The Apple association is live on both hosts.
> - Push is enabled in `development` with both providers.
> - Signed Android build 3 is packaged; it is interim.
> - The child-safety contact is now named: the account holder (2026-10-02). Its reporting channel, response time and coverage are still open.
> - Still open: the Apple token migration (still absent in production), the Play app-signing fingerprint, key backups, and iPad D-10.
>
> See [the server continuation report](../reports/mobile-phase-08b-server-continuation-2026-10-02.md).

**Single current register, updated by the September 28, 2026 technical rollout.**
The [rollout and iMac handoff report](../reports/phase8a-technical-rollout-and-imac-handoff.md) supersedes the
September 27 continuation statuses. **Reviewed code is live; the 8A gate is still open on owner/account items.**
Last code commit `fd68b2c0`; backend, worker, dispatcher and frontend all on `fd68b2c0`. Push acceptance and OS link opening are confirmed 8B device tests.

| Current item | Status / next action |
| --- | --- |
| Source integration / original prerequisites | **Closed.** Mac candidate merged (`a43d3652`, tree identical to `336e6f8c`); four rollout fixes on top. |
| Live catalog, preflight, runtime reads | **Closed.** Every object the new code uses verified live; publication-hold trigger live and identical to repo; no migration needed or applied. |
| Deployment/config mapping | **Closed.** Per-service revisions, config presence and rollback targets in the report's evidence (`rollout-receipts.json`). Frontend linkage via Vercel; portal via reproducible build. |
| Publication/media/writer repairs | **Live.** Write-time hold, queue, scheduler wake, private authenticated Storage read and fail-closed verified in production. **Vision billing enabled 2026-09-30; automated pass proven live.** |
| Retention and Main media wake-up | **Closed.** Three scheduler jobs running (320 runs each, no failures by 16:32Z); live wake completed a real job. |
| Native CORS | **Closed.** Website, app host, `https://localhost`, `capacitor://localhost` allowed with credentials; unrelated and `null` origins refused. WebView sessions are 8B. |
| Push/DM recovery/providers | **Android and iOS providers configured (development).** FCM in `project-4a46ffd6-fff3-469e-8c0` and APNs sandbox (team `9W8CN9V8NR`, key `UBY895JY5H`, topic `com.rorasocial.app`), each validated against the provider with a fake token; dispatcher `providers {android:true, ios:true}`, `RORA_PUSH_ENVIRONMENT` development. Real tokens, visible notifications and tap routing are device tests (laptop / iPhone). Production APNs + environment switch at the TestFlight cutover. |
| App links | **Android published.** `assetlinks.json` (upload key `4B:7C:…:A6`) served on both hosts; Google `assetlinks:check` linked=true. **Add the Play app-signing fingerprint(s)** once Play Console exists. **Apple file generated on `ios/phase-8b-predevice`** (`9W8CN9V8NR.com.rorasocial.app`, Android statement byte-identical); live after integration and deploy. The app also refused every `app.rorasocial.com` link it was handed; fixed in `c1cea129` for both platforms. OS link opening is 8B. |
| Automated safety cases | **Closed except human ownership.** Dedicated admin actor configured backend-first; login refused live (`noninteractive_actor`); controlled case delivered, idempotent on retry, closed by the owner. Case audit proven live (`6a916c75`); acknowledge/preserve audited (`1e62bb33`); the attribution account can't be assigned cases. **Named contact: the account holder (2026-10-02).** Coverage, response time and the reporting channel are still open. |
| Policy/manual review/authenticated journey | **Live, including the automated pass.** Human approve/remove, late automated result after a human decision (fixed in `fd68b2c0`, re-verified), underage (16–17) and private-access restrictions all proven in production. Missing video/audio uses the staffed manual path. |
| Legal bindings / historical bypass | **Closed.** Bindings recomputed for the two bound files changed; all verify; activation false; historical bypass still visible. |
| Apple auth/shared token migration | **Unchanged: awaiting separate sensitive/shared-owner approval.** Apple remains unavailable. |
| Devices/submission | **Android device testing moves to the owner's laptop** — start from `docs/mobile/phase8b-android-laptop-handoff.md` (artifacts from `6e32766e`, transfer package on the server). Phone matrix not yet executed. Play device/age verification and upload-key backup are owner tasks. **iOS prepared on the iMac, phone not yet connected:** current source compiles (unsigned Debug and unsigned Release archive, Xcode 26.3 / iOS 26.2 SDK); the development profile waits for the iPhone's registration. Report `docs/reports/mobile-phase-08b-ios-predevice-2026-09-30.md`; device steps `docs/mobile/phase8b-iphone-device-checklist.md`. |

The [single operator packet](phase8a-operator-actions.md) contains ordered actions, dependencies, authorization and required receipts.
The previous register is preserved in [continuation evidence](../reports/mobile-phase-08a-continuation-evidence/before-continuation-deferred-evidence.md).
The entries below retain historical implementation detail; they do not override the current statuses above.

## Phase 4 dispositions

| Item | Current state / evidence |
| --- | --- |
| Private video/Range architecture | **Fixed in software**: credentialed CORS HTML media loading through actual ProtectedVideo consumers, no whole-video JS buffer. Chromium HTTP/production-streamer seek and 206/416/refusal proof passes. Native WebView behavior is still unverified |
| Protected attachment opened in an unauthenticated browser | **Fixed in software**: actual message save/raw-link/resource-open actions use authenticated temporary-file export; exact API byte allowlist, bounded chunks and explicit share/save step |
| Camera/photo/file integration | **Fixed in software** on both platform paths and 23 existing input consumers; Android Java compiled, iOS source/plists reviewed. Physical permission/chooser behavior remains below |
| Compatibility before authorization | **Fixed**: entry middleware scopes declared capabilities without a Verse lookup; authoritative services enforce after access and before writes. Unauthorized fixtures retain existing denials without compatibility metadata |
| Legacy `/chat/send` recipe bypass | **Fixed; prior audit mismatch**: chatBlock and Aesthetic Phone still send room/channel selfVerse traffic through it. Authorized unsupported selfVerse writes now refuse; supported and predefined fixtures pass |
| Main upload mismatch | **Fixed**: client now matches existing six files / 8 MiB / route MIME contract instead of advertising ten |
| Native continuation/platform declaration | **Fixed**: iOS local-origin next path, signup/2FA continuation, Apple start allowlist, default installed platform header. Apple remains dark without server readiness |
| Android compilation | **Available and passed** debug + unsigned release using existing cached JDK 21/API 36. Supersedes Phase 2/3's toolchain absence; does not establish device behavior |
| iOS compilation | **Compiled, signed and installed (2026-10-02).** On the borrowed iMac (Xcode 26.3), Debug development-signed builds of `ios/phase-8b-device-testing` run on the owner's iPhone 11 (iOS 27.0); the app and its notification service extension sign with automatic provisioning; a Release archive of `7dec8bd5` was inspected (entitlements, embedded extension, no diagnostic strings). Distribution signing and TestFlight remain out of scope. See `docs/reports/mobile-phase-08b-ios-parity-and-notifications-2026-10-02.md` §3 |

## Remaining software and coordination assignments

These are future implementation/integration tasks, not claims that a device test can finish code.

| Work | Required action / owner |
| --- | --- |
| Production push | **BUILT in Phase 5.** Installation registry, account attachment with revisions, token rotation, preferences, durable outbox, bounded retries, both provider adapters and one tap owner are implemented and checked against the isolated fixture. See [the push contract](phase5-push-contract.md) and [configuration](phase5-push-configuration.md). Live sending remains OFF (`RORA_PUSH_ENABLED` unset) and no credential exists. What is left is below |
| Broad lifecycle/durable drafts/reliable sends/performance | **BUILT in Phase 6.** One Bridge coordinator, bounded realtime/session/push recovery, account/target-scoped authored drafts, real Main reliable creates, Channel Hub persistence, call cleanup and measured redundant-stream reduction. See [surface coverage](phase6-surface-matrix.md) and [contract](phase6-reliability-contract.md). Legacy mutations outside that explicit matrix are not automatically queued |
| Distribution identities/SDK/privacy/store metadata | **DONE in Phase 7.** One release profile resolves identity for Vite, Gradle and Capacitor; version/build now reach the installed-client header, which shipped `undefined` before. Evidence-linked SDK/data/permission inventory and both disclosure drafts: [data and disclosures, Part IV](../reports/mobile-construction-phase-07.md#part-iv--data-sdks-and-store-disclosures). Requirement matrix and owner decisions: [store readiness, Part V](../reports/mobile-construction-phase-07.md#part-v--store-readiness-requirements-evidence-and-owner-decisions). Listings and reviewer plan: [listing and review, Part VI](../reports/mobile-construction-phase-07.md#part-vi--store-listing-and-reviewer-access). **The app ID, display name, initial version/build and link host were decided in 8A; launch regions remain an owner decision** — the release channel has no defaults and refuses to build without them |
| **Push producers that do not exist** | **Track A.** The launch packet names three initial categories; only *Verse activity* has a producer. **request-shipped** has none anywhere — `DRAFT_STATUS.CLAIMED` is a reserved placeholder for an A2b that has no branch and no commit, and the operator currently ships by pressing *Copy preview link*. **owner alerts** has data (`verseHealthService`, documented PURE READ) and no producer; nothing emits a notification on a health change, a founding marker or Verse-linked feedback. These are new producers, not adapters. See [phase6-handoff](phase6-handoff.md) §4 for the exact integration each needs |
| **Direct-message push** | **FIXED in Phase 6.** Atomic message notification jobs recover the commit-to-inbox gap, use directMessages preferences/current access, preserve conversation unread authority and feed the existing outbox. Real direct/group handlers and isolated DB/fake-provider checks pass. No historical backfill. See [push closure](phase6-push-closure.md); physical/provider proof remains Phase 8 |
| **Mobile migrations before code rollout** | **CLOSED — APPLIED TO PRODUCTION 2026-09-26 (Phase 8A).** All seven were applied in order: `push_delivery`, `dm_notification_recovery`, `push_fair_recovery`, `media_content_restrictions`, `publication_gate`, `seed_asset_reports`, `child_safety_cases`. Production went 234 → **240** base tables. Rehearsed first on a restored production copy, after a `pg_dump` whose restore was proved against a disposable Postgres (row counts identical on eight tables). `preflight:mobile` against production was blocked (`mobile_release_prerequisites_v1 unavailable`) and now passes; `accountDeletionManifest.pgproof` against production is **6/6, 104 entries / 110 columns**. D-066 satisfied: all six new tables read back through `service_role` over PostgREST. `PGOPTIONS` is ignored through Supavisor, so `SET LOCAL lock_timeout` was injected inside each file's own transaction; `push_fair_recovery`'s trailing `CREATE INDEX CONCURRENTLY` ran outside any transaction. Receipt: `docs/reports/mobile-construction-phase-08a-evidence/production-migration-receipt.json` |
| Track A integration review | **DONE for the merge itself (Phase 8A); shared-table sign-off still owed for one migration.** All five Track A branches were already merged into `main`; all nine mobile branches are ancestors of `p7-5`, so reconciliation was one merge (`41282346`). Eight files conflicted and each was resolved by preserving both behaviors, documented per file in the Phase 8A report §2. The deletion-manifest union was verified entry-by-entry (104 = main's 100 + Track B's four mobile tables; nothing dropped either way). Publishing/founding, audience and outreach guards are preserved, and the preview fallback still short-circuits before any avatar is rendered. **Still owed:** both strategies' review of `TRACK_B_2026-09-22_apple_revocation_token.sql` (see below) |
| OAuth-only deactivation | **Account-lifecycle owner, separate follow-up**: password-required deactivation still excludes OAuth-only accounts. Deletion fix does not imply this is complete |
| Apple token migration | **STILL UNAPPLIED, deliberately, after Phase 8A.** `TRACK_B_2026-09-22_apple_revocation_token.sql` adds `provider_refresh_token_enc` to the shared `oauth_identities` table — auth semantics on a table the register says needs both strategies' sign-off. Phase 8A applied seven migrations and skipped this one: the merged code tolerates its absence (`nothing_to_revoke`) and nothing in the integration requires it. Confirmed still absent in the production receipt. Storage readiness must still pass before provider activation |
| CLI advisory | **Maintenance owner**: retained three moderate advisories through CLI/xcode/uuid; no forced major/downgrade. Update only with supported fix and native sync validation |
| Original September 20/21 packet provenance | **Strategy/context owner.** Parent `p1.md` is now the Phase 5 brief; `p2.md` is an A3b Audience brief. Retain earlier analyses/hash records; reconcile historical-only constraints with that owner. These replacements are not recovered originals or mobile execution authority |

## Phase 6 closure and software release gates

Package A also fixes durable tap replay and strict current dispatch/tap authority.
Its exact event-family matrix and fake-provider evidence are in the
[closure record](phase6-push-closure.md). The Phase 5 statements equating local
replay with inbox read receipts, and treating absent migrations as universally
nonfatal, are superseded. No claim of provider recall after acceptance is made.

The release scheduler must run the existing push dispatcher (including DM-job
recovery while provider delivery is off), daily thirty-day operation-receipt
cleanup, staged-media cleanup and account lifecycle workers. Preserve verifier
keys over the receipt window. These are deployment configuration gates, not
unwritten Phase 8 software. See [Phase 7 handoff](phase7-handoff.md).

Inherited software issues remain separately owned: OAuth-only deactivation,
the stale account-lifecycle source assertion, and four unused feed share
variables. No claim that all repository-wide tests/lint are green is made.

**The inherited repair-sweep capacity item is closed, and was not a capacity
item.** Phase 6 recorded the 200-row scan as a workload question for the push
owner. It was a defect: the limit was spent before the already-queued filter
ran, so in ordinary traffic the sweep returned nothing while a real hole sat
behind the covered prefix. Fixed in Phase 7 and proved against 260 rows —
[recovery contract, Part II](../reports/mobile-construction-phase-07.md#part-ii--push-recovery-coverage-and-limits). No burst-throughput promise
is made; `exhausted` in the dispatcher's output is the signal that recovery is
falling behind.

## Phase 7.5 — age enforcement, moderation and escalation

Updated by Phase 7.5 on September 23, 2026. These entries supersede the
**Content filtering** row below and narrow the **Deletion completes only with a
manual review** row.

| Item | Current state |
| --- | --- |
| **Content filtering** | **BUILT.** A publication gate runs before the insert; a held post's `soft_hidden` + `pending_review` state is materialised by a database trigger in the same transaction, so a post is never briefly visible. Missing screening cannot become approval: no Vision key, an unsupported format (video and audio have no classifier at all) or a gate error all HOLD. Supersedes D-2's "Rora has none". See [the report](../reports/mobile-construction-phase-07-5.md) §5 |
| **Under-18 read gating** | **BUILT.** Closes D-3's first half. Age is derived per request from the birth date — never from the stored `age_band`, which goes stale while `RORA_PROTECTED_FIELDS` is off — and applied to the candidate feed, the post pool, saved posts, single-post detail, Main list and single, Reader, Showcase (member and public) and the media byte routes. Report §3 |
| **Media bytes** | **BUILT.** A classified post's objects leave the anonymous, publicly cacheable path. Closes the origin only: bytes already delivered or already in an intermediary cache are not recalled. Report §3.3 |
| **`seed_asset` reporting** | **BUILT.** The gap was in the database CHECK as well as in `reportSchema`. Report §6 |
| **Child-safety escalation** | **Historical software closure superseded by the current audit.** Applied case functions do not close the missing automated identity, authenticated workflow or human coverage. The candidate repairs local handoff and noninteractive attribution; production configuration and named operations remain open. |
| **The publication gate's mode** | **Configuration confirmed by supplied MOD-03: enforce.** Vision credential presence does not establish a successful scan or an authenticated release. Current pipeline repair and operational closure are tracked above. |
| **Text rules** | **CLOSED — 15 approved terms are live.** The active policy was `1.0.0` with `textBlocklist: []`, which the gate records as `vacuous`, not a pass. `1.1.0` was seeded from `policyBaseline.js` and activated 2026-09-26: 15 terms, exactly one active version, `autoRemovePatterns` still empty by design. Applied directly to the database because the portal path needs root TOTP step-up an executor cannot perform; the `privilege_audit_log` row records `step_up_verified = false` and names the bypass, so it is not mistaken for a ceremony that passed |
| **Legacy content** | **UNASSESSED, not approved.** Nothing was relabelled. `gateStatusOf` reports `never_gated`; `scripts/reconcileMediaRestrictions.mjs` is the bounded restartable pass |
| **Deletion** | **PROVED COMBINED.** Track A's copy-review writer, Track B's Apple repair and the new holds, 13/13 against the real production schema with the genuine functions. Discharges the closure's "re-run after both land" for the database layer; the PostgREST-backed JavaScript worker run remains Phase 8 |
| **Mobile migrations before code rollout** | **SHARPENED, and the reason is worse than stated.** The three push migrations are not a push concern: the deletion manifest already names `push_installations`, so with the code deployed and the migrations unapplied **every account purge raises `relation does not exist`**. Reproduced. Phase 7.5 adds five more migrations; order in report §10 |
| **Two live tables survive a purge** | **CLOSED.** The row was already stale in code — both tables carry `PURGE` entries in `DELETION_MANIFEST` on both lines, with Track A's rationale. As of Phase 8A it is closed in production too: the merged 104-entry manifest is live-verified 6/6 against the production catalog. `verse_member_first_join` still holds 121 rows; they are now reachable by the purge rather than orphaned by it |
| **Repo/schema drift** | **CLOSED — and the finding itself was wrong.** `safety_media_holds` and `essential_worker_state` were reported as production tables with no `CREATE` in the repository. They have one. It is not a file under `scripts/sql/`: the nine migrations applied on 2026-09-12/13 live in `scripts/repairRiskContracts.mjs` as template literals (`changes`, pulling in `riskSafetySql.mjs`, `riskAgeSql.mjs`), so a search of `scripts/sql/*.sql` cannot reach them. The migration written to "record" them, `TRACK_B_2026-09-23_safety_evidence_record.sql`, was a duplicate of definitions already in the repo and **has been deleted**. Anyone auditing repo/schema drift must grep the `.mjs` migration runners too |
| **Verification** | **DONE, from ONE clean setup, and no longer deferred.** `scripts/verifyPhase75Clean.mjs` tears the environment down, rebuilds it from the recovery point and runs every proof against that one candidate: **12/12 steps** — manifest census 6/6, child safety 15, combined deletion 14, publication gate 9, `seed_asset` 5, lifecycle worker 14 (**object bytes leave the store**), deletion worker **9/9**. The browser journey runs against that same candidate: **12/12**, and it now *clicks* — Create → compose → Mark as sensitive → Publish → the adult reads it back flagged → the 16-year-old gets 404 with nothing about the post. The handed-over unsigned AAB is **sha256 `f6200749a4d4044dd1216a8d68d22ec5cb42c5dd5a7078f95ef63e1fef7e873e`**, 21,634,100 bytes, built from commit **`9d93a17dc60a43e5a799f5882749da4b29f7c5fd`** on a clean tree — 158 web assets (0 changed), 4 native libraries 16 KB aligned, 0 forbidden findings. It **contains the composer fixes**, proved against the packaged bytes by `scripts/mobile/assertPhase75Fixes.mjs` (6/6): the `contentWarning` append is present and the `[aria-label="Create on Main"]` hiding rule is gone. The earlier bundle (`48e8fbbd…`) is superseded — it carried all three control strings and was still broken, which is why a string check is not a verification. Earlier reports carried two deletion-worker numbers (9/9 then 8/9); the 8/9 was the proof racing a deliberate 60-second CDN drain with a 90-second deadline. **What is still NOT covered: iOS compilation, signing, providers and devices** |
| **Main create control — CHASED, AND IT WAS REAL** | The open lead resolved into two defects, both now fixed and both invisible to every test that did not click. (1) `.main-shell-root [aria-label="Create on Main"] { display: none !important; }` — added 2026-08-24 to retire the old composer, never removed when `8607bc3c` mounted the new one on 2026-09-23. It selects by ARIA LABEL, so no grep for the class found it, and it hid all THREE entries that carry that label (top chrome, Overview tablet pill, Verse preview pill). The composer was unreachable in the app: D-8, reopened. (2) With the control clickable, the composer published posts WITHOUT the sensitivity mark — `useContentCreate.createContent` never destructured or appended `contentWarning`, so the toggle set state nothing read. The API contract tests could not see this because they post the field directly. Both fixed; the browser journey now clicks Create, toggles the switch and presses Publish (12/12) | closed — Phase 7.5 |
| **Disclosures** | **DRAFTED, NOT ACTIVATED.** Five flows no existing draft covers, with proposed wording, in report §8.4 — including Unsplash, which Phase 7 Part IV missed entirely. D-4's framing is corrected there: the OpenAI sentence is in four parked drafts, not only r6 |

## Phase 8 prerequisites and exact validation scenarios

| Prerequisite | Scenario / expected evidence | Owner |
| --- | --- | --- |
| Seller accounts, final identifiers and approved launch scope | Account holder chooses seller identity, account type and regions; completes Apple/Play enrollment, agreements and identity. Record Play creation date and derive actual console testing rules at that time. Substitute approved IDs/version/signing only after Phase 7 preparation | Account holder + release lead |
| Mac/Xcode, pinned packages, team/profile | Resolve SPM; compile SceneDelegate/TrialAuth/RoraDevice and full app, verify privacy manifest/resources/entitlements in archive, sign/install. Sync and plist parsing are not compilation | Astra / release builder |
| Physical iPhone and Android, private reachable HTTPS environment | Record build SHA, model/OS/WebView version and signature. Configure private DNS/LAN/VPN for site and API; expose only gateway. Use system-trusted TLS for release evidence. Verify **actual serving checkout** before each HTTP replay; current local Compose mounts Phase 2 and media runtime remains closed | Astra |
| Camera permission and representative OS choosers | From Main post, messages, profile and each recipe editor: take photo, rotate device, choose photo/video/document, cancel; grant, deny, permanently deny, open Settings/return; exercise limited/per-selected photo access where OS exposes it. Correct File reaches original validation once; no broad permission prompt at launch; HEIC refusal clear; type/count/size failures before send; no originals deleted | Astra |
| Camera/picker lifecycle | Start capture/chooser then navigate, sign out/switch account, interrupt, or kill Android activity/app. Late/restored result never attaches to another composer/account. Temporary captures removed after operation or next launch. Picker selection itself never creates a post/message | Astra |
| Authorized media runtime with real test fixtures | Login, `/me`, CSRF upload, images and private video in both WKWebView/Android WebView. Verify actual third-party-cookie/WebView behavior, exact native Origin, credentialed CORS, 200/206/416/HEAD/If-Range and correct type/length. Seek forward/back through MP4/WebM/applicable QuickTime; unsupported codecs show useful error; bounded memory under realistic duration | Astra + media owner |
| Revocation and interruption fixture | Play/seek then remove audience access, moderate/delete or expire session. New byte/range requests deny before streaming. Background/offline/phone interruption releases active player; foreground restores position without unsolicited play; account reset prevents stale callbacks. Already decoded bytes are not falsely promised revocable | Astra |
| Attachment/filesystem/share destinations | Export protected image/video/PDF/text from actual message and recipe links. Verify progress, oversize/unknown/HTML/expired/truncated response refusal, retry, cancellation/offline and unsafe filename handling. Cancel/complete OS share, navigate, switch account and restart after crash: app-owned temp namespace clears. Wait beyond ten-minute attempt lifetime while active; test foreground after suspension. Only an explicit share/save exports a URI; no API URL/token leaks. OS destination copy remains outside revocation | Astra |
| Canonical product links and actual associations | Supply real Apple Team ID + signing certificate SHA-256 + approved domain to association generator; host AASA/assetlinks and sign entitlement. Cold/warm post/Verse/profile/invite/preview links route once; malformed/API-host links refused; login/signup/2FA preserve destination. Expired/revoked invitation/preview renders existing denial, opening never claims/joins/accepts. Preview browser fallback works until Track A renderer integrated; uninstalled fallback uses browser | Astra + domain/signing owner |
| Real OAuth registrations and storage-ready Apple | Configure Google/Discord/Apple credentials privately. Exercise existing/new account, 2FA, birthday/legal/recovery/link, cancellation, stale/replayed return, process death and account switch. Apply reviewed Apple migration first, confirm readiness, then enable provider/server/frontend. Verify Apple token revocation on real linked-account deletion | Auth owner + account holder + Astra |
| APNs/FCM accounts, keys and a Firebase project | Account holder enables Push Notifications on the real App ID, creates the `.p8` auth key, regenerates the profile; creates/selects the Firebase project, registers the application id, downloads `google-services.json` and an FCM service-account key. Server files mode 0600 outside Git. Follow [phase5-push-configuration](phase5-push-configuration.md) §6 in order; nothing sends before its step 6 | Account holder + release lead |
| Provider egress from the worker's environment | The internal Docker network deliberately has none. Open 443 to `api.sandbox.push.apple.com` / `api.push.apple.com` and `fcm.googleapis.com` + `oauth2.googleapis.com`, from the worker environment only | Operations |
| **Real two-account, two-device push matrix** | On real iPhone and Android, all of: permission prompt from the settings control only (never at launch); denial, then recovery via the OS settings screen and return; initial registration; token rotation after reinstall and after OS restore; a second device on one account; sign out of A and into B on ONE device, then confirm A's queued notification never appears; **offline logout** — put the phone in airplane mode, sign out elsewhere, confirm the interval and that nothing arrives after reconnection; session revocation and password change; account deletion. Record build SHA, model, OS and WebView version | Astra |
| **Delivery-state matrix** | Foreground, background and terminated receipt on both platforms; force-stop and force-quit recorded as OS behaviour rather than as a delivery guarantee; duplicate tap across cold and warm start navigating exactly once; a tap while signed out surviving login/2FA; a tap for an expired, moderated or deleted notification showing the one truthful state; notification text on a lock screen confirmed to carry no name, Verse or content | Astra |
| **Provider failure matrix** | Against real providers: an unregistered token retiring exactly one row; a rotated token surviving a verdict about its predecessor (Apple's 410 timestamp path); throttling honouring `Retry-After`; a deliberately wrong key confirming a configuration failure retires NOTHING; an ambiguous timeout leaving `outcome_uncertain` and collapsing on retry. Every one of these is checked in Phase 5 against a fake transport only | Astra + Opus |
| Android notification presentation | Confirm `ic_stat_rora` renders as a recognisable silhouette in a real status bar at several densities and in dark mode — the Phase 5 evidence for it is an ASCII preview, not a device. Confirm the channel appears in system settings with the right name and that `visibility: PRIVATE` redacts on the lock screen | Astra |
| Remote media purge/cleanup dependencies | Use real isolated provider credentials/transforms; prove acknowledged purge/outbox generation and later byte/cache denial after audience/moderation/deletion. Accepted purge request is not proof of removal. Never bypass closed runtime with fake keys | Media/operations owner + Astra |
| Phone accessibility/lifecycle/performance | Existing Phase 3 matrix: every composer above OS keyboard, safe areas, one-layer back, edge gestures, modal focus, VoiceOver/TalkBack, 125–150% text/reduced motion, long feeds, offline foreground, SSE reconnect, foreground calls. Fix–retest actual defects; no browser viewport/compiled APK performance claim | Astra; visual fixes to Fable |
| Final listing/review materials | Phase 7 prepared the inventory, both disclosure drafts, the listing text and the reviewer plan. Phase 8 owns: final screenshots from the real app on real devices, entering the forms, and store validation. Human legal/release approvals remain separate. No publication until explicitly authorized | Phase 7 preparation; Phase 8 release lead/account holder |
| **Apple age-rating social-media questions** | **Required for submissions from September 2026 and currently blocking.** Answer them in App Store Connect; expect the Social Media descriptor and the Social Media Time Allowance category. UGC alone does not calculate to 16+ — use *Override to Higher Age Rating*, which ASC makes mandatory when the EULA sets a higher minimum | Account holder |
| **Play child safety certification** | The public standards page exists at `/child-safety`. Still required before publishing: a named child safety point of contact in Play Console, and an established NCMEC reporting process. Phase 7 deliberately named no contact | Account holder |
| **Play closed testing** | Confirm the actual account. Personal accounts created after November 13, 2023 require 12 continuously opted-in testers for 14 days; production-access review is usually seven days or less but can take longer. No approval date is promised. [Official guidance](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en). | Account holder |
| **Actual signing fingerprints** | Read the certificate set for actual local installs and Play-distributed builds. Register the required real fingerprints; no fixed count is assumed. The generator accepts a list. | Account holder + domain owner |
| **Encryption export declaration** | `ITSAppUsesNonExemptEncryption` is set to `false` in Info.plist on the evidence that the app links only platform TLS and WebRTC DTLS-SRTP. It is an export statement and the account holder must confirm it. A BIS year-end self-classification report may still apply | Account holder |
| **Main composer** | **CLOSED, but "mounted" was never the same as "usable".** `MainShell.jsx` renders `MainComposerOverlay` and the top-chrome control is restored (Phase 7 closure §1) — and for a month a stale `!important` rule hid every entry to it, and the sensitivity toggle was never wired to the request. Both are fixed and proved by clicking, not by asserting the DOM: see the create-control row above. Phase 7.5's sensitivity control is in the LIVE `PublishStep`; `PublishSettingsStep`, `ReviewPublishStep` and three other step components remain dead code with no importer, which is where that control first landed by mistake. What is left is device confirmation, listed in the Phase 8 rows | closed — Phase 7 closure |
| **Giphy direct media flow** | The GIF search is proxied; the thumbnails and the chosen GIF's bytes are not — they come straight from `media*.giphy.com` to the device. Disclose it, or proxy the media as the search already is. D-9 | Product owner + legal owner |
| **iPad (D-10)** | **STILL OPEN.** `TARGETED_DEVICE_FAMILY = "1,2"` makes iPad screenshots and iPad review mandatory with no iPad layout work done. Setting it to `"1"` is one line at two configurations | Release lead |
| **Two unused iOS purpose strings (D-11)** | **CLOSED differently (2026-10-02).** The Phase 7 closure removed `NSPhotoLibraryUsageDescription` and `NSPhotoLibraryAddUsageDescription`; on the iPhone, Camera 8.0.2's `getPhoto` refused every source without them (`checkUsageDescriptions`), so `b0de9229` and `42bddd30` restored both with the Phase 4 wording. The `Info.plist` comment records why and when to re-check (any Camera plugin upgrade). Nothing reads or writes the Photos library on its own | closed — iPhone device testing |
| **Content filtering** | **SUPERSEDED by the Phase 7.5 rows above.** The author warning was connected in the Phase 7 closure; Phase 7.5 added the pre-publication gate, under-18 read gating, byte-level enforcement and a non-empty rule set derived from the served Terms. D-2 is closed and D-3's first half with it; what remains is the gate's enforce/observe mode and the rule set's activation, both listed above | superseded |
| **Deletion completes only with a manual review** | **NARROWED.** The review still gates the purge and that is deliberate, but it now has a supported writer (Track A's `record_account_copy_review_v1`) and the whole path is proved end to end in the Phase 7.5 combined candidate. The remaining question is unchanged and is a process one: the published 30-day timeline must be one a human review can actually meet. See D-1 | Account-lifecycle owner |

## Additional Phase 6 device evidence

| Scenario | Required evidence / owner |
| --- | --- |
| OS process termination during editing and send | Astra: actual iOS/Android process kill before a lifecycle callback, restore only the right account/target, meaningful text/reply/caret, missing-file/GIF reselection, corrupt/full storage notice, unknown future format preserved. Browser reload proof is not OS proof |
| Lost response and interrupted upload | Astra: commit while losing the response, restart and reconcile the original identity; original files must match if retry needs upload. Account/access/recipe changes refuse safely without duplicate post/message/comment or DM event. Stop-waiting never claims server rollback |
| Rapid suspension/reconnect and long outages | Astra: one active realtime stream, bounded reconnect and refresh, authoritative missed-event/list/unread rereads, no stale-account completion, no unsolicited permission prompt or replay of queued mutations |
| Foreground call interruption | Astra: deny or delay mic/camera permission, leave/change account/background before grant or connection completion; all tracks stop, obsolete completion cannot reopen a room, foreground requires explicit rejoin. Record real audio-route/system interruption behavior |
| Native storage and performance | Astra/release lead: verify platform sandbox/backup behavior and retention on real devices; measure launch/resume, long feeds, memory and keyboard interaction. Local bundle sizes and fake-SSE timings establish no phone frame-rate, battery or thermal result |

/Users/josh/Downloads/roraDev/2026-09-27-phase8a-continuation/deferred-evidence.md
/Users/josh/Projects/rora/docs/mobile/deferred-evidence.md
