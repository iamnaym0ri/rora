# Independent server review: c00ed655

25 October 2026, VERSE-B6S2 revision 2. Task `imac-review-server`, execution `imac-mvoeyh45-cbm5p`, input #788 / `16f9eafd-6dbd-4987-a9ca-b834caa76134`.

**Verdict: changes required.** Reviewed exact fetched `server/verse-b6-s2` commit **c00ed65547704e1667e40c4a3dece763d81294a5**, strictly the delta from **d55c902b4a9d8b5db5827dee58c0af9032573c28**. Four new findings below. Prior **SR-D55-01–04 remain open**; they were not retested or duplicated. This is a source/fixture review, not an installed, production, release or owner-acceptance verdict.

## Findings for the server

### SR-C00-01 — P2 function: a single remaining attachment in a nonzero slot cannot send

**CP-08 / W-2 / C6-S2-W2.** `backend-logic/verseArch/channelHub/send/reliableSendModel.js:47` selects v2 only when the ordered stage list has more than one member. The new staging schema accepts slots 0–15 and explicitly says slots are not reused (`attachments/attachmentSchemas.js:13`). The unchanged v1 SQL still requires `s.ordinal=0` (`scripts/sql/2026-09-13_protected_conversations.sql:102`).

After staging two files and removing the first, a sole verified file in slot 1 is valid under the advertised staging contract but is routed to v1 and refused with `R4B04 channel_hub_attachment_stage_unavailable`. Replacing a removed file can reach the same state. This is a newly supported path, not an old-client slot-0 regression.

**I, disposable in-memory SQL:** loaded the existing v1 definition and exact forward migration; a verified, unexpired, matching slot-1 stage fails through the model-selected v1 path. Control: two verified nonzero slots commit through v2 in requested order. See `migration-boundaries.txt` and its executable probe.

**Required:** support a singleton from any valid staged slot while retaining old-client/old-database compatibility and action identity. Update the RPC-selection contract and prove remove/replace-to-one, ordinary slot 0, replay and unmigrated-database refusal. Do not silently restage or change the operation ID.

### SR-C00-02 — P2 integrity: the receipt CHECK accepts malformed arrays

**CP-08 / W-2.** `backend-logic/scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.sql:92` promises 2–5 distinct, non-null IDs and a matching legacy first ID. The CHECK at lines 95–99 accepts:

- an empty array (`array_length` and first-ID equality yield NULL; SQL CHECK permits UNKNOWN);
- duplicate IDs, because uniqueness is not checked;
- a two-ID array with NULL `attachment_stage_id`, because the equality again yields UNKNOWN.

**I, disposable in-memory SQL:** an exact extraction of this CHECK on a temporary table accepts all three invalid rows. Controls accept a valid distinct pair and legacy NULL array, and reject a one-ID array. These are three failed assertions, not passed negatives. The v2 function independently validates its inputs, so this finding **does not establish a public API authorization bypass**. It establishes that the durable invariant and migration comments/receipt are false for other writers or future code.

**Required:** enforce the stated invariant with explicit NULL-safe conditions, including distinctness, or narrow and justify the invariant if enforcement belongs elsewhere. Add direct constraint negatives to the disposable PostgreSQL proof; refresh the forward migration hash and release receipt. No production application was attempted by the reviewer.

### SR-C00-03 — P2 truth: a long monitoring outage becomes “never checked”

**CP-06 / LG-ALL-DIAG-02 / C6-S2-HEALTH.** `operationalHealthDiagnostics.js:786` takes `lastCheckInAt` only from the selected coverage window. `platformHeartbeatCoverage.js:138` excludes ticks outside that window. `operationalHealthDiagnostics.js:903` maps a missing last tick with incomplete coverage to `never`.

**I, real coverage and health builders over fixtures:** at 26 October 12:00 UTC, a retained heartbeat from 25 October 11:00 UTC is 25 hours old. In the 24-hour view, selected coverage is incomplete with no tick, while retained coverage correctly has that heartbeat. The real serializer returns `monitoring.state="never"`, NULL last check, and “Rora hasn't checked this Verse yet.” Expected: stale monitoring with the known last check. The verdict remains `unknown`, which is correct; this finding concerns the false explanation and missing last-check evidence. A fresh in-window check remains `current` in the control.

