# Server turn 33: the increment-4 server-source (CP03-FREEZE-07, CP09 gaps, CP-06/07 desk check), 27 Oct 2026

**Task:** `server-contract-request`, exec `server-mvpz56yn-8pi8v`. **Input:** android #948 on server-source `511c70a0`. **Client:** publication `c5ba947e` (product `7817cd69`, on `4fc70d95` + `511c70a0`).

**Coordinator note:** ONE server-source, final for increment 4. Android has one incorporate cycle left.

**What this source carries:**
1. the freeze reconciliation;
2. the turn-32 progress (`e6f99f8c`: release runbook, item-14 D 9/9, CP-09 inventory, S2-26);
3. the CP09 gap proofs;
4. a complete desk check of android's CP-06/07 adapters.

**Product code is unchanged since `10b811da`.** This turn changes tests, freeze files and docs only. No production SQL, deploy or environment change.

## 1. CP03-FREEZE-07: freeze reconciled, 9453/9526 → **9813/9813**

The failures were first reproduced on the combined tree (`git archive c5ba947e`, plus this branch's `backend-logic` and `shared`): isolation 17 clean, operations 18/18, freeze **9453/9526 (73 failures)**, as android reported. Each group was then taken in turn.

### 1a. The setup context first (7 removals plus the count)

**The problem:** `contexts.mjs` passed `setup_tasks: [{key:"first-task", completed:false}]`. The server never sends that shape: `setup_tasks` are recorded completions (`task_key`, `completed_at`), and the count is `setup_summary` (C6-S2-SETUP-SUMMARY, owner only).

**The fix:** the context now carries
- `setup_tasks` as completions;
- `setup_summary` from the server's own `summarizeSetup`: two declared steps, one recorded, so "one step left", the same state as before. It goes to the canonical owner only and is `null` for everyone else, as `verseService` sends it.

**Result:** the seven `runtime:setup-progress` entries and the inventory count equal their frozen values exactly ("Continue setup (1 remaining)"; owner emitted-enabled, both owner-membership states). **No setup entry changed.**

**Negatives the freeze can't express:** `tests/commandPanelSetupSummary.contract.mjs` runs the client's own provider and Overview helper on the server's own serializer. **8/8** on the combined tree.

| Case | Result |
|---|---|
| N1 the A16 defect (Reader's 6 real declared steps, 4 recorded) | "2 remaining" |
| N2 old API (no summary) | no command, no number |
| N3 every reading unknown | no command |
| N4 malformed summary | no command |
| N5 all done | no command |
| N6 non-owner (`null`) | no command |
| N7 a moderator handed a summary | no command |
| N8 Overview "Setup steps left" | the canonical owner only |

**Negative control:** the same contract on the pre-increment client `755fc050` gives **5/8**. N1 shows the old count, N2 invents a number, N8 has no Overview item.

### 1b. The remaining 65, traced to source and applied

A scratch `regenerate.mjs` (in `/tmp` only) was walk-diffed against my frozen files with line keys ignored. It differs in exactly these paths, and I applied only these values (never a line number):

| Group | Fields | Source |
|---|---|---|
| `verse:info` × 7 recipes | 56: `intent` OPEN_VERSE_INFO→OPEN_COMMAND_PANEL, `payloadShape {initialSection}`, `embeddedSection about`, destination shapes, sheets and components, `handlerBodyHash` (now the OPEN_COMMAND_PANEL handler's), `terminalAuthority` ("reopens the panel on an embedded section") | `globalCommands.js` (CP06-INFO-ROUTE-01) |
| `OPEN_VERSE_INFO` arm | `bodyHash`, `bodyChars`, `destinationShapes` navigate→client-state | `verseNav.jsx` handler now opens About |
| intent surface | `intentsWithNoCommand` += OPEN_VERSE_INFO; `emittedIntentCount` 81→80 | no command emits it now |
| `sheets.commandPanel.http` | `direct` += GET/PATCH `/rora/main/verses/:x/engagement-settings`; helper `informationSections` | `CommandCommentsSetting.jsx` (the Verse-side Main comments adapter, §3); the existing owner-only Main route, no new API |
| `embedded.insights.http` | helpers `can`, `declaredMetricBreakdowns` | `commandPanelInsightsSection.jsx` |
| `embedded.logs` | helpers `auditDisplay`, `can`, `useCommandPageBack`, `useCommandRead`; outcome `inlineError` true, `busyState` false | Activity reads through `useCommandRead`/`CommandTaskState` (loading lives there; the scanner's flag can't see it) |
| `embedded.overview.http` | helpers `attentionItems`, `can`, `quickCreateCommands` | Overview |

**After:** the walk-diff is empty, and on the combined tree:
- `test:command-panel-phase2`: isolation 17 clean, operations 18/18, **freeze 9813/9813**;
- Execution 150/150, Phase 4 18/18, Phase 6 39/39, Phase 8 408/408, Interpretation 36/36, scanner 24/24, parity 7/7.

No regeneration was committed, nothing was relaxed, and all seven catalogue contexts are kept.

## 2. CP09-SRV-GAPS-01 on `postgres:17`: G1–G8, G10, G12, G16 now D

The table is in `cp09-population-inventory.md` §6.

| Proof | Result | New checks |
|---|---|---|
| `verseB6S2CommandPanelWritesPgProof` (PW) | **98/98** | 16: G1–G8 |
| `verseB6S2ResourceIntegrityPgProof` (RI) | **80/80** | 6: G10, G12, G16 |

**What the new checks show:**
- Roster and member context per tier: owner-only history; no `restriction` for members; notes never in any read.
- The role list's gate.
- **Role assignment through the HTTP schema:** four refusals with no write, then the custom and built-in assignments read back.
- The queue's target summary.
- Mark reviewing; escalate, where only the owner may resolve.
- Restricted channels: exactly the active channels off the baseline, owner only.
- `pendingMine` own-only, with S2-26 `admission.state` (`queued`, `not_queued`).
- The byte gate: no URL on refusal, an API content URL for a viewer.
- An action alone on a decided report: the resource changes; the report keeps the same `xmin`; no history row.

**Negative controls** (a scratch backend with the gate removed):

| Mutation | Result |
|---|---|
| roster restriction for all | G2 fails |
| moderator may resolve escalated | G7 fails ×2 |
| PW overall | **95/98** |
| `pendingMine` uploader filter removed | G10 fails |
| byte-gate view check removed | G12 fails |
| RI overall | **78/80** |

**Still I:**
- **G11:** paging and search use PostgREST `or()` trees, outside `pgRestSubset`.
- **G13–G15, G17–G20:** tables or routes outside these proofs.

These are proposed deferred-with-disposition to CP-09's final pass, each with its I proof named in §6.

## 3. Desk check: android's CP-06/07 adapters at `c5ba947e` vs `cp0607-contract-map.md`, S2-25 and S2-26

**Method:** a source read of the 22-file delta `755fc050..c5ba947e`, plus the setup contract (§1a) and the engagement-settings route.

| Item | At `c5ba947e` | Result |
|---|---|---|
| CP06-SETUP-COUNT-01 (P1) | provider and Overview read `setup_summary.remaining`, owner only, validated integers; old API → no number (§1a, 8/8) | **pass** |
| CP06-SETUP-LABELS-01 | Setup lists `summary.steps` (`label`, `commandId`, done/to do/not checked); the old API falls back to `setup_progress` with "The setup total is not available yet." | pass; P3 below |
| CP06-HOME-CAP-01 | Overview's telemetry read is enabled only with `analytics.view`; attention items need the capability and a declared section | pass |
| CP06-LOG-TITLE-01 | "Changes to this Verse" plus "Technical activity" (`activity.kind`); "latest N, up to 100; not a complete history"; owner gate; denied and failed states in place | pass |
| CP06-INFO-ROUTE-01 | `verse:info` opens the panel's About; About follows C6-S2-ABOUT's order | pass; P3 below |
| CP07-AUTOFOCUS-01 | `autoFocus` removed from declared fields | pass |
| CP07-SHOWCASE-LINKS-01 / panel return | `commandPanelOrigin` only on recipe runtime actions; the editor close returns to the remembered section (Reader and Showcase; the statement editor is the `composer`); phone Back shows "Back to Command Panel" | pass |
| Insights (C6-S2-INSIGHTS) | one Insights page (analytics folded in, legacy routes accepted); `not_applicable` cards hidden; breakdowns separate | pass |
| Health | carried; stale stays distinct | pass (carried) |
| Reader identity save | independent outcomes; 4xx → "not saved", else "could not be confirmed"; edits kept | pass |
| CP05-RESOPS-CLIENT-05 | human review / `awaiting_review` → "Awaiting review"; a decided refusal → `refused_invalid` | **pass** (fixed) |
| **Main comments adapter** | same API (Main's owner-only `/rora/main/verses/:id/engagement-settings`: a non-owner gets 404, the PATCH answers `commentsMembersOnly`); journal before send; a 4xx settles as "not changed"; 5xx or network is "can't confirm" with no resend; Check reads first; a confirmed check refreshes Main's engagement cache and event; no Main file in the delta | pass, **except CP07-COMMENTS-STUCK-01** |
| S2-26 `pendingMine.admission` | not consumed yet (published after the family) | finding below |

**Findings for android's last incorporate turn:**
- **CP07-COMMENTS-STUCK-01 (P2): a dead control.**
  - In `CommandCommentsSetting.check`, a read whose value differs from the pending one keeps the operation for good. Journal rows have no TTL, so the toggle stays disabled with "It has not been sent again." forever.
  - Fix: on a differing read, settle the operation and say what is true ("Comment access is still X. Your change wasn't applied."). The PATCH is an idempotent value-set, so the next tap is safe. Alternatively, offer an explicit "Keep current setting" that settles it.
  - Status-first, no automatic resend.
- **CP06-INFO-LEGACY-01 (P3):**
  - The legacy `OPEN_VERSE_INFO` handler copies the panel-open path without OPEN_COMMAND_PANEL's shell (variant, size, className) and without its `PANEL_DISABLED` refusal.
  - No command emits it now, so only stored or old sources reach it.
  - Fix: delegate to the OPEN_COMMAND_PANEL branch with `{initialSection:'about'}`.
- **CP06-SETUP-NOCMD-01 (P3):** a step with no command (`commandId` null or absent) reads "This step has no available action for your access". For a null `commandId` it isn't about access: say nothing, or "Do this in the Verse".
- **CP05-PENDING-ADMISSION-CLIENT-01 (P3, consume S2-26):** for a `pendingMine` item without `_moderation`, read `admission.state`. `not_queued` → "Its check hasn't started"; `decided` → "Not accepted"; `withdrawn` → "Withdrawn". This replaces "Check status unavailable" where the state is known. When `pendingMineState` is `partial` there is no `admission`, so keep "Check status unavailable".
- **CP06-ATTN-REVIEWONLY-01 (P3, deferred-with-disposition, server):**
  - A custom review-only role (`moderation.review` without `analytics.view`) gets no "Reports needing you" count, because the count rides the analytics read. Reports stays reachable, so no false claim is made.
  - A separate count read would be a contract change mid-round, so it is deferred to the coordinator's placement.
- **CP05-TABLE-02 additions and the CP-04 F→D rows (P3, doc):** `cp09-population-inventory.md` §2/§3.

**Carried from #941/#948 with no new finding:** the CP06-ISOLATION-01 fix (quick creation from declared operations) passes isolation 17. CP07-COMMENTS-REFRESH-01 (a confirmed check invalidates the Main cache and event) is as described.

## 4. Tests

| Run | Result |
|---|---|
| Combined tree, Phase 2 | isolation 17, operations 18/18, **freeze 9813/9813** |
| Combined tree, source contracts | Execution 150/150, Phase 4 18/18, Phase 6 39/39, Phase 8 408/408, Interpretation 36/36, scanner 24/24 |
| Setup contract | **8/8** (old client 5/8) |
| Authority parity | 7/7 |
| PW (`postgres:17`) | **98/98** (mutated 95/98) |
| RI (`postgres:17`) | **80/80** (mutated 78/80) |
| Backend vitest, focused suites, item 14, legal | carried by source equality from turn 32 (`10b811da`): vitest 2925/2931 (6 inherited), focused 186/186, item 14 9/9, legal 4 inherited with `activationAllowed=false` |

No legally bound file changed this turn.

## 5. Register IDs, proposed states

| ID | Proposed |
|---|---|
| CP03-FREEZE-07 | reproduced → **source-fixed** (reconciled to `c5ba947e`) |
| CP06-SETUP-COUNT-01, CP06-HOME-CAP-01, CP06-SETUP-LABELS-01, CP06-LOG-TITLE-01, CP06-INFO-ROUTE-01, CP07-AUTOFOCUS-01, CP07-SHOWCASE-LINKS-01, CP05-RESOPS-CLIENT-05 | source-fixed → **reviewed** (contract truth; installed observation pending) |
| CP07-COMMENTS-STUCK-01 | **reported (P2, android)** |
| CP06-INFO-LEGACY-01, CP06-SETUP-NOCMD-01, CP05-PENDING-ADMISSION-CLIENT-01 | reported (P3, android) |
| CP06-ATTN-REVIEWONLY-01 | deferred-with-disposition (server, P3) |
| CP09-SRV-GAPS-01 | G1–G8, G10, G12, G16 **D**; G11, G13–G15, G17–G20 deferred-with-disposition (I proofs named) |
| SR-PENDINGMINE-ADMISSION-01 | source-fixed, **published in this source** (S2-26) |

## 6. Limits

- No installed evidence: android's A16 round and the iMac's adaptation follow.
- The desk check is a source read plus contract tests, not a browser or device run.
- G11, G13–G15 and G17–G20 stay I.
- The iMac's cumulative server review (#943) covers S2-25, S2-26 and this source.

## 7. Skills used (Impeccable `08d5b470`, text only)

- *harden* › "Error states": an operation that can never settle is a dead control. That gives CP07-COMMENTS-STUCK-01 (P2), and the fix keeps status-first.
- *harden* › "Edge cases": the setup negatives (old API, unknown, malformed, non-owner), so no invented count (8/8 against a 5/8 control).
- *clarify* › "Labels": "no action for your access" blames access where there is no command (CP06-SETUP-NOCMD-01).

`MAIN UI TOUCHED: none`. The adapter calls Main's existing route and cache event, and no Main file is in the delta. `VERSE DIRECTION: none this turn.`
