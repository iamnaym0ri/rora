# Restricted records, privacy responses and operating checks

These tools are implemented and tested against the captured full production schema. The essential defaults are owner-approved in owner-decisions.md. Each actual request still requires an identity/preservation assessment; the tools do not supply staffing or proof of delivery. Keep real case material outside Git on encrypted restricted storage; the tools enforce 0700 directories/0600 files but filesystem mode is not encryption.

## One assessed request

Use `node -- backend-logic/scripts/legalAdminRecords.mjs --target=production --env-file=/absolute/private/backend.env --input=/absolute/private/operation.json`. The input itself must be 0600. It validates the production host/database and sends no mail. Use an actual root privileged account UUID and the account subject ID from a properly verified request. Never put identifiers, addresses, passwords, TOTP, raw text or connection secrets in CLI arguments, shell history, screenshots or public reports.

Each operation uses its own private JSON input. Required shapes:

```json
{
  "operation": "create-task",
  "actorId": "ACTUAL_ROOT_UUID",
  "purpose": "privacy_request",
  "userId": 123,
  "caseReference": "private:case-reference",
  "identityReviewReference": "private:completed-identity-review",
  "expiresAt": "ACTUAL_SHORT_FUTURE_EXPIRY",
  "directory": "/absolute/private/case-provision"
}
```

The uppercase values and 123 above are explanatory examples, not runnable approvals or a real subject. `task.json` holds the new assigned task. `retention_review` can omit `userId`; it requires a root actor and a documented review task. Use `inventory` with that task to collect metadata-only note/audit/audience review candidates, keyset-paged without silent 1,000-row truncation.

For the request, supply `operation: retrieve`, the returned `taskId`, same `actorId`/`userId`, and a new private `directory`. This writes all current candidates and an unreviewed `assessment.json`. The product account export is a separate input: review all 32 flow categories in the existing inventory, not just these three administrative stores. Candidate membership does not itself authorize disclosure.

Review each candidate in `assessment.json`: set `state: reviewed`, an identity review, third-party review and assessment reference, the response explanation, and one `disclose`, `redact` or `withhold` decision with its basis. Only explicitly entered `disclosureText` is included for disclose/redact. Do not paste raw staff/reporter identities or private correspondence into a response without the appropriate assessment. Supply `operation: prepare-delivery`, the same scope/directory, and an `expiresAt` at most seven days in the future. The script fetches a fresh database snapshot and rejects changed/new/missing candidate hashes. Success prepares encrypted bytes and a separate key with a durable audit entry; it remains `prepared_not_sent`. Failed audit/commit removes newly created delivery artifacts.

The owner must use the identity-checked delivery arrangement, send the key through a different agreed channel, and record actual delivery, receipt/failure, response/review route and relevant deadline. Do not put the artifact or key on a public URL or send both together. A successful encryption test is not a fulfilled privacy request.

## Correct, redact, remove or hold an individual record

Use `operation: review` with a current task/actor/subject plus:

```json
{
  "review": {
    "kind": "note",
    "key": "ACTUAL_RECORD_KEY",
    "hash": "CURRENT_CANDIDATE_HASH",
    "action": "redact",
    "replacement": { "body": "Individually reviewed replacement text" },
    "control": {
      "purpose": "rights_compliance",
      "assessment_reference": "private:actual-record-assessment",
      "review_due_at": "ACTUAL_REVIEW_DATE",
      "expires_at": "ACTUAL_EXPIRY"
    }
  }
}
```

Kinds are `note`, `audit`, `audience`; actions are `retain`, `correct`, `redact`, `remove`, `hold`, `release_hold`. An audit replacement must explicitly assess its `payload`, `target_id`, `scope_ref` and `control_plane_actor`. An audience row is assessed as a whole; it is not automatically anonymous. Holds also require a real `hold_reference`, `hold_until` and `hold_review_at`; release must be reviewed. A concurrent edit fails the expected-hash check. `erasure_cleared: true` additionally requires a subject-specific `erasure_review_reference`; it does not follow automatically from redaction or unlinked IDs. The common account purge checks these fresh clearances, actual controlled-media removal and a valid copy review before final identity removal. Bulk SQL purge is no longer a successful erasure path.

## Prepared delivery expiry

On the actual restricted response host, use `~/.local/share/rora/privacy-cases` (0700), with one immediate child directory per response. Candidate/evidence retention remains separately assessed. `expirePrivacyDeliveries.mjs` removes expired encrypted delivery bytes and keys, not held case evidence, and reports counts/failures only.

The supplied privacy-delivery service/timer is **installed and running on the owner workstation**, with Node 22 configured, every 15 minutes. `delivery-expiry-installation.json` records the actual successful run. Its case root is currently the restricted local directory above. Inspect actual status with:

```sh
systemctl --user status rora-privacy-delivery-expiry.timer
journalctl --user -u rora-privacy-delivery-expiry.service
```

A user timer only runs while its user manager is available. Record a real always-on/linger arrangement if this host must meet expiry unattended; do not claim a laptop timer proves absence coverage. Roll back this scheduler with `systemctl --user disable --now rora-privacy-delivery-expiry.timer`; preserve any still-due delivery copies for an alternate executor. Unit verification and the four passing expiry/privacy tests do not establish that operational arrangement.

