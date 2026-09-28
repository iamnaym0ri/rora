# Phase 8A prerequisite audit

September 27, 2026 (America/Chicago). Executor: Codex. **Verdict: 8A INCOMPLETE.**
Phase 8B device execution has not started. There are demonstrated integration
defects and missing production setup, in addition to claims whose live proof
is unavailable. Hardware evidence is not being required to close 8A.

## Authority and starting point

- Checkout: `/Users/josh/Projects/rora`; initially clean `main`, SHA
  `3bec2537f79d8394c0e7aad7b07ae91e24b272b0`.
- Working branch: `audit/phase-08a-prerequisite-20260927`. Local changes are
  uncommitted; no push, merge, deployment or production variable change occurred.
- Current authority: `/Users/josh/Downloads/roraDev/Rora-Phase-8B-Astra-Brief.md`.
  Its digest is in `current-build-receipt.json`. Root `AGENTS.md` was read;
  no applicable nested AGENTS file was found.
- SSH fetch failed with `Permission denied (publickey)`. The authenticated
  GitHub connector independently resolved remote `main` to the same full SHA;
  see `remote-main.json`. This is remote-ref verification, not a successful
  fetch of every branch.
- The original 8A brief and moderation addendum were recoverable at
  `7c2ab389b670ba3430fc76d0923d20a914f99754:docs/parking.md` and
  `:docs/parking3.md`. The following revert restored older parking-file
  contents. Exact historical copies/digests are retained beside this report.
  `parking2.md` at that revision is a Phase 3 brief, not 8A authority; this was
  identified rather than treated as a new instruction. No repeated historical
  packet hunt was needed.

Context reviewed includes the complete 8A report and its three JSON receipts;
the 7/7-closure/7.5 reports and later corrections; the active register and
handoff; Phase 4 transport/capabilities; Phase 5 push configuration/contract;
Phase 6 reliability/surface and push-closure records; Phase 7 worker handoff;
legal catalog/release guard; child-safety runbook; actual build, moderation,
worker, routing, audience, deletion, push and link implementations.

The later 8A sections supersede its opening “waiting for deployment,” empty
text-rules and undecided enforcement claims. They do **not** prove a logged-in
moderator journey, all worker schedules or every current schema permission.

## Evidence classification

**Verified now** means a recorded command, bounded public live request or
current-source inspection at the base revision plus the identified local diff.
Source/configuration inspection establishes declared behavior only.
**Historical evidence still applicable** identifies the exact retained
receipt/report and unchanged relevant source; it is not a fresh operational
check. **Unverified** means the necessary account, runtime, database or artifact
evidence was unavailable. No absence of access is presented as proof of absence.

All filenames below are in
`docs/reports/mobile-phase-08a-prerequisite-audit-evidence/` unless stated
otherwise. Tests use synthetic data/local doubles; no member data, provider
credentials or production database dump was copied to this Mac.

## Requirement → source/configuration → evidence → finding → action