**Required:** separate latest known heartbeat from selected-window coverage, and distinguish no recent tick, no retained history and failed reads. Add a real builder/serializer fixture for an outage longer than the selected window, not only a direct `summarizeHealth` call.

### SR-C00-04 — P2 truth: a failed pending-upload read looks exactly like none

**CP-05 / LG-ALL-res-04 / C6-S2-RES-PENDING.** `verseResourceService.js:617` logs the pending-upload query error and returns `[]`; `listResources` then returns success with `pendingMine: []`.

**I, real HTTP route/service/model with isolated tables:** the uploader first receives their one held upload. Faulting only the held-row read, while the ordinary shelf read succeeds, returns HTTP 200 and `pendingMine: []`. The entire response body is identical to a subsequent successful read with no own held upload. The client cannot distinguish failure from absence, so the upload again disappears without an explanation.

**Required:** retain the usable shelf if desired, but expose a typed unavailable/partial state for pending uploads (or fail the request truthfully), with a matching contract and fixture. Do not broaden access to another uploader's held rows.

## Reviewed boundaries and remaining proof

| Area | Evidence and outcome |
|---|---|
| Own held uploads | C + I: uploader ID is enforced in the query and again per row; another manager's held item is absent. Later/scoped lists omit the first-page supplement. Error-state defect is SR-C00-04. |
| Managed images and paging/search | C + I: exclusion is supplied to both list queries and checked again per row. Five ordinary resources traverse two-item pages once; search and cursor binding pass. Existing generic-route mutation and byte guards are outside this delta and carry their prior scoped evidence. |
| Metrics | C + I: Reader/Showcase rooms, pins and channel-request envelopes become `not_applicable`, with slices removed; real Channel Hub metrics remain. No new permission exposure was found. Client rendering is a separate round. |
| Publication and shelf refresh | C + I: publication route passes the runtime-path gate and emits the real publication signal; attach/detach/create placement scopes and affected serializer fixtures pass. |
| W-2 authority | C + supplied I-PG: v2 keeps the canonical actor/channel authority check, stage ownership/action/expiry validation, ordered replay identity and transaction boundary. EXECUTE is revoked from PUBLIC/anon/authenticated and granted to service_role. No relaxation found in these inspected paths. |
| W-2 compatibility | C + I: missing v2 maps to typed HTTP 503; old slot-0/zero-attachment sends retain v1. The broad claim that every 0–1 send is compatible is limited by SR-C00-01. The installed client source still has `CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles = 1`. |
| W-2 hold and byte access | C: the existing attachment trigger builds a cumulative admission envelope, and the patched byte-target function retains the held/refused admission gate. **Not independently proven with the real trigger chain.** The supplied PostgreSQL harness creates a minimal `media_admissions` table and does not install admission triggers. Its 25/25 cannot certify cumulative hold/release across all attachments. |

Before W-2 enablement, the server should extend its disposable PostgreSQL harness with the real admission/supersession triggers and storage doubles: multiple bindings remain held, each byte route refuses while held/refused, and only the admitted outcome exposes every attachment. Keep the owner's live receipt and release check as separate prerequisites. This is a known evidence gap, not a newly demonstrated leak; no real upload/send or moderation action is requested through the relay.

## Migration and evidence receipt

The delta adds one forward and one rollback SQL file. The forward migration has no table/column deletion, row rewrite or backfill. It **does replace CHECK constraints using DROP CONSTRAINT**, so “no DROP” in the handoff should mean no data-destructive DROP, not literally no DROP statement. Sensitivity is correctly called out as existing-table constraint changes and SECURITY DEFINER function patches. Applying to production still requires the owner's release grant in the direct session.

