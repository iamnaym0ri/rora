# Track B — B2 installed-app trial checkpoint

Completion date: **September 21, 2026, 22:50 UTC**. Verdict: **BLOCKED — required access and physical evidence missing**, with a separate **HOLD — confirmed Main private-post authorization defect**. Operator experience acceptance: **PENDING**.

Bundled Capacitor remains a reasonable **conditional** direction. Android compilation, optimized packaging, local HTTPS sessions, real Redis handoff transitions and representative text fixtures work. That is insufficient to recommend unconditional full conversion: there is no compiled iOS app, installed-device transport proof, private-media proof, provider login, remote notification, foreground call, or measured mobile experience. Missing equipment/provider access does not establish architectural failure. Do not start B3–B6 from this report.

## 1. Provenance, scope and protected work

- Isolated worktree: `/home/iamnaym0ri/projects/rora-b2-device-trial`; branch `track-b/b2-device-trial`.
- Exact base: `f83748693d7decb0c9b7fdd2a02265e07e8b241f`.
- Tested app/backend implementation: **557c77ea3ec9fca348e5bb2f19e28a308054ac35**. The final report/provenance-only commit follows it. APK hashes identify the exact local binaries; they are not store-signed archives.
- The controlling brief was the **current uncommitted** `/home/iamnaym0ri/projects/rora/docs/parking.md`, not the older parking file in the base commit. B1 report and `parking2.md` were read from the original checkout.
- Both previously unavailable packets were found and read: [September 20 context](../../../docs/p1.md) and [September 21 Parallel Launch Packet](../../../docs/p2.md), physically at `/home/iamnaym0ri/projects/docs/p1.md` and `p2.md`. Relative links resolve outside this worktree. [Input hashes](track-b-b2-evidence-2026-09-21/inputs.json) preserve the exact inspected versions.
- The operator confirmed no Apple/Google accounts, Mac build capacity, physical phones or staging environment. They authorized reusing viable infrastructure or setting one up. No release deadline or mobile storefront selection was supplied. The context packet's historical worldwide intent is not a new approved mobile region decision.

The original checkout was preserved, including dirty parking files, the theme report, `lightRefinements.css`, visual mocks and the untracked B1 report. Later concurrent translation/outreach edits were also left untouched. [Coordination record](../mobile/b2-coordination.md) contains the pre-edit file map and pending shared-owner reviews. No Track A approval is implied. No production rows/DDL, shared schema, legal text, 16+ eligibility, deletion lifecycle, immutable Verse identity or recipe contracts were changed. A read-only production **schema metadata** capture was used to initialize fresh local state; that read is explicitly recorded below.

The exact implementation file list and shared-file patch sizes are in [changed files](track-b-b2-evidence-2026-09-21/changed-files.txt). Report/evidence completion files are separately listed there. Nothing was merged, pushed, publicly deployed or submitted to a store; no paid account was enrolled.

## 2. What exists now and what is reused

| Area | Reused | Added for B2 / current evidence |
| --- | --- | --- |
| Product | React/Vite UI, router, Main, Messages, Reader, supported compiler/layout, Supabase backend | Separate bundled Capacitor target; no product replica or remote website shell |
| Native projects | Existing frontend assets and HTML file inputs | Pinned Capacitor 8.5.2 Android/iOS projects; App 8.1.1, Browser 8.0.4, Share 8.0.2, Push 8.1.2; small platform adapter |
| Password/session | Existing login, `/me`, HttpOnly cookie, CSRF and session validation | Exact trial origins, account request cancellation, stale-response generation checks, SSE suspension/resume; full document replacement when leaving an account retires module-scoped recipe drafts |
| Provider auth | Existing Google/Discord exchange and account-linking rules | Disabled-by-default staging handoff: real Redis atomic state, app-cookie/verifier/state/provider/browser binding, single-use code, account revalidation and session rotation; iOS system-auth plugin prepared |
| Media/upload/calls | Existing authorized media/Range/resource APIs, file inputs and LiveKit interface | Permission descriptions/configuration only; no insecure transport shortcut; all native integration proof remains open |
| Links/share | Existing canonical routes, invitation/preview and share UI | Strict destination parsing, native outbound OS sharing, cold/warm launch listeners, association-resource generator; installed HTTPS associations unverified |
| Push | Existing auth, rate limit, protected-field encryption, Redis | One designated test account, encrypted 10-minute transient token, one-shot server utility for APNs sandbox/FCM; no production registry/outbox |
| Testing environment | Existing Supabase/PostgREST/Storage/Node images, current schema, existing sealed account codecs and legal catalog | Isolated local Compose services, fresh keys/volumes, ordinary synthetic accounts and API-created product fixtures |

