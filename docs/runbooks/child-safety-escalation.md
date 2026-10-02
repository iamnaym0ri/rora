# Child-safety escalation — operator runbook

**Current status (September 27, 2026 continuation): local integration proof passes; production handoff and human coverage remain open.**

> **October 2, 2026: the named child-safety contact is the account holder** (the Rora owner, operator account `iamnaym0ri`), named by the owner. Still open:
> - entering this contact in Play Console;
> - the registered external reporting channel;
> - a stated response time;
> - coverage and a backup.
Source candidate `e3fa8c09421572f90b2a4c96c5779ec6dd5dfdfe` opens internal cases through the existing SQL function
and retries a failed/missing-actor handoff without undoing removal. Supplied receipts DB-06/07 establish applied
functions/runtime SELECT; they do not prove a logged-in operational journey.

The operator must provision a dedicated active admin attribution identity through the supported account process,
deploy/configure `RORA_SAFETY_SYSTEM_ACTOR_ID` on the backend first (login, old sessions and step-up denied),
then use the same ID on the worker. Do not use the owner's root identity. See the
[consolidated action packet](../mobile/phase8a-operator-actions.md) for review, rollback and controlled verification.

The Safety screen is the internal case delivery surface; no email/pager or external referral is claimed.
HTTP allows mod viewing, admin/root case operations and root-only recording/acknowledgment of an actual referral.
SQL separately requires active admin/root and does not duplicate every HTTP root-only rule.
The local proof exercises service/SQL authority, not actual logged-in UI sessions. Case creation is not human response.


Nothing in this runbook has been exercised against a real external body, no
report has ever been submitted from Rora. The contact was named on 2026-10-02 (the account holder); the
remaining owner actions are listed at the end.

This describes what the code does and what a person has to do around it. It is
not legal advice, and it does not tell you what the law requires of you — see
*Consult the primary sources* below.

---

## The one rule

**A case is not a report.** Quarantining content, opening a case, assigning it,
placing an evidence hold and exporting a package are all *internal* acts. None
of them tells anybody outside Rora anything.

The record keeps these on two separate axes, and it is not possible to conflate
them by accident:

| Axis | Column | Values |
| --- | --- | --- |
| Internal handling | `child_safety_cases.state` | `open`, `assessing`, `awaiting_external_report`, `resolved`, `closed_no_escalation` |
| External reporting | `child_safety_cases.external_report_status` | `not_reported`, `reported`, `acknowledged` |

A case can reach `resolved` with `external_report_status = 'not_reported'`. That
is the correct record of a case that was reviewed and found not to warrant a
report, and it must stay easy to record — a process that makes "no report" hard
to record is a process that produces reports to close tickets.

`reported` cannot be set without the reference the external body issued and the
time the submission actually happened. The database enforces it
(`child_safety_cases_reported_has_evidence`), so an operator at `psql` cannot
set it either.

---

## Triage

1. **Inspect the subject's current restriction and decision.** `csam`,
   `credible_threat` and `illegal_content` are `HARD_POLICY_REASONS`: one report
   requests quarantine with no threshold. Automatic escalation requires the
   unchanged moderation revision and preserves a newer human decision. The
   report remains accepted if that guarded update loses its race.
2. **Work from the admin portal queue** (`/queue/pending`, filtered by reason
   code). Everything up to this point is the existing moderation system and is
   unchanged by Phase 7.5.
3. **Do not download, copy, forward or describe the material.** Assess from the
   queue's own privileged view. The case record has nowhere to put a
   description, a filename or a URL, and `childSafetyCase.mjs` refuses an input
   file containing any of those keys. That refusal is deliberate: if there is
   nowhere to put it, it cannot leak into a log, an email or an export.
4. **Record your assessment in the access-restricted operational store** and use
   its reference (`assessmentRef`) from here on. Everything in the case record
   is a pointer.

## Opening and assigning a case

```
node scripts/childSafetyCase.mjs --target=production --env-file=/abs/.env \
  --input=/abs/private/open.json
```

```json
{ "operation": "open", "actor": "<privileged account uuid>",
  "subjectType": "post", "subjectId": "12345",
  "assessmentRef": "<reference into the operational store>" }
```

Returns a `RORA-<uuid>` case reference. Opening is **idempotent per subject**: a
second report on the same content joins the existing case rather than creating a
second one, so repeated reports cannot multiply an irreversible action.

Assign with `{"operation":"assign", "caseReference":"RORA-…", "assignedTo":"<uuid>"}`.
The case moves to `assessing`.

Only an **active root or admin** privileged account may do any of this
(`safety_operator_required`). A `mod` can triage the queue and cannot open a
child-safety case.

## The reporting decision

**This decision belongs to the named child safety contact.** Nobody else makes
it. The named contact is the account holder (the Rora owner), named 2026-10-02. Coverage, a backup, the authenticated workflow and the deployed handoff remain open — see below.

If the decision is **not to report**:

```json
{ "operation": "resolve", "actor": "…", "caseReference": "RORA-…",
  "escalated": false, "resolution": "<assessment reference and outcome>" }
```

The case closes as `closed_no_escalation` and `external_report_status` stays
`not_reported`. The tool says so on stdout, because the two are routinely
conflated.

If the decision is **to report**:

1. **Submit through the external body's own intake.** Rora sends nothing. For
   the United States that is the NCMEC CyberTipline; for other jurisdictions,
   the relevant authority. This is a manual act performed by the contact.
2. **Record the submission that actually happened:**

```json
{ "operation": "record-report", "actor": "…", "caseReference": "RORA-…",
  "externalReference": "<the reference the body issued>",
  "reportedAt": "2026-09-23T14:05:00Z" }
```

A future `reportedAt` is refused (`report_time_must_be_actual`). Recording the
same submission twice is a no-op, not a second report.

3. **Record the acknowledgment when it arrives:**
   `{"operation":"acknowledge", "caseReference":"RORA-…", "acknowledgmentReference":"<theirs>"}`.
   This is refused unless the case is already `reported`.

## Preservation

Evidence holds are placed **after** a report is recorded, not before:

```json
{ "operation": "preserve", "actor": "…", "caseReference": "RORA-…",
  "objectId": "<owned_media_objects.id>", "assessmentRef": "…",
  "reviewAt": "2026-10-23T00:00:00Z" }
```

This calls `preserve_safety_media_v1`, which predates Phase 7.5 and is stricter
than anything written here:

- **Retention is derived, never chosen.** `expires_at = reported_at + 1 year`,
  pinned by a CHECK. There is no indefinite hold to request and no period for an
  operator to invent.
- `review_at` must be within 30 days and no later than expiry. It is the date
  somebody looks at the hold again, not the date it lapses.
- It refuses an object whose removal has already started, and it touches the
  storage fence so ordinary cleanup cannot delete the bytes underneath it.
- Placing the same hold twice is idempotent.

**How this interacts with deletion.** `accountCopyInventoryService` counts
unexpired rows in `safety_media_holds` and reports the account as *retained*, so
`runCleanupPrerequisites` will not let a purge complete while a hold is live.
That is the intended behaviour: ordinary account cleanup cannot destroy evidence
under a valid hold. Unrelated data still deletes normally, and the hold releases
on its own schedule — `prune_safety_media_holds_v1` runs as a scheduled
essential job and removes holds whose preservation period has elapsed.

**Never clear a hold to make a deletion test pass.** If a deletion is blocked by
a hold, the hold is the answer and the deletion waits.

## Resolution

```json
{ "operation": "resolve", "actor": "…", "caseReference": "RORA-…",
  "escalated": true, "resolution": "<assessment reference and outcome>" }
```

Resolving does not touch `external_report_status`, and does not release holds.

Check any case at any time with `{"operation":"show","caseReference":"RORA-…"}`,
which reports the two axes and the number of live holds.

---

## What is still missing, and who owns it

| Gap | Owner |
| --- | --- |
| **A named child safety point of contact**, in Play Console and internally. Play requires a named individual before certification. **Named internally on 2026-10-02: the account holder.** Still to enter in Play Console. | Account holder |
| **A registered reporting channel** with the external body, and the credentials or account needed to submit. The submission is manual and the account is not Rora's to create. | Account holder + the named contact |
| **A stated response time.** Define a response target consistent with applicable obligations and staff it before publishing an SLA. No response coverage is attested here. | Owner |
| **Coverage.** One contact is a single point of failure for a duty that does not pause. | Owner |
| **Fresh catalog/runtime verification.** Phase 8A's September 26 receipt records `child_safety_cases` and its opening/reporting functions applied; its later report also records the panel-action functions applied. Do not reapply from this old checklist. The continuation supplied DB-06/07 resolves catalog/grant observations; authenticated operational workflow remains open. | Operator |

## Consult the primary sources

Re-read these before acting; requirements move, and a reporting duty is not
something to infer from the existence of a report reason in a dropdown.

- Google Play Child Safety Standards: https://support.google.com/googleplay/android-developer/answer/14747720
- Google Play CSAE policy: https://support.google.com/googleplay/android-developer/answer/9878809
- NCMEC CyberTipline: https://www.missingkids.org/gethelpnow/cybertipline
- Apple App Review Guidelines §1.2: https://developer.apple.com/app-store/review/guidelines/

## Testing this process

Use `tests/childSafetyEscalation.pgproof.mjs` against an isolated database. It
runs the genuine functions with synthetic fixtures, inside one transaction that
is rolled back, and sends nothing anywhere.

**Never use real material to rehearse this.** Do not search for it, do not
download it, and do not forward it. The fixtures in that proof are obviously
fake strings, and that is the standard.

/Users/josh/Downloads/roraDev/2026-09-27-phase8a-continuation/child-safety-escalation.md
/Users/josh/Projects/rora/docs/runbooks/child-safety-escalation.md
