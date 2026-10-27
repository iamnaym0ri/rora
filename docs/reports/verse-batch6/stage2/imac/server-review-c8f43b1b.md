# Server delta review: c8f43b1b

26 October 2026 UTC. VERSE-B6S2 revision 2, `imac-review-server`, execution `imac-mvok9o05-bpcaq`; input #830 (`81e488fe-9461-4373-a4bd-339684cb4c88`).

**Verdict: changes required.** The analytics permission change and the upsert test helper pass this delta review. The new write-proof inventory overstates coverage for several controls (SR-C8F-01 below). SR-EE2-01..04 also remain open by source equality; this commit predates that review and does not claim to fix them.

Exact reviewed source: `c8f43b1b551bdd80c6b09b3517fc4e2d2031f33b`, `server/verse-b6-s2`. Base: `ee289ddcd7b880909931f262bf6bf01fd7dfef6e`. The remote was fetched, then the exact source extracted under `.b6-builds/server-review-c8f43b1b`. Five supplied artifact hashes match. Only `moderationRoutes.js` changes product behavior; the other executable changes are tests and a test helper. No product edits, build, install, phone access, production read, environment change or migration application occurred here.

## Analytics permission: independently reviewed

CP04-AUTH-ANALYTICS-01, CP-04/CP-06/CP-09; canonical `LG-ALL-INS-01`, `LG-R/C-ANA-01` and role capability editing under `LG-ALL-members-03`.

The two analytics routes now require `verse.analytics.view`, with `403 ANALYTICS_VIEW_REQUIRED` / `reason:not_authorized`. The report queue still requires review. This change has the coordinator's O15 decision and explicitly describes the custom-role access change; it is distinct from SR-EE2-01's unresolved report-decision widening.

| Active actor | Analytics before → after, both routes | Report queue |
|---|---|---|
| Canonical owner | 200 → 200 | 200 unchanged |
| Built-in moderator | 200 → 200 | 200 unchanged |
| Built-in member or outsider | 403 → 403 | 403 unchanged |
| Custom review-only | 200 → 403 | 200 unchanged |
| Custom analytics-only | 403 → 200 | 403 unchanged |
| Custom both | 200 → 200 | 200 unchanged |
| Custom neither | 403 → 403 | 403 unchanged |

**Independent I evidence:** supplied six analytics checks pass (97 unrelated tests skipped). An additional matrix runs the real HTTP routes on both exact sources in Reader, Channel Hub and Showcase fixtures. Custom roles are created using the real owner PUT /roles validation. It includes all unique built-in spellings/aliases, withdrawn spellings, unknown/empty spellings, canonical owner and outsider; membership states active, inactive, left and banned; and custom roles with both/neither/one permission plus a revoked role id.

The final matrix contains **246 actor/recipe/state rows and 738 HTTP reads per source**. All **186 built-in/control rows** retain their access. Only the six active review-only/analytics-only recipe rows change analytics status; all **246 report-queue outcomes** are unchanged. Inactive, departed, banned and revoked custom roles stay refused. Active actors refused by the analytics gate receive the named code; an earlier membership refusal retains its existing shape.

This proves the changed gate, not the usefulness or completeness of each recipe's metrics. Fixtures use synthetic data. Android still needs the already requested `ANALYTICS_VIEW` gates on the stats commands and `ChannelActivityPage`; that client half is not reviewed or installed here. Shared authority copy and labels require the coordinated source update already named by the server.

Evidence: [matrix comparison](server-review-c8f43b1b-evidence/matrix-comparison.json), both measured JSON matrices, [reproduction addition](server-review-c8f43b1b-evidence/analytics-matrix-addition.mjs), and raw `.txt` logs.

## SR-C8F-01 — P2: the inventory cites different operations as write proof

CP-05/CP-07/CP-09. Canonical rows: `LG-R-recipe-01`, `LG-S-recipe-01`, `LG-ALL-SVC-01`, `LG-ALL-design-02`. Proposed state: **reproduced evidence mismatch**, not a newly proven product defect. The canonical register remains coordinator-owned.

The inventory correctly counts **37 SOURCE-WORKS rows**, split into 20 writes and 17 reads/navigation. However, the following write entries do not have the stated operation → persistence → fresh-read proof in their cited tests:

