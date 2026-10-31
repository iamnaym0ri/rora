# Legal v2 notice: publication receipt (owner grant Part 2, 31 Oct 2026)

**Applied 2026-10-31, 15:43–15:50Z, by the server's direct (operator) session.** The website was deployed once and the notice email was sent once. Nothing on Railway, the API, environment variables or the database was written (the address list was read, as allowed). Nothing was pushed to `main`, `prod-pin` or `server/platform-sweep`.

| | |
|---|---|
| **Notice published (website)** | **2026-10-31T15:47:40Z**: production deployment `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM` READY and aliased to rorasocial.com, app.rorasocial.com and www.rorasocial.com; verified live on both hosts at 15:48:30Z |
| **Notice sent (email)** | 2026-10-31T15:48:41.389Z (first) to **2026-10-31T15:49:18.596Z (last)**: attempted **43**, sent **43**, failed **0** |
| **Start of the 30-day clock** | **2026-10-31T15:49:18Z**, when the notice had been both published and emailed to every account address. Effective date 2026-12-02 is 31 days later |
| Source | `server/legal-v2-notice-web` `4731119aa62557c7877c88288c337040789803ab` (coordinator-reviewed after Part 1b) |
| Documents | `privacy:2026-10-31.r9:9540fa379d3d13ba` (sha256 `9540fa379d3d13ba430544e5d46c7b8a8b9435596ae044f4b81399cf160b7991`), `terms:2026-10-31.r9:55c1b023719c72cc` (sha256 `55c1b023719c72cc48b66c4f732b8864122568460f85055a71325142a0ad8ab5`) |
| **Rollback target** | `dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK` (`e3fe4906`, the interim notice; promote, not redeploy). Not needed |
| API (unchanged) | `/health` ok on `662e3cf2`, 15 workers ok; Railway `724afc3a`, variables fingerprint `95dea78fa37a0e97`, 1 trigger (as before) |

## 1. Sequence (UTC)

| Time | Step | Result |
|---|---|---|
| 15:43:49 | P0 | `origin/server/legal-v2-notice-web` = `4731119a`; `vercel inspect` rorasocial.com and app.rorasocial.com = `dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK` (gitSource `e3fe4906`, `server/privacy-interim-web`) |
| 15:44–15:46 | E preconditions (read-only) | `sendTransactionalEmail` (R `662e3cf2`) sends through Resend with `RESEND_API_KEY` / `EMAIL_FROM_ADDRESS`, gated by `system_settings.email_sender_mode` = `resend`; the from-address is on `@rorasocial.com`; addresses are stored sealed (`RORA_PROTECTED_FIELDS=sealed`); the local data keys equal production's (keyed fingerprints); 43 accounts, 43 with a sealed address |
| 15:46:11 | E dry run (no sends) | 43 accounts, 43 valid unique addresses, 0 undecryptable, 0 shared; message hashes verified |
| 15:46:2x | V-before (negative control) | both hosts: v2 ids, new summary, "• " text absent; old summary present |
| 15:46:55 | **W1** | `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM` created 15:46:58 → BUILDING 15:47:08 → **READY 15:47:40** |
| 15:48:0x | V1, V2 | pass (§3) |
| 15:48:11–15:48:30 | V3 | pass (§3) |
| 15:48:38 | **E** | sending started; 43/43 sent by 15:49:18.596; no provider error |
| 15:49:34 | API after | unchanged |

## 2. W1

`w1-deploy.mjs` = the interim release's (`8e8f46f3b1a425afe0e2bd32cf738fdf5ac784452c3d38139c27c5c29eacb576`) with only the source/ref, the rollback id, the log path (the interim log folder holds that run's request record, which the script refuses to overwrite) and the header comment changed → `01fc31036defd1be894ec9a1c3542ecc3ad057a40d7de9b7a88d182968bf5070` (diff in Appendix B). Its guard required production to still be `dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK`, the team account, root `rora-frontend` and repo 1120928789, and recorded the request before sending it. **Exactly one** `POST /v13/deployments`: target production, `gitSource {github, repoId 1120928789, ref server/legal-v2-notice-web, sha 4731119aa62557c7877c88288c337040789803ab}`. `vercel.json` `git.deploymentEnabled` stays `false` in all three projects.

## 3. V (passive, both hosts)

**V1: served bundle** (`v2-bundle-check.mjs`, GET only, 61 assets each, entry `index-BD7s5rYq.js`):