## Approved essential record closure

Use the same `legalAdminRecords.mjs` entrypoint, with a 0600 input containing `operation: closed-rights`, the root `actorId`, assigned `taskId`, `caseId` UUID, `action`, `revision` and `data`. For a privacy task, its `caseReference` must be exactly `RORA-` followed by that UUID; an assigned root retention-review task can assess records across cases. No ordinary staff/public table access is granted.

For `action: close`, provide actual ISO `received_at` and `closed_at`, `outcome` (`fulfilled`, `partly_fulfilled`, `denied`, `withdrawn` or `corrected`), and short restricted references `basis_reference`, `response_reference`, `minimized_reference`, `preservation_review_reference`. The last two attest to completed individual minimization and applicable-law review, not automatic mailbox access. If a specific mandatory preservation rule applies, include `hold_reference`, `hold_review_at` and `hold_until` **in that same close operation**. The minimal index contains no birthday, name, email, subject ID or correspondence body. It uses closure +30 days for review and +90 days for expiry.

Subsequent `review`, `remove`, `hold`, `release_hold`, `reopen` and `reclose` operations require the latest revision. Review/removal/hold release/reopening need a new `reason_reference`; reclosure also needs a new minimization and response reference and outcome. Viewing or review never restarts closure/recording clocks. A real reopening and explicit reclosure are recorded separately. A late review stays identifiable as late. Wrong actor, stale revision and malformed data roll back. A hold remains restricted and needs explicit release; reaching its review date is an alert, not automatic release.

Routine audit details use recording +30 days and an initial necessity review by day 14. The actual new-writer trigger remains in the application transition; approved preparation does not alter old running audit writers. New source minimizes credentials, correspondence and other raw payload details. Historical unassessed records use the original inventory/review process; no bulk historical purge was executed. The compatibility amendment's bounded functions can run safely on empty/reviewed stores; production backend periodic execution awaits matching deployment. Separate assent, erasure/restore tombstones, mailbox copies and backup schedules are not collapsed into this rule.

## Private case index and deadline watcher

The existing case workflow now minimizes a newly assessed closed privacy index, removes its earlier index snapshots, and expires it at closure +90 days when no hold remains. `closeCase` requires `minimizationRef` and `preservationRef` for that category. `reopenPrivacyCase` requires a new reason and fresh contact/message references. Those references belong only in the private index. Other historic/safety case classes are not swept under the privacy default. Database index and private index/mailer evidence must be reconciled by the operator; neither tool claims to erase Gmail correspondence.

`rora-legal-case-watch.timer` is installed every five minutes against `~/.local/share/rora/legal-cases`. It reports only severity/counts in the local journal; case details stay in the private register. Missing assessments, approaching deadlines, overdue work and retention reviews are actionable. Failed alert emission retries with bounded backoff; failed runs have nonzero exit and retry on the next timer invocation. OS flock prevents overlapping timer runs; a case-index lock protects atomic snapshot updates against another writer. If a process crashes while holding `.case-index-lock`, inspect the process and the unchanged index before removing that stale lock; never delete a live writer's lock merely to force a pass.

```sh
systemctl --user status rora-legal-case-watch.timer
journalctl --user -u rora-legal-case-watch.service
```

A local journal entry is not a push/email alert or proof that Joshua read it. Neither user timer is proof of always-on/absence coverage. No linger setting, rota, backup responder, new mail recipient or paid notifier was added. The owner needs an availability/alert-checking arrangement that can actually intervene within applicable deadlines, including absences. This is the remaining operational decision, not a claim that “regular checks” certify coverage.

## Actual external mail and urgent-removal drill

Resend accepted the owner-authorized harmless delivery test from `no-reply@rorasocial.com`, with Reply-To `rora-contact@rorasocial.com`. The provider's sending-only credential returned 401 for delivery retrieval; that is a scope limit. The private destination and full receipt remain outside the repository. Public evidence is `mail-drill-followup.json`. Joshua has confirmed that the original message arrived. Delivery is settled; reply, placement and return response are separate. Finish only the original reply/intake/return-response steps in closure-operations.md. Only then record actual intake, response and receipt; do not describe our outgoing message as an incoming complaint.

`urgent-removal-followup.json` records a synthetic valid-covered-notice scenario, the actual 48-hour receipt-based deadline, local logger alert and the harmless image/known-copy probe. The two origin copies were removed/denied, but the gateway still served the public cached copy; the case remains open and completion feedback is prepared, not sent. The 48-hour clock applies to valid covered NCII notices, including nonusers and known identical copies, not every support email. No real victim, account sanction or intimate image was used. The source underage/correction workflow and distinct known-under-13 handling remain separate.


September 8 closure: the private intake no longer depends on future Terms readiness; 15 targeted tests and real private CLI restart/failure/dedup checks passed. Both installed services were restarted successfully. See `closure-operations-proof.json`; no continuous availability or inbox reply is inferred.
