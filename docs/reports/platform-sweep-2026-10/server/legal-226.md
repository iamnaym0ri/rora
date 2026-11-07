# Round 2.2.6 legal texts: S-07 (deletion wording) and S-09 (automated detection)

## S-07: r10 (built; coordinator route, owner may overrule before the grant)

**Route (coordinator):** the noticed v2 r9 bytes are never edited. r10 = r9 plus ONLY the deletion correction,
with a visible changelog. r10 is the revision that activates on 2 December 2026 and does not restart the notice,
because the correction only makes the text accurate.

**r10 documents** (`shared/legal/catalog.json`):
- `privacy:2026-11-07.r10:d9d31006a4682a3d`
- `terms:2026-11-07.r10:061447ce159b0e4f`

Both have effective date 2026-12-02. They are byte-identical to r9 except:

| Where | r9 (noticed 31 Oct) | r10 |
|---|---|---|
| privacy p10 ¶5 | "After the deadline, restoration is no longer available. The operator checks the records that mention you and any copies held elsewhere, and the account is then erased, within 30 days after the deadline. If a step fails, …" | "After the deadline, restoration is no longer available. The account is then erased automatically, within 30 days after the deadline: the records that mention you are handled by fixed rules, and the operator is alerted to verify the completed erasure and to check copies held elsewhere. If a step fails, your content stays inaccessible, the step is retried and the operator is alerted." |
| terms t16 ¶2 | "… After the deadline, restoration is no longer available: the operator checks the related records and copies, and the account is erased within 30 days after the deadline. …" | "… After the deadline, restoration is no longer available: the account is erased automatically within 30 days after the deadline, and the operator is alerted to verify the erasure and check related copies. …" |
| new last section `changes`, "Changes in this version" (both documents) | — | "7 November 2026: one correction to the version published on 31 October 2026, with the same 2 December 2026 effective date. Account erasure now runs automatically at the end of the 30-day recovery period, and the operator is then alerted to verify the result …; the earlier text said the operator checks the records before the account is erased. The correction makes the description match how Rora works and reduces none of your rights. Nothing else changed." |

**Each claim matches the code (2.2.5 and later):**
- The purge runs at `purge_after` through the essential scheduler, with automatic disposition (migration 41).
- Verification is post-purge, through `account_deletion_verifications` and the alert route.
- A failed step stays hidden and retries; the job stays non-ok and alerts (S-05).
- A child-safety legal hold delays erasure (the unchanged hold paragraph).

**Catalog and release:**
- The catalog `upcoming` points at r10, and the r9 documents stay in the catalog.
- The three correction notices that applied to r9 (`backups-interim`, `provider-gifs-privacy`, `provider-gifs-terms`)
  now apply to r10 as well. Notice hashes cover only the paragraphs, so every published notice hash is unchanged.
- `release.json`: `intendedSelection` and `documentHashes` point at r10, and `effectiveDate` is unchanged.
  `reviewedFinalDocuments` is now **false**: the owner reviewed r9, so the owner's confirmation of this r10 diff
  is a grant step. `activationAllowed` is false.

**Grant step L10 (owner session, after the API and web deploy; SENSITIVE legal).** The served notice is a
database record (`legal_upcoming_notice`, read by `getPublicLegalCatalog`), not the catalog, so live keeps showing
r9 until this step. The files are in `release-2-2-6/`, generated from the catalog by `legal-r10-notice.gen.mjs`
(`860d11b1…`), and the generator first proves r10 = r9 plus exactly one paragraph per document plus the changelog:

| File | sha256 |
|---|---|
| `legal-r10-notice.sql` | `1315ee2434df655fc42c72593917791313e549bb102b8f4ce98bb49529e94f25` |
| `legal-r10-notice.rollback.sql` | `bfd6e6bc19ee794cb17060521a89ecbe353cb166f35e1cf4ec791655bb3ca7f3` |

**What the step does,** in one transaction under the `rora-legal-schema-release` advisory lock:
1. Inserts the two r10 rows into the append-only `legal_documents`, drift-checked.
2. Refuses unless the record is exactly the live step-L state: the r9 pair, `/legal/upcoming`, 31 days,
   published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective 2026-12-02.
3. Repoints `terms_id` and `privacy_id` to r10 and changes nothing else. It doesn't call `record_legal_notice_v1`,
   so the events and the derived date stay. This is the coordinator's "does not restart the notice", in data.
4. Verifies the closing state.

**Rollback:** points the record back at r9 with the same events. The r10 rows stay.

**Proof:** `legal-r10-notice.pgproof.mjs` passes **10/10** on disposable `postgres:17`. The baseline is the real
legal migrations plus the real release-2 step L SQL, giving the same state as live. The checks:
- forward;
- the stored texts hash to the catalog;
- `record_legal_notice_v1` still refuses afterwards;
- service_role reads, anon/authenticated 42501 (D-066-style runtime read);
- a re-run refuses;
- the rollback, a rollback re-run refusing, and forward again;
- the negative control before step L;
- the drift refusal.

