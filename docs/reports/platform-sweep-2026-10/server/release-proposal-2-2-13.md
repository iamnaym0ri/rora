# Release 2.2.13: owner grant proposal (API, web, Android and iOS)

PLATFORM-SWEEP r4, release finding **PS-REL-2213** (#2368): ship release 2.2.13 exactly as board **#2366**, with Privacy
Policy r11 (#2366 C). Prepared in `server-fix-release` / `server-mw9ykhd0-0ic37`; updated in `server-address-review` /
`server-mw9zdg0n-n7evj` (iMac #2374, PS-REL-SOURCE-784: `b2c2bd95` merged; coordinator: deploy first, then the NCMEC
variables). **Assembled** in `server-assemble` / `server-mwa0b9dn-jfxnp`, after the iMac's PASS #2380 on `17f1aea1`
(hosted CI 10/10: runs 42732630349, 42732630680, 42732630388) and the owner's confirmation of the full r11 text
(10 Nov). **Nothing is deployed, applied, set or installed by the relay.**

- **R** = the head of `server/platform-sweep-2213-r` (the handoff names the SHA). It is the reviewed server-source
  `17f1aea16cd4dfcb7eca9b00d20f5b6139bd3dbc` plus:
  - one commit, the owner-confirmed r11 flag (`reviewedFinalDocuments: true` in `shared/legal/release.json`, its pin
    in `legalR11Correction.test.mjs`, and the build script keeping the flag);
  - one docs commit.
- **Fast-forward** from live `4b679c6d` and from `17f1aea1`; no force push. Every check below applies to exactly R.

## Assembly

| Check (`evidence/release-2-2-13-assembly/`) | Result |
|---|---|
| Ancestry | `4b679c6d`, `17f1aea1`, `b2c2bd95`, `4322fbc4`, `ca52807d`, `4eed3a5f` and `f5b4c195` are all ancestors of R |
| R vs the reviewed server-source, outside docs | only `shared/legal/release.json` (the flag) and `backend-logic/tests/legalR11Correction.test.mjs` |
| Client | `rora-frontend` = candidate `b2c2bd95`, except the coordinator-approved `UpcomingPolicy.test.mjs` r11 pin. Native iOS and Android = `b2c2bd95` (iMac parity #2362/#2378) |
| Unchanged from live R2.2.9 | worker, portal, `priv-portal-dist`, `infra`, `scripts`, `.github`, `supabase`; no SQL file; every lockfile |
| Legal | 357 bindings; `activationAllowed=false`; `reviewedFinalDocuments=true`; terms r10, privacy r11 |
| Local checks on the exact tree | `local-checks.txt`: the frontend build and lint, the backend vitest, legal |

## 0. Inputs

| Input | Exact SHA | State |
|---|---|---|
| Live R2.2.9, prod-pin | `4b679c6d2d87ff67f0890fc0ebfed2393c2fe747` | live (API `3a0d981b`); deploy-verified (#2337); installed on both phones (#2343, #2345) |
| Candidate `coord/release-2213` | `ecc92a9bd3a5e446d25520d32b4e0d40cf2f9017` (tree `8de96781`) | a no-conflict merge of A and B below; R2.2.9 and `a117c860` are ancestors; the commits are kept, with no rewrite or squash |
| A. Client `coord/fix-2212-calls` | `f5b4c195afc0db3b2cf9ce757cca710ed30e6662` | the owner-direct fixes 2.2.10–2.2.12; iMac parity PASS #2362 (781 closed); the camera flip on the iPhone is unverified (#2365) |
| B. Server `coord/ncmec-api` | `4eed3a5fca6aced1cedeb9d91324f7053853d2c6` | the automated NCMEC CyberTipline reporter, PS-MON-API-780 and the Child Safety wording; iMac PASS #2352/#2354; the owner's NCMEC test-environment run PASS (A/B/C), XSD 12/12 |
| C. Privacy r11 commit | `ca52807d16dd0fc2e294c2b443a4675d415a5523` | Privacy Policy r11, grant step L11 and this proposal (`round-2213.md`); iMac #2374 accepted r11, L11 and the wording (hosted CI 10/10 on it) |
| D. Candidate update `coord/release-2213` | `b2c2bd95bce1ae3a76b5e4a0fef67649bf3c112e` (adds `4322fbc4`) | PS-FUNC-IOS-782 (own preview after a camera flip) and PS-UX-IOS-783 (720p capture, device-pixel layers); 5 client files, none bound; merged into C as one merge commit (no rewrite) |
| E. This server-source | the handoff SHA | C + D merged, plus the client legal test pin to r11 (coordinator-approved) and this update |

## 1. What changes against live R2.2.9

| Area | Change | Deploy |
|---|---|---|
| API (`backend-logic`) | `reporters/ncmecCyberTipline.js` (matched to NCMEC's API docs: multipart finish/retract, GET /status, Request-IDs, the past-time margin; 780), `scripts/ncmecTestRun.mjs` (test environment only: its target is fixed to the test URL in code), tests; the shared legal catalog (r11) | **yes** |
| Web (`rora-frontend/src`) | 2.2.10 Aesthetic feed tiles, Info overlay and masonry; 2.2.11/2.2.12 calls (always ask for camera and mic, a mic-only preflight, the call notice island, capture kept across a same-page route update, honest capture messages, 0px tiles fixed, the camera flip, the own preview kept after a flip and 720p capture with
device-pixel layers (782/783)); the Child Safety page wording; r11 bundled for `/legal/upcoming` and the `/privacy` notice link | **yes** (Vercel) |
| Android native | `CallService` as a microphone foreground service plus the manifest; call audio as a voice call; call capture policy | both phones install R |
| iOS native | `UIBackgroundModes` audio (`Info.plist`), `RoraCallDevice.swift` | both phones install R |
| Legal | r11 (below); the three privacy notices that cover r9/r10 also list r11; `intendedSelection`/`documentHashes` privacy = r11, terms stay r10; **`reviewedFinalDocuments=true`** (the owner confirmed the full r11 text on 10 Nov); 357 bindings, 1 client binding refreshed in the candidate (`AestheticPhonePostFocus.jsx`); `activationAllowed=false` | with the API and web |
| Database | **No migration** (44 is already live). One legal **data** step, **L11** (§4), SENSITIVE legal, like L10 in 2.2.6 | grant step |
| Worker, portal (+ `priv-portal-dist`), `infra`, `scripts`, `.github`, `supabase`, every lockfile | unchanged from R2.2.9 | none |
| Variables | `NCMEC_CYBERTIP_USERNAME`, `NCMEC_CYBERTIP_PASSWORD`, `NCMEC_CYBERTIP_ENVIRONMENT=production` (owner, A2) | — |

### Privacy Policy r11 = r10 + one paragraph + one changelog line

`privacy:2026-11-10.r11:d28d9ff3fd6170fe` (sha256 `d28d9ff3…893a`, effective **2026-12-02**, the same as r10). Built by
`release-2-2-13/legal-r11-build.mjs` from r10, which it proves byte-identical to the noticed text.
`backend-logic/tests/legalR11Correction.test.mjs` pins it (7 tests).

| Where | r10 | r11 |
|---|---|---|
| p16 "Child safety: preservation and reports to NCMEC", ¶8 | "What a report to NCMEC contains. The operator files each report to the CyberTipline. A report contains the account ID, username, display name, email and age band … The file itself is not opened or sent with the report." | the owner's #2366 C text, verbatim: "What a report to NCMEC contains. A match with known child sexual abuse material is reported automatically through NCMEC's CyberTipline reporting service; any other report is filed by the operator. An automatic report contains the uploader's account ID and username, the IP address and time of the upload, the file's original name, and the matched file itself, which is sent only to NCMEC and is not viewed by anyone at Rora. A report the operator files can also include … A report the operator files does not include the file." |
| "Changes in this version", appended line (server wording; confirmed by the owner on 10 Nov) | — | "10 November 2026: one correction to the version of 7 November 2026, with the same 2 December 2026 effective date. A match with known child sexual abuse material is now reported to NCMEC automatically, and an automatic report includes the matched file, which is sent only to NCMEC and is not viewed by anyone at Rora (see "Child safety: preservation and reports to NCMEC"); the earlier text said the operator files each report and that the file is not sent with it. The correction makes the description match how Rora works. Nothing else changed." |

- **No new 30-day clock:** the served notice keeps its 31 October publication and notification events and its
  2 December date (L11 repoints the document only).
- **Each claim of the new paragraph matches the reporter** (pinned in the test): `/upload` sends the file;
  `originalFileName` comes from the upload; `espIdentifier` is the account id and `screenName` the username; one
  `ipCaptureEvent` "Upload" carries the IP and time.
- **The current policy needs no new notice.** `privacy:2026-09-05` and its notices say "report it to NCMEC" and never
  that the operator files or that the file is not sent, so they stay true with the reporter on.

## 2. Owner prerequisites

- **A1. The r11 text: DONE.** The owner confirmed the full r11 text, changelog line included, on 10 Nov. R carries
  `reviewedFinalDocuments: true`, as for r10 (`16d75ba3`). Activation stays off until the seal (2 December).
- **A2. The three NCMEC variables** on the API service: `NCMEC_CYBERTIP_USERNAME`, `NCMEC_CYBERTIP_PASSWORD` and
  `NCMEC_CYBERTIP_ENVIRONMENT`, with the value **`production`** and **never `test`** in production.
  - The reporter is ON only when all three are set. Partly set, it logs a warning and the manual reporter runs.
  - The session checks NAMES only (`rel.mjs envnames`) and never reads a value.
- **A3 (outside the release):** the Play Console FGS microphone declaration before the closed test (#2366, row 185).

## 3. P0 (the owner's direct session, after a one-time grant)

1. **Pin R** and verify:
   - R = `17f1aea1` + the r11 flag commit + docs only (`assembly-inputs.json`);
   - against R2.2.9, it changes exactly the paths in §1: no SQL file, no worker, portal or lockfile;
   - 357 bindings, `activationAllowed=false`;
   - `node infra/release/rel.mjs ci R`: every required job (10/10) successful on exactly R, with no exception.
2. **API:** expect the active deployment **`3a0d981b-dddb-4acd-8ca7-8295523374ef`** on `4b679c6d`. Then:
   - re-read canRollback=true;
   - exactly one prod-pin trigger; prod-pin = `4b679c6d`;
   - record the variable fingerprint (expected `9606481ce9f8bc4e`; A2 runs only after the API deploy).
   - Never use the Railway dashboard Deploy. Never redeploy `446995f5`, `79b56524` or `4d2327da`.
3. **Record:**
   - the web, `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` (the web rollback target);
   - the worker, `8934d6d5`, which is not deployed;
   - the latest verified restore point, read fresh before L11.
4. **Legal state (passive):** `GET /rora/main/legal/catalog` `upcoming` = the r10 pair, `/legal/upcoming`, 31 days,
   published 2026-10-31T15:47:40Z, notified 15:49:18Z, effective 2026-12-02. That is L11's exact precondition; on any
   other state, stop.

## 4. Order

1. **API (variables absent):** `node infra/release/rel.mjs deploy R 3a0d981b-dddb-4acd-8ca7-8295523374ef 4b679c6d2d87ff67f0890fc0ebfed2393c2fe747`
   (the guarded GitHub-sourced method). The owner moves prod-pin (fast-forward from `4b679c6d`). Require:
   - SUCCESS, and `/health` deployedSha = R;
   - every worker healthy except `account_deletion` (review-pending);
   - known content `ready`, PhotoDNA off;
   - the fingerprint unchanged during the deploy;
   - `rel.mjs envnames NCMEC_CYBERTIP_USERNAME NCMEC_CYBERTIP_PASSWORD NCMEC_CYBERTIP_ENVIRONMENT` → all false. The
     manual reporter is in use, exactly as on R2.2.9.
2. **A2, variables (owner), only after step 1 passed** (coordinator decision on #2372: the older R2.2.9 reporter must
   never run with them).
   - The owner sets the three variables, with `NCMEC_CYBERTIP_ENVIRONMENT=production` and never `test`, and applies
     the staged change. As in release 2 (`e192f47f`), applying it redeploys the active commit, which is now **R
     itself**.
   - Then require: the new deployment SUCCESS on R; `/health` deployedSha = R; `envnames` → all three true; the API log
     since that deployment has no "NCMEC reporter partly configured" line; the new fingerprint recorded.
   - **Never apply A2 while R2.2.9 is active.** If step 1 failed or was rolled back, A2 waits.
3. **Web:** a deliberate owner-granted Vercel production deploy from exact R, with the existing configuration and
   guards. The three hosts serve the new bundle; `/.well-known` is unchanged.
4. **L11 (SENSITIVE legal data):** `release-2-2-13/legal-r11-notice.sql` (sha256 `8087719c28f9308202440dce9667686b563b22e75ae28ad2dccf84fc129983ec`),
   generated from R's catalog by `legal-r11-notice.gen.mjs`. It runs in one transaction under the
   `rora-legal-schema-release` advisory lock:
   - inserts the r11 privacy row into the append-only `legal_documents` (drift-checked);
   - refuses unless the record is exactly the P0 state;
   - repoints `privacy_id` to r11 and changes nothing else (terms, events, interval and date stay);
   - verifies the closing state.
   - **Proof:** `legal-r11-notice.pgproof.mjs` passes **11/11** on disposable `postgres:17` (the real legal migrations,
     step L and L10 as the live baseline): forward, stored text = catalog, the date can't be re-derived, the
     service_role runtime read with anon/authenticated 42501, re-run refused, rollback, rollback re-run refused, two
     negative controls and the drift refusal.
5. **Smoke** (below), then **one receipt.** The owner confirms Backend live on R, the relay verifies read-only, and
   both phones build and install R under fresh availability and preservation terms.

| Smoke | Required evidence (no user email; no child-safety, self-harm or threat reason; the reporter is NEVER exercised live) |
|---|---|
| Health | R served; workers as above; known content `ready`, PhotoDNA off |
| NCMEC reporter mode | **Before A2, manual:** `envnames` → all three false. **After A2, automated/production:** all three true, the value `production` confirmed by the owner (never printed), and no "NCMEC reporter partly configured" line in the API log since that deployment. The mode is not exposed in `/health`; the variable names and the log are the read-only proof. **No test report to production:** the reporter was proven in NCMEC's test environment (owner, A/B/C), and production files only on a real match |
| Legal | `GET /rora/main/legal/catalog`: `upcoming` = r10 terms + **r11 privacy**, with the same 2026-10-31 events and `effectiveDate` 2026-12-02. `/legal/upcoming?document=privacy:2026-11-10.r11:d28d9ff3fd6170fe` 200 shows the new paragraph and the changelog line. `/privacy` shows the upcoming notice linking r11; `/child-safety` shows the new wording |
| Web | The three hosts serve R's bundle; 6/6 `/.well-known` unchanged |
| Calls and Aesthetic | owner-observed on the phones after the install (2.2.10–2.2.12, already accepted on the owner-direct builds); no agent call |

## 5. Rollback

1. Stop further release actions; capture state read-only.
2. **L11:** `legal-r11-notice.rollback.sql` (sha256 `a839188515ca5d0cf25ba0e9180f651ed3f738de9c918c2cac4909efbb3cf990`)
   points the record back at the r10 pair with the same events. The r11 row stays (append-only).
3. **Web:** promote `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e`.
4. **API:** if A2 was applied, the owner FIRST removes the three NCMEC variables and applies that change, which
   redeploys R with the manual reporter. Only then, a guarded rollback to `3a0d981b` (R2.2.9). So the older reporter
   never runs with the variables.
5. Reconcile prod-pin under the owner. Phones: separate instructions; no uninstall or data clearing.

Never `446995f5`, `79b56524` or `4d2327da`.

## 6. Old clients

- No API route or response shape changes for clients; the reporter is server-internal.
- The installed 2.2.9 builds and the owner-direct 2.2.12 builds work against this API.
- The web serves the new client immediately; the phones get the new native call behaviour when they install R.

## 7. Local checks (`evidence/round-2213/ci-local.txt`; on the exact release tree: `evidence/release-2-2-13-assembly/local-checks.txt`)

- **Release tree** (`a1a7fe9e`, check_go `client-build-check` go):
  - frontend build: Command Panel freeze 9813/9813; private-data bundle: 97 assets, 0 forbidden;
  - lint: 0 errors;
  - backend vitest 4874/4874 (ncmecReporter 30/30, legalR11Correction 7/7 with `reviewedFinalDocuments=true`);
  - legal integrity OK; legal pages 8/8.

- **Backend** (identical between `ca52807d` and this head): whole vitest **4874/4874** (313 files), including
  `ncmecReporter` 30/30 and `legalR11Correction` 7/7. Also: syntax, protected data, privilege phases 1–4, Command Panel
  phases 2 and 6, ciGate, worker 9/9.
- **Database proofs:** `ncmecReportState` 11 and `childSafetyL1Evidence` 28 (`postgres:17`). L11 11/11.
- **Legal:** integrity OK; `checkLegalRelease` shows the 4 pre-activation issues only. Legal page tests 8/8, with
  `UpcomingPolicy.test.mjs:53` now pinning r11 (a coordinator-approved client test edit).
- **Client call tests:** vc 124/124; call permissions, report, admission and polling plus the changed contracts 80/80.
  Browser fixtures: `callDevice` 9/9, `call227` 27/27.
- **Hosted CI:** 10/10 on `ca52807d` (iMac #2374). It must be 10/10 again on this exact head.
- **Not run here:** the frontend build and lint (`check_go client-build-check` is not in this task). The hosted job is
  the proof.

MAIN UI TOUCHED: none by the server. The candidate's client changes are the owner-direct 2.2.10–2.2.12 fixes
(Aesthetic and calls), already accepted.
