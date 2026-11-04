# Release 2.2.5 — W-10 Hub provider staging checkpoint

4 November 2026 UTC. PLATFORM-SWEEP r3, `server-fix-continue`, execution
`server-mw1donrk-wiqqr`. Base and last delivered server-work #1890:
`0fab51d259588406b52d12af10b7585466f6ff63`. Source is the commit containing this
report, on `server/platform-sweep-22-r`; the handoff names its exact SHA.

## Outcome and limits

**Implemented, source/fixture/disposable-DB:** the previously contracted JSON
Hub provider-GIF staging route, private provenance bound to original and stored
bytes, and receipt-first staging recovery. **Still pending:** the Hub admission
and release consumer, comment GIF routes, independent review, combined release,
and physical/live verification. This checkpoint does not establish immediate
Hub delivery. `PS-FUNC-API-073` / W-10 remains **open, partially implemented**.
Pinned criterion: owner directive305, 2.2.5 W-10, 3 November 2026; ASVS 5.0.0
Level 2 external input validation. No other finding is closed.

Existing W-15, DM migration31/32/33, mixed-worker and correlated-response proofs
carry unchanged. Both phones and production remain on R2.2.4. No client/native
files changed; `HUB_PROVIDER_GIF_RELEASE.enabled=false` must remain until the
complete reviewed combined release. No Main UI changes.

## Implementation and recovery

`POST /verses/:id/channel-hub/attachments/provider-gif` uses the existing stage
rate limit, authenticated identity, schema validation and runtime context.
Body: `{version:1, actionKey, roomId, channelId, ordinal, gif}`; response:
existing `channelHubAttachmentStageReceiptSchema`. Its `stageId` remains the
reliable-send descriptor's `clientAttachmentId`. No message is created here.

The server checks current membership, recipe and exact room/channel/persona
before fetching. It first reads the stage by actor/Verse/action/ordinal, checks
the target and normalized descriptor hash, and returns a verified or committed
receipt without contacting GIPHY or storage again. A read failure is an error,
not evidence of absence. A committed receipt remains historical truth after
expiry; it does not renew eligibility, grant bytes, or authorize a new send.
The existing send-operation receipt remains the authority for delivery/retry.

The configured provider resolver verifies ID and rendition before fetching
bounded bytes. Only its private in-process provenance is accepted. L1 checks
original bytes before decode or storage. The existing safe transformation,
private storage, read-back verification and lifecycle writers remain. A
nullable `provider_gif` JSONB field records the request hash, provider/ID,
original/stored digests, stored MIME/size and actual matcher set, never URLs.
The allocation wrapper records it atomically with the existing stage allocation.
Exact retries reuse one object; changed bytes/descriptor/target conflict. A raw
stage cannot be promoted to provider status. Known matches on either digest,
missing/expired/future clearance, hidden/missing account or invalid stage fail
closed. Completed receipts reveal only the existing safe stage metadata.

Provider stages skip pick-time L2 prescreen. Ordinary files, including GIFs with
caller-supplied provider flags, still use the ordinary allocation and L2 path.
The Hub send admission consumer is not changed in this checkpoint, so its
current screening still applies. No fabricated assessment or new delivery claim.

The tested android source `bb90a9d63103c8da7ae4df2873a1053f8aca31da` emits this
same body. Provider IDs use the existing importer grammar of 1–100 letters,
digits, underscores or hyphens. `id` is accepted as an alias; both aliases must
agree. Fixed field ordering makes the alias and reordered JSON hash identically.
Nullable/omitted preview and dimensions retain the published contract. The
contract version stays `walkthrough-2026-11-03.1`.

## Verification

All commands use the existing sanitized runner, which disables dotenv and uses
synthetic non-network credentials. No real provider, classifier or user action
is used. Image bytes are generated 3×3 solid-colour GIFs only.

- **I, 21/21 Vitest in two files:** `hubProviderGifStage.test.mjs` (15),
  `providerGifClearance.test.mjs` (6). Actual service and importer with mocked
  boundaries; authority/read ordering, private provenance, normalized alias
  replay, descriptor conflict, L1 refusal/outage, ordinary isolation, missing
  allocator, lost upload/verification response, retained object key, terminal
  cleanup, handler and model projection. Route middleware order also has a
  source assertion (C); it is not a live HTTP proof.
- **I, 15/15 existing lifecycle checks:**
  `channelHubPrivateAttachmentLifecycle.contract.mjs`. Fixed an inherited
  fixture omission: the new object-fence dependency was not isolated, so its
  signed-access test tried the synthetic offline database and failed safely.
  The fixture now injects the fence and prescreen boundaries; an added negative
  control proves withheld objects never receive signed access. Product access
  logic is unchanged. No test was retired.
