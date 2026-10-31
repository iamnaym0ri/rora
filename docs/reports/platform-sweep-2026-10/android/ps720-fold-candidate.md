# PS-UX-IOS-720: buildable cumulative client candidate

PLATFORM-SWEEP r3. Task `android-incorporate-server`; execution `android-mvwruu82-qu2cy`; input #1572 (`3691256f-50df-430d-b4a8-291dc36ba400`). Client parent `8c76f5018be2b935750ba35dbb26b5f044f20f41`; server source `8736a8b3fb4503856fb1c97f65daf38ebf98f821`; cumulative review base `53483b81cc657786cc558970771d4d385f39ead1`.

## Outcome

The source correction for PS-UX-IOS-720 now passes the ordinary build and its unchanged integrity gates. The candidate includes R3C-5 and R3C-6 from `6b725e84` (server pass #1569), the audience launcher fix from `8c76f5018`, and this narrow server refresh. No additional client behavior changed this turn. PS-UX-IOS-720 remains **fixed-unverified** pending independent contract review and physical parity; PS-3.11 remains in progress.

The prior CI lint/audience corrections at `53483b81` remain part of this candidate by ancestry. They are not repeated in the delta from that commit. Accepted #1548/#1563 facets and #1569 carry for unchanged code. MAIN UI TOUCHED: none.

## Exact incorporation

Fetched the supplied server source from the remote. Before writing, proved the three local files equaled the server base `7bff04a5`. Compared parsed JSON and the prior Android request: exactly 3 intent `bodyHash` values, 126 inventory `handlerBodyHash` values keyed by recipe and ID, and one legal source binding. The row sets and old/new values match the request. All other values, including positional fields, are unchanged.

Copied only these three files byte-for-byte from `8736a8b3`:

- `backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json`
- `backend-logic/tests/commandPanelFreeze/frozen/command-inventory.json`
- `shared/legal/release.json`

No broad merge, backend implementation, API, authority, SQL, test rule, lint rule, iOS or dependency edit. The cumulative legal-binding request is marked satisfied; all 15 entries match and no further refresh is requested. **BOUND FILES FINAL: yes.** All 349 source bindings match and `activationAllowed=false`.

## Verification

| Check | Result |
|---|---|
| Ordinary `npm --prefix rora-frontend run -s build` | Passed standard prebuild, Vite build and postbuild; no bypass |
| Prebuild operation contract / freeze | 18/18; 9813/9813 |
| Legal artifact integrity | 349/349; activation remains false |
| Pipeline reconstruction Phase 4 | 63/63 |
| CP05 recovery | 23/23 |
| Phase 6 | 39/39 |
| Authority parity / authority contract | 7/7, 61,440 paired assertions; 51/51 |
| Actual launcher/handler runtime fixture | 22/22 |
| Frontend lint | 0 errors, 115 unchanged warnings |
| Private-data-plane bundle assertion | 92 text assets; 0 forbidden findings |

All were run on the incorporated source. `check_go(android-build)` allowed the build. The tracked-source snapshot uses Node 22.23.4/npm 10.9.9 and the prior exact-lock `npm ci` trees. Lockfile bytes, installed package versions and integrities match (287 frontend and 301 backend entries). No dependency installation/update was needed. Package manifests and locks remain unchanged. Local fixture build variables match the checked-in CI workflow; no production environment or `.env` file was copied. This is a validation artifact, not a phone/store release.

Frontend lock SHA-256: `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.
Backend lock SHA-256: `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`.

The launcher tests execute the actual Reader onClick and VerseNav callback with injected closure dependencies. They do not mount the app or establish physical behavior. The prior handler's 7 failures are recorded in `ps720-launcher-correction.md`; no need to reproduce them again. Ordinary build retains its existing large-chunk warning; the existing Fast Refresh warning remains P3 and out of scope.

## Exact-head CI and release gates

The final pushed commit's GitHub Actions runs are checked **after** this report is committed. Their exact IDs, job conclusions and URLs are recorded in the handoff and `output/ps720-fold-a1/github-<head>.json`. No earlier commit's CI success substitutes for this result. Baseline Checks and Secret Scan run on the role branch. Backend Suites is reserved by the existing workflow for the combined release branch; its new-R run remains a release gate.

The server reviews only the new delta from `6b725e84` (its R3C-5/R3C-6 pass carries). The iMac reviews the narrow server fold separately and rechecks the corrected actual launcher/Exit on the iPhone. The coordinator then assembles a new combined R with the reviewed client/server and native `2f5ea072`. The old `68c9945a` release stopped before apply/deploy. No new release, install, activation or owner acceptance is claimed here.

## Preservation and resume

Start check read context first; tracked tree was clean, 12 inherited untracked paths remain. Grouped messages #1569/#1571/#1572 were read together. Three Vercel guards remain false. No phone, social, production, migration, store or environment action. Both-phone and live evidence remain separate release tasks.

Skills: gh-fix-ci workflow carried for read-only exact-head CI verification. `gh` is unavailable; the existing REST observer uses the configured Git credential in memory and stores only run/job metadata. No secret values are printed or saved.

Evidence: `evidence/ps720-fold/verification.json`. Raw logs and artifact manifest: `C:/rw/main-b4/output/ps720-fold-a1/`. Fresh-session resume: `context.md` beside this report.