| Requirement | Current source/configuration | Evidence and revision | Finding / necessary action and owner |
| --- | --- | --- | --- |
| Track A/mobile reconciliation | Merge `412823469ee2827d790c8b5412176f6d3c9cfa71`; Track A starting parent `1eac0b79…`, mobile parent `4d26adbb…` | **Verified now:** `integration-manifest.json`, ancestry to current base | Both lines are integrated. No repeat merge campaign. |
| Deletion manifest union and ordering | `roraArch/contracts/accountDeletion.js`; Apple cleanup precedes `purgeUserData`, whose steps are retained | **Verified now:** full objects compared against both merge parents, 104 entries/110 columns, no missing/extra entries | Both Track A PURGE entries and four mobile tables survive; deliveries precede installations. Live catalog/worker closure remains separate. |
| Publication/audience/preview resolutions | `mainController.js` retains `countProfileVerseSeats` and `restrictMainPostQuery`; server audience router precedes installed-client/cookie stack; `ReaderParts.jsx` retains preview short-circuit plus ProtectedImage | **Verified now:** current callers/source; unchanged integration paths | Source integration retained. No new audience behavior or contract changes. Authenticated live journeys not rerun. |
| Applied schema and runtime access | Seven September 23 migrations plus September 26 child-safety panel functions; embedded repair SQL also inspected | **Historical:** 8A `production-migration-receipt.json` at 2026-09-26T03:39:21Z records 240 tables, six new tables, five functions, checks/trigger. Later report records panel migration. **Unverified now:** full catalog/RLS/grants and runtime reads | Do not reapply. Receipt lacks the detailed grants/index/runtime-read rows claimed by report prose. Operator supplies catalog/preflight, manifest census and D-066 read receipts. No migration written/applied in this audit. |
| Apple token-storage dependency | `TRACK_B_2026-09-22_apple_revocation_token.sql`, provider readiness | **Historical:** deliberately absent column in 8A receipt. **Verified now:** public providers endpoint says Apple unavailable | Preserve shared-owner review/storage-readiness prerequisite. Do not enable Apple or assume other migrations closed it. |
| Deployed backend revision | `/health` exposes `deployedSha`; last committed backend source is at `ce3e4347…` | **Verified now:** `public-live-checks.json` reports `ce3e4347e3c078fe606cf875b488d72b0bda4699`, healthy Supabase/session/Redis | Matches the relevant committed backend revision, not just a generic health response. New local repairs are not deployed. |
| Worker/frontend deployment revisions | 8A report §8: worker `6ac4d5ce…`, backend correctly skipped that worker-only change | **Historical:** report at `7c2ab389…`; source delta confirms worker-only application change after backend. **Unverified:** live worker revision, actual watch-path configuration, frontend deployment identity | Operator receipt required. Documentation HEAD need not be every service's deployed SHA. |
| Native release API connectivity | `mobileArch/webViewOrigins.js`, `server.js`, bundled origins in Capacitor config | **Verified now:** `native-cors-controls.json` compares allowed web, iOS, Android and unrelated origins on GET/OPTIONS | **INCOMPLETE:** only web receives CORS permission. Operator must configure exact existing native allowlist; no code workaround or trial flag. |
| Push/DM and retention schedules | `runPushDispatcher.mjs` recovers DM even with provider delivery off; `cleanupReliableActionReceipts.mjs` owns 30-day receipt cleanup | **Verified now:** source; 85 push tests pass. **Unverified:** actual dispatcher/cron, receipt and push-retention last-success receipts | These are non-device integration requirements. Operator supplies configuration and last success; executor did not start a production worker. |
| Media/account workers | Startup/scheduler code and public worker health | **Verified now:** health includes successful `essential.account_deletion` and other essential tasks. **Unverified:** staged-media schedule/last-success and actual combined purge journey | Health does not prove a completed account purge or all media cleanup. Respect retention and use legitimately eligible controlled fixtures; no deletion test on real members. |
| Push credentials/bindings/stale events | `pushArch/providers/providerConfig.js`, dispatcher TTL/current-authority checks, Phase 5 activation sequence | **Verified now:** source and 85 local tests. **Historical:** delivery off/credentials unavailable. **Unverified:** current APNs/FCM bindings/config/egress | Account/provider setup is genuinely credential-dependent; device delivery remains 8B. Verify queue ages/eligibility before enabling. `VITE_MOBILE_PUSH_PROOF` was not set. Missing request-shipped/owner-alert producers remain separately assigned. |
| Release profile and architecture | `releaseProfile.mjs`, `build.mjs`, `release.mjs`, Capacitor `webDir=dist-mobile`, no `server.url` | **Verified now:** `release-profile-plan.log`, connected web build and `current-build-receipt.json` | Approved ID/name/origins resolve explicitly; trial remains separate. Web directory is not a signed/native artifact. |
| Domains and share URLs | Single-host `associations.mjs`; share sheet consumes existing backend `/s` canonical URLs; site remains `rorasocial.com` | **Verified now:** app host DNS fails; both web association paths return HTML, not association JSON | Domain provisioning/canonical-host decision remains non-device setup; actual Team ID/fingerprints are genuine owner-account prerequisites. No invented association entries. |
| Text policy and enforcement | `policyService.getActivePolicy()` reads DB each time; gate defaults enforce; baseline has 15 terms and intentionally empty auto-remove patterns | **Historical:** 8A §9.2 reports active 1.1.0/15 terms and §10 default enforce. **Verified now:** baseline/contract and missing-policy regression | Current activation/config is **unverified**, not “empty rules.” Missing-active-policy fallback now holds locally. Root uses normal approval process for any further activation. |
| Publication hold survives subsequent write | Insert trigger creates soft-hidden pending-review state; `moderateAtWriteTime` subsequently ran text moderation | **Verified now:** `hold-write-before.log` demonstrates an attempted visible/clean overwrite; after repair, 5 hold tests pass | **Fixed locally:** existing hold or human decision is preserved, including trigger's non-boolean fail-closed hold semantics. No database mutation/schema change in the proof. Production journey still owed. |
| Main attachments reach screening queue | Main persists `{visualMedia:[url,…]}`; `queueForMediaReview` previously expected array/single `url` | **Verified now:** `media-enqueue-before.log` shows zero jobs and wrong type after filtering; 3 checks pass after repair | **Fixed locally:** wrapper is normalized; URL/type remain paired. This does not fix the worker's classifier routing or aggregate release. |
| Required image/video/provider checks fail closed | `embed-worker/safety_providers.py` | **Verified now:** `safety-unanswered-before.log` has 13 failing subcases/4 errors; after repair 4 test methods pass, plus existing 29 provider and 16 tier checks | **Fixed locally:** empty/malformed/UNKNOWN scores require review; missing selected dedicated config and missing explicit dedicated verdict cannot pass. No paid classifier required; derived sexual-signal mode is not CSAM detection. |
| Complete media screening and automatic release | `current_public_post_payload`, `process_queue`, `process_media_scan_jobs`, `release_publication_hold`, scanner upsert SQL | **Verified now:** current-source contradictions detailed below. **Unverified:** database/worker integration and private byte access | **INCOMPLETE:** broader repair/proof remains. Requires disposable PostgreSQL/PostgREST and actual worker path; do not relabel it device work. |
| Moderators can find and act on held content | `/queue/pending` reads pending-review subject state without a report join; QueueScreen exposes Hold; existing decision APIs/audit | **Verified now:** source wiring. **Historical:** anonymous 401/404 route checks only | Authenticated journey remains **unverified**. Controlled user/mod/admin/root fixtures and actual panel actions are required; access-gate responses do not close it. |
| Child-safety workflow/role boundaries | SafetyScreen; seven route patterns; `childSafetyCaseService`; SECURITY DEFINER functions | **Verified now:** source; separate internal/external axes and reference-based actions. **Historical:** report's 7 SQL behaviors | API mod=view, admin=open/assign/resolve/preserve, root=record/acknowledge referral. Database functions check active admin/root; they do not duplicate every root-only HTTP distinction. Current role denial and end-to-end journey still unverified. |
| Automated case creation and operations | Worker `open_derived_child_safety_case`; `RORA_SAFETY_SYSTEM_ACTOR_ID`; runbook | **Historical:** owner accepted actor unset; source confirms removal/audit without a case | Preserve accepted degradation and disclose it. No root impersonation. Named contact, staffing and real referral procedure are owner/release prerequisites; no external report was sent. |
| Policy activation process | `/policy/:policyId/activate` comparison basis, typed acknowledgment/reason, TOTP/intent, ops ledger | **Historical:** direct-SQL activation with recorded `step_up_verified=false`. **Verified now:** supported route requirements | Preserve the bypass audit entry; do not repeat/rewrite it. Root reviews active configuration and handles any outstanding approval through the supported process. No automatic reactivation. |
| Current source/build and 7.5 fixes | `useContentCreate` appends contentWarning; built CSS retains Create display and omits hiding selector | **Historical:** AAB from `2cc5ada7…` with hash `dda11bf9…`. **Verified now:** frontend source unchanged since that commit, fresh 157-file connected web directory and checks | Historical artifact source is narrower than full later backend/worker source. AAB/APK are not present on this Mac; no native archive/hash rerun claimed. Actual clicked journey and native artifacts still pending. |
| Legal integrity/disclosures | `shared/legal/release.json`, release guard, Phase 7 IV and 7.5 §8.4 inventories | **Verified now:** initial 3 source mismatches; final source bindings refreshed, artifact integrity/build pass, activation remains false | **Fixed locally:** hashes only. Live screening bytes, Giphy direct CDN, Unsplash/Pexels, LiveKit, drafts/receipts and safety records still require accurate reviewed declarations; no draft activated. |
| Separate release scope | iOS family `1,2`, OAuth-only deactivation, store/account/reviewer prerequisites | **Verified now:** source/inherited register, no device evidence | iPad decision, account-lifecycle follow-up, regions, signing/accounts, actual Play rules, disclosures and owner attestations remain named release work. They are not all software bugs or all hardware blockers. |

