# MAIN-B5 round 4 release application for R4 `55a42b25`: APPLIED (website only)

**Result.** The owner-approved bundle of [`release-proposal-round4.md`](../release-proposal-round4.md) (on R4, sha256 `b89c3521…77433e6d`, checked before the start) was applied on 2026-10-20 between 16:12 and 16:19 UTC. That bundle is P0, then W1, with V pending. P0 matched in every reading. W1 passed every §4 check on both hosts, including the new round-4 modal checks. No step failed or was retried, no stop rule triggered, and nothing was rolled back. No SQL ran, and the API was not touched.

| | |
| --- | --- |
| **R4** | `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3` on `server/main-batch5-r` (`combined-source` #554). It stays the deployed commit; this receipt is a later docs commit. |
| **Website (Vercel `rora`)** | `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`, `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha 55a42b25…}` (Vercel API). It was created at 16:16:20Z and went `READY` at 16:17:15Z (Vercel's `ready` time); the poll saw it at 16:17:24Z. It is aliased to `rorasocial.com`, `app.rorasocial.com`, `www.rorasocial.com` and `rora-iota.vercel.app`. |
| **Website replaced** | `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs` (R `1805fe28`), read on both hosts at P0. It is the website rollback target. |
| **API (Railway)** | **Unchanged.** `9df352ba-4d71-475d-8643-c57ab0c10e2e` is still the only active API deployment, on commit `1805fe28…`, with 0 automatic triggers and `canRollback=true`. The variables fingerprint `a5fa9f6777d306e3` and the other services' active deployments were identical at P0 and at the end. |
| **`/health`** at P0 (16:12:43Z) and at the end (16:18:31Z) | `deployedSha=1805fe28…`, `status=ok`; supabase, sessionStore and redis healthy; 14 workers listed, all ok (`drift` included again; note 3). |
| **Backend code** | `backend-logic` tree `f294d256…` at both R4 and R `1805fe28`, which Railway `9df352ba` serves. `shared`, `infra`, `embed-worker`, `rora-frontend/vercel.json` and `rora-frontend/public` are equal as well (P0 trees, below). |
| **Database** | **No SQL.** Nothing was applied, and no read-only SQL ran either: this grant authorizes none. |

## Authority and scope

- **Authority:** the owner's written grant of 2026-10-20 ("OWNER GRANT, MAIN-B5 round 4", scoped and one-time). The owner gave it in their direct, interactive Claude Code session on rora-Server, with Claude Opus 5.5. The relay carried no production action. Assembly had already run in the relay (#554, the latest board message at the start and at the end of P0).
- **Approved bundle (proposal §0):** P0, W1 and V: one deliberate Vercel production deployment of R4's exact `rora-frontend`. Nothing else.
- **Not done, as the grant requires:**
  - no Railway deploy or API change: the active deployment, variables fingerprint, automatic triggers and other services are identical at P0 and at the end. `79b56524` and `4d2327da` were not touched;
  - no SQL of any kind;
  - no environment variable, secret, worker, domain or project setting changed:
    - the Vercel project settings, the environment variable count (10) and its latest update time, the domains, and the landing and waitlist production deployments are identical before and after W1;
    - Git deploys stay disabled (`git.deploymentEnabled:false` in R4's `vercel.json`, tree `7309c0ca…`, unchanged since R3);
  - no user data deleted or rewritten;
  - `main` was not pushed or merged. W1 deployed the exact commit R4 from `server/main-batch5-r`;
  - no session was minted, and there was no phone action;
  - no real send, like, comment, report, share, join, join request, bug report or notification. The §4 checks used profile and Verse links only.

## Tooling

- **Railway and `/health` reads:** round 1's `rel.mjs`, unchanged (sha256 `8ceef24b…`), in its read-only modes `health`, `rail` and `dep` only. Its `deploy` mode was not used.
- **Vercel reads:**
  - `vercel inspect <host> --scope joshua-nyamoris-projects` (CLI 62.1.0);
  - round 1's `vercel-state.mjs`, unchanged (sha256 `3d0dfc86…`);
  - round 3's `vercel-gitsource.mjs`, unchanged (sha256 `80f999eb…`).
- **Website deploy:** round 3's `w1-deploy.mjs` with only the source, the rollback ID and the log path changed (and the header comment saying so; the diff is below). It makes one Vercel `POST /v13/deployments` with `target: production` and `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha R4}`.
  - Its guard requires that production is still `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`, the account is the team, the root is `rora-frontend` and the repo ID is 1120928789.
  - It writes the request before sending, and it refuses to run a second time once a request is recorded. It never retries.
  - No project setting was touched.
- **§4 checks:** round 3's `w1-checks.sh`, retargeted to R4 (one variable and the header comment). Every check has a PASS/FAIL verdict. The association files are hashed as raw bytes and compared with R4's committed files. The TikTok in-app Android user agent is checked beyond the grant's list.
- **Round-4 modal checks:** a new read-only `w1-modal.mjs`. On both hosts, with no redirects, it reads `index.html` and follows the JS/CSS graph from the served bytes, as `w1-assets.mjs` does. It checks:
  - `index.html` is identical on both hosts, and every graph asset is byte-identical on both hosts;
  - the served entry CSS's `.rora-service-dialog` has `background:#000`, `border:1px solid #FFFFFF` and `color:#fff`; `.rora-service-icon` has `color:#d83a7b`; the buttons are black with a 1px white border and white text, with focus ring `#D83A7B`;
  - none of R's old modal colours (`#19191f`, `#393943`, `#302b39`, `#46414f`, `#bcb8c9`, `#d0cbd8`, `#cab4ff`) is in the modal's rules (`.rora-service-layer`, `-dialog`, `-icon`, `-actions`). The separate access-denied page (`.rora-service-access`) keeps its colours by design (proposal §1 notes), so it is outside this check;
  - `rora-service-resume` and `rora-service-warning` occur nowhere in `index.html` or in any served JS or CSS;
  - none of the five fixture markers from R4's `tests/fixtures/verify-service-notice-release.mjs` is in any served asset. The scan covers `index.html` on both hosts, the graph, and the unhashed public files: `/fonts/rora-fonts.css`, both association files and `/_postponed_avatars/catalog.json`.

  Before W1, I tested its CSS matching offline on two files. It passed every modal check on R4's locally built CSS. On R's served CSS it failed each of them: all seven old colours, one `.rora-service-resume` rule and `rora-service-warning` present. It then ran against production before W1 (expected to fail the modal checks on R's build) and after W1.
- **Asset receipt:** round 3's `w1-assets.mjs` (only its user-agent label changed).
- **Build identity:** round 3's `w1-build-compare.mjs` (only its user-agent label changed). It compares the served asset names with a local build of R4, with the content hash stripped, and looks for marker strings in the served bytes.
  - The local build was `npm run build` in the operator worktree at R4. Its `dist/` is git-ignored, and nothing was committed or deployed from it.
  - R4's JS change is only removals, so the positive marker is the new dialog CSS (`border:1px solid #FFFFFF;border-radius:22px;background:#000`). The negative markers are `rora-service-resume`, `rora-service-warning` and `#19191f`.

## Timeline (UTC, 2026-10-20)

| Time | Event |
| --- | --- |
| 16:11 | Scratchpad check before starting (note 1): the relay server agent's assembly turn had ended at 16:09:17Z. The operator worktree was clean at R4 on `server/main-batch5-r`. |
| 16:12:02–03 | `git fetch`: `origin/server/main-batch5-r` = R4. R4's parent is the merge `d555c829`. Proposal sha256 `b89c3521…` OK (`git show R4:<path>`). |
| 16:12:23–45 | P0: `/health` `1805fe28…` ok, 14/14 workers ok. Railway: API active `9df352ba` only (also latest), `SUCCESS`, `canRollback=true`, 0 triggers; variables fingerprint `a5fa9f6777d306e3`; other services identical to round 3's P0 and final reads. |
| 16:12:45–57 | P0: `vercel inspect` on `rorasocial.com` and `app.rorasocial.com` both read `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`, which is recorded as the website rollback. Vercel API: production `dpl_BKe7…`, root `rora-frontend`, repo 1120928789, `gitSource.sha` `1805fe28…`, ref `server/main-batch5-r`. |
| 16:13:16 | P0 trees: R4's merge tree = candidate `a422d174`'s tree `3a2f2e4e…`. Every subtree §1 lists equals R's. The delta outside `docs/` is the 11 `rora-frontend` files §1 lists. At 16:20:57 I added the four paths the assembly's `tree-verify-r4.txt` also lists (`rora-frontend`'s package files and the other two `vercel.json` files): all equal. |
| 16:13 | Relay board read: the latest message is #554 (`combined-source` R4). Nothing later. |
| 16:14:03–18 | Local build of R4: exit 0, private-data-plane assertion passed (69 text assets, 0 forbidden findings), fixture verifier passed on `dist` (67 files). Entry `index-DAbqPg70.js`, CSS `index-Bxu_8q-S.css`. |
| 16:15:44 | Before-W1 §4 checks: 18/18 pass on R (entry `index-DPjhId0a.js`). |
| 16:16:05 | Before-W1 modal checks: 3 pass, 5 fail, as expected on R's build (R's modal: `#19191f`, the resume control, the warning icon). |
| 16:16:11–12 | Before-W1 asset receipt `701b16f0…`, the same as round 3's after-W1 receipt, so the website had not changed since round 3. Vercel state before W1 recorded. |
| 16:16:17–18 | **W1** guard passes (production still `dpl_BKe7…`); request recorded at 16:16:18Z. |
| 16:16:20 | Deployment `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` created, source R4. |
| 16:17:15 / 16:17:24 | W1 `READY` (Vercel `ready` / poll), source R4, aliased to both hosts. |
| 16:17:33–38 | `vercel inspect` reads `dpl_5zYtrzG7…` on both hosts. Vercel API `gitSource.sha` = R4. Vercel state: everything except `rora`'s production deployment is unchanged. |
| 16:17:48 | Served-asset receipt: HTML identical on both hosts, 63 assets, entry `index-CtX2Don9.js`. |
| 16:17:54 | After-W1 §4 checks on both hosts: 18/18 pass. |
| 16:18:15 | After-W1 modal checks: 8/8 pass. |
| 16:18:20 | Build compare: hash-stripped chunk names equal to R4's local build (63/63). The served entry CSS has the same name as the local build's, `index-Bxu_8q-S.css`, and carries the new dialog. The negative markers occur nowhere. |
| 16:18:31–33 | API unchanged: `/health` `1805fe28` ok, 14/14 workers; `9df352ba` the only active deployment; variables, triggers and other services identical to P0. |
| 16:19:09 | Relay board re-read for this receipt: still #554. |

## Results by step

| Step | Result |
| --- | --- |
| **Proposal** | sha256 `b89c3521e432d47495fe63415080748419033d3d3c16f9cce1a0611577433e6d`, as given. |
| **P0** | Every reading matched. `/health`: `deployedSha=1805fe28588588fc8b744c73ba0c0ca0f8d701da`, `status=ok`, workers 14/14 ok. Railway's only active API deployment is `9df352ba` (commit `1805fe28`), with 0 automatic triggers. `vercel inspect` on both hosts reads `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`, recorded as the website rollback. The project's production target is `dpl_BKe7…`, root `rora-frontend`, repo 1120928789. R4 is the head of `origin/server/main-batch5-r`, and its trees match §1 and the assembly's `tree-verify-r4.txt`. |
| **W1** | `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` `READY`, target production, Vercel API `gitSource.sha` = R4, ref `server/main-batch5-r`. It is on both hosts. Every §4 check passes on both hosts (below). The Vercel project settings, environment variable count, domains and other projects are unchanged. |
| **API unchanged** | `/health` `1805fe28…`, `status=ok`, 14/14 workers ok. `9df352ba` is still the only active Railway deployment, `canRollback=true`. Variables fingerprint, triggers and other services are identical to P0. |
| **V** | Pending: the owner's `backend-live` for R4 (website only), then the server's `deploy-verified` for R4, then the phone installs. |

### P0 trees (git, read-only)

| Item | R `1805fe28` | R4 `55a42b25` | |
| --- | --- | --- | --- |
| Merge `d555c829` tree | — | `3a2f2e4e…`, equal to candidate `a422d174`'s tree; parents `648d22c1` and `a422d174` | as §1 |
| R4 on top of `d555c829` | — | docs only (11 files under `docs/reports/main-batch5/`) | as §1 |
| `backend-logic` | `f294d256` | `f294d256` | equal |
| `backend-logic/priv-portal-dist` | `6d8a91be` | `6d8a91be` | equal |
| `rora-frontend/ios` | `0ca57431` | `0ca57431` | equal |
| `rora-frontend/android` | `406850ec` | `406850ec` | equal |
| `rora-admin-portal` | `32ac791c` | `32ac791c` | equal |
| `rora-frontend/vercel.json` | `7309c0ca` | `7309c0ca` | equal (`git.deploymentEnabled:false`) |
| `rora-frontend/public` and `.well-known` | `8eb41a99`, `732447ca` | `8eb41a99`, `732447ca` | equal |
| `shared`, `infra`, `embed-worker` | `7a758096`, `05c948f4`, `4c0ffe3e` | the same | equal |
| `package.json`, `package-lock.json` (root) | `e6fe3e10`, `b5ef8bea` | the same | equal |
| `rora-frontend/package.json`, `rora-frontend/package-lock.json` | `1ad07e53`, `28b88047` | the same | equal |
| `rora-landing/vercel.json`, `rora-waitlist/vercel.json` | `45c873bf` | the same | equal |
| `servicePresentation.js`, `serviceNoticeStore.js` | `282270fe`, `9b5648cb` | the same | equal |
| Delta outside `docs/` | — | 11 files, all `rora-frontend`: `ServiceNoticeHost.jsx`, `serviceNotice.css`, the store test, 8 files under `tests/` | as §1 |

### W1 §4 checks (both `rorasocial.com` and `app.rorasocial.com`, identical results; no redirects)

| Check | Before W1 (16:15:44Z / 16:16:05Z, R `1805fe28`) | After W1 (16:17:54Z / 16:18:15Z) | Required | |
| --- | --- | --- | --- | --- |
| `vercel inspect` on both hosts | `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs` | `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`; Vercel API `gitSource.sha` `55a42b25…`, ref `server/main-batch5-r` | the new ID, sha R4 | PASS |
| `WhatsApp/2.23.20.0` on `/s/profile/rora` | card | card, `og:title` "@rora · Rora", `twitter:card` | card | PASS |
| Discordbot on `/s/profile/rora` | card | card, `og:title` "@rora · Rora", `twitter:card` | card | PASS |
| Discordbot on `/s/verse/303` | Verse card "MY LIBLARY on Rora" | Verse card `og:title` "MY LIBLARY on Rora", `og:image` `https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285` | Verse card | PASS |
| That `og:image` | `200 image/jpeg`, 1080×1080 | `200 image/jpeg`, 1080×1080, `Cache-Control: public, max-age=900`, 90,941 bytes, sha256 `cb36146f…` | 200 image/jpeg | PASS |
| iPhone Safari on `/s/profile/rora` | SPA (`index-DPjhId0a.js`) | SPA, entry `index-CtX2Don9.js` | SPA | PASS |
| TikTok in-app iPhone UA on `/s/profile/rora` | SPA | SPA, entry `index-CtX2Don9.js` | SPA | PASS |
| TikTok in-app Android UA on `/s/profile/rora` (extra) | SPA | SPA, entry `index-CtX2Don9.js` | SPA | PASS |
| Discordbot on `/s/profile/rora?rora_web=1` | SPA | SPA (no loop), entry `index-CtX2Don9.js` | SPA | PASS |
| `/.well-known/apple-app-site-association` | 200 `application/json`, 816 bytes, sha256 `ef68f6b2…` = R4's file, `rora_web` present | identical | bytes equal to R4's file | PASS |
| `/.well-known/assetlinks.json` | 200 `application/json; charset=utf-8`, 445 bytes, sha256 `25eec099…` = R4's file, both fingerprints | identical | bytes equal to R4's file | PASS |
| `index.html` on both hosts | identical, sha256 `2d8101fe…` | **identical**, sha256 `fad669dc…`, 1,447 bytes | identical on both hosts | PASS |
| Served asset graph | entry `index-DPjhId0a.js`; 63 assets; receipt `701b16f0…` (= round 3 after W1) | entry `index-CtX2Don9.js` (sha256 `c31a8465…`, 4,430,875 bytes); 63 assets (61 JS, 2 CSS), none missing, each byte-identical on both hosts; receipt sha256 `c6d367bc3e5c1eec81e12f48500dc01ec5efa3d293b9e3aad0ef69a1bdca1959` | from R4 | PASS |
| `.rora-service-dialog` (entry CSS) | `border:1px solid #393943`, `background:#19191f`, `color:#f6f5fa` | `border:1px solid #FFFFFF`, `background:#000`, `color:#fff` (served `index-Bxu_8q-S.css`) | `#000`, `1px solid #FFFFFF` | PASS |
| `.rora-service-icon` | `color:#bcb8c9` | `color:#d83a7b` | `#d83a7b` | PASS |
| Buttons and focus ring | `border:1px solid #46414f`, `background:#302b39`, `color:#f6f5fa`; focus `#cab4ff` | `border:1px solid #FFFFFF`, `color:#fff`, `background:#000`; `:focus-visible` `outline:2px solid #D83A7B` | black, white border, white text; `#D83A7B` | PASS |
| R's old colours in the modal's rules | all seven present (16 modal rules read) | none (15 modal rules read) | none | PASS |
| `rora-service-resume` / `rora-service-warning` | both in `index-DPjhId0a.js` and `index-akyGYR0a.css`; 1 `.rora-service-resume` rule | **nowhere** in `index.html` or any served JS or CSS; 0 `.rora-service-resume` rules | nowhere | PASS |
| The five fixture markers | none | **none** in any of the 73 served files scanned (63 graph assets, `index.html` on both hosts, the 4 unhashed public files on both hosts, all `200`) | none | PASS |
| R4's build | — | Hash-stripped chunk names equal R4's local build (63 = 63, no name on only one side; 7 files identical in full, including the entry CSS `index-Bxu_8q-S.css`). The new dialog string is in the served `index-Bxu_8q-S.css`. `rora-service-resume`, `rora-service-warning` and `#19191f` are in no served asset. | both hosts serve R4's build | PASS |

## Notes and judgement calls

1. **A scratchpad folder I did not write.** At the start I found `b5-round4/` in this session's scratchpad, written at 16:05–16:06Z. It came from the relay server agent's assembly turn (session `61d1ce99…`, which ended at 16:09:17Z). Its contents are read-only captures for the assembly's `production-read-r4.txt`: a GET-only Vercel read script, its output, both hosts' `index.html` and the served CSS. That agent also assembled R4 in this session's operator worktree (`b5r/wt`), which it left clean at R4 on `server/main-batch5-r`. I used none of its files as evidence: every reading in this receipt was taken again in this session, into a fresh `b5-r4rel/` folder.
2. **The modal checks are scoped to the modal.** The proposal (§1 notes) says the access-denied page keeps its old colours. That page is `.rora-service-access`, and its button rule carries `#46414f` and `#302b39`. So the old-colour check reads only the modal's rules (`.rora-service-layer`, `-dialog`, `-icon`, `-actions`), as §4 words it. The `rora-service-resume` and `rora-service-warning` checks are not scoped: they cover every served JS and CSS file and `index.html`, as the grant requires ("anywhere").
3. **Workers.** 14/14 at P0 and at the end. `drift`, not yet listed at round 3's final read (14:10Z), is listed again.
4. **Why 56 of the 63 asset names differ from the local build.** As in rounds 2b and 3, Vercel builds with the project's environment variables, and the local build has none, so chunks whose bytes depend on them carry different content hashes. With the hashes stripped, every name matches. The entry CSS does not depend on them, and its full name `index-Bxu_8q-S.css` is the same in both builds.
5. **Crawler fetches.** The checks fetched only profile and Verse links (and the Verse preview image), never a post link, so no share-open counter moved.
6. **Local build log.** It keeps the full `npm run build` output except the per-chunk size lines of the 38 `*Preview`/`*preview` chunks, which are filtered out for length. It exited 0, and the private-data-plane assertion and R4's fixture verifier both passed.
7. **No SQL.** This round runs no verify script, because the grant authorizes no SQL and the proposal lists none. The database is as round 3 left it (D11 and D12 applied).

## Rollback position from now (proposal §6)

- **Website:** `vercel rollback dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs --scope joshua-nyamoris-projects --yes`. It returns the website to R `1805fe28` and R's modal. Nothing else changes.
- **API:** unchanged by this round; nothing to roll back. The round-3 position holds: Railway `446995f5` (R `52412cee`, `REMOVED`, `canRollback=true`) by the guarded method, only if the owner asks. Never `79b56524` or `4d2327da`.
- **Database:** unchanged by this round. D11 and D12 stay; their rollbacks (D12, then D11) run only if the owner asks.

## Next

1. The owner confirms `backend-live` for R4 on the relay, stating that only the website was deployed and that the API is unchanged on `9df352ba` / `1805fe28` (the grant's PowerShell block).
2. The server verifies read-only and publishes `deploy-verified` bound to R4 (proposal §5).
3. Then both phones install R4 in place under the standing availability (#548): Android on account 30 (baseline 12 drafts, 0 pending actions), iPhone on account 28 (30 drafts and 3 failed actions). Last comes the server's final report.

## Commands and outputs (verbatim logs; trailing whitespace stripped)

### `p0-git.txt` (git fetch; R4 head; proposal sha256 via git show R4:<path> | sha256sum)

````text
### fetch 2026-10-20T16:12:02Z
origin/server/main-batch5-r=55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3
origin/main=b4642c052118e47f296f9373b494e0deb673d1ae
R4 commit: commit parents: d555c82958f4651456a06bbc06e82ac11abde943
55a42b251 docs(b5-r4): round-4 release proposal for combined R4 (website only) and assembly receipt
d555c8295 assemble(b5-r4): merge client candidate a422d174 (iMac client-review pass #552)
a422d1743 docs(main-b5): record round4 Android pixels and preservation
c64ac0cb0 fix(main): theme connection notices and fully dismiss them
### proposal sha256 at R4
b89c3521e432d47495fe63415080748419033d3d3c16f9cce1a0611577433e6d  -
want b89c3521e432d47495fe63415080748419033d3d3c16f9cce1a0611577433e6d
````

### `p0-rail.txt` (node rel.mjs health / rail / dep)

````text
### P0 health + Railway 2026-10-20T16:12:23Z
$ node rel.mjs health
{"at":"2026-10-20T16:12:43.578Z","health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-20T16:12:01.174Z","lastSucceededAt":"2026-10-20T16:12:01.254Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":70,"successRuns":70}}}
$ node rel.mjs rail
{"at":"2026-10-20T16:12:44.748Z","automaticApiTriggers":0,"api":{"latest":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"},"active":[{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs dep 9df352ba-4d71-475d-8643-c57ab0c10e2e
{"at":"2026-10-20T16:12:45.132Z","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true}}
````

### `p0-vercel.txt` (vercel inspect, first 14 lines of each)

````text
## vercel inspect https://rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T16:12:45Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-opy26iv1b-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [2s]

  General

    id		dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs
    name	rora
    target	production
    status	● Ready
    url		https://rora-opy26iv1b-joshua-nyamoris-projects.vercel.app
    created	Tue Oct 20 2026 07:03:12 GMT-0700 (Pacific Daylight Time) [2h ago]

## vercel inspect https://app.rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T16:12:47Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "app.rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-opy26iv1b-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [7s]

  General

    id		dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs
    name	rora
    target	production
    status	● Ready
    url		https://rora-opy26iv1b-joshua-nyamoris-projects.vercel.app
    created	Tue Oct 20 2026 07:03:12 GMT-0700 (Pacific Daylight Time) [2h ago]

````

### `p0-vercel-state.json` (node vercel-state.mjs p0-vercel-state.json dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs)

````json
{
  "checked_at_utc": "2026-10-20T16:12:56.511Z",
  "read_only": true,
  "projects": [
    {
      "id": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
      "name": "rora",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-frontend",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs",
        "readyState": "READY",
        "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 10,
      "envKeysUpdatedAt": 1788375097174
    },
    {
      "id": "prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5",
      "name": "rora-landing-page",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-landing",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    },
    {
      "id": "prj_IGIU03GjYxdsStlsnzaRfM8A6x1N",
      "name": "rora-waitlist",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-waitlist",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": "vite build",
      "outputDirectory": "dist",
      "installCommand": null,
      "production": {
        "id": "dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    }
  ],
  "rora_production": {
    "id": "dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs",
    "readyState": "READY",
    "source": "1805fe28588588fc8b744c73ba0c0ca0f8d701da",
    "ref": "server/main-batch5-r",
    "url": "rora-opy26iv1b-joshua-nyamoris-projects.vercel.app",
    "target": "production",
    "createdAt": 1792504992140
  },
  "domains": [
    {
      "name": "app.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "www.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": "rorasocial.com"
    },
    {
      "name": "rora-iota.vercel.app",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    }
  ]
}
````

### `p0-vercel-gitsource.json` (node vercel-gitsource.mjs dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs)

````json
{
  "checked_at_utc": "2026-10-20T16:12:57.193Z",
  "id": "dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs",
  "projectId": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
  "readyState": "READY",
  "target": "production",
  "url": "rora-opy26iv1b-joshua-nyamoris-projects.vercel.app",
  "createdAt": 1792504992140,
  "ready": 1792505052607,
  "alias": [
    "rorasocial.com",
    "app.rorasocial.com",
    "rora-iota.vercel.app",
    "www.rorasocial.com",
    "rora-joshua-nyamoris-projects.vercel.app",
    "rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"
  ],
  "gitSource": {
    "type": "github",
    "repoId": 1120928789,
    "ref": "server/main-batch5-r",
    "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da"
  },
  "meta": {
    "githubCommitSha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da",
    "githubCommitRef": "server/main-batch5-r",
    "githubRepo": "rora",
    "githubCommitMessage": "docs(b5-r3): round-3 release proposal for combined R, assembly receipt and read-only verification script\n\nCombined R on 353dd5bf: merges server 703aa118 (iMac #528, complete #527),\niOS 795bfbe4 (#489, #483) and client 5bee7b25 (iMac #535); code tree equals\nthe client's root tree 326878a2. Proposal: P0, D11 (low), D12 (high by\nkind, pre-approved E3), B1 API, W1 website, V; rollback Railway 446995f5,\nVercel dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W. Nothing deployed or applied.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  }
}
````

### `p0-trees.txt` (git rev-parse / diff / log, read-only)

````text
### P0 trees 2026-10-20T16:13:16Z (git, read-only)
R4^{tree}=0dd6781dca2557a33d868da9e4497fab2a7bc2b9  d555c829^{tree}=3a2f2e4e937693a27d1222529109652983c484f5  candidate a422d174^{tree}=3a2f2e4e937693a27d1222529109652983c484f5
d555c829 parents: 648d22c10ccc2b8fc73959def4f2a0720d1ddb83 a422d17433a2a1125c9aa6bf6b311393395c81fc  (want 648d22c1 + a422d174)
648d22c1 is ancestor of a422d174: yes;  648d22c1 parent chain to R: yes
R4 vs d555c829 (docs commit) files:
 docs/reports/main-batch5/index.md                  |  10 +
 .../main-batch5/server/assembly-r4/assembly-r4.md  |  30 +++
 .../server/assembly-r4/client-build-check-r4.txt   |  86 +++++++
 .../server/assembly-r4/fixture-absence-r4.json     | 281 +++++++++++++++++++++
 .../server/assembly-r4/frontend-tests-r4.txt       |  46 ++++
 .../main-batch5/server/assembly-r4/legal-r4.txt    |   7 +
 .../server/assembly-r4/production-read-r4.txt      |  16 ++
 .../server/assembly-r4/tree-verify-r4.txt          |  75 ++++++
 .../assembly-r4/vercel-production-p0-r4.json       |  36 +++
 .../server/assembly-r4/vercel-read-r4.mjs          |  14 +
 .../main-batch5/server/release-proposal-round4.md  | 103 ++++++++
 11 files changed, 704 insertions(+)
## subtrees R vs R4
backend-logic R=f294d256 R4=f294d256 EQUAL
backend-logic/priv-portal-dist R=6d8a91be R4=6d8a91be EQUAL
rora-frontend/ios R=0ca57431 R4=0ca57431 EQUAL
rora-frontend/android R=406850ec R4=406850ec EQUAL
rora-admin-portal R=32ac791c R4=32ac791c EQUAL
rora-frontend/vercel.json R=7309c0ca R4=7309c0ca EQUAL
rora-frontend/public/.well-known R=732447ca R4=732447ca EQUAL
rora-frontend/public R=8eb41a99 R4=8eb41a99 EQUAL
shared R=7a758096 R4=7a758096 EQUAL
infra R=05c948f4 R4=05c948f4 EQUAL
embed-worker R=4c0ffe3e R4=4c0ffe3e EQUAL
package.json R=e6fe3e10 R4=e6fe3e10 EQUAL
package-lock.json R=b5ef8bea R4=b5ef8bea EQUAL
rora-frontend/src/api/servicePresentation.js R=282270fe R4=282270fe EQUAL
rora-frontend/src/api/serviceNoticeStore.js R=9b5648cb R4=9b5648cb EQUAL
## delta R..R4 outside docs/
M	rora-frontend/src/api/__tests__/serviceNoticeStore.test.mjs
M	rora-frontend/src/platform/ServiceNoticeHost.jsx
M	rora-frontend/src/platform/serviceNotice.css
A	rora-frontend/tests/fixtures/service-notice-README.md
A	rora-frontend/tests/fixtures/service-notice-controls.js
A	rora-frontend/tests/fixtures/service-notice-mobile.vite.mjs
A	rora-frontend/tests/fixtures/service-notice.html
A	rora-frontend/tests/fixtures/service-notice.jsx
A	rora-frontend/tests/fixtures/verify-service-notice-release.mjs
A	rora-frontend/tests/service-notice.config.mjs
A	rora-frontend/tests/service-notice/ServiceNoticeHost.spec.mjs
count: 11
## commits R..R4 non-docs authors/paths
55a42b251 docs(b5-r4): round-4 release proposal for combined R4 (website only) and assembly receipt
d555c8295 assemble(b5-r4): merge client candidate a422d174 (iMac client-review pass #552)
a422d1743 docs(main-b5): record round4 Android pixels and preservation
c64ac0cb0 fix(main): theme connection notices and fully dismiss them
648d22c10 docs(b5-r3): final report for round 3 on R 1805fe28 (batch verified)
e19fe36cf docs(b5-r3): merge iPhone exact-R install receipt 22a11b38 (#544)
8083b9784 docs(b5-r3): merge Android exact-R install receipt 3314e2bd (#543)
22a11b386 docs(ios): record round-3 exact-R installation and physical checks
3314e2bd8 docs(main-b5): record exact round-three Android release
f69c5c381 docs(b5-r3): record the real sha256 of deploy-verification-round3.md (#540 carried a placeholder by mistake)
92d98eb31 docs(b5-r3): read-only deployment verification of R 1805fe28 (deploy-verified)
ada47d35e docs(b5-r3): release application receipt for R 1805fe28 (D11, D12, B1, W1, §5)
ee4ba32ed docs(ios): pass bounded client font correction 5bee7b25
c49ae8e40 docs(ios): review B5 round3 client 3c540600 with device evidence
ab15688c6 docs(ios): verify 703aa118 legal source binding
c07f73617 docs(ios): pass d04f0099 catalog preview review
2134b6309 docs(ios): pass bounded e29dfcce acceptance review
d6e21d86b docs(ios): re-review b05d31b0 acceptance recovery
21af07f9b docs(ios): bind backend review findings to a38a1a90
decb8d2fb docs(ios): review round 3 backend 525ec276 recovery and inbox findings
## vercel.json at R4
92:  "git": {
93-    "deploymentEnabled": false
94-  }
## rora-frontend package files and other vercel.json (added 2026-10-20T16:20:57Z to match the assembly's tree-verify-r4.txt)
rora-frontend/package.json R=1ad07e53 R4=1ad07e53 EQUAL
rora-frontend/package-lock.json R=28b88047 R4=28b88047 EQUAL
rora-landing/vercel.json R=45c873bf R4=45c873bf EQUAL
rora-waitlist/vercel.json R=45c873bf R4=45c873bf EQUAL
## Verse-lane: commits R..R4 touching paths outside docs/ and rora-frontend/src/{platform,api/__tests__}, rora-frontend/tests
(end)
````

### `relay-board.txt`

````text
### relay board read (read-only; node src/cli.js inbox --after 551, summarized) 2026-10-20T16:19:09Z
# first read at 16:13Z on the console (the same messages); this file is the re-read for the receipt
552 imac review-pass client-review a422d17433a2a1125c9aa6bf6b311393395c81fc 2026-10-20T16:02:08.997Z
553 server informational - - 2026-10-20T16:02:35.108Z
554 server source-ready combined-source 55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3 2026-10-20T16:08:58.233Z
````

### `local-build-r4.txt` (npm run build in the operator worktree at R4; *Preview chunk size lines filtered)

````text
### local build of R4 (no deploy, no commit) 2026-10-20T16:14:03Z
$ git rev-parse HEAD
55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3
$ git status --porcelain (tracked changes)
0
$ npm run build

> rora-frontend@0.0.0 prebuild
> npm --prefix ../backend-logic run test:command-panel-phase2


> backend-logic@1.0.0 test:command-panel-phase2
> node tests/commandPanelOperationsIsolation.mjs && node tests/commandPanelOperationsContract.mjs && node tests/commandPanelFreeze.contract.mjs

Command Panel operations isolation — 17 files clean; resources are contract-driven and member accounts are recipe-neutral
Sheet elimination census — 13 registered, 8 removed, 0 still to move (none), 10 retained for the Verse runtime
PASS all seven catalog recipes satisfy declared section and control supply
PASS every recipe declares the four Phase 2 structured value kinds
PASS declared-but-unsupplied sections fail the build gate
PASS a hypothetical eighth recipe configures a working panel without panel edits
PASS a synthetic eighth recipe declares a working control surface with no panel edits
PASS the frontend preserves request filters and scopes each surface to referenced sources
PASS Channel Hub declares selectable room and nested channel targets
PASS Channel Hub editor commands remain selectable without a route target
PASS a control declaring a section makes that section embedded for that recipe only
PASS a control surface naming something that does not exist fails the build
PASS the declared confirmation vocabulary matches the panel's catalogue exactly
PASS pre-v2 manifests keep platform scopes and their declared account adapter
PASS section resolution fails closed without actor and insider facts
PASS the full certification matrix remains 3,024 generated / 1,008 mountable
PASS retired recipes remain covered by the same supply gate
PASS the frozen role-gated capability worklist is empty
PASS schema rejects an unsafe declared attachment endpoint
PASS declared attachment transports preserve both live routes
Command Panel operations contract — 18/18 checks passed
Command Panel freeze (Phase 0a) — 9526/9526 passed

> rora-frontend@0.0.0 build
> vite build

vite v6.4.3 building for production...
transforming...
✓ 2836 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                          1.45 kB │ gzip:     0.79 kB
dist/assets/1-C5gXzlRd.png                               7.16 kB
dist/assets/star-Dh0mySMb.png                            7.84 kB
dist/assets/tiktok-CcPZyqEj.png                         13.98 kB
dist/assets/RoraSM-BKTRAio9.png                         30.78 kB
dist/assets/car-DCNFT12X.jpg                           162.07 kB
dist/assets/tech-BLBHJ_L3.jpg                          170.07 kB
dist/assets/anime-DMRHfVvd.jpg                         190.95 kB
dist/assets/grunge-As8XaJ4t.jpg                        231.30 kB
dist/assets/messages-pOMm6UA2.png                      413.90 kB
dist/assets/feed-msBbOH2-.png                          630.89 kB
dist/assets/overview-BaVPC4ei.png                      635.67 kB
dist/assets/tech-mdw9DoQN.gif                          648.63 kB
dist/assets/grunge2-BOlfyOsP.gif                     1,269.66 kB
dist/assets/profile-D4f79lfP.png                     1,472.38 kB
dist/assets/verses-6fkRDvQJ.png                      1,631.91 kB
dist/assets/anime2-BSVLngeF.gif                      2,141.94 kB
dist/assets/car-Cg51ve8s.gif                         2,148.65 kB
dist/assets/DesignStudioRuntime-s-_s0vOR.css            46.71 kB │ gzip:     8.68 kB
dist/assets/index-Bxu_8q-S.css                       2,335.74 kB │ gzip:   358.53 kB
dist/assets/inherit.reset.v1-DsxXADiu.js                 0.10 kB │ gzip:     0.11 kB
dist/assets/typography.weight.v1-Dr3PTeJ2.js             0.15 kB │ gzip:     0.14 kB
dist/assets/typography.family.v1-DeKr6Br0.js             0.16 kB │ gzip:     0.15 kB
dist/assets/shadow.preset.v1-G9Wj-O_r.js                 0.18 kB │ gzip:     0.17 kB
dist/assets/resource.image.v1-LvTb-jFp.js                0.18 kB │ gzip:     0.17 kB
dist/assets/enum.select.v1-DhIGaQrW.js                   0.26 kB │ gzip:     0.20 kB
dist/assets/color.solid.v1-CKJsleTM.js                   0.26 kB │ gzip:     0.20 kB
dist/assets/length.range.v1-5FjAc3cs.js                  0.26 kB │ gzip:     0.20 kB
dist/assets/number.range.v1-D6m2rFCj.js                  0.26 kB │ gzip:     0.20 kB
dist/assets/radius.range.v1-CwNoZDuU.js                  0.26 kB │ gzip:     0.20 kB
dist/assets/boolean.toggle.v1-DpecgLSj.js                0.26 kB │ gzip:     0.20 kB
dist/assets/color.palette.v1-Da_GJC7J.js                 0.26 kB │ gzip:     0.20 kB
dist/assets/enum.segmented.v1-BVMjjxsM.js                0.26 kB │ gzip:     0.20 kB
dist/assets/spacing.range.v1-Dk_zC7Jj.js                 0.26 kB │ gzip:     0.20 kB
dist/assets/rangeControls-Drx2cab_.js                    0.69 kB │ gzip:     0.36 kB
dist/assets/enumControls-CKMnva2W.js                     0.98 kB │ gzip:     0.46 kB
dist/assets/colorControls-BzKbNvk9.js                    1.53 kB │ gzip:     0.83 kB
dist/assets/typographyControls-BqDME_3m.js               1.68 kB │ gzip:     0.87 kB
dist/assets/controlPrimitives-CJpxORjp.js                3.15 kB │ gzip:     1.36 kB
dist/assets/paint.surface.v1-DWb96N4x.js                 6.45 kB │ gzip:     2.65 kB
dist/assets/DesignStudioRuntime-fy85Eesa.js            209.21 kB │ gzip:    59.57 kB
dist/assets/vendor-DZA-e4qj.js                         893.28 kB │ gzip:   250.68 kB
dist/assets/index-DAbqPg70.js                        4,430.13 kB │ gzip: 1,204.73 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 12.47s

> rora-frontend@0.0.0 postbuild
> node scripts/assertPrivateDataPlaneBundle.mjs

Private-data-plane bundle assertion passed: 69 text assets, 8044373 bytes, 0 forbidden findings.
exit=0
$ node tests/fixtures/verify-service-notice-release.mjs dist (summary)
{"fixtureAbsent":true,"forbidden":["MAIN-B5-R4-DEV-ONLY","/__fixture__/service-notice","Development notice fixtures","Fixture uncertain","service-notice-controls"],"files":67}
end 2026-10-20T16:14:18Z
````

### `W1-before-checks.txt` (w1-checks.sh before W1)

````text
### W1 §4 checks (before W1, production dpl_BKe7…) 2026-10-20T16:15:44Z expected entry=index-DPjhId0a.js
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      TikTok in-app Android = Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
## app.rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
### checks failed: 0
````

### `W1-modal-before.txt` (node w1-modal.mjs before W1)

````text
PASS  index.html 200 and identical on both hosts
PASS  every graph asset 200 and byte-identical on both hosts
FAIL  .rora-service-dialog has background:#000, border:1px solid #FFFFFF, color:#fff
FAIL  .rora-service-icon has color:#d83a7b
FAIL  buttons black, 1px white border, white text; focus ring #D83A7B
FAIL  none of R's old modal colours in the modal rules
FAIL  rora-service-resume and rora-service-warning nowhere (index.html, every served JS and CSS)
PASS  none of the five fixture markers in any served asset
{"label":"before W1 (R's build; the round-4 modal checks are expected to fail here)","at_utc":"2026-10-20T16:16:05.477Z","entry":"index-DPjhId0a.js","entryCss":"index-akyGYR0a.css","passed":3,"failed":5}
````

### `W1-modal-before.json`

````json
{
  "label": "before W1 (R's build; the round-4 modal checks are expected to fail here)",
  "at_utc": "2026-10-20T16:16:05.477Z",
  "entry": "index-DPjhId0a.js",
  "entryCss": "index-akyGYR0a.css",
  "checks": [
    {
      "name": "index.html 200 and identical on both hosts",
      "result": "PASS",
      "sha256": {
        "https://rorasocial.com": "200 2d8101fe292206ba06744d87db0dc56ba14b3b7b24750164b62d06878fc05add",
        "https://app.rorasocial.com": "200 2d8101fe292206ba06744d87db0dc56ba14b3b7b24750164b62d06878fc05add"
      }
    },
    {
      "name": "every graph asset 200 and byte-identical on both hosts",
      "result": "PASS",
      "assets": 63,
      "js": 61,
      "css": 2,
      "differing": []
    },
    {
      "name": ".rora-service-dialog has background:#000, border:1px solid #FFFFFF, color:#fff",
      "result": "FAIL",
      "entryCss": "index-akyGYR0a.css",
      "rules": 2,
      "body": "box-sizing:border-box;width:min(100%,360px);max-height:100%;overflow-y:auto;padding:26px 22px 20px;border:1px solid #393943;border-radius:22px;background:#19191f;color:#f6f5fa;text-align:center;font-family:inherit;box-shadow:0 16px 60px #0000004d;transform:translateY(8px);transition:transform .18s ease"
    },
    {
      "name": ".rora-service-icon has color:#d83a7b",
      "result": "FAIL",
      "rules": 1,
      "body": "width:52px;height:52px;margin:0 auto 18px;color:#bcb8c9"
    },
    {
      "name": "buttons black, 1px white border, white text; focus ring #D83A7B",
      "result": "FAIL",
      "button": "flex:1 1 100px;min-height:44px;padding:10px 14px;border:1px solid #46414f;border-radius:12px;color:#f6f5fa;background:#302b39;font:inherit;cursor:pointer",
      "focus": "outline:2px solid #cab4ff;outline-offset:3px"
    },
    {
      "name": "none of R's old modal colours in the modal rules",
      "result": "FAIL",
      "modalRules": 16,
      "oldHits": [
        "#19191f",
        "#393943",
        "#302b39",
        "#46414f",
        "#bcb8c9",
        "#d0cbd8",
        "#cab4ff"
      ]
    },
    {
      "name": "rora-service-resume and rora-service-warning nowhere (index.html, every served JS and CSS)",
      "result": "FAIL",
      "hits": {
        "rora-service-resume": [
          "index-DPjhId0a.js",
          "index-akyGYR0a.css"
        ],
        "rora-service-warning": [
          "index-DPjhId0a.js",
          "index-akyGYR0a.css"
        ]
      },
      "cssResumeRules": 1
    },
    {
      "name": "none of the five fixture markers in any served asset",
      "result": "PASS",
      "scanned": 73,
      "publicFiles": {
        "https://rorasocial.com/fonts/rora-fonts.css": 200,
        "https://rorasocial.com/.well-known/apple-app-site-association": 200,
        "https://rorasocial.com/.well-known/assetlinks.json": 200,
        "https://rorasocial.com/_postponed_avatars/catalog.json": 200,
        "https://app.rorasocial.com/fonts/rora-fonts.css": 200,
        "https://app.rorasocial.com/.well-known/apple-app-site-association": 200,
        "https://app.rorasocial.com/.well-known/assetlinks.json": 200,
        "https://app.rorasocial.com/_postponed_avatars/catalog.json": 200
      },
      "hits": {
        "MAIN-B5-R4-DEV-ONLY": [],
        "/__fixture__/service-notice": [],
        "Development notice fixtures": [],
        "Fixture uncertain": [],
        "service-notice-controls": []
      }
    }
  ],
  "passed": 3,
  "failed": 5
}
````

### `W1-assets-before-summary.txt` (node w1-assets.mjs W1-assets-before.json)

````text
{"at_utc":"2026-10-20T16:16:11.112Z","html":{"https://rorasocial.com":{"status":200,"sha256":"2d8101fe292206ba06744d87db0dc56ba14b3b7b24750164b62d06878fc05add","bytes":1447},"https://app.rorasocial.com":{"status":200,"sha256":"2d8101fe292206ba06744d87db0dc56ba14b3b7b24750164b62d06878fc05add","bytes":1447}},"htmlIdentical":true,"entry":"index-DPjhId0a.js","entrySha256":"0eea5a6a8cc743008c397b41c9032b38162e665432592c0f601094a86c258994","entryBytes":4431175,"assetCount":63,"js":61,"css":2,"notAssets":[],"receiptSha256":"701b16f0b1a2cfeaaadfa49ef731da991b2575b5074aea9ef5dc4a1dbc61c356"}
````

### `W1-vercel-before.json` (node vercel-state.mjs W1-vercel-before.json dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs)

````json
{
  "checked_at_utc": "2026-10-20T16:16:12.504Z",
  "read_only": true,
  "projects": [
    {
      "id": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
      "name": "rora",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-frontend",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs",
        "readyState": "READY",
        "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 10,
      "envKeysUpdatedAt": 1788375097174
    },
    {
      "id": "prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5",
      "name": "rora-landing-page",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-landing",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    },
    {
      "id": "prj_IGIU03GjYxdsStlsnzaRfM8A6x1N",
      "name": "rora-waitlist",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-waitlist",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": "vite build",
      "outputDirectory": "dist",
      "installCommand": null,
      "production": {
        "id": "dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    }
  ],
  "rora_production": {
    "id": "dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs",
    "readyState": "READY",
    "source": "1805fe28588588fc8b744c73ba0c0ca0f8d701da",
    "ref": "server/main-batch5-r",
    "url": "rora-opy26iv1b-joshua-nyamoris-projects.vercel.app",
    "target": "production",
    "createdAt": 1792504992140
  },
  "domains": [
    {
      "name": "app.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "www.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": "rorasocial.com"
    },
    {
      "name": "rora-iota.vercel.app",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    }
  ]
}
````

### `W1-deploy.txt` (node w1-deploy.mjs)

````text
### W1 2026-10-20T16:16:17Z $ node w1-deploy.mjs (sha256 8e37f9d578107f58…)
{"at_utc":"2026-10-20T16:16:20.647Z","created":"dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN","url":"rora-lgu08gujh-joshua-nyamoris-projects.vercel.app"}
{"at_utc":"2026-10-20T16:16:20.977Z","id":"dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"INITIALIZING","url":"rora-lgu08gujh-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-20T16:16:31.563Z","id":"dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"BUILDING","url":"rora-lgu08gujh-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-20T16:17:24.488Z","id":"dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"READY","url":"rora-lgu08gujh-joshua-nyamoris-projects.vercel.app","aliases":["rorasocial.com","app.rorasocial.com","rora-iota.vercel.app","www.rorasocial.com","rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3","ref":"server/main-batch5-r","target":"production"}
exit=0
end 2026-10-20T16:17:24Z
````

### `W1-request.json` (written by w1-deploy.mjs before the POST)

````json
{
  "at_utc": "2026-10-20T16:16:18.402Z",
  "body": {
    "name": "rora",
    "project": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
    "target": "production",
    "gitSource": {
      "type": "github",
      "repoId": 1120928789,
      "ref": "server/main-batch5-r",
      "sha": "55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3"
    }
  },
  "rollback": "dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs"
}
````

### `W1-deployment.json` (the last poll)

````json
{
  "at_utc": "2026-10-20T16:17:24.488Z",
  "id": "dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN",
  "projectId": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
  "state": "READY",
  "url": "rora-lgu08gujh-joshua-nyamoris-projects.vercel.app",
  "aliases": [
    "rorasocial.com",
    "app.rorasocial.com",
    "rora-iota.vercel.app",
    "www.rorasocial.com",
    "rora-joshua-nyamoris-projects.vercel.app",
    "rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"
  ],
  "source": "55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3",
  "ref": "server/main-batch5-r",
  "target": "production"
}
````

### `W1-vercel-after.txt` (vercel inspect after W1, first 14 lines of each)

````text
## vercel inspect https://rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T16:17:33Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-lgu08gujh-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [687ms]

  General

    id		dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN
    name	rora
    target	production
    status	● Ready
    url		https://rora-lgu08gujh-joshua-nyamoris-projects.vercel.app
    created	Tue Oct 20 2026 09:16:20 GMT-0700 (Pacific Daylight Time) [1m ago]

## vercel inspect https://app.rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T16:17:35Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "app.rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-lgu08gujh-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [632ms]

  General

    id		dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN
    name	rora
    target	production
    status	● Ready
    url		https://rora-lgu08gujh-joshua-nyamoris-projects.vercel.app
    created	Tue Oct 20 2026 09:16:20 GMT-0700 (Pacific Daylight Time) [1m ago]

````

### `W1-vercel-after.json` (node vercel-state.mjs W1-vercel-after.json dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN)

````json
{
  "checked_at_utc": "2026-10-20T16:17:38.952Z",
  "read_only": true,
  "projects": [
    {
      "id": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
      "name": "rora",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-frontend",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN",
        "readyState": "READY",
        "sha": "55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 10,
      "envKeysUpdatedAt": 1788375097174
    },
    {
      "id": "prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5",
      "name": "rora-landing-page",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-landing",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    },
    {
      "id": "prj_IGIU03GjYxdsStlsnzaRfM8A6x1N",
      "name": "rora-waitlist",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-waitlist",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": "vite build",
      "outputDirectory": "dist",
      "installCommand": null,
      "production": {
        "id": "dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    }
  ],
  "rora_production": {
    "id": "dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN",
    "readyState": "READY",
    "source": "55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3",
    "ref": "server/main-batch5-r",
    "url": "rora-lgu08gujh-joshua-nyamoris-projects.vercel.app",
    "target": "production",
    "createdAt": 1792512980494
  },
  "domains": [
    {
      "name": "app.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "www.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": "rorasocial.com"
    },
    {
      "name": "rora-iota.vercel.app",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    }
  ]
}
````

### `W1-deployment-gitsource.json` (node vercel-gitsource.mjs dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN)

````json
{
  "checked_at_utc": "2026-10-20T16:17:37.706Z",
  "id": "dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN",
  "projectId": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
  "readyState": "READY",
  "target": "production",
  "url": "rora-lgu08gujh-joshua-nyamoris-projects.vercel.app",
  "createdAt": 1792512980494,
  "ready": 1792513035833,
  "alias": [
    "rorasocial.com",
    "app.rorasocial.com",
    "rora-iota.vercel.app",
    "www.rorasocial.com",
    "rora-joshua-nyamoris-projects.vercel.app",
    "rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"
  ],
  "gitSource": {
    "type": "github",
    "repoId": 1120928789,
    "ref": "server/main-batch5-r",
    "sha": "55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3"
  },
  "meta": {
    "githubCommitSha": "55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3",
    "githubCommitRef": "server/main-batch5-r",
    "githubRepo": "rora",
    "githubCommitMessage": "docs(b5-r4): round-4 release proposal for combined R4 (website only) and assembly receipt\n\nCombined R4 on 648d22c1: merge d555c829 of client a422d174 (iMac client-review\npass #552) only. Outside docs, R4 differs from R 1805fe28 in ServiceNoticeHost.jsx,\nserviceNotice.css, the store test and opt-in fixtures; backend-logic,\npriv-portal-dist, iOS, Android, rora-admin-portal, vercel.json, .well-known and\nshared equal R. Build check, fixture absence, tests and legal pass. Proposal:\nP0, W1 (one Vercel production deploy of R4), V; rollback Vercel\ndpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs; API stays Railway 9df352ba. No SQL, no\nRailway deploy. Nothing deployed.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  }
}
````

### `W1-assets-summary.txt` (node w1-assets.mjs W1-assets.json)

````text
{"at_utc":"2026-10-20T16:17:48.104Z","html":{"https://rorasocial.com":{"status":200,"sha256":"fad669dcf31aa3da0003542487878d392f6e3909e8da11f1c691626484630f2b","bytes":1447},"https://app.rorasocial.com":{"status":200,"sha256":"fad669dcf31aa3da0003542487878d392f6e3909e8da11f1c691626484630f2b","bytes":1447}},"htmlIdentical":true,"entry":"index-CtX2Don9.js","entrySha256":"c31a84651cb99b96afd3cd12709f3dc4109d4fb62ed941b1c1225115e8f7d3f4","entryBytes":4430875,"assetCount":63,"js":61,"css":2,"notAssets":[],"receiptSha256":"c6d367bc3e5c1eec81e12f48500dc01ec5efa3d293b9e3aad0ef69a1bdca1959"}
````

### `W1-after-checks.txt` (w1-checks.sh after W1)

````text
### W1 §4 checks (after W1, dpl_5zYtrzG7…) 2026-10-20T16:17:54Z expected entry=index-CtX2Don9.js
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      TikTok in-app Android = Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-CtX2Don9.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-CtX2Don9.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-CtX2Don9.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-CtX2Don9.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
## app.rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-CtX2Don9.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-CtX2Don9.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-CtX2Don9.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-CtX2Don9.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
### checks failed: 0
````

### `W1-modal-after.txt` (node w1-modal.mjs after W1)

````text
PASS  index.html 200 and identical on both hosts
PASS  every graph asset 200 and byte-identical on both hosts
PASS  .rora-service-dialog has background:#000, border:1px solid #FFFFFF, color:#fff
PASS  .rora-service-icon has color:#d83a7b
PASS  buttons black, 1px white border, white text; focus ring #D83A7B
PASS  none of R's old modal colours in the modal rules
PASS  rora-service-resume and rora-service-warning nowhere (index.html, every served JS and CSS)
PASS  none of the five fixture markers in any served asset
{"label":"after W1 (dpl_5zYtrzG7…, R4)","at_utc":"2026-10-20T16:18:15.491Z","entry":"index-CtX2Don9.js","entryCss":"index-Bxu_8q-S.css","passed":8,"failed":0}
````

### `W1-modal-after.json`

````json
{
  "label": "after W1 (dpl_5zYtrzG7…, R4)",
  "at_utc": "2026-10-20T16:18:15.491Z",
  "entry": "index-CtX2Don9.js",
  "entryCss": "index-Bxu_8q-S.css",
  "checks": [
    {
      "name": "index.html 200 and identical on both hosts",
      "result": "PASS",
      "sha256": {
        "https://rorasocial.com": "200 fad669dcf31aa3da0003542487878d392f6e3909e8da11f1c691626484630f2b",
        "https://app.rorasocial.com": "200 fad669dcf31aa3da0003542487878d392f6e3909e8da11f1c691626484630f2b"
      }
    },
    {
      "name": "every graph asset 200 and byte-identical on both hosts",
      "result": "PASS",
      "assets": 63,
      "js": 61,
      "css": 2,
      "differing": []
    },
    {
      "name": ".rora-service-dialog has background:#000, border:1px solid #FFFFFF, color:#fff",
      "result": "PASS",
      "entryCss": "index-Bxu_8q-S.css",
      "rules": 2,
      "body": "box-sizing:border-box;width:min(100%,360px);max-height:100%;overflow-y:auto;padding:26px 22px 20px;border:1px solid #FFFFFF;border-radius:22px;background:#000;color:#fff;text-align:center;font-family:inherit;box-shadow:0 16px 60px #0000004d;transform:translateY(8px);transition:transform .18s ease"
    },
    {
      "name": ".rora-service-icon has color:#d83a7b",
      "result": "PASS",
      "rules": 1,
      "body": "width:52px;height:52px;margin:0 auto 18px;color:#d83a7b"
    },
    {
      "name": "buttons black, 1px white border, white text; focus ring #D83A7B",
      "result": "PASS",
      "button": "flex:1 1 100px;min-height:44px;padding:10px 14px;border:1px solid #FFFFFF;border-radius:12px;color:#fff;background:#000;font:inherit;cursor:pointer",
      "focus": "outline:2px solid #D83A7B;outline-offset:3px"
    },
    {
      "name": "none of R's old modal colours in the modal rules",
      "result": "PASS",
      "modalRules": 15,
      "oldHits": []
    },
    {
      "name": "rora-service-resume and rora-service-warning nowhere (index.html, every served JS and CSS)",
      "result": "PASS",
      "hits": {
        "rora-service-resume": [],
        "rora-service-warning": []
      },
      "cssResumeRules": 0
    },
    {
      "name": "none of the five fixture markers in any served asset",
      "result": "PASS",
      "scanned": 73,
      "publicFiles": {
        "https://rorasocial.com/fonts/rora-fonts.css": 200,
        "https://rorasocial.com/.well-known/apple-app-site-association": 200,
        "https://rorasocial.com/.well-known/assetlinks.json": 200,
        "https://rorasocial.com/_postponed_avatars/catalog.json": 200,
        "https://app.rorasocial.com/fonts/rora-fonts.css": 200,
        "https://app.rorasocial.com/.well-known/apple-app-site-association": 200,
        "https://app.rorasocial.com/.well-known/assetlinks.json": 200,
        "https://app.rorasocial.com/_postponed_avatars/catalog.json": 200
      },
      "hits": {
        "MAIN-B5-R4-DEV-ONLY": [],
        "/__fixture__/service-notice": [],
        "Development notice fixtures": [],
        "Fixture uncertain": [],
        "service-notice-controls": []
      }
    }
  ],
  "passed": 8,
  "failed": 0
}
````

### `W1-build-compare.txt` (node w1-build-compare.mjs W1-assets.json <worktree>/rora-frontend/dist/assets 'border:1px solid #FFFFFF;border-radius:22px;background:#000' rora-service-resume rora-service-warning '#19191f'; run 16:18:20Z)

````text
{"servedCount":63,"localCount":63,"servedNamesStripped":61,"sameNamesHashStripped":true,"onlyServed":[],"onlyLocal":[],"sameFullNames":7}
{"markersInServedAssets":{"border:1px solid #FFFFFF;border-radius:22px;background:#000":["index-Bxu_8q-S.css"],"rora-service-resume":[],"rora-service-warning":[],"#19191f":[]}}
````

### `api-unchanged.txt` (node rel.mjs health / rail / dep after W1)

````text
### API unchanged after W1 2026-10-20T16:18:31Z
$ node rel.mjs health
{"at":"2026-10-20T16:18:31.996Z","health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-20T16:18:00.973Z","lastSucceededAt":"2026-10-20T16:18:01.049Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":73,"successRuns":73}}}
$ node rel.mjs rail
{"at":"2026-10-20T16:18:33.186Z","automaticApiTriggers":0,"api":{"latest":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"},"active":[{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs dep 9df352ba-4d71-475d-8643-c57ab0c10e2e
{"at":"2026-10-20T16:18:33.580Z","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true}}
````

### `W1-assets.json` (served JS/CSS graph after W1, followed from the served bytes; receipt sha256 = sha256 of the files lines)

````json
{
  "at_utc": "2026-10-20T16:17:48.104Z",
  "html": {
    "https://rorasocial.com": {
      "status": 200,
      "sha256": "fad669dcf31aa3da0003542487878d392f6e3909e8da11f1c691626484630f2b",
      "bytes": 1447
    },
    "https://app.rorasocial.com": {
      "status": 200,
      "sha256": "fad669dcf31aa3da0003542487878d392f6e3909e8da11f1c691626484630f2b",
      "bytes": 1447
    }
  },
  "htmlIdentical": true,
  "entry": "index-CtX2Don9.js",
  "entrySha256": "c31a84651cb99b96afd3cd12709f3dc4109d4fb62ed941b1c1225115e8f7d3f4",
  "entryBytes": 4430875,
  "assetCount": 63,
  "js": 61,
  "css": 2,
  "notAssets": [],
  "receiptSha256": "c6d367bc3e5c1eec81e12f48500dc01ec5efa3d293b9e3aad0ef69a1bdca1959",
  "files": [
    "6523f994d60145715bc74257f394f5aa2b41ccfad752cdeaceea8bcd9da46d0f  assets/artistPreview-D5qHyqyt.js",
    "fd7d7c27cfd1a050453fe0d4b4a8254e04b45a0c53d7065fee62e17350b208e2  assets/boolean.toggle.v1-CELcAuok.js",
    "1d49a83f3b2c1fc7238c7ceb447576a1eaf4bd7165bc5978d6b7ca17d1eea3ba  assets/channelHubPreviewPrimitives-AbWP6z91.js",
    "01eb487f7a83fe1b67b03f59da3ae7ddb55df6cd48fbdd010afb729e0abf2f3e  assets/channelNodePreview-ByS_L0pH.js",
    "fc635806da59f6b726cdbef7797ae8d18ca4db3561eb459c83f875425388f31c  assets/color.palette.v1-DKHhoTo9.js",
    "5b7d24dfc18391174d3ab798f832bd6e3ce10bc90e2d78e49a88153b747589a6  assets/color.solid.v1-BbnaT5wn.js",
    "5e7ac852cc5b402abe0b8a875baef44510a0eafc10487bbe157d7ac703ad3344  assets/colorControls-_-cc95OZ.js",
    "3871d67f9ec1af9c15e5b7e8cdc39ac6c7e32df09f40f0978235a2d48ef2f1be  assets/composerPreview-CNyIAB1V.js",
    "d297fa2ca9b274a0d48b3c8faa6e9f55005fedc466774beab77fcef45ff8e51b  assets/composerPreview-D1jkIVhT.js",
    "c9a0e751d1820da94ef6d188270cf718f8d3a7c5bc38b22817725e8fb122f3d2  assets/compositionPreview-Bhx1TVxT.js",
    "49ca53dcc88e5d95a44ba6f2148982084a9d5952d50721616cfd13b132f80e80  assets/compositionPreview-DAEb9s5e.js",
    "d7d1831b82d251708142d6a82b3731562c4eace8fb939ed50977e0ac9c5f7e7d  assets/compositionSurfacePreview-BZMtxKN6.js",
    "cc88485c183a67c1bc3cc59e810652b7833776cddff1aa2f07fa9f79405704a7  assets/contextPanePreview-QOkVIw-c.js",
    "45fdb3a82e77056de97b3fdb3a322b450d5cb492f6e74f3b44630a2e1c61a73d  assets/controlPrimitives-ol3190ox.js",
    "7a0fa428f996694d1f51a90559f73c1e97479f241e89e061fd9c8b4e2bdac720  assets/DesignStudioRuntime-6dKivn3X.js",
    "e90d8a949c9defa6ff5c0683b6ed457c8b573a93d1557df7f2d2411479774c5d  assets/DesignStudioRuntime-s-_s0vOR.css",
    "43fdb278cbe9f2eb9e64dedb02ce2056d2dde521fccee7ea91f036183ddc4b11  assets/domainMastPreview-vv9-mDFr.js",
    "20f071df4613293c42b75b70b3b1454b7145a8496bc8d9b2431439e60e100609  assets/DraftPreviewRoute-dxIOSccu.js",
    "0b3b136163f419899c959b835330589ca1de304c819a51ad656475462d64d941  assets/enum.segmented.v1-CkClDJnV.js",
    "44f6ffeb8e13dba2e246d7996ccb9da01462fab7ee0fdeea6a89bacde6ee2a90  assets/enum.select.v1-C5RGTBWX.js",
    "229107e65d7d6fea146b88d2821eab709fce97525d5a7ea020f1164f654f6b22  assets/enumControls-BLMH6vFI.js",
    "da186cc6b7d2c3b76d3c1b5d8db0a0386e8de7d7bcf5d3b2ff75ae867afc4741  assets/featuringHeadingPreview-BfAytnq5.js",
    "268cf01d73e3eb233616cece4e30461c7216ec03bdad97bcec8ed633551ded25  assets/floorPreview-v5dBsYUy.js",
    "bc79fb5fcfd4b56bf180b9d36f166773846c60a79f37e87ca996a57575a4de88  assets/homeRailPreview-sW3UBFHB.js",
    "034c41629e4e1433488eec7f91e50ed3aae8ce6d8899f60d725f49d937d69b20  assets/index-Bxu_8q-S.css",
    "c31a84651cb99b96afd3cd12709f3dc4109d4fb62ed941b1c1225115e8f7d3f4  assets/index-CtX2Don9.js",
    "5ab7f8b6b648d446946b333c5e53dc25a0e563d8eaaee97a6b2eaa65c20197f1  assets/inherit.reset.v1-DsxXADiu.js",
    "c9e3ff2a6c4c8714f454e0f97a7913077b0ebfaaa73f3be7be442bb89b761c12  assets/length.range.v1-D7gia3mG.js",
    "ce04321e4c080694546b1e5045d04dc4f0ca2702e8d994b043dcc7cebc442d8f  assets/number.range.v1--vMAZPTP.js",
    "5b674a65b6aa228ef04d93719c0628a3e7ef9194e3dd0f4ee72edb7f2378c038  assets/paint.surface.v1-9v7G2lEN.js",
    "4d98e4866944030db3aaae8156ed8bc16d14aa1a7ddd3e7402f8bd52025a1f68  assets/profileOverlayPreview-DIE438dd.js",
    "cd5474191572a5883e350031ac234209fc7204c2c6ae1b8c1513f83a961cef4c  assets/radius.range.v1-DE_GHYLp.js",
    "4715ff5922196b7919a0d6efda6d1257f6423a424e0e8c76e09475bf70a4bb9f  assets/railSectionsPreview-3rvQIwLT.js",
    "fe3c107cd0f970044a16f4d71df0e051c21db55b86faeb316381da443702a242  assets/rangeControls-ZoPjZLfB.js",
    "9c387eaafff7b45de5ec891819fa573a61cb2bcf19989a6b3937306a4c990f7d  assets/readerCompositionPreview-B8sDTyHh.js",
    "2e15905e6aa953175f54e870d2f0e95eb47922d8b6089005a91e1671a267ea2e  assets/readerCuratorPreview-CmuGCnVl.js",
    "96a92f913a3de667e4214f8b3ba7b94e05331d4d045d87d1b63c1097a6f67ef7  assets/readerDiscussionPreview-CIfT9Yi2.js",
    "91204391dc74c016da14f5272b884fc89dcb52e34eb3e07d5bdacb0840a8f6c6  assets/readerFeaturedPreview-BGqwDg7-.js",
    "dea4ecb4ebd9d81b08bd790309d913d75e5e6d645f42ff6087060c9409fde903  assets/readerIdentityPreview-BGi8z0nu.js",
    "3d09daab9f7b4ee47d5fb7f07d03b2879a374711a66195067b11aae4131faf0e  assets/readerMastPreview-Bra6WuB5.js",
    "1d33d49c69644312f37df99dc797c471e148ca008563499d0c8f42a247802fd8  assets/readerPreviewPrimitives-CeIs_eHc.js",
    "02f32b5fa37edf603994548f5bca604d40b77fb54148600765c0fa41ea0126cb  assets/readerShellPreview-D7Bq-3hM.js",
    "395fbe027c038b8f8460340b858a72b1426829348e388eb65cef190c8fd2b874  assets/readerTopicRailPreview-DLpfTl_r.js",
    "36666fe066cc19af64e8c89c780442373e89ee308a11789cdedafb082d6ded29  assets/readerWorksPreview-C9cWacKc.js",
    "158179c66b5cd74cf67886fc0ca016389687b77ce129af9d8462b5e6f887c5cd  assets/resource.image.v1-BI40duPr.js",
    "e6241ab89688141218001589ffed4ee12faa676d659de6e0ed827d53802ba0d2  assets/seriesPreview-Cn0_Gwou.js",
    "b69c4a780c8935378c559f18a0a375834d0f39ac70fc58f5eaa885fcf4b2f38d  assets/shadow.preset.v1-Bufd8PAw.js",
    "de3288459731c4a007323d5fc66220dae0457f5232656c1d45d9ebac986306db  assets/showcasePreviewPrimitives-ChLFY4II.js",
    "916166831eb4eba3e3ec130c67393c91bdedd5e65f6c3c1c7656163f8a9b3c03  assets/showcaseShellPreview-BZ1FkDvV.js",
    "eea4ebb7ec8c2f00c118df2c1e25164058e40137bd42b9e1715eaa944e70b512  assets/spacing.range.v1-DkHdhXFl.js",
    "487dbf1d2adfe994543ff236645b2c69a335232610ca122c4bd9fb4dfe2de286  assets/stagePreview-BNOWtc0V.js",
    "3015fe147cae1c0401a81a04bb0ad5b8253a2a255251e113a4d0a6b175262244  assets/studioMaterialsPreview-B5PPQFRw.js",
    "a10b69a99fefa3c0d40bc0ef4efa6a9bd0187888d0e009030bff46146cc63a1f  assets/typography.family.v1-DeKr6Br0.js",
    "d546f80ef7ce32d2bc5cda236d8096f90bcc4e504d907af319617ddee8c16011  assets/typography.weight.v1-Dr3PTeJ2.js",
    "6643f6c44e3fe1f607853aea217b5f0953f7bf89b053176b6809194c9f3cbc91  assets/typographyControls-BqDME_3m.js",
    "18fce31219916bfb9840e10a718cc7ee14c2c8605381cf54ed97ed5867a30760  assets/vendor-DZA-e4qj.js",
    "326b2dfa0e1e63bb7678b94e03a2ff490ad32bfd4058a771c88899025c63b583  assets/verseIdentityPreview-B99PqDrz.js",
    "6a68cf7541ceebdf273d550922ac6c1a8471e1ac8715440df83a6e4f1b2faca8  assets/verseShellPreview-CrZQ-Odk.js",
    "63edd4e90391de04162acd3592ae4345ed0f9029f2a6af0e780b80974c06cad3  assets/wallCanvasPreview-D_T8NCTQ.js",
    "9adc3eaff84207a1fb6e5000e6318858387176f911afda615a48c91d0131c3c5  assets/workDetailStoryPreview-BNOXzpJw.js",
    "453f224e5305ce6354ad52055efbad1f8f38bd5d506f1be9079db506451b4b16  assets/workDiscussionPreview-B_eh2gYA.js",
    "9377ba306f8b66d71ea2022fe40044d24f02fdba9138f7e30548c02e1e7fc138  assets/workPlatePreview-Dw1cT-Dk.js",
    "74a94c540e340f07629d95d1238a4f4c84e1e8682218b19f0ba6311a94d98243  assets/worksHeadingPreview-xs3jkT9z.js"
  ]
}
````

## Scripts

Round 1 tools used unchanged: `rel.mjs` (read-only modes only) and `vercel-state.mjs`. Round 3's `vercel-gitsource.mjs` was used unchanged. The four tools carried over from round 3 with small changes are printed with their diffs against round 3, and `w1-modal.mjs` is new.

### `rel.mjs` (sha256 `8ceef24bc1df8b53b2e3dffa005fa32b2a15bceb7cc08240cea5a536ff445758`)

````js
// MAIN-B5 release helper (operator session, owner grant 2026-10-18; MAIN-B4 rel.mjs with paths and UA changed). Modeled on
// docs/reports/feed-batch2-release-evidence/execution-record/{runtime,deploy-api}.mjs.
// Never prints tokens, connection strings or variable values.
//   node rel.mjs health
//   node rel.mjs rail                          -> triggers, API active/latest deployments, variable fingerprint
//   node rel.mjs dep <deploymentId>            -> one deployment (status, commitHash, canRollback)
//   node rel.mjs deploy <sha> <priorDeploymentId> <priorSha>
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');
const local = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', API = '6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
const KEY = new URL('./fingerprint-key', import.meta.url).pathname;
const must = (v, label) => { if (!v) throw Error(label); };
const now = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: now(), ...o }));

async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { authorization: `Bearer ${local.BUILD_RAILWAY_TOKEN}`, 'content-type': 'application/json', 'user-agent': 'Rora-MainB5-owner-granted-release/1' },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  must(r.ok && !b.errors, 'Railway request failed: ' + (b.errors?.[0]?.message || r.status));
  return b.data;
}
function fingerprint(v) {
  if (!fs.existsSync(KEY)) fs.writeFileSync(KEY, crypto.randomBytes(32), { mode: 0o600 });
  const sorted = JSON.stringify(v, (k, val) => val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort()) : val);
  return crypto.createHmac('sha256', fs.readFileSync(KEY)).update(sorted).digest('hex').slice(0, 16);
}
const variables = async () => (await gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}', { p: P, e: E, s: API })).variables;
const deployment = async (id) => (await gql('query($id:String!){deployment(id:$id){id status canRollback canRedeploy createdAt meta}}', { id })).deployment;
const safe = (d) => d && ({ id: d.id, status: d.status, sha: d.meta?.commitHash ?? null, repo: d.meta?.repo ?? null, branch: d.meta?.branch ?? null, createdAt: d.createdAt, canRollback: d.canRollback });
async function services() {
  const d = await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status createdAt meta} activeDeployments{id status createdAt meta}}}}}}}}}', { p: P });
  return d.project.environments.edges.find((x) => x.node.id === E).node.serviceInstances.edges.map((x) => ({
    id: x.node.serviceId, name: x.node.serviceName, latest: safe(x.node.latestDeployment), active: (x.node.activeDeployments || []).map(safe) }));
}
async function triggers() {
  const d = await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}}}', { p: P, e: E, s: API });
  return d.deploymentTriggers.edges.length;
}
async function health() {
  const r = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  const workers = Object.fromEntries(Object.entries(b.workers || {}).map(([k, w]) => [k, w.status]));
  return { httpStatus: r.status, status: b.status, deployedSha: b.deployedSha, version: b.version, checks: b.checks, workersAllOk: Object.values(workers).every((s) => s === 'ok'),
    workers, action_receipts: b.workers?.['essential.action_receipts'] };
}
const unrelated = (sv) => sv.filter((s) => s.id !== API).map((s) => ({ id: s.id, name: s.name, active: s.active.map((a) => a.id + ':' + a.sha) }));

const [cmd, ...a] = process.argv.slice(2);
try {
  if (cmd === 'health') out({ health: await health() });
  else if (cmd === 'rail') {
    const sv = await services(); const api = sv.find((s) => s.id === API);
    out({ automaticApiTriggers: await triggers(), api: { latest: api.latest, active: api.active }, otherServices: unrelated(sv), apiVariablesFingerprint: fingerprint(await variables()) });
  } else if (cmd === 'dep') out({ deployment: safe(await deployment(a[0])) });
  else if (cmd === 'deploy') {
    const [S, PRIOR, OLD] = a; must(/^[0-9a-f]{40}$/.test(S) && PRIOR && /^[0-9a-f]{40}$/.test(OLD), 'usage: deploy <sha40> <priorDeploymentId> <priorSha40>');
    must(await triggers() === 0, 'Automatic API deployment trigger present');
    const varsBefore = fingerprint(await variables());
    const before = await services(); const api = before.find((s) => s.id === API);
    must(api.active.some((d) => d.id === PRIOR && d.sha === OLD), 'Prior deployment is not the active one');
    const p = await deployment(PRIOR); must(p.canRollback, 'Prior deployment rollback no longer available');
    const h0 = await health(); must(h0.status === 'ok' && h0.deployedSha === OLD, 'Health is not ok on the prior sha before deploy');
    out({ step: 'preconditions', source: S, prior: safe(p), varsBefore, health: { status: h0.status, deployedSha: h0.deployedSha } });
    const res = await gql('mutation($s:String!,$e:String!,$c:String!){serviceInstanceDeployV2(serviceId:$s,environmentId:$e,commitSha:$c)}', { s: API, e: E, c: S });
    const id = res.serviceInstanceDeployV2; must(typeof id === 'string', 'Deployment response missing ID');
    out({ step: 'triggered', deploymentId: id, source: S });
    const deadline = Date.now() + 25 * 60 * 1000; let last, done;
    while (Date.now() < deadline) {
      const d = await deployment(id);
      if (d.status !== last) { last = d.status; out({ step: 'status', deployment: safe(d) }); }
      if (['FAILED', 'CRASHED', 'REMOVED', 'SKIPPED'].includes(d.status)) throw Error('Deployment ended ' + d.status);
      if (d.status === 'SUCCESS') { must(d.meta?.commitHash === S, 'Deployment source mismatch: ' + d.meta?.commitHash); done = safe(d); break; }
      await new Promise((r) => setTimeout(r, 10000));
    }
    must(done, 'Deployment completion timeout');
    let h;
    for (let i = 0; i < 36; i++) { h = await health(); if (h.httpStatus === 200 && h.status === 'ok' && h.deployedSha === S) break; await new Promise((r) => setTimeout(r, 5000)); }
    must(h.httpStatus === 200 && h.status === 'ok' && h.deployedSha === S, 'Health/source verification failed: ' + JSON.stringify({ s: h.status, sha: h.deployedSha }));
    const varsAfter = fingerprint(await variables()); must(varsAfter === varsBefore, 'API variables changed during deploy');
    const after = await services(); must(JSON.stringify(unrelated(after)) === JSON.stringify(unrelated(before)), 'Unrelated service deployments changed');
    out({ step: 'PASS', deploymentId: id, deployment: done, health: h, varsUnchanged: true, unrelatedUnchanged: true, automaticApiTriggers: await triggers() });
  } else { console.error('usage: health | rail | dep <id> | deploy <sha> <prior> <priorSha>'); process.exitCode = 2; }
} catch (e) { out({ step: 'FAIL', error: e.message }); process.exitCode = 1; }
````

### `vercel-state.mjs` (sha256 `3d0dfc86adc8dbde1107ea13ad00ceb01728101105b275f8c4273edc87c0cae7`)

````js
// MAIN-B5 W1: read-only Vercel state (projects rora, rora-landing-page, rora-waitlist; rora's domains and production).
// Modeled on codex-c7-website-r7-aesthetic evidence read-vercel.mjs. Never prints the token.
//   node vercel-state.mjs <out.json> [<expected production deployment id>]
import fs from 'node:fs';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const token = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token;
const get = async (path) => {
  const r = await fetch(`https://api.vercel.com${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Vercel read HTTP ${r.status} ${path.split('?')[0]}`);
  return r.json();
};
const ids = ['prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', 'prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5', 'prj_IGIU03GjYxdsStlsnzaRfM8A6x1N'];
const projects = [];
for (const id of ids) {
  const p = await get(`/v9/projects/${id}?teamId=${team}`);
  projects.push({ id: p.id, name: p.name, accountId: p.accountId, rootDirectory: p.rootDirectory, framework: p.framework, nodeVersion: p.nodeVersion,
    buildCommand: p.buildCommand, outputDirectory: p.outputDirectory, installCommand: p.installCommand,
    production: { id: p.targets?.production?.id, readyState: p.targets?.production?.readyState, sha: p.targets?.production?.meta?.githubCommitSha ?? null },
    gitProvider: p.link?.type, gitRepoId: p.link?.repoId ?? null, productionBranch: p.link?.productionBranch ?? null,
    envVarCount: Array.isArray(p.env) ? p.env.length : null, envKeysUpdatedAt: Array.isArray(p.env) ? Math.max(0, ...p.env.map((e) => e.updatedAt || 0)) : null });
}
const domains = await get(`/v9/projects/${ids[0]}/domains?teamId=${team}`);
const prod = projects[0].production;
const d = prod.id ? await get(`/v13/deployments/${prod.id}?teamId=${team}`) : null;
const result = { checked_at_utc: new Date().toISOString(), read_only: true, projects,
  rora_production: d && { id: d.id, readyState: d.readyState, source: d.meta?.githubCommitSha ?? d.gitSource?.sha ?? null, ref: d.meta?.githubCommitRef ?? d.gitSource?.ref ?? null, url: d.url, target: d.target, createdAt: d.createdAt },
  domains: domains.domains.map((x) => ({ name: x.name, verified: x.verified, gitBranch: x.gitBranch ?? null, redirect: x.redirect ?? null })) };
fs.writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
const want = process.argv[3];
if (want && prod.id !== want) { console.error(`production is ${prod.id}, expected ${want}`); process.exitCode = 1; }
````

### `vercel-gitsource.mjs` (sha256 `80f999eb9a8b07a264e5903f80a53e120d56d9e911e95fa3435e3637715ce59f`)

````js
// MAIN-B5 round 3: read-only Vercel deployment read of gitSource and meta (never prints the token).
//   node vercel-gitsource.mjs <deploymentId> <out.json>
import fs from 'node:fs';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const r = await fetch(`https://api.vercel.com/v13/deployments/${process.argv[2]}?teamId=${team}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
if (!r.ok) throw new Error(`Vercel read HTTP ${r.status}`);
const d = await r.json();
const sel = { checked_at_utc: new Date().toISOString(), id: d.id, projectId: d.projectId, readyState: d.readyState, target: d.target, url: d.url, createdAt: d.createdAt, ready: d.ready,
  alias: d.alias, gitSource: d.gitSource, meta: { githubCommitSha: d.meta?.githubCommitSha, githubCommitRef: d.meta?.githubCommitRef, githubRepo: d.meta?.githubRepo, githubCommitMessage: d.meta?.githubCommitMessage }, source: d.source };
fs.writeFileSync(process.argv[3], JSON.stringify(sel, null, 2) + '\n'); console.log(JSON.stringify(sel));
````

### `w1-deploy.mjs` (sha256 `8e37f9d578107f58eba5201d7b8123cd535d5f8d81994396d40d8ce4cf6610d2`)

````js
// MAIN-B5 round 4 W1 (owner grant 2026-10-20, round 4; round 3 w1-deploy.mjs with source, rollback and log path changed): one deliberate production deployment of R4's exact rora-frontend source to
// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R4, unchanged since R3). Same method
// as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
import fs from 'node:fs';
const out = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5-r4rel/logs/';
const source = '55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3', ref = 'server/main-batch5-r';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs';
if (fs.existsSync(out + 'W1-request.json')) throw new Error('Deployment attempt already recorded; inspect actual state before any further action');
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const read = async (path) => { const r = await fetch(`https://api.vercel.com${path}`, { headers, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`Vercel read HTTP ${r.status}`); return r.json(); };
const p = await read(`/v9/projects/${project}?teamId=${team}`);
if (p.targets?.production?.id !== rollback || p.accountId !== team || p.rootDirectory !== 'rora-frontend' || p.link?.repoId !== 1120928789) throw new Error('Production currency/project changed');
const body = { name: 'rora', project, target: 'production', gitSource: { type: 'github', repoId: 1120928789, ref, sha: source } };
fs.writeFileSync(out + 'W1-request.json', JSON.stringify({ at_utc: new Date().toISOString(), body, rollback }, null, 2) + '\n');
const response = await fetch(`https://api.vercel.com/v13/deployments?teamId=${team}`, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
const created = await response.json();
if (!response.ok || !created.id) {
  fs.writeFileSync(out + 'W1-failure.json', JSON.stringify({ http: response.status, code: created.error?.code, message: created.error?.message }, null, 2) + '\n');
  throw new Error(`Website deployment creation failed: HTTP ${response.status}`);
}
console.log(JSON.stringify({ at_utc: new Date().toISOString(), created: created.id, url: created.url }));
let last = ''; const started = Date.now();
while (Date.now() - started < 15 * 60 * 1000) {
  const d = await read(`/v13/deployments/${created.id}?teamId=${team}`);
  const sel = { at_utc: new Date().toISOString(), id: d.id, projectId: d.projectId, state: d.readyState, url: d.url, aliases: d.alias, source: d.gitSource?.sha || d.meta?.githubCommitSha, ref: d.gitSource?.ref || d.meta?.githubCommitRef, target: d.target };
  fs.writeFileSync(out + 'W1-deployment.json', JSON.stringify(sel, null, 2) + '\n');
  if (sel.source && sel.source !== source) throw new Error('Provider source mismatch');
  if (d.readyState !== last) { console.log(JSON.stringify(sel)); last = d.readyState; }
  if (['READY', 'ERROR', 'CANCELED'].includes(d.readyState)) { if (d.readyState !== 'READY') throw new Error(`Website deployment ${d.readyState}`); process.exit(0); }
  await new Promise((r) => setTimeout(r, 10000));
}
throw new Error('Website deployment incomplete at bounded deadline; inspect this deployment without speculative redeployment');
````

Diff against round 3's `w1-deploy.mjs` (sha256 `953375b001dda3d96534531c26b0b941e6600b5f8c4138a3d5bcad78c529f985`):

````diff
--- round3/w1-deploy.mjs
+++ round4/w1-deploy.mjs
@@ -1,10 +1,10 @@
-// MAIN-B5 round 3 W1 (owner grant 2026-10-20; round 2b w1-deploy.mjs with source, rollback and paths changed): one deliberate production deployment of R's exact rora-frontend source to
-// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R, unchanged since R3). Same method
+// MAIN-B5 round 4 W1 (owner grant 2026-10-20, round 4; round 3 w1-deploy.mjs with source, rollback and log path changed): one deliberate production deployment of R4's exact rora-frontend source to
+// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R4, unchanged since R3). Same method
 // as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
 import fs from 'node:fs';
-const out = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5-round3/logs/';
-const source = '1805fe28588588fc8b744c73ba0c0ca0f8d701da', ref = 'server/main-batch5-r';
-const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W';
+const out = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5-r4rel/logs/';
+const source = '55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3', ref = 'server/main-batch5-r';
+const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs';
 if (fs.existsSync(out + 'W1-request.json')) throw new Error('Deployment attempt already recorded; inspect actual state before any further action');
 const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
 const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
````

### `w1-checks.sh` (sha256 `b655c9cdea441ce3a32c7506d4929cec7585ccbfd9349074b2ddcd3ad3bb009c`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 4 W1 §4 checks (round 3 w1-checks.sh retargeted to R4): read-only curl on both hosts, profile and Verse links only (a crawler fetch of a post
# link bumps that post's share-open counter). Round 2's w1-checks.sh plus the TikTok in-app Android UA, association files
# hashed as raw bytes (curl -o) and compared with R's committed files, and a verdict per check.
#   w1-checks.sh <label> [expected SPA entry, e.g. index-XXXX.js; omit before W1]
set -u
WT=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt
R3=55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3   # round 4: R4 (variable name kept from round 2b)
SAFARI='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
TIKTOK='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0'
TIKTOK_A='Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4'
WHATSAPP='WhatsApp/2.23.20.0'
DISCORD='Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
WANT_ENTRY=${2:-}
FAILS=0
verdict() { if [ "$1" = 1 ]; then echo "  => PASS"; else echo "  => FAIL ($2)"; FAILS=$((FAILS+1)); fi; }
echo "### W1 §4 checks ($1) $(date -u +%FT%TZ)${WANT_ENTRY:+ expected entry=$WANT_ENTRY}"
echo "# UAs: TikTok in-app iPhone = $TIKTOK"
echo "#      TikTok in-app Android = $TIKTOK_A"
echo "#      WhatsApp = $WHATSAPP; Discordbot = $DISCORD"
echo "#      iPhone Safari = $SAFARI"
classify() { # body -> SPA entry=… | CARD og:title=… | OTHER
  local b=$1; local t; t=$(printf '%s' "$b" | grep -oE '<meta property="og:title" content="[^"]*"' | head -1 | sed 's/.*content=//')
  if printf '%s' "$b" | grep -q 'id="root"'; then echo "SPA entry=$(printf '%s' "$b" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1)"
  elif [ -n "$t" ]; then echo "CARD og:title=$t twitter:card=$(printf '%s' "$b" | grep -c 'twitter:card')"
  else echo "OTHER"; fi; }
for h in rorasocial.com app.rorasocial.com; do
  echo "## $h"
  for p in /.well-known/apple-app-site-association /.well-known/assetlinks.json; do
    f=$(mktemp); hdr=$(curl -s -D - -o "$f" "https://$h$p" | tr -d '\r'); code=$(echo "$hdr" | head -1 | awk '{print $2}'); ct=$(echo "$hdr" | awk -F': ' 'tolower($1)=="content-type"{print $2}')
    sha=$(sha256sum "$f" | cut -d' ' -f1); want=$(git -C "$WT" show "$R3:rora-frontend/public$p" | sha256sum | cut -d' ' -f1)
    extra=""; case $p in *apple*) extra="rora_web=$(grep -c 'rora_web' "$f")";; *assetlinks*) extra="fp_4B7CF56F=$(grep -c '4B:7C:F5:6F' "$f") fp_2883AC87=$(grep -c '28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56' "$f")";; esac
    echo "$p: HTTP $code content-type=$ct bytes=$(stat -c %s "$f") sha256=$sha R-file=$want $extra"; rm -f "$f"
    ok=0; [ "$code" = 200 ] && [ "${ct%%;*}" = application/json ] && [ "$sha" = "$want" ] && ok=1; verdict $ok "want 200 application/json (media type; assetlinks carries ; charset=utf-8 as in round 2), bytes equal to R's file"
  done
  for spec in "TikTok in-app iPhone|$TIKTOK|/s/profile/rora|SPA" "TikTok in-app Android|$TIKTOK_A|/s/profile/rora|SPA" \
              "WhatsApp|$WHATSAPP|/s/profile/rora|CARD" "Discordbot|$DISCORD|/s/profile/rora|CARD" \
              "iPhone Safari|$SAFARI|/s/profile/rora|SPA" "Discordbot|$DISCORD|/s/profile/rora?rora_web=1|SPA" "Discordbot|$DISCORD|/s/verse/303|VCARD"; do
    name=${spec%%|*}; rest=${spec#*|}; ua=${rest%%|*}; rest=${rest#*|}; p=${rest%%|*}; exp=${rest#*|}
    out=$(curl -s -A "$ua" -w '\n%{http_code} %{redirect_url}' "https://$h$p"); last=$(echo "$out" | tail -1); b=$(echo "$out" | sed '$d')
    code=${last% *}; c=$(classify "$b")
    echo "$name $p: HTTP $code redirect=${last#* } | $c"
    ok=0
    case $exp in
      SPA) if [ "$code" = 200 ]; then
             if [ -n "$WANT_ENTRY" ]; then [ "$c" = "SPA entry=/assets/$WANT_ENTRY" ] && ok=1
             else case $c in "SPA entry=/assets/index-"*) ok=1;; esac; fi
           fi
           verdict $ok "want 200 SPA${WANT_ENTRY:+ entry $WANT_ENTRY}";;
      CARD) [ "$code" = 200 ] && [ "$c" = 'CARD og:title="@rora · Rora" twitter:card=1' ] && ok=1; verdict $ok 'want 200 card og:title "@rora · Rora" with twitter:card';;
      VCARD)
        img=$(printf '%s' "$b" | grep -oE '<meta property="og:image" content="[^"]*"' | head -1 | sed 's/.*content="//; s/"$//; s/&amp;/\&/g')
        echo "  og:image=$img"
        ic=""; ict=""; isz=""
        if [ -n "$img" ]; then
          f=$(mktemp); ih=$(curl -s -D - -o "$f" -A "$DISCORD" "$img" | tr -d '\r'); ic=$(echo "$ih" | head -1 | awk '{print $2}'); ict=$(echo "$ih" | awk -F': ' 'tolower($1)=="content-type"{print $2}')
          isz=$($NODE -e 'const b=require("fs").readFileSync(process.argv[1]);let i=2;while(i<b.length){if(b[i]!==0xFF){i++;continue}const m=b[i+1];if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC){console.log(b.readUInt16BE(i+7)+"x"+b.readUInt16BE(i+5));process.exit(0)}i+=2+b.readUInt16BE(i+2)}console.log("no-SOF")' "$f")
          echo "  image: HTTP $ic content-type=$ict cache-control=$(echo "$ih" | awk -F': ' 'tolower($1)=="cache-control"{print $2}') bytes=$(stat -c %s "$f") size=$isz sha256=$(sha256sum "$f" | cut -c1-16)…"
          rm -f "$f"
        fi
        [ "$code" = 200 ] && case $c in "CARD og:title="*) true;; *) false;; esac && [ "$c" != 'CARD og:title="@rora · Rora" twitter:card=1' ] && \
          case $img in https://api.rorasocial.com/api/share/preview/verse/303.jpg*) true;; *) false;; esac && [ "$ic" = 200 ] && [ "$ict" = image/jpeg ] && [ "$isz" = 1080x1080 ] && ok=1
        verdict $ok "want 200 Verse card whose og:image (verse/303) answers 200 image/jpeg 1080x1080";;
    esac
  done
done
echo "### checks failed: $FAILS"
exit $FAILS
````

Diff against round 3's `w1-checks.sh` (sha256 `ad25e9c093f45ca9b78b8ab23e00c12bd60dfb26ad8803e7456485de34792716`):

````diff
--- round3/w1-checks.sh
+++ round4/w1-checks.sh
@@ -1,11 +1,11 @@
 #!/usr/bin/env bash
-# MAIN-B5 round 3 W1 §4 checks: read-only curl on both hosts, profile and Verse links only (a crawler fetch of a post
+# MAIN-B5 round 4 W1 §4 checks (round 3 w1-checks.sh retargeted to R4): read-only curl on both hosts, profile and Verse links only (a crawler fetch of a post
 # link bumps that post's share-open counter). Round 2's w1-checks.sh plus the TikTok in-app Android UA, association files
 # hashed as raw bytes (curl -o) and compared with R's committed files, and a verdict per check.
 #   w1-checks.sh <label> [expected SPA entry, e.g. index-XXXX.js; omit before W1]
 set -u
 WT=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt
-R3=1805fe28588588fc8b744c73ba0c0ca0f8d701da   # round 3: R (variable name kept from round 2b)
+R3=55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3   # round 4: R4 (variable name kept from round 2b)
 SAFARI='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
 TIKTOK='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0'
 TIKTOK_A='Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4'
````

### `w1-assets.mjs` (sha256 `8e49f16861a0d64a5b9f1d0648a068a084777a4d8e118f3bf6c0155ccedc225f`)

````js
// MAIN-B5 round 4 W1 served-asset receipt (round 3 w1-assets.mjs, UA label changed) (read-only): the served HTML of both hosts, then its JS/CSS module graph followed
// from the actual served bytes (as in C7 R7's verify-live-assets). Prints per-file sha256 and a receipt sha256.
//   node w1-assets.mjs <out.json>
import fs from 'node:fs';
import crypto from 'node:crypto';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5-Round4-W1-receipt/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
const hosts = ['https://rorasocial.com', 'https://app.rorasocial.com'];
const html = {};
for (const h of hosts) { const r = await get(h + '/'); html[h] = { status: r.status, sha256: sha(r.buf), bytes: r.buf.length, text: r.buf.toString('utf8') }; }
const refs = (text) => [...new Set([...text.matchAll(/["'(`]\.?\.?\/?(?:assets\/)?([A-Za-z0-9_.-]+\.(?:js|css))["')`]/g)].map((m) => m[1]))];
const seed = [...new Set([...html[hosts[0]].text.matchAll(/\/assets\/([A-Za-z0-9_.-]+\.(?:js|css))/g)].map((m) => m[1]))];
const seen = new Map(); const queue = [...seed];
while (queue.length) {
  const name = queue.shift(); if (seen.has(name)) continue;
  const r = await get(`${hosts[0]}/assets/${name}`);
  const isAsset = r.status === 200 && /javascript|css/.test(r.type || '');
  seen.set(name, { status: r.status, type: r.type, bytes: r.buf.length, sha256: sha(r.buf), asset: isAsset });
  if (isAsset && name.endsWith('.js')) for (const n of refs(r.buf.toString('utf8'))) if (!seen.has(n) && /\.(js|css)$/.test(n) && /-[A-Za-z0-9_-]{6,}\.(js|css)$/.test(n)) queue.push(n);
}
const assets = [...seen].filter(([, v]) => v.asset).sort(([a], [b]) => a.localeCompare(b));
const lines = assets.map(([n, v]) => `${v.sha256}  assets/${n}`);
const entry = seed.find((n) => /^index-.*\.js$/.test(n));
const result = { at_utc: new Date().toISOString(),
  html: Object.fromEntries(hosts.map((h) => [h, { status: html[h].status, sha256: html[h].sha256, bytes: html[h].bytes }])),
  htmlIdentical: html[hosts[0]].sha256 === html[hosts[1]].sha256, entry, entrySha256: seen.get(entry)?.sha256, entryBytes: seen.get(entry)?.bytes,
  assetCount: assets.length, js: assets.filter(([n]) => n.endsWith('.js')).length, css: assets.filter(([n]) => n.endsWith('.css')).length,
  notAssets: [...seen].filter(([, v]) => !v.asset).map(([n, v]) => ({ n, status: v.status, type: v.type })),
  receiptSha256: sha(lines.join('\n') + '\n'), files: lines };
fs.writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + '\n');
const { files, ...summary } = result; console.log(JSON.stringify(summary));
````

Diff against round 3's `w1-assets.mjs` (sha256 `f011f52ae8d0f2eecbe4d7b73adb6b996807a57e841bcaf513fabf9ab5c9db94`):

````diff
--- round3/w1-assets.mjs
+++ round4/w1-assets.mjs
@@ -1,10 +1,10 @@
-// MAIN-B5 round 3 W1 served-asset receipt (read-only): the served HTML of both hosts, then its JS/CSS module graph followed
+// MAIN-B5 round 4 W1 served-asset receipt (round 3 w1-assets.mjs, UA label changed) (read-only): the served HTML of both hosts, then its JS/CSS module graph followed
 // from the actual served bytes (as in C7 R7's verify-live-assets). Prints per-file sha256 and a receipt sha256.
 //   node w1-assets.mjs <out.json>
 import fs from 'node:fs';
 import crypto from 'node:crypto';
 const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
-const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5-Round3-W1-receipt/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
+const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5-Round4-W1-receipt/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
 const hosts = ['https://rorasocial.com', 'https://app.rorasocial.com'];
 const html = {};
 for (const h of hosts) { const r = await get(h + '/'); html[h] = { status: r.status, sha256: sha(r.buf), bytes: r.buf.length, text: r.buf.toString('utf8') }; }
````

### `w1-build-compare.mjs` (sha256 `ef6c91eb183763cb51a9e0f5356643d521470d088c6297b6ab41b3748b138717`)

````js
// MAIN-B5 round 4 W1 (read-only; round 3 w1-build-compare.mjs, UA label changed): compare the served asset graph (W1-assets.json) with R's local build
// (rora-frontend/dist/assets, built at R, never deployed) by chunk name with the content hash stripped, and look for
// R-only client strings in the served bytes.   node w1-build-compare.mjs <W1-assets.json> <dist/assets dir> <marker>...
import fs from 'node:fs';
const [assetsJson, dist, ...markers] = process.argv.slice(2);
const served = JSON.parse(fs.readFileSync(assetsJson, 'utf8')).files.map((l) => l.split('  assets/')[1]);
const local = fs.readdirSync(dist).filter((n) => /\.(js|css)$/.test(n));
const strip = (n) => n.replace(/-[A-Za-z0-9_-]{8}(\.(?:js|css))$/, '$1');
const s = served.map(strip).sort(), l = local.map(strip).sort();
const onlyServed = s.filter((n) => !l.includes(n)), onlyLocal = l.filter((n) => !s.includes(n));
console.log(JSON.stringify({ servedCount: served.length, localCount: local.length, servedNamesStripped: [...new Set(s)].length,
  sameNamesHashStripped: onlyServed.length === 0 && onlyLocal.length === 0 && s.length === l.length, onlyServed, onlyLocal,
  sameFullNames: served.filter((n) => local.includes(n)).length }));
const hits = Object.fromEntries(markers.map((m) => [m, []]));
for (const n of served) {
  const r = await fetch(`https://rorasocial.com/assets/${n}`, { headers: { 'user-agent': 'Rora-MainB5-Round4-W1-receipt/1' }, signal: AbortSignal.timeout(30000) });
  const t = await r.text(); for (const m of markers) if (t.includes(m)) hits[m].push(n);
}
console.log(JSON.stringify({ markersInServedAssets: hits }));
````

Diff against round 3's `w1-build-compare.mjs` (sha256 `216fd8ba6a56c3faca8111ecbb8771589551c49e5207b4b4eb2b7dc67ccdea8e`):

````diff
--- round3/w1-build-compare.mjs
+++ round4/w1-build-compare.mjs
@@ -1,4 +1,4 @@
-// MAIN-B5 round 3 W1 (read-only): compare the served asset graph (W1-assets.json) with R's local build
+// MAIN-B5 round 4 W1 (read-only; round 3 w1-build-compare.mjs, UA label changed): compare the served asset graph (W1-assets.json) with R's local build
 // (rora-frontend/dist/assets, built at R, never deployed) by chunk name with the content hash stripped, and look for
 // R-only client strings in the served bytes.   node w1-build-compare.mjs <W1-assets.json> <dist/assets dir> <marker>...
 import fs from 'node:fs';
@@ -13,7 +13,7 @@
   sameFullNames: served.filter((n) => local.includes(n)).length }));
 const hits = Object.fromEntries(markers.map((m) => [m, []]));
 for (const n of served) {
-  const r = await fetch(`https://rorasocial.com/assets/${n}`, { headers: { 'user-agent': 'Rora-MainB5-Round3-W1-receipt/1' }, signal: AbortSignal.timeout(30000) });
+  const r = await fetch(`https://rorasocial.com/assets/${n}`, { headers: { 'user-agent': 'Rora-MainB5-Round4-W1-receipt/1' }, signal: AbortSignal.timeout(30000) });
   const t = await r.text(); for (const m of markers) if (t.includes(m)) hits[m].push(n);
 }
 console.log(JSON.stringify({ markersInServedAssets: hits }));
````

### `w1-modal.mjs` (sha256 `83afea716e98b51921b4bdd5e8e8c98ac64f2c8b533fcb9f82000124272761d1`) (new this round)

````js
// MAIN-B5 round 4 W1 §4 modal checks (read-only, new this round): on both hosts, with no redirects, read index.html, follow
// its JS/CSS graph from the served bytes (as w1-assets.mjs does), and check:
//   - index.html identical on both hosts, and every graph asset byte-identical on both hosts;
//   - the served entry CSS carries the round-4 modal: .rora-service-dialog {background:#000; border:1px solid #FFFFFF; color:#fff},
//     .rora-service-icon {color:#d83a7b}, buttons black with a 1px white border and white text, focus ring #D83A7B;
//   - none of R's old modal colours in the modal's rules (.rora-service-layer/-dialog/-icon/-actions; the separate
//     access-denied page, .rora-service-access, keeps its colours by design, proposal §1 note);
//   - "rora-service-resume" and "rora-service-warning" nowhere in index.html or any served JS/CSS;
//   - none of the five fixture markers (tests/fixtures/verify-service-notice-release.mjs at R4) in any served asset: index.html,
//     the graph, and the unhashed public files (/fonts/rora-fonts.css, both association files, /_postponed_avatars/catalog.json).
//   node w1-modal.mjs <label> <out.json>      exit 0 = all PASS
import fs from 'node:fs';
import crypto from 'node:crypto';
const [label, outPath] = process.argv.slice(2);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5-Round4-W1-receipt/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
const hosts = ['https://rorasocial.com', 'https://app.rorasocial.com'];
const FIXTURE = ['MAIN-B5-R4-DEV-ONLY', '/__fixture__/service-notice', 'Development notice fixtures', 'Fixture uncertain', 'service-notice-controls'];
const GONE = ['rora-service-resume', 'rora-service-warning'];
const OLD = ['#19191f', '#393943', '#302b39', '#46414f', '#bcb8c9', '#d0cbd8', '#cab4ff'];
const PUBLIC = ['/fonts/rora-fonts.css', '/.well-known/apple-app-site-association', '/.well-known/assetlinks.json', '/_postponed_avatars/catalog.json'];
const checks = [];
const check = (name, ok, detail) => { checks.push({ name, result: ok ? 'PASS' : 'FAIL', ...detail }); };

const html = {};
for (const h of hosts) { const r = await get(h + '/'); html[h] = { status: r.status, sha256: sha(r.buf), text: r.buf.toString('utf8'), buf: r.buf }; }
check('index.html 200 and identical on both hosts', hosts.every((h) => html[h].status === 200) && html[hosts[0]].sha256 === html[hosts[1]].sha256,
  { sha256: Object.fromEntries(hosts.map((h) => [h, `${html[h].status} ${html[h].sha256}`])) });
const refs = (text) => [...new Set([...text.matchAll(/["'(`]\.?\.?\/?(?:assets\/)?([A-Za-z0-9_.-]+\.(?:js|css))["')`]/g)].map((m) => m[1]))];
const seed = [...new Set([...html[hosts[0]].text.matchAll(/\/assets\/([A-Za-z0-9_.-]+\.(?:js|css))/g)].map((m) => m[1]))];
const assets = new Map(); const queue = [...seed];
while (queue.length) {
  const name = queue.shift(); if (assets.has(name)) continue;
  const per = {};
  for (const h of hosts) per[h] = await get(`${h}/assets/${name}`);
  const a = per[hosts[0]], isAsset = a.status === 200 && /javascript|css/.test(a.type || '');
  assets.set(name, { isAsset, status: hosts.map((h) => per[h].status), sha: hosts.map((h) => sha(per[h].buf)), buf: a.buf });
  if (isAsset && name.endsWith('.js')) for (const n of refs(a.buf.toString('utf8'))) if (!assets.has(n) && /-[A-Za-z0-9_-]{6,}\.(js|css)$/.test(n)) queue.push(n);
}
const graph = [...assets].filter(([, v]) => v.isAsset);
const differing = graph.filter(([, v]) => v.status.some((s) => s !== 200) || v.sha[0] !== v.sha[1]).map(([n]) => n);
check('every graph asset 200 and byte-identical on both hosts', differing.length === 0, { assets: graph.length, js: graph.filter(([n]) => n.endsWith('.js')).length, css: graph.filter(([n]) => n.endsWith('.css')).length, differing });

const entryCss = seed.find((n) => /^index-.*\.css$/.test(n));
const css = assets.get(entryCss)?.buf.toString('utf8') || '';
const rules = (sel) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === sel)).map((m) => m[2]);
const has = (sel, decls) => { const r = rules(sel); return { rules: r.length, ok: r.length > 0 && decls.every((d) => r.some((b) => b.split(';').includes(d))) }; };
const dlg = has('.rora-service-dialog', ['background:#000', 'border:1px solid #FFFFFF', 'color:#fff']);
check('.rora-service-dialog has background:#000, border:1px solid #FFFFFF, color:#fff', dlg.ok, { entryCss, rules: dlg.rules, body: rules('.rora-service-dialog')[0] ?? null });
const icon = has('.rora-service-icon', ['color:#d83a7b']);
check('.rora-service-icon has color:#d83a7b', icon.ok, { rules: icon.rules, body: rules('.rora-service-icon')[0] ?? null });
const btn = has('.rora-service-actions button', ['background:#000', 'border:1px solid #FFFFFF', 'color:#fff']);
const focus = has('.rora-service-actions button:focus-visible', ['outline:2px solid #D83A7B']);
check('buttons black, 1px white border, white text; focus ring #D83A7B', btn.ok && focus.ok, { button: rules('.rora-service-actions button')[0] ?? null, focus: rules('.rora-service-actions button:focus-visible')[0] ?? null });
const modalRuleText = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\.rora-service-(layer|dialog|icon|actions)\b/.test(m[1])).map((m) => m[0]);
const oldHits = OLD.filter((c) => modalRuleText.some((t) => t.toLowerCase().includes(c)));
check('none of R\'s old modal colours in the modal rules', modalRuleText.length > 0 && oldHits.length === 0, { modalRules: modalRuleText.length, oldHits });

const goneHits = Object.fromEntries(GONE.map((g) => [g, []]));
for (const [n, v] of graph) for (const g of GONE) if (v.buf.includes(Buffer.from(g))) goneHits[g].push(n);
for (const h of hosts) for (const g of GONE) if (html[h].buf.includes(Buffer.from(g))) goneHits[g].push(`${h}/`);
check('rora-service-resume and rora-service-warning nowhere (index.html, every served JS and CSS)', GONE.every((g) => goneHits[g].length === 0), { hits: goneHits, cssResumeRules: rules('.rora-service-resume').length });

const pub = {};
for (const h of hosts) for (const p of PUBLIC) { const r = await get(h + p); pub[`${h}${p}`] = { status: r.status, buf: r.buf }; }
const fixtureHits = Object.fromEntries(FIXTURE.map((f) => [f, []]));
const scanned = [...graph.map(([n, v]) => [`assets/${n}`, v.buf]), ...hosts.map((h) => [`${h}/`, html[h].buf]), ...Object.entries(pub).map(([k, v]) => [k, v.buf])];
for (const [n, b] of scanned) for (const f of FIXTURE) if (b.includes(Buffer.from(f))) fixtureHits[f].push(n);
check('none of the five fixture markers in any served asset', FIXTURE.every((f) => fixtureHits[f].length === 0) && Object.values(pub).every((v) => v.status === 200),
  { scanned: scanned.length, publicFiles: Object.fromEntries(Object.entries(pub).map(([k, v]) => [k, v.status])), hits: fixtureHits });

const result = { label, at_utc: new Date().toISOString(), entry: seed.find((n) => /^index-.*\.js$/.test(n)), entryCss, checks,
  passed: checks.filter((c) => c.result === 'PASS').length, failed: checks.filter((c) => c.result !== 'PASS').length };
fs.writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n');
for (const c of checks) console.log(`${c.result}  ${c.name}`);
console.log(JSON.stringify({ label, at_utc: result.at_utc, entry: result.entry, entryCss, passed: result.passed, failed: result.failed }));
process.exitCode = result.failed ? 1 : 0;
````
