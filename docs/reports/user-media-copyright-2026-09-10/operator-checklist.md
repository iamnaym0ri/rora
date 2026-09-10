# Copyright handling with the existing case tools

Use `rora-contact@rorasocial.com`. Operator: Joshua Nyamori (naym0ri).
This procedure does not establish DMCA registration or a finding of infringement.

1. Receive the message in the restricted mailbox. Create a case immediately and record the actual receipt time. Save correspondence/evidence outside Git in restricted encrypted storage. Do not put message bodies, addresses, phone numbers or image copies in CLI arguments or the case index.
2. Review the work, exact challenged use, authority, contact, signature, good-faith and accuracy/perjury statements. Consider applicable exceptions. Use `request_information` with a sent-message reference for missing information; a safety issue may need action independently.
3. Use `restrict` only after review. Identify the actual table, row and, where appropriate, one object. Resolve all other current uses before deciding scope. `owned_media_objects` scope is reserved for independent/operator objects. Ordinary uploads remain user-directed even when an administrator happens to upload them in an ordinary account role. The tool records the actor and queues the existing namespace purge. It does not delete shared files or change a safety decision.
4. Prepare the `uploader` draft, review it, send through the existing mailbox, then record `notify_uploader` with the actual delivery reference and time. Include the affected use and reason; avoid unrelated claimant information. Draft generation alone is not delivery. No mailbox messages are sent by the CLI.
5. Check the original and all known Rora-controlled variant URLs after purge. `record_purge` records durable worker progress, not proof of absence; keep the actual HTTP observations as `removalRef`/`copiesRef`. A failed purge remains pending. Do not promise recall of independent downloads. Access restriction is immediate at the authority; account recovery does not postpone it.
6. Assess a counter-notice's signature, removed material/location, perjury mistake statement, name/address/telephone, jurisdiction consent and agreement to service. Record its **actual valid receipt**, not the later review date. Supply a reviewed holiday list and calendar reference. `counter_notice` computes the 10–14 business-day window in America/Chicago, preserving local time across DST. Changing correspondence cannot restart it.
7. Forward a valid counter-notice to the original notifier with the required identifying/contact information. Explain the restoration window and court-action route. Record the actual send as `forward_counter`. Check the inbox and current case before restoration. Record a reviewed filed action seeking an order against the same subscriber/activity as `court_action`; a threat or complaint alone is insufficient. A late qualifying court notice reimposes the copyright layer if already released.
8. Within the window, use `review_restoration` after checking court correspondence, current audience and independent restrictions. There is no automatic restoration timer. This releases only this case's copyright restriction; current safety, deletion, audience and other copyright decisions still govern delivery. An overdue case is escalated, not silently abandoned. Explain any separate restriction to the user.
9. Use `repeat_review` to record examined case references, mistakes/counter-notices, proportionate outcome and any separately authorized account sanction reference. Apply an appropriate suspension/termination through the existing moderation controls when justified. Unexamined complaint counts never trigger a sanction. Accommodate qualifying standard technical measures; escalate a proposed technical measure for review instead of bypassing it.
10. Review private evidence within the recorded review date. The initial media hold expires after 90 days; it never permits delivery. `review_evidence` can explicitly release it or set a justified expiry no more than 90 days ahead with a review before that expiry. It is audited and is not renewed by ordinary case viewing. Expired holds stop blocking cleanup. Active delivery restrictions do **not** expire merely because evidence retention ends.
11. Close only after notification/follow-up and actual controlled-copy evidence. Remove unnecessary mailbox/evidence copies and record minimization/preservation assessments. Closed case indexes use the existing 90-day rights-record limit and a review within 30 days. The existing case watcher/pruner covers copyright. An active minimal enforcement record remains while it is needed to keep a restriction effective; released database restrictions expire after 90 days. This is not permission for an indefinite correspondence archive.

## Command

Create a `0600` JSON input outside the repository. `directory` must be the existing private encrypted case directory. `actorId` is an active root/admin **privileged account UUID**, not an ordinary user ID. Run from the canonical checkout:

```bash
node backend-logic/scripts/copyrightCase.mjs --target=production --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env --input=/absolute/private/copyright-action.json
```

First input shape (replace references/actor/directory and use the actual timestamp):

```json
{
  "operation": "receive",
  "actorId": "PRIVILEGED-ACCOUNT-UUID",
  "directory": "/absolute/private/cases",
  "receivedAt": "ACTUAL-ISO-RECEIPT-TIMESTAMP",
  "messageRef": "restricted-mailbox/notice-reference",
  "contactRef": "restricted-mailbox/claimant-reference"
}
```

Subsequent actions add `caseReference`, `assessmentRef` and a future `reviewAt`. `restrict` adds `validReceivedAt`, `use: {"sourceTable":"rora_posts","sourceId":"ROW-ID","objectId":null}` and operator-reviewed booleans in `assessment`: `signature`, `work`, `location`, `contact`, `goodFaith`, `accuracyAndAuthority`.

`draft` accepts `kind`: `information`, `uploader`, `claimant`, `outcome`; output stays in the private directory. Delivery actions add `deliveryRef` and `sentAt`. `counter_notice` adds `validReceivedAt`, `messageRef`, `calendar: {"timeZone":"America/Chicago","holidays":[],"calendarRef":"restricted/reviewed-calendar"}` and assessment fields `signature`, `removedMaterialAndLocation`, `perjuryMistakeStatement`, `nameAddressPhone`, `jurisdictionAndService`. The empty holiday list is an example, not an instruction to ignore actual holidays.

`court_action` adds `receivedAt`, `messageRef` and assessment fields `filedAction`, `seeksOrderAgainstChallengedActivity`, `sameSubscriberAndUse`. `review_restoration` requires `courtInboxChecked`, `currentAudienceChecked`, `independentRestrictionsChecked`. `review_evidence` adds `until` and `reviewAt` (both at/past present for release, or bounded future dates for preservation). `close` requires `outcomeRef`, `responseRef`, `removalRef`, `copiesRef`, `minimizationRef`, `preservationRef`, and a retention `reviewAt` within 30 days.

A crashed filesystem case-index lock requires operator inspection of the last snapshot and database audit before repair. Do not steal a live lock. Authority writes are idempotent for the same case/use/assessment, so a lost snapshot write can be reconciled without extending the evidence expiry.

Sources: [Copyright Office notice/counter-notice guidance](https://www.copyright.gov/512/), [17 U.S.C. §512](https://www.copyright.gov/title17/92chap5.html#512).