- **I, 16/16 disposable PostgreSQL17 checks:**
  `hubProviderGifStage.pgproof.mjs` applies actual migration34 and rollback.
  Uses five captured live allocator/authority/lifecycle definitions, all 30
  captured stage/cache columns and all 25 constraints. Authority dependency
  tables and the account-unavailability helper are isolated fixtures; known-match
  logic is the prior captured real function. Actual `service_role` RPCs prove
  absence, allocation, upload verification, receipt reads and denial boundaries.
  Anonymous/authenticated RPC access is denied. Covers missing/malformed L1,
  wrong owner/persona/target/private room, recipe loss, ordinary-stage promotion,
  changed proof/bytes, known matches, expiry, account/authority loss, committed
  historical replay, concurrent conflicting allocation and allocator drift.
  Rollback blocks behind an active UPDATE; a plain read is the negative control.
  Nonempty rows/proofs survive; ordinary allocation still runs; reapply restores
  eligibility. The initial malformed-proof test exposed a low-level digest
  error from SQL expression evaluation; a guarded CASE now returns false before
  calling the digest helper on malformed input.

Commands from the repository root:

```text
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/hubProviderGifStage.test.mjs backend-logic/tests/providerGifClearance.test.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs --script backend-logic/tests/channelHubPrivateAttachmentLifecycle.contract.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs --script backend-logic/tests/hubProviderGifStage.pgproof.mjs
```

Logs: `evidence/release-2-2-5-hub-gif-stage/{vitest,lifecycle,postgres,checks}.txt`.

## Production catalog reads — read-only

Executed only through `rora_audit_ro` with `BEGIN TRANSACTION READ ONLY` and
`readOnly=on`. Every exact query and its schema-only result is in
`evidence/release-2-2-5-hub-gif-stage/catalog.json`; reproducible reader beside it
in `catalog.mjs`. Five existing function definitions/ACL/configurations,
30 columns, 25 constraints and two table RLS/ACL records were captured. The four
new helper names and new column were absent. Two exploratory older helper names
in that query were also absent; no claim depends on them. Known-match function
source carries from the migration31 catalog. No personal rows or values read.

## Migration34 — combined-release proposal entry

Files under `backend-logic/scripts/sql/`:

| File | SHA-256 |
|---|---|
| `PLATFORM_SWEEP_2026-11-04_34_hub_provider_gif_stage.sql` | `e0483ef0b42b3fc1a35dba59355b67a0665bd885302fe8602384b3b53625000f` |
| `PLATFORM_SWEEP_2026-11-04_34_hub_provider_gif_stage.rollback.sql` | `8ea6153cc1c6c78ced17bb1ec9d2637a7b1d3eb22f5d5b6aad5a2b1b9ed010a8` |

Sensitivity: private media provenance and authorization, additive existing-table
column plus four service-only SECURITY DEFINER functions with fixed search path.
No existing grants/RLS are changed. Internal eligibility helpers have no public
or client execute grant; only allocation/read RPCs grant `service_role` execute.
No new table; D-066 new-table rule is inapplicable, but actual runtime RPC reads
are proven on the disposable database. Existing stage cleanup/retention owns the
new metadata lifecycle; no new scheduled job or retention period is introduced.

Compatibility and lock: original allocator MD5 must equal
`336032409f667f9033d2ce626d9cb4ca`. Drift aborts the transaction. One nullable
JSONB column, no default, no backfill or existing-row rewrite. ACCESS EXCLUSIVE
stage-table lock first, bounded by a five-second lock timeout. Existing writers,
receipts and old API remain compatible. A lock timeout leaves nothing applied.

Owner combined grant only: apply31→32→33→34 and the forthcoming Hub consumer
before the reviewed API/worker release. This file has been applied only on the
disposable database. Do not enable the Hub client gate with staging alone. No
new environment variable, dependency install or portal build is required here.

After owner application, read the live catalog for column type/nullability,
original allocator hash, four function definitions/config/ACL and unchanged
constraints/RLS/grants. Through the backend runtime identity, in a read-only
transaction, `SELECT count(provider_gif) FROM public.channel_hub_attachment_stages`
proves the existing table/column read without reporting row values. Carry the
runtime receipt with deployment verification. Combined release verification
must then prove staging and the separate send consumer with benign fixtures.

Rollback: first restore/disable the new API and any dependent Hub consumer;
then apply the lock-first rollback. It makes eligibility false and stage reads
unavailable while preserving all stages, proofs, committed receipts, column and
signatures. Original allocation remains unchanged. Reapply is tested. No DROP,
row deletion or lossy operation is proposed, so no destructive backup prerequisite.
The proposal must order any future dependent consumer rollback before34.

## Handoff and preservation

Input exact commit fetched; 11/11 supplied artifact hashes match. SSH push
preflight succeeded. Inbox combined once through1891: android1888 changes
Showcase W-23 only; no new server contract or binding request. No peer code
merged. Four own bound backend files mechanically refreshed; 357 bindings valid;
`activationAllowed=false`. All three Vercel deployment guards remain false.
Final whitespace, syntax and explicit changed-file secret checks are in checks.txt.

PS-3.01 / PS-3.11 / PS-3.26 remain in progress. No installed/live or owner-accepted
claim. Remaining order: finish Hub admission/release and comments; W-04/05/06/09/
22/24/26; C-PRIV/P3; call server needs and inert groundwork last. Public wording
must describe the provider exception before release. No owner step blocks this
staging checkpoint; no build/install/deploy/environment/user email/social action.
MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0. Skills used: none.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this
commit. Full paths:

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-hub-gif-stage.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-hub-gif-stage/