| Host | privacy id | terms id | new summary | "• " list text | old summary | Part 1 ids | interim section |
|---|---|---|---|---|---|---|---|
| rorasocial.com, before | false | false | false | false | true | false | true |
| app.rorasocial.com, before | false | false | false | false | true | false | true |
| **rorasocial.com, after** | **true** | **true** | **true** | **true** | **false** | false | true |
| **app.rorasocial.com, after** | **true** | **true** | **true** | **true** | **false** | false | true |

The date is not in the bundle by design: the readers take it from `/rora/main/legal/catalog`, i.e. the database record, which this grant does not touch (live: `upcoming` r5 / r6, `effectiveDate` null).

**V2: `vercel inspect`** on both hosts: `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`, production, Ready; Vercel API `gitSource.sha` `4731119aa62557c7877c88288c337040789803ab`, ref `server/legal-v2-notice-web`.

**V3: rendered** (headless Chromium as an ordinary visitor, no interception; `pass: true`):
- `/privacy`: "An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send. Read the updated Privacy Policy (last updated 2026-10-31). Read the changes. This version stays in effect until then.", the link going to `privacy:2026-10-31.r9:9540fa379d3d13ba`. `/terms`: the same with "Terms of Service" and `terms:2026-10-31.r9:55c1b023719c72cc`.
- `/legal/upcoming`: "What is changing" equals the owner's three paragraphs exactly; both documents linked.
- The two readers: 20/20 and 25/25 sections, titles and ids matching, every paragraph present, headed "Version 2026-10-31.r9. Not in effect. …".

## 4. E: the notice email

- **Route:** Rora's existing transactional mail route, `sendTransactionalEmail()` of the live API commit R `662e3cf2` (the precedent is `backend-logic/scripts/sendUsernameReopenInvites.js`): Resend, from the platform `EMAIL_FROM_ADDRESS` (`@rorasocial.com`), gated by the live `system_settings.email_sender_mode` (`resend`). Plain text, no HTML, purpose `legal_v2_notice`.
- **Credentials:** `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS` and `RORA_PROTECTED_FIELDS` were read from the Railway API service into the sending process only. No value was printed, logged or written, and no variable was changed.
- **List:** every `public.rora` account (43), read in one `REPEATABLE READ READ ONLY` transaction (rolled back). Sealed addresses were opened in memory with R's `resolveEmail`, with keys identical to production's. All 43 resolved to valid, unique addresses.
- **Sending:** one email per address, in account-id order, about 1.5 per second (650 ms apart), stopping at the first provider error. An account-id ledger (no addresses; kept off the repository) makes a rerun skip anyone already attempted.
- **Counts:** attempted **43**, sent **43**, failed **0**; no provider error. First 15:48:41.389Z, last 15:49:18.596Z.
- **Message:** subject sha256 `7d9a0bbe4b02ada51344b6915b0704e183933ff06356c472afe6490e3c2a511f`, body sha256 `b71a929120703398013e8282c3c04c4a399ddd6eb7eafc0fd67523036765a803` (text as granted, below). Both hashes are checked by the sender before it starts.
- **No other email** was sent.

Subject: `Updates to Rora's Privacy Policy and Terms (effective 2 December 2026)`

````text
Hi,

We're updating Rora's Privacy Policy and Terms of Service. The new versions take effect on 2 December 2026.

Both are rewritten to describe how Rora works today. The main changes:
- how uploads are checked for child safety (matching against known abuse material, nudity screening, and checks of PDFs, audio artwork and video covers);
- how reported conversations are preserved for child-safety review;
- the protections for accounts aged 16 and 17, including optional parent links;
- the countries where Rora is available;
- how deleting your account works;
- for users in the United States, a new limit on Rora's liability for ordinary contract and negligence claims (the greater of US$100 or what you paid Rora in the previous 12 months), with exceptions. It doesn't apply outside the United States. Please read "Service responsibility and liability" in the Terms.

You can read both documents now at https://rorasocial.com/legal/upcoming

The current versions apply until 2 December 2026. If you don't agree with the new terms, you can delete your account at any time in Settings.

Questions? Write to rora-contact@rorasocial.com.

— Rora
````

## 5. For the next step (not done; outside this grant)

