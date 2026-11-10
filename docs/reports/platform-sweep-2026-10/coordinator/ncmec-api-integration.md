# NCMEC CyberTipline Reporting API: integration, step 1 (owner direct, 9 Nov 2026)

Owner, 9 Nov 2026: Rora has an NCMEC account with reporting access. Request: read NCMEC's API documentation in full and begin integrating it with Rora, for automatic reporting.

## Status: VERIFIED IN NCMEC's TEST ENVIRONMENT (9 Nov 2026, 21:14Z); every XML shape valid against NCMEC's XSD; production reporter still OFF (review, release and switch-on to come)

- Source: worktree `C:\rw\ncmec`, branch `coord/ncmec-api` from R2.2.9 `4b679c6d2` (the live release). Local commits only, not pushed.
- Requests to NCMEC: only the owner's test-environment run (§7), plus the coordinator's unauthenticated reads of the documentation page and of `/status` and `/xsd` (401).

## 1. NCMEC's API, as documented
Source: https://report.cybertip.org/ispws/documentation/index.html (page "Last updated 2026-10-07"), read in full.

- **Environments.** Production `https://report.cybertip.org/ispws`; test `https://exttest.cybertip.org/ispws`. HTTPS only. HTTP Basic auth with a username and password that NCMEC issues.
- **Legal basis.** 18 U.S.C. § 2258A. Only the incident type and the incident date/time are mandatory; everything else is voluntary. NCMEC's XML receipt for a finished report is the ESP notification under § 2258A(h)(1).

**Endpoints**

| Call | Body | Answer |
|---|---|---|
| `GET /status` | none | `<reportResponse>` code 0, description "Remote User : {username}, Remote Ip : {ip}" (credential and connectivity check) |
| `GET /xsd` | none | The authoritative XML schema. NCMEC recommends generating or validating against it |
| `POST /submit` | `text/xml; charset=utf-8`, one `<report>` | `<reportResponse>` code 0 + `reportId` (this "opens" the report) |
| `POST /upload` | multipart: `id`, `file` (any size, any number of files) | code 0 + `fileId` + `hash` (MD5 of what NCMEC received) |
| `POST /fileinfo` | `text/xml`, one `<fileDetails>` (`reportId`, `fileId`, ...) | code 0. Optional; at most once per file |
| `POST /finish` | multipart: `id` (`curl --form`) | `<reportDoneResponse>` code 0 + `reportId` + `<files><fileId>...` |
| `POST /retract` | multipart: `id` | code 0. Only before finish |

**Rules**
- After finish, nothing can be added and nothing can be cancelled.
- An unfinished report is deleted by NCMEC 24 h after it was opened, or 1 h after its last change, whichever is later.
- Times are ISO 8601 with `Z` or `±hh:mm`, and every time sent must be in the past.
- Every answer carries a `Request-ID` header, which NCMEC asks for when troubleshooting.
- **Response codes:**
  - 0 success;
  - 1000 / 1100 / 1110 / 1111 / 1210 / 1300 server-side failures;
  - 2000 authentication required;
  - 3000 / 3100 / 3300 not authorised;
  - 4000 invalid request, 4100 validation failed, 4110 malformed XML, 4200 malformed file;
  - 5001 no such report, 5002 no such file;
  - 5101 already retracted, 5102 already finished.

**Report contents** (element order matters; the XSD is the authority)
- `report`: `batchedReport?`, `incidentSummary` (1), `internetDetails*`, `lawEnforcement?`, `reporter` (1), `personOrUserReported?`, `intendedRecipient*`, `victim*`, `additionalInfo?`.
- `incidentSummary`: `incidentType` (1, one of 8 values), `platform?`, `escalateToHighPriority?`, `reportAnnotations?`, `incidentDateTime` (1), `incidentDateTimeDescription?`.
- `reporter/reportingPerson`: `email` is required.
- `personOrUserReported`: `espIdentifier`, `espService`, `screenName`, `displayName*`, `profileUrl*`, `ipCaptureEvent*` (`ipAddress`, `eventName` Upload/Login/..., `dateTime`, ...), `deviceId*`, account-disabled flags, `priorCTReports*`, `associatedAccount*`, ...
- `fileDetails`: `originalFileName`, `uploadedToEspTimestamp`, `locationOfFile`, `fileViewedByEsp`, `exifViewedByEsp`, `publiclyAvailable`, `fileRelevance` (default "Reported"), `fileAnnotations` (`generativeAi`, `viral`, `potentialMeme`, ...), `industryClassification` (A1/A2/B1/B2), `originalFileHash*`, `ipCaptureEvent?`, `details*`, `additionalInfo*`.
- **Batched VIRAL_POTENTIAL_MEME mode:** several reported users, but only an `espIdentifier` for each; exactly one file, annotated viral and/or potentialMeme; most other elements forbidden. Rora does not use it.

