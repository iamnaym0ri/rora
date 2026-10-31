# Interim privacy disclosure `safety-checks-interim`: proposal for the owner's grant

- **Decision:** owner, 31 Oct 2026: the served Privacy Policy omits the Arachnid Shield check that has been live since release 1. Add the owner's exact text as section `safety-checks-interim`, without activating the updated policy (v2 / r6).
- **Status:** the server part is on `server/platform-sweep` (this commit): the notice is data in `shared/legal/catalog.json`. The client render is android's (one bound file). **Nothing is deployed, and nothing in production changed.**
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

## 5. The owner's grant, in one line

"Build the web-only tree `<commit>` (deployed web commit + `safety-checks-interim`) and deploy it to Vercel production; roll back to `<P0 deployment>`." The server prepares `<commit>` when android's render change is in.
