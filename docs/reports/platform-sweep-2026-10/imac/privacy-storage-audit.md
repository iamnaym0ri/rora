# Privacy mapping, recovery storage and archive validation

PLATFORM-SWEEP Phase 1; `imac-audit-continue`, execution
`imac-mvsurvhg-pmoo3`. Criteria: Apple privacy/App Review 5.1.1 pinned
2026-10-28; MASVS v2.1.0, STORAGE and PRIVACY. This is a source/fixture
checkpoint, not a phone pass, distribution validation or release approval.

Client pin `ccee4b3f49c8df3767257d44e2a45bd81913d373` is the previously
verified installed source. Backend source pin
`76f721a63c5261de555501afd6469f12a494b2bb` is the batch's live baseline,
not a fresh production observation. `evidence/privacy/source-provenance.json`
records 23 source hashes, including 17 exact local snapshot matches. The
prior 152/152 installed asset observation carries; no device was accessed here.

## Collection mapping and PS-PRIV-IOS-701

The existing archive still has three manifests, nine aggregate collection
categories and FileTimestamp/C617.1. Its executable hash still matches the
earlier archive receipt. No app or manifest was changed. See
`evidence/privacy/archive-privacy.json` for the parsed declarations.

Apple's categories distinguish messages, social graphs, support and diagnostics.
Optional support disclosure requires all exemption conditions, including a
prominent account name in the submission form. WebView collection is in scope.
These rules inform the mappings below; the evidence of Rora's behaviour comes
from its pinned code. [Apple App Privacy details](https://developer.apple.com/app-store/app-privacy-details/).
Official pages were consulted on29 October UTC against the batch's28 October
criterion pin; this is not an independently archived28 October policy snapshot.

| Data in Rora | Current declaration / draft mapping | Evidence and limit |
|---|---|---|
| Account email, name, account identity | EmailAddress, Name, UserID present; linked, app functionality | Registration `src/pages/Register.jsx:490`; existing account/session inventory. Final OAuth provider fields need the server's inventory. |
| Push installation and binding | DeviceID present; linked, app functionality | Native notification storage and push binding inventory in security-audit.md. No APNs token or credential value inspected. |
| Posts, comments, profile text and uploaded media | OtherUserContent and PhotosorVideos present; linked, app functionality | Existing native/media and core-flow inventory. No new upload or moderation test. |
| Persistent private conversations | EmailsOrTextMessages **absent** | `MessagesSection.jsx:555,928`; prior native send337 and read receipt establish persistence. OtherUserContent alone does not describe this distinct category. |
| Account connections | Contacts **absent** | Backend `socialModel.js:74,85,93` persists/reads the friends graph; called by `socialService.js:317` and `inboxService.js:1636`. This concerns Rora's graph, not phone address-book access. |
| Bug reports and feedback | CustomerSupport **absent** | `SettingsSupportSection.jsx:64,89` posts form content. `moderationController.js:110` binds the authenticated account; `bugReportService.js:73` and feedback service retain submissions. Source evidence, no report submitted here. |
| Technical context attached to bug reports | OtherDiagnosticData **absent** | `supportConfig.js:340` captures bounded route, viewport, browser/platform, language, time zone and offline state. Controller stores this as attachments.client with reporter identity. These are retained technical diagnostics; not an inference from the mere existence of a logging library. |
| Product activity | ProductInteraction present for functionality and analytics | Existing declaration carried; precise analytics/retention and any personalization purposes need the server inventory. No inference of a third-party analytics SDK. |
| Birthday | OtherDataTypes present | `Register.jsx:682` sends birthDate. Current purpose is age registration/functionality. Store age-signal data is a later D3 change. |
| Audio/call media | AudioData present | Existing conservative declaration carried. Provider retention is UNKNOWN (owner supplies); no call/video test and no claim that real-time transport alone establishes retained collection. |
| Search queries | Decision still open | `MainShell.jsx:105,766` stores recents locally; `:1390` filters joined/owned lists locally. Library and user search send q (`:1408,1478`). Backend/provider query retention must be reconciled before answering Search History. |

PS-PRIV-IOS-701 remains **open P1** and now covers the complete demonstrated
category mismatch, rather than adding duplicate findings for each category.
Proposed additions are linked to the user for app functionality, with final
purposes checked against the server's use inventory. The Settings support forms
and their MainSurfaceModal wrapper do not display the submitting account name.
Therefore this code does not establish Apple's optional-support exemption.
The guided support panel does show a diagnostic summary; do not generalize the
Settings observation into a claim that every support path hides context.

The App Store Connect labels themselves are **UNKNOWN (owner supplies)**.
This report proves omissions in the bundled declaration and supplies draft
form mappings; it does not claim the submitted listing has these omissions.
Phase 3 changes must update the iOS manifest, relevant legal bindings and final
forms together, then inspect the rebuilt archive. Single-writer ownership stays
unchanged. No ordinary fix was made ahead of triage.

Other form rows remain bounded by evidence: this native graph has no HealthKit,
fitness, contacts import, advertising or payment SDK. That does not prove the
absence of server collection, external services or every optional user field.
IP use, query retention, external-browser behaviour and provider retention
require server/owner reconciliation before blanket negative answers. Do not
map a time zone or browser-family diagnostic automatically to precise location
or a device identifier.

Tracking=false remains consistent with the inspected native inventory. Server
safety processing does not establish advertising tracking by itself. Future
Arachnid disclosures belong to the verified L1 release; PhotoDNA approval/slot
is not evidence of active processing. Vision, APNs, OAuth, media storage and
call-provider facts must match the final server/legal inventory. No policy or
store form was activated or submitted.

## Recovery and native storage boundaries

Source: `src/platform/recoveryStore.js:3,11,20,27,36` uses a JSON working
journal in localStorage, account-scoped getters and a seven-day draft expiry.
Action/mutation rows are exempt from that expiry. The default bounds are 50
rows and 768 KiB measured as string length times two; pending work is protected
from ordinary eviction. This is intentional persistence of user-authored text
and recovery metadata, not an encrypted app-level store.

`durableRecoveryStorage.js:24,34,50,76,87` maintains the raw journal in IndexedDB,
imports legacy data only after a successful commit, requests strict transaction
durability and returns failure when persistence cannot be acknowledged. These
are **source** facts. The new fixtures do not emulate iOS power loss or certify
WebKit's actual disk protection. Prior installed working/durable journal hashes
matched; no journal values were read again in this turn.

The existing native notification Keychain uses
AfterFirstUnlockThisDeviceOnly and account/generation boundaries (prior source
and signed-group evidence carried). No app-defined WebKit backup exclusion or
NSFileProtection policy was found in the inspected native code. The transitive
filesystem plugin's explicit Library/NoCloud option is not proof that WebKit's
journal uses it. Backup extraction, locked-device access and runtime log capture
remain untested; no data-exposure finding is asserted from that absence alone.

The earlier DispatchTime/required-reason question remains bounded: the binary
uses DispatchTime; direct systemUptime/mach_absolute_time imports were absent.
Apple's required-reason documentation does not establish the inferred wrapper
case in this evidence. Do not report a confirmed rejection without a precise
rule or actual validation result. [Required-reason API guidance](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api).

## Local fixture result

Ran the existing pinned `src/platform/recovery.test.mjs` in an isolated source
snapshot with Node22.23.3: **10/10 pass**, no production/device traffic. It covers
draft reload/expiry/account separation/quota, checkpoint cancellation, uncertain
send recovery, identical retry payload/operation identity, refusal handling and
mocked call lifetime/Channel Hub deadlines. No real call, send or recovery replay
occurred. Command/result are in `evidence/privacy/fixture-receipt.json`; raw TAP is in
`evidence/privacy/recovery-tests.tap`.

Two initial test launches failed before test loading because the deliberately
minimal snapshot omitted attachmentTypes and sendRetryContract. Both unchanged
dependencies were copied from the same commit; the successful run has no product
patch or test changes. The first harness failure is retained separately and is
not counted as a product failure. These fixtures cover recovery logic, not a
real IndexedDB durability/backup test. Prior 35/35 security fixtures carry.

## Xcode validation result and remaining owner step

Following an allowed `check_go(ios-build)`, the existing Xcode26.3 archive was
passed to `xcodebuild -exportArchive` with method=validation,
destination=export, automatic signing on the archive's team, build-number
management disabled and uploadSymbols=false. Xcode stopped with exit70 during
option validation: destination must be upload for this method. The agent stopped
without retrying upload. No distribution certificate/profile was selected, no
export produced, and no app or symbol upload was requested. This is **not** an
App Store rejection or evidence of a signing/account defect.

Sanitized result/options/timestamps: `evidence/privacy/validation-attempt.json`.
The archive executable is unchanged:
`4dc547540a7f64609ef3ed9680e7c83a1362148f869084d8ee4dc201dd7561e9`.
The owner-supplied app-record/team fact is resolved. Organizer Validate App
remains outstanding; earlier macOS Accessibility=false/System Events timeout
prevents the existing automation route. No account permissions were changed.

Owner: open
`/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-audit/Rora-audit-ccee4b3f.xcarchive`
in Organizer, choose **Validate App**, use the authorized automatic distribution
signing if requested, and record result, certificate and profile. Never Upload.
Then `admin retry imac imac-mvsurvhg-pmoo3`. Agent validation can resume instead
once macOS Accessibility access is available. Do not repeat the unchanged CLI
attempt. PS-1.14 remains in_progress.

## Turn boundary

PS-1.12 and PS-1.14 progressed; neither is verified. Register count unchanged:
14 open (3P0/5P1/6P2). Phone and social ledger have zero new actions; message337
and report7b819c68… still await reciprocal report/portal completion and cleanup.
Server source01e3457f is a separate queued delta review; its claimed fixes do
not close709–713 here. MAIN UI TOUCHED: none. Skills used: none this turn;
local source/plist inspection, existing fixtures and Xcode CLI only.