## 2. What Rora already has (round 2.2.6 S-03, live since 2.2.6)
- **`mediaArch/knownContent/reporters/ncmecCyberTipline.js`:** the automated reporter. It was built from this same page on 7 Nov and has never run against NCMEC.
  - It is **OFF** unless `NCMEC_CYBERTIP_USERNAME`, `NCMEC_CYBERTIP_PASSWORD` and `NCMEC_CYBERTIP_ENVIRONMENT` (`test`|`production`) are all set. Production has none of them (2.2.6 grant: "no PhotoDNA/NCMEC variables").
- **Migration 44** (`child_safety_cases` report state, claim lease, 3 service_role functions) was applied in production with 2.2.6.
- **Trigger.**
  - A known-content match (Arachnid Shield today; PhotoDNA once switched on) creates a child-safety case.
  - `matchHandling` then calls `reporter.file()`. Vendor test images are never reported.
  - The reporter claims the case's ONE report and runs submit → upload (the ORIGINAL bytes from memory, MD5 checked) → fileinfo → finish.
  - Each step is stored, so a crash resumes: recovery runs in the account-lifecycle scheduler.
  - Any failure retracts an open report and hands the case to the owner to file by hand (the manual reporter).
  - A finished PRODUCTION report records NCMEC's report id on the case.
- **What a report contains:** only what Rora already holds.
  - Incident type "Child Pornography (possession, manufacture, and distribution)", and the match time.
  - Reporter email `rora-contact@rorasocial.com`.
  - The uploader's Rora account id and username, and the upload IP and time.
  - The original file name; `fileViewedByEsp` false (nobody at Rora viewed it); `publiclyAvailable`; PhotoDNA's industry class when present.
- **Scope:** automatic reporting covers hash matches only. Cases confirmed by a person (user reports reviewed in the portal) stay manual: the owner files on NCMEC's web form and records the id.

## 3. Docs vs code: what matched, what didn't (fixed on `coord/ncmec-api`)
**Already matched the docs:**
- base URLs, Basic auth, HTTPS, redirects refused;
- the submit/upload/fileinfo/finish/retract order;
- `text/xml; charset=utf-8` for the XML bodies, and multipart `id`+`file` for upload;
- the MD5 check against NCMEC's `hash`;
- the response roots per call, the 5101/5102 handling, and the strict XML reader (no DTD or entities);
- the element order, the required fields, and the 24 h / 1 h abandonment handling.

| # | Gap | Risk | Fix |
|---|---|---|---|
| 1 | `/finish` and `/retract` sent the id URL-encoded. The docs send it as a multipart form field (`curl --form id=...`) | If NCMEC's server only accepts multipart there, every finish would be refused and every automatic report would fall back to manual, with the retract failing the same way | Both now send multipart `FormData`, like `/upload` |
| 2 | No `GET /status` | No way to prove credentials and connectivity before switching on | `client.status()`: answers ok / http / code / Request-ID. It never returns the description, which holds the username and IP |
| 3 | `Request-ID` header not kept | NCMEC needs it to help with a failed request | Kept on every answer (strictly formatted) as `submitRequestId` ... `finishRequestId`, `failureRequestId` and `retractRequestId` in the case's report detail (merged jsonb, no schema change), and in the log lines |
| 4 | "Must be in the past": times were clamped to Rora's own `now` | The match time is a few ms old when sent. If NCMEC's clock is slightly behind, that is "the future", gives 4100, and the case goes manual | Every time sent is at least 5 s behind Rora's clock, in whole seconds with `Z` |
| 5 | `uploadedToEspTimestamp` sent raw (milliseconds), and recovery from a crash after upload sent none | Inconsistent; recovery lost the field | Same formatter as every other time. The upload time is kept with the opened report so recovery sends it too |
| + | Voluntary fields: `<platform>Rora</platform>` and `<espService>Rora</espService>` | None; they describe Rora, not a person | Added. The owner can drop them |
| + | `additionalInfo` in `buildReportXml` | None | Optional parameter, used only by the test tool to mark test reports. Production reports never set it (tested) |

