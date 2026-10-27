# Round-contract review: android's CP-06/07 client-round `ac94b2eb` (27 Oct 2026)

**Task:** `server-review-round`, exec `server-mvq1cist-1y24z`. **This is the server check of the CP-06/07 gate.**

**Input:** android #955.
- Client `ac94b2ebbb88e879a5bf508e0aac6e415204a1ff`, product `3babc0ea`, shared tree `c13ccc3e`.
- Delta from `755fc050`, against my server-source `2a31e55e`.
- My turn-33 desk check already covered `755fc050..c5ba947e`. This review takes the incorporate delta `c5ba947e..ac94b2eb` and re-checks everything against the round's exact tree.

**Verdict: review-pass.** One P2 (the legal binding's line endings) and the P3s ride in the release candidate, as the coordinator directed.

## 1. Backend, contracts and freeze in the round

| | `ac94b2eb` | `2a31e55e` |
|---|---|---|
| `backend-logic` | `52f4cc84` | **equal** |
| `shared/contracts` | `03da7ca8` | **equal** |
| `shared` | differs in one line: `shared/legal/release.json` re-binds `rora-frontend/src/verseNav.jsx`. **See CP0607-LEGAL-EOL-01**; `activationAllowed=false` | none |

On the round's exact tree (`git archive ac94b2eb`):

| Check | Result |
|---|---|
| Phase 2 | isolation 17 clean, operations 18/18, **freeze 9813/9813**: no frozen command or intent changed |
| Execution | 150/150 |
| Phase 4 | 18/18 |
| Phase 6 | 39/39 |
| Phase 8 | 408/408 |
| Interpretation | 36/36 |
| Scanner | 24/24 |
| Setup-summary contract | **8/8** |
| Authority parity | 7/7 |

## 2. The incorporate delta (`c5ba947e..ac94b2eb`: 3 client files)

| Item | At `ac94b2eb` | Result |
|---|---|---|
| **CP07-COMMENTS-STUCK-01** (P2) | `check()` reads first. The same value settles as confirmed and refreshes Main's cache and event. **A different boolean settles the operation** and says "Main comments still … Your change was not applied." The toggle is enabled again: it is disabled only while busy or while an operation is pending. A failed read keeps "can't be confirmed" and the operation. No resend anywhere | **pass** (fixed) |
| CP06-SETUP-NOCMD-01 | A step with no `commandId` says "Do this in the Verse."; a step whose command is withheld keeps the access sentence | pass |
| CP05-PENDING-ADMISSION-CLIENT-01 (S2-26) | `pendingUploadLabel` reads `_moderation.admission.state` first, then S2-26 `admission.state`: `not_queued` → "Its check hasn't started"; `queued`/`awaiting_review` → "Awaiting review"; `checking` → "Being checked"; `refused`/`decided` → "Not accepted"; `withdrawn` → "Withdrawn"; anything else → "Check status unavailable" | pass (the edge cases are below) |
| CP05-IOS-01 | A quiet refresh re-reads the loaded range with **fresh** cursors (C6-S2-RES-PAGING: cursors bound to caller and filters), page by page, and keeps no stale later-page rows. `nextCursor` comes from the last page read; `pendingMine` from the first | pass (contract); the iMac re-checks it on the device |
| CP05-IOS-02 | The previous task's notice is cleared when a page closes, a create opens, or a draft is continued | pass (presentation; no contract surface) |
| CP06-INFO-LEGACY-01 (P3) | **Not changed.** android proposes deferred-with-disposition: delegating would change the frozen `OPEN_VERSE_INFO` body hash, and the active `verse:info` already opens About | **accepted**. The freeze is mine: a delegation in the candidate comes as one freeze delta (the arm's `bodyHash`/`bodyChars`) |

**Edge cases checked for S2-26:**
- **A `released` owner view** (approved, not yet applied to the row): the label reads "Check status unavailable", **never** "Not accepted", because `_moderation` is read first and `released` isn't in the map.
- **A `decided` state without `_moderation`:** this only arises from a `cancelled` ledger row (`superseded` is never the latest). That upload won't be published without a new upload, so "Not accepted" is truthful.

**Carried by source equality from turn 33:** every other CP-06/07 file is byte-identical to `c5ba947e`, which my desk check passed. That covers SETUP-COUNT, HOME-CAP, SETUP-LABELS, LOG-TITLE, INFO-ROUTE, AUTOFOCUS, SHOWCASE-LINKS and return, Insights, Health, Activity, About, Reader outcomes and RESOPS-CLIENT-05.

## 3. Server links in `cp0607-setting-proof-table.md` (round version, 49 rows)

I checked every server-authorization and persistence cell against the routes and proofs. **No cell overstates its proof.**

**Understated cells** (server facts; CP0607-TABLE-01, P3, doc):

| Row | Table says | Proof is |
|---|---|---|
| Archive display name and description | S, plus "D server config proof supplied" | **D**, AdminConfig **R1–R2** (the archive identity through the route) |
| Reader feature work | S | **D**, `readerWorkMutationPgProof` **13/13** (feature, siblings kept) |
| Hub private room, channel slug, kind, posting mode | S, "no per-field D claim" | **D** since this turn (PW **G23**, §4) |

**Checked and right:**
- Showcase statement: D. It saves through `PATCH /admin/config` `builder_config.tagline`, the route AdminConfig proves; the field itself is not asserted separately.
- Comments: S/F. The route is in-memory; the table is D in B5 (G21, deferred).
- Insights, Setup and Activity: I (G18–G20, deferred).
- Hub rooms, channels and access: PW **D**.
- Curator: **D**.
- Pending human upload: I. The server half is D: RI P12.

## 4. CP09-SRV-GAPS-02 on the branch (no new server-source)

- **G23 closed:** `verseB6S2CommandPanelWritesPgProof` **102/102** (+4). The checks run through the real handlers with the compiled declaration's own submit bodies:
  - `owner:create-room` maps `isPrivate` → `is_private`: the row reads back private with the owner's active seat;
  - `owner:create-channel`: slug, kind, topic and the three policies read back as sent;
  - `owner:edit-channel` saves name and posting mode. Slug and kind are create-only, and the declared edit form never sends them;
  - an unknown posting mode is a 400 with no write.
- **Negative control:** a scratch backend that ignores `is_private` fails G23 (101/102).
- **G21** (the comments route) **and G22** (the About/profile projection) are **deferred-with-disposition**. Both run on Main's card loader or the enter projection, outside the harness. Both are reads, and the A16 observed both in this round.

`cp09-proof-table.md` is regenerated with this round's **A16 Installed column** for rows 94–142, G23 as D, and G21/G22 deferred:

| Gate | Result |
|---|---|
| Functional truth | 67 met, 30 partial, 45 open |
| Usable presentation | 81 met |
| Device behaviour | 15 on both phones, 77 on one or partial |

A P cell that says "F only", "I only" or "harness" now counts as P½. That's stricter than turn 34, so "both" fell from 19 to 15.

## 5. Findings (P2/P3 ride in the release candidate)

- **CP0607-LEGAL-EOL-01 (P2, android): the legal binding is the CRLF hash.**
  - `release.json` binds `rora-frontend/src/verseNav.jsx` to `d17e9202…`. That is the file with **CRLF** line endings. The committed blob (`.gitattributes`: `* text=auto eol=lf`) hashes to **`9e10b7e9…`**.
  - On the round's exact tree, `checkLegalRelease` reports **five** issues: the four inherited plus `source_mismatch:rora-frontend/src/verseNav.jsx`. The round's "4 inherited" was measured on a CRLF working copy.
  - Fix in the candidate: bind the LF bytes (`git show <commit>:rora-frontend/src/verseNav.jsx | sha256sum`), and check the laptop worktree for CRLF (`git ls-files --eol rora-frontend/src/verseNav.jsx`).
  - Assembly re-binds by path anyway, but the candidate's evidence must be true on its own tree.
- **CP0607-TABLE-01 (P3, android, doc):** upgrade the four row groups in §3 to D.
- **SR-CHANNEL-KIND-01 (P3, server, outside this round):**
  - `createVerseChannelHandler` stores any `kind` up to 24 characters. The declared form offers `text`, `announcements`, `rules` and `media`, and the server doesn't check the vocabulary as it does for policies. A direct HTTP call can store a kind no client renders.
  - Proposed: add `kind` to the field-level vocabulary check in the final server-source. Not a release blocker.
- **CP06-INFO-LEGACY-01 (P3):** deferred-with-disposition, accepted (§2).

## 6. Proposed register states

| ID | Proposed |
|---|---|
| CP07-COMMENTS-STUCK-01 | reported → source-fixed → **reviewed** (contract; installed on the A16, `a16-comments-settled`) |
| CP06-SETUP-NOCMD-01, CP05-PENDING-ADMISSION-CLIENT-01 | source-fixed → **reviewed** |
| CP05-IOS-01, CP05-IOS-02 | source-fixed → **reviewed** (contract); the iMac's physical re-check is pending |
| CP06-INFO-LEGACY-01 | **deferred-with-disposition** |
| CP03-FREEZE-07 | source-fixed → **reviewed** (9813/9813 on the round) |
| CP06-*/CP07-* from turn 33 | **reviewed** (carried by source equality) |
| CP0607-LEGAL-EOL-01 | **reported (P2)** |
| CP0607-TABLE-01, SR-CHANNEL-KIND-01 | reported (P3) |
| CP09-SRV-GAPS-02 | G23 **D**; G21, G22 **deferred-with-disposition** |

## 7. Evidence and limits

| Code | What |
|---|---|
| C | the 3-file delta; the tree equalities in §1; the table cells checked against the routes and proofs |
| I | Phase 2 and the source contracts on the round's tree; the setup contract |
| D | PW 102/102 (G23 new, with its control); the turn-33 PW 98 and RI 80 and the turn-34 `readerWorkMutation` 13/13, carried |

**Not run here:** android's tests (118/118, browser journeys) and the A16 evidence, carried as reported. No client file was edited. No production access, deploy or environment change.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Error states": a check that reads a different value must end the operation with the truth, and it now does (COMMENTS-STUCK pass).
- *clarify* › "Labels": "Not accepted" must not appear for an approved upload awaiting release. The `_moderation`-first order guarantees that (the S2-26 edge cases).

`MAIN UI TOUCHED: none` (review only; the adapter uses Main's existing route and cache event; no Main file in the delta). `VERSE DIRECTION: none this turn.`
