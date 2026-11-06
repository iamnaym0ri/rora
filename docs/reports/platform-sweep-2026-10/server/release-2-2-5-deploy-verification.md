# Release 2.2.5 deployment verification

**DEPLOY-VERIFIED, with fresh reads and explicitly carried operator facts.**
Task `server-verify-deploy`, execution `server-mw5au3l4-741ql`, owner confirmation
#2110 / `9dc825f9-7eef-4139-b20c-13ceb0ce8561`. Verification: 6 November 2026.
The dependency remains bound to release-source
`ddfbe34e8a03efd6bb8284e139cfc19375f7c678` (#2106). The coordinator explicitly
included the owner-granted deletion/GIF/migration42 addenda: the deployed API is
`868614a3c9e0fd38f6a840324501eeb134aa8393`; worker and web remain on
`9f9cb21075d0e6c768a476b542d782cb301e5328`. These are distinct source identities,
not a claim that the original assembly SHA is the live API SHA.

This turn performed no production mutation, deployment, variable read/change,
migration application, build, install, account session creation, phone/social
action, call, scan submission or user email. MAIN UI TOUCHED: none. Skills used:
none applicable. The only authored changes are verification documentation.

## Fresh verification

Evidence is under `evidence/release-2-2-5-deploy-verification/`.
`verification.json` combines the results and distinguishes carried facts.

| Surface | Fresh result |
|---|---|
| API `/health` | HTTP200, status ok, deployedSha868614a3; Supabase, session store and Redis healthy |
| Essential workers | All19 reported ok, including account deletion, media re-check, poller and drift |
| Known content | ready; Arachnid enabled, evidence/store/alert readiness present; PhotoDNA not configured. This is readiness, not a new scan test |
| G-0 | Direct Railway-origin requests to legal catalog, signup mode and auth providers each403 `origin_not_allowed`; Cloudflare equivalents200; health exemption200 |
| Version policy | iOS/Android200, minimum version null, updateRequired false |
| Receipt smoke refusal | Deleted GIF-smoke owned object `bcb21192-6472-45d3-b977-5a0d35b73343`404; no new object or send |
| Association delivery | Bare, app and www: AASA and assetlinks all200 application/json, no redirect, all six exact expected hashes |
| Privacy | All three hosts200; normal section controls reveal all three notices, exact paragraph hashes; same JS asset `/assets/index-CB_1FGJJ.js` |
| Git refs | prod-pin868614a3; main unchanged b4642c052118e47f296f9373b494e0deb673d1ae |

Association hashes: assetlinks
`d73a6d9c4aba05b7230d55bbe6074c370c228e36fd0dcbe6dcb92ab5f95e6171`;
AASA `ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2`.
Privacy hashes: backups-interim
`4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7`;
safety-checks-interim
`254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170`;
provider-gifs-privacy
`99748377b4dd74c0f971f2c79e133c1b0bdb77bad743eaed79a02bd02ee493a3`.
PS-FUNC-WEB-078's website delivery facet is verified; Play signing registration
and installed link behavior remain separate. No store completion is inferred.

Browser probes used an ephemeral signed-out context and permitted GET/HEAD/OPTIONS
only. The final run attempted no blocked mutation. Signed-out `/me`401 on bare/app
is expected. On www an uncertain transport notice was dismissed with its ordinary
Close button before navigating the legal sections; the notices were then visible.
The probe does not establish the cause or absence of intermittent transport errors.

## Database, migrations and legal integrity

`catalog.mjs` executed35 queries and `baseline.mjs`5 queries in two transactions
through the dedicated `rora_audit_ro` identity. Each transaction used
`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`, a local30s statement timeout,
per-query savepoints and final ROLLBACK. Every exact SQL query and parameter is
recorded in the corresponding JSON, including the refused re-check-mode query.
No privileged fallback or role switch was used. Output is schema metadata,
hashes, status names and aggregate counts; no personal-data rows.

The final29 comparisons pass:24 initial catalog/privilege checks plus5 corrected
additive baseline comparisons. The31–41 applied catalog matches the receipt,
with only migration42's expressly amended function hashes substituted. The42
functions,11 triggers, context table,6 columns,4 constraints,2 valid unique
indexes, forced RLS and zero policies match. All four new tables have the exact
expected role privileges; anon/authenticated have no tested table privileges.
The nine private-helper/role combinations deny EXECUTE to clients and API.
Existing table ACL/RLS/policies remain unchanged; no assertion that legacy
tables have no historical grants is made.

The earlier baseline's382 relations,3543 columns, constraints,919 indexes and208
triggers remain byte-identical. Additions are restricted to independently
verified31–42 objects: four tables,48 columns, approved constraints,13 indexes
and one trigger. Previous function/wrapper/resolver/execute/policy comparisons
also pass. All52 forward/rollback source files for05–30 are unchanged from224;
the explicitly superseding31–42 function changes are checked against their
applied receipts, not misreported as unchanged old function bodies.

Fresh aggregate reads: zero object-withhold rows (zero active); one re-check
control row;17 essential-worker rows with null error code; two deletion requests,
both purged. Reading the re-check mode itself returned42501. **ON is CARRIED**
from the coordinator's confirmed receipt chain; no control change is inferred
from the row count alone.

All24 forward/rollback Git-blob SHA256s for migrations31–42 match their applied
receipts. All eight dispatch artifact hashes match the original release source.
All357 source bindings match exact API868614a3 blobs. `activationAllowed=false`;
catalog and all nonbinding release metadata are unchanged fromddf. Six approved
backend deletion bindings changed under the owner-granted addendum; those are
listed in `source.json`, rather than claiming the release manifest is byte-identical.
Frontend and worker trees and the legal catalog matchddf,9f and868 exactly.

**D-066 is CARRIED, not freshly rerun as the backend role:** the signed operator
proofs record `service_role` in READ ONLY transactions for31's clearance-reader
RPC (absent=false),40's text receipts (count0),41's deletion verifications
(count0 at application), and42's erasure context (count0 after the sweep).
Fresh catalog/ACL checks independently corroborate those paths. Other migration
runtime checks carry from the numbered proofs. No backend `.env` was read.

## Operator receipt chain and rollback

Fetched and read exact receipts213f9013757eb28a08b5a49463a4807e2567bd4d
andc9f168872788876c62354c691bb503ab2969e988. They are on
`server/platform-sweep-225-del-r`; this verification branch does not import their
product commits. `source.json` records the exact receipt paths and SHA256s.

Fresh provider metadata requests returned Railway **Not Authorized** and Vercel
**HTTP403**. Per the explicit coordinator instruction, these facts carry from
the owner-access receipts; no refreshed credential or privileged access was sought:

| Component | Carried deployment fact | Rollback |
|---|---|---|
| API868 | e0edeccd-8900-422e-9cb6-0977bb8891ad, sole active API | 24e6cfaa-e143-467f-8f03-fbc8590a59ad atde00002d; canRollback=true in42 receipt |
| Prior API chain | de00002d follows9f9cb210 | e6efdd99-d657-484a-927c-5e439236bea9 at9f, then historical8876b7ef at224 |
| Embed worker9f | 577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb | 8cba9d56-433e-4431-b69b-ceab29cd781c |
| Web9f, all three aliases | dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU | dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j |
|868 pin-trigger build | 08d0d3e9-cf5e-4e79-9308-aa05c964d85c SKIPPED at17:18:48.048Z | Not an active replacement |

The receipt applies31→41 once, in order, before the API; worker follows33.
Migration42 committed16:54:53.461Z before API868. It records a verified local and
off-site restore point `rora-recovery-20261106T041757Z.cms`,274747469 bytes.
Rollback must follow the reviewed proposal and addenda: fence/drain new runtime
and keyed-create traffic, use compatible prior API/web/worker, then only the
approved data-preserving SQL reversals in reverse dependency order. Returning to
de requires the compatible42 rollback and restores the known deletion blocker;
already anonymized actors cannot be resurrected. Returning to224 requires the
keyed-create fence. No rollback was attempted; forbidden historical deployments
remain excluded.

The receipt's worker capability/database checks are healthy and report no42501.
Its direct local worker-role connection proof failed ENOTFOUND and is not a pass.
The accepted replacement is worker ACL plus service-role runtime proof and the
worker's own postdeploy database reads. **The natural embedding-batch heartbeat
for577d7bc1 remains pending**; this turn did not trigger a batch.

## Deletion, smoke, remaining limits

Migration42's receipt records automatic scheduled completion: due1/purged1,
failed0/skipped0, followed by total purged2/due0. Both completed verification
items have accepted platform alerts. Fresh reads corroborate purged2 and
`essential.account_deletion=ok`. The two operator verification items remain
pending human review; automatic erasure is not equivalent to that review.
No deletion, retry, lease change or manual purge was invoked here.

The granted operator smoke carries: GIF+text send/delivery/unsend (message355,
rows0/objects0 after reversal), counts0→1→0, private/removed share-card refusals,
owner image-policy restoration, canShare, Aesthetic-room refusal, existing ended
call-state/history reads with no real call, and text-post operation receipt
(post3514 deleted; receipt committed_unavailable). Only the removed GIF-object
refusal was repeated here; no new social action or owner-account session.

Both old account28 unknown creates have identity-bound retained count0 in the
operator reconciliation. Their original creation outcomes remain **UNKNOWN**:
4Nov21:11:14.350054Z and5Nov09:19:03.066777Z, operation
`f7fa063d-9353-47aa-8acf-6a7507b1667e`. No replay/new key/inferred cleanup.
3511/3512/3513 cleanup remains complete and untouched. Photo312/event1917,
Video323/event1928 and closed recovery proof remain preserved.

No new product mismatch was established. Remaining work: the worker heartbeat;
operator deletion-verification review; authorized post-release750/Android472
visible-landing proof;473/PS466 and the recorded canonical outreach-draft creator
classification gap remain separately scoped. All prior accepted phone verdicts
carry; this is deploy verification, not complete phone/release/seal acceptance.

## Verification corrections and integrity

The original full-catalog comparator incorrectly required equality despite the
approved additions; raw failures are retained in `catalog-initial.json` and
`catalog.json`. `baseline.json` resolves exactly those five comparisons by proving
every original row intact and checking only named additions. Browser exploration
initially waited for an inactive legal section, then tested visibility before
React settled; `web-initial.json` retains those results. The final browser check
uses real section controls and visibility waits. No product changes or relaxed
guards were used to obtain a pass.

Validation commands: `node .../http.mjs`, `node .../catalog.mjs`,
`node .../baseline.mjs`, `node .../web.mjs`, `python3 .../source.py`.
Provider access failures are evidence, not successful provider checks.
JSON/syntax, explicit-file secret scan with no suppressions, whitespace and
docs-only scope checks are recorded in `integrity.json`. No build or CI rerun.
