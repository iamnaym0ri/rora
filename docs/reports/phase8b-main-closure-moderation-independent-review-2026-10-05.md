# Independent S2.A review

Reviewed the moderation helper's working tree at
`/home/iamnaym0ri/projects/rora-p8b-main-moderation` read-only, including the new
decision/snapshot RPCs, rollback, route/service callers, generic repository
writers, seed synchronization, portal handling and proof evidence. Exact reviewed
file hashes and timestamp are in
`phase8b-main-closure-server-2026-10-05-evidence/read-privacy/moderation-review.json`.
The implementation was still uncommitted during this review.

**One blocking finding was fixed during review.** The initial RPC restricted
Restore/Overturn by actor tier and decision ownership but allowed Clear/batch Clear
to set any currently reviewed post visible. A mod could therefore clear a root's
removal while Restore returned forbidden. This was an inherited alternate-action
bypass, still reachable through the new authoritative decision writer. It was
reported to the lead and implementer. The revised RPC applies the same locked
restore hierarchy to Clear releasing any non-visible human decision. Automatic
pending-review holds remain mod-clearable. Added tests cover mod/admin denial
against a root's removal/quarantine/hide, batch denial, own-mod success and
admin-over-mod success. The helper's refreshed proof reports **19/19 PASS** at
2026-10-05 06:10:57Z; this reviewer inspected those results, not independently reran
the helper's tests.

No further blocking release-path finding remained in the reviewed revision:

- Displayed content and version come from one database statement snapshot.
- The decision locks the post then moderation row and compares the reviewed token
  after waits; it cannot release a newer unseen edit or overwrite a changed
  moderation decision with a stale token.
- Replays require the same actor, exact request and unchanged resulting snapshot.
  Decision state, moderation event and privilege audit commit together.
- Classification and appeal overturn use the same precondition; unversioned legacy
  classification fails closed. Generic repository post release/restore paths refuse
  to bypass the reviewed transaction. Seed approval cannot release an independently
  held promoted post.
- Existing automated compare-and-set writes lose to a newer human decision; the
  helper proves a real worker scan discards its delayed result. A later edited
  revision can install a new hold.
- Old portal writes receive 428 until the new detail view supplies a token; stale
  views receive 409 and can reload. No phone/shared-app contract changes are needed.

An additional nonblocking audit duplication was also fixed. Initially the
post-appeal replay deduplicated its transactional appeal event/content-restored
decision but the outer HTTP route asynchronously recorded `APPEAL_OVERTURNED`
again. The service now passes its replay result through an internal callback and
the route skips that duplicate audit; the public response stays unchanged. This
reviewer inspected the changed code and the new assertion counting both audit
streams once. The refreshed helper proof remains **19/19 PASS** at
2026-10-05 06:12:05Z. Both review findings are closed in the reviewed source.

This was source/evidence review only. Portal build/browser behavior, combined
metadata migration behavior, production deployment and physical devices remain
the lead's separate verification responsibilities. No target-tree, schema,
production, portal-build or device mutation was made by the reviewer.
