# VERSE-B6S2 revision 2: server turn 30 (26 Oct 2026), the increment-4 server-source

Task `server-continue` (exec `server-mvpssuo2-r5ca2`) on my server-progress #926 (`f0d6be78`), after the rora-Server restart.

**Coordinator:** publish `f0d6be78` (S2-25: C6-S2-DECL applied, INSIGHTS, SETUP-SUMMARY, SR-TEST-INH-01) as **one server-source now**, before my CP-05 round-contract. Android starts increment 4 from it. Keep it a publish:
- confirm the tests on the published code;
- set `cp0607-contract-map.md` to that commit;
- list the increment-4 findings;
- no new work.

## What is published

The turn-29 work, unchanged: code `f42ddca0`, `900ee608`, `507acbd8`; contracts S2-25. The full record is `cp-r2-turn29.md`. This turn adds only documents:
- the map's "Published" header and findings table;
- this note;
- the evidence;
- the context file.

## Re-checked on the published code

Record: `stage2/evidence/s2-r2-turn30-tests.txt`.

| Run | Result |
|---|---|
| Increment4 + ResourcesAndHealth + Cp05Readiness + ContractFixtures + ResourceOpsRecovery | **185/185** |
| `verseB6S2DeclarationDeltaCheck`; `verseB6S2Cp04Declarations` | 14/14; 17/17 |
| Freeze on android's **CP-05 round `755fc050`** + this backend | **9813/9813**, operations 18/18, isolation 17. No freeze delta is needed to start increment 4 |
| Source contracts on `755fc050` | scanner 24/24; Phase 6 39/39; Phase 8 408/408; Execution 150/150; Phase 4 18/18; Interpretation 36/36; authority 6/6, 7/7 |

Carried from turn 29, on unchanged code:
- vitest 2924/2930 (the same 6 inherited);
- Showcase writes I-PG 26/26;
- legal: 4 inherited issues, `activationAllowed=false`.

## Increment-4 findings for android

These are listed in the map, with details in `cp-r2-turn29.md` §5.
- **P1:** CP06-SETUP-COUNT-01.
- **P2:** CP06-HOME-CAP-01, CP06-SETUP-LABELS-01, CP06-LOG-TITLE-01, CP06-INFO-ROUTE-01, CP07-AUTOFOCUS-01, CP07-SHOWCASE-LINKS-01.

## Proposed register states (as turn 29; now published)

| ID | Proposed |
|---|---|
| LG-C-recipe-05, LG-S-recipe-02, LG-ALL-INS-01, LG-R/C-ANA-01, LG-ALL-SETUP-02 | server **source-fixed** (published) |
| LG-ALL-SETUP-01, LG-ALL-TERM-04, LG-ALL-HOME-02b, LG-R-recipe-02 | contract settled |
| SR-TEST-INH-01 | resolved |
| SR-ORPHAN-VIS-01 | deferred-with-disposition |
| CP06-*, CP07-* (android) | reported |

## Limits

- **Next:** the CP-05 round-contract on `755fc050` (#927, rebound #932).
- **iPhone:** the iMac's round is blocked on the XCTest passcode (#930, CP05-IOS-AUTH-01, an owner step).
- No production access, deploy or environment change. Migrations #1–#5 are unapplied.

**Skills used** (Impeccable `08d5b470`, text only): carried from turn 29.
- *clarify*: counts named for what they count.
- *harden*: unknown is never "to do".

`MAIN UI TOUCHED: none.` `VERSE DIRECTION:` D3, as turn 29 (now published).
