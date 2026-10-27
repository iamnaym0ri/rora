# VERSE-B6S2 r2 — independent server review through 174f0b6a

**Verdict: REVIEW-PASS**, scoped to server `174f0b6a3b2d4ec0e696ac98736472eac7d8b261`, cumulative delta from the last independent pass `ad8a093df89cf2b45cce5ee623f1af63f8e9460d` (#860). This includes held source `55927c6af32018e247810784ec0489f082b8b906` (#866) and current #877. No new blocking finding. This is a server-source review, not a complete-client or release verdict.

Task `imac-review-server`, execution `imac-mvpi85d8-g9nkf`, causation `e3a125c3-e734-4c75-a702-dc198ffcd8ce`, 26 October 2026. CP-03/04/09, with the CP-05 timezone-proof correction and CP-10 release prerequisite carried. Review artifacts/context only on `ios/verse-b6-s2`; publication commit is in the relay handoff. No product files edited.

## Exact inputs and boundaries

- Fetched `origin/server/verse-b6-s2` and `origin/android/verse-b6-s2`. All seven supplied artifact SHA256 values match; rehashed after tests with no changes. See `inputs.json`.
- Reviewed the complete `ad8a093d..174f0b6a` diff. The only runtime code changes are `diversityCatalog.cjs`, the report-decision service's missing-function refusal, and its route projection. The frozen baseline changes at one semantic path only. Other changes are contracts, proofs, fixtures and reports.
- Exact source snapshot: `.b6-builds/server-review-174f0b6a`. For combined-source checks, its frontend is exact android `be8ec9bf4de71ce2c5e3f7ef3ccbc9c416255dc1`. Existing dependencies reused; no dependency installation, build or deployment. Snapshot has no production `.env`; runs use a nonexistent dotenv path and synthetic loopback settings.
- Migration files, the refresh driver, invite implementation, authority, resources, shared client and native product files are unchanged by this server delta. The earlier managed-asset, byte-access, atomic-report, grants and role proofs carry by source equality with their original limits. No historical broad suite rerun.

## Findings reviewed

| ID / package | Review and evidence | Proposed state |
|---|---|---|
| CP03-FREEZE-03 / CP-03 | C: exactly `embedded.recipe.http.viaImportedHelper` changes from `[useMemo]` to `[createControlRecovery, useMemo, useVerse]`. No other frozen file changes. I: exact combined source passes **9603/9603**. iMac did not regenerate or overwrite the freeze. | Reviewed reconciliation |
| RC-REC-01 / S2-16 / CP-04 | C: service sets `resolved_by` only on `resolved`/`dismissed`; non-final replay attribution is internally checked against the latest history actor, which is not a new projected actor field. S2-16 therefore correctly allows “you”, “the owner” or “someone else” only from final-state `resolved_by`, and no attribution for non-final status reads. Actual nine-case client/native proof on `cc688ebc` carries from #873; no rerun or new client verdict. | Reviewed, carry unchanged physical scope |
| SR-S214-01 / CP-04 | C/I: missing decision RPC returns `503`, `MODERATION_DECISION_UNAVAILABLE`, `reason: unavailable`, `available:false`; route preserves the code. The real governance handler fixture and no-write assertion pass. Independent consumer probe classifies this exact fixture as `unavailable`; removal of the code classifies as `uncertain`. | Reviewed server repair; dependency-live pending #4 |
| SR-AD8-TEST-01 / CP-05/09 | I-PG: corrected assertion compares `purge_after` against `deactivated_at + interval '30 days'` in the session zone. The exact proof passes **62/62 in America/Chicago and 62/62 in UTC**. It no longer assumes 720 elapsed hours across DST. | Reviewed fixture/environment correction |
| CP04-DECL-01 / S2-17 / CP-04 | C/I: Reader and Showcase reuse `comms:invite`, `access:invite-links`, the shared invite source and existing HTTP. No fake setup completion (`inviteSurface(null)`). Showcase enables moderation and declares `showcase:report-wall` on the shared intake with `target_type` seeded from the command. Existing authority still controls requests; no new endpoint or authority grant. | Reviewed server declaration half; client open |
| Item 14 propagation / CP-04/10 | C/I: actual refresh candidate function, evaluated without its entry point or database client, changes only the permitted paths and equals fresh compilation. Reader **35 paths**, Showcase **8**, Channel Hub **0**; stale revision/version stamps are refused. Source rows remain unmodified. | Reviewed preparation; owner release decision pending |

The catalog leaves communication, rooms, channels and chat off in Reader/Showcase. Channel Hub's compiled payload is byte-identical before/after; recipe hashes are unchanged. The existing invite handler remains gated by `verse.access.manage`; queue reads require review, decisions require review and resolve. The whole governance suite includes the new real-handler cases using compiled Reader/Showcase manifests: owner mint/list, member refusal, member filing and moderator queue read. Auth and database dependencies are isolated fixtures, not real accounts.

The CP-07 patch now contains only its prepared O13 controls and two `autoFocus` removals. Its **11/11** test applies it only to disposable scratch source. It is not applied to this product source.

## Refresh and release truth

The existing `refreshActiveCommandPanelManifests.mjs` was **not run**, in either plan or apply mode. Its pure candidate calculation was isolated for verification; no production or database entry point was invoked. The script itself is byte-identical to the prior pass. Source inspection confirms a serializable transaction, locked target set, digest/revision/version checks and all-or-none writes to the compiled projection plus its version stamps. This is source review of the transaction boundary, not a new database execution proof.

Existing valid stored manifests remain unchanged until their next owner configuration compile or an owner-authorized refresh at release. The optional refresh affects all active canonical non-predefined Verses selected by the driver, not just these two recipes. The release proposal correctly calls out that row rewrite and leaves it to the owner. Its two allowed payload paths are `/manifest/runtime/commandPanel` and `/manifest/recipe/firstRunTasks`.

Migrations #1–#4 remain unapplied to production. Their files and previously reviewed sensitivity/proofs are unchanged. #4 must precede the API for new report decisions to work; the release proposal preserves that order and adds the runtime-identity privilege check without deciding a real report. W-2 remains gated by its separate live receipt. No production database, environment, deploy, or refresh action occurred.

## Verification and retained failures

| Command / probe | Independent result | Evidence |
|---|---|---|
| `node tests/verseB6S2Cp04Declarations.contract.mjs` | 17/17 | `declarations.txt` |
| `node tests/verseB6S2DeclarationDeltaCheck.mjs` | 11/11 | `prepared-delta.txt` |
| `node node_modules/vitest/vitest.mjs run tests/verseB6S2Governance.test.mjs` | 120/120 | `governance.txt` |
| `node --loader ./tests/helpers/imac-pg-loader.mjs tests/verseB6S2CommandPanelWritesPgProof.mjs` | 62/62 in each of America/Chicago and UTC | `panel-pg-America-Chicago.txt`, `panel-pg-UTC.txt` |
| `node tests/commandPanelFreeze.contract.mjs` on be8ec9bf + reviewed backend | 9603/9603 | `freeze.txt` |
| `node tests/channelHubSetupChecklist.contract.mjs` | 17/17 | `setup.txt` |
| `node tests/verseAuthorityParity.mjs` | 7/7; 61,440 paired assertions / 1,280 actors | `authority.txt` |
| Independent actual refresh, supply and result-classification probes | 11/11 | `independent-boundaries.mjs`, `.txt` |
| Unmodified `commandPanelOperationsContract.mjs` on the current combined source | **FAIL retained**, first Reader missing-supply assertion | `operations-unsupplied.txt` |

The operations failure is expected at this contract-before-client boundary, not a pass: independent inspection finds four Reader and six Showcase errors (one `DECLARED_CONTROL_UNSUPPLIED` and one `DECLARED_SURFACE_UNSUPPLIED` per missing id). Supplying exactly the two Reader or three Showcase **ID placeholders** makes the real validator accept them; removing any one restores refusal. This proves the declaration/supply gate, not working commands, capability-safe rendering or a usable client. Android must implement those commands, the Showcase staff Reports destination and capability/manifest checks before the integrated client can pass.

The independent probe's first run passed the six refresh assertions, then failed because the review harness incorrectly expected every error to use the control code instead of distinguishing surface errors. Both the first script and raw failure are retained. The corrected probe also uses `outcomeState`, the documented presentation field, for outcome classification. No product change was made to get a pass. This is a review-harness mismatch, not a product defect.

Disposable PostgreSQL is existing embedded **18.4** on this Mac, not the server's Docker PG17. The loader replaces only the disposable-engine launcher; test assertions and SQL are exact source. Both engines shut down cleanly. The earlier raw 61/62 Chicago failure remains in `server-review-ad8a093d-evidence/panel-writes-pg.txt`, with its historical classification. Supplied broad **2764/2770 with six inherited failures** is carried as supplied only; it was not rerun or renamed PASS.

## Register, remaining work and evidence levels

- CP04-DECL-01 advances to **reviewed, server half only**. `LG-S-mod-07`, `LG-ALL-mod-01`, `LG-ALL-members-11` gain reviewed declaration/handler evidence; their client and installed links remain open. Reader already declared its report control/queue; `LG-R-mod-06` still needs client completion. No new member-target-specific proof advances `LG-ALL-members-10` in this delta; earlier proof carries.
- `LG-C-mod-03` gains the scoped reviewed SR-S214-01 contract and carried RC-REC-01 attribution evidence. No whole-row completion or new owner acceptance.
- CP-04/05/09 remain **in_progress**. Client commands, manifest/capability exposure, family phone review and production propagation remain required. Android's next client-round triggers its own physical review. CP-07 remains prepared, not implemented by this server delta.
- No new finding blocks this server-source pass. The unsupplied client commands block an integrated client/release pass until Android supplies them. Owner refresh selection and production grants remain release work; no owner action is needed to finish this review.

Evidence codes: **C** = source/contract; **I** = isolated fixtures/compiler; **I-PG** = disposable database. The declaration test labels “P1/P2” are test case names, **not physical-phone evidence**. **P2: none for the server delta. D/O: none for acceptance.**

## Owner-requested phone reconnect during this turn

The owner separately requested reconnecting the phone and then confirmed “pass entered”. Using the rora-iphone skill under `imac-managed`, WDA became ready; a native screenshot and accessibility read showed Rora foreground with no OS prompt. One freshly located Feed tab tap returned to Main Joined Feed; the final capture was during its loading state. WDA and both owned USB forwards were stopped and the lock released. No install, build, settings/social write, logout or account switch. No fresh journal or installed-asset audit was performed; earlier preservation receipts remain historical. Live screenshots/accessibility stay private and untracked. Sanitized `reconnect-receipt.json` records this only as connection evidence, not server or Command Panel proof.

## Skills, territory and handoff

Pinned kit reverified **123/123**, manifest `d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6`. Impeccable `08d5b470495d242ca0470f4aeae1956c3a074f83`, text only: `clarify` errors/permissions required the typed-refusal consumer check and final-only attribution; `harden` permission/edge-state boundaries drove the stale-stamp and missing-supply negatives. Artifacts: `independent-boundaries.*`, governance and source checks. Required operate/adapt.native/ios/layout/typeset/audit.native references read; no UI edits, launcher or hooks. `rora-iphone` used only for the owner-requested connection check and cleanup.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn** (no new design/phone-behavior certification). No shared client/backend/native product edits. Five inherited untracked groups preserved.

Next: server carries the exact-source pass and the migration/refresh release prerequisites. Android completes CP-04 on this source and requests CP03-FREEZE-04 with its family round. Coordinator updates scoped register links. Fresh session starts at the iMac context file and this report.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-174f0b6a.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-174f0b6a-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
