# Release 2.2.5 — migration 42 application receipt

## Final production status — COMPLETE, 6 November 2026, 17:19 UTC

**Migration 42 is applied and verified; the approved API is live; the stuck deletion completed automatically; prod-pin matches the API and Railway skipped its triggered build.** This is the separate application receipt for the owner's coordinator-PASS approval of **868614a3c9e0fd38f6a840324501eeb134aa8393**, above the completed release receipt 213f9013757eb28a08b5a49463a4807e2567bd4d. The earlier release-2-2-5-application.md remains the historical receipt for migrations 31–41, the GIF fix and its completed smoke.

| Component | Active deployment / source | Rollback target |
| --- | --- | --- |
| API | e0edeccd-8900-422e-9cb6-0977bb8891ad / 868614a3c9e0fd38f6a840324501eeb134aa8393 | 24e6cfaa-e143-467f-8f03-fbc8590a59ad / de00002de2cf7cd10b653de21d23417a1d5a6f54; canRollback=true verified after replacement |
| Embed worker, unchanged | 577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb / 9f9cb21075d0e6c768a476b542d782cb301e5328 | 8cba9d56-433e-4431-b69b-ceab29cd781c, carried from the prior receipt |
| Web, unchanged | dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU / 9f9cb21075d0e6c768a476b542d782cb301e5328 | dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j, carried from the prior receipt |

The owner expressly accepted the worker/web component sources. No Vercel write or worker deploy occurred. Existing public web/association proofs remain in the earlier receipt; this application did not repeat those unchanged-component checks. The API guard and final read prove unchanged Railway service deployments, the sole prod-pin trigger and the same variable HMAC **9606481ce9f8bc4e**. No variable values were emitted, stored or used as connection credentials.

### Preflight and migration

- Exact-head CI **10/10 green**, including Legal Artifact Integrity: Baseline **42208487367**, Secret Scan **42208487551**, Backend Suites **42208487440**.
- All eight candidate file hashes matched. Four live function preimages, ten enabled triggers, ownership/ACL/security settings and backend role metadata matched the approved capture.
- READ ONLY subject-content audit: **3 Verse documents, 3 configurations, 6 revisions, 6 events; zero subject-identifier, personal-text or owned-media findings** outside the approved relational actor fields. The sealed address was checked only in memory. Every read transaction was rolled back.
- Migration 42 applied unedited once from the exact Git archive using **psql -X -v ON_ERROR_STOP=1 -f**, one transaction, **5-second lock timeout**. Committed **16:54:53.461Z**, exit 0.
- Forward SHA-256: **51fe31f5e9650c7a833bdabedd65b5d6d4ce4e50f93822ec2272b2f3be7b2269**.
- Rollback SHA-256: **8ed93aa84640d1d5c2f724d61ee4f9b1c961d070693f133c8fb7d0fe1bcd4633**.
- Catalog verification passed: **7 exact function hashes, 11 enabled triggers, 6 required context columns, 4 validated constraints, 2 valid unique indexes, forced/enabled RLS, zero policies**. Client/backend helper EXECUTE denied; API table access SELECT-only; existing table/function authority unchanged. **VL018 remains byte-identical.**
- **D-066 passed through service_role**: zero context rows both immediately after migration and after the real scheduled purge. No capability row was retained.

The initial postmigration verifier assertion was a local SQL alias error (NOTNULL parsed as an operator), not schema drift. The alias was corrected without changing SQL/product code or weakening the checks; full catalog and D-066 proofs then passed before deployment. Its original failure evidence is retained.

### API and automatic scheduled outcome

The guarded API deploy ran **16:56:19–17:00:30Z**, succeeded on exact 868614a3, and verified the live prior, rollback availability, green CI, health, unchanged variables and unrelated services. G-0 passes: protected direct-origin requests **403**, Cloudflare requests **200**; direct/Cloudflare health **200** on the approved SHA; both version floors remain null.

