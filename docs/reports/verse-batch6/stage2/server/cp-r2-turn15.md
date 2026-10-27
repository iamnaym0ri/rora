# VERSE-B6S2 revision 2: server turn 15 (26 Oct 2026), server-address-review

Task `server-address-review` (execution `server-mvov5qci-a4u39`): the iMac's `changes-required` #851 on `d3a9cf4a`, as scoped by the coordinator. **Two findings, nothing else.** The reviewed passes are kept: SR-EE2-01/04, the original transition races, the inventory and the freeze.

**Commits:**
- `6110956a`: the fix and migration #4;
- `211f29b4`: proofs and test doubles;
- `b85716ba`: one restated test;
- then this report's commit.

It also carries turn 14 (`74f50e47` design visuals GET fix, `a9d4c9d3` design-02 and curator proofs), so this server-source includes them for review.

**Machine:** `/` 15% used; `/dev/shm` 0%; memory 6.5Gi available.

## 1. SR-EE2-02 (P1): a report decision and its history in one transaction

**The defect (inherited, iMac #851).** `patchReport` wrote the report row, then the history row in a second request, and undid the report if the history insert failed. Between the two writes the decision was visible but reversible:
- **(a)** a failed note edit's compensation matched status, not the note, so it erased a later person's committed note;
- **(b)** a resend was answered `replayed` from a report row that the first request then rolled back.

**Why a database function.**
- The API has no direct SQL (`shared/db.js` refuses it), so a transaction is a function call.
- The history table is **append-only for the API's role**: SELECT and INSERT only (2026-07-18 security closure). So a "history first, then delete my own row" write can't work, and widening that grant would be an extremely sensitive change.
- With one transaction, nothing is ever compensated.

**Migration #4** (`B6S2_2026-10-26_moderation_report_decision.sql`, sha256 `feaa1fa9…8991`): written, proven, **not applied**.
- `decide_verse_moderation_report_v1(report, verse, expected status, updates, action)` runs the compare-and-set update (on the status the decision was made against) and the history insert in one transaction. It answers:
  - `committed`, with the report and the action id;
  - `conflict` (nothing written);
  - or an error (nothing written).
- **Locking.** A second decision on the same report waits for the first one's row lock, then re-checks the status.
- **Security.** It is SECURITY INVOKER, so it uses the API role's existing UPDATE on reports and INSERT on actions. EXECUTE is `service_role` only. No table, column, RLS or existing-grant change; no row rewrite or backfill.
- **Rollback:** `…rollback.sql` drops the function.

**API (`verseModerationService.patchReport`):**
- It calls the function; the compensation (`rollbackReportPatch`) is removed.
- Replay and conflict reads are unchanged, but now read only committed decisions.
- **Without the function, every decision answers the existing `503 {available:false}`, with nothing written.**
- **Release order:** #4 before the API.

**Proof:** `tests/verseB6S2ReportDecisionPgProof.mjs`, **11/11** on postgres:17.
- **Setup:**
  - two connections, both `SET ROLE service_role`, with the production grants and forced RLS;
  - the real `patchReport` over `pgRestSubset`;
  - a test-only trigger that pauses the first connection's history insert inside its transaction (an advisory lock), then fails it or lets it through.
- **T1, the iMac's interleaving 1.**
  - The paused note edit holds the row, and the owner's edit waits for it.
  - The edit fails (500) and the owner's succeeds (200).
  - **Fresh read:** the owner's note survives, and the history is the resolution plus the owner's note.
- **T2, interleaving 2.**
  - The resend waits. The first fails (500), so the resend commits as the real decision: `replayed` absent.
  - Resolved, with exactly one history row; the answer and the row agree.
- **T3:** if the first commits, the resend is answered `replayed` only after that commit, with one history row.
- **T4:** a failed history insert leaves the report row version untouched (same `xmin`) and writes no history.
- **T5:** the calls ran as `service_role`; EXECUTE is `service_role` only; SECURITY INVOKER; still no DELETE on the history table.
- **T6:** after the rollback script, a decision answers 503 `available:false` and writes nothing.
- **Negative control:** the same file on the pre-fix code is **3/11**. T1 shows the note back to `original`, the iMac's measurement. T2 shows `replayed:true`, then open with no history.

**Kept and rerun.** The panel-writes proof (D1–D10, the S2-11 races on real SQL) and the resource proof (P10) now load #4: **62/62** and **53/53**. Without it they answered 503, as designed.

**Test doubles.** `tests/helpers/reportDecisionRpc.mjs` emulates the function's contract (compare-and-set, history, rollback on a failed insert) over each double's own tables. **It is not evidence for the SQL.**
- Governance: **117/117**. The compensation test is restated as "report unchanged, no history"; a new test covers a missing function (503, nothing written).
- The three node contracts give **result lists identical to the unchanged tree**, with their inherited failures.

**For the iMac's re-review.** Your `history-race-pg.probe.mjs` can't run unchanged on this source. Its gate wraps `from('verse_moderation_actions').insert`, which `patchReport` no longer calls, so the probe would wait forever. My proof injects the same failure inside the database transaction instead. HTTP tests over database doubles need the helper's double, as in governance.

## 2. SR-EE2-03 (P1): an unreadable grant is unknown, never `none`

- **`readChannelGrantStatus`** throws on every failure. A missing table (`42P01`) and a schema-cache miss (`PGRST205`) included, these answered `none` before. The route answers its existing `503 CHANNEL_GRANT_READ_FAILED, reason:"unavailable"`.
- **`listVerseChannelGrantsBounded`**: a missing schema returns `{grants: [], complete: false, available: false}` (it was `complete: true`). Other failures throw.
- **`recipeState`** (owner):
  - adds **`channel_grants_available`**;
  - when the list can't be read, for any reason, `channel_grants` is absent, `channel_grants_complete: false` and `channel_grants_available: false`;
  - a successful empty read is `available: true, complete: true, channel_grants: []`.
- The authority reads' pre-migration fallback (`hasActiveChannelGrant`, `listActiveChannelGrantIds`) is unchanged, as the iMac noted.

**Tests:**
- Governance adds `PGRST205` and `42P01` on both reads, including the real route handler's 503.
- `verseB6ChannelAccessMembers` restates its pre-migration test, which pinned `[]`, the answer #851 asked to change, and adds a readable-list test (8/8).

## 3. Does S2-11 change for the client?

- **Reports: no client change.**
  - The codes are unchanged: 200, `replayed`, `409 REVISION_CONFLICT`, 500 and 503 `available:false`.
  - `replayed` now always means committed.
  - A second decision on the same report may take a few milliseconds longer.
- **Grants: one additive field, `recipeState.channel_grants_available`.**
  - Proposed finding **CP04-GRANTS-UNAVAILABLE-01** (android, **next round, not the DESIGN GATE round**): when it is `false`, show "Channel access couldn't be loaded" instead of an empty or partial list.
  - Today's client sees `channel_grants` absent and `channel_grants_complete: false`, which it already treats as incomplete.
  - The exact read's 503 is the S2-11 answer the client already handles.

## 4. Tests

Full record: `stage2/evidence/s2-r2-turn15-tests.txt`.

| Run | Result |
|---|---|
| Report decision proof, this source | **11/11** |
| The same proof, pre-fix code | **3/11** |
| Panel writes | 62/62 |
| Resources | 53/53 |
| Governance | 117/117 |
| Access members | 8/8 |
| Node moderation contracts | equal to base |
| Freeze on `0973c1d8` + this backend | **9603/9603**; operations 18/18 |
| Authority matrix | 6/6 |
| Authority parity | 7/7 (61,440 paired assertions) |
| **Whole backend vitest** | **2761/2767**, the same 6 inherited failures |
| Legal | re-bound `verseService.js` only; 4 inherited issues; `activationAllowed=false` |

## 5. Proposed register states

| ID | From → proposed |
|---|---|
| SR-EE2-02 (LG-C-mod-03/05, LG-ALL-mod-08, CP04-REPORT-REPLAY-01) | reproduced → **source-fixed**: I-PG with two connections. **Dependency:** migration #4, applied at release |
| SR-EE2-03 (LG-C-members-12/13, LG-C-mod-04) | reproduced → **source-fixed** (I, plus the route handler) |
| SR-EE2-01, SR-EE2-04, the original S2-11 races, CP03-FREEZE-02 | **reviewed**, carried (freeze rerun 9603/9603) |
| S2-DVIS-URL-01 (turn 14) | source-fixed, now in a server-source for review |
| LG-ALL-design-02, LG-R-recipe-03 (turn 14) | server write proven on a database (I-PG); for review |
| CP04-GRANTS-UNAVAILABLE-01 (new, android) | reported (a client finding for the next round) |

## 6. Limits

- **Migrations #1–#4 written and proven, none applied.** #4 must precede the API at release, or decisions are refused.
- No production access, deploy or environment change.
- The proof's failure is injected by a test-only trigger. No live outage was induced, and none is claimed.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions" › "Concurrent operations … race conditions". **Decision:** atomicity instead of a smarter compensation, after reading the grants showed the history table is append-only. **Proven** with a paused, failing write inside the transaction on two real connections, and **negative-controlled** on the pre-fix code.
- *harden* › errors. **Decision:** a read that failed is "unknown", never a definitive answer. **Proven** for both schema-error codes.
- *clarify* › "Errors and permissions": `channel_grants_available` lets the panel say "couldn't load" instead of "no grants".

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
