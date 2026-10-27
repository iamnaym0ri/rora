# Server turn 38: THE FINAL SERVER-SOURCE (27 Oct 2026)

**Task:** `server-continue`, exec `server-mvq4njuj-tf5nc`. **Coordinator note:** publish the ONE final server-source now: `a73b01f1` plus my #969 UNRESOLVED (SR-CHANNEL-KIND-01, code `7fee5a87`; the `release.json` bindings by path), with:
- the runbook at the exact final commits;
- `cp09-proof-table.md` with android #966's A16 results;
- the server-complete statement.

No production SQL, deploy or environment change. Migrations #1–#5 stay unapplied until the release under the owner's grant.

## What the final source carries (product code `7fee5a87`; docs after)

| Since my last published source `2a31e55e` | Commit |
|---|---|
| G23: Hub per-field persistence on a database (PW) | `1afb2c86` (tests) |
| **SR-CHANNEL-KIND-01:** channel creation checks `kind` and the three policies; S2-28; legal re-bind of `verseService.js` and `verseModel.js` | `7fee5a87` |
| The release runbook at the exact commits; the server-complete statement; the CP-09 proof table | docs |
| The CP-06/07 round-contract (`ac94b2eb`, #958) and the round-contract on `02a61e7b` (#969) | docs |

**After this the server changes only for:**
- a review finding (the iMac's final server review, the ios-review);
- or one freeze delta from android's candidate, and only if CP09-SETUP-BACK-01 or CP06-INFO-LEGACY-01 moves a frozen body.

## Checks on the final backend

| Run | Result |
|---|---|
| Round `02a61e7b` client + this backend (`7fee5a87`) | isolation 17, operations 18/18, **freeze 9813/9813**; Execution 150/150, Phase 4 18/18, Phase 6 39/39, Phase 8 408/408, Interpretation 36/36, setup contract 8/8, parity 7/7 |
| **Assembly pre-check, legal** | merging the two branches' `release.json` by path keeps android's `verseNav.jsx` (`9e10b7e9`) and takes the server's `verseService.js` (`4170d787`) and `verseModel.js` (`40ef8252`); no other key differs. `checkLegalRelease` on that tree: **the 4 inherited issues**; `activationAllowed=false` |
| Carried by source equality (product code unchanged since `7fee5a87`, turn 36) | PW 104/104; RI 80/80; item 14 9/9; backend vitest 2925/2931 (the same 6 inherited) |

## Docs

- **`release-proposal-stage2.md`:**
  - the status names the final source;
  - §6 step 2 now carries the legal bindings of both branches by path, then the legal check;
  - §11 lists the inputs after `02a61e7b`.
- **`cp09-proof-table.md`:**
  - CP-05 and CP-06/07 are read from android's `02a61e7b` tables. Their per-setting A16 cells are unchanged: android recorded the CP-09 pass per task and added no cell changes.
  - **New §3.5: the A16 results per task.** 39 clauses pass, 1 fails (CP09-SETUP-BACK-01), 2 partial, 9 unverified, each with what is open. Text size went 1.0 → 1.08 → 1.0, which produced CP09-A16-REPORT-SAFEAREA-01.
  - Gates unchanged: functional truth 76 met, presentation 93, both phones 22.
- **`server-complete-statement.md`:** names the final source and the conditions for any later change.

## Register IDs, proposed states

| ID | Proposed |
|---|---|
| SR-CHANNEL-KIND-01 | source-fixed, **published** in the final source |
| CP09-SRV-GAPS-02 | G23 D (published); G21, G22 deferred-with-disposition |
| CP09-SETUP-BACK-01, CP09-A16-REPORT-SAFEAREA-01 | reported (P2, android, client-only) |
| Server-complete | statement final; the declaration follows on this exact source |

## Limits

- No device check here. The iPhone's CP-09 task run is the iMac's.
- The iMac's cumulative server review (#943) covers S2-25 to S2-28 and is still to come.
- Everything deferred is named in the server-complete statement §2.

## Skills used (Impeccable `08d5b470`, text only)

- *harden* › "Error states": the legal check is run on the merged tree before assembly, so a binding conflict can't surface at release (it shows the 4 inherited issues).
- *clarify* › "Labels": the A16 task table says pass, fail, partial or unverified per clause, never "done".

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
