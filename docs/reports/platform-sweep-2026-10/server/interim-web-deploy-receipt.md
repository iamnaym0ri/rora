# Interim privacy notice: web-only release receipt

**Applied 2026-10-31, 06:43–06:53Z, by the server's direct (operator) session under the owner's one-time grant of 31 Oct.** Website only (Vercel project `rora`: rorasocial.com, app.rorasocial.com). Nothing on Railway, the API, environment variables, migrations or the database was touched. Nothing was pushed to `main` or `prod-pin`.

| | |
|---|---|
| Source | `server/privacy-interim-web` `e3fe4906d4b9d71002ff465d684efe61c64a40d8` (base R4 `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3`) |
| **New production deployment** | **`dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK`**, READY 06:49:51Z, `gitSource {github, 1120928789, server/privacy-interim-web, e3fe4906}`, aliased to rorasocial.com, app.rorasocial.com, www.rorasocial.com |
| **Rollback target** | **`dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`** (R4 `55a42b25`, created 2026-10-20 16:16:20Z). Instant rollback: Vercel → Deployments → this deployment → "Promote to Production" (not "Redeploy") |
| P0 | all pass |
| B (local build) | `npm ci` ok; `npm run build` ok (prebuild contracts 18/18, freeze 9526/9526; legal guard in buildStart passed; private-data-plane bundle assertion 0 forbidden findings); `CurrentPolicy.test.mjs` 4/4; explicit `assertLegalArtifactIntegrity({verifySources:true})` ok, 349 bindings |
| W1 | exactly one `POST /v13/deployments` (target production) |
| V | V1 notice check: catalogReached, sectionId, paragraph **true on both hosts** (before W1: sectionId/paragraph false, catalog reached). V2: both hosts `dpl_4Ac9eiFv…`, `gitSource.sha` e3fe4906. V3: `/privacy` contents read 01 Overview, **02 Safety checks on images and videos**, 03 Information We Collect on both hosts; the section opens with the full paragraph. No rollback was needed |
| API (unchanged) | `/health` ok on `662e3cf2` before and after; Railway active `724afc3a-8ad4-41ea-8872-2db45dbd4218` and variables fingerprint `95dea78fa37a0e97` identical at P0 (06:43Z) and after W1 (06:53Z) |

## 1. Sequence (UTC)

| Time | Step | Result |
|---|---|---|
| 06:43:15 | P0 `git fetch origin server/privacy-interim-web` | head `e3fe4906d4b9d71002ff465d684efe61c64a40d8` |
| 06:43:15 | P0 `git diff --stat 55a42b25 e3fe4906` | exactly 4 files: `rora-frontend/src/pages/legal/CurrentPolicy.jsx` (11 ±), `rora-frontend/src/pages/legal/CurrentPolicy.test.mjs` (+70), `shared/legal/catalog.json` (+17), `shared/legal/release.json` (1 line); 98 insertions, 2 deletions. Commits `2d6c7583` (fix(legal): render applicable interim policy notices) and `e3fe4906` |
| 06:43 | P0 `vercel inspect rorasocial.com` / `app.rorasocial.com` (scope joshua-nyamoris-projects) | both `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`, production, Ready |
| 06:44 | P0 Vercel API `/v13/deployments/dpl_5zYt…` | `gitSource.sha` `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3` (ref `server/main-batch5-r`), repoId 1120928789 → **rollback target** |
| 06:43:27 | P0 API `/health` (noted) | 200 ok, `deployedSha` `662e3cf2…`, 15 workers all ok; Railway active `724afc3a` (`prod-pin`, `662e3cf2`), 1 trigger, fingerprint `95dea78fa37a0e97` |
| 06:47:31–06:47:54 | B | all pass (§2) |
| 06:48:07 | B legal (explicit) | integrity ok, 349 bindings, `activationAllowed=false` |
| 06:48:2x | V-before (negative control) | both hosts: catalogReached true, sectionId false, paragraph false (entry `index-CtX2Don9.js`) |
| 06:48:45 | W1 | `dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK` created 06:48:47 → BUILDING 06:48:59 → READY 06:49:51 |
| 06:50 | V1, V2 | pass (§4) |
| 06:50:33–06:52:46 | V3 | pass (§4) |
| 06:53:11 | API after | unchanged |

## 2. B: local build check