The existing request lease was left untouched. Six scheduled checks correctly remained non-ok while it was leased. No purge was running during the lease observation; no manual trigger, retry, claim or request/review edit occurred. The first eligible observed sweep started **17:12:23.982Z** and succeeded **17:12:30.403Z**:

| Count-only outcome | Before | After |
| --- | ---: | ---: |
| Purged requests | 1 | 2 |
| Due, unpurged requests | 1 | 0 |
| Completed verification items | 1 | 2 |
| Verification items with accepted operator-alert acknowledgement | 1 | 2 |

That sweep reported **due 1, purged 1, failed 0, skipped 0, pending 0, verificationAlertsPending 0**. Exactly **one** completion and **one** accepted alert acknowledgement are new since this deployment. alerted_at is written only after the existing operator sender returns sent=true; no recipient, account identifier or message content was read into the report. Verification items remain pending operator verification; the operator did not mark them Verified.

The runtime logs show **zero purgeAccount/runDeletionSweep exceptions**, no permission/42501 errors or notification-delivery failure. The six earlier essential_cleanup_pending notices are preserved as the expected lease-wait history, not counted as current failure. At the final read, **all 19 reported workers are ok**, including essential.account_deletion; its error and first-failure fields are cleared.

The count-only canonical outcome confirms **3 configurations retained and ownership detached/archived, 3 config actors anonymised, 6 revisions retained with 6 actors anonymised, and 6 events retained with 6 actors anonymised**. Rows and revision history remain; the approved guards preserve all other values. The separate, reviewed outreach-draft creator-reference classification gap remains outside this migration's scope. No extra draft deletion or public legal-text edit occurred; 357 legal bindings and activationAllowed=false remain as approved.

### prod-pin and publication

After every application/scheduled-sweep gate passed, SSH-authenticated fetch confirmed prod-pin at **de00002de2cf7cd10b653de21d23417a1d5a6f54** and the release branch at the approved candidate. Ancestry checks included ddfbe34e and 9f9cb210. **fast-forward ok** preceded the non-forced push. ls-remote confirms prod-pin **868614a3c9e0fd38f6a840324501eeb134aa8393**.

Railway's pin-triggered job **08d0d3e9-cf5e-4e79-9308-aa05c964d85c** entered BUILDING and was left untouched. **SKIPPED** was confirmed at **17:18:48.048Z**. The **17:19:07Z** final service read confirms **e0edeccd-8900-422e-9cb6-0977bb8891ad is still the only active API deployment**, on the exact approved SHA; service deployments and variable fingerprint are unchanged. Final health is 200/ok and all workers are ok.

This receipt and its evidence are published **docs-only on server/platform-sweep-225-del-r with [skip ci]**, never to main or prod-pin. The publication commit is reported in the operator's final handoff. No rollback occurred. A later rollback to de00002d would require the compatible guarded SQL42 rollback and would restore the former deletion blocker; erased actors cannot be resurrected. Returning to pre-keyed-create releases still requires their separately approved traffic fence.

Evidence is in the sibling release-2-2-5-canonical-erasure-application directory: CI/source gates, read-only pre/post catalogs and audit, apply receipt, D-066 reads, deployment guard, sweep observations/pass, count-only canonical outcome, G-0/version proof, pin history and final completion gate. Tools/hashes and the publication secret scan are retained there. The two pre-existing unrelated untracked helper files were preserved.

## Historical application log

The entries below record their status at the stated time. Earlier authentication-stop and pending statements are superseded by the completed production status above.

## 6 November 2026, 16:51–16:56 UTC — resumed; migration 42 applied and verified

Railway authentication resumed successfully. RORA_MEDIA_ALERT_EMAIL is present by name; no production variable was changed. Exact-head CI remains 10/10 green, all eight candidate source hashes match, prior API 24e6cfaa-e143-467f-8f03-fbc8590a59ad is active on de00002d and canRollback=true, and the variable HMAC remains 9606481ce9f8bc4e. Worker and unrelated service deployments are unchanged.

