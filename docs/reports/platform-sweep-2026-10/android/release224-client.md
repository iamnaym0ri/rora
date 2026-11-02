# Release 2.2.4 client: bounded stage recovery (740)

Task `android-fix-release`, execution `android-mvzkarnj-zu1j0`; input #1817 (`1a953278-0347-49d5-970f-689d5149fea8`). Delta review base `f147a603bdddcc5e4b3a200181e975c6bc0e6abc`; starting docs HEAD `34dc9dd8c634aec57fbb275dd2cdeb8be90c76bd`. Four server evidence artifacts at `c354fd80d561ce265cf104e7157ca3253aa4fcfd` fetched and SHA-256 checked; see `evidence/release224-client/inputs.json`.

## Result and gates

PS-FUNC-IOS-740 (P1): shared client implementation and fault fixtures complete; proposed **fixed-unverified** only after source review. This is not a native-picker diagnosis or an installed/live pass. PS-3.26 remains in_progress. Server 732/070 changes and iMac native-picker reproduction remain their owners' work.

The ordinary build reaches the unchanged legal guard after operations 18/18 and freeze 9813/9813. It stops on five changed, server-owned bindings. The cumulative `legal-binding-request.json` asks the server to fold those final bytes and register the new transport module; `activationAllowed` stays false. No guard is weakened. No final client-source, green full build or exact-head green CI is claimed yet. After the fold, incorporate once, run the ordinary build and CI, then publish the cumulative client-source delta from f147a603.

## Implementation

- `stageTransport.js` bounds the caller independently of the adapter: 240-second absolute upload timeout, 120-second no-progress watchdog, and 30-second status/local-file-read bound. Increasing bytes reset inactivity only, never the absolute limit. A caller abort or a stalled adapter cannot leave the UI promise pending indefinitely.
- Every ambiguous upload fault performs a fresh bounded status read. Stored bytes continue through the existing contract/source/slot/expiry/owner validators. A typed absence permits a retry only when the original adapter has settled. An adapter that ignores abort remains fenced even after the UI promise terminates. A failed status read, in-flight state, foreign account, unknown response or malformed receipt never authorizes another upload.
- Pick-time attempts are persisted before sending bytes. Reopening or rerendering a draft reads status without resending. Explicit Retry/Publish/Send uses the same operation and exact bytes after a fresh absence read. Send queued while the failed pick is still running is not treated as a later retry. Removing the final file retires only unsubmitted upload bookkeeping; an uncertain Create keeps its publication fence.
- Covered shared stages: Main post, Aesthetic/recipe post, native Verse room (including replacement), Reader work file, Main DM and native Look Into. Reader `in_flight` is no longer treated as absence. Main image decode and file fingerprint promises are bounded too, covering a stall before any API upload exists.
- Composer recovery shows failure in place, retains the draft, and exposes explicit retry only after proven absence. Existing remove-file and discard/close controls remain available. The Main composer reports pick-time failure on every step; explicit Publish rechecks. Reader and rooms show the failure instead of swallowing it. No scanner/review state, automatic resend, new receipt semantics or endpoint is introduced.
- The shorter Axios multipart timeout is opt-in for this stage transport; unrelated multipart requests retain their established limit. Channel Hub's separate ordinal/receipt transport is unchanged; these fixtures do not certify that separate adapter.

R222-A4: no remaining product change found. The prior room seed cleanup behavior and its owner/target protections are retained and exercised in `release223Client.test.mjs`.

## Verification (C: source/fixtures only)

- Focused Node suite: **229/229** after final source edits. Includes all stage surfaces, stored/absent outcomes, abort-ignoring adapter, queue races, reopens, slow progress, timeout, 5xx, offline reads, explicit retry, Reader in-flight refusal, Main local decode timeout, room replacement and R222-A4 cleanup.
- Three actual JSX recovery component render tests: retry eligibility, 48px controls, preserved publication exit, and no scan/review claim.
- Four mutation controls caught: removing the deadline race, removing the durable no-replay fence, removing the active-flight fence, and dropping stored-status recovery. Each mutant fails; restored source passes.
- Pipeline/recovery run: pipelineReconstructionPhase4 63 checks; pipelineReconstructionPhase6 46 checks; CP05 recovery 23 checks (the Node runner reports 25 test entries). Historical Command Panel Phase6 39/39 is carried, not relabelled as this run.
- Clean Git-index snapshot, exact backend/frontend lockfiles and Node22.23.4/npm10.9.9; ordinary npm build runs all normal prebuild guards. Full frontend lint has zero errors and 114 inherited warnings. Final counts and build stop are preserved in `evidence/release224-client/`.
- The working tree includes inherited generated/untracked fixtures. They are preserved and excluded from the exact-index build/lint snapshot. No ignore rule is changed to make lint pass.

Final status: source/fixture implementation complete, legal fold pending, independent source review pending, native picker and installed/live verification pending, owner acceptance not claimed. No install, phone gesture, production write, migration, deploy, environment change or user email occurred in this task. Existing installed release and social ledger remain unchanged.

MAIN UI TOUCHED: approved740 Main and Look Into attachment failure copy/recovery, Main composer inline upload failure and explicit Publish recovery; no redesign. BOUND FILES FINAL: yes. Skills used: none newly applied (code and fixture work only).

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release224-client.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release224-client/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
