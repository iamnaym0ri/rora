# Round-contract review: android DESIGN GATE successor, client `cc688ebc` (26 Oct 2026)

Task `server-review-round` (exec `server-mvozfwqm-c46mn`), input android #869. **Contract truth only, as a delta:** client `715df451..cc688ebc8c7c3e79c0fe5a8be4549bce8afda64f` (product `b16802dd`), against my latest contracts at `55927c6a` (S2-11..S2-16).

- The round's backend and `shared/contracts` equal `55927c6a` byte for byte (merged, no edits).
- The supplied artifact hashes I re-read match (report `9380b204…`, fixture `d4b1b132…`).
- My turn-17 desk pass of the `715df451` recovery code carries; nothing in it changed except `reportStatusMessage`.

**Verdict: review-pass. The DESIGN GATE's server label check passes.** One P3 copy note.

## RC-REC-01 against S2-16: fixed

`governanceContract.reportStatusMessage(report, {ownerId, actorId})`:
- **Non-final statuses** (`reviewing`, `escalated`): "The report is now being reviewed / escalated to the owner." No one is named; the projection carries no decider for them.
- **Resolved and dismissed:** "by you" when `resolved_by` equals the reader, "by the owner" when it equals the Verse owner, otherwise "by someone else".

`ModerationReportsPage` recovery:
- A matching non-final status and note confirm the person's own change without naming anyone ("The report's current decision is confirmed.").
- A final decision confirms only when `resolved_by` is the reader.
- Otherwise the notice is `reportStatusMessage(row, {actorId, ownerId})`. So the reader's own final decision with a different note reads "Already resolved by you. Your note has been kept."

The nine synthetic cases in `verse-cp-s2-16/report-recovery.json` (labelled synthetic) encode exactly S2-16's rule.

Other paths:
- **409 (`reportChangeResult`):** non-final conflicts are no longer attributed; final ones read "someone else" or "the owner". True, because the server itself established that someone else decided.
- **Control recovery** (`createControlRecovery`, report kind): "final and not mine" is unchanged and still true.

## Prototype wiring

- The field reveal (`useVerseFieldReveal`), the swipe-back edge (`useSwipeBack`) and the `/verse/71` route are native behaviour with no contract surface. The iMac and android own the touch evidence.
- The fixture adapter's new answers match the server's shapes:
  - `GET …/moderation/reports` → `{available, reports, nextCursor}`;
  - `GET …/reports/:id` → `{report, available:true}` (`moderationRoutes` 257–261).
- The finished state shows the decider's note as "Their note:" on a conflict and "Decision note:" for one's own. Both are true.

## Carried passes, held as shipped

| Item | At `cc688ebc` |
|---|---|
| RC-S211-02 | the decider wording (above) |
| RC-S211-03 | `mergeReportDecision` keeps the loaded `target_summary` when a decision answer carries `null` (S2-15) |
| P3 -04 | the grant copy is "Check access status to confirm the withdrawal." before any read, and "Access couldn't be confirmed. Try checking again." after a failed one |
| P3 -05 | "Needs permission to view this Verse's activity." |
| P3 -06 | prototype recovery uses `createControlRecovery` with the actor id, so own decisions are compared |
| P3 -07 | review-only reads "You can review reports but not decide them." |
| RC-S211-01 | the recovery desk pass carries (turn 17), unchanged |

## P3 note (copy; batch with the owner's corrections)

**RC-CC6-01:** `sendReportChange` → `reportChangeResult` and the prototype's `createControlRecovery` / conflict title don't pass the owner's id. When the owner decided, the 409 and recovery messages say "someone else" rather than "the owner". That is true, just less specific than S2-16 allows. Pass `ownerId` from `rawPayload.verse.owner_user_id` as `ModerationReportsPage` already does.

## Evidence and limits

- **C:** the client delta (`governanceContract.js`, `ModerationReportsPage.jsx`, the prototype files, the synthetic fixture), compared with the server routes (`moderationRoutes` single and list answers) and contracts S2-15/S2-16.
- **Not run here:** android's tests (focused 130/130, freeze 9603/9603, 12 browser captures) and its P2 A16 checks, carried as reported.
- **Not checked:** visual, touch, keyboard and native behaviour (the iMac's #868 line). No client file was edited.

## Proposed register states

| ID | Proposed |
|---|---|
| RC-REC-01 (LG-C-mod-03, LG-ALL-mod-08) | source-fixed → **reviewed** (contract truth) |
| RC-S211-02 / -03, P3 -04..-07 | **reviewed** (contract truth) |
| RC-S211-01 (UX-ALL-RCPT-01, LG-ALL-TERM-02) | **reviewed** at the desk; installed behaviour is android's and the iMac's evidence |
| RC-CC6-01 (new) | reported (P3) |

**Skills used** (Impeccable `08d5b470`, text only): *clarify* › "Errors and permissions": name a person only when the projection names them. That decided the pass on non-final attribution and the P3 on the owner's id (true, less specific).

`MAIN UI TOUCHED: none` (review only). `VERSE DIRECTION: none this turn.`
