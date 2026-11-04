# Server review — 2.2.5 permission fixtures and hosted CI

PLATFORM-SWEEP r3 / imac-review-server / imac-mw1ufsei-id0z4.
Input #1985, message9967bb58-1d0c-422e-895c-3587b45a1d7c.
Source: `83dcb9dc99fa000e42ba30e56edc3aaf6a3bf306`, server/platform-sweep-22-r.
Receipt: `e8a1cd7de1563fed42843d0f039d473b0d42da56`, documentation only.
Review base: `1411632c32059fc8865cc54895d19303249fed7a`, accepted source/fixture
facets in #1969, documentation1b7049fd3322054f2bb067e9d8a0791e33898e6f.

## Disposition

**REVIEW-PASS on83dcb9dc, with the approved server-only CI fold exception.**

The runtime, migration, workflow, legal binding and frozen baseline trees are
unchanged from the accepted source. This review is limited to the explicit
permission fixtures, their touched command-supply checks and exact-head CI.
R225-CI-1 is resolved for source review under the coordinator's approved
server-only exception. This does not establish release readiness or waive a
required job on the eventual combined release.

No new product defect or register finding is identified. PS-FUNC-API-083/084
and PS-SEC-CI-102 remain fixed-unverified overall; their fixture/independent CI
facets advance. PS-3.01 and PS-3.11 remain in_progress. The earlier cumulative
review, migrations31–37, grants/rollback sensitivity, live catalog and D-06631
requirements carry by identity. No historical test suite or migration was rerun.

## Delta and boundary checks

The sole non-documentation delta is
`backend-logic/tests/commandPanelFreeze/contexts.mjs`: explicit canShare and
canCreateRooms values for the positive supply fixtures, with allowed/denied/
missing selectors and rejection of invalid selector names. Missing capability
is genuinely omitted. Capabilities do not derive from role. The independent
owner checks, matrix axes, 3,024 cases and existing supply assertions are unchanged.
This changes fixture data, not production policy.

The source peer proof exercises actual Android modules at
`ac2383af290fbfb7759c2a7248b657ed0276defc`. It checks sharing across six layouts,
four actors and allowed/denied/missing/string/null responses; room creation also
checks conflicting projections where false wins, independent owner enablement,
and predefined Aesthetic refusal through the real server policy. Assertions and
runtime modules are not rewritten for the review.

Independent local checks passed: **18/18 operations-contract checks,120 share
permission cases and69 room-permission cases**. All3,024 original matrix cases
remain generated (1,008 mountable). The exact prior e26c7882 fixture fails the
original `rooms` / missing `owner:create-room` assertion, as expected. The
positive proof read1,155 exact peer blobs virtually. This is source/fixture
evidence, not a physical or full signed-in app proof. The server whole4,609 and
disposable110 results carry; they were not rerun or added to these totals.

Initial archive harness failures were local setup failures: Git directory scope,
missing supporting archive files and scanner directory enumeration. The final
harness supplies the exact peer's directory entries from Git, while module/file
contents remain the unmodified source proof's virtual exact Git blobs. Diagnostic
logs and the reviewer-only virtual-dirs.mjs are retained. No shared client file
was written. Tests use Node22.23.3, no dependency installation or operator values.

## Exact hosted CI and narrow exception

Fresh read-only GitHub connector requests independently bind all jobs to83dcb9dc:

| Workflow | Outcome |
| --- | --- |
| [Backend suites41796832658](https://github.com/iamnaym0ri/rora/actions/runs/41796832658) | All4 required jobs passed, including the whole backend suite, Security Node Suites, worker proofs and legal integrity |
| [Secret scan41796832635](https://github.com/iamnaym0ri/rora/actions/runs/41796832635) | Both required jobs passed |
| [Baseline41796832536](https://github.com/iamnaym0ri/rora/actions/runs/41796832536) |3 required jobs passed; frontend failed; schema exposure gate is the configured skip |

Frontend job126462806006 fails only Build frontend. Its downloaded log reports
9,812/9,813 freeze assertions. Independently parsed before/after JSON confirms
that the only difference is sheets.commandPanel.http missing these two entries
from the unmerged client:

- GET `/verses/:x/content-policy`
- GET `/verses/showcase/public/:x/wall`

Every other HTTP field is equal. This is precisely the approved fold exception
carried by the current dispatch; it is not a new exception for unrelated client
changes. The raw release gate remains false, and the hosted job is still red.
The combined release-source must pass every required job with no exception.
No workflow, guard, check status or GitHub setting was changed; no rerun requested.
The owner's budget-restoration statement is owner evidence, not a billing read.

## Identity, receipts and remaining integration

All18 supplied artifacts match their expected SHA-256 values at receipt e8a1cd7d.
The receipt differs from reviewed source only in docs. All28 migration SQL,
rollback, proof and log artifacts retain the previously checked hashes. The
357 bindings and all prior runtime authorization/media/privacy review facets
carry unchanged. Three deployment guards are false; activationAllowed stays false.
Evidence: `evidence/server-review-83dcb9dc/` contains independent CI summaries,
parsed freeze comparison, input hashes, source identity and local probe results.

The server separately records full peer freeze9,811/9,813 for exact ac2383af:
only the W26 room-create command handler and its two-intent arm changed hashes,
3f10b2590b1914b6 to7d353fa49e5130b6. This remains a final reviewed-client fold
item, not another permitted hosted failure. Frozen baselines remain untouched
here. Final Android cumulative bindings are still required; no intermediate
fold. Runtime/live/installed proof is not implied by source acceptance.

Still required: final reviewed client/native inputs, final bindings and mechanical
freeze refresh, all-green combined CI, granted migration application with catalog
and runtime D-066, direct www association200 JSON, C-PRIV/provider/portal live
matrices and ONE final iPhone parity (W02/W11/W25/W27/C731/cold and warm links).
Store and legal activation gates remain. No new phone preservation claim.

MAIN UI TOUCHED:none. SWEEP-SOCIAL ledger delta:0. Skills used:none applicable.
No build, install, phone, production read/write, SQL, environment, deploy, user
email or store action. Five inherited untracked paths preserved. Only iMac review
docs/context/evidence are committed, with [skip ci] for this documentation push.
The structured handoff names this report/context commit and binds the verdict
only to83dcb9dc, not to its documentation receipt.
