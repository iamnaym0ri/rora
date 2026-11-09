# Release 2.2.9: owner grant proposal (API only)

PLATFORM-SWEEP r4, round 2.2.9: one server fix, PS-FUNC-API-501 (release finding #2328). **Nothing is deployed,
applied or installed by the relay.**

- **Assembled:** `server-assemble` / `server-mw8v7185-43jqk`, after the iMac's PASS #2332 on `bd44b3e7`, with hosted CI
  10/10 there (Baseline 42570517702, Secret 42570517801, Backend 42570517701) and the coordinator's lean review PASS.
- **R** = the head of `server/platform-sweep-229-r` (the handoff names the SHA).
- **Product:** exactly the server-source `bd44b3e76fe75e3ae2eb1d429fcb806795952c93`, a direct child of live R2.2.8
  `dd94c0f1`. Only server docs sit above it.

## 0. Assembly

| Input | Exact SHA | State |
|---|---|---|
| Live R2.2.8, prod-pin, required ancestor | `dd94c0f1dc834523c0decbea4075178ecac20318` | live (receipt `eab8e6bd`); not deploy-verified because of 501 (#2328); the phones have not installed it |
| Server-source = product | `bd44b3e76fe75e3ae2eb1d429fcb806795952c93` | iMac PASS #2332; hosted 10/10 on the exact head |
| Client | `rora-frontend` = android client-source `2537407b` = R2.2.8's | unchanged |
| Worker, portal (+ `priv-portal-dist`), native iOS/Android, every lockfile | = R2.2.8 | unchanged |

Trees and checks: `evidence/release-2-2-9-assembly/` (`assembly-inputs.json`, `local-checks.txt`). R fast-forwards from `dd94c0f1`
(prod-pin) and from `bd44b3e7` (`server/platform-sweep-229-r`). No force push, no `main` or prod-pin push.

## 1. What changes

| Area | Change |
|---|---|
| API (`backend-logic`) | `verseArch/verseService.js` and `verseArch/verseModel.js`: the viewer post routes load the post by id (`getVersePostById` + lifecycle) instead of the author-only `get_verse_post`. Every gate is kept, and the reader rule is added where it was missing (`round-229.md` §2) |
| Tests | `viewerPostRoutes229.test.mjs` (new); the `get_verse_post` doubles in `heldPostReads` and `pexelsAsPosts228` now model the live rpc |
| Legal | 2 bindings refreshed (`verseService.js`, `verseModel.js`); 357 bindings, `activationAllowed=false` |
| Database | **none**: no migration, no function change (`get_verse_post` untouched) |
| Web, worker, portal, native, lockfiles | unchanged from R2.2.8 (no web or worker deploy) |
| Variables | none |

## 2. P0 (the owner's direct session, after a one-time grant)

1. **Pin R** and verify:
   - its tree differs from `dd94c0f1` only in the two service files, the tests, `shared/legal/release.json` (2
     bindings) and server docs;
   - 357 bindings, `activationAllowed=false`;
   - `node infra/release/rel.mjs ci R`: every required job successful on exactly R.
2. **API:** the active deployment is expected to be **`9782c7b5-bc59-4eb4-b92b-85fadadc9dea`** on `dd94c0f1`, the
   rollback target; re-read it and require canRollback=true. Exactly one prod-pin trigger; prod-pin = `dd94c0f1`; record
   the variable fingerprint (expected `9606481ce9f8bc4e`).
3. **Record, unchanged:** web `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e`, worker `8934d6d5`. A backup receipt is recorded,
   although no migration runs.

## 3. Deploy

1. **API:** `node infra/release/rel.mjs deploy R 9782c7b5-bc59-4eb4-b92b-85fadadc9dea dd94c0f1dc834523c0decbea4075178ecac20318`,
   the guarded GitHub-sourced method; the owner moves prod-pin (fast-forward from `dd94c0f1`). Require:
   - SUCCESS;
   - `/health` deployedSha = R, workers healthy (`account_deletion` stays non-ok while review-pending);
   - the variable fingerprint unchanged.
2. **No web, worker or portal deploy.** The web already serves R2.2.8's client, which is this release's client.

## 4. Smoke (account 30, on an existing @rora Pexels post in the Aesthetic Verse; every action reversed; no user email)

The report sheet is NOT a session step: the owner checks it on the phones.

| Step | Required evidence |
|---|---|
| Health | R served; workers healthy except the expected review-pending |
| Like, then unlike | `POST /verses/posts/:postId/like` twice: `liked:true`, then `liked:false`; `counts.likeCount` back to its start |
| Comment, then delete | a benign `[sweep-test]` comment: 200; then `DELETE …/comments/:commentId`: 200 `deleted:true` |
| Board save, then unsave | account 30 has no Aesthetic board: create a `[sweep-test]` board, save the post, unsave it, delete the board |
| Refused cases | Not provoked live: that would need another account's held, Only-me or private content. Source-proven by `viewerPostRoutes229` (private 403; Only-me, held, removed, blocked, hidden 404, each with no write) |

## 5. Rollback

1. Stop further release actions; capture state read-only.
2. **API:** guarded rollback to `9782c7b5` (on `dd94c0f1`). No SQL to revert.
3. Reconcile prod-pin under the owner.

Never `446995f5`, `79b56524` or `4d2327da`.

## 6. Old clients

Every installed build (2.2.7 on the phones, 2.2.8 web) gets the corrected answers on the same routes and fields:
- 200 where they wrongly answered 404;
- 403/404 for posts the viewer may not read, as before.

No response shape changes.

MAIN UI TOUCHED: none. SWEEP-SOCIAL: the smoke's actions are the grant session's and are reversed.
