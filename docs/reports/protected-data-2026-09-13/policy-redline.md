# Exact proposed Privacy additions (r8)

Base: privacy:2026-09-12.r7:8724ced99a5003a0 (the r7 candidate, itself unapproved; r8 contains r7's four paragraphs unchanged). Proposed immutable document: privacy:2026-09-13.r8:ce00cce6fef49cc2 (SHA256 ce00cce6fef49cc22c2c14d6e422a764ffeed55c1213c6b611c41862bdc9452b). All existing paragraphs and all Terms clauses remain byte-for-byte unchanged. No historical accepted body, selection, approval flag, publication timestamp or assent is changed by registering this candidate.

If r7 is approved on its own, these three paragraphs need their own approval as a later revision; if r8 is approved, it covers both. Neither is in effect until the owner completes the notice and selection steps in release-checks §6 of the risk remediation report.

## Information observed or derived during use (p3)

Append after the existing final paragraph:

+ Rora keeps operational counts of accounts: how many exist, how many were registered or deleted on each day, and an estimate of how many were recently in use derived from retained sign-in sessions. These counts are used to operate the service and are not used to profile you. Platform staff who may already look up accounts can also see the newest accounts by handle. This is separate from the paused audience measurement described above and does not use birthdays.

## Retention, deletion and remaining copies (p10)

Append after the existing final paragraph:

+ Encrypted recovery copies of the database, stored files and service configuration are taken on a schedule and kept for a limited number of days so the service can be restored after a failure. Each copy is encrypted to a key that is not stored with it. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service; the copy itself remains until it expires. Recovery copies are a retained copy in the sense of this section.

## International processing and security (p12)

Append after the existing final paragraph:

+ Some stored information is additionally protected on the server, including sign-in session records, verification codes, invitation links and, as this protection is rolled out, account email addresses and birthdays. This protection reduces what a copy of the database alone would reveal. It is not end-to-end encryption: Rora’s own systems can read this information to operate the service, and it does not replace the access limits, retention limits and audience choices described elsewhere in this notice.

These paragraphs describe verified coverage and limitations. They do not say "all information is encrypted", "only you can read your messages" or "deleting your account immediately removes every copy", because none of those is true of the delivered system.
