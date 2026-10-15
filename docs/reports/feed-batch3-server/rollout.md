# Feed Batch3 — authorized SQL/API rollout executed

**Server verification PASS.** Direct owner approval of the exact proposal is recorded in [authorization.json](../feed-batch3-release-evidence/authorization.json). S `79b56524cfd64e52d574a683a9f42fef4a7175e9` deployed as `4d2327da-13f7-48a8-9759-23fa5f62a704`; exact additive SQL committed. [Successful dependency receipt](../feed-batch3-release-evidence/rollout-receipt.json) records actual catalog/runtime/media checks and unchanged unrelated services/configuration. No rollback was needed. [Operative R12 handoff](../feed-batch3-r12-handoff.md) requires preserved-session authenticated platform reads before each installation; physical delivery is pending.

The scope/order below is the executed proposal and retained rollback plan, not a new request.

## Source and target

- Exact executable source **`79b56524cfd64e52d574a683a9f42fef4a7175e9`**, branch `server/feed-batch3`.
- Root `ecab49f488d361a2e8cd1d5f38b72b4895688c60`; backend `42a5b36b0708e8428afd36fa468943a7db7401fe`; preserved R11 frontend `38442242462792024c7bb8e670c8ff9c7df1c4f0`; legal manifest blob `6938008d280539f57556b5c52f617d4ca79eef95`.
- Exact additive SQL: `docs/reports/feed-batch3-server/proposed-share-contract.sql` from that source, SHA-256 **`164798eb6e3978567b017dcccf2d92f2e3c5162433e9a7bd85360d229fbff1c0`**.
- Optional explicit database rollback proposal: `proposed-share-contract.rollback.sql`, SHA-256 `33305b4f024661bca80a84d84007890eb06ef896ceafd25f97494f030bc2e35c`. It is not the default rollback and is not implicitly authorized.

Deploy the immutable executable source above, not a later documentation branch tip. Matching independent reviews pass; the owner's direct approval covers this exact source and SQL.

