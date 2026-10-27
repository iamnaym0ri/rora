# Server turn 36: the final server-source prepared (server-progress), 27 Oct 2026

**Task:** `server-continue`, exec `server-mvq173xw-1tkky`. **Coordinator note:** chunk E prep while android runs its last client-round. Prepare the FINAL server-source on the branch and end in server-progress. It is published right after my round-contract on android's next round, together with anything that review finds.

**Code `7fee5a87`.** No production SQL, deploy or environment change. Migrations #1–#5 unapplied.

## Bundled

1. **SR-CHANNEL-KIND-01 (fixed):**
   - `createVerseChannelHandler` checks `kind` (new `VERSE_CHANNEL_KINDS`: text, announcements, rules, media) and the three policies against their vocabularies before any write. It answers `400 CHANNEL_FIELD_INVALID` with `field` and `allowed`.
   - Before: an unknown kind was stored, and an unknown policy was a bare 500.
   - PW **104/104**: the refusals write nothing and add no channel, and the server vocabulary equals the declared form's options (a drift guard).
   - On the pre-fix code the check fails. The vocabulary check throws there, which ends that run early.
   - Legal re-bound: `verseService.js`, `verseModel.js`. Contract S2-28.
2. **G23** (turn 35) is in this source.
3. **The release runbook at the exact commits:**
   - code `7fee5a87`: 49 backend source files, 55 test files and 103 `shared/` files differ from R;
   - migration hashes re-verified unchanged;
   - the SR-CHANNEL-KIND-01 and S2-26 notes, with the old-client row;
   - item 14's disposable-database run is now cited;
   - the inputs still to settle.
4. **`cp09-proof-table.md` refreshed with the iMac's #962 iPhone cells:**
   - CP-06/07 now has both install columns (iPhone 22 P, 15 P½; A16 10 P, 5 P½).
   - **Gates:** functional truth **76** met (32 partial, 34 open); usable presentation **93** (35, 14); device behaviour **22 on both phones** (92 one or partial, 28 none).
   - The remaining gaps per gate are listed with where they close.
   - OS text size: the owner's word is recorded (normal-range sizes only, restored straight away).
5. **`server-complete-statement.md`:**
   - what the server half proves, per CP package;
   - every deferred-with-disposition item with its reason: G11, G13–G15, G17–G22, SR-ORPHAN-VIS-01, CP06-INFO-LEGACY-01 and CP06-ATTN-REVIEWONLY-01;
   - what it does not claim.

## Tests

| Run | Result |
|---|---|
| PW (`postgres:17`) | **104/104**; pre-fix code: the kind check fails (101 pass, 2 fail including the abort) |
| Round `ac94b2eb` client + this backend | Phase 2: isolation 17, operations 18/18, **freeze 9813/9813**; Execution 150, Phase 4 18, Phase 6 39, Phase 8 408, Interpretation 36, setup contract 8/8 |
| Backend vitest | **2925/2931**, the same 6 inherited, none new |
| `checkLegalRelease` | 4 inherited issues; `activationAllowed=false` |
| Carried | RI 80/80, item 14 9/9, readerWorkMutation 13/13 |

## Register IDs, proposed states

| ID | Proposed |
|---|---|
| SR-CHANNEL-KIND-01 | reported → **source-fixed** (rides the final server-source) |
| CP09-SRV-GAPS-02 | G23 D; G21, G22 deferred-with-disposition |
| CP-09 proof table | updated with the iPhone CP-06/07 cells |
| CP-10 runbook | at the exact commits |
| Server-complete | statement ready; declared only on the published final source |

## Limits

- This is not a source: the final server-source comes after the candidate's round-contract.
- The iMac's cumulative server review (#943) is still to come.
- No device check here.

## Skills used (Impeccable `08d5b470`, text only)

- *harden* › "Input validation": an unknown value is refused by field before any write, never stored or turned into a 500 (SR-CHANNEL-KIND-01).
- *clarify* › "Labels": each deferred item in the server-complete statement states what is not proven and why, not "done".

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
