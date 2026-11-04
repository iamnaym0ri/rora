# Release 2.2.5 — durable provider GIF provenance

Task `server-fix-continue`, execution `server-mw1b0m0x-bpaow`, input #1872
(`9ab411db-0583-4cdb-a052-96b75c1cd723`). Exact worktree base:
`45bb633d7f571af75a6a885ddf689f894cebb356`; implementation predecessor:
`7a8e993bb37449eae77c9c0904740b6bae02d70e`. Branch:
`server/platform-sweep-22-r`. This is a server-work checkpoint.

## Result

W-10 / PS-FUNC-API-073 remains **open, partially implemented**. Verified provider
imports now record durable provenance after L1 and storage. This is the evidence
the next admission/release change needs. No screening capability, hold, release
function, public response or route has been removed or bypassed in this chunk.
Ordinary L2 and held admission still run, including for provider GIFs. Do not
claim immediate delivery or the complete W-10 fix from these tests.

PS-3.01, PS-3.11 and PS-3.26 remain in_progress. W-15 / PS-FUNC-API-074 stays
fixed-unverified on server source; its accepted source/fixture evidence carries.
The prior iOS review #1874 is delivered, not owed again. The complete package,
independent review, combined release and installed verification remain ahead.

## Implementation and boundaries

- `externalMediaImport.js` associates the existing by-ID verified fetch with
  a private WeakMap entry containing the provider, ID, original digest and MIME.
  Request fields, copied file objects and raw host-allowlisted fetches cannot
  create that entry. Staging checks the original bytes and MIME again. No new
  provider request or arbitrary URL import was introduced.
- `stagedMediaUpload.js` keeps the existing L1, decoder, registration, storage
  and completion sequence. It records provider provenance after successful
  storage. Missing/failed recording returns the existing generic transient
  upload refusal; the exact-key retry reuses the stored object. Ordinary
  uploads do not call the recorder. No provider proof enters the client payload.
- `providerGifClearance.js` requires a successful L1 result and its nonempty
  matcher set. It calls a service-only recorder with server-computed original
  and stored digests. Database errors, URLs and credentials are not exposed.
- Migration 31 independently checks the actual owned stage, owner, digest,
  GIF/WebP type, size, state, expiry and account availability; it requires the
  existing same-owner, same-matcher L1 clearance for the original bytes. A known
  match on either original or stored bytes refuses the record. Stage locking
  serializes retries; a different identity cannot overwrite an existing proof.
- The service-only reader rechecks the stage bindings, matcher set, account,
  expiry and known matches. It is **not yet an admission consumer**. A record is
  eligible for at most 24 hours from its actual L1 clearance, not from its read.
  New raw uploads or a different owner cannot reuse provider provenance.
- Metadata is retained for seven days, then pruned in batches of at most 200
  by the existing stage-cleanup worker. This removes no stored media or legal
  evidence. Pruner failure cannot prevent ordinary stage cleanup. Account and
  stage deletion cascade the metadata; the deletion manifest classifies it.

The next chunk must integrate this evidence with the database's existing
admission/release transaction and outbox, including original/stored match
fences and receipt-first retries. It must establish immediate L1-only release
for verified provider bytes without applying the exception to other media or
text. Hub provider staging and the five published comment routes are still
unimplemented. Public/interim/noticed wording must match the exception when it
ships. The owner's exact failed-send route remains uncorrelated; the earlier
nullable-dimension reproduction is source/fixture evidence only.

## Production prerequisite read

Fresh catalog read: `2026-11-03T23:26:16.264Z`, identity `rora_audit_ro`,
`BEGIN TRANSACTION ... READ ONLY` (helper uses repeatable-read isolation),
verified `transaction_read_only=on`, followed by `ROLLBACK`. The dedicated
audit connection was mandatory; no privileged fallback or backend environment
file was read. `catalog.mjs` and `catalog.json` record the successful catalog
session's SELECTs and results; `../catalog/ro-client.mjs` records the transaction
control, time and runtime-identity queries.
Only catalog names, definitions, grants, hashes and counts were read: seven
functions, two prerequisite tables and 21 columns. The new table is absent.
No personal rows, uploads, reports, credentials or production writes were used.

An initial information_schema projection returned no columns because of its
visibility filtering; pg_catalog supplied the column facts. No missing-schema
claim was made from that initial result. The captured known-match function
definition is reused in the disposable proof, not rewritten in the migration.