## 4. New: the test-environment tool `backend-logic/scripts/ncmecTestRun.mjs`
- The target is fixed in code to `exttest.cybertip.org`. It refuses anything else and ignores `NCMEC_CYBERTIP_ENVIRONMENT`.
- **Commands:**
  - `status`: the credential check.
  - `xsd --out <file>`: downloads the schema.
  - `submit --receipt <file>`: runs A) a report with no file → finish; B) a report with one file → upload (MD5) → fileinfo → finish; C) a report → retract. A transaction that stops part-way is retracted.
  - `samples --out <dir>`: writes the XML Rora would send. No network, no credentials.
- **The file** is a 16×16 plain grey PNG generated in code. Real material is never used, fetched or produced. Every test report says in `additionalInfo` that it is a Rora integration test.
- **It uses Rora's real client and XML builders**, so it proves the code that will run in production.
- **It prints and saves** codes, test report and file ids, the MD5 check and Request-IDs. **It never prints or saves** credentials or the `/status` description.

## 5. Verification
- `npx vitest run tests/ncmecReporter.test.mjs`: **28/28**. That is the 24 existing tests (2 updated for fixes 1 and 4) plus 4 new ones:
  - every step's Request-ID is stored and logged, and a malformed one is never stored;
  - a refused step keeps its id, and the retract is multipart;
  - recovery from `uploaded` sends the stored upload time;
  - `/status` answers authenticated, 401 or network failure without the description.
- Related suites (reporter, L1 stage, known-content, Cloudflare): **74/74**.
- The wider child-safety set: 129/131. The 2 failures:
  - `childSafetyL1Review` "local spool" fails identically on the untouched R2.2.9 tree (`C:\rw\fix2210`). It is pre-existing and local to this Windows machine, not this change.
  - `childSafetyL1Stage` passed 16/16 when re-run.
- **Tool dry run** against a local mock of NCMEC's documented answers (no network):
  - `status`, `xsd` and `submit` all ran, and A, B and C ended as expected (finished, finished, retracted).
  - Encodings seen: submit and fileinfo as text/xml; upload, finish and retract as multipart.
  - The test file is a valid PNG (16×16, greyscale, CRCs correct).
  - The receipt contains no credentials, username or IP address (checked with grep, 0 hits).
- Against NCMEC itself and against its XSD: DONE afterwards (section 7). After the iMac review fix (section 8): `ncmecReporter` **30/30**, related suites 46/46.

