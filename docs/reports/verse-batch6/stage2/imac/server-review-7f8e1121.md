# Server delta review: 7f8e1121

**Verdict: REVIEW-PASS on `7f8e1121d28490f77ad441bb15dcae9ee9153d5c`, with one nonblocking evidence-classification correction.** This is a desk review of `174f0b6a3b2d4ec0e696ac98736472eac7d8b261..7f8e1121d28490f77ad441bb15dcae9ee9153d5c`, bound to android client `aa9a7b8aedfb82dc80b20d48319fed6275672df6`. It is not a client-round verdict, phone observation, release approval or owner acceptance.

Task: VERSE-B6S2 revision 2, `imac-review-server`, execution `imac-mvpkwt56-y6gy8`; input #883 / `1b8e3b64-33b6-4ac7-a44e-040c8643bcfa`. Review parent on the iMac: `bd0762130e2ec5d84a013fdc98782512285ef6f9`. Published report/context commit is in the handoff.

Evidence: **C** = source/contract inspection; **I** = isolated execution of pure source readers and fixtures. No new **P2**, **D** or **O** device/acceptance evidence. The supplied server test record is attributed separately below. Test labels `P1`–`P5` are scanner case names, not phone proof.

## Scope and source preservation

- Fetched both remote branches; all seven supplied artifact SHA256s match (`input-hashes.json`).
- The server delta is exactly eight files under `backend-logic/tests` and eight documentation files. Runtime authorization, serializers, storage/media operations, schemas, migration SQL and legal bindings are unchanged. Earlier exact-source passes therefore carry; no repeated production/disposable-database sweep was needed.
- Isolated source composition: `git archive aa9a7b8a` client/shared files plus exact `7f8e1121` backend, under `.b6-builds/server-review-7f8e1121/combined`. A second snapshot uses `be8ec9bf4de71ce2c5e3f7ef3ccbc9c416255dc1` client with this backend.
- No product files changed, no build/install, no phone/production connection, no migration application, no frozen-baseline write. Five inherited untracked groups remain untouched. The iPhone's last installed receipt remains historical, as recorded in the context file.

## CP03-FREEZE-04 reconciliation

**C/I: accepted as the intended CP-04 freeze.** Independent JSON traversal finds exactly 164 non-line paths in the two changed snapshots. Applying only the supplied classification's values to the prior JSON reproduces the new JSON, including retained line metadata on existing command rows. The other three frozen files are identical. This supports the documented reconcile path; it is not evidence that an unobserved shell command ran a particular way.

The actual provider/scanner output is semantically equal to the new frozen files. The freeze passes **9813/9813**, operations **18/18**, and isolation reports **17 clean**. The inventory has **207**, up from 202:

| Intended change | Trace checked in aa9a7b8a |
|---|---|
| Reader and Showcase invite mint and ledger; Showcase report-wall | `providers/inviteCommands.js`, `readerCommands.js`, `showcaseCommands.js`; exact five additions and payload destinations |
| Invite declaration plus capability | `buildDeclaredInviteCommands` first requires `ACCESS_MANAGE`, then filters each ID through `declaresControl`; no new/stored-manifest inference |
| O9 access requests | `channelHubCommands.js`: `SETTINGS_MANAGE`, `enabled: isOwner`; `ChannelAccessPage` owner read gate remains |
| Reader report archive | both stored declaration and `MODERATION_REPORT`; guests/visitors/missing not emitted |
| Members confirmation | one generic action page, Review change → Confirm change; role removal has its own removal page; the scanner records `setConfirm`/`setRemoving` |

### SR-FREEZE04-MIX-01 — nonblocking classification correction (P3)

The supplied classification says **93 intended + 71 scanner**. All 71 *paths* are changed by the new scanner on the earlier client. However, **70 values** equal that earlier-client output; **one array contains a further CP-04 contribution**:

`destination-behaviour.json → sheets.commandPanel.http.direct`

The new scanner on `be8ec9bf` derives 14 request templates there. On `aa9a7b8a`, it derives 16: additionally `GET /verses/:x/invites` and `GET /verses/:x/rooms`. CP-04 adds a `createControlRecovery(...)` call to `ModerationReportsPage.jsx`; the recursive scanner now reads that existing helper's branches. The helper already contains these routes on the earlier client. These are conservative source-reader results, not proof that this report page executes the invite/room branches at runtime.