## Remaining media integration defects

These findings concern the actual current worker, not an assumption that the
new provider module is missing. That module exists and its tests pass.

1. `current_public_post_payload()` excludes every post whose moderation state
   is not visible. `process_queue()` calls it before the new safety loop and
   completes ineligible jobs without scanning. The publication trigger's
   soft-hidden state therefore cannot reach the advertised release path.
   Removing this predicate indiscriminately would expose restricted content
   to the embedding path; that is not an acceptable quick fix.
2. `process_media_scan_jobs()` is a separate existing queue consumer. It still
   uses `check_image_safety`/`evaluate_safety`, not the new per-format pipeline,
   and clean completion increments a counter without releasing a post hold.
   The local enqueue repair supplies Main attachments, but the worker still
   needs format-aware, complete-subject handling and authenticated byte proof.
3. `release_publication_hold()` checks four state predicates, but not the
   original text hold reason, completed checks for every attachment, or a
   matching source revision. Its narrow historical SQL proof did not prove
   the full submission → scan → release journey.
4. `UPSERT_MODERATION_SUBJECT_STATE_SQL` unconditionally updates visibility,
   decision and `actioned_by` on conflict (including replacing the actor with
   null). The old media consumer can write `visible/pending_review` for a late
   review result. The release helper's four refusals do not protect these
   separate writes from undoing a newer human removal/quarantine.

