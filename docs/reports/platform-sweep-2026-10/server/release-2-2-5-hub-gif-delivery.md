# Release 2.2.5 — W-10 Hub provider-only delivery checkpoint

4 November 2026 UTC. PLATFORM-SWEEP r3, `server-fix-continue`, execution
`server-mw1ecv05-3pu1j`. Base/input #1894:
`33fc8a054aacfbb04d5e8fa3a8ee87f7eb751490`. Source is the commit containing
this report on `server/platform-sweep-22-r`; the handoff names its exact SHA.

## Outcome and limits

**Implemented, source/fixture/disposable-DB:** a Hub send whose attachments are
all verified provider GIFs releases inside the send transaction, after its final
attachment binding and stage commit. This includes text plus GIF, multiple GIFs
and sealed text. The existing release outbox handles publication and the
content-free realtime doorbell. The API wakes that drainer after validating
both fresh and replayed receipts; no direct recipient effects are added.

**Partial:** W-10 / `PS-FUNC-API-073` remains **open**. Mixed Hub messages still
use the existing ordinary assessment path, including their provider GIFs. The
next chunk must isolate those provider objects before claiming Hub L1-only
coverage. Comment GIF routes, public wording, independent review and combined
release/installed proof remain. `HUB_PROVIDER_GIF_RELEASE.enabled=false` stays.
The stage route/receipt and `walkthrough-2026-11-03.1` contract are unchanged.
Pinned criterion: owner directive305, 2.2.5 W-10, 3 November 2026; ASVS 5.0.0
Level 2 external input validation. No finding is closed by this checkpoint.

## Root cause and implementation

The real Hub binding trigger creates a new admission after **each** attachment
insert, accumulating objects from the previous admission. The captured writer
left even provider-only GIF+text held: reproduced before migration35. Releasing
inside that per-binding trigger would release an incomplete mixed message.
Migration35 instead adds one call at the final fresh-send seam of both actual
single and multi-attachment writers. The earlier receipt-first returns remain
byte-identical. All bindings and stage commits must exist before eligibility.
Intermediate revisions are superseded by the existing trigger and never create
release outbox rows.

Hub admission objects have `objectId:null`; their canonical identity is the
private bucket/key, binding and committed stage. The new predicate validates:

- Current message envelope/admission, subject, owner/persona and revision of the
  current stored text and objects; expected database-origin admission, no human
  decision, explicit hold reason, pending target or fabricated assessment.
- Receipt actor, Verse, room, channel and persona; exact ordered stage list;
  binding count equal to object count and distinct private bucket/key pairs.
- Every binding's committed stage, message, actor, target and action; stored
  MIME, size and digest agree across object, binding and stage. No scanned-part
  markers or unsupported capability enters this exception.
- Migration34's original/stored provider proof, owner-bound recent L1 clearance,
  expiry, account availability and known-match fences remain authoritative.

The existing release function rechecks the new predicate alongside its existing
assessment and DM-provider paths. Existing human/restricted/removed/account
rails remain. It sets visibility, skips the final pending media job, writes the
moderation event and one outbox row inside the same transaction. No fake Vision
result, new fanout path, external URL or scan status is returned. A missing or
invalid provider proof does not gain fast release. Ordinary and mixed media keep
normal admission; a stage already unavailable before send is rejected normally.

The send API retains the `admissionHeld` routing flag for all attachment sends:
it means recipient effects belong to the outbox, even when the database has
already released the message. Fresh/recovered safe receipts wake that outbox;
wake or diagnostic failure cannot change a committed result into an error.
Unknown commit, mismatched target or malformed receipt neither wakes nor resends.

## Verification

All tests are isolated; no real images, provider/classifier requests, production
mutations or user actions. The sanitized runner prevents dotenv reads and uses
synthetic loopback credentials. Existing source/installed/live evidence carries
only where unchanged.

- **I, 18/18 disposable PostgreSQL17 checks:** actual captured single/multi Hub
  send functions, allocator/upload/verification functions, admission binding,
  admission record, supersession and release writers. All 41 captured Hub
  stage/binding/receipt constraints and captured column types/defaults are used.
  The pure receipt-array helper comes from its existing repository migration.
  Unrelated account/contact predicates and authority dependency tables are
  isolated fixture definitions; this is not a production schema restore.
  Runtime `service_role` exercises allocation, receipt reads and both sends.
  Tests include prepatch reproduction, reapply, one/multiple identical-byte
  GIFs at distinct keys, mixed ordering, ordinary GIF, sealed text, nonzero
  ordinal, shared Main positive/negative controls, invalid proof/cache, known
  matches, expiry, wrong actor/target, cleanup, authority loss, human/removed/
  restricted/hidden owner, current revision/envelope/receipt/binding correlation,
  no intermediate outbox, outbox-failure atomicity, concurrent replay, private
  helper grants, function drift and nonempty lock-first rollback/reapply.
- **I, 26/26 Vitest in two files:** 12 new service/outbox cases plus 14 existing
  multi-attachment service/model cases. Actual registered Verse release consumer
  and drainer with isolated database/realtime edges; one publication and
  content-free doorbell, resume after failed effect, silent held/removed/missing
  subjects, retry on unreadable state, no republishing revisions, receipt
  recovery and wake failure. Text-only and old routing remain covered.
- **I, 14/14 existing reliable-send service contract checks.** Its legacy
  publication side effect attempts the synthetic unavailable loopback DB and
  logs harmless warnings; no production connection. No test is retired.