Thus the precise classification is **93 intended + 70 scanner-only + 1 mixed + 0 unclassified**. No unsupported endpoint, unexpected command, permission change or wholesale regeneration was found. **Nonblocking for this source pass.** Server should annotate the mixed array and qualify the “71 scanner corrections” value-equality claim in its next substantial handoff. No client edit or freeze-value change is requested.

The strict value-equality assertion fails and is retained in `reconcile-strict-value-equality.log`. The independent proof records the mismatch rather than renaming it a pass: `reconcile-proof.json`, `reconcile-proof.py`.

## Scanner and source-contract review

**Scanner (I): 12/12 supplied cases independently rerun.** P1/P2 resolve the base constant, two conditional endpoint branches and the URL identifier. P3 finds the review states. P4 sees inline state; P5 accepts optional emission/single quotes. N1–N5 still reject their true-absence fixtures: false-only confirmation state, logged-only error, undefined URL, unrelated call and lowercase intent.

**Additional pure probes (I): 13/13.** These execute the exact new member confirmation predicate against the actual source and five mutations: direct send, third send site, missing confirmation render guard, skipping the action page, and a non-submitting confirm button. All five mutations fail the predicate. The probes also verify the split Members section's six actual request templates, no absorption of its role writes/confirmation into the parent destination, catch/visible-notice detection without `CommandTaskState`, success-only notice rejection, owner-gated historical opt-in, custom review-only/resolve-only refusal, and final-report resource actions that omit status/note rewrites.

The scanner remains a bounded source heuristic. Seeing a setter or task-state component does not certify every runtime path or visible outcome. Actual touch/keyboard and per-setting operation proofs belong to the forthcoming CP-04 client-round. No broad claim of complete confirmation coverage follows from these source checks.

| Changed source contract | Independent result and assessment |
|---|---|
| Execution | **146/150**; the exact review-step path and added direct-submit negative pass. Four inherited failures remain. No false green substituted for them. |
| Phase 4 | Real invocation aborts at the known `storedBytes` assertion after 15 passes. An isolated diagnostic wrapper continues after assertion failures: **17 passed, 1 failed**. The three changed assertions pass: precise recipe counts (Reader 6, Showcase 4, others unchanged), reviewStep snapshot, owner-gated historical opt-in. |
| Phase 6 | **38 passed, 1 failed**. The member-report section expression remains restricted to the intended permission; widening the copy search to three actual files does not accept missing reasons. CP04-ROLES-COPY-01 is still red. |

The diagnostic Phase 4 run changes only exception handling, never an assertion; its inherited success-only footer says `17/17` and is **not** a suite pass. The raw failing line establishes the real denominator 18. The unchanged official invocation remains a failure. The initial Phase 4 invocation lacked local Supabase dependencies and failed before tests; its raw log is retained as environment evidence. Reusing an existing dependency tree allowed the real invocation; no dependency installation was performed.

## CP-04 desk check and open findings

**C:** the server desk-check conclusions match the inspected request/gating paths: strict `set_role` with `targetRole`; stable custom IDs; explicit `removeRoleIds` and holder-count display; custom moderation peers under O7; 1–43,200 timeout minutes and 280-character notes; report review **and** resolve; owner access decisions; resource-only remove/restore; and failed/partial grant reads distinct from an empty list. These are source traces, not end-to-end WORKS claims. The 13 probes exercise the two report-boundary claims above.

