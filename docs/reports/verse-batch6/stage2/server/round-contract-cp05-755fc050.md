# Round-contract review: android's CP-05 family round, client `755fc050` (26 Oct 2026)

Task `server-review-round` (exec `server-mvpt8gjs-i0zli`, attempt 2). The first attempt was cut off by the rora-Server restart and published nothing.

**Input:** android #927, rebound by the coordinator as #932. Client `755fc0508d7913c6d3e18ad94a4e54aab6281685` (product `54f37cf7`, shared tree `e3f87d82`), on family base `3c2f9194`, against my server-source `ca65adb0` (S2-23). **This is the server's contract check of the CP-05 gate.**

**Verdict: review-pass.** There are three P3 findings, none blocking, and they ride in increment 4. The round's earlier checks carry by source equality:
- CP-04 adapters (turn 24);
- the `890ddcbc` recovery desk check (turn 28).

This review covers the delta and the proof table.

## 1. Backend and contracts in the round

| | `755fc050` | `ca65adb0` |
|---|---|---|
| `backend-logic` | `6999bf1a` | **equal** |
| `shared/contracts` | `b6a65760` | **equal** |
| `shared` | differs in one line: android's own re-bind of `rora-frontend/src/verseNav.jsx` in `shared/legal/release.json` (`016da4f5…`, which equals the file at `755fc050`); `activationAllowed=false` | none |

My `511c70a0` publish (S2-25) is not in the round, as expected.

On the round's own composition (`git archive 755fc050`):
- freeze **9813/9813**; operations 18/18; isolation 17;
- scanner 24/24; Phase 6 **39/39**.

## 2. S2-22 / S2-23 adoption (CP05-RESOPS-CLIENT-01..04)

**Method:**
- **C:** a source read of `resourceRecovery.js`, `commandOutcome.js`, `commandPanelResourcesSection.jsx` and `useDurableDraft.js`.
- **I:** an executable probe. It runs android's **own** `recoverResourceAddition` and `commandOutcome` against my S2-23 wire fixtures: 15 cases, read-only, with no server and no client edit. Evidence: `stage2/evidence/s2-r2-turn31-probe.{mjs,json}`.

| Coordinator check | At `755fc050` | Result |
|---|---|---|
| A UUID key is journaled before every create/upload | `write()` begins the operation with `keyed:true` (line 411) before `send`. `send` uses `pending.operationId` as an explicit `Idempotency-Key`; the File is held per operation (line 534) | **pass** |
| A read before any retry | `recoverResourceAddition` always reads `GET …/operations/:key` first. It sends only on an explicit tap, and only for `not_found`, or `not_queued` with the File held. Probe: the same key on retry (`create:<key>`, `upload:<key>`) | **pass** |
| A stored-and-held 503 keeps the key and File | `write()` does not settle a create on any status ≥ 500 (line 420). `commandOutcome` maps both 503 codes with `details.committed && held` to `uncertain`, saying the file is stored and held. Probe: both | **pass** (CLIENT-01 fixed) |
| queued / not_queued / decided / withdrawn are distinct | not_queued → retry (File held) or `stored_no_file` (Open saved upload, the text kept durably); queued → pending; withdrawn → "withdrawn … nothing was resent"; decided → "not accepted". A held answer with no known admission state throws "unconfirmed admission" | **pass** (CLIENT-02 fixed); P3 below |
| Partial and unknown placement kept; `links:null` not empty | The settlement passes `outcome`, `links` and `changedScopes`. Unknown → "We couldn't confirm the placement". `links:null` is never rendered as empty | **pass** (CLIENT-03 fixed) |
| A 403 never resends | 403 → `refused_permission`. The text is persisted as a durable draft (`persist`, awaited) **before** the operation is released; a failed draft write keeps the operation. Probe: 0 sends | **pass** (CLIENT-04 fixed) |
| Remove / archive / restore and Leave settle | Unchanged since the `890ddcbc` desk check (detail-status reads; Restore and Leave same-body resend); proof-table rows 42–45 | **pass** (carried) |
| Unknown codes are "can't confirm" | 5xx without a code, or an unknown state → "We couldn't confirm …", no resend. A 404 settlement read is `inaccessible`: the list refreshes and nothing is resent | **pass** |

**`useDurableDraft` (a shared platform hook):** `set` now returns whether the draft was stored, and `persist` is new. Existing callers ignore the return value, so their behaviour is unchanged. No Main UI changes.

## 3. CP04-IOS-01/02 and the #903 P3s

