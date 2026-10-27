# CP-05 family round — Android, 26 October 2026

Increment 3: resources, media, Appearance, add-ons and lifecycle, with the two CP-04 iPhone corrections. This is a client round for independent review, not a release or owner acceptance.

## Exact composition

- Family review base: `3c2f91942895f242e59778b71b66d96ba0c0dd0d` (CP-04). The family implementation and earlier recovery evidence are in `cp05-family.md` and `cp05-recovery.md`.
- This turn starts at `890ddcbcc283468d3d3e4b2434a927aab1f5e429` and consumes exact fetched server `ca65adb0097007a05613f67f26c7d18d42aa09a6` (#921). Eight input artifact hashes match (`cp05-installed-evidence/s2-23-inputs.json`). S2-23 contracts and migration #5 are source, not deployed dependencies.
- Final product `54f37cf7c729852c2a9ba7bf402fdada4a810b52`; shared client tree `e3f87d826bcf133fe7b98a287a37cdc6cf80a64d`. Native fixture product was `9fe7be2d5d1e3688c6e84742566e4169717cb5e9`. The final product delta only persists text before opening an already-stored upload after its File is lost; two actual-handler tests cover durable success and local storage failure. Receipt code proves all other source text unchanged after normalizing this handler. Backend and shared contract trees remain equal to #921.
- Ordinary APK `s2-cp05-s223-final.apk`, SHA256 `26a74c0fe0a2979028fb1a62bc0eb982e62c002797d9558790da1d6215270622`.

## S2-23 fixes and evidence

| Finding | Change | Evidence / proposed state |
|---|---|---|
| CP05-RESOPS-CLIENT-01 | Both committed/held admission 503 codes keep the same operation, payload and File. Status is checked before explicit retry. Unknown 5xx outcomes retain the journal and never claim “Not saved.” | Source-fixed; 20 new boundary tests, real-controller fixtures, browser/native held upload. |
| CP05-RESOPS-CLIENT-02 | Admission queued means Being checked; not_queued offers a same-key retry. Lost bytes offer the existing stored upload for removal, not a new upload. Decided/withdrawn do not requeue. Unknown admission cannot confirm success. | Source-fixed; queued/not_queued/decided/withdrawn tests; native picker and same-key recovery. |
| CP05-RESOPS-CLIENT-03 | Settlement passes outcome, links (including null), and changedScopes. A missing placement is named; unknown placement says it could not be confirmed. | Source-fixed; partial/unknown tests, browser cases and native partial receipt. |
| CP05-RESOPS-CLIENT-04 | A 403 read never resends. It durably saves the text before releasing the operation as refused_permission and refreshing the library. A failed local draft write keeps the operation. A 404 refreshes but never authorizes resend. | Source-fixed; actual callback tests, browser reload/draft and native refusal. |
| CP04-IOS-01 | Settled role refusal is beside the action and revealed without moving focus; draft and revision remain. | Prior source/browser proof carries; this round supplies A16 evidence. iMac recheck requested. |
| CP04-IOS-02 | Finalized report Remove/Restore has no unsupported note input; prior decision and note remain, action-only body unchanged. | Prior source/browser proof carries; this round supplies A16 evidence. iMac recheck requested. |

The durable draft hook gains an awaited `persist` result for this boundary; existing setter callers still behave as before. No new automatic recovery, authority expansion or API route is introduced. The per-setting table names every exposed setting, its declaration/capability/destination/request/authorization/persistence/fresh-read/receipt/Back links, and the precise installed evidence or remaining gap.

## Verification

- **I/C:** 123/123 focused CP-05/S2-23/CP-04/CP-v1 checks (20 new); draft consumers 11/11; Phase 6 39/39. ESLint: zero errors, two existing fixture fast-refresh warnings. Browser S2-23: 14 captures, zero page errors or horizontal overflow, repeated upload UUID/body equality, partial/unknown placement, denied-read no resend, retained text after reload.
- **Build:** relay go granted; normal mobile gate isolation17, operations18, freeze9813/9813, Vite, bundle guard (0 forbidden findings), Capacitor and Gradle all passed. Freeze-06 is consumed without regeneration or bypass.
- **D, supplied by #921:** resource integrity P12 PostgreSQL17 74/74 twice; HTTP recovery17/17; fixtures/readiness/recovery152/152. Earlier RI/PW/DU/service/pack/Reader proofs carry by source equality and are attributed in the table. No production DB access, migration, environment change or deploy.
- **Baselines:** legal checker retains four inherited prerequisite/selection/evidence issues; activationAllowed=false. Previously documented execution/Phase4/interpretation/resource assertion failures are not renamed PASS. This turn does not rerun unchanged broad suites.
- **Raw failures retained** (trailing whitespace normalized only): one test regex encoding error (120/121; corrected, 121/121); browser locator/timing failures followed by the recorded complete pass. First fixture bundle rejected top-level await. Native fixture then exposed missing keyboard target, CSS chunk-order override, and missing picker host styles. These were fixture-only repairs. Earlier successful product actions carry by exact product tree equality; failed attempts are not physical passes. A transient ADB no-pid/forward refusal was resolved under this turn's lock with a fresh screen read.

## Device scope and remaining limits

All business actions used synthetic accounts 999072/999071 on `https://b6-reader-fixture.local`, an in-memory request adapter and self-only CSP. The ordinary account 30 is on the separate `https://localhost` origin. Native touches, keyboard input, picker selection, swipes, Back, state reads and captures are in `cp05-installed-evidence/a16-actions.jsonl`. The synthetic PNG exists only for this picker proof. The earlier screenshot containing the keyboard clipboard is kept locally and excluded from published evidence.

The ordinary final APK was upgraded in place at 17:05:31 laptop time. Account 30, its session and push cookies, all 16 local-storage hashes, empty durable journal (0 drafts / 0 actions), original profile route and signing are preserved. Only XSRF rotated. APK config is localhost and CP04/CP05 fixture markers are absent; installed SHA matches the named artifact. The final read-only smoke opens/closes the profile menu with hardware Back. Lock and forward are released, keyboard hidden. The synthetic download was removed; no owner file or account was touched.

The native log records 145 input events, including failed harness attempts, and 13 passing captures. This is not 145 passing test cases:

| Native fixture journey | Concrete result |
|---|---|
| Text resource | Create with UUID; title edit; shared-shelf attach; Archive; Restore; Remove; exact fixture reads and no remaining pending operation. Save was reached with the native keyboard. |
| Held upload | Android document picker selected only the synthetic PNG. First 503 says stored/held; status says check not started; explicit retry uses the same key/body/File; queued result says Being checked. |
| Partial / refused recovery | Partial names the missing placement; 403 sends no second POST, releases as refused permission after draft persistence, and Continue reopens original title/body. The static partial-operation fixture references an item absent from its list adapter, so its detail says unavailable; no physical fresh-item-read pass is claimed there. |
| Role refusal | A16 400 refusal appears beside Save (top496/bottom664), preserves revision and HelperXYZ; refocusing and appending Q retains INPUT and sends no second PUT. 409 and CSS200 variants have browser evidence; physical iPhone recheck remains. |
| Final report action | Finalized Restore has no note input, sends only resolution_action, and preserves the prior decision/note. |

The final install receipt and proof table distinguish installed artifact availability from physically exercised paths. A fixture does not prove the live backend. Unobserved phone paths, broader tier/layout/custom-role inventory, Main integration, OS text scaling, CP-06/07 and CP-09 remain open. The iMac adapts this round and checks CP04-IOS-01/02 plus the S2-23 delta; the server checks contract truth and the proof table. Migration #5 and all other server prerequisites remain release-gated. Old unkeyed resource operations remain explicitly class N and cannot be retried safely using a local-only UUID.

Proposed register states (coordinator applies them): CP05-RECOVERY-CLIENT-01, CP05-RESOPS-CLIENT-01..04, CP04-IOS-01/02 and the family LG/UX fixes below are **source-fixed**. Scoped A16 observations support an **installed** evidence link, not whole-row completion, for LG-ALL-res-02/03/04/05/06/07/08 and UX-ALL-RCPT-01/UX-ALL-members-05/LG-ALL-members-03/04/05/LG-C-mod-03/05/UX-C-moderation-03/04. Family source proposals carry: LG-ALL-res-01..08/10/13, LG-S-res-12, LG-ALL-design-01..03, LG-ALL-SVC-01, LG-ALL-LIFE-01/02, LG-ALL-AUD-04, associated UX-ALL-resources-01..05/07, UX-ALL-design-01/UX-ALL-SVC-01, CP05-PACKS-COPY-01 and CP04-CAS-DRAFT-01/TABLE-01/FIX-ADAPTER-01. Reader RNOTES source-fixed; RFAV dependency adopted once. No canonical register or M/done pinboard states edited.

MAIN UI TOUCHED: none. VERSE DIRECTION: D1/D3/D4/D12 advanced through the existing Verse schemes, nested tasks/Back, field/save recovery and named confirmations; accepted shell and recipe layouts preserved. No new owner acceptance.

Skills-used: Impeccable `08d5b470` operate/distill/clarify/harden chose distinct stored, checking, partial, unknown and refused outcomes; layout/typeset/craft-floor kept outcomes beside actions and readable in Verse colours; adapt.native/android retained existing keyboard/scroll ownership. Vercel `063bee94` / rules `434b7f91` informed labelled explicit retry controls and focus preservation. Playwright supplies the 14 rendered S2-23 captures; rora-android-phone supplies native input and preservation receipts. Kit read as text only; no launcher, installation or hooks.

CONTEXT FILE: `C:/rw/main-b4/docs/batch6/agent-context/android.md` at the publication commit.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-round.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-setting-proof-table.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-installed-evidence/
