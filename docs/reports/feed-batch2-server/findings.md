# Current delivery state — R10

Matching client Cb0db2dc5 PASS6e30f602 and backend Sd075861b PASS82cd6e07 consumed. R661e7e18 is assembled; exact S3 API-only rollout is verified at dc6463c5-fd23-422d-9fe5-2532c212f4b4. C01 and S01 are reviewed; backend repairs are deployed, client repairs await independent R10 phone receipts. Current device baseline remains R9. Operative handoff: `../feed-batch2-r10-handoff.md`.

The dependency investigation/history below retains its original stage wording. Current source/deployment gates above supersede it; hidden limitations below remain open unless explicitly closed by the new receipt.

# Feed Batch 2 — server dependency and hidden-check ledger

Android's published Batch2 requirements remain the single product ledger. Server tracks dependencies/hidden checks here. Corrected S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84` is independently reviewed PASS at `82cd6e07a3cfe49e119de239a13a9dd19546cc76` and exact-source API-only authorization is recorded. Complete C `b0db2dc52b442981a767d97688109616a813fa5e`, publication `a75d7c1377bc0533ca821f41c91f9f095f88f958`, awaits matching focused C01 review. Prepared integrity passes; no combined clearance or rollout. Both installed phones remain R9. See `integration-preparation.md` and `authorization.json`.

| Finding / dependency | Owner / platforms | State and next boundary |
| --- | --- | --- |
| IR-FB2-C01 stopped-comment UI cannot release after resolution | Android implements; iMac reviews; both phones | Source-fixed by Android in Cb0db2dc5; matching iMac focused review pending. Prior changes-requested review273eb62d names superseded C1ac20913. Read-only backend status contract already exists; no server cancellation addition. Corrected C+S3 preparation passes source integrity; await matching client review. |
| IR-FB2-S01 projection failure skips committed moderation | Server; all API consumers | Reported → reproduced on S2 → source-fixed in S3 `d075861b`; 68 author checks carried; independently reviewed PASS82cd with37 focused checks and eight expected negative failures on S2. Exact S3 API-only authorization recorded; rollout pending final client review and prerequisites. |
| IR-FB2-S02 raw-image/Main-navigation consumer mismatch | Android client review; website later | Independently recorded; C review must verify persona routing/protected images. W remains unchanged and unverified for media/navigation. |
| Reader supplied avatar not rendered; native font/title adapter wiring | Android implements; iMac reviews both clients | Source-fixed in C1; passing scoped review273eb62d carries to unchanged C2 renderer/adapter. Independent iMac `78e7e69c` confirmed omission/assets/adapter. Server contracts resolved. Not a source-data absence claim. |
| Reader discussion resource descriptors miss native profile resolver; Showcase loses valid relative avatar URLs | Server; API consumed by phones/web | Implemented in S2, preserved by S3, isolated checks pass → exact independent review → separately authorized API-only rollout. No client edit. |
| Generic Verse read/create/edit/recovery borrows Main identity | Server; API consumed by phones/web | Implemented in S2, preserved by S3; same Verse persona mapping and withheld unavailable persona; matching S3 independent review PASS; authorized rollout pending final client review. |
| Recovery projection omits canonical `postId` required by existing acknowledgment matcher | Server; API consumed by phones/web | Implemented in S2, preserved by S3, initial/recovered/refreshed matching fixtures pass. Prior Batch 1 prose corrected explicitly. No operation protocol/RPC change. |
| Native Verse name versus Reader work-title font | Server contract; Android adapter/rendering; iMac review | Existing compiled membership title and authorized recipeState presentation suffice. No new endpoint or server font implementation/deployment. |
| Optimistic row / retry / local Cancel | Android implementation; server contract; iMac review | Contract resolved: committed-status-first, same ID/exact payload, one canonical row, retained journal, no promise of server cancellation. Client source-fixed; C01 successor focused review pending. |
| R9 fractional Friends restoration AND-R8-FRIENDS-01 | Android implementer; iMac review; both platforms | Source-fixed → reviewed → installed. Android physical fractional return observed; iPhone integer DOM setter return observed with explicit limits. Owner acceptance not certified. |
| Friends post-route-return dismissal leaves BODY focused | Android shared lifecycle; iMac review | Reported in both R9 receipts; independently reproduced by iMac IR-FB2-01. Source-fixed in C1; affected review273eb62d passes and carries. Device check remains pending, separate from successful R9 installation. |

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