| ID | At `755fc050` | Result |
|---|---|---|
| CP04-IOS-01 | A role refusal is revealed beside the action (`scrollIntoView` on the notice, no focus move). Draft and revision are kept | pass (contract truth; native focus is the iMac's) |
| CP04-IOS-02 | A decided report's Remove/Restore sends `{resolution_action}` alone. The note input is hidden, with "The previous report decision and its note stay unchanged." This matches C6-S2-GOV-REPORTS (an action on a decided report leaves the report untouched) | pass |
| CP04-CAS-DRAFT-01 | Continuing a draft without a revision stamps the current read's `rolesRevision` (lines 109–112; rendered only with the read ready). "Discard saved draft" is added | **fixed** |
| CP04-TABLE-01 | Invite rows say `verse.access.manage` | **fixed** |
| CP04-FIX-ADAPTER-01 | The adapter refuses only a malformed (present) revision; an omission is accepted (`verse-cp04-family.jsx:53`) | **fixed** |

## 4. The per-setting proof table (`cp05-setting-proof-table.md`, 53 rows)

I checked every row's **server authorization** and **persistence** links against the routes and my proofs. **48 match.**

**Specific matches:**
- **Resources:** RI P3/P4/P5/P6/P7/P8/P8b/P9/P10; P11/P12 keyed and held; managed and narrowing negatives.
- **Design:** DU 31/31 and the search slot; design Studio 10/10 and 8/8; the admin-config route.
- **Add-ons:** outlet 17/17.
- **Lifecycle:** PW L1–L7, A1–A9 and LF.
- **Reader curator:** 6/6.
- **S2-23 rows:** RI P12 and HTTP 17/17.

**Five attributions name a database proof (D) where the proof is in-memory (I), or the wrong file:**

| Row | Table says | Actual proof |
|---|---|---|
| Pending uploads, authorization (own-only projection) | D RI | **I** (`verseB6S2ResourcesAndHealth` PENDING-MINE). RI has no `pendingMine` check. Persistence D (P12 held rows) is right |
| Import pack, persistence | "D pack/service-level proofs" | **I** (`resourcePacksContract` 59/59, in-memory). No PG proof imports a pack |
| Position existing image | D **PW** U9 | D **DU** U9 (`verseB6S2DesignVisualUploadPgProof`) |
| Reader notes refusal | D screened notes; D no notes written | **I** (C6-S2-RNOTES; the curator PG proof covers the profile and favourites, not `PUT …/reader/notes`) |
| Finalized report note (action only) | D | **I** for the action-only `PATCH {resolution_action}` (`verseB6S2Governance`: "a target action on its own … the report untouched"). The DB proof (RI P10) covers status + action |

Nit: "Lost remove/archive/Restore" cites RI 65; it is 74 since S2-23. P8, P8b and P11 are unchanged.

None of these hides a gap that blocks the CP-05 gate. Every behaviour has a real server proof; only the proof kind or file is wrong.

## 5. Findings (P3, increment 4)

- **CP05-RESOPS-CLIENT-05 (P3, truth of wording):**
  - **(a)** A **queued** upload whose check is a **human** review (`_moderation.admission.state:"awaiting_review"`, `review.stage:"human"`) reads "Uploaded. **Being checked** …". `commandOutcome` takes `admission.state === "queued"` before the `_moderation` state. Use `_moderation` (awaiting_review → "Awaiting review", the O11 copy) and keep "Being checked" for `checking`.
  - **(b)** A **decided** (refused) upload is classed `pending_review`, though its copy is right ("not accepted"). C6-S2-RS gives a 200 without `pending` as confirmed; show it as a settled refusal, not pending.
- **CP05-TABLE-02 (P3, doc):** correct the five attributions in §4, and RI 65 → 74.
- **SR-PENDINGMINE-ADMISSION-01 (P3, server, optional):** on the first page, `pendingMine` items without `_moderation` can't say "check not started" vs "status unreadable". `pendingMineState` separates the read failure, but not "no record" vs "a closed record without an owner view". Android's "Check status unavailable" is truthful. An additive `admission.state` per item, as the RES-OPS read has, would allow "Its check hasn't started". It is offered for a later server-source, not required.

## 6. Proposed register states

| ID | Proposed |
|---|---|
| CP05-RESOPS-CLIENT-01, -02, -03, -04 | source-fixed → **reviewed** (contract truth) |
| CP05-RECOVERY-CLIENT-01 | source-fixed → **reviewed** |
| CP04-CAS-DRAFT-01, CP04-TABLE-01, CP04-FIX-ADAPTER-01 | reported → **reviewed** (fixed) |
| CP04-IOS-01, CP04-IOS-02 | source-fixed → **reviewed** (contract truth; native behaviour is the iMac's) |
| CP-05 family rows (LG-ALL-res-01..10/13, LG-S-res-12, LG-R-res-11, LG-ALL-design-01..06, LG-ALL-SVC-01, LG-ALL-LIFE-01/02, LG-ALL-AUD-04/05, C6-S2-RFAV/RNOTES) | the server authorization and persistence links are **confirmed** as tabled, except the five attributions in §4. Installed cells are as android marked them |
| CP05-RESOPS-CLIENT-05, CP05-TABLE-02 (new, android) | reported (P3) |
| SR-PENDINGMINE-ADMISSION-01 (new, server, optional) | reported (P3) |

## 7. Evidence and limits

- **C:** the delta `890ddcbc..755fc050` (recovery, outcome, resources section, draft hook) and the `3c2f9194..755fc050` CP-04 points; the tree equalities in §1; the proof table checked against the proof files.
- **I:** the 15-case probe; freeze, operations, scanner and Phase 6 on the round's composition.
- **Not run here:** android's tests (123/123 focused, drafts 11/11) and its A16 install evidence, carried as reported. No client file was edited. The iMac's iPhone adaptation is separate (blocked on the XCTest passcode, #930).
- No production access, deploy or environment change.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Error states": I checked that a stored-and-held 503 keeps the key and File, and that a refused read stops after a durable draft. Both decide the CLIENT-01/04 passes.
- *clarify* › "Labels": "Being checked" and "Awaiting review" are different promises. That gives CLIENT-05 (P3).

`MAIN UI TOUCHED: none` (review only). `VERSE DIRECTION: none this turn.`