The native build bundles trusted local assets. There is no `server.url`, wildcard navigation or cleartext fallback; native cookie and HTTP patches are disabled. External HTTPS content opens in the system browser without native bridge privileges. App routes reject foreign origins, credentials, traversal, fragments and unexpected credential query fields. Invitations navigate to the existing acceptance flow without joining automatically.

Account replacement intentionally discards in-memory drafts on logout/switch. Initial login and same-account refresh do not reload. This closes the known module-cache lifetime concern in the proposed native foundation; persistent files, WebView cache and all account crossover cases still require real-device testing. No claim of complete isolation follows from the small unit tests.

The OAuth strategy is one WebView cookie jar for API writes, SSE and media, plus an **independent** browser session for the provider. Attempts live for at most five minutes, codes and successful temporary browser login for at most two. Redemption requires the original app cookie and memory-only verifier, revalidates the source user, retires the browser session and rotates the app session. The return URI contains only short-lived handoff material, never reusable credentials. Cancellation/process death requires a new attempt. Existing-provider login is implemented; signup/linking/2FA completion is outside this narrow handoff. No real provider success was simulated or claimed.

## 3. Builds, artifacts and reproducibility

Follow [build/install instructions](../mobile/README.md), [staging instructions](../mobile/staging/README.md), and [association/push instructions](../mobile/links-and-push.md). Fresh checkouts use `npm ci` at root, backend and frontend. This workspace reused root/backend dependencies through **uncommitted local symlinks**, while frontend dependencies were separately installed. The symlinks are not part of the patch.

