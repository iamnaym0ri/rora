# Release 2.2.13: server-source (PS-REL-2213)

`server-fix-release` / `server-mw9ykhd0-0ic37`, on the release finding #2368 (R2.2.9 `4b679c6d`) and the coordinator's
approval note.
- **Branch:** `server/platform-sweep-2213`, from `origin/coord/release-2213` `ecc92a9b`, with its commits kept (no
  rewrite or squash). Also pushed as `server/platform-sweep-2213-r` for the full CI.
- **Proposal:** `release-proposal-2-2-13.md`.
- Nothing was applied, deployed, set or installed.

## 1. What this source adds (ONLY the coordinator's two items)

**(1) Privacy Policy r11, exactly as #2366 C** (`release-proposal-2-2-13.md` §1 has the diff):
- **Catalog:** `privacy:2026-11-10.r11:d28d9ff3fd6170fe` = r10 plus the owner's replacement of p16 ¶8 ("What a report
  to NCMEC contains.") and one changelog line, with effective date 2026-12-02. `upcoming.privacy` = r11, and terms
  stay r10. `backups-interim`, `provider-gifs-privacy` and `cloudflare-edge-check` also list r11, after r10; their
  hashes are unchanged (they cover only their paragraphs). Built by `release-2-2-13/legal-r11-build.mjs`, which is
  idempotent and proves r10's bytes first.
- **Binding:** `release.json` `intendedSelection`/`documentHashes` privacy = r11. `reviewedFinalDocuments` is **false**
  until the owner confirms the full r11 text, as for r10 (`5b48bc48` → `16d75ba3`). 357 bindings,
  `activationAllowed=false`.
- **The /privacy notice:** the web's `/privacy` "updated policy" notice and `/legal/upcoming` read the bundled catalog,
  so they link r11 with this build. The served record (`legal_upcoming_notice`) moves from r10 to r11 in grant step
  **L11** (SQL `8087719c…`, rollback `a8391885…`).
  - L11 changes only `privacy_id`, keeping the 31 October events and the 2 December date, so no new 30-day clock.
  - Proof: **11/11** on disposable `postgres:17`, with the real legal migrations, step L and L10 as the live baseline.
- **Legal tests:**
  - `legalR11Correction.test.mjs` (new, 7): r10 bytes unchanged; r11 integrity and date; the exact one-paragraph +
    one-line diff; the owner text verbatim; each claim pinned to the reporter source; the selection; the notices.
  - `legalR10Correction.test.mjs`: its selection test now pins only the r10 terms (the privacy selection moved to
    r11).
  - `legalInterimNotices.test.mjs`: the two `appliesTo` lists gain r10 next to r11.

**(2) `release-proposal-2-2-13.md`:**
- **Deploys:** API, web, Android and iOS. Worker and portal unchanged (checked: 0 changed paths, every lockfile equal
  to R2.2.9).
- **No migration;** the only database write is the legal data step L11.
- **Variables:** the three NCMEC ones (the owner, A2, `production`, never `test`).

## 2. Checks (`evidence/round-2213/ci-local.txt`)

| Check | Result |
|---|---|
| Backend whole vitest (CI env) | **4874/4874**, 313 files; `ncmecReporter` **30/30**, `legalR11Correction` 7/7, `legalR10Correction` 9/9, `legalInterimNotices` 7/7 |
| Baseline, ciGate, worker | syntax, protected data, privilege 1–4, Command Panel 2/6: all exit 0; ciGate 0; worker 9/9 |
| pgproofs | `ncmecReportState` 11, `childSafetyL1Evidence` 28; L11 11/11. The other 32 are carried: no SQL file changed since R2.2.9, where all 34 passed; the hosted run on `-2213-r` repeats all 34 |
| Legal | integrity OK; 357 bound; `checkLegalRelease` = the 4 pre-activation issues only |
| Call tests (client, node:test) | vc 122/122; call permissions 8/8; call report/admission/polling 13/13; the changed contracts 59/59 |
| Browser call fixtures | `callDevice` **9/9**, `call227` **25/25**. The first run of `call227` hit Vite's one-time cold-start dependency reload (log line recorded), and the re-run passed with no change |
| Frontend build and lint | **not run here:** `check_go client-build-check` is refused in `server-fix-release`. The hosted job on the exact head is the proof |

