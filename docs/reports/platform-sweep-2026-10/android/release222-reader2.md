# Release 2.2.2 Reader stage .2 incorporation

Task: android-incorporate-server, execution android-mvyk6xx5-c5tki. Input #1721, message 2b671991-1212-467e-be45-458e9cb92367. Source/fixture evidence only. No install, production action, migration application or user email.

## Result

Fetched and incorporated exact server source `3a0ffaad2f5df0b82ad53ea7aca84083d0c91b9d` once. This includes the 729/730 corrections and #1717's bindings fold. The input release manifest and server report matched their supplied SHA-256 hashes. Earlier 728 acceptance and unchanged client work carry; Android does not substitute for the iMac's server review.

The client implements the Reader `.2` response discriminator, preserves a picked file quietly when staging is rolled back or unavailable, and retains ordinary save failure/recovery behavior. All focused checks and lint pass. The guarded ordinary build stops at exactly ONE newly necessary legal hash: `readerWorkFileStage.js` changed its discriminator from `.1` to `.2`. Final client-source and green exact-head CI remain pending that server-owned fold. This is a concrete contract request, not a final client-source or a claim of release readiness.

## Narrow delta from 02be939b

- `readerWorkFileStage.js`: one-line version change to `reader-work-file-stage-2026-11-01.2`. The server actually returns `.2` in `verseResourceService.js`; retaining `.1` would reject every successful status/stage answer. No authority, replay, discard or byte-identity rule changed.
- `useReaderRuntime.js`: a transient pick-time error, including a missing or fenced stage route, keeps the selected local File, stage identity and prose without a visible check/error marker. A definite typed refusal still marks only that file. An explicit Publish that cannot read/stage the file reports an ordinary save failure and keeps the draft. It never interprets HTTP 404 as the contract's proven `absent` state.
- Tests use the incorporated server contract for successful wire responses, exercise the real Reader callbacks, and verify the ordinary author completion for `review.reason = awaiting_attached_file`.

Rollback fallback means retaining the local selection and retrying status on the next explicit Save. It does **not** mean uploading through generic Resource Core or post media. The server's rollback contract explicitly says to keep the local file and add it again later. A restored endpoint can recover the same private stage without another upload; a read failure cannot authorize a resend. A page reload still requires reselecting the same bytes when the File itself is no longer present, as previously documented.

## Carried cumulative behavior

Review base is `9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`; `75d567ee`, `57bb2008` and `02be939b` carry. Scope remains 065, #286, 066 posts/native rooms/Reader, Look Into presend, R221-A2 and existing room retry guarantees.

Reader creates contain only multipart `meta`, `contentFamily: text_only` and resource references. They cannot combine post-media bytes with a pending Reader file. A pending Reader file is accepted as a normal author post; no review notice, Done step or scan state appears. The server's author-only hold, verdict-triggered release/removal and rollback byte preservation are server-owned. The actual Reader callback now has an explicit `awaiting_attached_file` fixture. Pending edits still wait using ordinary Saving, then retry the same version/key/payload only after a clear status. Unknown PATCH outcomes still never retry automatically.

MAIN UI TOUCHED: no new Main visual change in this delta. The cumulative approved Main changes remain pick-time staging, normal post completion, author-held profile links and deleted focus/preview recovery. Skills used: none; terminal source/fixture checks only.

## Verification

Node 22.23.4 / npm 10.9.9. The isolated snapshot retains the prior verified `npm ci` dependency trees; both exact lockfiles are unchanged:

- Frontend: `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.
- Backend: `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`.

Updated server files and client overlays were compared with the tested snapshot. Evidence is in `evidence/release222-reader2/`.

| Proof | Result |
| --- | --- |
| Reader/composer/author-post/delete focused suites | 117/117 |
| Platform, Main contracts and Reader wider suites | 861/861 |
| Pipeline Phase 4 | 63/63 |
| CP05 recovery | 23/23 |
| Command Panel Phase 6 | 39/39 |
| Frontend lint | 0 errors, 114 inherited warnings |
| Reader suites after restoring negative controls | 32/32 |
| Guarded ordinary build, check_go allowed | Operations 18/18; freeze 9813/9813; legal guard stops at the one Reader hash |

Negative controls ran only in the isolated snapshot and were restored byte for byte: returning to the old `.1` discriminator, showing pick-time transport errors, and exposing `awaiting_attached_file` as an error all failed assertions. No ReferenceError or missing-module failure counted as proof. The prior five replay/byte/discard/edit mutations from `release222-reader.md` carry unchanged.

## Binding request and remaining gates

351 of 352 bindings match. `activationAllowed` remains false. The requested existing binding is:

- Path: `rora-frontend/src/blocks/features/reader/readerWorkFileStage.js`.
- Current: `13fbec63d7b433b45c29badf7e9faabc126c3e02b7dd333d2c7a40c3057f8076`.
- Required: `66f2bbae3d0b3c6e9e3d3928760b0e54b65c01c8d434583bc16f4c232313a0e2`.

The cumulative `legal-binding-request.json` records this one mismatch; all previous entries now match. BOUND FILES FINAL: yes. The server should fold this one hash without changing client files, then Android incorporates that fold, runs the ordinary build and exact-head CI, and publishes ONE final cumulative client-source. No guard was bypassed or relaxed. No successful build/artifact claim is made here. CI on this checkpoint is recorded in the handoff; green exact-head CI is a final-source gate after the fold.

Source/fixture: 066/912 and PS-3.26 advanced; status remains in_progress. Physical Look Into pick/send/reversal and both-phone parity remain release checks. The A16 stays on R2.2.1, account 30; all previous social cleanup carries. The twelve inherited untracked entries remain intact.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release222-reader2.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release222-reader2/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
