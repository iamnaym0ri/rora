# Server findings delta cross-check

**Verdict: review-pass** on `240c52d2cf85d59462956ccfa03bd1d5293dc70a`,
`server/platform-sweep`, server-findings #1136 /
`d150d556-7d3b-4190-b9be-00a64865f2f2`.
Task `imac-crosscheck-server`, execution `imac-mvt1cgei-9dbhr`.

This closes the one documentation correction requested in #1134 on
`144e9fe3e376e7a6164297aee0cd55a27b37173a`. The whole-set review in #1127
and the accepted revisions in #1134 carry forward. This accepts the findings
as evidence for triage; it does not close their product defects.

## Delta and verification

Fetched the exact remote commit. Five supplied artifact SHA-256 values match.
The delta has five server report/evidence files and no product changes. Only
PS-SAFE-API-011 differs in the register; its Apple 1.2 criterion remains pinned
to 28 October 2026 and the brief's D2-L2 requirement. R-015 stays under
`supersedes`. All other records and mappings are unchanged.

The 60-record totals remain 5 P0 / 13 P1 / 26 P2 / 16 P3, with 48 open,
8 fixed-unverified, 2 verified, 1 deferred and 1 accepted-risk; 30 require an
owner decision. The server ledger and reversal receipt are byte-identical to
the accepted input. Catalog receipts and their scripts are unchanged. No
production query or saved script was executed by this reviewer.

## Accepted correction: PS-SAFE-API-011

Finding 011 and report §§2, 9, 11.2 and 11.5 now distinguish these paths:

| Path at the reviewed commit | Supported result |
|---|---|
| `moderationHooks.js:369–374`, `moderateVerseIdentityField` | A flagged/visible result is blocked because the decision is not clean. |
| `verseService.js:5698–5718` and `18836–18869`; `readerRuntimeService.js:934–949`; `translationRoutes.js:487–501` | Callers refuse the identity/config text, changed Reader note or setup name/address before the write/generation proceeds. |
| `identityService.js:536–561`; `verseModel.js:629–663` | Main and Verse-persona profile data is saved before its moderation hook runs. The ordinary profile hook leaves the baseline hit flagged and visible. |
| `moderationHooks.js:376–379` | The newly disclosed error residual is real: the catch returns `blocked:false` with no decision. It remains covered by open 011 and its proposed fix. |

Paths are under `backend-logic/`: hooks under `moderationArch`, identity service
under `roraArch/services`, Verse model/service under `verseArch`, Reader under
`verseArch/recipes`, and translation under `verseArch/translation`.

P0 remains supported by the D2-L2 gaps on DMs, comments, Verse chat and profile
bios. The report no longer generalizes the ordinary decision result to the
stricter identity caller. Its fixture label also replaces the ambiguous “I”
label, so isolated execution is not presented as installed-app evidence.

The new server fixture was inspected, including its real-decision import,
baseline-shaped policy, persistence substitution and assertions that the hook
actually ran. Its supplied receipt records 6/6 across the old and new fixtures.
Independently executed **4/4 focused checks** against exact product git blobs:
flagged/visible decision; identity refusal; profile visibility using the real
normalizer; and the identity error residual. External service access is denied,
persistence is replaced with the real decision function, and queueing is a
no-op. These checks prove return contracts, not live writes or database effects.

## Carried conclusions and limits

The previous coverage, severity, pinned-criterion, D8, old-ID and server-cleanup
acceptances carry. No additional correction is required for this delta. The
reported gaps remain: Python dependency audit, live portal appeal/user-action
proof, provider/console unknowns and the publication-gate environment value.
Owner scope deferrals are not missing audit rows.

Server cleanup acceptance does not prove iPhone DM 337 removal or staged-upload
cleanup; those remain in the separate iMac ledger. No phone interaction occurred.
The L1 source review also carries; its deployment and benign phone upload proof
belong to the final combined release. There is no new owner acceptance.

PS-1.15 remains **in_progress** overall, with the iMac→server cross-check now
passed on this exact commit. Server→android #1124 carries; android→iMac is a
separate edge. The coordinator controls the Phase 1 closing gate.

Verification: offline assertions in `evidence/server-crosscheck-240c52d2/verify.py`
pass; `boundaries.mjs` passes 4/4 with Node 22.23.3 and
`--experimental-vm-modules --test`; `git diff --check` is clean. No broader
unchanged suite was repeated. Evidence labels: **C** source/offline checks;
**fixture** isolated execution; **D** prior attributed read-only receipts;
**O** existing scope directives. No new P2/two-phone or I/installed claim.

Skills used: none. Five inherited untracked entries preserved. Three Vercel
guards remain false; legal activation stays false. Only iMac documentation and
evidence authored; no build, install, product edit, deployment, environment
change, production write or social action. **MAIN UI TOUCHED: none.**

Fresh-session entry: context.md at this review's publication commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/crosscheck-server-240c52d2.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-crosscheck-240c52d2/verification.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-crosscheck-240c52d2/boundaries.tap
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
