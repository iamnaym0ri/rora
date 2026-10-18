# MAIN-B5 combined R: assembly log (pre-A1 checkpoint)

**Task:** `server-assemble`, execution `server-mve5sfrf-3x4gm`. Branch `server/main-batch5-r`, built from `ce477fc694f2805db541b2a8eec67dae869cd584` (the R3 lineage). **Status at `8dacbb31`: not final, because A1 was blocked** (see below). **Finished on 2026-10-18 by the owner's direct session** (see "Finished" at the end): A1 is `3123dbcf`, and the combined R is the branch head published in the `combined-source` handoff.

## Inputs, exactly

| Input | Commit | Reviewed |
|---|---|---|
| Server | `9eea9318f00346b9be91948c2ade088aab3550ae` | iMac pass #374; server-complete #377 |
| iOS native | `ec19d603937fae926b34d98ffd03e721540610bd` | ios-complete #352; server ios-review pass #358 |
| Client | `3a2c4c5351943f94bf9ce0d60541ce6c08c7e766` | iMac client-review pass #385 |

**Lineage:**
- All three descend from `ce477fc6`, and none contains another.
- No Verse-lane commit or branch was used.
- The client's two declared minimal recipe-prop edits (`ReaderView.jsx` and `ShowcaseDiscussion.jsx`, 3 lines each, B5-01.6/03) arrive with it.

## Merges (no feature code)

1. `0ba4abd9`: merge server `9eea9318`. Clean.
2. `cab12810`: merge iOS `ec19d603`. One conflict: `docs/reports/main-batch5/index.md` (add/add). Resolved by keeping both sections: Server, then iMac.
3. `b286d46c`: merge client `3a2c4c53`. Two conflicts, resolved as follows:
   - `docs/reports/main-batch5/index.md` (add/add): kept all three sections, Server, iMac, Android.
   - `shared/legal/release.json`: merged **by path**. The result is the union of both sides' `sourceBindings` (349 entries), each recomputed from the merged tree. Every value equals one side's value; none differs from both. All other fields are identical on both sides, and `activationAllowed` stays `false`.

## Tree verification (R head `b286d46c` against the owning input)

| Path | Tree | Equals |
|---|---|---|
| `backend-logic` | `e3bd6f43…` | server `9eea9318` |
| `infra` | `05c948f4…` | server; also unchanged from R2 |
| `rora-admin-portal` | `32ac791c…` | server |
| `rora-frontend/public` (association files) and `vercel.json` | `8eb41a99…`, `b9d465d3…` | server |
| `rora-frontend/src` | `985f658f…` | client; also the tree the iMac built and installed for #385 |
| `rora-frontend/android`, `rora-frontend/tests`, `package.json` | `690e2a2a…`, `a6bdbf58…`, `1ad07e53…` | client |
| `rora-frontend/ios` | `6c7be40e…` | iOS; also the installed native tree |
| `shared/legal` | `49f7bc32…` | the by-path merge above |

## Checks on the combined tree

- **Backend B5 Vitest set:** 44 files, **944 tests pass** ([log](vitest-combined.txt)).
- **`node:test`:** media review 15/15, portal mount 10/10, chat limits 31/31, message media safety 23/23 ([log](node-test-combined.txt)).
- **Legal:** `checkLegalRelease.mjs` shows only the 4 inherited readiness issues; no binding mismatch; `activationAllowed=false`.

## Blocked: A1 and the client build check

- `check_go("admin-portal-build (A1 …)")` returned **`go:false`**: the action is not in `server-assemble.allowed_side_effects []`.
- The client build check is a build side effect too, and the worktree has no `rora-frontend` or `rora-admin-portal` dependencies. Installing them is not allowed under the same empty list.
- No build was run. Without A1, R would serve the B4 admin-portal bundle: no CSAM panel, reason chips, Remove/Keep or Failed-delivery panel. So R is not final.

**To finish:**
1. Authorize `admin-portal-build` (`npm ci` plus `vite build` of `rora-admin-portal` into `backend-logic/priv-portal-dist`) and `client-build-check` (`npm ci` plus `vite build` of `rora-frontend`, local, with no output committed) for `server-assemble`, then retry it.
2. The retry adds the A1 commit, re-verifies the trees, writes `release-proposal.md` and publishes the exact R as `combined-source`.

## Finished (owner's direct session, 2026-10-18 18:48–18:55Z)

Under the owner's grant of 2026-10-18 (Phase 1, no production access), the owner's direct server session ran the two blocked steps outside the relay and finished assembly:

1. **A1:** `3123dbcf3003383e53890bd60f92b7c10973813a` rebuilds `backend-logic/priv-portal-dist` from the server's portal source. The assets contain `Failed delivery`, `/decide` and `Reveal (root, audited)`, and `privPortalMount` passes 10/10.
2. **Client build check:** `npm ci` and `npm run build` of `rora-frontend` passed locally. Nothing was committed.
3. **Re-verified at `3123dbcf`:** `backend-logic` is now `1c1e8484…` and differs from server `9eea9318` only in `priv-portal-dist` (4 paths); every other tree in the table above is unchanged. The B5 Vitest set passes (44 files, 944 tests), node:test passes 15/10/31/23, and `checkLegalRelease` reports only the 4 inherited issues with `activationAllowed=false`.
4. **Proposal:** [release-proposal.md](../release-proposal.md), from the unchanged draft, with R filled in. All 15 SQL and verify hashes match the list the iMac reviewed (#374).

The receipt is [a1-and-checks-r.md](a1-and-checks-r.md), with logs [tree-verify-r.txt](tree-verify-r.txt), [vitest-r.txt](vitest-r.txt) and [node-test-r.txt](node-test-r.txt). Nothing was deployed or applied.