## 3. Findings and limits

- **For android (client test pin, not a product defect):** `rora-frontend/src/pages/legal/UpcomingPolicy.test.mjs:53`
  asserts the upcoming privacy id matches `/2026-11-07\.r10/`. With r11 upcoming it fails: 7/8 legal page tests pass.
  The one-line fix is `/2026-11-10\.r11/`. No required CI job runs it. It is android's file (single writer), so it is
  not changed here.
- **A2 order (coordinator):** as set, the NCMEC variables are applied before the guarded deploy. Applying them
  redeploys live R2.2.9, whose reporter predates the API-doc alignment, until R deploys. The safer order is to deploy
  R first and then apply the variables, which redeploys R itself (proposal §4.1).
- **The vc count:** the coordinator's note says 134; here 122 tests run in `src/main/messages/vc/__tests__` (14 files).
  The other call suites are listed separately above. All pass.
- **Not verified here:** the iPhone camera flip (#2365); the owner checks it on the phones.
- **The candidate moved after the dispatch.** `origin/coord/release-2213` is now `b2c2bd95`, which adds `4322fbc4`
  (PS-FUNC-IOS-782/783: the own preview keeps playing after a camera flip; sharp 720p video). That is 5 client files,
  none of them bound, and it merges cleanly onto this source. It is **not included:** the note fixes the base at
  `ecc92a9b`. Including it is a coordinator decision; it takes one merge commit with no binding change.

## 4. Register

**PS-REL-2213:** open → **fixed-unverified** (source + proposal; live after the 2.2.13 grant, the deploy verification
and both installs).

MAIN UI TOUCHED: none by the server. SWEEP-SOCIAL delta 0. Skills used: none.

## 5. Address review (iMac #2374, PS-REL-SOURCE-784) — `server-address-review` / `server-mw9zdg0n-n7evj`

- **784 fixed:** `origin/coord/release-2213` `b2c2bd95` (adds `4322fbc4`, PS-FUNC-IOS-782/783) is merged into
  `ca52807d` as ONE merge commit, with no rewrite. `b2c2bd95`, `4322fbc4` and `ca52807d` are all ancestors of the
  head. `git diff b2c2bd95 HEAD` equals `git diff ecc92a9b ca52807d`, so r11, L11 and the proposal are preserved
  exactly.
- **Coordinator decisions on #2372, applied:**
  - (a) the merge above;
  - (b) `UpcomingPolicy.test.mjs:53` → `/2026-11-10\.r11/` (a coordinator-approved client test edit; the legal page
    tests now pass 8/8);
  - (c) the NCMEC variables come after the API deploy. Proposal §4 now deploys R with the variables absent, then the
    owner applies A2, which redeploys R itself. The rollback removes the variables before any rollback to R2.2.9, so
    the older reporter never runs with them.
- **Accepted and carried (#2374):** the Child Safety wording; r11 word for word; L11; the 4322 call code; hosted CI
  10/10 on `ca52807d`.
- **Re-run:** backend vitest 4874/4874 (ncmecReporter 30/30); vc 124/124; 80/80; legal pages 8/8; browser fixtures
  `callDevice` 9/9 and `call227` 27/27; legal integrity OK.
- **Unchanged:** the backend, shared, worker, infra and portal trees are byte-identical to `ca52807d`.

## 6. Assembly (`server-assemble` / `server-mwa0b9dn-jfxnp`)

- **R2.2.13** = `17f1aea1` (iMac PASS #2380; hosted 10/10) + the owner-confirmed r11 flag commit + one docs commit, on
  `server/platform-sweep-2213-r`, fast-forward.
- **The owner confirmed the full r11 text** (10 Nov, changelog line included): `reviewedFinalDocuments: true`, pinned in
  `legalR11Correction`. `legal-r11-build.mjs` now resets the flag only when it adds a new r11.
- **Trees, all true:** `evidence/release-2-2-13-assembly/assembly-inputs.json`.
- **Checks:** `evidence/release-2-2-13-assembly/local-checks.txt`.
- **Proposal:** `release-proposal-2-2-13.md` (Assembly section; A1 done; the reporter-mode smoke).
- **Not done:** nothing deployed, applied, set or installed.
