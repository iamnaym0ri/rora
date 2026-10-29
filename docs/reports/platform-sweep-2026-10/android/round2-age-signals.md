# Round 2: store age signals and push timezone

PLATFORM-SWEEP r2, `android-incorporate-server`, execution `android-mvtyx84m-emqih`. Source and isolated fixture proof only. Base: `c3ef9c963c48218e79828e3c4da23612826e4968` (client-work #1213). This report belongs to its containing client-work commit.

## Scope and disposition

The authorized server commits are merged: `65d3093d641aa268ab91f2d24ea5395cd7b51c93` at merge `16b450b3ec1fd03f90835055effc7bb612e11447`, then `d188eea6` at merge `e7cb81ee66214c43551a741c2071b228f06df63e`. All three supplied #1201 artifact hashes match. The full second source SHA and hashes are in [verification.json](evidence/round2-age-signals/verification.json). Server contracts are fixtures, not deployed behavior. Imported server migrations 07/08/09 remain release-grant work; Android neither authored nor applied a migration.

| Register | Result | Proposed state |
|---|---|---|
| PS-STORE-ANDROID-405 / PS-AGE-API-031 (16-1) | Android Play 0.0.4 bridge plus shared sign-up and authenticated launch delivery implemented and tested | 405 stays open/partial; 031 remains server-owned and open |
| PS-AGE-API-903 | Shared push registration sends fresh device IANA timezone, including explicit unknown; changed zone bypasses registration cooldown | Client portion implemented; canonical row remains open pending server correction and device proof |
| PS-AGE-API-031 (16-2/16-3) | Published lowest-age and revoked-consent cases preserved through the wire normalizer and exercised against the actual server contract | Fixture proof only; no independent server pass or live revocation claim |

PS-3.08, PS-3.13 and PS-3.14 remain in_progress. Android's 23 findings retain 9 open / 12 fixed-unverified / 1 verified / 1 deferred. No new finding or duplicate server ID. Existing states outside this delta carry.

## Android bridge

`RoraAgeSignalsPlugin.read()` returns `{ signal }` using `age-signal-2026-10-29.2`. It is registered in MainActivity and accepts calls only from the bundled `https://localhost` document. It requests access with the Activity, then reads the signal only for SHARED. The published NOT_SHARED and VERIFICATION_REQUIRED outcomes remain distinct. Only one native read runs at once; an Activity foreground caused by the store UI cannot start a second read. Pending calls are retired when the plugin is destroyed.

`PlayAgeSignalMapping` preserves inclusive bounds, tier/provenance, significant-change status/date and installId. Empty bounds stay unknown. It never infers consent from SHARED, a provenance tier or a significant-change approval. Store/API/install unavailability is distinct from a transient error. Provider exceptions and raw responses are neither exposed nor logged. installId is sent only for the server's revocation correlation, with no client persistence or analytics use. UTC formatting supports this project's API24 minimum without adding a Java-time desugaring dependency.

Dependency pinned: `com.google.android.play:age-signals:0.0.4`. The artifact downloaded from [Google Maven](https://dl.google.com/dl/android/maven2/com/google/android/play/age-signals/0.0.4/age-signals-0.0.4.aar) has SHA256 `0f47c1dcef35feb637d879cd7fffff555a19398b850b2cc9814f61f54876e989`. It contains no native `.so` files; its consent wrapper Activity is not exported and its minimum SDK is 23. Native compilation resolves the pinned SDK. This is not final AAB inspection or a new 16KB claim.

API facts were checked against the [0.0.4 setup](https://developer.android.com/google/play/age-signals/use-age-signals-api), [request flow](https://developer.android.com/google/play/age-signals/request-age-signals), [response meanings](https://developer.android.com/google/play/age-signals/understand-age-signals-responses) and [error codes](https://developer.android.com/google/play/age-signals/reference/com/google/android/play/agesignals/model/AgeSignalsErrorCode). One [reference page](https://developer.android.com/google/play/age-signals/reference/com/google/android/play/agesignals/AgeSignalsResult) still describes older methods. `javap` on the actual 0.0.4 classes confirmed the methods used here, including the access-request builder, ageRangeSource and significantChangeStatus. The implementation does not use the obsolete userStatus mapping.

## Shared client and iOS seam

- Register and OAuth completion await the native result and add optional `ageSignal` to their existing request. Web sends no store signal. A changed auth boundary cancels completion before submission. Existing birthday, legal acceptance, idempotency and draft behavior stays in the same flow.
- Authenticated launch posts the **bare signal object** to `/rora/main/account/age-signal`; it is not wrapped in an `ageSignal` property. The accepted report is coalesced once per document/auth generation. A new cold launch or authenticated generation reads again. Foreground retries a failed delivery with the same in-memory signal and timestamp; it does not loop or reopen the native prompt on every resume.
- A boundary invalidates pending reads, aborts pending POSTs and discards late results. Successful reporting, or the documented eligibility refusal, refreshes `/me` through existing account gating without clearing drafts. No response from this bridge sets a local adult/minor decision or overrides server restrictions.
- The normalizer keeps only published wire fields. Malformed responses become a generic error with no inferred age. There is no persisted native signal, raw provider diagnostic or client-side correlation cache.

**iMac integration contract:** register a Capacitor plugin named `RoraAgeSignals` with `read() -> { signal: <age-signal-2026-10-29.2> }`. The shared adapter accepts `platform: ios`, `source: apple_declared_age_range` and the published status/bounds/consent fields. No Android-only fields are sent for iOS. An absent plugin reports unavailable; that is not iOS implementation or proof. iMac owns the native API/entitlement and any provider-specific prompt handling. No iOS file was edited or merged in this turn.

## Quiet-hours dispatch input

`deviceTimeZone()` reads a fresh `Intl.DateTimeFormat` timezone and validates it as an IANA value. It requests no location permission and sends no coordinates. Push registrations include `timeZone`, with `null` for failed/unknown detection. An observed zone change, including valid-to-unknown, bypasses the existing registration cooldown even when the push token is unchanged. The recorded cooldown zone is the value actually submitted; a change during an outstanding POST remains eligible for the next foreground refresh. Existing session, credential and serialized-token-rotation protections carry.

Suppression remains server-owned under `minor-quiet-hours-2026-10-29.1`; the client does not calculate legal windows or schedule local delivery. Source #1209's failed timezone-persistence finding remains unresolved in this consumed snapshot. Real OS timezone changes, background delivery and iPhone parity still need emulator/device verification. No phone network/timezone or other setting was changed.

## Verification and build dependency

Evidence directory: [round2-age-signals](evidence/round2-age-signals/).

| Proof | Result |
|---|---|
| `node --test` on storeAgeSignalClient, storeAgeSignals.adapter, deviceTimeZone, pushReconciler and lifecycleRecovery | 49/49. Includes 10 published server cases, malformed/native-unavailable outcomes, actual adapter request bodies, account races, retry identity and timezone refresh |
| `gradlew :app:testDebugUnitTest --tests com.rorasocial.trial.PlayAgeSignalMappingTest` | Native debug compilation and 5/5 JUnit tests pass against real SDK classes with synthetic inputs |
| Focused ESLint on all changed JS/JSX/test files | 0 errors / 0 warnings |
| Ordinary frontend build immediately after both server merges | Passed; consumes the #1199 freeze refresh |
| Ordinary frontend build after this client delta | Command Panel freeze 9813/9813 passes; Vite correctly refuses **only** Register and RegisterComplete legal source mismatches |
| Diff/guard/preservation checks | Three Vercel deployment guards false; activationAllowed=false; original 12 untracked entries retained; social ledger hash unchanged |

The first contract test run could not resolve backend-local zod. The final test loader bundles the actual server contract with frontend test dependencies, without editing the backend or installing its dependencies. All tests use synthetic data, no real minor account or store request. Native compilation is not a packaged APK, install or physical flow pass. The baseline web build predates this delta and cannot certify the final bundle.

**Server binding refresh request** (full old/new hashes also in [legal-binding-request.json](evidence/round2-age-signals/legal-binding-request.json)):

| File | Required SHA256 |
|---|---|
| `rora-frontend/src/pages/Register.jsx` | `f676116c6e4f6000f1f06af90c752b3b2b2edb9ff8389172f60480f0ddc36364` |
| `rora-frontend/src/pages/RegisterComplete.jsx` | `2b4e99bcd41466bb44e6c4b2ce51ca6153937fdbfcad2fb196dbadef63870663` |

Server owns `shared/legal` bindings. No integrity guard or activation requirement was bypassed. An install/physical pass therefore remains a subsequent step after the binding refresh and a successful ordinary build.

## Remaining work and release entries

1. Consume server #1209 corrections after review: sticky protective state/order, installation associations, signup signal durability and failed timezone refresh. This client does not fix or certify server internals.
2. Server refreshes the two bound hashes above. iMac implements/checks the native interface above. Then build and perform a fresh, locked A16 preservation/install/flow pass and independent iPhone parity. Real store sandbox/access evidence remains pending owner Round3 registration; never create a store record or a real minor account.
3. 16-4 significant-change notices remain part of the joint release checklist. This turn does not notify a store. Record the SDK and transmitted age/correlation fields in the final Data safety/App Privacy review; no console answers or provider/legal facts are inferred here. There are no new production environment variables in this delta.
4. Continue 901/902/905/409 screens against published contracts and remaining 011/717 work. 904 still requires the coordinator's in-force determination. 400 remains open/partial until server share-script wiring and configured-origin checks land. No round-one live or benign-upload receipt was supplied in this task.

**MAIN UI TOUCHED:** approved sign-up/OAuth completion now invokes the native age-access flow and includes its result; authenticated native launch reports the signal and refreshes existing eligibility gating. Quiet-hours timezone transport adds no control or visual redesign.

**SWEEP-SOCIAL ledger delta:** zero. No phone access, install, production action or owner-account mutation. **Skills used:** none this turn; official SDK docs/artifact inspection, Node, Gradle/JUnit and ESLint. No browser/device automation, design skill or subagent used. Context: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-age-signals.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-age-signals/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/findings.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
