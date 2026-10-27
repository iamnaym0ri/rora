# Server turn 34: CP-09 assembled (combined proof table, three gates, usability tasks), 27 Oct 2026

**Task:** `server-continue-after-source`, exec `server-mvpzqj12-72758`. **Input:** my server-source `2a31e55e` (#951). **Coordinator note:** chunk D, CP-09, while android builds the CP-06/07 round. **Server-progress, not a source.**

**No product change**, no production SQL, deploy or environment change.

## Delivered

`stage2/server/cp09-proof-table.md`:

**§1 The combined table: 142 settings.**
- **Sources:** CP-04 40 and CP-05 53 rows from the iMac's tables at `ios/verse-b6-s2` `c8c12f9e` (android's cells plus the iOS column), and CP-06/07 49 rows from android `c5ba947e`.
- **Each link** is re-coded to its strongest S/F/I/D/P. The A16 and iPhone install columns are kept separate.
- **Server upgrades** carry the proof ID: PW G1–G8, R7/R8, I2, X, V; RI G10/G12/G16, P3/P7/P12; DU U9; AdminConfig R1–R2; WK; readerWorkMutation 13/13, run this turn. Every remaining S or I server link carries its gap ID.

**§2 The three gates per row:**

| Gate | Result |
|---|---|
| Functional truth | **66 met**, 31 partial, 45 open |
| Usable presentation | 78 met, 39 partial, 25 open; every family still needs its presentation review |
| Device behaviour | **19 on both phones**, 58 on one or partial, 65 none |

**Where each missing row closes:**
1. the CP-06/07 phone passes;
2. the CP-09 phone turns (fixture paths);
3. the server's next turn: new gaps **G21–G23** (comments route, About/profile projection, Hub per-field persistence);
4. deferred-with-disposition: G11, G13–G15, G17–G20, plus Health's O after E1/E2;
5. release: migrations #2/#4/#5, item 14, E1/E2.

**§3 Usability tasks:**
- Reader R1–R7, Channel Hub H1–H6, Showcase S1–S5;
- each with a tier, an observable acceptance line and the rows it exercises;
- fixture paths only; the 9 layouts rotate across both phones;
- the 130%/200% OS text-scale checks need the owner's word before any phone setting change.

## Evidence

- `readerWorkMutationPgProof` (embedded Postgres): **13/13**, including "feature changes one semantic coordinate and preserves every sibling".
- Nothing else ran. Every other cell is carried from its named table or proof (see §0 of the table).

## Register IDs, proposed states

| ID | Proposed |
|---|---|
| CP-09 assembly | delivered (doc) |
| CP09-SRV-GAPS-02 (G21–G23) | reported, server P3, next substantive turn |
| CP09-PHONE-01 | reported (client halves and device cells) |
| CP09-UP-REVIEW-01 | reported (one presentation review per family) |
| CP09-TEXTSCALE-01 | owner word needed |
| CP09-SRV-GAPS-01 | unchanged from turn 33 |

## Limits

- CP-06/07 has no installed column yet.
- The re-coding is mechanical (a cell's strongest code).
- No owner acceptance is implied.

## Skills used (Impeccable `08d5b470`, text only)

- *clarify* › "Labels": acceptance lines state what a person sees.
- *harden* › "Edge cases": each task carries its failure branch.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
