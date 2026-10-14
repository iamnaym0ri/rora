# Feed Batch 2 — server dependency and hidden-check ledger

Android publication `3c22b6c141470864ae96a75bb4f350d8a7e01487` owns the single product requirement ledger. This file tracks server dependencies and hidden checks, without creating a competing client task list. Current implementation successor is S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`. S2 failed matching review IR-FB2-S01; the owner grant for exact S2 is recorded but cannot clear that failure or automatically authorize S3. Successor review/source-specific approval and rollout remain pending. Both installed phones remain R9. Complete client C `1ac209133238dac02adb3dce6e8ed616e35263f9` is now author-published; all client completion claims await matching independent review. Combined source integrity is prepared in `integration-preparation.md`, with no release clearance.

| Finding / dependency | Owner / platforms | State and next boundary |
| --- | --- | --- |
| IR-FB2-S01 projection failure skips committed moderation | Server; all API consumers | Reported → reproduced on S2 → source-fixed in S3 `d075861b`; 68 affected checks pass; exact successor review and source-specific authorization pending. |
| IR-FB2-S02 raw-image/Main-navigation consumer mismatch | Android client review; website later | Independently recorded; C review must verify persona routing/protected images. W remains unchanged and unverified for media/navigation. |
| Reader supplied avatar not rendered; native font/title adapter wiring | Android implements; iMac reviews both clients | Reported → investigating/client work; independent iMac `78e7e69c` confirms omission/assets/adapter. Server contracts resolved. Not a source-data absence claim. |
| Reader discussion resource descriptors miss native profile resolver; Showcase loses valid relative avatar URLs | Server; API consumed by phones/web | Implemented in S2, preserved by S3, isolated checks pass → exact independent review → separately authorized API-only rollout. No client edit. |
| Generic Verse read/create/edit/recovery borrows Main identity | Server; API consumed by phones/web | Implemented in S2, preserved by S3; same Verse persona mapping and withheld unavailable persona; independent review/rollout pending. |
| Recovery projection omits canonical `postId` required by existing acknowledgment matcher | Server; API consumed by phones/web | Implemented in S2, preserved by S3, initial/recovered/refreshed matching fixtures pass. Prior Batch 1 prose corrected explicitly. No operation protocol/RPC change. |
| Native Verse name versus Reader work-title font | Server contract; Android adapter/rendering; iMac review | Existing compiled membership title and authorized recipeState presentation suffice. No new endpoint or server font implementation/deployment. |
| Optimistic row / retry / local Cancel | Android implementation; server contract; iMac review | Contract resolved: committed-status-first, same ID/exact payload, one canonical row, retained journal, no promise of server cancellation. Client changes pending. |
| R9 fractional Friends restoration AND-R8-FRIENDS-01 | Android implementer; iMac review; both platforms | Source-fixed → reviewed → installed. Android physical fractional return observed; iPhone integer DOM setter return observed with explicit limits. Owner acceptance not certified. |
| Friends post-route-return dismissal leaves BODY focused | Android shared lifecycle; iMac review | Reported in both R9 receipts; independently reproduced by iMac IR-FB2-01. Open Batch 2 client requirement, separate from successful R9 installation. |

| Hidden check / limitation | Evidence and status |
| --- | --- |
| Account/resource/Verse/persona boundaries, departed/blocked/deactivated/purged persona | Focused isolated projection/read/create/recovery/access-loss tests pass; no Main identity fallback for Verse projection. Current viewer media-byte delivery remains unverified. |
| Initial/recovered/refreshed acknowledgment and duplicate handling | Canonical IDs/post/parent and client merge cases pass across Reader, Showcase and generic Verse. Existing transactional/retry/counter evidence carries; no SQL or native operation implementation changed. |
| Stale query/selection/navigation/session result and local pending UI | Android/iMac own affected client tests; backend does not certify UI races. Local Cancel retains uncertainty and cannot undo a committed write. |
| Native avatar absence, projection loss, byte denial, rendering failure | Kept distinct. Nine existing sampled Reader/Showcase comments had stored absolute avatar URLs; no Aesthetic fixture in sample. No viewer-byte or physical image claim. |
| Native Verse notification ownership / Overview same-event aggregation | Deferred and unverified. No generic Main event is expected for Verse activity; existing generic Verse Main-emitter mismatch VA-N2 remains recorded for Verse work. No notification rebuild in this batch. |
| Pagination / separate reply continuation / stable cursor defaults | Deferred; no contract change. Proposed 30-root/20-reply defaults remain follow-up direction. |
| Prior ambiguous session-reset/zero-height assertion | Cause remains unexplained. Subsequent passing checks do not label it fixed or a harness defect. No forced live account switch. |
| Broader accessibility, long-list/native gesture fixtures, store release | Remain explicit limitations. Installation success does not close them. |

No server-generated comments, sends/calls, destructive fixtures, migrations, deployments, collectors or recovery replay. Website/Aesthetic and unrelated services are unchanged. Complete client/review and any required authorized backend rollout precede the next combined platform handoff; no replacement during the owner walkthrough.
