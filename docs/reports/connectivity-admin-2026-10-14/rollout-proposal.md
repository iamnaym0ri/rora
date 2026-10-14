# Proposed admin error repair — API-only operator scope

**Prepared, not authorized or deployed.** Source `f22b022516dac28d36918450cd48e34be563396c` includes backend auth handling, its matching compiled admin portal and both legal-binding updates. Root tree `808a92a2dcd2b65db61df926f8de607c8e528bb1`; backend `da9a664c47e72032a0527c313a517186cb59653a`. This prevents misleading admin failures and cookie loss; it is not required to recover the already-restored database host or to support the shared phone error-modal contract.

## One action for future authorization

After matching independent source review passes, deploy that exact source only to Railway API **rora**, service **`6c69ae7e-7a42-40a1-9cf7-45936d7e298c`**, environment **`85b92c97-449a-42ec-9919-0be2d81e43b8`**, project `694d97d3-76cc-4fac-a1e0-1c376221b722`, with authority to restore the verified prior S3 API artifact if verification fails. This one API deploy also delivers its co-located compiled admin portal. It does not deploy the separate public website or phone artifacts.

Expected impact: one ordinary API release/restart; requests crossing the transition may need a safe read retry. Persistent sessions, credentials and all data remain; no reset or logout. No SQL/RPC, migration, secret/configuration change, website/Aesthetic release, bridge/Redis restart, worker/unrelated deployment or automatic-deployment change is included. No synthetic sign-in, social mutation or fault injection is included.

## Prerequisites and verification

1. Confirm independent review names the exact source above. Reverify source/tree, compiled entry SHA256 `784e965d45ed8fff2bb193b7d8c6a57bc84800a64d4a57de55d91b4a543a2511`, both legal bindings and unchanged guards. Carry34 backend/12 browser checks; do not rerun unaffected suites.
2. Reconfirm active API/configuration and rollback artifact immediately before deploying. At17:08UTC, active S3 deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4` reports SUCCESS, source `d075861bf4a0d3281db2665fad7e68f73e6e1e84`, `canRedeploy:true`, `canRollback:true`; API automatic triggers0. See `unchanged-production.json`. Do not proceed if the prior source/rollback availability or dependency health has changed without reconciliation.
3. Deploy only the authorized API source; verify provider source identity and `/health` deployedSha plus database/session/Redis status. Compare runtime configuration fingerprints, unrelated service deployment IDs and disabled automatic triggers with the fresh preflight snapshot.
4. Verify actual served admin document/JS bytes match the included artifact; bounded GET `/csrf` and anonymous `/auth/me` preserve expected200/401 behavior. Use a bounded existing authorized signed-in read if available without exporting credentials/cookies. Do not claim anonymous checks certify the owner's login. Any essential credential entry occurs once through the normal secure admin interface after dependency health is established.
5. Verify the affected admin user path after deployment and publish exact runtime/bundle/request evidence. Unknown provider/network failures remain unknown; do not manufacture a live outage or deliberately fail credentials to demonstrate copy. Isolated tests supply negative-path evidence. Phone session/draft state and website/Aesthetic remain untouched.

## Rollback

If source, dependency, bundle or affected-path verification regresses, restore the verified prior **S3 API artifact from deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4`** through the operator's supported prior-deployment redeploy action, after confirming its availability. Verify reported source S3 and prior admin entry `index-7XV-J6AN.js` SHA256 `0c17a593bbe05408f36125e5fb62d562fc429f5d8a8f80f19d03d997e5770bf3`, dependency health and the bounded affected reads. Preserve the existing additive comment RPC, all data, credentials and sessions. No down migration, environment revert or unrelated service change is part of rollback. If the dependency host itself fails again, record that layer; a code rollback does not repair a suspended data VPS.

This is the concrete proposal for coordinator/operator disposition, not a deployment grant. Installed phones remain R10 and API remains S3 until an explicit exact-source authorization and successful receipt say otherwise.
