# Latest legal documents and reader dates — September 10, 2026

Both newer approved documents are already committed in `shared/legal/catalog.json`:

- Privacy Policy: `2026-09-09.r6`, last updated **2026-09-09**.
- Terms of Service: `2026-09-08.r5`, last updated **2026-09-08**.

This change adds direct links from the current Privacy/Terms pages to their respective latest readers. Each latest reader now explicitly displays its revision date as “Last updated,” separately from its effective-date status. The exact approved document bodies, hashes, catalog selections and acceptance behavior are unchanged. A September 10 code change does not change when the document wording was last revised.

**Neither new version is ready to become current yet.** The [read-only production check](activation-status.json) found `published_at`, `notified_at` and `effective_date` unset in `legal_upcoming_notice`. The existing owner-approved [notice plan](../legal-release-execution-2026-09-07/notice-timing.md) measures 30 calendar days from the later of actual publication and notice delivery. This is the existing release plan, not a newly asserted statutory deadline. The check also lists unresolved prerequisite flags; it does not establish that each underlying system has newly failed.

Pushing this work will ship the latest readers and their accurate revision dates. It will **not** silently substitute the upcoming documents for the current ones or invent an effective date. Publication/delivery must be recorded, the notice interval must elapse, and activation readiness must be reconciled before the coordinated catalog activation. No email was sent, database selection changed or document acknowledgment fabricated in this task.

Validation: the existing approval harness matched Privacy r6's three additions exactly and confirmed the approved Terms identity/hash. The staged production build and document-reader smoke checks are recorded alongside this report. Only the two reader components, their source-integrity bindings and this task's evidence are committed here. The previous media/copyright implementation is committed as `6beda3486adb9aea439b6815cf63a694c75e8ade`. Other workspace changes remain outside these commits.