| Inventory claim | What the cited proof actually establishes | Required correction |
|---|---|---|
| Reader “Publish a new work”, `readerWorkMutationPgProof` 13/13 | Mutates **seeded existing works**. `2026-08-04_reader_work_mutation_authority.sql:57` accepts only edit, feature, archive and restore. The proof seeds `rora_posts` at `readerWorkMutationPgProof.mjs:129`; calls thereafter update those rows. | Name creation/publication as an outstanding write proof, or link an existing proof of the actual create path and fresh read. Existing-work mutation tests do not prove publication. |
| Showcase “Add a new work”, `showcaseWorkMutationPgProof` 26/26 | Mutates seeded works and reads aggregates. `2026-08-08_showcase_work_mutation_authority.sql:71` accepts only edit and feature. | Same correction for the actual creation path. Calling this merely “function-level rather than route-level” understates the gap: the function does a different operation. |
| Add-ons attach/pause/resume/detach, `serviceBindingOutletPgProof` 16/16, labelled I-PG service | Calls the database function directly (`:24`). It proves attach/detach effects and refusal cases. The only pause calls (`:208`, `:216`) are expected refusals; there is **no successful pause or resume**. Successful attach state is asserted from the function response, while fresh reads inspect audit/related tables rather than the binding state itself. | Label it function-level; keep successful pause/resume and fresh binding-state reads as gaps unless a separate exact proof is supplied. Do not present the four-operation lifecycle as covered by this one result. |
| Verse search image, partial credit for C6-S2-POS / `verseB6S2CommandPanelSettings` | L13 explicitly covers **hero/background position**. At `:201` it refuses the search slot. The successful case at `:211` checks arguments to a **mocked request bridge** (`:68`), which returns a canned answer; it does not write and freshly read persisted config. | Retain the named search upload/admission gap, but remove the unrelated position proof from this row's write credit. Attribute the L13 fixture to its actual slot and bridge scope. |

These are source-verifiable mismatches in a **new inventory**, not failures of the historical suites. Keep their original pass counts; correct the coverage claims. The server can cite stronger existing evidence or name the remaining gaps and prerequisites. No new product patch follows from this finding alone.

## Requested write-proof spot checks

Reviewed all 20 write entries against their cited proof families. The following changed cases contain actual product calls followed by separate SQL reads; their PostgreSQL 17 execution remains **server-provided**, not independently rerun on this iMac:

| IDs / proof | Verified source chain and boundary |
|---|---|
| `LG-ALL-members-06`, M5–M7 | `moderateChannelHubMember` unmute/ban/unban → membership mutation → `membership()` issues a fresh SELECT of status and metadata. M5–M7 at panel proof `:434` onward; M1–M4's unchanged proof carries. This is a service/route-function path, not full Express middleware execution. |
| `LG-C-recipe-01`, C1–C7 | Real room/channel handlers → fresh SELECTs after create, rename, policy change and archive; channel origin is checked against the active instance. Moderator/invalid-policy/last-public-room negatives remain. Models supply the test table shapes; live schema equivalence is not established. Resource-link cleanup on archive is explicitly outside the fixture. |
| `LG-C-mod-03`, resource P10 | `patchReport` remove target → independent SQL reads report and resource status → member list excludes it. Restore → independent resource status read and action count. This proves clean-resource target changes at service level. It does **not** close the report race, held-resource replay or authority findings from #832. |
| `LG-ALL-members-10`, F1–F2 | Real report route's final handler → new report SELECT → duplicate count/id read. Auth/rate-limit/schema middleware are not all executed by the final-handler harness. |
| `LG-ALL-res-06/-09`, P8–P9 | Real resource/report services → archive/report/action SELECTs and fresh member list → duplicate count. Storage doubles and service-level authority boundaries remain as documented. |
| `LG-ALL-SETUP-01/-03`, S1–S3/P1–P3 | Real setup/pin handlers → separate task/pin queries; repeat upsert leaves one row; unpin reads absent; denied requests retain no-write checks. |
| `LG-ALL-AUD-04`, members-03/-05/-11, C-recipe-04, res-03 | Existing L/R/I/P7 writes have separate persona/membership/governance/invite/resource reads. Earlier scoped passes carry; no historical suite rerun. The role-removal migration and fallback limitations remain unchanged. |

