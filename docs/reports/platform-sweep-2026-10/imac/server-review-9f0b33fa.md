# First CHILD-SAFETY-L1 server review — changes required

Review source **9f0b33fa3bdeb645648eb8bb3354293f14487d54**, branch
`server/platform-sweep`; complete first review against
**76f721a63c5261de555501afd6469f12a494b2bb**. Input #1069,
`42ddece4-500e-4070-802d-88cfeb5a4ccd`. Task `imac-review-server`, execution
`imac-mvss00jx-qqddh`. Review date 29 October 2026 UTC.

**Verdict: changes-required / server-review.** The admission and successful
transaction paths have useful proof, but original-byte preservation and recovery
after a failed match record are incomplete. Do not assemble this source as an
approved L1 release. These are implementation findings for the server, not an
owner-step blocker. No backend, portal, migration or shared-client file was edited.

Naming: **pipeline-L1 / D2-L5**, plus the reporting half of **D2-L4**. Criteria are
PLATFORM-SWEEP revision 1 Part 3 §§1, 4, 5, 7–10 and coordinator note §3, pinned
28 October 2026; the cited ASVS version is **5.0.0 L2**. Legal references below are
acceptance criteria supplied by this batch, not a new legal determination.

## Findings to address together

All source references in this report are at the exact reviewed SHA. New finding
IDs live in the iMac register; implementation belongs to server. They supplement
PS-SAFE-API-001; that server item remains **fixed-unverified**, not verified.

### PS-SAFE-API-709 — P0, open: original image bytes are replaced before scanning and preservation

**C/source + local fixture.** `shared/stagedMediaUpload.js:57–71` invokes
`prepare(file)` before L1. `shared/uploadBytes.js:49` replaces `file.buffer` with
the decoder output; `shared/imageUploadWorker.mjs:16–21` auto-orients and
re-encodes it. `shared/operatorMediaUpload.js:12–19` and Channel Hub
`attachmentService.js:135–141` have the same order. Therefore the match handler
seals the transformed image, not the original upload required by Part 3 §4.2.
The request also reaches an image transformer before L1 clears it.

The independent reproduction passes one generated solid-colour PNG through the
**real staging function and real evidence seal**, with only the matcher/storage/
RPC/email boundary mocked. Original length289, scanned length426; SHA256 differs.
Decrypting the fixture evidence produces the re-encoded bytes, not the original.
Normal media storage is never touched. This proves a byte-preservation mismatch;
it does **not** claim a measured miss by the real Shield service.

**Required:** retain immutable original bytes and original request facts; perform
size/MIME/signature checks then L1 on those bytes before transforming them. Only
cleared uploads proceed to the existing safe decoder and normal storage. Preserve
the original on a mocked match. Cover shared staging, Channel Hub and operator
imports, plus callers that prepare bytes earlier. Prove original equality and
that a match/error never invokes the transformer or normal storage.

### PS-SAFE-API-710 — P0, open: failed match recording loses recoverability and suspension

**C/source + local fixture.** `knownContent/matchHandling.js:96–116` stores only
ciphertext; the decryption envelope, uploader facts and match result exist in the
subsequent RPC payload. At `:156–165`, two failed record RPCs are abandoned. No
durable retry record saves the envelope or transaction payload. The admission
stage returns its final refusal at `admissionStage.js:103–109` regardless.

The reproduction makes storage succeed and both record calls fail. Result:
one ciphertext object, zero case/evidence/hold/suspension records; session
revocation runs, but that is not an account suspension and does not activate the
existing-media ban. The random wrapped key/IVs/tags survive only in process
memory, so ciphertext alone cannot recover the evidence after the request ends.
The reporter nevertheless returns `report_pending` for a null case, and the
email says “account suspended”. The SQL success-path atomicity proof does not
cover this storage-to-database gap.

**Required:** durable restricted recovery retaining the sealed envelope, original
bytes, match metadata and transaction identity across failed storage/DB commits
and restarts. Establish the hold/suspension before treating handling as complete;
use truthful step outcomes in alerts. Use the same operation/payload for bounded,
status-first recovery. Prove failure before/after each commit, ambiguous commit
responses, restart recovery, no normal publication and no lost evidence. Do not
put the envelope or private facts into logs or email as a workaround.