- **I, 6/6 actual-worker offline checks:** released Hub per-URL/function/legacy
  jobs and superseded intermediate revisions never classify; ordinary and
  checking controls reach their expected scanner/policy boundary. Worker source
  is unchanged.

Commands from repository root:

```text
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs --script backend-logic/tests/hubProviderGifDelivery.pgproof.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs tests/hubProviderGifDelivery.test.mjs tests/verseB6S2ChannelHubMultiAttachment.test.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs --script backend-logic/tests/channelHubReliableSendService.contract.mjs
python3 docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-hub-gif-delivery/worker-check.py
```

Evidence: `evidence/release-2-2-5-hub-gif-delivery/` contains the proof logs,
catalog readers/results, exact patch pairs and final checks. Initial new test
fixture omissions (two realtime exports and receipt `name`) were corrected to
match the existing contract; no product contract changed to satisfy a test.

## Read-only production catalog

Every exact query/result is recorded in `catalog.json`, `send-catalog.json`,
`supersede-catalog.json` and `preflight-catalog.json`, with reproducible `.mjs`
readers beside them. Each used `rora_audit_ro`, `BEGIN TRANSACTION READ ONLY`,
and `readOnly=on`. Captured 7 + 3 + 1 function definitions/ACL/configurations,
43 columns, 16 triggers and 20 binding/receipt constraints; both new helper names
were absent. Stage columns/21 constraints and other unchanged prerequisite
functions carry from the earlier checkpoints. The exploratory name
`media_safety_record_envelope_v1` was absent; no claim depends on it.
No personal rows, credentials or production writes. These catalog reads do not
prove that the fix is live.

## Migration35 — combined-release proposal entry

Sensitivity: automated private-media admission/release authority, three exact
catalog-bound function patches and two internal SECURITY DEFINER helpers with
fixed search path. No new table/column, existing-table grants/RLS change, row
rewrite, backfill or deletion. D-066 new-table rule is inapplicable; actual runtime
RPC reads and sends are nevertheless proven on disposable Postgres. Existing
Hub stage/proof, receipt and outbox retention is unchanged.

| File under backend-logic/scripts/sql | SHA-256 |
|---|---|
| `PLATFORM_SWEEP_2026-11-04_35_hub_provider_gif_delivery.sql` | `f35439fccdaa066378354b5adc8ae59b213b46a12336a4d77027468a536caf4b` |
| `PLATFORM_SWEEP_2026-11-04_35_hub_provider_gif_delivery.rollback.sql` | `52f8613345d473f3e35adb84e3811156a205fde2b2cccc29f9ad99de40b85724` |

Owner combined grant order: 31 → 32 → 33 → 34 → 35 → remaining reviewed Hub
consumer changes, then reviewed API/worker. All SQL here was applied only to a
disposable database. No new environment variable, dependency or portal build.
The Hub client gate stays disabled until the complete reviewed implementation.

Locks: ACCESS EXCLUSIVE on Main/Look Into/room messages, Hub receipts/bindings/
stages and admissions, before any catalog guard; five-second lock timeout.
Unknown function bytes or missing/enabled-trigger mismatches abort everything.
Three before/after MD5 pairs are in `patched-functions.json`; original ownership,
ACL and function configuration survive the replacements. Internal helpers grant
no execution to public, anon, authenticated, service_role or rora_media_worker;
only the existing SECURITY DEFINER writers call them.

After owner application: verify three patched function hashes, both helper
function definitions/config/ACL, four required triggers and unchanged table
constraints/RLS/grants. Record a backend runtime **read-only** count from Hub
send receipts and stages (names/counts only), plus passive health and the granted
benign delivery proof. No live receipt is claimed now.

Rollback: revert/disable the new API first; apply35 rollback before34. The same
locks precede exact hash guards; restores the prior three writer definitions
and makes helpers inert. Preserves every message, stage, proof, receipt, released
state, event and outbox row. A concurrent UPDATE blocks rollback while a plain
read negative control succeeds; nonempty counts survive, old receipt replay
remains truthful, a fresh provider send returns to ordinary admission, and
reapply restores immediate delivery. No destructive backup prerequisite arises.

## Handoff and continuation

Start check: exact remote base fetched, 10/10 input hashes match, clean tree,
SSH push dry-run succeeds. Read grouped updates together through #1895.
Android #1892 `87853222a0f9e8c191b7b56ee385b8592247c46e` is the chat scroll/jump
checkpoint; no contract or binding request, no client merge. Current code changes
no legally bound source entry; all 357 bindings validate, activationAllowed=false,
all three Vercel deploy guards=false. No build/install/deploy/env/user email.

Next: mixed Hub provider exemption must use bucket/key or stage/binding identity,
not the existing DM objectId+digest identity: equal bytes in different private
Hub objects must stay distinct. Extend worker/result and apply/release correlation
as one coherent change with ordinary-media negatives. Then the five comment GIF
routes and remaining package order W-04/05/06/09/22/24/26, C-PRIV/P3s, calls last
with the encryption groundwork OFF. Exact original walkthrough failure remains
uncorrelated; public wording must name the provider exception before shipping.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0; no reversals owed.
Skills used: none (repository/relay workflow only). Production and phones remain
R2.2.4. No independent review, installation or owner acceptance is claimed.
CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this
report's source commit.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-hub-gif-delivery.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-hub-gif-delivery/
