# Round-contract review: android's successor client-round `02a61e7b` (27 Oct 2026)

**Task:** `server-review-round`, exec `server-mvq7d9tp-qdh39`. A short delta review, as the coordinator approved.

**Input:** android #966.
- Client `02a61e7bdfe86b416e817beea5ac01bd928b51a7`, on `ac94b2eb`.
- Checked against my unchanged server-source `2a31e55e`.

**Verdict: review-pass.** No contract surface changed. The two new P2s are client-only.

## 1. Trees, freeze, legal

| | `02a61e7b` | `2a31e55e` |
|---|---|---|
| `backend-logic` | `52f4cc84` | **equal** |
| `shared/contracts` | `03da7ca8` | **equal** |
| `shared/legal/release.json` | `rora-frontend/src/verseNav.jsx` → `9e10b7e9…` = the committed LF bytes | |

**CP0607-LEGAL-EOL-01 is fixed:** `checkLegalRelease` on the round's exact tree (`git archive`) shows **4 inherited issues** again, with `activationAllowed=false`.

On the round's exact tree:

| Check | Result |
|---|---|
| Phase 2 | isolation 17, operations 18/18, **freeze 9813/9813** |
| Execution | 150/150 |
| Phase 4 | 18/18 |
| Phase 6 | 39/39 |
| Phase 8 | 408/408 |
| Interpretation | 36/36 |
| Setup-summary contract | 8/8 |

## 2. The delta (`ac94b2eb..02a61e7b`: 2 client files)

| Item | At `02a61e7b` | Result |
|---|---|---|
| **CP07-IOS-CURATOR-01** (`useReaderRuntime.js`) | Each part of the curator save is described on its own: fulfilled → "saved"; **400, 401, 403, 404, 409, 413, 415, 422, 429** → "not saved", plus the server's own reason; anything else (503, other 5xx, network, unknown) → "couldn't be confirmed". "Your edits are kept." either way | **pass.** The classes match C6-S2-RS and the curator routes. Those routes answer typed `ReaderRuntimeError`s (`READER_CURATOR_INVALID`, `READER_CURATOR_LINK_INVALID`, `READER_PROFILE_INVALID`, `READER_FAVOURITES_INVALID`: 400), screening `422 content_refused`, an archived favourite (409), too many favourites (400) and `429 RATE_LIMITED`. Their `error` texts are plain sentences ("That link address cannot be used."). A 500 (`READER_INTERNAL_ERROR`) or a 503 reads "couldn't be confirmed", which is conservative and never false |
| **CP07-IOS-HUB-SCROLL-01** (`commandPanelBlock.jsx`) | On a phone page the focus target is the task heading (`.cp-task-heading h2`), scrolled to the start instead of centring the form | **client-only.** No request, state or label changed; no contract surface |
| CP09-A16-REPORT-SAFEAREA-01 (new P2) | The Reader report sheet's title and close sit under the status bar at OS 1.08 with the keyboard open; Details and Send stay reachable | **client-only** (sheet layout). The report request, its refusal and its receipt are unchanged |
| CP09-SETUP-BACK-01 (new P2) | Setup → "Add first reference" → Back lands on Resources, and then the panel index, not Setup | **client-only** (origin and return navigation). A fix that changes a frozen handler body comes to me as ONE freeze delta; no API change |

## 3. CP0607-TABLE-01: the supplied-D cells

The round's `cp0607-setting-proof-table.md` carries **14** server cells with D. **All 14 match my sources and tests:**

| Rows | Cells | Proof |
|---|---|---|
| Archive display name, Archive description | authorization and persistence | AdminConfig **R1–R2**: the owner route; `reader.displayName` and `reader.description` read back |
| Reader feature work | authorization and persistence | `readerWorkMutationPgProof` **13/13** (siblings retained) |
| Hub private room on create, channel slug, kind, posting mode | authorization and persistence | PW **G23**, "102/102 at server `f5d3f4cb`", right for that commit. On the branch it is now 104/104 at `7fee5a87` with SR-CHANNEL-KIND-01 |

**CP0607-TABLE-01: fixed.**

## 4. Proposed register states

| ID | Proposed |
|---|---|
| CP0607-LEGAL-EOL-01 | reported → source-fixed → **reviewed** (4 inherited on the LF tree) |
| CP07-IOS-CURATOR-01 | source-fixed → **reviewed** (contract) |
| CP07-IOS-HUB-SCROLL-01 | source-fixed → **reviewed** (no contract surface) |
| CP0607-TABLE-01 | reported → **reviewed** (fixed) |
| CP09-A16-REPORT-SAFEAREA-01, CP09-SETUP-BACK-01 | **reported (P2, android, client-only)** |
| CP06-INFO-LEGACY-01 | deferred-with-disposition (unchanged) |

## 5. Unresolved (server, for the final server-source next turn; not fixed here)

- **SR-CHANNEL-KIND-01:** fixed on the branch (code `7fee5a87`), not yet published. It is published in the one final server-source.
- **Assembly note:** `shared/legal/release.json` changes on both branches. android re-binds `verseNav.jsx` (`9e10b7e9…`); I re-bind `verseService.js` (`4170d787…`) and `verseModel.js` (`40ef8252…`). The combined source must carry both by path, then `checkLegalRelease` must show the 4 inherited issues.
- **A freeze delta**, only if android's CP09-SETUP-BACK-01 or CP06-INFO-LEGACY-01 fix moves a frozen body.

## 6. Evidence and limits

| Code | What |
|---|---|
| C | the 2-file delta; the routes' error codes; the 14 table cells against the proofs |
| I | Phase 2 and the source contracts on the round's tree; the legal check on the LF tree |

**Not run here:** android's tests (69/69 focused, 11/11 new) and its A16 evidence, carried as reported. No client file was edited. No production access, deploy or environment change.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Error states": a definite refusal (with its reason) and an uncertain result ("couldn't be confirmed") are different states, and the curator save now keeps them apart for each operation (CURATOR-01 pass).

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