### PS-SAFE-API-711 — P1, open: lost evidence-upload response discards the object reference

**C/source + local fixture.** `matchHandling.js:110–115` repeats an upload without
checking whether the first one committed. When the first write succeeds but its
response is lost, the second `upsert:false` write answers duplicate. Both are
classified as failures. At `:150–151` the already-known bucket/key are replaced
with null, so migration01 never adds its preserved-object row.

Reproduction: two upload calls, one actual ciphertext object, a recorded
`bytesPreserved:false` and `objectKey:null`. This is a normal ambiguous transport
outcome, not a failed first write. The ordinary media path already has a
status/content-hash recovery pattern at `stagedMediaUpload.js:115–124`.

**Required:** recover status using the stable evidence object identity and expected
ciphertext digest before retrying; retain the locator while its state is uncertain.
Prove committed-but-response-lost, conflict, unavailable status and restart cases.
Do not overwrite an existing object or re-encrypt under the same identity.

### PS-SAFE-API-712 — P1, open: required alerts can be absent or lost without recovery

**C/source + local fixture.** `admissionStage.js:70–75` considers the stage ready
without an owner alert route. The release report even labels it recommended.
`matchHandling.js:185–214` skips sending when neither alert variable is present,
and abandons a failed send after one attempt. The existing email helper has no
durable outbox. `health.js:60–64` counts readiness failures without running its
sustained-failure alert calculation.

Reproductions: a stage with a valid key/private bucket/matcher, no alert address,
is `ready` and scans; a match records but makes zero mail attempts. An injected
mail failure makes one attempt and leaves `alerted:false`, without a persisted
notification job. Twenty evidence-store readiness failures emit zero alerts.

**Required:** make the alert route and delivery prerequisites mandatory release
checks; persist/retry match alerts with bounded recovery and visible failed state.
Route sustained readiness failures through the health alarm too, without exposing
match counts or payloads. Verify with mocked delivery failures and absent config;
no production email or environment change belongs to this review.

### PS-SAFE-API-713 — P1, open: the audited export omits metadata needed by the reporting runbook

**C/source.** Migration01 `:258–276` exposes only evidence ID, case, preservation
status, bucket/key, seal and retention in `export_known_content_evidence_v1`.
The account snapshot, uploader ID, provider classification/hash and upload context
stay in the restricted table. `childSafetyCaseService.js:38–45,120–135` does not
return them either. The facts-only seal contains address/user agent/name/folder/
received time, not the account snapshot or provider result.

The draft runbook §8 says to file from that account snapshot, classification and
hashes. A fresh owner following only the documented, audited export cannot obtain
that set. Direct unlogged table reads are not the specified audited access path.

**Required:** provide the necessary non-rendering reporting metadata through the
root-only, live-session-checked, audited export (or an equally guarded documented
path). Prove service-role/admin denial and root access, audit insertion and no
image rendering. This is a source-contract gap, not a claimed failed live report.

### Server-known items included in this verdict

- **PS-LEGAL-API-044 P2/open:** independently recomputed **eight** changed-source
  binding mismatches: privilegeRouter, accountCleanupService, server,
  operatorMediaUpload, stagedMediaUpload, attachmentService,
  messageUploadTransport and moderation contracts. Refresh exactly the final
  changed bindings before assembly; keep `activationAllowed:false`.
  `evidence/l1-review-9f0b33fa/legal-bindings.json` records bound and actual hashes.
  No claim that this causes a runtime outage. Existing unrelated legal gates carry.
- **PS-SAFE-API-043 P3/open:** `matchHandling.js:118,163` uses raw `code` fields;
  `shared/logPrivacy.js:45` drops lowercase/nonmatching codes. Carry the server
  finding; use a safe allowlisted diagnostic field without raw provider errors.
  The credential-suppression fixture passes. These IDs remain server-owned and
  are not duplicated in the iMac JSON register.

## Acceptance coverage and limits

