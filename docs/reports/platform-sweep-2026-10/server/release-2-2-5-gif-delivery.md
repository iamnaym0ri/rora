# Release 2.2.5: W-10 transactional provider-only DM delivery

Source base: `75b5252448c1b376f841a330c84d24a38e3e1f5b` (#1880).
Task: `server-fix-continue`, execution `server-mw1by6jw-43bka`, attempt1.
Criterion: owner PLATFORM-SWEEP 2.2.5 W-10 directive305, pinned 3 November 2026;
ASVS5.0.0 Level2. Finding PS-FUNC-API-073 remains OPEN, partially implemented.

## Outcome and limits

Implemented on source and disposable PostgreSQL: migration32 consumes migration31's
private provider provenance for provider-only Main DM and Look Into DM media. The
existing message-insert transaction records the admission and releases it through
`media_safety_release_v1`. The same writer sets visibility, updates moderation,
creates the unique release outbox, and arms Main push delivery. No fabricated Vision
assessment is written. The normal admission job is created and marked skipped in
that transaction; a worker cannot claim it before commit. If clearance expires
before the record trigger, the ordinary pending job survives instead of stranding
an admission. Ordinary jobs for a released admission also skip media processing.

This is a DATABASE checkpoint, not completed W-10 and not an immediate-delivery
claim for an installed app. No JS handler or worker implementation changed.
PostgreSQL INSERT RETURNING still returns the original held row even when its AFTER
trigger released it: a concrete fixture proves this. Next work must correlate the
released ledger and re-read the authorized current message for fresh API responses,
including Main forward/legacy Look Into. The existing staged Look Into receipt
already returns committed/refreshThread instead of a message projection. Client
route gates remain disabled on old R.

Mixed attachments deliberately retain the ordinary admission path in this chunk;
the provider item in a mixed admission has NOT yet gained its L1-only exemption.
Native room/Hub and all comment GIF routes remain to implement. No posts, slots,
capability requirements or general assessment predicate were changed. Existing
text checks, explicit hold_all, human actions, restricted child-safety cases and
unavailable owners still prevent automatic delivery. Provider-specific public
wording must be aligned before the combined release; no legal text activated.

## Authority and receipt guarantees

`media_safety_provider_gif_only_v1` is service/worker-only, SECURITY DEFINER with a
fixed search_path. Every admission object must match a live, owned stage, owned
object, provider proof, stored digest, MIME, byte count, bucket and object key.
Scan parts and any non-image entry disqualify the exception. Migration31's reader
rechecks owner, original/stored known-match fences, stage lifecycle and 24h expiry.
The proof's matcher set is the exact immutable set used at the by-ID stage's L1
check; no client flags, URLs, provider labels or invented provider ID grant it.
There is no new matcher-set policy in32:31's recorded-stage/cache policy carries.

The normal suitability predicate is unchanged. Only the existing release writer
accepts this separately checked provider-only proof, alongside its existing
assessment route. Its human/restricted/account and state guards still run. No
ordinary upload can acquire provider provenance through this function.

The staged Look Into commit's existing hold guard now accepts a proven provider
release bound to the same admission, subject, owner and visible message. Its
stage publication check, contact/membership gates, advisory lock, request verifier,
receipt-first replay and unknown/no-resend rules remain. A missing finalizer still
rolls the entire operation back, including delivery effects. A receipt retry after
stage expiry returns the original receipt without consulting or rescanning bytes.

The migration refuses drift in any of THREE touched function definitions. Before
patching it also requires the real enabled message hold/record triggers and the
normal admission job trigger. No direct table privilege or existing function ACL
is expanded. The generated replacements are auditable in patches.json and
patched-functions.json; generate-patches.py reproduces only those patches.

## Verification

Proof source I/disposable-DB: `backend-logic/tests/providerGifDelivery.pgproof.mjs`,
postgres:17 already cached. 22/22 checks pass as runtime `service_role` where applicable:

- Captured live three-writer baseline, provider held before32, drift refusal,
  disabled-trigger refusal, apply and reapply with exact resulting definition hashes.
- Main and legacy/staged Look Into releases retain text; no claimable L2 job,
  no suitability assessment, one outbox; Main has one push job and one clear event.
- Idempotent release and staged receipt replay, including an expired stage.
- Ordinary GIF/PNG, mixed media, unknown URLs, forged provider flags, wrong owner,
  expired proof, new original/stored known match, deleted object, unavailable account.
- Exact object identity/key/MIME/size/digest controls, empty objects, other subject
  types, priority capability, scan parts, prior assessment, human decision and slots.
- Explicit hold_all, prior text refusal, restricted case and human action preserved.
- Expiry between job creation and record handling preserves a pending recovery job.
- Transaction abort and outbox failure roll back all new message/admission effects;
  the same provider proof remains usable after the failed transaction.
- Missing stage finalizer rolls back; clients cannot invoke the new predicate.
- Nonempty lock-first rollback waits for an active writer, with an ordinary read
  as a negative control; delivered rows/outbox retained; exact original writer
  definitions restored; new media holds normally; forward reapply restores delivery.

Fixture limits: real captured admission construction/reference/record/release and
staged commit functions; minimal table schemas; explicit local account/contact and
stage-finalizer doubles; no whole-database permission, real provider or phone claim.
Supporting captured restrictions from the earlier CS6 fixture carry. The actual
current release guard is loaded from this turn's read-only catalog.

Proof source I/offline: worker-check.py executes the actual two worker functions by
AST extraction, without bootstrapping or importing environment configuration. 5/5
checks cover per-URL and stale-function jobs for released admissions, legacy fallback,
an ordinary scanner positive control and a checking-policy negative control.
No media, provider traffic or real report input was used. Worker source is unchanged.

Fresh proof C/live READ ONLY: catalog.mjs (14 functions,53 columns,trigger definitions,
2 prerequisite table names); helpers-catalog.mjs (6 definitions);
references-catalog.mjs (1 definition); reference-chain-catalog.mjs (2 definitions).
Every exact SQL query and result is recorded in its corresponding JSON. All sessions
are `rora_audit_ro`, transaction_read_only=on, repeatable-read transactions rolled
back by ro-client.mjs with RORA_SWEEP_REQUIRE_AUDIT_ROLE=1. No backend .env fallback.
Names/definitions/counts only; no user rows or secret values. Migration31/32 are not
live. No new live smoke, install or owner acceptance is claimed. R2.2.4 receipts carry.

## Combined-release grant entries (not executed here)

Migration32 sensitivity: HIGH, automated moderation/release authority on existing
DM surfaces. Owner's migration preapproval covers preparation; production application
is exclusively part of the combined owner grant after independent review and all
remaining W-10 integrations. No row rewrite, backfill, deletion or lossy schema step.
Apply31 then32 before the completed API version. Capture live trigger/function
catalog and ACLs, prove the backend runtime RPC read (D-066 for31's new table), and
verify reviewed function hashes plus same-owner benign generated provider-path
behavior under the authorized release checks. No new environment variable is needed.

Rollback API first; apply32 rollback before31 rollback.32 takes table locks before
changing authority, restores all three prior definitions exactly and disables the
new helper while retaining its signature. Delivered messages, admissions, provider
records, events and outbox rows are preserved. No DROP or row delete. A lock or drift
failure aborts rather than guessing. Historical data backup is not consumed because
there is no destructive step. Normal media screening resumes for subsequent sends.

- `PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.sql` SHA-256 `77a19af8d68f4eaf6d3a43a60311b8d298dc3e60dcc1947597be94f067466996`
- `PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.rollback.sql` SHA-256 `d8daa7a463ed7d9c03dc02ffb3fd592fb35bce0f9da6d80ba2d2d51ffa11fe07`

## Handoff controls

Start check: prior #1880 delivered; clean branch and remote exact75b525244, SSH push
dry-run passed, exact input fetched,8/8 input artifact hashes matched. Inbox read
once through1881, grouped android#1876/#1878 consumed. Android fa8c6235 has the Hub
provider-stage client behind HUB_PROVIDER_GIF_RELEASE.enabled=false; no new binding
request to fold. No uncertain mutation replayed.

MAIN UI TOUCHED: none (database-only Main DM behavior authorized under W-10).
SWEEP-SOCIAL ledger delta:0; no social action. Skills used:none; no listed skill fits.
No build/install/check_go action, deploy, production write, environment change, user
email or phone action. Vercel deployment guards and activationAllowed remain false.
All earlier source/installed/live evidence carries only within its original limits.

Next: fresh API response projection and released outbox wake, mixed provider/media
isolation, Hub stage and comment routes; then W-04/05/06/09/22/24/26, C-PRIV/P3s,
calls and encryption groundwork OFF last. W-06 www direct200 association remains
pending. No completed server-source or release gate is advanced by this checkpoint.

Evidence: docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-gif-delivery/
Context: docs/reports/platform-sweep-2026-10/server/context.md in the containing commit.