## Migration 31 — entry for the combined release proposal

| Field | Requirement |
| --- | --- |
| SQL | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-03_31_provider_gif_clearances.sql` |
| SHA-256 | `31a47a1c6456b7fae561825eeef04036bf0407245a537d63a2d523bdad323d43` |
| Sensitivity | Media-policy evidence and account-deletion classification; separately review before consumption. Owner preapproval applies. |
| Changes | One new table/index, RLS with no direct client/runtime table access, three service-only functions. Existing admission/release functions and existing grants are unchanged. No backfill or existing-row rewrite. |
| Locks | Transactional DDL and FK installation; recorder locks one stage row. Migration lock_timeout=5s and statement_timeout=30s. |
| Prerequisites | Existing media_upload_stages, known_content_clearances, known_content_prior_match_v1(text), media_account_unavailable_v1(bigint), rora(id), and expected runtime roles. Repeat catalog checks at grant. |
| Application | Applied and reapplied on disposable PostgreSQL 17 here. **Not applied to production.** Apply through the owner's combined release grant before the API bytes that record provider imports. Do not deploy this checkpoint independently. |
| Verification | Verify columns/checks/FKs/index, RLS, owners/search_path and execute grants in the live catalog. D-066: call provider_gif_clearance_v1 through the actual backend runtime identity in a read-only transaction with a generated nonexistent stage ID; require false. Never mint a live test proof. |
| Retention | Eligibility ≤24h from L1; metadata pruned after seven days in bounded batches, or cascaded on stage/account deletion. Existing legal holds/matched evidence are separate and unchanged. |
| Rollback | Roll API to its then-current release target first; execute the lock-first rollback below. It preserves the table and every row and disables recording/eligibility, retaining pruning. Reapply forward SQL to restore. |
| Rollback SHA-256 | `110d4b8e271ab7d4d2d04a75073fb6bad4b69b90e29b66b30de59be8f6e9be0b` |

Rollback file:
`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-03_31_provider_gif_clearances.rollback.sql`.
There is no DROP, row deletion or lossy conversion in either applied migration
or rollback. The forward migration defines the bounded retention function; it
does not execute it. No data-destructive migration or backup exception is sought.
Live catalog verification and the live D-066 runtime read are pending the grant.
The batch's owner-only release rule governs production application here.

## Verification

- **143/143 Vitest, seven files:** 41 provider/L1 tests plus 102 affected
  messaging/staging/held-text/decoder tests. Private provenance, wrong identity,
  mutation, L1 match/error, failed recorder, exact digest/owner arguments,
  one-object retry, ordinary GIF isolation and existing recovery are covered.
- **28/28 node:test:** existing media safety and staged storage/cleanup proofs,
  including unavailable provenance pruning without stopping media cleanup.
- **14/14 disposable PostgreSQL checks:** real migration and rollback, actual
  runtime `SET ROLE service_role`, RLS and RPC denial, invalid bindings, TTL,
  original/stored known matches, concurrency, retention and account deletion.
  The rollback blocks behind an active writer while an ordinary read succeeds
  (negative control), preserves the populated table, disables eligibility and
  re-enables on reapply. Existing stage/cache tables are narrow schema doubles;
  this does not claim a full production-schema rehearsal or live D-066.
- All tests used a sanitized child environment and the existing preload that
  refuses environment-file reads. Provider responses are mocked; generated
  images contain only small color fields. No real provider content was fetched.
- Input #1872's seven artifact hashes matched the exact fetched commit. Remote
  state, clean starting tree and SSH push dry-run were checked before edits.
  Two existing legal bindings were refreshed mechanically: stagedMediaUpload
  and accountDeletion contract. No client binding request was folded.

Evidence contains raw results and reproducible commands in `checks.txt`.
The final checks record binding integrity, deployment guards, secret scan and
diff hygiene: all357 source bindings match, all three Vercel guards are false,
and21 changed text files pass the secret scan with zero findings. Legal
activation remains false. No build or dependency install,
production mutation, deployment, environment change, phone or user-email action.
R2.2.4 live/installed receipts carry; no new physical proof. Social ledger delta:
none. MAIN UI TOUCHED: no UI files; approved W-10 Main/Look Into provider-import
staging now records provenance. Shared client and native trees unchanged.
Skills used: none.

Full evidence directory:
`/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-provider-gif/`.
Resume order remains in `context.md`.