Operator tree: a `git archive` export of `e3fe4906` (everything except `docs/`, plus the 31 bound `docs/` files; 276 MB) at `~/rora-interim-web/wt`, marked with its sha. Used instead of a full git worktree (2.6 GB, and this host's I/O pressure has dropped the owner's session before); the tree is byte-for-byte the commit. `backend-logic/node_modules` (for the prebuild contract test) is the existing install whose lockfile equals `e3fe4906`'s (`9e8bda31…`). `rora-frontend` was installed fresh with `npm ci` (lockfile `3576d77e…`).

| Command (in `rora-frontend`) | Result |
|---|---|
| `npm ci` | 287 packages, exit 0 |
| `npm run build` → prebuild `npm --prefix ../backend-logic run test:command-panel-phase2` | Command Panel isolation clean; operations contract 18/18; freeze 9526/9526 |
| → `vite build` (legal guard `assertLegalArtifactIntegrity` in buildStart) | 2836 modules, built in 13.21 s; the guard passed (it fails the build on any mismatch) |
| → postbuild `node scripts/assertPrivateDataPlaneBundle.mjs` (the R4 assertion) | "passed: 69 text assets, 8045906 bytes, 0 forbidden findings" |
| `node --test src/pages/legal/CurrentPolicy.test.mjs` | **4/4** |
| local `dist/` | the section id `safety-checks-interim` and the paragraph are in 1 JS asset each |

Nothing from the local build was committed or deployed; Vercel built from GitHub at the pinned commit.

## 3. W1

`w1-deploy.mjs` = round 3's (`953375b001dda3d96534531c26b0b941e6600b5f8c4138a3d5bcad78c529f985`, extracted verbatim from `docs/reports/main-batch5/server/evidence/release-application-round3.md` and hash-checked) with only the source/ref, the rollback ID, the log path (round 3's scratchpad no longer exists) and the header comment changed → `8e8f46f3b1a425afe0e2bd32cf738fdf5ac784452c3d38139c27c5c29eacb576` (diff in Appendix B). Line 2's comment ("vercel.json at R, unchanged since R3") was left as is to keep the diff minimal; at `e3fe4906` `rora-frontend/vercel.json` is unchanged since R4 and `git.deploymentEnabled` is `false`.

Its guard read the project before the POST: production target = `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`, account = the team, root `rora-frontend`, repo 1120928789. It recorded the request before sending, so it cannot run twice. **Exactly one** `POST /v13/deployments`:

```json
{ "name": "rora", "project": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0", "target": "production",
  "gitSource": { "type": "github", "repoId": 1120928789, "ref": "server/privacy-interim-web", "sha": "e3fe4906d4b9d71002ff465d684efe61c64a40d8" } }
```

## 4. V (passive)

**V1: `interim-notice-check.mjs`** (from `origin/server/platform-sweep`, sha256 `337d808e840868fc6fd3d97f2d9a6ccb45156d8a1dff59da6c371272e39f3877`, identical at `65d24288`; GET only; its paragraph constant is checked against `254dba5b…`):

| Host | privacy | entry | assets read | catalogReached | sectionId | paragraph |
|---|---|---|---|---|---|---|
| rorasocial.com, before W1 | 200 | `index-CtX2Don9.js` | 61 | true | false | false |
| app.rorasocial.com, before W1 | 200 | `index-CtX2Don9.js` | 61 | true | false | false |
| **rorasocial.com, after W1** | 200 | `index-usIQE5Ur.js` | 61 | **true** | **true** | **true** |
| **app.rorasocial.com, after W1** | 200 | `index-usIQE5Ur.js` | 61 | **true** | **true** | **true** |

**V2: `vercel inspect`** on both hosts (06:50:15Z): `dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK`, production, Ready; Vercel API: `gitSource {github, 1120928789, server/privacy-interim-web, e3fe4906d4b9d71002ff465d684efe61c64a40d8}` for both hosts.

**V3: `/privacy` rendered** (headless Chromium, Playwright 1.58.2, no sign-in): the policy reader shows one section at a time with an "On this page" contents list (13 sections). On both hosts the section headings in order are Overview, **Safety checks on images and videos**, Information We Collect, How We Use Information, How We Share Information (`safetyImmediatelyAfterOverview: true`). As with every section but the open one, the new section is hidden until opened (Overview is open on arrival; "Information We Collect" is hidden too). Opening contents entry 02 shows "SECTION 02 / 13", the heading and the 682-character paragraph (visible, both hosts). "Last updated 2026-09-05" is unchanged: an added notice, not a new version.

