# MAIN-B5 R: A1 and assembly checks (owner's direct session)

**Who and when:** the owner's direct server session on rora-Server (Claude Opus 5.5), 2026-10-18 18:48–18:55Z, under the owner's grant of 2026-10-18 (Phase 1). It finishes `server-assemble` (execution `server-mve5sfrf-3x4gm`), which stopped at #387 because `check_go` refused the two build side effects. **No production access was used in Phase 1:** no deploy, no SQL, no environment read beyond the local toolchain.

**Worktree:** a detached operator worktree of the `rora-main-b4` clone at `8dacbb317df4b40c9d256c3c0605d1a9b573cd95`, so the managed worktree was not touched.

## A1: admin-portal build

```text
$ cd rora-admin-portal && npm ci --no-audit --no-fund        # 2026-10-18T18:48:56Z, exit 0, "added 102 packages"
$ npm run build                                              # 2026-10-18T18:49:14Z, exit 0
vite v6.4.1 building for production...
✓ 1774 modules transformed.
../backend-logic/priv-portal-dist/index.html                   0.51 kB │ gzip:   0.32 kB
../backend-logic/priv-portal-dist/assets/index-gWww-0Dk.css   71.89 kB │ gzip:  12.68 kB
../backend-logic/priv-portal-dist/assets/index-BYDS45IZ.js   757.01 kB │ gzip: 206.98 kB
✓ built in 3.34s
```

Inputs: `rora-admin-portal` tree `32ac791c2dc61f4450a10686bf4bae081a98016f` (= server `9eea9318`), `package-lock.json` sha256 `3181c4b50234e806f432521f2377930d1610bc0e7a7cb34edf032ed4056317ea`, node v24.14.1, npm 11.11.0, vite 6.4.1. The portal build reads no environment file (`loadEnv` only sets the dev proxy target).

**Before (B4 bundle at `8dacbb31`):**

```text
0c17a593bbe05408f36125e5fb62d562fc429f5d8a8f80f19d03d997e5770bf3  ./assets/index-7XV-J6AN.js
e041d6515d2ff93a5caf73fb77406d155d8b83beea4f2a173c1a54111c1f110d  ./assets/index-SruM_Mj3.css
8f4c2612a337e3483a6249512b607c56290a67193095cbb460f8e92ee72c8226  ./index.html
```

**After (committed as `3123dbcf3003383e53890bd60f92b7c10973813a`):**

```text
1291f4eff02899c11789ed0eddffa55fcec37433fece927cb3374b3f8be49f9b  ./assets/index-BYDS45IZ.js
e40bce05d0dd93130a7cfb19fd1cb807f8890b61eec2838943152db6f938fdc6  ./assets/index-gWww-0Dk.css
4e1433bcb4ed3ece1e76feb7f606b1d58955ba6d75976e6363deb05a90d2bef4  ./index.html
```

**Check:**

```text
"Failed delivery": index-BYDS45IZ.js, occurrences=1
"/decide": index-BYDS45IZ.js, occurrences=1
"Reveal (root, audited)": index-BYDS45IZ.js, occurrences=1
tests/privPortalMount.test.mjs: ℹ tests 10 ℹ pass 10 ℹ fail 0
```

The legal source bindings cover `rora-admin-portal/src` files only, not `priv-portal-dist`, so no binding changes with A1.

## Client build check (local; nothing committed)

```text
$ cd rora-frontend && npm ci --no-audit --no-fund            # 2026-10-18T18:51:23Z, exit 0, "added 287 packages"
$ npm run build                                              # 2026-10-18T18:51:46Z, exit 0 (18:52:01Z)
Command Panel operations isolation — 17 files clean; resources are contract-driven and member accounts are recipe-neutral
Sheet elimination census — 13 registered, 8 removed, 0 still to move (none), 10 retained for the Verse runtime
prebuild contract checks: 18 PASS lines, 0 failures
✓ built in 12.74s

> rora-frontend@0.0.0 postbuild
> node scripts/assertPrivateDataPlaneBundle.mjs

Private-data-plane bundle assertion passed: 69 text assets, 7988547 bytes, 0 forbidden findings.
```

`rora-frontend/dist` is git-ignored; `git status --short` was empty afterwards. The entry built locally (without Vercel's environment) was `dist/index.html` sha256 `b83d184e8730ca33df18c47d3ef7596366651c735971e4b3037bf4868ab11e8d`, with `assets/index-BmBAx-OY.js` and `assets/index-BpdbOEq_.css`. W1's asset receipt is taken from the deployed site, not from this local build.

## Trees

See [tree-verify-r.txt](tree-verify-r.txt) (at `3123dbcf`; the later docs commit changes only `docs/`).

## Backend B5 test set and legal check

- Vitest, the same 44 files and command as [vitest-combined.txt](vitest-combined.txt) (`SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-key npx vitest run <44 files> --maxWorkers=1`): **Test Files  44 passed (44)**, **Tests  944 passed (944)** ([log](vitest-r.txt)).
- node:test ([log](node-test-r.txt)):

```text
tests/subjectMediaReview.test.mjs: ℹ tests 15 ℹ pass 15 ℹ fail 0
tests/privPortalMount.test.mjs: ℹ tests 10 ℹ pass 10 ℹ fail 0
tests/chatAttachmentLimits.test.mjs: ℹ tests 31 ℹ pass 31 ℹ fail 0
tests/msgMediaSafetyUnits.test.mjs: ℹ tests 23 ℹ pass 23 ℹ fail 0
```

- `node scripts/checkLegalRelease.mjs` (exit 1 = not activation-ready, expected):

```text
{"ready":false,"code":"legal_release_not_ready","issues":["release_prerequisites_unresolved","terms_selection_mismatch","privacy_selection_mismatch","release_evidence_incomplete"]}
```

`shared/legal/release.json`: `activationAllowed=false`, 349 source bindings, and no `source_mismatch` (the vite build's `coordinated-legal-release-check` passed too).

## SQL hashes at R

```text
$ (cd backend-logic/scripts/sql && sha256sum -c reviewed-list)    # the 15 lines of release-steps-draft.md §2, unchanged since 9eea9318
MAIN_B5_2026-10-17_report_reason_categories.sql: OK
MAIN_B5_2026-10-17_report_reason_categories.rollback.sql: OK
MAIN_B5_2026-10-18_comment_operation_receipts.sql: OK
MAIN_B5_2026-10-18_comment_operation_receipts.rollback.sql: OK
MAIN_B5_2026-10-18_bug_report_failure_dedup.sql: OK
MAIN_B5_2026-10-18_bug_report_failure_dedup.rollback.sql: OK
MAIN_B5_2026-10-18_aesthetic_public.sql: OK
MAIN_B5_2026-10-18_aesthetic_public.rollback.sql: OK
MAIN_B5_2026-10-18_dormant_subaccounts.sql: OK
MAIN_B5_2026-10-18_dormant_subaccounts.rollback.sql: OK
MAIN_B5_2026-10-18_child_safety_preservation.sql: OK
MAIN_B5_2026-10-18_child_safety_preservation.rollback.sql: OK
MAIN_B5_2026-10-18_lookinto_five_attachments.sql: OK
MAIN_B5_2026-10-18_lookinto_five_attachments.rollback.sql: OK
MAIN_B5_verify_readonly.sql: OK
```
