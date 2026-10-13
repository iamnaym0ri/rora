# Feed Batch 1 — final server reconciliation and targeted recheck boundary

**Disposition: the final server Saved delta passes the focused independent check; corrected client review remains pending.** Server `ad5159af8b7157ff8a38319a364ca6b833403191` supersedes the earlier `97a42fada8ce9c43ff4fcd91a02ace3e05ed5b75` contract reference. IR-FB1-01 through IR-FB1-03 remain open and assigned to Android. This run authors review documents and evidence only.

## Exact source

| Source | Verified identity / disposition |
| --- | --- |
| Final server B | `ad5159af8b7157ff8a38319a364ca6b833403191` |
| Server root tree | `c4a6e106115c7c8c95c54e32ed0c8aeca403a8ac` |
| Complete backend tree | `c465ff15d117db7ffdea2b479044f6c2019c3a27` |
| Shared dependency tree | `80df54db22b61b4d5f55695b0fb56661ee633c3e` |
| Reviewed client C | `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b`; changes still requested |
| Observed Android branch head | `9f8654c2f6a6d97d4f9bfcc8ff1a7e79d0cb30f3`; only adds `docs/reports/feed-batch1/publication.md` after C |
| Prior independent review | `519836cc943964c0804a4860855202d79019fe12` on `ios/feed-batch1-review` |

The published Android branch was checked again before reporting. Its documentation-only successor is **not a corrected client**. No new client source is available for the requested recheck yet.

The isolated server snapshot exports R7 backend source and overlays all 18 backend blobs changed at final B, verifying their Git IDs. Its complete backend tree matches B; all 1,950 backend source files and four shared dependency files were verified against the index. The snapshot is not a reconstructed complete server root or an assembled client candidate. Exact contract bytes are archived beside this report; source identities and the five-file delta from the earlier server contract are in `source-receipt.json` and `source-verification.json`.

## Native comments and Saved compatibility

The final server delta changes `savedContentService.js`, its Reader Saved test, and reporting. Native discussion routes, operation identity, runtime adapters and atomic-operation contract are unchanged from the earlier server reference. Existing exact-C discussion evidence therefore carries forward: paired body/header operation UUID, original parent/body shape on retry, validated recovered work/comment identity and typed Verse-persona hydration. This run does not reauthor the server's native service/SQL proof or claim deployment of its required function.

Reader Feed saves continue to call native desired-state `PUT /verses/:verseId/reader/works/:workId/save` with `{saved:boolean}`. The native service resolves the exact work and membership, uses the canonical account/work/Reader identity and propagates storage errors. Final B lets existing Main Saved controls remove an owned native bookmark through `/rora/main/saved/toggle`; new generic `reader_work` creation still returns 409 `native_save_required`. Lookup and deletion errors now reach the error response instead of reporting an unconfirmed result. Historical generic duplicates are not rewritten.

The existing Saved consumer, `ProfileVerseLibrary.jsx:671`, sends the stored content ID/type and removes its row only after `{saved:false}`. Its error path keeps the row. `savedContentPresentation.js` accepts null-media Reader items and the exact instance/work destination supplied by the server. Both consumer blobs are unchanged between R7 and C, and their IDs are recorded. The server's new behavior is compatible with these consumers. The open client acknowledgment/reconciliation race IR-FB1-01 remains a separate release blocker.

**Independent execution: 14/14 Reader Saved tests pass** at final B. These are server-authored tests rerun independently, using actual service/projection code and the unchanged client presentation helper with mocked database/authority boundaries. Checks cover account and instance identity, exclusion of old generic duplicates, failed lookup, native null-media/current-title projection and exact destination, visibility/recipe/access filtering, rejection of new generic native saves, owned bookmark removal preserving another account, and truthful lookup/delete errors. This is isolated service/client-helper evidence, not a live database or device certificate.

The run used Node 22.23.3 and the existing local Vitest 4.1.11 installation (server-author logs used 4.1.4; the source range permits both). Environment values were allowlisted without credentials; fetch and TCP connection attempts were blocked. The initial reviewer snapshot omitted the root `shared` dependency and failed before collecting any tests. Its log is preserved. Exporting that unchanged dependency resolved the harness issue; no application source was edited.

## Preserved proof and bounded next recheck

All 21 tracked files in the previous exact-client report/evidence publication are unchanged and their owner-folder copies match. Checksums and desired failing assertion names are in `preserved-review-evidence.json`. Carry **56 passing Node tests and eight passing WebKit cases**, with the same **three failing WebKit regressions**. No old result was overwritten or converted to an expected-bug pass. The previous requirement-dispositions table remains the product coverage record for this review.

| Finding | Current disposition | Exact corrected-C recheck |
| --- | --- | --- |
| IR-FB1-01 | Open; Android assigned | Rerun held like-recovery GET versus later save acknowledgment; inspect affected like/save/comment-count consumers, scoped uncertainty and session guards. |
| IR-FB1-02 | Open; Android assigned | Rerun nested Reader comments Escape; check nested Share dismissal and return to preview, including applicable close/outside/gesture paths. |
| IR-FB1-03 | Open; Android assigned | Rerun Inbox accessibility isolation; check modal roles, focus restoration and background cleanup. |

For changes to shared modal ownership, examine nested comments/Share and Inbox together: only the top modal consumes dismissal; the underlying preview remains isolated until uncovered; focus/inert/scroll locks release after exit and unmount. Recheck reduced-motion cleanup where touched. Extend only for consumers affected by the actual corrected diff; do not restart the full historical matrix. No competing shared implementation was created.

## Delivery boundary and remaining limitations

Both installed apps remain accepted R7 R `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`. iPhone account28 and Android account30 are unchanged by this run. No phone polling, client build, installation, browser server, collector, live fixture or deployment occurred. The account/draft counts in historical receipts are not a fresh installation-boundary inspection.

Delivery still needs corrected exact C with passing targeted review, one matching combined R from server assembly, and the operator's required API/function rollout receipt. Then existing batch authority covers the exact combined iPhone build/install and focused USB checks at the coordinated owner stopping point, with fresh account28/session/draft/pending-state preservation and signing checks. No intermediate installation or owner-assisted checklist is requested.

Physical WKWebView gestures/Back, keyboard/IME/Return, safe areas, native share/clipboard and changed accessibility behavior remain final-device checks. Native discussion notification parity and existing reply/generic-pagination limits remain explicit in the final server contract. No Swift change is currently justified. Website W `deddcfb937bbd2327cf7d319259a76a187b6f057` remains separate and untouched. Protected media/recovery proof, forbidden operations and Android's retained temporary logs were untouched.

No owner retry is needed now. This separate run report and evidence are published under `ios/feed-batch1-review` and copied to `/Users/josh/Downloads/roraDev/rora-main refinement/`. The accompanying publication receipt records the exact review commit/tree and verifies the owner-folder copy.