## 5. Rollback

Not needed. If required: promote `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` (Vercel instant rollback). The API needs nothing.

## Appendix A: logs

### B-build.txt (npm ci, npm run build, node --test; asset size lines included)

````text
### B 2026-10-31T06:47:31Z export of e3fe4906d4b9d71002ff465d684efe61c64a40d8, rora-frontend
$ npm ci
npm warn deprecated uuid@7.0.3: uuid@10 and below is no longer supported.  For ESM codebases, update to uuid@latest.  For CommonJS codebases, use uuid@11 (but be aware this version will likely be deprecated in 2028).

added 287 packages in 8s
npm ci exit=0

### 2026-10-31T06:47:39Z
$ npm run build   (prebuild: backend-logic test:command-panel-phase2; build: vite build with the legal guard in buildStart; postbuild: assertPrivateDataPlaneBundle.mjs)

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
dist/assets/shadow.preset.v1-Bob9MbbQ.js                 0.18 kB │ gzip:     0.17 kB
dist/assets/resource.image.v1-Q2PmlCpP.js                0.18 kB │ gzip:     0.17 kB
dist/assets/enum.select.v1-C1w8J452.js                   0.26 kB │ gzip:     0.20 kB
dist/assets/color.solid.v1-BgvPl-mx.js                   0.26 kB │ gzip:     0.20 kB
dist/assets/length.range.v1-_sH8hlWh.js                  0.26 kB │ gzip:     0.20 kB
dist/assets/number.range.v1-CYYHbW0n.js                  0.26 kB │ gzip:     0.20 kB
dist/assets/radius.range.v1-B0nzelrD.js                  0.26 kB │ gzip:     0.20 kB
dist/assets/boolean.toggle.v1-BYNPOm_X.js                0.26 kB │ gzip:     0.20 kB
dist/assets/color.palette.v1-BWJXaFHK.js                 0.26 kB │ gzip:     0.20 kB
dist/assets/enum.segmented.v1-IR7hzHFA.js                0.26 kB │ gzip:     0.20 kB
dist/assets/spacing.range.v1-Cm2poRCE.js                 0.26 kB │ gzip:     0.20 kB
dist/assets/seriesPreview-vNgzTJDG.js                    0.27 kB │ gzip:     0.22 kB
dist/assets/artistPreview-GMZISzgc.js                    0.27 kB │ gzip:     0.22 kB
dist/assets/composerPreview-BAunQD16.js                  0.27 kB │ gzip:     0.22 kB
dist/assets/homeRailPreview-CoL-LF9R.js                  0.28 kB │ gzip:     0.22 kB
dist/assets/workPlatePreview-B9Qyz0cY.js                 0.28 kB │ gzip:     0.22 kB
dist/assets/compositionPreview-C7CAfKQm.js               0.28 kB │ gzip:     0.22 kB
dist/assets/wallCanvasPreview-BNZL6WcQ.js                0.28 kB │ gzip:     0.22 kB
dist/assets/compositionSurfacePreview-DrkDSWMX.js        0.28 kB │ gzip:     0.22 kB
dist/assets/railSectionsPreview-AFmXC7zv.js              0.28 kB │ gzip:     0.22 kB
dist/assets/worksHeadingPreview-BmgYYdyQ.js              0.28 kB │ gzip:     0.23 kB
dist/assets/showcaseShellPreview-BFoy7Y9m.js             0.29 kB │ gzip:     0.22 kB
dist/assets/verseIdentityPreview-CooavedC.js             0.29 kB │ gzip:     0.23 kB
dist/assets/workDiscussionPreview-CctmQLyb.js            0.29 kB │ gzip:     0.23 kB
dist/assets/studioMaterialsPreview-z2cBcGLs.js           0.29 kB │ gzip:     0.23 kB
dist/assets/featuringHeadingPreview-DjYvW70j.js          0.29 kB │ gzip:     0.23 kB
dist/assets/workDetailStoryPreview-Bs-0SSnF.js           0.29 kB │ gzip:     0.23 kB
dist/assets/readerShellPreview-ljb-iYSK.js               0.30 kB │ gzip:     0.23 kB
dist/assets/floorPreview-DBDSH_NJ.js                     0.30 kB │ gzip:     0.23 kB
dist/assets/stagePreview-kuFx9GfA.js                     0.30 kB │ gzip:     0.23 kB
dist/assets/composerPreview-C76zw1Md.js                  0.30 kB │ gzip:     0.24 kB
dist/assets/compositionPreview-CiC-KnyL.js               0.30 kB │ gzip:     0.24 kB
dist/assets/verseShellPreview-DT5-F8eP.js                0.31 kB │ gzip:     0.24 kB
dist/assets/domainMastPreview-BGlPPKxy.js                0.31 kB │ gzip:     0.24 kB
dist/assets/channelNodePreview-D7iBF_F-.js               0.31 kB │ gzip:     0.24 kB
dist/assets/contextPanePreview-CxQSs2NU.js               0.31 kB │ gzip:     0.24 kB
dist/assets/profileOverlayPreview-DiAJPkBM.js            0.31 kB │ gzip:     0.24 kB
dist/assets/readerMastPreview-5hlXhxHL.js                0.39 kB │ gzip:     0.29 kB
dist/assets/readerTopicRailPreview-BRgOwAHa.js           0.39 kB │ gzip:     0.30 kB
dist/assets/readerDiscussionPreview-56VIg5Gr.js          0.39 kB │ gzip:     0.30 kB
dist/assets/readerCuratorPreview-CXVbiSqK.js             0.40 kB │ gzip:     0.30 kB
dist/assets/readerFeaturedPreview-CznA0l9t.js            0.40 kB │ gzip:     0.30 kB
dist/assets/readerWorksPreview-DxgxklsZ.js               0.41 kB │ gzip:     0.31 kB
dist/assets/readerIdentityPreview-DuEhR_Mk.js            0.50 kB │ gzip:     0.35 kB
dist/assets/rangeControls-DMwch8Tg.js                    0.69 kB │ gzip:     0.36 kB
dist/assets/readerCompositionPreview-Db5ea5su.js         0.78 kB │ gzip:     0.44 kB
dist/assets/enumControls-hyQv2J93.js                     0.98 kB │ gzip:     0.47 kB
dist/assets/colorControls-DmkuaRcl.js                    1.53 kB │ gzip:     0.83 kB
dist/assets/typographyControls-BqDME_3m.js               1.68 kB │ gzip:     0.87 kB
dist/assets/controlPrimitives-CWZi9BUY.js                3.15 kB │ gzip:     1.36 kB
dist/assets/showcasePreviewPrimitives-ChYajZFD.js        5.22 kB │ gzip:     1.77 kB
dist/assets/paint.surface.v1-AQngJRUq.js                 6.45 kB │ gzip:     2.65 kB
dist/assets/channelHubPreviewPrimitives-CYkK4Wxl.js      8.32 kB │ gzip:     2.51 kB
dist/assets/readerPreviewPrimitives-BdiJVViv.js         12.02 kB │ gzip:     3.55 kB
dist/assets/DraftPreviewRoute-4bDZPonX.js               15.30 kB │ gzip:     5.47 kB
dist/assets/DesignStudioRuntime-Dv7z4bW7.js            209.21 kB │ gzip:    59.59 kB
dist/assets/vendor-DZA-e4qj.js                         893.28 kB │ gzip:   250.68 kB
dist/assets/index-DV88oAHw.js                        4,431.66 kB │ gzip: 1,205.35 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 13.21s

