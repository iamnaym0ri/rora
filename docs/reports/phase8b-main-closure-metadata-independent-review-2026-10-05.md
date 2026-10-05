# Independent S2.B and migration review

Read-only review began at integrated Main `38944cbefe12254100f31132e0b3bfb1d63fc75f`
and continued through the migration runner at `3f12515b` and metadata follow-up
`6ebd6909`. Exact reviewed file hashes are recorded in
`phase8b-main-closure-server-2026-10-05-evidence/read-privacy/metadata-review.json`.
No remaining blocker was found in this bounded source/evidence review after the
three findings below were corrected.

**Public share preview leak, fixed.** The Verse share resolver read recipe
metadata directly using the service role and checked public audience only.
Unlike the Main branch, it omitted the shared post authority. Held titles,
excerpts and other recipe prose could therefore enter public share JSON and
crawler metadata. The follow-up applies `accessiblePostReference(id, null)`
before projection and builds the preview from the returned current row. It
therefore uses the existing anonymous audience, moderation, lifecycle and
classification checks, and cannot fall back to the earlier raw snapshot.

**Lost-response retry feedback, fixed.** Showcase create replay and
Reader/Showcase edit replay could omit `review` after a held write because the
edit gate now saw unchanged content. Retry feedback now reads current moderation
subject state. It reports a pending hold while avoiding a false hold after human
clear or worker release, even when old gate metadata remains. Unavailable state
propagates failure rather than a misleading successful publication response.

**Partial migration application, fixed.** The initial runner committed each SQL
file separately. Failure of the second left the first installed and prevented a
normal baseline retry. The revised runner verifies and removes exactly one
standalone transaction wrapper from each known file, then applies both under one
transaction with catalog/grant checks before commit. Its rehearsal deliberately
fails before commit and verifies exact baseline restoration. Notifications remain
transactional. The apply receipt also records encrypted backup bytes/hash,
linking the lead's separately retrieved, decrypted and restored recovery point;
the runner itself does not perform that recovery validation.

The policy and compatibility review confirmed:

- Public prose uses explicit persisted-field allowlists and the served policy;
  trusted recipe/resource identifiers and source code are excluded. Normalized
  creates and merged edits are screened before writing. Required-check failures
  hold, and approved edits do not release an existing hold.
- API and worker use the same ordered public prose in source digests. Existing
  no-prose digests are preserved. Unicode parity and stale-metadata release
  refusal are covered. API and worker must roll out together; old or mixed
  metadata-bearing holds can require current re-screening or human review.
- Showcase SQL commits prose and gate atomically, preserves accepted old patch
  shapes, CAS, feature semantics and service-role grants, and excludes held
  content from summary facets/counts. Apply-twice and exact rollback are proved.
- Typed Reader/Showcase lists, detail and saved previews filter before prose
  projection. Their paginated reads advance using the consumed raw page. Media
  access rechecks moderation. Candidate/detail SQL excludes nonvisible posts;
  Discovery ranking fails closed per candidate. The bounded trace found no
  additional direct public recipe-prose leak after the share correction.

Evidence inspected, not independently rerun by this reviewer: metadata helper
94/94 combined tests (79 handler/read/share tests and 15 existing Verse authority
tests), 71 field/worker assertions, 10/10 restored-schema SQL proof; lead combined
migration rehearsal at 2026-10-05 06:17:11Z and successful live catalog preflight.
Share resolver tests mock its shared-authority boundary; the separate real
authority composition and moderation-read tests cover that boundary's behavior.
The combined rehearsal covers current approval, a metadata edit re-hold, stale
approval refusal, current reapproval, atomic audit, rollback, reapply and injected
transaction failure. This review also made a read-only catalog query against the
disposable restored template to confirm legacy recipe read boundaries.

Production deployment, live runtime verification, portal/browser acceptance and
physical-device acceptance remain the lead's responsibilities. This reviewer
changed only this report/evidence in the privacy worktree and made no target
source, production, database, build or device mutation.