**Live precondition (passive public read, 7 Nov 11:43Z):** `GET /rora/main/legal/catalog` `upcoming` = the r9 pair,
31 days, 15:47:40Z / 15:49:18Z, `2026-12-02`; no r10 document served (`evidence/round-226/live-legal-catalog-upcoming.json`).

**CI pin:** `backend-logic/tests/legalR10Correction.test.mjs` (9) pins:
- the noticed r9 hashes;
- r10's integrity and date;
- the exact one-paragraph diff and the changelog;
- the release selection.

**Owner:** confirm the r10 diff (the table above), then `reviewedFinalDocuments: true`. It is false now: the owner
reviewed r9, not r10.

## The current (in force) privacy text still says "beta: manual processing" → `deletion-interim` (added)

`privacy:2026-09-05` § "Your choices and rights" ¶2 says: "You can request account deletion by contacting us (beta:
manual processing)." Its bytes stay as served, and the correction is an interim notice, the same mechanism as
`safety-checks-interim`. **Added to the catalog** as `deletion-interim` (sha256 `894c96dc…8f09`). It applies only to
the current policy, so it retires when r10 takes effect:
> "You can request deletion of your account in Settings (Delete account), or contact us if that route isn't available to you. Accepting the request starts a 30-day recovery period: your content is hidden, and while signed in you can still restore the account, unless a safety restriction prevents it."
> "After the recovery period, the account is erased automatically, within 30 days, and the operator is alerted to verify the completed erasure. If a step fails, your content stays inaccessible and the step is retried. Records under a child-safety hold are kept for at least one year, and the account's erasure waits until the hold ends. This corrects the statement in this policy that deletion is processed manually."

It is shown only with the release web build the owner grants, and the owner may drop it there. No user email.

**Non-noticed copy:**
- The server's deletion responses carry no "manual" wording.
- The client's deletion screens carry none either. Its only "manual processing" strings are in
  `rora-frontend/src/pages/legal/archive/notices.json`, the historical archive, which stays as published.
- So there is nothing for android to change.

## S-09: automated detection wording

**Current wording checked:**
- The served current policy shows `safety-checks-interim`: Arachnid Shield before storage, Google Cloud Vision for
  nudity, block, sealed copy, suspension, report to NCMEC, nobody views the material.
- r9 and r10 say the same in p16 "Child safety: preservation and reports to NCMEC".

**Cloudflare edge check: `cloudflare-edge-check` (added; sha256 `3913849c…f0f7`).** It applies to the current policy,
r9 and r10 (the backups-notice pattern):
> "Public images that Cloudflare, our network provider, keeps copies of are also checked by Cloudflare's CSAM Scanning Tool against lists of known child sexual abuse material."
> "If Cloudflare reports a match, we stop serving the file and ask Cloudflare to remove its copies, then handle it in the same way as a match found at upload: we suspend the account that uploaded it, keep a sealed copy and report it to the National Center for Missing & Exploited Children (NCMEC). Nobody at Rora opens or views the material. Unlike a match found at upload, a file found this way was already public before Cloudflare's report."

- **Placement:** this is an interim notice, not r10, because r10 is deletion-only by the route decision.
- **Each claim is pinned to the S-04 intake** in `legalInterimNotices.test.mjs`: withhold, then the CDN purge, then
  the same match handler with `publiclyAvailable: true`.
- **Grant precondition:** the owner confirms Cloudflare's CSAM Scanning Tool is ON for Rora's zone before the web
  deploy that shows it. This is an owner console fact, UNKNOWN to the server. If it is off, the notice is dropped
  from the build.

**Automated NCMEC reporting (S-03) DOES change what users are told, once switched on.** This is a finding against
the brief's assumption. r9/r10 p16 say "The operator files each report to the CyberTipline" and "The file itself is
not opened or sent with the report." The S-03 reporter, when switched on:
- files automatically;
- uploads the original file bytes to NCMEC (`/upload`, `ncmecCyberTipline.js` l.255–258);
- sends the uploader's account id and username and the upload IP address and time.

While it is OFF, both sentences are true, so nothing changes now. **Staged for the NCMEC switch-on runbook** (an
interim notice on the policy then in force, published before the production credentials are set):
> "Automatic reports to NCMEC. Reports to the CyberTipline are filed automatically when a match is found. An automatic report contains the uploader's account ID and username, the IP address and time of the upload, and the file itself, sent from the upload directly to NCMEC without anyone at Rora opening or viewing it. If an automatic report can't be completed, the operator files it by hand. This corrects the statements in this policy that the operator files each report and that the file is not sent with the report."

**PhotoDNA (staged, NOT active; licence-bound wording only).** For the switch-on runbook: an interim notice added
when the three `PHOTODNA_*` variables are set. It is not in the catalog, and the test asserts no active "PhotoDNA"
wording.
> "Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material."
