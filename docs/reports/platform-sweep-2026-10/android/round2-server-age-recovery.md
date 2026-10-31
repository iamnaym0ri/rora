# Round 2: server incorporation and held age-report recovery

Task `android-incorporate-server`, execution `android-mvu7dycp-rrgkz.a1`, causation #1240 / `7006cf39-1cc9-46e1-b961-309e668cd3e0`. This report belongs to its containing merge commit on `android/platform-sweep`.

## Source and disposition

- Client base: `32f7c44b64dbbe3ae4a74b53d8b2b559ac2ed604`, published as client-work #1259. Its update-screen work was complete at the start of this turn.
- Exact fetched and incorporated server source: `35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5` (#1240). Merge base: `d188eea64a86579f9a630afb627e3c4c5961de1f`. The merge was clean. Server-owned backend, portal, contracts and legal files equal that source; Android authored no changes in those territories and no migrations.
- This is **client-work**, with source and fixture proof. It is not a release, independent review, physical phone observation, store sandbox result or owner acceptance.
- #1258 changed the review status of #1240 to **changes-required**. The accepted 031 signup/importer subsets carry, but 903 registration ordering and 717 upload-status/cleanup semantics remain server corrections. This client does not try to repair server internals or infer corrected production behavior.

| ID | This turn | Proposed state |
|---|---|---|
| PS-STORE-ANDROID-405; canonical PS-AGE-API-031 | Held signup recovery, native lifecycle ownership and bounded reporting corrected against the exact server contract | Android source facet implemented; global finding stays **open** pending review, native/store and combined-release proof |
| PS-AGE-API-903 | False timezone acknowledgement retained as failed **or superseded**, without revoking successful push enrollment | Client acknowledgement facet implemented; global finding stays **open** because server ordering still needs correction |
| PS-AGE-API-902, PS-GEO-API-905, PS-AGE-LEGAL-901 | Existing birthday-lock and signup gate behaviors regression-tested | Carry existing source dispositions; no new closure |
| PS-COMPAT-ANDROID-409 / R-022 | Auth integration regression-tested against the full-app update screen | Carry **fixed-unverified** from #1259 |

Criteria remain the findings' pins: Play policy 2026-10-28; Age Signals SDK 0.0.4 and `age-signal-2026-10-29.2`; `minor-quiet-hours-2026-10-29.1`; owner Phase 3 decisions of 29 October. No new legal interpretation is made here.

## Implemented behavior

The email and OAuth complete-profile consumers retain `ageSignalPending` only from the successful response they already accept. For the exact held **201**, the adapter retains the normalized signup age signal in memory for the established account. The removed **503 accountCreated** shape does not establish an account, and a pending age report never resubmits account creation.

The pending-account view uses the existing birthday gate with age-confirmation copy, a bounded retry and the existing support route. It exposes no birthday editor. The retry sends the same signal and refreshes `/me`; once the POST is accepted, a failed `/me` refresh retries that read without posting the signal again. Session changes retire reads, requests and retained signals. No signal, provider receipt or new age fact is persisted by this change.

Age lifecycle ownership moved from `NativePlatformBridge` into an Auth-owned hook. The bridge is below Auth's suspended route tree, so it cannot recover a held account by itself. The new hook runs once the account and legal consent are established, and on foreground. Its reporter remains single-flight. A known pending signup uses its original signal; a new document with only the server's durable eligibility/birthday flags reads the native bridge afresh. Existing legal acceptance must complete before this protected endpoint runs. The legal gate is therefore reachable for restricted accounts, including a cold account whose `/me` does not contain the transient `ageSignalPending` field. Ordinary missing-birthday behavior, support navigation and server authority remain intact.

Push reconciliation now returns the exact boolean `timeZoneRecorded`, or `null` for an older response without that field. `false` does not imply that enrollment failed, nor that the zone was stored. The attachment and protocol-2 display credential remain valid. Same-token attempts retain the existing foreground cooldown; a zone change bypasses it. No retry loop or local quiet-hours scheduling was added. Server-side quiet-hours enforcement and the #1258 ordering correction remain required.

**MAIN UI TOUCHED:** owner-approved pending store-age confirmation/retry in the existing birthday gate; signup response handling; legal-before-age recovery ordering and Auth/native lifecycle ownership. Existing global connection notices still own their failures and Close behavior. No unrelated Main layout, style or control was changed.

## Verification

Proof is **C source / I synthetic fixture** only. All identities are synthetic; no real minor account, age signal or production mutation was used.

- `node --test src/platform/storeAgeSignalClient.test.mjs src/platform/storeAgeSignals.adapter.test.mjs src/platform/pushReconciler.test.mjs`: **52 passed, 0 failed**. Covers server fixture cases, retained signup identity, removed 503 outcome, late response retirement, account changes, successful POST/failed refresh, unknown/false/true zone acknowledgement, cooldown/travel and notification credentials.
- Actual Auth + lifecycle hook + adapter + reporter + birthday gate, with mocked server/native seams: **22 browser assertions**. Legal-before-age recovery, one report, no new signup prompt, exact retry payload, support/Back, failed refresh, no accepted-report resend, foreground recovery and single listener.
- Actual email/OAuth/signup/login components: **79 browser assertions**, including eight new held-201/removed-503 checks plus the prior country/state regressions.
- Actual birthday/settings/contact components: **54 browser assertions**, unchanged regression driver.
- Actual full-app update gate/Auth/Axios: **38 browser assertions**, unchanged regression driver, process-local bundled Android profile 1.0.0+2.
- **193 browser assertions total**, final runs with **0 external and 0 real API requests**. All real network destinations and API paths were blocked. The age fixture initially attempted CSRF retrieval; the route blocker prevented it, and a synthetic CSRF meta value corrected the fixture. The initial retry selector also found the existing connection modal; the driver now explicitly closes that modal before retrying the age gate. These were fixture corrections, not product success claims.
- Focused ESLint: **0 errors, 0 warnings**. `git diff --check` passed.
- `check_go(android-build)` allowed the local fixture serves. The fixture config is serve-only, rejects build commands, and is never imported by the product. Owned browser `sweep-age-rrgkz` and Vite on 127.0.0.1:4227 were closed.

Raw browser results, screenshot, source hashes and reproducible verifier: `evidence/round2-server-age-recovery/`. The normal product artifact was not built or installed. A direct read of `assertLegalArtifactIntegrity()` correctly rejects the nine source-binding mismatches listed in the request; the guard was not bypassed.

## Remaining work and release constraints

`evidence/round2-server-age-recovery/legal-binding-request.json` supersedes the earlier hashes for files changed here. Nine current local bindings differ; six require a newer value than the context-only server-work `454708c580a11997e367e5252ae15768ba9b5dcd`: Auth, Axios, main, Register, RegisterComplete and BirthdayCompletion. The other three are already satisfied at that newer server-work. Only exact #1240 was merged. Server owns the refresh; `activationAllowed=false` and all three Vercel deploy guards remain false. No new production environment variable is required by this increment.

Next independent client chunk: consume the held-text contract for 011, then continue the remaining integration before an ordinary artifact and cumulative phone pass. Server must finish #1258 D/903 and U/717 and publish corrected reviewed source. The iMac must prove its age bridge and client parity. Pending/cold age recovery needs native foreground/prompt/Back evidence on both phones; existing 409 physical evidence remains outstanding. Do not change live floors or use accounts 28/30 to test age restrictions. Apple provider proof awaits O-15; store sandbox/registration remain owner actions in Round 3.

Release 1 verification #1254 is carried as context: exact R `662e3cf2f48468b657189c424bf9c95a12ab5f41`, both phone uploads/cleanup reconciled and prod-pin confirmed by server. No repeat upload or cleanup. The original 717 iPhone draft cleanup remains the iMac's task; #1258 accepted the old server residue read but not the general receipt semantics.

**SWEEP-SOCIAL ledger delta: zero.** Ledger bytes unchanged from the client base. No phone, installation, account, network setting or production operation this turn. Last Android preservation remains #1243; no new physical claim. All original 12 untracked entries remain. No accepted risk or global finding is closed by this merge.

**Skills used:** `playwright` for isolated browser automation; no phone or design skill used this turn. Context: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing publication commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-server-age-recovery.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-server-age-recovery/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
