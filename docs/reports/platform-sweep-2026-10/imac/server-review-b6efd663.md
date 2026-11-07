# Round 2.2.6 unresolved-retry correction — review pass

Reviewed exact `b6efd66366ff46a530fce2b16cbb3d2073958bab`, fetched from
`origin/server/platform-sweep-226`, as a delta from
`68448e90d8b025b2363a3c0d180c401d5f429b9b`. Input #2169; execution
`imac-mw6g4bxy-961ti`; task `imac-review-server`. Documentation parent:
`58348271f4f9dd0e566748a2b988c27b957b880d` on `ios/platform-sweep`.

**REVIEW PASS at source/fixture scope**, applying the current standing server-only
CI disposition. PS-SAFE-API-756 moves to `fixed-unverified`. Accepted 757–762,
the binding fold/115, and all unrelated facets carry from their prior reviews.
No remaining code defect was found in this delta. This verdict does not claim
live migration application, provider verification, phone observation or release
completion.

## 756 correction and verification

The service now records an owner/media read failure in the intake's existing
state: `open` stays open, and `unresolved` stays unresolved. Migration 45 allows
that unresolved failure update under the existing live claim, increments the
counter, records the failure and releases the claim. Evidence identity, owner
state and handling start are retained. The forbidden unresolved-to-open
transition remains forbidden. Replacement still requires an absent recorded or
fallback row, a new ID and the settle window. Claim duration remains 600 seconds.

`incomplete()` returns the incremented counter only after the state update
succeeds; on an unconfirmed update it returns the previously known counter.
The new transition does not reopen an ambiguous handler outcome. No authorization,
grants, reporting, legal text or native/client behavior changed in this delta.

Independently ran the supplied Cloudflare service/route suite: **21/21 pass**.
Reran the four #2167 fixtures: the two earlier corrected-case checks still pass;
the two retry-defect assertions fail because their old indefinitely-incomplete
outcome no longer occurs. Updated independent positive assertions for both owner
and media read failures pass (**2/2**):

- Initial unresolved attempt keeps its evidence ID with counter 1.
- The subsequent failed read saves counter 2 and releases the claim.
- The next failed read reaches recorded manual handling with counter 3 and one
  owner alert.
- A further paste returns the terminal manual outcome. The handler runs once,
  the alert runs once, and no unresolved-to-open call occurs.

All external interfaces are mocked and payloads are generated benign text.
No request reached NCMEC, Cloudflare, production storage or an email recipient.
One initial fixture setup omitted the portal source needed by a source-assertion
test; extracting that exact source directory resolved its ENOENT and the suite
then passed. This was an archive setup issue, not a product failure.

## Migration, bindings and CI

Migration 45 is sensitive child-safety state work and remains unapplied. Its
SHA-256 is `ea0750fee13516aacbc6763962fc672ed22a5ca912f9fae60c10584ab33404c1`;
rollback is unchanged at
`8c35c5d0338bb2e44b34c044824ffdf3785d59725e6283af776a4349190fb63d`.
The peer **PG17 15/15** proof was read and reviewed, not independently executed
on this Mac. Its added case proves the failure note, retained evidence ID,
counter increment, released claim, required reason, refused unresolved-to-open
transition, restarted settle window and reachable manual state. Prior concurrent
intake, runtime service-role read/RPC, denied API roles and data-preserving
rollback proofs carry. Live catalog and D-066 runtime reads remain server release
steps under the owner's grant. Migrations 43/44 and legal L10 are unchanged.

Peer whole Vitest **4793/4793** is attributed, not rerun. The exact backend
lockfile still matches the isolated dependency cache. `release.json` and all
bound paths are unchanged from 68448e90: the existing 357-binding composition
proof with Android `7cffda6c` carries, and `activationAllowed=false`.

Exact-head CI is complete. Baseline run **42377627349** has three green jobs;
Frontend Lint And Build fails solely on the three folded Android bindings:
MainShell, FeedSection and verseNav. Secret Scan run **42377627347** has both
jobs green. This satisfies the **current standing round 2.2.6 server-only
disposition**. Public Schema Exposure Gate is configured skipped; the four
Backend Suites jobs do not run on this role branch. No claim that those jobs ran
here. Android's combined client-source and the release-source still require
every required hosted job green. No guard or workflow changed.

## Handoff and limits

Android may incorporate this source once and complete A-07/client-source gates.
Server may use this exact review for assembly after the remaining source/review
gates. The source review has no unresolved code request. Live application and
verification, owner r10 approval, Cloudflare console confirmation, actual NCMEC
test credentials and the separately recorded S10 uncertainty retain their prior
dispositions. PhotoDNA and automated reporting remain OFF. The batch stays open.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero. Skills used: none.
No product edit, build, install, phone interaction, production action, environment
change, provider request or user email. Five inherited untracked entries preserved.

Report: `/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-b6efd663.md`

Evidence: `/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-b6efd663/`