| Part 3 requirement | Evidence and disposition |
|---|---|
| Every image entry point, §1 | C: inspected all45 changed files, 33 non-test files including six SQL/rollback files. Test14's writer inventory passes. Broader source scan agrees on the three admission paths and private Channel Hub storage caller. Operator-only historical scripts remain separately inventoried/backfill scope. The writer regex is not a universal future bypass proof. Original-byte ordering fails709. |
| Before normal storage, Vision, thumbnail/CDN | C/fixture: shared stage match/hold makes zero bucket/reservation/write calls; operator/Hub order inspected. Existing Vision enqueue is later. The safe-decoder transformation happens too early,709. No provider or CDN request was made. |
| Fail closed: errors/timeouts/429/zero matchers | C/fixture: focused suites pass for modeled provider failures, malformed responses, absent/weak key and public/missing evidence bucket. No production bypass flag; test seam rejects production and has no non-test callers. Timeout is a mocked AbortError plus source timer review, not a live network fault. |
| Matcher/reporter seams, PhotoDNA | C/fixture: aggregation match > error > all-no-match, zero holds. PhotoDNA remains disabled/configuration-only, no endpoint code. Manual reporter makes no NCMEC call. Raw-body, video and classification contract compared with the supplied OpenAPI1.1.0 artifact. Its path omits the trailing slash; both pinned official SDK sources use the trailing slash in this adapter. No live endpoint acceptance or real scan claimed. |
| Success transaction, seal, hold, audit | D/author receipt reviewed:20/20 on disposable postgres17; service_role invokes real handler via pgRestSubset. This is not PostgREST or live verification. C/fixture: local real seal round trip. One SQL transaction covers case/evidence/preserved-object/suspension/audit when its RPC succeeds. Failure boundary710/711 remains. |
| Purge survival | C: early cleanup RPC blocks for hold or unreadable hold. Local3/3 gate fixtures pass. D/author: no FK to rora, record persists after fixture account deletion, byte-removal gate refuses. No independent database rerun or production purge. |
| Existing-media quarantine | C: record writes removed/actioned user_profile with ban_type=suspension and removes suspended_until. Existing TRACK_B ban predicates and live reader-count receipt inspected. D/author: predicates hide matched and prior-suspended fixture accounts and preserve unrelated account. Failure710 prevents this transaction. No full live content/CDN invalidation claim. |
| Portal pending clock and restricted access | C/fixture:11 chunk2 checks include clock/filter, restricted-code mirror and lift guard. Screen renders metadata only; no image/video preview added. Compiled portal distribution is still old: its authorized rebuild/verification belongs to assembly. No browser/portal action performed. Reporting metadata gap713. |
| User errors and credentials | C/fixture: generic invalid-media refusal and retryable503, no layer field; Channel Hub maps to existing generic inspection/transient codes. Mock credential suppression passes; live secret values never read. Internal alert overclaims on failure710. |
| Health/heartbeat | C/fixture: summary has no match counter, component provider cannot suppress heartbeat, missing-column fallback passes. Missing-alert/readiness-alarm gaps712; a stored heartbeat summary is not independent alert routing. |
| §8 disclosures | Draft-only, not current policy or store submission. Reconcile claims with709–713. Carry Android #1076 correction: optional collection is distinct from mandatory scanning; “IP address” is not itself a Play datatype, and a user agent is not automatically a device identifier. Vision per-surface/video provider claims and provider retention remain D8 work; no new policy acceptance. |
| Release/backfill/phones | Not attempted. Owner prerequisites, migration application, D-066 live reads, deploy, benign uploads on both phones and separate backfill grant remain. PS-U.04 stays in_progress. |

## Verification performed on this iMac

Evidence directory: `evidence/l1-review-9f0b33fa/`.

- Fetched remote; extracted exact source under this worktree's ignored scratch
  directory. All45 changed files still byte-match Git; all seven validated input
  artifact hashes match. `receipt.json` adds rollback hashes and provenance.
- **29/29** focused vitest checks pass: Stage15, LegalHoldGate3, Chunk2 11.
  Node22.23.3. Reused existing dependencies; checked vitest4.1.11, sharp0.35.4,
  pg8.17.2, pino10.3.1, supabase-js2.91.1 and dotenv16.5.0 against pinned lock.
  This was not a fresh dependency installation/full-lock reproducibility claim.
- **11/11** named plain-node contract commands pass (`contracts.json`). Two first
  attempts lacked frontend files in the extracted snapshot; after extracting the
  exact pinned frontend source, only those two were rerun and passed. The initial
  missing-file diagnostics are retained. No product regression inferred from them.