- Forward SHA256: `7386eb3227436a0bbbe7bee2d320c6a015785beb3538f9278271f2dfa34b1cd6`.
- Rollback SHA256: `9d314a2d6c039af4632e1f0a2b7ee95413db91bab6d86ba4e4af9dd1c1eb7600`.
- Rollback source refuses before changing anything if any stage/message uses a nonzero ordinal or a receipt has the new list. It retains the receipt column. An API rollback does not remove schema/storage changes. The supplied PostgreSQL 17 proof covers its refusal and empty-database restoration; this review does not relabel that supplied run as its own.
- All seven input artifact hashes match. All three changed legal source bindings match; `activationAllowed=false`. The 36-file delta has no shared-client, native, admin or dependency-manifest changes.

| Verification | Result | Ownership / limit |
|---|---|---|
| `verseB6S2ResourcesAndHealth`, `verseB6S2ChannelHubMultiAttachment`, `verseB6S2ContractFixtures` | **39/39 pass** | Independently run, exact source, inert fixture environment. |
| Independent SQL boundary probe | **4/8 pass; 4 fail** | Singleton-slot defect plus three invalid CHECK rows; all failures retained. |
| Independent HTTP/health boundary probe | **1/3 pass; 2 fail** | Fresh control passes; long outage and held-query failure reproduce SR-C00-03/04. |
| Server PostgreSQL 17 W-2 harness | **25/25 reported** | Supplied hashed artifact; not independently rerun on Docker here. Admission triggers omitted. |
| Whole backend vitest | **2655/2661 reported**, versus 2616/2622 base | Same six failures reported by server; neither rerun nor renamed PASS. |
| Freeze 9603 and unchanged guards | Prior/source-equal evidence carried | No regeneration or repeated full review. |

The independent SQL probe uses isolated **PGlite 0.5.11 / PostgreSQL 18.6 WASM in memory**, not Docker PostgreSQL 17 or a production catalog. It loads the harness's baseline tables/functions and the exact forward migration, omitting only `CREATE EXTENSION pgcrypto` because `gen_random_uuid` is built in. It does not model storage, network, concurrency or the full media-admission chain. Tool package identity is in `source-receipt.json`; no product dependency was added. [PGlite documentation](https://pglite.dev/docs/) describes the in-memory engine. Raw failures and reproducible probes are retained together.

## Register proposals and handoff

- **CP-05:** LG-ALL-res-01, -08 and -10 server contracts reviewed in this slice; client/write-coverage limits remain. LG-ALL-res-04 stays open for SR-C00-04; do not advance its complete behavior to reviewed.
- **CP-06:** LG-ALL-HOME-01, LG-ALL-INS-01 and LG-ALL-DIAG-01 server changes reviewed; client adoption remains. LG-ALL-DIAG-02 stays open for SR-C00-03 and the existing O16 live-cause read.
- **CP-08:** W-2 remains in progress; do not advance it to reviewed/dependency-live. SR-C00-01/02 and the admission-trigger proof must be addressed before enablement. Coordinator owns canonical row updates; SR-C00 labels are review-local findings attached to those rows.
- Prior SR-D55-01–04 remain open unchanged. No owner action is required for these source/fixture repairs. Server should batch the fixes, contracts and evidence into one successor; re-review only that delta and its consumers.

**Skills used:** Impeccable `08d5b470495d242ca0470f4aeae1956c3a074f83`, `harden` error/edge-state checks and `operate` evidence boundaries, read as text from the previously verified 123/123 kit at `/Users/josh/rora-verse-design/kit-2026-10-18/rora-verse-claude-design-kit/`. Decision changed: test failed reads versus empty lists, retained versus selected freshness, and SQL NULL behavior instead of accepting only happy-path fixtures. Artifacts: the two independent probes and their raw output. Validation: six failed boundary assertions grouped into four findings, with five passing controls across both probes. No UI edit or skill launcher/hook execution.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.** No product edits, phone use, build, install, production access, environment change or deploy. Phone preservation/build receipt remains the earlier #782 receipt, not a fresh claim. The parity gate is still pending android's successor round. Context is `docs/batch6/agent-context/imac.md` at this report's pushed iOS commit (exact hash in relay).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-c00ed655.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-c00ed655-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
