# Does r19 / r12 assume a person verifies? Yes, in two sentences. The smallest text diff (for the owner)

Both texts (effective 2 December 2026) still say the operator is alerted to verify every erasure. Since 2.2.19z.4 an
automatic check verifies each completed erasure and the operator is alerted only to what it finds or cannot confirm.
The requirement itself (`retained_copies`: "copies outside the database (backups, local) checked when an account is
erased") does not say who checks.

## Privacy Policy, "Retention, deletion and remaining copies" (r19 section 12)

- **Now:** "The account is then erased automatically, within 30 days after the deadline: the records that mention you
  are handled by fixed rules, and the operator is alerted to verify the completed erasure and to check copies held
  elsewhere."
- **Proposed:** "The account is then erased automatically, within 30 days after the deadline: the records that mention
  you are handled by fixed rules, and an automatic check then verifies the completed erasure and copies held
  elsewhere, alerting the operator to anything it finds or cannot confirm."

## Terms, "Leaving, deletion and continuing works" (r12 section 19)

- **Now:** "After the deadline, restoration is no longer available: the account is erased automatically within 30 days
  after the deadline, and the operator is alerted to verify the erasure and check related copies."
- **Proposed:** "After the deadline, restoration is no longer available: the account is erased automatically within 30
  days after the deadline, and an automatic check verifies the erasure and related copies, alerting the operator to
  anything it finds or cannot confirm."

## Changelog line (both documents, if adopted)

"An automatic check now verifies each completed erasure and the copies held elsewhere; the operator is alerted only to
what it finds or cannot confirm (see ...)."

The older changelog lines ("Account erasure now runs automatically ..., and the operator is then alerted to verify the
result") describe an earlier version and stay as they are.

## What adopting it takes

A new record (privacy r20 + terms r13) on the r19 pattern, same 2 December date, no notice if the owner agrees (it
describes the same protection, now systematic, and asks nothing new of users), before arming on 1 December. Leaving the
texts as they are is also accurate enough in substance (the operator is alerted when anything needs a person), but not
literally: there is no per-erasure alert any more.
