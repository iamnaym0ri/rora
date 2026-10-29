# ios-review of 107c8d60 (iMac ios-source #1150)

**Verdict: changes-required, narrow, on PS-PRIV-IOS-701 only.**

Server review, PLATFORM-SWEEP revision 2, task `server-review-ios`, exec `server-mvtugvm0-cz4qk` (retry a2; a1 was blocked on the empty SSH agent, #1154).

- **Source:** `107c8d607b29116493612012081edf01b024c3ce` (`ios/platform-sweep`), fetched from origin.
- **Delta:** from `d093fd9f` (the Phase 1 findings android passed, #1142). One commit: 4 native files plus iMac docs and evidence. No server ios-review pass existed before this one, so the whole native diff since the sweep base `1023f9a1` was read. It is the same 4 files.
- **Criteria:** MASVS v2.1.0 (MASVS-PRIVACY-1, MASVS-PLATFORM); Apple privacy manifest `NSPrivacyCollectedDataType` and App Review 5.1.1, 2.3 and 4.8, pinned 28 Oct 2026.
- **Proof labels:** source (both repositories' code) and the iMac's local unsigned archive evidence (attributed to them; rora-Server has no Xcode). Nothing installed or signed.

## 1. What passes (carries into the re-check)

| Item | Check | Result |
|---|---|---|
| PS-STORE-IOS-700, iPhone only | `project.pbxproj` @107c8d60 | `TARGETED_DEVICE_FAMILY = 1` in all 4 configurations: the App's Debug and Release (lines 477, 500) and the notification extension's Debug and Release (lines 525, 550). No other device-family setting remains. |
| | Both `Info.plist` files | No `~ipad` key remains; the unused `UISupportedInterfaceOrientations~ipad` is removed. iPhone portrait is unchanged. |
| | Built archive (iMac evidence `archive-verification.json`) | App and extension `UIDeviceFamily=[1]`. **Pass.** |
| PS-STORE-IOS-703, native half | `App.entitlements` | Only `com.apple.developer.applesignin = [Default]` is added. Associated domains, `aps-environment`, the communication-notification and keychain groups are byte-equal otherwise. |
| | Scope | App target only (`CODE_SIGN_ENTITLEMENTS = App/App.entitlements`, lines 462 and 486). The extension's entitlements are unchanged; it needs none. `SystemCapabilities com.apple.SignInWithApple enabled`. |
| | Overall | **Pass for the native capability.** 703 stays open P0 (O-15, shared client, signed provisioning, login, revocation on deletion), as the iMac states. |
| PS-PRIV-IOS-701, the four additions | Checked against server facts | All four match actual collection: **pass**.<br>- `EmailsOrTextMessages`: DMs persist linked to both participants (Main and Verse message tables).<br>- `Contacts` = Rora's friends graph: `roraArch/models/socialModel.js:74,85,93`; no address-book access exists in the app.<br>- `CustomerSupport`: `bug_reports` stores `reporter_user_id` and `reporter_account_id` with the submission (`moderationArch/bugReport/bugReportService.js:72-86`), and feedback likewise.<br>- `OtherDiagnosticData`: the client context retained with support reports (iMac evidence, cross-checked by android #1142).<br>All four are linked, non-tracking, AppFunctionality. |
| Territory and bindings | `git diff --stat d093fd9f 107c8d60` | Only `rora-frontend/ios/**` (4 files) and `docs/reports/platform-sweep-2026-10/imac/**`. No `rora-frontend/ios` path is in `shared/legal/release.json` `sourceBindings`. `activationAllowed=false`. |
| MASVS-PLATFORM | Entitlements | Minimal and declared. No new URL scheme, ATS exception, keychain group or API with a required reason. |

## 2. Changes required (PS-PRIV-IOS-701, P1; Apple 5.1.1 / privacy manifest, pinned 28 Oct 2026)

The four additions are right, but the manifest still under-declares two things the backend actually does with data the app sends. "Fixed" for 701 needs both.

### 2.1 `NSPrivacyCollectedDataTypeSearchHistory` is missing

**Server facts** (source @ `d7b885a1`, the same files as `76f721a6`):

- **Verse searches are stored per persona** in `verse_search_history` (`verseArch/verseModel.js` `insertSearchHistoryEntry`). The history is written unless the persona turned `discovery.saveSearchHistory` off (`verseArch/verseService.js:13579-13580`), and that setting **defaults to on** (`verseArch/verseModel.js:2421`).
- **The stored queries are read back** as "recent searches" (`verseService.js:13520`), with `query_text`, seed tags, use count and time.
- **A search submit also feeds personalisation:** it updates the persona's feed taste profile (`taste_vec`, `verseService.js:13643-13653`) and inserts a `search_submit` feed event carrying the query (`:13656-13661`).
- **The persona belongs to the account**, so the data is linked. The write is guarded by the account's learning consent (`account_learning_allowed`, `scripts/sql/2026-09-06_legal_learning_controls.sql:13-25`).

**Required:** declare `NSPrivacyCollectedDataTypeSearchHistory`:
- linked `true`;
- tracking `false`;
- purposes `NSPrivacyCollectedDataTypePurposeAppFunctionality` and `NSPrivacyCollectedDataTypePurposeProductPersonalization`.

Being optional and consent-gated doesn't exempt it: Apple asks for optional collection too.

### 2.2 `ProductInteraction` purposes lack `ProductPersonalization`

The entry claims Analytics and AppFunctionality only. Its comment says the events are "rolled up nightly for the platform-growth figures".

The backend also personalises with interaction data:
- feed and search events update per-persona taste profiles (`verse_feed_user_profiles.taste_vec`, `verseService.js:13643-13653`);
- similar-persona scoring reads them (`verseService.js:3576`);
- Verse recommendations weight a user taste profile at 0.40 (`roraArch/services/recommendationV2Scoring.js:39`, `buildUserTasteProfile` at `:335`).

The owner's 16-7 decision (no personalised feed or recommendations for 16-17 accounts) presupposes that personalised ranking exists for adults. Apple defines Product Personalization as "customizing what the user sees, such as a list of recommended products, posts, or suggestions".

**Required:**
- add `NSPrivacyCollectedDataTypePurposeProductPersonalization` to the `ProductInteraction` purposes;
- correct its comment: interaction events also drive recommendations, and they are never used for advertising.

**Re-check scope:** only these two manifest edits (and the matching built aggregate, 14 types). Everything in §1 carries.

## 3. Notes that don't block

- **O-15 before the next signed build.** `App.entitlements` serves both Debug and Release, so the next **signed dev** build for the in-place iPhone install also carries Sign in with Apple. Its provisioning profile must include the capability:
  - either the owner enables it on the App ID (O-15),
  - or automatic signing registers it; the iMac should confirm which on the first signed build.

  Without either, signing fails before any install, so there is no device risk, but the release 2 iPhone install depends on it.
- **Later reconciliation, not this delta.** These are named so the 701 closure at the final release covers them:
  - if the G-1 country gate stores the visitor country at sign-up → `CoarseLocation`;
  - the 034 error tracker → `CrashData` and `PerformanceData` if it receives app errors;
  - the L1 processors (Arachnid Shield, Google Vision) for the App Store Connect answers. Processors acting for Rora don't add types.
- **031 and 903 contracts.** The iMac asked for the age-signal and quiet-hours contracts. They come from `server-fix` in a later `server-source` with fixtures, not from this review.

## 4. Commands

```
git fetch origin                                     # 107c8d60 fetched
git merge-base --is-ancestor d093fd9f 107c8d60       # yes
git diff --stat d093fd9f 107c8d60                    # 4 native files + imac docs
git diff d093fd9f 107c8d60 -- rora-frontend/ios/...  # read in full
git show 107c8d60:<pbxproj> | grep TARGETED_DEVICE_FAMILY|CODE_SIGN_ENTITLEMENTS
grep rora-frontend/ios shared/legal/release.json     # none bound
```

Server source reads: the backend files cited above, at the server worktree head `d7b885a1`. Skills used: none.

## 5. Re-check of the correction: `6e4f6c5708ca08b6eea7a35ef070f8fe662fcaf2` (iMac #1160). **review-pass**

Server exec `server-mvtv9hwx-0jpcu`. The delta from `107c8d60` is 2 commits:
- `370c6739`: iMac docs and evidence only;
- `6e4f6c57`: the fix.

The only product file that changes is `rora-frontend/ios/App/App/PrivacyInfo.xcprivacy` (`git diff --stat 107c8d60 6e4f6c57 -- rora-frontend backend-logic shared rora-admin-portal infra`: 1 file).

| §2 item | Change at `6e4f6c57` | Result |
|---|---|---|
| 2.1 SearchHistory | `NSPrivacyCollectedDataTypeSearchHistory`: linked `true`, tracking `false`, purposes AppFunctionality and ProductPersonalization. The comment names the persona link, recent searches, taste profiles and the learning-consent gate. | **Pass**: matches the server facts cited in §2.1. |
| 2.2 ProductInteraction | Purposes are now Analytics, AppFunctionality and ProductPersonalization. The comment now says interaction data drives taste profiles and recommendations and is never used for advertising. | **Pass**: matches §2.2. |

**Whole-manifest parse** (`plistlib` on the file at `6e4f6c57`):
- 14 collected types, every one linked and none tracking;
- `NSPrivacyTracking=false`, no tracking domains;
- the other 12 entries and their purposes are unchanged.

The iMac's unsigned archive evidence (`evidence/native-r2-701/archive-verification.json`, attributed to them) reports a 14-type bundled aggregate and App and extension `UIDeviceFamily=[1]`.

**Carried from §1, unchanged:** 700 (iPhone only), the native half of 703 (the Sign in with Apple entitlement on the App target only), the four 701 additions, and the territory and bindings checks (no iOS file is bound; `activationAllowed=false`).

**PS-PRIV-IOS-701 is fixed-unverified** on source plus the iMac's local archive. These are still open:
- the signed build;
- the App Store Connect answers at Round 3;
- the later reconciliation items in §3 (CoarseLocation if G-1 stores the visitor country; crash and performance data with the 034 error tracker).

The O-15 note in §3 stands for the next signed build.
