# Notice and activation — Terms r5 / Privacy r6

Both documents are owner-approved: Terms r5 with its T19 on September 8, and
the exact Privacy r6 wording on September 9 (`owner-approval-2026-09-09-privacy-r6.json`,
verified by `harness/verify-privacy-r6-approval.mjs`). Publication, delivery and
effective dates remain **unset**, and are meant to be — they are derived from
events, not chosen in advance.

## The order, and why it no longer conflicts

The earlier plan published and emailed first, then rolled out the app 30 days
later. The owner then required the email to follow a working deployment. Those
two instructions only conflicted because one gate answered the wrong question:
ordinary requests were made to depend on whether the *future* pair could be
activated, so a deliberately-future policy date read as an outage.

Separating serving from activation removes the conflict without shortening
anything:

1. **Deploy.** The app serves the documents it shows — Terms `2026-03-12`
   unchanged, Privacy `2026-09-05`, which is the live March text plus the two
   disclosures the new code makes necessary (a date of birth is collected, and
   checked against the minimum age) and the working contact address. No new
   obligation is imposed on any existing holder, and disclosure precedes
   collection. Account flows work.
2. **Publish.** Terms r5 and Privacy r6 are already in the deployed bundle as
   immutable, readable, **not in effect** records at `/legal/upcoming`, named on
   the current documents and in the legal history. Reading records nothing. That
   route is registered at the top level, so the email link answers a signed-out
   reader on a cold visit.
3. **Notify.** The authorized notice in `changes-notice.json` goes to the
   refreshed recipient list once the deployment is verified and the link is
   fetched and checked.
4. **Record.** `record_legal_notice_v1(published_at, notified_at)` writes both
   events and derives the date. Nothing else may write it: a date cannot exist
   without both events, an event cannot be in the future, and it cannot be
   recorded twice.
5. **Activate**, after the interval, with `activateLegalCatalog.mjs` and its
   own prerequisite and ledger gate. Separate Terms agreement and Privacy
   acknowledgment remain required and are never backfilled.

## The interval

**30 calendar days**, the owner's approved plan — a reasonable-notice choice,
not a statutory minimum. The current March 12 Terms promise reasonable notice of
material changes including in-app notice, with no day count; current Privacy
promises an updated date and in-app notice. The cited GDPR and DSA provisions do
not prescribe 30 days. The after-deployment email instruction changes the order,
not the length.

Measured from the **later** of actual publication and actual recorded delivery,
then rounded **up** to the next 00:00 UTC — because the runtime gate compares a
UTC calendar date, and using the midnight inside the interval would cut the
notice short by up to a day. Rehearsed: an 18:00Z event thirty days out lands on
the following date, while an event that is exactly 00:00Z thirty days out uses
that date unchanged. Failed or unreachable deliveries are assessed individually;
provider acceptance is not receipt. A material body change after publication
needs a fresh immutable identity and a fresh assessment of renewed notice.

## Recipients and channels

1. Existing affected account holders, including dormant ones with ongoing
   contractual and privacy interests. Refresh the count from a restricted query
   at send time — 40 was a closure observation, not a current total. Deduplicate
   verified destinations, respect closing, restricted and safe-contact states,
   and keep the export out of Git. This is a service-change notice, not
   marketing.
2. The established Rora transactional sender, Reply-To
   `rora-contact@rorasocial.com`, with the exact authorized subject and body
   from `changes-notice.json`. The only permitted substitution is the verified
   link. Attempted, provider-accepted, delivered and bounced are recorded
   separately; the sending-only key cannot read events, so that scope is stated
   rather than assumed.
3. The in-app notice, which is part of the deployed experience rather than a
   separate artifact: the current Terms and Privacy pages carry it, the legal
   history marks the upcoming records, and `/legal/upcoming` shows the same
   documents and the same date the email states — read from the recorded event,
   so the two cannot disagree.

The prepared static package under
`../legal-completion-2026-09-06/refinement/release/notice-package/` is retained
as evidence but **is not the adopted route**. The in-app route serves the same
approved bodies, works for a signed-out cold visit, shows the recorded date
without a second deployment, and needs no separate host routing or `_headers`
mapping.

Nothing here supplies a date, authorizes delivery, or records agreement.