Some test descriptions list more fields than their assertions compare: M5 does not explicitly assert `muted_at` absence, C2 does not compare the retained topic, and F1/P1 do not compare every text field named in their titles. The rows are read afresh, so this does not invalidate the write/read chain, but field-level coverage should be described narrowly or assertions completed when those proofs next change.

**Named design gaps confirmed:** search image upload → storage/admission → fresh visual read is absent; legacy Customize/Reset's actual admin-config route → fresh `builder_config`/`compiled_payload` is absent. The generic Config Core SQL write/CAS tests are valid lower-layer evidence for design-05/06, not route completion. The additional gaps in SR-C8F-01 must join those named limits.

## Test helper and source boundaries

`tests/helpers/pgRestSubset.mjs` is referenced only by test code; no production import exists. Its new upsert builds a parameterized `INSERT … ON CONFLICT`, merging sent non-key columns or doing nothing for duplicate-ignore. Missing conflict targets and invalid identifiers refuse. The setup-task model uses the supported explicit composite key.

Independent helper probe: **6/6** on existing **PGlite 0.5.11 / PostgreSQL 18.6 WASM**, in memory: insert/fresh read; merge with omitted column retained; duplicate-ignore; distinct composite key; missing conflict target; invalid conflict identifier. This validates the proof helper's used SQL behavior, **not** a production PostgREST implementation, RLS/runtime identity, or a Docker PostgreSQL 17 run. No new dependency or database socket was used. [Probe and result](server-review-c8f43b1b-evidence/upsert.json).

SQL migrations, shared authority, managed-resource implementation, report service, channel-grant implementation and legal tree are unchanged. `activationAllowed=false`. The analytics-only route diff leaves report PATCH authorization unchanged, so SR-EE2-01 carries. SR-EE2-02..04 and the legacy-invite-expiry wording limit likewise carry without rerunning their original failures. SR-CE9-01's reviewed logging repair carries. [Source map](server-review-c8f43b1b-evidence/source-boundaries.json).

## Results and next action

- **I, independent:** analytics 6/6; additional matrix 1/1 on each exact source plus comparison of all 246 rows; unrelated cases skipped. An initial expanded current-source matrix attempt failed on an unexpected 401 before recording the actor/route identity; the instrumented serial rerun completed all 246 rows. The original failure is **unexplained and retained**, not relabelled PASS. A separate invocation used the wrong working directory and failed before loading tests; its raw environment error is also retained. No product defect is established by either attempt.
- **Isolated SQL, independent:** helper 6/6 in PGlite, with its engine distinction above.
- **C:** five input hashes, 37-row inventory count, all write-proof source mappings, protected-source equality and test-only helper use.
- **Server-provided I-PG:** panel 58/58, resources 53/53 and the historical proof-family counts in turn 10. Their six initial harness failures are retained/classified by the server as fixture errors. No recategorization as product passes here.
- **Carried, not rerun:** whole backend 2743/2749 with six inherited failures; freeze 9603 and contract suites; earlier source-equal review outcomes. No P2, installed, production or owner-acceptance evidence.

Propose CP04-AUTH-ANALYTICS-01's **server half → reviewed**; client half remains pending. SR-C8F-01 → reproduced evidence mismatch under the four canonical rows. Do not promote whole settings from these proofs alone. Server: correct the inventory and attach exact missing proof or explicit dispositions, alongside the already requested SR-EE2-01..04 repairs. This review needs no owner action. The unrelated phone XCTest blocker #826 and pending CP-02 design gate remain unchanged.

**Skills-used:** Impeccable `08d5b470`, text-only *harden* permission boundaries and partial/error states informed the before/after matrix with both/neither permissions and revoked/inactive roles; its error-handling discipline also kept the initial unexplained failure and the proof-level limits visible. Artifacts: matrix, inventory audit and helper SQL probe; validation stated above. No launcher/hooks and no native UI edit.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.** One context file, `docs/batch6/agent-context/imac.md`, updated at this report's publication commit. Only reports/context/iMac index changed; all five inherited untracked groups remain.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-c8f43b1b.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-c8f43b1b-evidence/

/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