The four live function preimages, ten existing trigger definitions, function ownership/ACL/security settings and role metadata match. The READ ONLY subject-content audit inspected 3 Verse documents, 3 config rows, 6 revisions and 6 events: zero identifier, personal-text or owned-media findings outside the approved actor columns. Baseline counts: one purged, one due/purging, one completed verification and one accepted operator alert. No identity or content was emitted.

Migration 42 ran unedited from the exact Git archive with psql -X -v ON_ERROR_STOP=1 -f. It committed at 16:54:53.461Z, exit 0, as its own transaction with 5-second lock timeout. Forward SHA-256: 51fe31f5e9650c7a833bdabedd65b5d6d4ce4e50f93822ec2272b2f3be7b2269; rollback: 8ed93aa84640d1d5c2f724d61ee4f9b1c961d070693f133c8fb7d0fe1bcd4633.

Postmigration proof passed: seven exact function hashes; eleven expected enabled triggers; six required context columns; four validated constraints; two valid unique indexes; forced/enabled RLS with zero policies; SELECT-only backend access, no client access or API writes; private-helper EXECUTE denied to client/backend API roles; existing table ACL/RLS and function security settings unchanged. D-066 through service_role in a rolled-back READ ONLY transaction returned zero context rows.

An initial local verification assertion was caused by the SQL keyword NOTNULL being used as an unquoted result alias. The proof was corrected to use an explicit unambiguous alias; no migration/product code or production data was changed to satisfy it. The original assertion evidence is retained. All checks then passed before deployment.

The guarded API-only deployment was triggered at 16:56:22.979Z: e0edeccd-8900-422e-9cb6-0977bb8891ad, source 868614a3c9e0fd38f6a840324501eeb134aa8393, prior 24e6cfaa-e143-467f-8f03-fbc8590a59ad. Deployment completion, scheduled-sweep outcome, prod-pin and publication are pending at this entry. No deletion was triggered.

## 6 November 2026, 16:48 UTC — authentication stop before production writes

The owner approved coordinator-PASS candidate **868614a3c9e0fd38f6a840324501eeb134aa8393** for migration 42, an API-only guarded deployment, observation of the next scheduled deletion sweep, and a conditional prod-pin move and docs-only publication. Worker and web remain on the owner-accepted 9f9cb210 source.

The initial read-only `rel.mjs envnames` request returned **Railway request failed: Not Authorized** at **16:48:38.522Z**. The read-only service/prior metadata requests in the same preflight also returned that error. Per the owner's explicit Railway authentication stop rule, **no production write occurred**. No migration attempt, deployment, deletion trigger, prod-pin push or receipt commit was made.

The existing Railway CLI login needs an owner refresh. Authorization for the approved application remains in force; no new permission is requested. After login is refreshed, resume with fresh alert-name, active/prior and fingerprint checks, exact migration hashes/preimages and subject-content audit. None of those incomplete checks is represented as passing.

### Completed read-only checks

- Exact-head CI: **all 10 required jobs successful** on 868614a3c9e0fd38f6a840324501eeb134aa8393. Run IDs: Baseline **42208487367**, Secret Scan **42208487551**, Backend Suites **42208487440**.
- API /health: **200 / ok**, deployedSha **de00002de2cf7cd10b653de21d23417a1d5a6f54**. Supabase, session store and Redis healthy.
- The known canonical deletion blocker is still exposed: **essential.account_deletion failed**; the other reported workers are ok. No new production deletion read or action occurred.
- SSH agent: expected ED25519 identity available; no key material printed.
- Local tracked checkout remains the approved candidate. Existing untracked review evidence and helper files were preserved.

### Not performed

Migration hashes/preimages and subject-content audit have not yet been rechecked for this application attempt. Migration 42 was not applied; D-066 and postmigration catalog/ACL/RLS proof are pending. The API was not deployed. Scheduled-sweep settlement and alert evidence are pending. prod-pin was not moved. This receipt and its preflight evidence are local and uncommitted.

Evidence: `release-2-2-5-canonical-erasure-application/preflight-auth-stop.json`.