> rora-frontend@0.0.0 postbuild
> node scripts/assertPrivateDataPlaneBundle.mjs

Private-data-plane bundle assertion passed: 69 text assets, 8045906 bytes, 0 forbidden findings.
npm run build exit=0

### 2026-10-31T06:47:54Z
$ node --test src/pages/legal/CurrentPolicy.test.mjs
✔ applicable notice follows Overview as one normal section for contents and anchor rendering (75.319804ms)
✔ absent notices and the Terms reader retain their original sections (8.187647ms)
✔ switching current privacy retires the interim notice without editing or activating a document (3.828075ms)
✔ multiple applicable notices preserve order; missing applicability is excluded (4.797268ms)
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 200.38618
node --test exit=0
````

### B-legal.txt

````text
### 2026-10-31T06:48:07Z (export of e3fe4906d4b9d71002ff465d684efe61c64a40d8)
$ assertLegalArtifactIntegrity({verifySources:true}) + binding count
{"bindings":349,"activationAllowed":false,"integrityOk":true,"err":null}
````

### V-before.txt

````text
### V-before 2026-10-31T06:48:17Z (production still dpl_5zYt…, R4)
$ node interim-notice-check.mjs
{
  "checkedAt": "2026-10-31T06:48:17.130Z",
  "paragraphSha256": "254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170",
  "hosts": {
    "rorasocial.com": {
      "privacyStatus": 200,
      "entry": "/assets/index-CtX2Don9.js",
      "assetsRead": 61,
      "catalogReached": true,
      "sectionId": false,
      "paragraph": false
    },
    "app.rorasocial.com": {
      "privacyStatus": 200,
      "entry": "/assets/index-CtX2Don9.js",
      "assetsRead": 61,
      "catalogReached": true,
      "sectionId": false,
      "paragraph": false
    }
  }
}
````