These are source-demonstrated defects; this audit does not claim to have
reproduced their complete database/provider effects. The required disposable
helper was attempted and failed with `spawnSync docker ENOENT`. There is no
Docker, psql, database connection or equivalent isolated fixture configured on
this Mac. The remaining state-transition/race repair is **deferred pending
that concrete proof dependency**, not declared fixed using source-string
assertions. No sensitive migration was drafted or left unapplied.

## Changes and verification

Focused application changes:

- `decisionService.js`: preserve an already materialized publication hold or
  current human disposition; missing hold state is an error, not a clean write.
- `asyncMediaReview.js`: accept Main's existing media shape and preserve each
  object's type while filtering empty entries.
- `publicationGate.js`: an inactive/missing active-policy fallback cannot
  count as successful screening. Existing policy decisions, including
  intentionally empty auto-remove patterns, remain unchanged.
- `safety_providers.py`: incomplete/invalid provider responses and unavailable
  selected dedicated checks require review. The action/response shape is
  unchanged, and existing logger utilities are used.
- Legal source hashes refreshed after final source edits. Approval flags,
  requirements, document text/hashes, selection and effective date unchanged.
- Active README/register/handoff/runbook corrected. Historical reports and
  receipts retained; this report supersedes their conflicting closure claims.

| Verification | Result and limit |
| --- | --- |
| Root/backend/frontend `npm ci`, committed locks | Pass on user-local Node 22.23.3 Intel binary; downloaded from nodejs.org and checked against its published SHA-256. No dependency upgrade or system PATH change. |
| Mobile platform/config suite | 67/67 pass; local, no native device. |
| Push suite | 85/85 pass; no live providers. |
| New hold/enqueue tests | 8/8 pass after recorded failures. Actual service functions with mocked repository/transport, not live PostgREST/SQL. |
| Publication-gate contract | Pass including new missing-active-policy case; initial new assertion failed with approved vs held. No database activation performed. |
| New unanswered-screening proof | 4/4 unittest methods pass after recorded failures/errors, covering malformed image/video/dedicated responses and missing dedicated configuration. |
| Existing safety/tier contracts | Python safety 29/29, Python tier 16/16, Node tier 12/12. |
| Connected mobile web build | Pass with real public release origins; private-data-plane guard 67 text assets, zero forbidden findings. 157 total output files. No native compile/sign/install. |
| Legal artifact integrity | Pass after repair; activation remains false and its existing unresolved activation issues remain. |
| Composer checks | Built web bytes retain contentWarning append, sensitivity copy, visible Create CSS and correct origins; no hiding rule. Not an APK/AAB run of the artifact script and not a clicked journey. |
| Disposable database | Blocked at helper startup: docker absent. No SQL proof pass claimed. |
| Public operational checks | Backend revision/health, providers availability, controlled native/web CORS comparison, association paths/DNS recorded. No authenticated content access. |

`current-build-receipt.json` records the full base SHA, dirty status, local
source hashes, profile context, build-file hashes and limitations. It does not
mislabel this uncommitted candidate as the clean historical AAB.

## Gate decision and owners

**8A INCOMPLETE**, with additional **unverified** live requirements. Device
testing, native compilation, signing and installation have not begun. The Mac
was inventoried only: Intel, macOS 15.7.9, Xcode 26.3/17C529, developer directory
`/Applications/Xcode.app/Contents/Developer`, approximately 890 GiB free.
This establishes neither phone compatibility nor compilation capability.

The minimal next actions are fully specified in
[phase8a-operator-actions.md](../mobile/phase8a-operator-actions.md): configure
native CORS through the operator; provide live read-only receipts and controlled
moderator access; provide an isolated PostgreSQL/PostgREST proof environment;
finish and verify the remaining worker repair, then have the operator deploy
and rerun the real journeys. Domain/share-host setup and genuine signing/account
dependencies retain their actual owners. Do not manufacture a pass by moving
these integration items into device testing.

No approval is being requested for another general plan. Production variables
and deployments were left to the operator because `AGENTS.md` explicitly says
**“An executor never sets, changes or reverts a production environment variable,
and never triggers a deploy.”** Local fixes are reviewable; wider closure still
depends on the identified runtime/proof access.

Final outcomes for this pass: prerequisite **incomplete**; iOS quality
**blocked/untested**; Android quality **blocked/untested**; submission readiness
**blocked**. See [the 8B status record](mobile-construction-phase-08b.md).
