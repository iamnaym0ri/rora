# Release 2.2.2: Reader private file staging

Task `android-incorporate-server`, execution `android-mvyim3gu-yz85q`, input #1712 (`cb63e22c-e073-4cd7-a028-c7184db6f2ac`). This report's commit is the source checkpoint on `android/platform-sweep`. The cumulative review base is `9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`; it includes `75d567eeff88ef208239510e1e78b4d22c98fd59` and `57bb2008c35c308567b8b502f4581b1fa6099a66`.

## Result

**Implemented and fixture-tested; final client-source awaits one server-owned binding fold.** Exact server source `79172fd4c37003c61d6a5a75ef8f09c28481602f` was fetched and merged once (`b003cdc68bf0054ef75c7628d43577f0e65981cd`). All six supplied artifact digests match. The #728 server correction is incorporated, and its independent #1711 acceptance carries; this is not another server review.

The ordinary guarded build passes operations 18/18 and freeze 9813/9813, then correctly refuses the changed `composerStages.js` hash. The server bound its previous `.1` bytes while the incorporated server now returns `composer-stage-2026-11-01.2`. Updating the client comparison is required: leaving `.1` would reject every `.2` stage response. `legal-binding-request.json` requests this **one existing binding** plus assessment of the new Reader controller. No guard or binding has been weakened or edited by Android. `activationAllowed=false`; 350/351 current bindings match. **BOUND FILES FINAL: yes.**

## Client changes

- Reader uses `reader-work-file-stage-2026-11-01.1`, separate from generic post/room staging. Pick creates a UUID in the draft, hashes the exact selected bytes locally for recovery, durably flushes the identity/descriptor, reads status and stages privately. This client hash is a replay check, never a scanner verdict. No file is inserted into the ordinary reference shelf while composing.
- Publish sends only `file.resourceId` in `reader.resourceIds`; no multipart work file and no client `stageClaims`. Pending and clear stages are equally usable for creation. The accepted work completes normally under #286, including human/automated holds. Existing resource references remain unchanged.
- Recovery reads the typed status first. Only `absent` and `in_flight` authorize a same-ID/same-bytes stage replay. A restored staged file needs no local File. Reselection of the same saved bytes resumes the original ID; a replacement receives a new ID. Unknown/untyped responses and 503 never authorize upload. `consumed` opens the authoritative work by workId without another create or DELETE. A known publication receipt reads the work before another file check.
- Remove/replace checks status and deletes only an unconsumed stage. Failed cleanup retains the draft/identity for another explicit removal. Concurrent consumption prevents deletion. Discarding a draft also respects this path; an unconfirmed publication cannot be silently discarded. Existing publication-key preservation remains.
- Typed file refusals keep prose and existing references, mark only the selected file, and require explicit Remove/replace. Scanner details are not displayed. File metadata remains visible after reload without pretending its bytes are on the device.
- An edit receiving exactly `409 READER_WORK_FILE_PENDING` keeps its exact key, expected version and changes, reads status quietly while the ordinary **Saving…** state remains, and retries only after `review: clear`. The wait is bounded to 12 status reads; unavailable or still-pending status ends with ordinary save-failure copy and keeps the edits. An uncertain PATCH or any other conflict never causes an automatic PATCH replay. This does not change the server's clean-reference requirement, including files that require human review.
- Other readers render no unavailable reference. Existing author-only projection and server authority remain responsible for who may read content; nothing is reconstructed from local drafts for another viewer.
- Generic composer stages now require `.2` from the incorporated contract. Post/room/Look Into staging, room receipt-first retry and replacement guarantees, #286 everywhere, and R221-A2 carry from the preceding sources. The new contract-version test compares against the actual incorporated JSON, not another client constant.

MAIN UI TOUCHED: no new visual change in this delta. The cumulative approved changes are Main composer staging and normal author completion, author-only held profile links, and the deleted post focus/preview correction. Main DM/Look Into source wiring and physical proof requirements carry unchanged.

## Verification

Evidence is in `evidence/release222-reader/`.

| Check | Result |
|---|---|
| Exact-lock clean installs | Backend 301 packages; frontend 287. Node 22.23.4 / npm 10.9.9. Both lockfiles unchanged; hashes in source-snapshot.json. |
| Focused client tests | **111/111**, including 17 stage-controller cases and 9 actual Reader callback/source cases. Create pending, ordinary edit, pending edit, consumed/known-receipt recovery, rejection, lost create and removal are covered. |
| Wider platform/Main/Reader tests | **858/858**. Two initial isolated runs lacked tracked report fixtures; copying their exact Git blobs fixed the harness. No product change masked those setup failures. |
| Previous source control | The new callback suite against `57bb2008` has **6 expected assertion failures**, 2 unchanged-path passes. No ReferenceError/TypeError control counted. |
| Deliberate negative mutations | All **5 caught by assertions**: allow unknown upload, reuse changed bytes, DELETE consumed, edit before clear, and keep obsolete composer `.1`. Mutations ran only in the isolated source copy; exact bytes restored and checked afterward. |
| Required regression contracts | Pipeline Phase 4 **63/63**; CP05 recovery **23/23**; Phase 6 **39/39**. |
| Lint | **0 errors**, 114 inherited warnings. |
| Guarded ordinary build | `check_go(android-build)=go`. Operations **18/18**, freeze **9813/9813**, then legal guard stops on **only composerStages.js**. No successful build, release artifact or all-green candidate claim. |

The implementation and tests were checked in an isolated exact-lock source snapshot. All modified product/test files match its normalized Git bytes. Server/backend/admin/iOS/legal trees remain exactly the supplied server source; Android authored no migration. The all-green final candidate and independent contract/parity reviews remain future gates. CI status for the exact pushed handoff head is reported in the handoff, rather than treating another commit's run as its evidence.

## Next action and limits

Server: fold the single changed existing hash in `legal-binding-request.json`, assess the new Reader module, preserve all unrelated hashes and `activationAllowed=false`, and publish one server-source. Android then incorporates that narrow fold, reruns the ordinary build and reads exact-head CI before publishing **one cumulative client-source**. This contract request is the permitted exception when a fold is necessary; it is not a final client-source with a known failed guard.

PS-FUNC-API-066 / PS-SAFE-API-912: client implementation complete on source; fixture evidence above. PS-3.26 remains **in_progress** until final build/reviews and installed proof. PS-FUNC-API-065/#286 and R221-A2 unchanged evidence carries. Nothing is newly installed, live, independently reviewed or owner-accepted in this turn.

After the granted combined release, both phone installs still need post/room and **Look Into** pick-time upload, prescreen reuse at Send, normal author appearance and reversal proofs. A client storage receipt alone does not prove prescreen reuse. No phone work, social action, install, production read/write/deploy/environment change, user email or store action occurred here. The A16 remains on R2.2.1 with account30 and its preserved drafts/pending records. Twelve inherited untracked entries remain. All three Vercel guards are false. Skills used: none.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release222-reader.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release222-reader/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