### W1-deploy.txt

````text
### W1 2026-10-31T06:48:45Z $ node w1-deploy.mjs (sha256 8e8f46f3b1a425af…)
{"at_utc":"2026-10-31T06:48:47.862Z","created":"dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK","url":"rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app"}
{"at_utc":"2026-10-31T06:48:48.491Z","id":"dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"INITIALIZING","url":"rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-privacy-interim-web-joshua-nyamoris-projects.vercel.app"],"source":"e3fe4906d4b9d71002ff465d684efe61c64a40d8","ref":"server/privacy-interim-web","target":"production"}
{"at_utc":"2026-10-31T06:48:59.048Z","id":"dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"BUILDING","url":"rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-privacy-interim-web-joshua-nyamoris-projects.vercel.app"],"source":"e3fe4906d4b9d71002ff465d684efe61c64a40d8","ref":"server/privacy-interim-web","target":"production"}
{"at_utc":"2026-10-31T06:49:51.945Z","id":"dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"READY","url":"rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app","aliases":["rorasocial.com","app.rorasocial.com","rora-iota.vercel.app","www.rorasocial.com","rora-joshua-nyamoris-projects.vercel.app","rora-git-server-privacy-interim-web-joshua-nyamoris-projects.vercel.app"],"source":"e3fe4906d4b9d71002ff465d684efe61c64a40d8","ref":"server/privacy-interim-web","target":"production"}
exit=0
````

### W1-request.json

````json
{
  "at_utc": "2026-10-31T06:48:46.020Z",
  "body": {
    "name": "rora",
    "project": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
    "target": "production",
    "gitSource": {
      "type": "github",
      "repoId": 1120928789,
      "ref": "server/privacy-interim-web",
      "sha": "e3fe4906d4b9d71002ff465d684efe61c64a40d8"
    }
  },
  "rollback": "dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN"
}
````

### W1-deployment.json (last poll)

````json
{
  "at_utc": "2026-10-31T06:49:51.945Z",
  "id": "dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK",
  "projectId": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
  "state": "READY",
  "url": "rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app",
  "aliases": [
    "rorasocial.com",
    "app.rorasocial.com",
    "rora-iota.vercel.app",
    "www.rorasocial.com",
    "rora-joshua-nyamoris-projects.vercel.app",
    "rora-git-server-privacy-interim-web-joshua-nyamoris-projects.vercel.app"
  ],
  "source": "e3fe4906d4b9d71002ff465d684efe61c64a40d8",
  "ref": "server/privacy-interim-web",
  "target": "production"
}
````

### V1-notice-check.txt

````text
### V1 2026-10-31T06:50:01Z (after W1)
$ node interim-notice-check.mjs
{
  "checkedAt": "2026-10-31T06:50:01.408Z",
  "paragraphSha256": "254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170",
  "hosts": {
    "rorasocial.com": {
      "privacyStatus": 200,
      "entry": "/assets/index-usIQE5Ur.js",
      "assetsRead": 61,
      "catalogReached": true,
      "sectionId": true,
      "paragraph": true
    },
    "app.rorasocial.com": {
      "privacyStatus": 200,
      "entry": "/assets/index-usIQE5Ur.js",
      "assetsRead": 61,
      "catalogReached": true,
      "sectionId": true,
      "paragraph": true
    }
  }
}
````

### V2-inspect.txt

````text
### V2 2026-10-31T06:50:15Z
$ vercel inspect rorasocial.com --scope joshua-nyamoris-projects
> Fetched deployment "rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [727ms]
    id		dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK
    target	production
    status	● Ready
    url		https://rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app
    created	Fri Oct 30 2026 23:48:47 GMT-0700 (Pacific Daylight Time) [1m ago]
$ vercel inspect app.rorasocial.com --scope joshua-nyamoris-projects
> Fetched deployment "rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [561ms]
    id		dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK
    target	production
    status	● Ready
    url		https://rora-i05c5v3jg-joshua-nyamoris-projects.vercel.app
    created	Fri Oct 30 2026 23:48:47 GMT-0700 (Pacific Daylight Time) [2m ago]
$ node vread.mjs (Vercel API /v13/deployments, gitSource)
{"http":200,"id":"dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK","target":"production","readyState":"READY","createdAt":"2026-10-31T06:48:47.679Z","gitSource":{"type":"github","repoId":1120928789,"ref":"server/privacy-interim-web","sha":"e3fe4906d4b9d71002ff465d684efe61c64a40d8"},"meta":{"githubCommitSha":"e3fe4906d4b9d71002ff465d684efe61c64a40d8","githubCommitRef":"server/privacy-interim-web"},"projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0"}
{"http":200,"id":"dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK","target":"production","readyState":"READY","createdAt":"2026-10-31T06:48:47.679Z","gitSource":{"type":"github","repoId":1120928789,"ref":"server/privacy-interim-web","sha":"e3fe4906d4b9d71002ff465d684efe61c64a40d8"},"meta":{"githubCommitSha":"e3fe4906d4b9d71002ff465d684efe61c64a40d8","githubCommitRef":"server/privacy-interim-web"},"projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0"}
{"http":200,"id":"dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK","target":"production","readyState":"READY","createdAt":"2026-10-31T06:48:47.679Z","gitSource":{"type":"github","repoId":1120928789,"ref":"server/privacy-interim-web","sha":"e3fe4906d4b9d71002ff465d684efe61c64a40d8"},"meta":{"githubCommitSha":"e3fe4906d4b9d71002ff465d684efe61c64a40d8","githubCommitRef":"server/privacy-interim-web"},"projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0"}
````

### V3-render.txt

````text
### V3 2026-10-31T06:50:33Z
$ node v3-render.mjs   (headless Chromium, GET /privacy, headings in order)
{
 "checkedAt": "2026-10-31T06:51:39.459Z",
 "results": {
  "rorasocial.com": {
   "http": 200,
   "h1": [
    "Privacy Policy"
   ],
   "firstH2s": [
    "Overview",
    "Safety checks on images and videos",
    "Information We Collect",
    "How We Use Information",
    "How We Share Information"
   ],
   "overviewIndex": 0,
   "safetyIndex": 1,
   "safetyImmediatelyAfterOverview": true,
   "paragraphVisible": false
  },
  "app.rorasocial.com": {
   "http": 200,
   "h1": [
    "Privacy Policy"
   ],
   "firstH2s": [
    "Overview",
    "Safety checks on images and videos",
    "Information We Collect",
    "How We Use Information",
    "How We Share Information"
   ],
   "overviewIndex": 0,
   "safetyIndex": 1,
   "safetyImmediatelyAfterOverview": true,
   "paragraphVisible": false
  }
 }
}
````

### V3-inspect.txt

````text
### V3 follow-up 2026-10-31T06:52:46Z
$ node v3-inspect.mjs
{
 "rorasocial.com": {
  "firstH2s": [
   {
    "text": "Overview",
    "id": "overview-title",
    "visible": true
   },
   {
    "text": "Safety checks on images and videos",
    "id": "safety-checks-interim-title",
    "visible": false
   },
   {
    "text": "Information We Collect",
    "id": "information-we-collect-title",
    "visible": false
   },
   {
    "text": "How We Use Information",
    "id": "how-we-use-information-title",
    "visible": false
   },
   {
    "text": "How We Share Information",
    "id": "how-we-share-information-title",
    "visible": false
   }
  ],
  "contentsEntries": [
   {
    "t": "01Overview",
    "href": null
   },
   {
    "t": "02Safety checks on images and videos",
    "href": null
   },
   {
    "t": "03Information We Collect",
    "href": null
   }
  ],
  "opened": "contents entry",
  "after": {
   "headingVisible": true,
   "paragraphVisible": true,
   "paragraphChars": 682
  }
 },
 "app.rorasocial.com": {
  "firstH2s": [
   {
    "text": "Overview",
    "id": "overview-title",
    "visible": true
   },
   {
    "text": "Safety checks on images and videos",
    "id": "safety-checks-interim-title",
    "visible": false
   },
   {
    "text": "Information We Collect",
    "id": "information-we-collect-title",
    "visible": false
   },
   {
    "text": "How We Use Information",
    "id": "how-we-use-information-title",
    "visible": false
   },
   {
    "text": "How We Share Information",
    "id": "how-we-share-information-title",
    "visible": false
   }
  ],
  "contentsEntries": [
   {
    "t": "01Overview",
    "href": null
   },
   {
    "t": "02Safety checks on images and videos",
    "href": null
   },
   {
    "t": "03Information We Collect",
    "href": null
   }
  ],
  "opened": "contents entry",
  "after": {
   "headingVisible": true,
   "paragraphVisible": true,
   "paragraphChars": 682
  }
 }
}
````

### API-after.txt

````text
### API after W1 2026-10-31T06:53:11Z
{"http":200,"status":"ok","deployedSha":"662e3cf2f48468b657189c424bf9c95a12ab5f41","workers":15,"notOk":[]}
{"triggers":1,"active":["724afc3a-8ad4-41ea-8872-2db45dbd4218:SUCCESS:662e3cf2"],"fp":"95dea78fa37a0e97"}
````

## Appendix B: tools

### diff -u round3/w1-deploy.mjs w1/w1-deploy.mjs

````diff
--- round3/w1-deploy.mjs	2026-10-30 23:46:41.868203148 -0700
+++ w1/w1-deploy.mjs	2026-10-30 23:48:38.547648296 -0700
@@ -1,10 +1,10 @@
-// MAIN-B5 round 3 W1 (owner grant 2026-10-20; round 2b w1-deploy.mjs with source, rollback and paths changed): one deliberate production deployment of R's exact rora-frontend source to
+// PLATFORM-SWEEP interim privacy web W1 (owner grant 2026-10-31; round 3 w1-deploy.mjs with source, ref, rollback and log path changed): one deliberate production deployment of e3fe4906's exact rora-frontend source to
 // Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R, unchanged since R3). Same method
 // as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
 import fs from 'node:fs';
-const out = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5-round3/logs/';
-const source = '1805fe28588588fc8b744c73ba0c0ca0f8d701da', ref = 'server/main-batch5-r';
-const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W';
+const out = '/home/iamnaym0ri/rora-interim-web/w1/logs/';
+const source = 'e3fe4906d4b9d71002ff465d684efe61c64a40d8', ref = 'server/privacy-interim-web';
+const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN';
 if (fs.existsSync(out + 'W1-request.json')) throw new Error('Deployment attempt already recorded; inspect actual state before any further action');
 const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
 const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
````

### w1-deploy.mjs (sha256 8e8f46f3…)

````js
// PLATFORM-SWEEP interim privacy web W1 (owner grant 2026-10-31; round 3 w1-deploy.mjs with source, ref, rollback and log path changed): one deliberate production deployment of e3fe4906's exact rora-frontend source to
// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R, unchanged since R3). Same method
// as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
import fs from 'node:fs';
const out = '/home/iamnaym0ri/rora-interim-web/w1/logs/';
const source = 'e3fe4906d4b9d71002ff465d684efe61c64a40d8', ref = 'server/privacy-interim-web';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN';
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

### vread.mjs (read-only Vercel deployment facts)

````js
// Read-only Vercel deployment facts (never prints the token).
import fs from "node:fs";
const TOKEN = JSON.parse(fs.readFileSync("/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json", "utf8")).token;
const TEAM = "team_oBTjV6MZEopkqZ9Bl3BlwVtJ";
const get = async (p) => { const r = await fetch(`https://api.vercel.com${p}${p.includes("?") ? "&" : "?"}teamId=${TEAM}`, { headers: { authorization: `Bearer ${TOKEN}` }, signal: AbortSignal.timeout(30000) }); return { status: r.status, body: await r.json() }; };
for (const id of process.argv.slice(2)) {
  const { status, body: d } = await get(`/v13/deployments/${encodeURIComponent(id)}`);
  console.log(JSON.stringify({ http: status, id: d.id, target: d.target, readyState: d.readyState, createdAt: d.createdAt && new Date(d.createdAt).toISOString(),
    gitSource: d.gitSource && { type: d.gitSource.type, repoId: d.gitSource.repoId, ref: d.gitSource.ref, sha: d.gitSource.sha },
    meta: d.meta && { githubCommitSha: d.meta.githubCommitSha, githubCommitRef: d.meta.githubCommitRef }, projectId: d.projectId, error: d.error?.code }));
}
````

### v3-render.mjs

````js
// V3 (passive): render /privacy on each host in headless Chromium and read the section headings in order.
// No sign-in, no cookies, GET navigation only. Writes a screenshot of the region around the new section.
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-interim-web/wt/rora-frontend/package.json");
const { chromium } = require("@playwright/test");
const TITLE = "Safety checks on images and videos";
const browser = await chromium.launch();
const results = {};
for (const host of ["rorasocial.com", "app.rorasocial.com"]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const resp = await page.goto(`https://${host}/privacy`, { waitUntil: "networkidle", timeout: 60000 });
  await page.getByRole("heading", { name: TITLE }).first().waitFor({ timeout: 30000 }).catch(() => {});
  const headings = await page.$$eval("h1, h2, h3", (els) => els.map((e) => ({ tag: e.tagName, text: e.textContent.trim().replace(/\s+/g, " ") })).filter((h) => h.text));
  const h2 = headings.filter((h) => h.tag === "H2").map((h) => h.text);
  const iOverview = h2.findIndex((t) => /^(\d+\.\s*)?Overview$/i.test(t));
  const iSafety = h2.findIndex((t) => t.includes(TITLE));
  const bodyText = await page.locator("body").innerText();
  const paragraphVisible = bodyText.includes("To protect children and our community, every image and video uploaded to Rora is checked before it is stored");
  const sec = page.getByRole("heading", { name: TITLE }).first();
  if (await sec.count()) { await sec.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await page.screenshot({ path: `/home/iamnaym0ri/rora-interim-web/v3/privacy-${host}.png` }); }
  results[host] = { http: resp?.status(), h1: headings.filter((h) => h.tag === "H1").map((h) => h.text), firstH2s: h2.slice(0, 5), overviewIndex: iOverview, safetyIndex: iSafety,
    safetyImmediatelyAfterOverview: iOverview >= 0 && iSafety === iOverview + 1, paragraphVisible };
  await page.close();
}
await browser.close();
console.log(JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 1));
````

### v3-inspect.mjs

````js
// V3 follow-up (passive): visibility of every section heading, the contents list order, and the new section when opened.
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-interim-web/wt/rora-frontend/package.json");
const { chromium } = require("@playwright/test");
const TITLE = "Safety checks on images and videos";
const START = "To protect children and our community";
const browser = await chromium.launch();
const out = {};
for (const host of ["rorasocial.com", "app.rorasocial.com"]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`https://${host}/privacy`, { waitUntil: "networkidle", timeout: 60000 });
  await page.locator("#safety-checks-interim-title").waitFor({ state: "attached", timeout: 30000 });
  const h2s = await page.$$eval("h2", (els) => els.slice(0, 5).map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return { text: e.textContent.trim(), id: e.id, visible: r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" }; }));
  const links = await page.$$eval("a[href*='#'], button", (els) => els.map((e) => ({ t: e.textContent.trim().replace(/\s+/g, " "), href: e.getAttribute("href") }))
    .filter((x) => /Overview|Safety checks|Information We Collect/.test(x.t)).slice(0, 6));
  await page.screenshot({ path: `/home/iamnaym0ri/rora-interim-web/v3/privacy-${host}-landing.png` });
  // Open the new section the way a reader would: its contents entry if present, else the anchor.
  const entry = page.getByRole("link", { name: TITLE }).or(page.getByRole("button", { name: TITLE })).first();
  let opened = "none";
  if (await entry.count()) { await entry.click(); opened = "contents entry"; } else { await page.goto(`https://${host}/privacy#safety-checks-interim`, { waitUntil: "networkidle" }); opened = "anchor"; }
  await page.waitForTimeout(800);
  const after = await page.evaluate((START) => { const h = document.getElementById("safety-checks-interim-title"); const r = h?.getBoundingClientRect();
    const p = [...document.querySelectorAll("p")].find((n) => n.textContent.includes(START)); const pr = p?.getBoundingClientRect();
    return { headingVisible: !!r && r.height > 0, paragraphVisible: !!pr && pr.height > 0, paragraphChars: p?.textContent.length ?? 0 }; }, START);
  await page.screenshot({ path: `/home/iamnaym0ri/rora-interim-web/v3/privacy-${host}-section.png` });
  out[host] = { firstH2s: h2s, contentsEntries: links, opened, after };
  await page.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
````
