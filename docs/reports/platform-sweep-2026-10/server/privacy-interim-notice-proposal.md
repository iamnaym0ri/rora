# Interim privacy disclosure `safety-checks-interim`: proposal for the owner's grant

- **Decision:** owner, 31 Oct 2026: the served Privacy Policy omits the Arachnid Shield check that has been live since release 1. Add the owner's exact text as section `safety-checks-interim`, without activating the updated policy (v2 / r6).
- **Status:** ready for the owner's grant. The guarded branch `server/privacy-interim-web` `e3fe4906` holds the live website commit R4, android's renderer `c37dee83` and this notice (§5). Its legal integrity and renderer test pass; the web build itself is grant step B. **Nothing is deployed, and nothing in production changed.**
- **Answer to "can it ship before release 2":** **yes, as a web-only release** with its own owner grant (§4). The phone apps show it only from their next build.

## 1. The text (verbatim)

Section id: `safety-checks-interim`. Proposed heading: **"Safety checks on images and videos"**. The owner gave the body and the id; the heading is mine, and changing it changes no hash.

> To protect children and our community, every image and video uploaded to Rora is checked before it is stored against lists of known child sexual abuse material, using Arachnid Shield, a service of the Canadian Centre for Child Protection. Uploaded images are also screened for nudity using Google Cloud Vision. If an upload matches known child sexual abuse material, we block it, keep a sealed copy as the law requires, suspend the account, and report it to the National Center for Missing & Exploited Children (NCMEC). Nobody at Rora opens or views the material. These checks are already in place. An updated Privacy Policy describing them in full will follow, with advance notice.

The sha256 of the paragraph (UTF-8) is `254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170`. It is stored with the notice, so a build or a page can be checked against it.

## 2. Fact check (promise only what the code does)

| Claim | Code | Holds? |
|---|---|---|
| Every image and video is checked before it is stored, against known CSAM, with Arachnid Shield | The L1 stage on every upload path (`shared/stagedMediaUpload.js`, the Channel Hub attachment service, operator uploads; inventory in `child-safety-l1.md` §1 and §12.1). Live since release 1 (`release-1-deploy-verification.md`) | Yes |
| Uploaded images are also screened for nudity with Google Cloud Vision | L2: `moderationHooks` → `asyncMediaReview` → the embed worker's `safety_providers.py`, for images in posts, comments and messages | Yes. The text doesn't say "every". The per-surface list is the D8 item (PS-SAFE-API-010/011) |
| On a match: block, keep a sealed copy as the law requires, suspend, report to NCMEC | `matchHandling.js`; migration 01 (kept at least one year); the quarantine; `reporters/manualCyberTipline.js` | Yes. Today the owner files the report by hand |
| Nobody at Rora opens or views the material | The API can't read the evidence table. The facts-only opener (`evidenceSeal.js` `openEvidenceFacts`) decrypts the facts, never the image. The runbook (`child-safety-l1.md` §8) forbids opening it | Yes, as a statement of practice. The holder of the offline private key could technically decrypt it |
| These checks are already in place | Release 1 is deploy-verified | Yes |

**For the full policy** (the D8 list, not this notice):
- From release 2 (CS-1), the images Rora derives from an upload are sent to both checks too: PDF pages and images, audio artwork, and video covers.
- The CS-6 verdict cache keeps a short-lived fingerprint (recorded in `phase3-round3.md` §7.4).

## 3. The smallest safe method: an added notice, not a new version

**Why not edit the document:** legal documents are content-addressed. The id carries a sha prefix, acceptances reference that id, and the database selects the current pair. Changing the served text would create a new version, which means the activation and notice flow that the owner said not to start.

**What this commit does** (server):
- `shared/legal/catalog.json` gains a top-level `interimNotices` entry, `safety-checks-interim`. It holds:
  - `kind: "privacy"`;
  - `appliesTo: ["privacy:2026-09-05:067c5d437baa43d7"]`, the currently served privacy document;
  - the heading, the paragraph and its sha256;
  - `acceptance: "none"`.
- **Unchanged:** `documents`, `current` and `upcoming`; the document hashes in `release.json`; the database; `activationAllowed=false`.
- Because the notice applies only while a listed document is current, it **retires itself** when the updated policy becomes current.
- `catalog.json` is not a bound source. `checkLegalRelease` shows the 4 inherited issues plus android's client bytes, as before. The legal tests pass: `legalRelease`, `appVersionGate` and `riskPolicyRelease` 21/21, and `legalArtifactGuard` 2/2.
- `GET /rora/main/legal/catalog` returns the new field at the next backend deploy; nothing reads it yet.

**What android adds** (the one client piece):
- `rora-frontend/src/pages/legal/CurrentPolicy.jsx` renders each notice whose `kind` is the page's kind and whose `appliesTo` contains `doc.id`. It renders as one more section `{ id, title, paragraphs }`, so the contents list and the `#safety-checks-interim` anchor work like any section.
- **Placement:** I suggest right after "Overview" so readers see it early. It's android's design call, or the owner's.
- `CurrentPolicy.jsx` is a bound file. Its new hash goes in android's binding request, and the server refreshes the binding at the fold.
- Android should also check any other place that shows the current privacy text. `LegalHistory` shows past versions and doesn't need the notice.