Current requirements checked against [Capacitor's official setup guide](https://capacitorjs.com/docs/getting-started/environment-setup): Node 22+, Xcode 26+ on usable Mac capacity, and Android API 36 / supported Android tooling. Local tools: host Node 24.14.1, container Node 22.23.2, Temurin JDK 21.0.12.1+1, Gradle 8.14.3, build-tools 36.0.0. Download metadata/checksums were checked for the local JDK/Android CLI. Android Studio is optional for the demonstrated command-line build. Provisional floors are iOS 15 and Android API 24; neither is a tested device-support promise.

| Artifact | Result / access |
| --- | --- |
| Android debug | Built; `.cache/b2-artifacts/rora-trial-debug.apk`; install with `adb install -r` after device/network setup |
| Android optimized profiling | Built and signed with the local **debug** certificate; `.cache/b2-artifacts/rora-trial-profile-debug-signed.apk`; suitable build mode for future measurements, not store distribution |
| Android optimized unsigned | Built; `.cache/b2-artifacts/rora-trial-release-unsigned.apk`; not directly an installable signed release |
| iOS | Generated project and narrow Swift auth adapter only; **uncompiled, unsigned**, no IPA/archive |
| Device recordings/performance | **None**. No physical phone was connected; no installation or measured launch/scroll result is claimed |

Artifacts are local, in a mode-0700 directory with APKs mode 0600. [Artifact bytes and SHA-256](track-b-b2-evidence-2026-09-21/artifacts.json) and [debug certificate verification](track-b-b2-evidence-2026-09-21/android-certificate.txt) identify the binaries. The release variant is non-debuggable and trusts system CAs; merely signing it with the debug key does not enable debug CA trust. The debug variant alone permits tester-installed CAs via Android `debug-overrides`. Android backup/cleartext are disabled; FileProvider is limited to `cache/shared/`.

Source reference checking found no live reference to `public/_postponed_avatars/`, so only the native asset copy excludes it. Ordinary web output retains it. Roughly **105.6 MiB** of postponed avatars were removed from native assets: web output is about **123.9 MiB**, native bundled output about **18.3 MiB**. Exact output/artifact sizes are in [build evidence](track-b-b2-evidence-2026-09-21/builds.json). These are filesystem/APK byte counts, **not** store download or installed size. Large JavaScript chunk warnings remain; device measurements must determine their startup/interaction impact. Stock native icon/splash assets are trial placeholders.

## 4. Isolated staging and representative fixtures

No reusable deployed staging service was found. Compose project `rora-b2-trial` now runs fresh Postgres, PostgREST, Storage, Redis, Node API and Caddy. The private service network exposes no database/Redis/Storage host port; only Caddy binds `127.0.0.1:8443`.

- API: `https://api.rora-trial.test:8443`; browser: `https://rora-trial.test:8443`.
- Trust certificate: `docs/mobile/staging/.local/trial-root.crt` (public CA certificate).
- Restricted local configuration/credentials: `.local/backend.env`, `.local/compose.env`, `.local/accounts.json`. Values are not in this report or Git.
- Three ordinary synthetic adult accounts: `b2_owner`, `b2_member`, `b2_outsider`; real password login and legal-acceptance writes work. No outreach or real-user data was used.
- Sixty Main text posts, including one explicitly private diagnostic post; ten ordinary DM messages. Outsider DM access is denied.
- Real public Reader Verse **1**, slug `b2-reading-room`, `aesthetic_club` / `editorial_journal` / `reader`, variant/starter `research_archive`, layout `reader.layout.ink_archive.v1`. The member explicitly accepted an ordinary invitation. Owner publish, member read and member publish denial were checked. [Fixture manifest](track-b-b2-evidence-2026-09-21/fixtures.json) records work count, recipe-instance ID and compiled hash; no separate custom design profile was applied.

The September 3 schema export was stale and lacked current auth columns. It was superseded by a read-only September 21 `pg_dump --schema-only --schema=public --no-owner --no-comments`, using existing configured access and `default_transaction_read_only=on`. It captured **229 public tables, zero copied user rows**, SHA-256 `f4d8606e63ef319c2650e5f6ece11bbd0c1a56cfe75e69e6fd2a544836627d53`. The local restore accepts that inspected hash and refuses replacement when accounts exist. Its grants/local ownership are development setup, not evidence of production infrastructure equivalence. No production schema/data mutation occurred.

Staging is usable for the observed local HTTPS checks, **not yet device-ready or feature-complete**. `.test` DNS and the CA must be configured on the host/browser. A phone's localhost is not this machine. Private LAN/VPN routing or an approved owner-controlled test host must expose only the TLS gateway. Provider egress/configuration is absent. Private media remains closed by the existing cleanup/CDN runtime requirements; no fake key, public-object conversion or CORS/CORP relaxation was introduced. The next engineering choice is a reviewed cache-free local mode or an isolated real provider setup, followed by authorization/Range/revocation checks. Media-rich feed/Reader fixtures and a downloadable resource remain incomplete. Synthetic Reader default profile imagery is not evidence of private-media delivery.

## 5. Technical and experience verdicts

| Gate | Verdict | What is established / missing |
| --- | --- | --- |
| Build reproducibility | **PARTIAL** | Web/native bundles and Android debug/optimized compilation pass; iOS compile/sign/install blocked |
| Auth/session | **PARTIAL / BLOCKED** | Real HTTP password `/me`, legal write, logout, CSRF, attempt/cancel and Redis adversarial tests pass; real provider, WebView cookie policy, relaunch/revocation/account-switch journey unproved |
| Account content confidentiality | **HOLD** | Synthetic private Main post returned to unrelated account; exact reproduction below |
| Realtime | **PARTIAL** | Credentialed SSE `ready` in the same HTTPS test-client cookie jar; native suspension/network recovery, unread refresh and single active subscription set unmeasured |
| Private media | **BLOCKED** | Existing runtime gate closed; no private image, Range video, resource byte/memory/cache or temporary-file proof; WebView `CORP: same-site` question open |
| HTTPS links | **BLOCKED** | Exact resource generator and route parser prepared; no owner-controlled trusted domain/team association or installed cold/warm/fallback proof |
| OS share / photo-file picker | **PARTIAL** | Native share adapter and existing real file inputs reused; no phone interaction, HEIC/limited permission/upload/cancellation proof |
| Remote push | **BLOCKED** | Designated transient registration and server-only sender implemented; no APNs/FCM project credentials, device token or real delivery/tap/denial evidence |
| Foreground LiveKit | **BLOCKED** | Existing call UI/permissions preserved; no provider connectivity or two-phone audio/permission/suspend-rejoin evidence |
| Performance | **NOT RUN** | Optimized Android artifact exists; no cold/warm distributions, traces, FPS/frame-stall claims or browser comparison |
| Navigation/keyboard/accessibility | **NOT RUN** | Native entry, overlay/Back and safe-area configuration prepared; no physical keyboard, IME, screen-reader, larger-text or reduced-motion assessment |
| Web regressions | **PARTIAL** | Normal build, private-plane guard, auth/legal tests and focused lint pass; three separately recorded pre-existing contract failures remain |
| Operator experience review | **PENDING** | No phone recordings or reviewed installed journey available |

[Device matrix](track-b-b2-evidence-2026-09-21/devices.json) intentionally retains null device/version/measurement fields and empty recording lists. [Physical evidence plan](../mobile/device-evidence.md) defines the same feed → Messages → Reader → roles → modal → Settings journey on each phone, five cold/ten warm starts, separate useful-screen/data-complete times, 60-second scroll/composer traces, network/recovery, browser comparison and accessibility checks. Record actual phone/OS/refresh rate, network, thermal state, build/backend SHA and debugging/recording overhead. Engineering and operator acceptance remain separate. No simulator or responsive screenshot substitutes for that work.

## 6. Confirmed defect, fixes, partial work and audit mismatches

**HOLD — private Main post disclosure; unchanged existing backend.** In isolated staging, owner user 1 created post 1 through the ordinary content endpoint with `visibility: private`. The database confirms that persisted value. Owner GET succeeded; unrelated user 3 GET `/rora/main/content/1` returned **HTTP 200 with the synthetic body**. The smoke assertion requires 403/404 and correctly remains red. See [sanitized defect evidence](track-b-b2-evidence-2026-09-21/private-post-defect.json) and [HTTP checks](track-b-b2-evidence-2026-09-21/http-evidence.json).

Source inspection points to [Main content model](../../backend-logic/roraArch/models/mainContentModel.js): `listContent` / `getContentById` select fields omit visibility; the corresponding service's `filterSinglePost` is a moderation filter, not a post-audience authorization decision. These files match the base. This is a real local behavior failure, not an assertion-format mismatch. No production user/post was queried to reproduce it, so this report does not claim a demonstrated production incident.

Required bounded correction, assigned to the shared Main/auth owner: establish one post-audience decision from persisted visibility and existing relationship rules; apply it before detail/list/share/interaction responses and before returning cacheable content; add owner/allowed/outsider/anonymous and privacy-change regression evidence. Reproduce on this same fixture after the owner-reviewed fix. Preliminary scope **1–2 engineering days**, subject to discovering additional affected paths. Do not implement a frontend-only concealment. This report records the issue instead of changing unrelated Main service behavior under B2 authorization.

**Fixed / implemented and verified within scope:** separate pinned build target, removal of unreferenced postponed assets from native output, isolated local environment, Redis atomic proof consumption, strict URL/config guards, native account-request boundary/document retirement, Android builds and limited local HTTP flows. These implementation results are not physical-device passes.

**Partially fixed / implemented:** iOS plugin, provider handoff integration, SSE lifecycle, push sender/registration, native share/Back and account cleanup. Source/tests exist; device/provider integration is still open. Media-heavy fixtures are partial, and staged media/provider operation is not complete.

**Deferred by scope:** full Apple login, provider signup/linking/2FA mobile completion, production push registry/outbox/preferences, crash diagnostics/retention decisions, release CI/signing, branding, inbound share extension, offline sync, background calling, native incoming-call UI/screen sharing, store/privacy/regional work and submissions. DM/mention/reply notification scope must be decided explicitly; existing DM signals are not all inbox events.

**Audit mismatches and inherited failures:**

- B1's missing-packet limitation is resolved: both full packets were read. Their immutable identity, shared-table, backend-private-plane and ownership constraints apply. No new decision-log numbers were invented; the consuming strategy agent should reconcile proposals with the current log.
- Realtime frontend contract is **9/10** on the baseline and trial: one direct `setInterval(...refreshConnectorActivity..., 30_000)` source expectation fails. No assertion was changed.
- Media gateway contract is **56/57** on baseline and trial: the independent-asset cache helper returns public one-hour shared-cache policy where this check expects private/no-store. This unresolved policy/contract mismatch needs owner review; it is not dismissed as harmless and is not the private Main disclosure above.
- Recipe content CRUD is **6/7** on baseline and trial: the renderer-source check expects `Trash2` in the inspected renderer. Unchanged baseline reproduction is recorded. No cosmetic test rewrite was used to green it.
- Current npm audit lists seven affected packages (five moderate/two high), versus baseline four (two moderate/two high). The new development dependency chain is `uuid → xcode → @capacitor/cli`, one underlying moderate advisory propagated to three packages. Existing high findings include `brace-expansion` and `nanoid`; no blanket upgrade or forced audit fix was made. [Native](track-b-b2-evidence-2026-09-21/audit-native.json) and [baseline](track-b-b2-evidence-2026-09-21/audit-web-baseline.json) audit records require dependency-owner triage before a release.
- Rapid fixture reruns correctly encountered ordinary publication rate limiting. The helper persists completed IDs and resumes after the normal window; no rate limit was disabled. Initial schema/runner/setup errors were corrected and are not reported as product regressions.

## 7. Verification and retained evidence

| Verification | Observed final result |
| --- | --- |
| `npm run test:mobile` | **7/7 pass**: config/association validation, malicious routes/OAuth returns, account cleanup/document boundary and nested Back order |
| Real Redis handoff tests in isolated Compose API environment | **2/2 pass, zero skipped**; ten concurrent redeems yield exactly one success; wrong proof/session/provider, replay/cancel/expiry rejected |
| Existing `authOAuthContract.mjs` | **72/72 pass** |
| Existing `legalAuthBoundary.test.mjs` with Vitest | **8/8 pass** |
| Existing `legalArtifactGuard.test.mjs` | **2/2 pass** |
| Focused frontend ESLint | **0 errors / 0 warnings** |
| Normal web build + existing prebuild contracts | **Pass**; command panel 18/18 and freeze 9526/9526; bundle guard 66 text assets / zero forbidden findings |
| Connected native bundle + same private-data guard | **Pass**; 65 text assets / zero forbidden findings |
| Android debug + optimized release build | **Pass**, final incremental build 34s / 495 tasks; first full debug build was 3m58s |
| Real local HTTPS smoke | **Fails overall on the confirmed private-post defect**, while password, CSRF, legal writes, handoff attempt/cancel, SSE readiness, DM denial, Reader authority and logout checks pass |
| Media/realtime/recipe baseline contracts | Inherited failures above; no assertion edits |
| Git whitespace check / artifact certificate check | **Pass** |

Retained sanitized results are under [evidence](track-b-b2-evidence-2026-09-21/). [Verification manifest](track-b-b2-evidence-2026-09-21/verification.json) identifies commands, exit codes and limitations. Logs contain no live session cookies, OAuth/provider tokens or private signed URLs. Node HTTPS evidence intentionally does not claim enforcement of browser CORS/CORP/third-party-cookie rules. Local API health reports healthy Supabase/session store/Redis, but health alone does not certify media, cleanup or provider readiness.

Only five source fingerprints changed in `shared/legal/release.json` because the existing build guard binds authorized bootstrap/auth source. Selected documents, policy bytes, activation (`false`) and all prerequisite flags are unchanged. The artifact-guard test passes. This metadata refresh neither activates policies nor clears release readiness; legal release owner review remains pending.

## 8. Effort, recommendation and remaining estimate

This is an early access-blocked checkpoint, not a completed 3–5-working-day physical trial. The session began at **22:02 UTC**; the recorded checkpoint completed at **22:50:12 UTC (48m12s elapsed)**. Observed command durations are in [build/effort evidence](track-b-b2-evidence-2026-09-21/builds.json). Procurement wait was not counted as engineering. Workstreams overlapped; individual human-equivalent/person-hour allocation was **not instrumented** and cannot be truthfully reconstructed from tool runtimes.

| Workstream | Actual work recorded | Timing evidence / limitation |
| --- | --- | --- |
| Baseline/coordination | Brief, B1, both full packets, dirty worktree and security source review | Included in session elapsed time; separate active minutes unavailable |
| Foundation/adapters | Native target/projects, handoff, lifecycle/account/URL/share/push code | Included in session elapsed time; tests/build durations separately retained |
| Build tooling | Local JDK/SDK, web/native bundles, Android debug/optimized compilation | First full debug 3m58s; final Android 34s; final Vite web 16.47s/native 16.34s; not total engineering effort |
| Staging/fixtures | Schema-only read, fresh service restoration, accounts, Main/DM/Reader API fixtures | Included in session elapsed time; normal rate-limit wait retained, not bypassed |
| Verification/reporting | Auth/security checks, defect reproduction, artifact hashes, instructions/report | Included in session elapsed time; no separate stopwatch record |
| Physical/provider/experience | No usable access; no execution | **0 observed device tests**; future effort, not completed work |

Recommendation: retain Capacitor for the **next bounded B2 increment**, rectify the Main privacy defect with its owner, and acquire the missing access. The next engineering checkpoint should be **3–5 working days after builder/devices/test access are usable**, concentrating on same-session native auth/SSE/private bytes, real provider return, and representative interaction/performance. Domain/push/call component blockers may be reported separately. If secure cookie/media transport or basic experience requires disproportionate native custom work, return a bounded React Native/Expo comparison; do not start a rewrite automatically.

The defensible full-conversion budget remains B1's **11–18 person-weeks**, conditional on a successful B2 gate. B2 foundation 1–2; B3 native integration 5–8; B4 readiness 3–4; B5 beta 1–2; B6 submission 1–2. This session creates reusable code and Android tooling but supplies no measured basis to reduce B3–B6 or declare the remaining B2 risk retired. The privacy correction's preliminary 1–2 days belongs to shared-platform readiness and should be tracked separately rather than silently double-counted. External waits, compliance advice/age assurance, region changes, review rejection and a material transport redesign remain outside that estimate.

Required mobile experience work is still concrete: prove keyboard/IME/safe-area behavior; finish Back/modal/scroll retention across representative recipes; remove blank/indefinite entry states; measure and address sustained-list/image/upload stalls; implement denied/limited picker and HEIC handling as evidence requires; verify screen-reader focus/larger text/reduced motion; preserve/reconcile uncertain sends and explicit draft-loss recovery. Implement only bounded shared fixes during B2. Launch work later includes full supported auth/Apple choice, stable verified links, production notification delivery/preferences/cleanup, deliberate DM/mention/reply scope, foreground call reliability, crash/support operations, signed release automation, real branding/screenshots, truthful data disclosures, moderation/report/block/deletion flows and review credentials. Background calling remains a product scope decision, not a hidden promise.

Regional/store requirements have not been cleared by this technical trial. The strategy/release owner should use the complete packets to settle legal/operator identity, contact/retention/provider readiness, 16+ regional applicability, storefronts, account types/creation dates and the separate Google production-access versus actual production-submission milestones. Recheck current official store requirements at B4–B6. No fees, enrollment, tester outreach or policy activation was performed here.

## Shared-zone touches

Shared auth/bootstrap: `backend-logic/roraArch/mainController.js`, frontend `Auth.jsx`, `main.jsx`, Login/Register; five legal source fingerprints. Shared UI/realtime: `ShareSheetModal.jsx`, `MobileOverlayPrimitives.jsx`, `roraRealtimeClient.js`. Frontend manifests/lockfile and native build configuration are Track B packaging. New `mobileArch/`, `src/platform/`, native projects, scripts, local staging instructions and evidence are scoped to this trial. Exact files are in the manifest; the coordination record records reviewer requests and concurrent original-checkout work.

Track A retains audience/growth/claim/outreach and related event producers. Shared auth/frontend/legal owners have **not signed off**. The Main private-post defect needs the shared Main/auth owner; no related service patch was smuggled into the wrapper trial. No shared-table design or migration is proposed here. Reconcile shared hunks and the current decision log before any later integration.

## Owner actions

1. **Arrange access for the remaining B2 checkpoint:** one physical iPhone, one Android phone (preferably representative midrange), and an existing/borrowed/approved hosted Mac with Xcode 26+. The exact install/build steps are already in `docs/mobile/README.md`; no Mac purchase is assumed. Supply device model/OS and builder access location through the usual access channel, not secrets in chat.
2. **Choose the trial signing identities and account custody:** provisional ID is `com.rorasocial.trial`. The account holder must complete any necessary identity/enrollment/capability steps and grant build/provider roles. Record Apple team ID and Android installed certificate fingerprint; preserve separate future Play account type/creation date and final store IDs. No account purchase is incidental to this report.
3. **Provide an owner-controlled test host/network and provider access:** use the prepared origin/Compose configuration and association generator. Keep database/Redis private. Provide one Google or Discord project and an existing linked test account; the backend callback is `https://ACTUAL_TEST_API/rora/main/auth/google/callback` or `/discord/callback`, with app return `roratrial://oauth/return`. Provider secrets stay in restricted server configuration. For release-like profiling, use trusted HTTPS. Delegate the remaining media-runtime/provider setup to the backend owner, with no authorization/cache relaxation.
4. **Provision the bounded push/call checks:** approve/select FCM and Apple push capabilities, place client config in the ignored native paths and server keys in restricted files as documented in `docs/mobile/links-and-push.md`; set one `RORA_TRIAL_PUSH_USER_ID`. Supply the authorized LiveKit test environment and two test participants/devices. Engineers run the prepared one-shot sender and verify real delivery; no arbitrary-recipient endpoint is needed.
5. **Assign and review the Main private-post fix**, then rerun the retained outsider-denial reproduction and all affected read/interaction paths. Have shared auth/frontend/legal owners review the isolated B2 changes. The consuming strategy agent should reconcile packet decisions and inherited cache/dependency/contract findings with current ownership; no invented approvals or D-numbers are required.
6. **Complete the same physical journeys and operator review:** finish media-rich fixtures, collect the specified traces/short recordings on both phones, and separately record engineering acceptance and the operator's assessment of feel. Decide DM/mention/reply push scope and whether background calling belongs in a later launch scope. Choose release regions/timing before compliance/store work. Full conversion, merging and store distribution need their later scoped decisions; they have not begun.