- Railway project `694d97d3-76cc-4fac-a1e0-1c376221b722`, API `rora`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`, existing backend build/root/signing configuration.
- Existing Rora database behind that API's verified private route: apply only the reviewed `proposed-share-contract.sql` transaction. Two additive functions (`feed_share_recipients_v1`, `guard_feed_share_friend_v1`) and one narrowly scoped `guard_feed_share_friend` trigger. No new table, row rewrite, migration replay, existing RPC replacement, table ACL/RLS change, secret rotation or environment edit.
- Expected prior API is S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`, backend `9c70636bf7c0d085f64228a4f7fd88644d1546a1`, deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4`. Fresh read-only provider verification confirms this exact deployment is active/SUCCESS, source/health agree, its image and rollback/redeploy capability are available, and automatic API triggers remain disabled. See `../feed-batch3-release-evidence/prerequisite-read.json`. Recheck at the authorized execution boundary; this does not certify affected authenticated paths.

## Why this dependency is needed

API changes resolve historical native persona avatars through the existing authorized gateway, preserve native comment moderation/current edit metadata and native mutation authority, and give internal shares canonical reliable message acknowledgements and access-safe previews. Recipient search/rank needs one bounded database read over the full eligible friend set. A narrow insert guard serializes a directed share against friendship removal; it uses existing messages/receipts and does not create another share store.

The new picker fails with 503 if its RPC is absent. Therefore new clients must not be installed until SQL, API and bounded affected-read receipts pass. R11/deployed website keep their existing endpoint/body shapes; unkeyed old clients remain compatible, while new clients use the existing main_message receipt contract. Native edit adapters already use typed routes. No client or website tree is deployed with this API action.

## Preconditions and order

1. Consume matching exact backend and client PASS, including the SQL proposal's role/locking/replay proof, and record the owner/operator's grant for this exact source and SQL. No baseline suite or readiness-only round is needed.
2. At execution time verify actual API deployment/source/health, existing build settings and disabled automatic-deployment triggers. Verify the exact prior successful API can be restored; retain its immutable source and actual provider deployment ID. If it differs from the expected prior, reconcile the specific change before touching production. No unrelated provider diagnosis.
3. Verify source/backend/legal hashes, dependency/native/guard integrity and separate website W/Aesthetic identity. Check only new function/trigger absence (or exact intended definitions), existing protected trigger fingerprints and required runtime table/function privileges. Confirm the operator route names the same database and credentials as API runtime without logging secrets.
4. Apply the exact SQL transaction with bounded connection/lock/statement deadlines. It creates no records. Abort on any error or unexpected catalog state. Verify names/signatures, security mode/fixed search paths, execute grants, trigger scope and unchanged protective triggers/table ACL/RLS. Prove a bounded read through the API's own service-role/PostgREST identity; an admin catalog read is insufficient. Existing authenticator catalog settings are 8s statement/lock timeout, inspected read-only; do not alter them.
5. Deploy only the API from the reviewed immutable source. Check bounded deployment completion, actual deployed source/build identity and health. No website, worker, dispatcher, cron, database service or unrelated service restart/release.
6. Verify existing authorized user-facing GETs using preserved sessions, coordinated directly with platform leads when server has no such session: generic Aesthetic post 3444 comments 135/138 persona/avatar projection; actual canonical avatar JPEG delivery; Reader preview/full discussion edited metadata; available Showcase discussion; recipient query and continuation, including empty/no-match/error semantics from isolated evidence. Do not mint/replay credentials, create a test session or generate social traffic just to manufacture coverage. Use existing safe records; missing live fixtures remain explicit. New sends/edits/deletes, access-loss/failure cases and retry races remain isolated tests.
7. Publish actual catalog/runtime/source/deployment/read receipts and rollback disposition. Only then publish the reviewed combined R/C/root/frontend/native build identities and operative handoff. Each platform builds that same R, obtains a fresh safe stopping point, freshly inspects all legitimate session/draft/pending state, installs in place, verifies affected journeys and cleans instrumentation. Reconcile the two receipts independently before claiming delivery.

## Rollback and exclusions

If SQL fails, its transaction rolls back; do not deploy the dependent API. If API verification fails, restore the freshly verified prior API deployment and verify the affected user-facing reads again. Retain additive functions/guard and all data: the prior API does not emit the new feedShare marker and is unaffected by that narrow guard. No unkeyed retry or new operation ID may be manufactured to test recovery. Do not install a dependent client after rollback.

Removing the new trigger/functions, if ever necessary, is a separate explicit database rollback decision using the supplied narrowly scoped rollback proposal after reverting the API. Default rollback leaves them in place. This grant must not authorize dropping existing protections or rewriting any row.

Preserve website W `deddcfb937bbd2327cf7d319259a76a187b6f057`, Aesthetic implementation `1c37a9ed053d366d28723897a6038185245cf548`, deployment `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t`; separate admin source `f22b022516dac28d36918450cd48e34be563396c`; disabled automatic deployments; all accounts/signing/sessions/drafts; Photo312/event1917, Video323/event1928 and protected recovery proof. Never replay 0947aa67 or 20dcb1ce. Verse notification/Overview integration remains separate.

## Granted authorization boundary (historical request)

After matching reviews, the single concrete request is: authorize the exact additive SQL SHA-256 `164798eb6e3978567b017dcccf2d92f2e3c5162433e9a7bd85360d229fbff1c0` from S `79b56524cfd64e52d574a683a9f42fef4a7175e9`, followed by only Railway API `rora`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`, from that same S, with the prerequisite/runtime checks and verified prior-API restoration above, retaining additive objects and all data on rollback.

The direct owner reply granted this exact action after matching reviews. Execution evidence above supersedes the earlier pending state. A future executable successor or broader production action needs its own scope/authority; no prior grant naming another SHA was reused.