## 4. Can it ship before release 2? Yes, as a web-only release

**Why web only works:**
- The website's privacy page comes from the Vercel build, which **bundles** `shared/legal/catalog.json` at build time (`currentLegal.js`). It doesn't ask the API for the current document.
- So the API isn't needed. The backend picks the field up at release 2, harmlessly.

**The grant steps:**
- **P0.** Re-read, read-only, the current Vercel production deployment and its source commit. That deployment is the rollback target.
- **1. Build source.** That commit plus exactly two changes:
  - this commit's `catalog.json` hunk;
  - android's `CurrentPolicy.jsx` change, with its `release.json` binding refreshed. The web build's `buildStart` runs `assertLegalArtifactIntegrity` with source verification, so a stale binding fails the build, which is correct.

  The server assembles it on a guarded branch (for example `server/privacy-interim-web`) once android's change exists, and it doesn't touch `main`.
- **2. Deploy.** The owner runs a deliberate Vercel production deploy of that tree. No agent deploys.
- **3. Verify** (passive HTTP): the privacy page's bundle contains `safety-checks-interim` and the paragraph (sha `254dba5b…`). The API's `/health` is unchanged.
- **4. Rollback:** Vercel instant rollback to the P0 deployment.

**Phones:** the Android and iPhone apps bundle the web client, so they show the notice from their next build (the release 2 builds). Until then, the phones' privacy page has no notice; the website has it.

**Release 2:** its R carries the same catalog field and android's change, so the two releases don't conflict.

## 5. The prepared web-only release (assembled 31 Oct, not built; `phase3-round3.md` §11.1)

- **Live website** (read-only at preparation):
  - Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` on `rorasocial.com` and `app.rorasocial.com`;
  - `gitSource.sha` = R4 `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3` (ref `server/main-batch5-r`), read from the Vercel API. This is the rollback target.
- **Branch `server/privacy-interim-web`**, head **`e3fe4906d4b9d71002ff465d684efe61c64a40d8`**:
  - R4 → `2d6c7583`: android's `c37dee83`, renderer and test only, patch-identical;
  - → `e3fe4906`: the `2739820c` catalog (exactly R4's catalog plus `interimNotices`) and the one binding `CurrentPolicy.jsx` `1b026e10…` → `ef4d35b2…`, which equals android's required hash.
  - 4 files differ from R4. The deploy guard (`git.deploymentEnabled:false`) is kept. R4's workflows run only on main pushes and pull requests, so the push started nothing, and no Vercel deployment appeared.
- **Checked on the branch tree:**
  - the build's own legal guard `assertLegalArtifactIntegrity()` passes (349 bindings; `activationAllowed=false`);
  - `checkLegalRelease` shows only the 4 inherited issues;
  - android's renderer test passes 4/4 against the branch's real catalog;
  - the notice applies to the served privacy id; its sha256 is `254dba5b…`; documents, current and upcoming are identical to R4.
- **Not built in the relay turn:** `check_go client-build-check` is refused in `server-fix-continue`. The build is grant step B below.
- **Passive baseline** (`evidence/interim-web/interim-notice-check.mjs`): both hosts serve no notice today, and the positive control (the served privacy id) is found, so the check does read the bundled catalog.

## 6. The owner's grant steps

- **P0 (read-only):**
  - `vercel inspect rorasocial.com` and `app.rorasocial.com` (scope `joshua-nyamoris-projects`) both read `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`, and the API `gitSource.sha` is R4. Record it as the rollback target;
  - `git fetch origin server/privacy-interim-web`: the head is `e3fe4906…`, and `git diff --stat 55a42b25 e3fe4906` lists the 4 files;
  - the API `/health` is noted. Nothing on Railway changes.
- **B (local build check, operator worktree at `e3fe4906`, in `rora-frontend`):**
  - `npm ci` and `npm run build`. `buildStart` runs the legal integrity guard, and it must pass;
  - the private-data-plane bundle assertion, as in R4;
  - `node --test src/pages/legal/CurrentPolicy.test.mjs` (4/4).
- **W1:** one Vercel `POST /v13/deployments` with `target: production` and `gitSource {github, repoId 1120928789, ref server/privacy-interim-web, sha e3fe4906d4b9d71002ff465d684efe61c64a40d8}`. This is round 3's `w1-deploy.mjs` with only the source and the rollback id changed. No Railway or API change.
- **V (passive):**
  - `node docs/reports/platform-sweep-2026-10/server/evidence/interim-web/interim-notice-check.mjs` reports, on both hosts, `catalogReached`, `sectionId` and `paragraph` all true;
  - `vercel inspect` on both hosts reads the new deployment, with `gitSource.sha` `e3fe4906`;
  - `/privacy` shows "Safety checks on images and videos" after Overview.
- **Rollback:** promote `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` again (Vercel instant rollback). Nothing else needs undoing.
- **Phones:** the notice reaches them with the release 2 builds. Release 2's R carries the same catalog field and android's same renderer bytes, so it supersedes this deployment.

## 7. The owner's grant, in one line

"Deploy `server/privacy-interim-web` `e3fe4906` to Vercel production (steps §6); roll back to `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`."
