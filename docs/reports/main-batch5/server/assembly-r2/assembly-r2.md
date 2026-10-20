# MAIN-B5 round 2 assembly receipt

**Task:** `server-assemble` (relay execution `server-mvfu3xw0-s3olc`), 2026-10-19. **Branch:** `server/main-batch5-r`, on top of `cee77187d219166edc7f3749c1e32ef6496a9236`. **Production:** read only; nothing deployed or applied. **Proposal:** [release-proposal-round2.md](../release-proposal-round2.md).

## 1. Merges

| Commit | Merge | Input and its gates |
|---|---|---|
| `d76a086e` | server | `58fd97c7be5b6af75acf63910e1b32a12f265667`: iMac pass #434, server-complete #436 |
| `c1125812` | iOS | `6a5282e00e3e999ee7dad1f399ee8a0a54f89a49`: server ios-review pass #427, ios-complete #448 |
| `1bf0b2ca` | client | `02929ff8504badd805316a9df5fdaf63407088c9`: iMac client-review pass #446 |

- All three were clean merges, with no conflict to resolve. The client candidate already contains both other inputs: `58fd97c7` and `6a5282e0` are its ancestors. So the code tree after the merges equals the client's root tree, `1a72490e34510f198f4e40261d4e7c7d22f77eb3`.
- **Verse lane:** `origin` has no `verse/*` branch, and no Verse-lane branch or worktree was used. The Verse-lane files R touches are the two declared earlier, `backend-logic/verseArch/verseService.js` (B5-2.09.2) and `verseModel.js` (B5-2.10).

## 2. Trees ([tree-verify-r2.txt](tree-verify-r2.txt))

| Path | Equals |
|---|---|
| `rora-frontend/src`, `android`, `tests`, `package.json`, `package-lock.json` | client `02929ff8` |
| `rora-frontend/ios` | iOS `6a5282e0` (and the client) |
| `backend-logic` (`c11fbb69…`), `rora-frontend/vercel.json` (`git.deploymentEnabled:false`), `rora-frontend/public` and `.well-known` | server `58fd97c7` |
| `infra`, `embed-worker`, `rora-admin-portal`, `backend-logic/priv-portal-dist` | R `28f1646a` (unchanged) |
| `shared` | server, except `shared/legal/release.json`: the client's by-path merge (349 bindings, `activationAllowed=false`) |

**A1 (admin-portal build):** not run, because nothing it builds from changed since R. The portal source and its two `backend-logic/moderationArch/privilege/privPortal*` inputs are identical, and `priv-portal-dist` equals R's.

## 3. Checks

- **Client build check** (`check_go client-build-check`: go): `npm ci` and `npm run build` in `rora-frontend` pass. This includes the prebuild contracts and the private-data-plane assertion: 69 text assets, 0 forbidden findings. Nothing was committed. [client-build-check-r2.txt](client-build-check-r2.txt)
- **Backend Vitest, whole suite:** 0 newly failing files or tests vs R; 2,246 tests pass; the 6 failing tests also fail at R. [vitest-full-vs-base-r2.txt](vitest-full-vs-base-r2.txt)
- **`node:test`:** all six files pass (15, 10, 31, 23, 7 and 38 tests). [node-test-r2.txt](node-test-r2.txt)
- **Legal:** 4 inherited readiness issues only; `activationAllowed=false`. [legal-r2.txt](legal-r2.txt)
- **Production, read only:** [production-read-r2.txt](production-read-r2.txt)
  - `/health` returns `28f1646a`, ok, 14/14 workers.
  - Railway `8877da0d` SUCCESS.
  - Vercel production is `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz` on both hosts.
- **Live functions vs proof fixtures:** byte-identical for all three. [live-vs-fixture-r2.txt](live-vs-fixture-r2.txt)
- **Verification script** [MAIN_B5R2_verify_readonly.sql](MAIN_B5R2_verify_readonly.sql), written here:
  - proven 7/7 on disposable PostgreSQL ([proof](verify-readonly.pgproof.mjs), [output](verify-readonly-proof-r2.txt));
  - the production baseline, read only, gives P and INV `t` and D8–D10 `f` ([baseline](verify-readonly-pre-release-r2.txt)).
- **Website before W1, read only:** [w1-before-r2.txt](w1-before-r2.txt). A TikTok in-app iPhone user agent still gets the crawler card, which is the #402 defect that W1 fixes.

## 4. Not done here

- Nothing applied, deployed or configured.
- No phone build or install.
- No admin-portal build, because none was needed.

The owner's release decision and the read-only `deploy-verified` come next.
