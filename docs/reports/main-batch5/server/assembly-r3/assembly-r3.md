# MAIN-B5 round 3 assembly receipt

**Task:** `server-assemble` (relay execution `server-mvgjbnzr-6w34p`), 2026-10-20.
- **Branch:** `server/main-batch5-r`, on top of `353dd5bf82e13503482544d51290a98671d7a1ac`.
- **Production:** read only; nothing deployed or applied.
- **Proposal:** [release-proposal-round3.md](../release-proposal-round3.md).

## 1. Merges

| Commit | Merge | Input and its gates |
|---|---|---|
| `fa417e7f` | server | `703aa11895c888c48f3afc07916f732284d34a59`: iMac pass #528, server-complete #527 |
| `be690c7e` | iOS | `795bfbe491c300006012f844e9c46a626e6db6ab`: server ios-review pass #489, ios-complete #483 |
| `ab481e59` | client | `5bee7b25893ceb6afab38d94cd7753b2b2037c8b`: iMac client-review pass #535 |

- All three were clean merges (`--no-ff`). Only `docs/reports/main-batch5/index.md` auto-merged, and every section was kept.
- The client candidate already contains both other inputs. So the code tree after the merges equals the client's root tree, `326878a2f6d6c1ae7d500a00dc36f9131f50a2a0`.
- **Verse lane:** `origin` has no `verse/*` branch, and no Verse-lane branch or worktree was used.
- **Verse-lane files in R** (all declared and reviewed):
  - the client's 18 frontend edits (#531, #535): the share icon on 16 recipe files, the `postBlock` liked prop and the Aesthetic phone scarlet;
  - the server's `backend-logic/verseArch/verseService.js` (B5-3.04.2, #515).

## 2. Trees ([tree-verify-r3.txt](tree-verify-r3.txt))

| Path | Equals |
|---|---|
| `rora-frontend/src`, `tests` | client `5bee7b25` |
| `rora-frontend/ios`, `android`, `package.json`, `package-lock.json`, `vercel.json`, `public`, `.well-known` | R3 `c61133d3` (unchanged) |
| `backend-logic` (`f294d256…`) | server `703aa118` |
| `backend-logic/priv-portal-dist`, `rora-admin-portal`, `infra`, `embed-worker` | R3 (unchanged) |
| `shared` | client: `shared/legal/release.json` by-path merge (349 bindings, `activationAllowed=false`) |

**A1 (admin-portal build):** not run, because `rora-admin-portal` and `priv-portal-dist` are unchanged since R3.

## 3. Checks

- **Client build check** (`check_go client-build-check`: go): `npm ci` and `npm run build` in `rora-frontend` pass. The private-data-plane assertion finds 69 text assets with 0 forbidden findings. Nothing was committed. [client-build-check-r3.txt](client-build-check-r3.txt)
- **Backend Vitest, whole suite:** 0 newly failing files or tests vs R3's backend; 2,293 tests pass; the 6 failing tests also fail at R3. [vitest-full-vs-base-r3.txt](vitest-full-vs-base-r3.txt)
- **`node:test` and contracts:** all pass, including the inbox vocabulary contract 31/31. [node-test-r3.txt](node-test-r3.txt)
- **Legal:** 4 inherited readiness issues only; `activationAllowed=false`. [legal-r3.txt](legal-r3.txt)
- **D11 8/8 and D12 9/9** on disposable PostgreSQL, in R's tree. [d11-d12-pgproof-r3.txt](d11-d12-pgproof-r3.txt)
- **Verification script** [MAIN_B5R3_verify_readonly.sql](MAIN_B5R3_verify_readonly.sql), written here:
  - proven 5/5 on disposable PostgreSQL ([proof](verify-readonly.pgproof.mjs), [output](verify-readonly-proof-r3.txt));
  - production baseline, read only: P `t`, D11 and D12 `f` ([baseline](verify-readonly-pre-release-r3.txt)).
- **Production, read only** ([production-read-r3.txt](production-read-r3.txt)):
  - `/health` returns `52412cee`, ok, 14/14 workers;
  - Railway `446995f5` SUCCESS;
  - Vercel production is `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` on both hosts.

## 4. Not done here

- Nothing applied, deployed or configured.
- No phone build or install.
- No admin-portal build, because none was needed.

The owner's release decision and the read-only `deploy-verified` come next.