- **The database notice record is untouched.** `legal_upcoming_notice` still names r5 / r6 with null `published_at`, `notified_at` and `effective_date`, so the website keeps showing the dateless sentence. To show "take effect on 2026-12-02" and to let `checkLegalActivationDue` see a recorded notice, it needs the v2 ids, `published_at` 2026-10-31T15:47:40Z, `notified_at` 2026-10-31T15:49:18Z and `effective_date` 2026-12-02. The API must also carry a catalog containing v2, since it passes on only ids its own catalog holds.
- **Activation on 2026-12-02** still requires `release.json`'s requirements (including `reviewedFinalDocuments`, re-earned for v2) and `activationAllowed`.

## Appendix A: logs

### W1-deploy.txt

````text
### W1 2026-10-31T15:46:55Z $ node w1-deploy.mjs (sha256 01fc31036defd1be…)
{"at_utc":"2026-10-31T15:46:58.017Z","created":"dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM","url":"rora-jl8uqqk8b-joshua-nyamoris-projects.vercel.app"}
{"at_utc":"2026-10-31T15:46:58.405Z","id":"dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"INITIALIZING","url":"rora-jl8uqqk8b-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-legal-v2-notice-web-joshua-nyamoris-projects.vercel.app"],"source":"4731119aa62557c7877c88288c337040789803ab","ref":"server/legal-v2-notice-web","target":"production"}
{"at_utc":"2026-10-31T15:47:08.936Z","id":"dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"BUILDING","url":"rora-jl8uqqk8b-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-legal-v2-notice-web-joshua-nyamoris-projects.vercel.app"],"source":"4731119aa62557c7877c88288c337040789803ab","ref":"server/legal-v2-notice-web","target":"production"}
{"at_utc":"2026-10-31T15:47:40.808Z","id":"dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"READY","url":"rora-jl8uqqk8b-joshua-nyamoris-projects.vercel.app","aliases":["rorasocial.com","app.rorasocial.com","rora-iota.vercel.app","www.rorasocial.com","rora-joshua-nyamoris-projects.vercel.app","rora-git-server-legal-v2-notice-web-joshua-nyamoris-projects.vercel.app"],"source":"4731119aa62557c7877c88288c337040789803ab","ref":"server/legal-v2-notice-web","target":"production"}
exit=0
````

### W1-request.json (written before the POST)

````json
{
  "at_utc": "2026-10-31T15:46:55.717Z",
  "body": {
    "name": "rora",
    "project": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
    "target": "production",
    "gitSource": {
      "type": "github",
      "repoId": 1120928789,
      "ref": "server/legal-v2-notice-web",
      "sha": "4731119aa62557c7877c88288c337040789803ab"
    }
  },
  "rollback": "dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK"
}
````

### V-before.txt

````text
### V-before 2026-10-31T15:46:38Z (production still dpl_4Ac9eiFv…)
{
 "checkedAt": "2026-10-31T15:46:38.637Z",
 "hosts": {
  "rorasocial.com": {
   "privacyStatus": 200,
   "entry": "/assets/index-usIQE5Ur.js",
   "assetsRead": 61,
   "privacyId": false,
   "termsId": false,
   "newSummary": false,
   "bulletText": false,
   "oldSummary": true,
   "part1Ids": false,
   "interimNotice": true
  },
  "app.rorasocial.com": {
   "privacyStatus": 200,
   "entry": "/assets/index-usIQE5Ur.js",
   "assetsRead": 61,
   "privacyId": false,
   "termsId": false,
   "newSummary": false,
   "bulletText": false,
   "oldSummary": true,
   "part1Ids": false,
   "interimNotice": true
  }
 }
}
````

### V1-bundle.txt

````text
### V1 bundle 2026-10-31T15:47:49Z
{
 "checkedAt": "2026-10-31T15:47:49.169Z",
 "hosts": {
  "rorasocial.com": {
   "privacyStatus": 200,
   "entry": "/assets/index-BD7s5rYq.js",
   "assetsRead": 61,
   "privacyId": true,
   "termsId": true,
   "newSummary": true,
   "bulletText": true,
   "oldSummary": false,
   "part1Ids": false,
   "interimNotice": true
  },
  "app.rorasocial.com": {
   "privacyStatus": 200,
   "entry": "/assets/index-BD7s5rYq.js",
   "assetsRead": 61,
   "privacyId": true,
   "termsId": true,
   "newSummary": true,
   "bulletText": true,
   "oldSummary": false,
   "part1Ids": false,
   "interimNotice": true
  }
 }
}
````

### V2-inspect.txt

````text
### V2 inspect 2026-10-31T15:48:02Z
$ vercel inspect rorasocial.com --scope joshua-nyamoris-projects
    id		dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM
    target	production
    status	● Ready
$ vercel inspect app.rorasocial.com --scope joshua-nyamoris-projects
    id		dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM
    target	production
    status	● Ready
{"http":200,"id":"dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM","target":"production","readyState":"READY","createdAt":"2026-10-31T15:46:57.831Z","gitSource":{"type":"github","repoId":1120928789,"ref":"server/legal-v2-notice-web","sha":"4731119aa62557c7877c88288c337040789803ab"},"meta":{"githubCommitSha":"4731119aa62557c7877c88288c337040789803ab","githubCommitRef":"server/legal-v2-notice-web"},"projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0"}
{"http":200,"id":"dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM","target":"production","readyState":"READY","createdAt":"2026-10-31T15:46:57.831Z","gitSource":{"type":"github","repoId":1120928789,"ref":"server/legal-v2-notice-web","sha":"4731119aa62557c7877c88288c337040789803ab"},"meta":{"githubCommitSha":"4731119aa62557c7877c88288c337040789803ab","githubCommitRef":"server/legal-v2-notice-web"},"projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0"}
````

### V3-render.txt

````text
### V3 render 2026-10-31T15:48:11Z (live hosts, ordinary visitor, no interception)
{
 "checkedAt": "2026-10-31T15:48:30.375Z",
 "pass": true,
 "rorasocial.com": {
  "privacy": {
   "notice": "An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send. Read the updated Privacy Policy (last updated 2026-10-31). Read the changes. This version stays in effect until then.",
   "dateless": true,
   "linkToV2": true
  },
  "terms": {
   "notice": "An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send. Read the updated Terms of Service (last updated 2026-10-31). Read the changes. This version stays in effect until then.",
   "dateless": true,
   "linkToV2": true
  },
  "upcoming": {
   "summaryExact": true,
   "bothLinked": true
  },
  "text-privacy": {
   "sections": "20/20",
   "titlesAndIds": true,
   "everyParagraph": true,
   "header": "Version 2026-10-31.r9. Not in effect. An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send."
  },
  "text-terms": {
   "sections": "25/25",
   "titlesAndIds": true,
   "everyParagraph": true,
   "header": "Version 2026-10-31.r9. Not in effect. An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send."
  }
 },
 "app.rorasocial.com": {
  "privacy": {
   "notice": "An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send. Read the updated Privacy Policy (last updated 2026-10-31). Read the changes. This version stays in effect until then.",
   "dateless": true,
   "linkToV2": true
  },
  "terms": {
   "notice": "An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send. Read the updated Terms of Service (last updated 2026-10-31). Read the changes. This version stays in effect until then.",
   "dateless": true,
   "linkToV2": true
  },
  "upcoming": {
   "summaryExact": true,
   "bothLinked": true
  },
  "text-privacy": {
   "sections": "20/20",
   "titlesAndIds": true,
   "everyParagraph": true,
   "header": "Version 2026-10-31.r9. Not in effect. An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send."
  },
  "text-terms": {
   "sections": "25/25",
   "titlesAndIds": true,
   "everyParagraph": true,
   "header": "Version 2026-10-31.r9. Not in effect. An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send."
  }
 }
}
````

### E-dry-run.txt (counts only)

````text
{
 "at": "2026-10-31T15:46:11.946Z",
 "mode": "--dry-run",
 "senderMode": "resend",
 "protectedFields": "sealed",
 "fromDomain": "@rorasocial.com",
 "subjectSha256": "7d9a0bbe4b02ada51344b6915b0704e183933ff06356c472afe6490e3c2a511f",
 "bodySha256": "b71a929120703398013e8282c3c04c4a399ddd6eb7eafc0fd67523036765a803",
 "accounts": 43,
 "accountsWithAddress": 43,
 "undecryptable": 0,
 "invalid": 0,
 "noAddress": 0,
 "uniqueAddresses": 43,
 "sharedAddressAccounts": 0,
 "alreadyInLedger": 0
}
````

### E-send.txt (counts only)

````text
### E send 2026-10-31T15:48:38Z $ node send-notice.mjs --send
{
 "at": "2026-10-31T15:48:40.681Z",
 "mode": "--send",
 "senderMode": "resend",
 "protectedFields": "sealed",
 "fromDomain": "@rorasocial.com",
 "subjectSha256": "7d9a0bbe4b02ada51344b6915b0704e183933ff06356c472afe6490e3c2a511f",
 "bodySha256": "b71a929120703398013e8282c3c04c4a399ddd6eb7eafc0fd67523036765a803",
 "accounts": 43,
 "accountsWithAddress": 43,
 "undecryptable": 0,
 "invalid": 0,
 "noAddress": 0,
 "uniqueAddresses": 43,
 "sharedAddressAccounts": 0,
 "alreadyInLedger": 0,
 "finishedAt": "2026-10-31T15:49:19.248Z",
 "counts": {
  "attempted": 43,
  "sent": 43,
  "failed": 0,
  "skippedAlreadyInLedger": 0
 },
 "stopped": null,
 "firstSentAt": "2026-10-31T15:48:41.389Z",
 "lastSentAt": "2026-10-31T15:49:18.596Z"
}
exit=0
````

### API-after.txt

````text
### API after E 2026-10-31T15:49:34Z
{"status":"ok","deployedSha":"662e3cf2f48468b657189c424bf9c95a12ab5f41","workers":15,"notOk":[]}
{"triggers":1,"active":["724afc3a-8ad4-41ea-8872-2db45dbd4218:SUCCESS:662e3cf2"],"fp":"95dea78fa37a0e97"}
live legal_upcoming_notice via API (untouched): {"terms":"terms:2026-09-08.r5:d8976c930f732319","privacy":"privacy:2026-09-09.r6:6c07fc4c65bec7d8","path":"/legal/upcoming","noticeIntervalDays":30,"publishedAt":null,"notifiedAt":null,"effectiveDate":null}
````

## Appendix B: tools

### diff -u interim/w1-deploy.mjs w1-deploy.mjs

````diff
--- /home/iamnaym0ri/rora-interim-web/w1/w1-deploy.mjs	2026-10-30 23:48:38.547648296 -0700
+++ w1/w1-deploy.mjs	2026-10-31 08:46:38.592656093 -0700
@@ -1,10 +1,10 @@
-// PLATFORM-SWEEP interim privacy web W1 (owner grant 2026-10-31; round 3 w1-deploy.mjs with source, ref, rollback and log path changed): one deliberate production deployment of e3fe4906's exact rora-frontend source to
+// PLATFORM-SWEEP legal v2 notice W1 (owner grant Part 2, 2026-10-31; the interim w1-deploy.mjs with source, ref, rollback and log path changed): one deliberate production deployment of 4731119a's exact rora-frontend source to
 // Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R, unchanged since R3). Same method
 // as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
 import fs from 'node:fs';
-const out = '/home/iamnaym0ri/rora-interim-web/w1/logs/';
-const source = 'e3fe4906d4b9d71002ff465d684efe61c64a40d8', ref = 'server/privacy-interim-web';
-const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN';
+const out = '/home/iamnaym0ri/rora-legal-v2/w1/logs/';
+const source = '4731119aa62557c7877c88288c337040789803ab', ref = 'server/legal-v2-notice-web';
+const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK';
 if (fs.existsSync(out + 'W1-request.json')) throw new Error('Deployment attempt already recorded; inspect actual state before any further action');
 const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
 const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
````

### send-notice.mjs (sha256 f0a5406c…)

````js
// PLATFORM-SWEEP legal v2, owner grant Part 2 (31 Oct 2026), step E: the v2 notice email, ONCE per account address,
// through Rora's existing transactional mail route — sendTransactionalEmail() of the live API commit R 662e3cf2
// (Resend, from EMAIL_FROM_ADDRESS, gated by system_settings.email_sender_mode), as sendUsernameReopenInvites.js does.
//
//   node send-notice.mjs --dry-run   decrypt the list in memory, print counts and checks; sends nothing
//   node send-notice.mjs --send      send; paced; stops at the first provider error
//
// Never prints, logs or writes an address, a key or a variable value. The ledger (ledger.jsonl) holds account ids,
// outcomes and times only, and makes the run idempotent: an account with any ledger entry is never sent to again
// (an "attempting" entry without an outcome counts as possibly sent and is reported, not retried).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const MODE = process.argv[2];
if (!['--dry-run', '--send'].includes(MODE)) throw Error('usage: --dry-run | --send');
const HERE = new URL('./', import.meta.url).pathname;
const R = '/home/iamnaym0ri/rora-ps-release1/src'; // git archive of R 662e3cf2 (the live API commit)
const require = createRequire(`${R}/backend-logic/package.json`);
const dotenv = require('dotenv');
const pg = require('pg');

// Environment: the backend .env (database, data keys — identical to production by fingerprint), plus the two mail
// values and the protected-fields mode read from the Railway API service into this process only.
const local = dotenv.parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
for (const [k, v] of Object.entries(local)) if (process.env[k] === undefined) process.env[k] = v;
const rail = await (await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
  headers: { 'project-access-token': local.BUILD_RAILWAY_TOKEN, 'content-type': 'application/json', 'user-agent': 'Rora-legal-v2-notice/1' },
  body: JSON.stringify({ query: 'query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}',
    variables: { p: '694d97d3-76cc-4fac-a1e0-1c376221b722', e: '85b92c97-449a-42ec-9919-0be2d81e43b8', s: '6c69ae7e-7a42-40a1-9cf7-45936d7e298c' } }) })).json();
const vars = rail?.data?.variables;
if (!vars) throw Error('railway_variables_unreadable');
for (const k of ['RESEND_API_KEY', 'EMAIL_FROM_ADDRESS', 'RORA_PROTECTED_FIELDS']) { if (!vars[k]) throw Error(`missing_${k}`); process.env[k] = vars[k]; }

const { sendTransactionalEmail } = await import(`${R}/backend-logic/roraArch/services/emailSender.js`);
const { resolveEmailSenderMode } = await import(`${R}/backend-logic/roraArch/contracts/systemSettings.js`);
const { resolveEmail, normalizeEmail } = await import(`${R}/backend-logic/roraArch/contracts/protectedFields.js`);

const subject = fs.readFileSync(HERE + 'subject.txt', 'utf8');
const text = fs.readFileSync(HERE + 'body.txt', 'utf8');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
if (sha(subject) !== '7d9a0bbe4b02ada51344b6915b0704e183933ff06356c472afe6490e3c2a511f' || sha(text) !== 'b71a929120703398013e8282c3c04c4a399ddd6eb7eafc0fd67523036765a803') throw Error('message_text_changed');

// The list: every account with an address (READ ONLY transaction, rolled back).
const client = new pg.Client({ connectionString: local.DATABASE_URL, application_name: 'rora-legal-v2-notice-readonly' });
await client.connect();
let rows;
try {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  if ((await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only !== 'on') throw Error('not_read_only');
  rows = (await client.query('SELECT id, email, email_enc FROM public.rora ORDER BY id')).rows;
} finally { await client.query('ROLLBACK').catch(() => {}); await client.end(); }

const recipients = []; // { accountIds: [...], address }
const byAddress = new Map();
let undecryptable = 0, invalid = 0, noAddress = 0;
for (const row of rows) {
  let address = null;
  try { address = resolveEmail({ row, mode: process.env.RORA_PROTECTED_FIELDS, env: process.env }); } catch { undecryptable += 1; continue; }
  address = normalizeEmail(address || '');
  if (!address) { noAddress += 1; continue; }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) { invalid += 1; continue; }
  if (byAddress.has(address)) { byAddress.get(address).accountIds.push(row.id); continue; }
  const r = { accountIds: [row.id], address }; byAddress.set(address, r); recipients.push(r);
}

const ledgerFile = HERE + 'ledger.jsonl';
const ledger = fs.existsSync(ledgerFile) ? fs.readFileSync(ledgerFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const seen = new Map(); for (const e of ledger) seen.set(e.accountIds.join(','), e.status);
const senderMode = await resolveEmailSenderMode();
const summary = {
  at: new Date().toISOString(), mode: MODE, senderMode, protectedFields: process.env.RORA_PROTECTED_FIELDS,
  fromDomain: String(process.env.EMAIL_FROM_ADDRESS).replace(/^.*@/, '@').replace(/>.*$/, ''),
  subjectSha256: sha(subject), bodySha256: sha(text),
  accounts: rows.length, accountsWithAddress: rows.length - undecryptable - invalid - noAddress, undecryptable, invalid, noAddress,
  uniqueAddresses: recipients.length, sharedAddressAccounts: recipients.filter((r) => r.accountIds.length > 1).reduce((n, r) => n + r.accountIds.length, 0),
  alreadyInLedger: recipients.filter((r) => seen.has(r.accountIds.join(','))).length,
};
if (MODE === '--dry-run') { console.log(JSON.stringify(summary, null, 1)); process.exit(0); }

if (senderMode !== 'resend') throw Error(`sender_mode_${senderMode}`);
if (undecryptable || invalid) throw Error('list_not_clean'); // decided on the dry run; never send a partial list silently
const PACE_MS = 650; // ~1.5 per second, under Resend's default rate limit
const counts = { attempted: 0, sent: 0, failed: 0, skippedAlreadyInLedger: 0 };
let stopped = null;
const append = (e) => fs.appendFileSync(ledgerFile, JSON.stringify(e) + '\n');
for (const r of recipients) {
  const key = r.accountIds.join(',');
  if (seen.has(key)) { counts.skippedAlreadyInLedger += 1; continue; }
  append({ accountIds: r.accountIds, status: 'attempting', at: new Date().toISOString() });
  counts.attempted += 1;
  try {
    await sendTransactionalEmail({ to: r.address, subject, text, purpose: 'legal_v2_notice' });
    counts.sent += 1;
    append({ accountIds: r.accountIds, status: 'sent', at: new Date().toISOString() });
  } catch (err) {
    counts.failed += 1;
    stopped = { code: err?.code || null, status: err?.status || null };
    append({ accountIds: r.accountIds, status: 'failed', at: new Date().toISOString(), code: stopped.code, providerStatus: stopped.status });
    break; // stop on a provider error
  }
  await new Promise((res) => setTimeout(res, PACE_MS));
}
const firstSent = ledger.concat(fs.readFileSync(ledgerFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))).filter((e) => e.status === 'sent').map((e) => e.at).sort();
console.log(JSON.stringify({ ...summary, finishedAt: new Date().toISOString(), counts, stopped, firstSentAt: firstSent[0] || null, lastSentAt: firstSent.at(-1) || null }, null, 1));
````

### v2-bundle-check.mjs (sha256 081fd803…)

````js
// Passive (GET only, no cookies): does each host's served bundle carry the v2 documents and the new upcoming summary?
// Crawls /privacy's entry JS and the assets it references (bounded), like interim-notice-check.mjs.
const hosts = process.argv.slice(2).length ? process.argv.slice(2) : ['rorasocial.com', 'app.rorasocial.com'];
const NEEDLES = {
  privacyId: 'privacy:2026-10-31.r9:9540fa379d3d13ba',
  termsId: 'terms:2026-10-31.r9:55c1b023719c72cc',
  newSummary: 'who can join and from which countries, Verses, direct messages and calls, safety checks, deletion',
  bulletText: '• it is refused, and never posted or delivered;',
  oldSummary: 'account and age requirements, Verses, public-media caching, deletion',
  part1Ids: 'd71bce016a918858',
  interimNotice: 'safety-checks-interim',
};
const get = async (u) => { const r = await fetch(u, { headers: { 'user-agent': 'rora-sweep-passive-check/1' } }); return { status: r.status, text: r.ok ? await r.text() : '' }; };
const out = { checkedAt: new Date().toISOString(), hosts: {} };
for (const host of hosts) {
  const page = await get(`https://${host}/privacy`);
  const queue = [...page.text.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  const entry = queue[0] || null, seen = new Set(), found = Object.fromEntries(Object.keys(NEEDLES).map((k) => [k, false]));
  while (queue.length && seen.size < 120) {
    const p = queue.shift(); if (seen.has(p)) continue; seen.add(p);
    const a = await get(`https://${host}${p}`);
    for (const [k, n] of Object.entries(NEEDLES)) if (a.text.includes(n) || a.text.includes(JSON.stringify(n).slice(1, -1))) found[k] = true;
    for (const m of a.text.matchAll(/["'`](?:\.\/|\/assets\/|assets\/)([A-Za-z0-9_.-]+\.js)["'`]/g)) queue.push(`/assets/${m[1]}`);
  }
  out.hosts[host] = { privacyStatus: page.status, entry, assetsRead: seen.size, ...found };
}
console.log(JSON.stringify(out, null, 1));
````

### v2-render.mjs (sha256 b9d4ed51…)

````js
// V (passive): the live hosts in headless Chromium as an ordinary visitor (no sign-in, no interception): the dateless
// upcoming notice and its links on /privacy and /terms, the v2 summary and both texts on /legal/upcoming.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-legal-v2/wt/rora-frontend/package.json");
const { chromium } = require("@playwright/test");
const catalog = JSON.parse(fs.readFileSync("/home/iamnaym0ri/rora-legal-v2/wt/shared/legal/catalog.json", "utf8"));
const SUMMARY = JSON.parse(fs.readFileSync("/home/iamnaym0ri/rora-legal-v2/upcoming-paras.json", "utf8"));
const DATELESS = "An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send.";
const out = {};
const browser = await chromium.launch();
for (const host of ["rorasocial.com", "app.rorasocial.com"]) {
  const BASE = `https://${host}`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const closeLayer = async () => { const b = page.locator(".rora-service-layer").getByRole("button", { name: "Close" }); if (await b.count()) { await b.first().click().catch(() => {}); out[`${host}-serviceLayerSeen`] = true; } await page.waitForTimeout(200); };
  const res = {};
  for (const kind of ["privacy", "terms"]) {
    await page.goto(`${BASE}/${kind}`, { waitUntil: "networkidle", timeout: 60000 });
    await page.getByText(/Read the updated/).first().waitFor({ timeout: 30000 }).catch(() => {});
    await closeLayer();
    const notice = await page.locator("p", { hasText: "Read the updated" }).first().innerText().catch(() => null);
    const href = await page.getByRole("link", { name: /Read the updated/ }).first().getAttribute("href").catch(() => null);
    res[kind] = { notice, dateless: Boolean(notice?.startsWith(DATELESS)), linkToV2: href === `/legal/upcoming?document=${encodeURIComponent(catalog.upcoming[kind])}` };
    await page.screenshot({ path: `/home/iamnaym0ri/rora-legal-v2/v/${host}-${kind}.png` });
  }
  await page.goto(`${BASE}/legal/upcoming`, { waitUntil: "networkidle", timeout: 60000 }); await page.waitForTimeout(500); await closeLayer();
  const summary = (await page.evaluate(() => { const h = document.getElementById("what-changes-title"); const a = h?.closest("section, article") || h?.parentElement; return a ? [...a.querySelectorAll("p")].map((p) => p.textContent) : []; })).filter((t) => !/^Section \d+ \/ \d+$/.test(t));
  const links = await page.$$eval("a[href*='/legal/upcoming?document=']", (as) => as.map((a) => a.getAttribute("href")));
  res.upcoming = { summaryExact: JSON.stringify(summary) === JSON.stringify(SUMMARY), bothLinked: ["terms", "privacy"].every((k) => links.includes(`/legal/upcoming?document=${encodeURIComponent(catalog.upcoming[k])}`)) };
  await page.screenshot({ path: `/home/iamnaym0ri/rora-legal-v2/v/${host}-upcoming.png` });
  for (const kind of ["privacy", "terms"]) {
    const doc = catalog.documents[catalog.upcoming[kind]];
    await page.goto(`${BASE}/legal/upcoming?document=${encodeURIComponent(doc.id)}`, { waitUntil: "networkidle", timeout: 60000 }); await page.waitForTimeout(500); await closeLayer();
    const shown = await page.evaluate(() => [...document.querySelectorAll("h2[id$='-title']")].map((h) => { const a = h.closest("section, article") || h.parentElement; return { id: h.id, title: h.textContent.trim(), paragraphs: a ? [...a.querySelectorAll("p")].map((p) => p.textContent) : [] }; }));
    const exp = doc.content.sections;
    res[`text-${kind}`] = { sections: `${shown.length}/${exp.length}`, titlesAndIds: shown.length === exp.length && shown.every((s, i) => s.title === exp[i].title && s.id === `${exp[i].id}-title`),
      everyParagraph: shown.length === exp.length && shown.every((s, i) => exp[i].paragraphs.every((p) => s.paragraphs.includes(p))),
      header: await page.locator("p", { hasText: /^Version / }).first().innerText().catch(() => null) };
  }
  out[host] = res;
  await page.close();
}
await browser.close();
const pass = ["rorasocial.com", "app.rorasocial.com"].every((h) => { const r = out[h]; return r.privacy.dateless && r.privacy.linkToV2 && r.terms.dateless && r.terms.linkToV2 && r.upcoming.summaryExact && r.upcoming.bothLinked
  && r["text-privacy"].titlesAndIds && r["text-privacy"].everyParagraph && r["text-terms"].titlesAndIds && r["text-terms"].everyParagraph; });
console.log(JSON.stringify({ checkedAt: new Date().toISOString(), pass, ...out }, null, 1));
````