- **RC-CC6-01:** the prototype's `FixtureReportDecision` passes its `ownerId` prop to both `sendReportChange` and `createControlRecovery`; source correction confirmed. Separately, the actual `ModerationReportsPage` passes `rawPayload?.verse?.owner_user_id` to recovery. These are distinct call sites; the prototype is not production-page proof.
- **CP04-GRANTS-UNAVAILABLE-01:** unavailable grants block withdrawal; incomplete lists have qualified copy and recovery uses the exact grant read. Source check carries the contract distinction.
- **CP04-ROLES-COPY-01 (android, P3):** independently reproduced by Phase 6. Seven rejection reasons lack mapped copy. `CommandRolesPage` ignores `rejectedRoles[]` and uses the generic error message; `ROLE_IN_USE` does not name `roles[]` or reload in its catch path. This remains open for the family round, not a server runtime regression.
- **SR-ROLES-CAS-01 (server, P3):** source-confirmed open limitation. `PUT /roles` accepts an entire replacement list without an expected revision; an editor draft suppresses background reads. Holder protection prevents an unconfirmed held-role removal, but does not protect an unheld role omitted by a stale device. No new concurrency/DB proof run this turn and no fix claimed. Keep a named disposition for CP-09; this source review does not close it.
- **SR-TEST-INH-01:** the Execution four and Phase 4 `storedBytes` failures reproduce here. Interpretation's 35/36 at R and current is supplied server evidence carried, not rerun. Baseline origin is supported by the current server record and prior review evidence. “Inherited” is a provenance label; product/obsolete-assertion/fixture disposition still needs to be retained by the server.

The per-setting table is required with the upcoming CP-04 **client-round**. This server-source and its source-shape checks do not replace that table, the iPhone adaptation, or fresh installed evidence.

## Release proposal §0

**C:** §0 and the changed operative sections match coordinator-confirmed owner #134 D1–D6:

1. Migrations #1 → #2 → #3 → #4 in order before the API, with #3 erasing owner-note text.
2. S2-DEL-02 ships with #3, without a pending-request pre-review.
3. Manifest refresh follows deployment: plan, then all-or-none `apply --yes`.
4. Invite links expire; the log fix ships. The untraced pre-5-Apr expiry limitation remains explicitly stated.
5. E1 remains an operator step.
6. Held works 3485–3487 remain the owner's portal action.

All four migrations remain unapplied, and their previous proofs/sensitivity descriptions carry unchanged. Nothing authorizes a relay production step. The proposal remains a draft, not combined R2; written grant/direct session and deployment verification remain release prerequisites. No owner acceptance is inferred.

## Register proposals, evidence and continuation

| ID | Scoped state proposed |
|---|---|
| CP03-FREEZE-04 | reviewed for exact aa9a7b8a composition; retain SR-FREEZE04-MIX-01 documentation qualification |
| SR-FREEZE04-MIX-01 | reproduced, nonblocking; annotate in next server increment |
| CP04-DECL-01 | prior server-half reviewed carries; client declarations/gates source-checked, awaiting family review |
| LG-ALL-members-11, LG-S-mod-07, LG-ALL-mod-01, LG-ALL-members-10, LG-R-mod-06 | only supplied-command/declaration proof advances; no whole-row reviewed/installed promotion |
| RC-CC6-01; CP04-GRANTS-UNAVAILABLE-01 | source checks confirmed; physical family review pending |
| CP04-ROLES-COPY-01 | reproduced, open with android |
| SR-ROLES-CAS-01; SR-TEST-INH-01 | source-confirmed / partially reproduced, remain open with server |

Unchanged authority 7/7, 51/51 and 6/6; declarations 17/17; Phase 8 408/408; and whole backend **2764/2770 with six inherited failures** are supplied source-bound results, carried rather than rerun. No changed runtime/legal file requires a refreshed binding; `activationAllowed=false` carries.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn** (desk review only). No design or native behavior was altered.

**Skills used:** design kit SHA256 manifest `d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6`, 123/123 files verified. Impeccable `08d5b470`, text only: `harden` → test true absences and missing guards, distinguish stale concurrent role data; `clarify` → retain specific refusal-copy gaps and qualify the mixed classification. Artifacts: `delta-probes.mjs/.log`, `reconcile-proof.json`, failing Phase 6 log. Required native/layout/audit references were read; no launcher, installer or hooks ran and no native proof is claimed.

Next: server carries this pass and batches the evidence annotation/dispositions; android fixes CP04-ROLES-COPY-01 and supplies its installed family round plus per-setting table. That validated round triggers separate iPhone work. No owner action is needed now.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the report publication commit named in the relay handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-7f8e1121.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-7f8e1121-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