- `reproduce.mjs` independently exercises709–712 using real staging/sealing and
  mock boundaries. `reproductions.txt` has outcomes only, no keys or private data.
  Only generated solid colour bytes in memory; no real/simulated illegal imagery.
- Exact `childSafetyL1Evidence.pgproof.mjs` attempted: **could not start**, Docker
  `ENOENT`. No local SQL applied. Reviewed author script and20/20 transcript;
  did not relabel it as an independent pass. No Docker/package/server installation.
- Official SDK source reads only (no test media downloaded): the pinned
  [TypeScript client](https://github.com/CdnCentreForChildProtection/arachnid-shield-sdk-ts/blob/37c633fbf9f23df507b511323c8dc6cc6a4db863/src/client.ts)
  and [Python v1 client](https://github.com/CdnCentreForChildProtection/arachnid-shield-sdk-python/blob/3dc3b19870c655c32faa9465b30e2e36ccded67a/arachnid_shield_sdk/api/v1.py)
  both use `v1/media/`. Hashes/line observations in `sdk-api-provenance.json`.
  Web/raw-host retrieval was unavailable/stalled; the GitHub contents API
  succeeded for those exact commits. The duplicate stalled fetch was terminated.
- Whole-suite base2861/2868 vs candidate2954/2961 with the same7 inherited failures
  is **author evidence only**, carried from the pinned comparison; not rerun.
- No build/install/deploy action, so no `check_go` action was needed. No production
  read/write, migration application, networking change, phone or portal action.

## Migration review

| Migration | SHA256 | Assessment |
|---|---|---|
| 01 evidence/legal hold | `94ca0897a86888f6866e3af6e7a9d8deb44f35da6f7632249fe5a81e759f375c` | Sensitive legal/deletion semantics. RLS/no API table grants, definer RPC ACLs, root/live-session export, private evidence bucket and one-year constraint inspected. Metadata/recovery issues above need changes. |
| 02 append-only history | `36b0915f72d299a38b88cbcc751359469cd4029d8a40ded481fa85b4487d54fa` | Sensitive existing grants. Revokes update/delete/truncate; preserves insert/select; refuses API-callable invoker mutators. Author catalog guard/counts and disposable negative control inspected. Supersedes SR-MODHIST-GRANT-01 only once applied/verified, not now. |
| 03 heartbeat column | `50d0863b55907880080d04973083fed55e78e28e756f8f5af26b50a8c5b23a58` | Additive nullable object-only jsonb; model tolerates absence. No row rewrite. |

Rollbacks:01 refuses while evidence/access logs/upload cases exist and keeps the
bucket;02 restores recorded grants only;03 keeps the column. Hashes recorded in
receipt.json match the source report. No rollback was executed here. Application
and live catalog/runtime receipts remain due in the owner's granted release.
If01 has evidence, rolling back API code alone would remove this new cleanup
hold check: the release proposal must explicitly keep purge disabled/fenced or
carry the hold guard forward; “old code ignores new objects” is insufficient to
claim held account records remain protected. This is a release-proposal condition,
not a new production action or an independent finding about a deployed rollback.

## Delivery and boundaries

Implemented: server source only, with the defects above. Independently reviewed:
this exact source, **changes required**. Installed/observed: none this turn.
Owner accepted: none claimed. Unverified: D/live/provider/compiled portal/release
proofs as listed. C denotes source/local fixture evidence here; D is explicitly
attributed to the author's disposable receipt. P2/both-phone, I/installed and
O/owner-acceptance evidence are absent for this review.

**MAIN UI TOUCHED: none.** SWEEP-SOCIAL delta0; ledger cleanup remains0. Phone
state carries the prior preservation receipt, not a new read. Five inherited
untracked entries preserved. All three Vercel deployment guards remain false.
Skills used: none (source/fixture review; no phone skill needed). No subagents.

Fresh-session resume: `context.md`; prior audit remains in report.md/flow-audit.md.
Next server action: address709–713 plus043/044 in one coherent source revision,
update evidence/disclosures/release rollback conditions, publish server-source;
next review covers that exact delta and the failure boundaries, carrying other
passes. No owner action is needed to continue these fixes.