## 6. Next steps
1. **DONE (section 7): owner test run.** For a re-run, in your own PowerShell window (not in the Claude chat), with the API credentials:
   ```powershell
   $env:NCMEC_CYBERTIP_USERNAME = Read-Host "NCMEC username"
   $env:NCMEC_CYBERTIP_PASSWORD = Read-Host "NCMEC password" -MaskInput
   cd C:\rw\ncmec\backend-logic
   node scripts/ncmecTestRun.mjs status
   node scripts/ncmecTestRun.mjs xsd --out C:\Users\Joshua\rora-coordinator\sweep\ncmec\cybertip.xsd
   node scripts/ncmecTestRun.mjs submit --receipt C:\Users\Joshua\rora-coordinator\sweep\ncmec\test-run-receipt.json
   Remove-Item Env:NCMEC_CYBERTIP_USERNAME, Env:NCMEC_CYBERTIP_PASSWORD
   ```
   The dashboard email login gets NOT AUTHENTICATED; the API login "Rora" works on both test and production (owner's browser check of production `/status`, 21:50Z).
2. **DONE (section 7): coordinator.** The XSD validated 12/12 and the receipt was read; NCMEC refused nothing.
3. **Review and release:**
   - The iMac delta review (#2352) found CHANGES REQUIRED, one P2. It is fixed in section 8.
   - Next: the iMac carries or re-checks the fix (a small delta).
   - It then goes into the next server release; the server deploys it.
4. **Owner, switch-on in production:**
   - Railway variables `NCMEC_CYBERTIP_USERNAME`, `NCMEC_CYBERTIP_PASSWORD`, `NCMEC_CYBERTIP_ENVIRONMENT=production`, applied the usual way before the guarded deploy.
   - **Never set `NCMEC_CYBERTIP_ENVIRONMENT=test` on the production server.** A real match would then upload the real file to NCMEC's test system and file no real report.
   - After switch-on, `/health` shows the reporter as automated/production.
5. **Owner, legal text (same release as the switch-on):** the Child Safety page says reports are "made by a designated person". Proposed honest wording:
   > "Material that matches known child sexual abuse material is reported to NCMEC automatically; other confirmed material is reported by a designated person."

   The rest of the paragraph stays.
6. **Owner, confirm:** `rora-contact@rorasocial.com` is the reporting email you want on every report, and an inbox you read.

**Later, optional (owner's call):** a portal button "Send to NCMEC" for cases a person confirmed (user reports), using the same client, so those reports are no longer filed by hand.

## 7. Test-environment run (owner, 9 Nov 2026)
- **First attempt (21:05Z):** used the CyberTipline dashboard login, and every call got HTTP 401 with no Request-ID. An unauthenticated probe showed both environments ask for `Basic realm="Realm", charset="UTF-8"`, which is what the client sends, so the scheme was right and the login was wrong. The API credentials were in a separate NCMEC email the owner then found (API username `Rora`, not the dashboard email).
- **Second attempt (21:14Z), with the API credentials, against `https://exttest.cybertip.org/ispws`** (receipt `C:\Users\Joshua\rora-coordinator\sweep\ncmec\test-run-receipt.json`, PASS; grep for credentials or the status description: 0):

| Step | Result | NCMEC Request-ID |
|---|---|---|
| status | 200, code 0, authenticated | f1b3cc21-6a54-49b3-bf53-1e734903fb40 |
| xsd | saved, 150856 bytes, sha256 `1464d6139428fef0…` (kept outside the repo: `C:\Users\Joshua\rora-coordinator\sweep\ncmec\cybertip.xsd`) | |
| A submit (no file) | 200, code 0, test report 228067772 | 04526b11-653a-4459-ad61-9da8bbd607ce |
| A finish (multipart id) | 200, code 0 | 52544786-c65e-4cec-9d1e-ecc5bd26c1d0 |
| B submit | 200, code 0, test report 228067773 | e180a7b8-47f9-40bc-b92c-2fc4b86cc93c |
| B upload (generated grey PNG) | 200, code 0, file ca5eccc10073e2f04087e31cbc7bd79a, MD5 matched | 4f4e1020-ac2e-4fdc-ab6c-03c78185c13d |
| B fileinfo | 200, code 0 | f92235aa-cfc6-4d44-ae34-a9918ecd1973 |
| B finish | 200, code 0 | 46a76004-581a-4e33-a975-906e9c3a024c |
| C submit | 200, code 0, test report 228067774 | ec87f2b2-7d83-4907-8694-97a37412ae57 |
| C retract (multipart id) | 200, code 0 | 0b29cda5-ff14-4dee-8467-c2bf8c8004cc |

- **XSD validation (coordinator, lxml 6.1.3 in a scratch environment):** 12 of 12 valid. These are every shape `buildReportXml` and `buildFileDetailsXml` produce:
  - reports: full with IPv4; IPv4-mapped IPv6; IPv6; an IP without a time; id only; no reported person; XML escaping; the test note;
  - file details: full with B1; public; minimal; A1.
- **This proves:** Rora's real client, XML builders, encodings (text/xml for submit/fileinfo, multipart for upload/finish/retract), MD5 check, response parsing and Request-ID capture all work against NCMEC's test API.
- **Still unproven:** the production environment and the full server path. That path is a real match → case → claim → report state, and it is covered by unit tests and the migration 44 PG proof, not by NCMEC.

## 8. iMac review (relay #2352, 9 Nov 21:55Z) and fix
- **Verdict:** CHANGES REQUIRED, one P2 **PS-MON-API-780**, on e2afcd62d. Everything else was accepted:
  - multipart finish/retract; the status description omitted; strict ID format;
  - times whole seconds and in the past, and the upload time kept for recovery;
  - the "Rora" fields, and no `additionalInfo` in production; the tool fixed to the test environment;
  - the lease, identity, manual fallback, vendor-test and test/production guards unchanged;
  - 28/28.
- **780:** an uncertain `/finish` (e.g. two HTTP 502 answers) leaves the case `described` for recovery, as intended, but both answers' Request-IDs were lost. They were not in the detail (migration 44 has no same-state write) and not in the logs. Successful submit/upload/fileinfo Request-IDs were stored but not logged.
- **Fix** (`ncmecCyberTipline.js`):
  - Every NCMEC step that answers is logged as `NCMEC step answered` with step, ok, reason and Request-ID. This covers submit, upload and fileinfo on success, and each uncertain finish attempt.
  - The final "finish outcome unknown" error lists every attempt (number, reason, HTTP status, Request-ID).
  - The state handling is unchanged: still `described`, the lease still expires, and recovery still finishes it.
- **Tests:** 2 new.
  - Two 502 finishes with distinct Request-IDs: the state stays `described`, there is no owner hand-off, and both ids are in the final error and the step logs.
  - Every successful step is logged with its id, and credentials never reach a log.
  - Result: `ncmecReporter` 30/30; related suites 46/46.
- The report sections 5 and 6 that were stale have been reconciled with section 7.
