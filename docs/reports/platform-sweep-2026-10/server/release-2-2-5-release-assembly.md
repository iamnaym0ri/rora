# Release 2.2.5 — final replacement assembly

PLATFORM-SWEEP r3 / server-assemble / server-mw44hdgl-s4j8n.
The release product is exactly the approved a3fd4f77098a7b9865c4294d12def5a1f222f693
combined source. Only server documentation is added above it. The structured
release-source handoff identifies R and records the final hosted CI verdict;
publication requires all 10 required jobs to succeed on R, without exceptions.
Nothing is deployed, applied to production, installed or activated by this turn.

## Inputs and integrity

- Live base: 77f4db665eb4de6f95fadad6780ce5315615ce01 (R2.2.4).
- Server: e2341e2464d5f0c6d2f0b711cb3b68e78278225c, iMac PASS#2103.
- Shared client/Android: a3fd4f77098a7b9865c4294d12def5a1f222f693, Android#2104.
- iOS native: d2c298e715dafa0a30bcee6260f50e8eefd36601.

All exact commits were fetched from origin. Client a3 already contains every other
input; the managed server/platform-sweep-22-r branch fast-forwarded cleanly. Every
file materialized by this fast-forward was compared to its Git blob and fsynced.
The old 8fed checkpoint remains in ancestry; no reset, rebase, cherry-pick or
history rewrite. Product tree c7fdb3bb6df14d69b749ebd50306d9fc9c8c33b4 is unchanged
apart from later server documentation. Eleven component tree IDs match their
role sources. Four supplied iMac review artifact SHA256s match. All 34 migration,
rollback, proof and log hashes in the existing migration manifest match.

No client, native, runtime, migration, dependency, lock, workflow, freeze or guard
byte was authored. All 357 legal bindings match the actual product;
activationAllowed=false. Three automatic Vercel deploy guards remain false.
Start state: clean e2341e24, SSH with 1 identity, fetch and push dry-run PASS, disk 800G free.
No key file was read or changed. Earlier partial exports remain untouched.

## Verification boundary

Fresh local validation uses a newly verified 43851-file tracked export inside this
managed worktree. It excludes all .env* files and the four prohibited parking
paths before materialization. The export matches tracked bytes. Node 22.23.4 and
npm ci use unchanged backend/frontend lockfiles. check_go(client-build-check)
allowed installation and the intact ordinary build. No environment or assertion
bypass, dependency update, production credential or untracked source is included.
The frontend build uses the existing workflow's explicit fixture VITE inputs;
its bundle is validation-only and never a deployment artifact.

Fresh outcomes are recorded in evidence/release-2-2-5-release-assembly/local-checks.json.
The intact frontend build passes 17 isolation, 18 operations and 9813 freeze checks,
with 94 text assets / 9673120 bytes and 0 forbidden findings. Whole backend Vitest
passes 297 files / 4658 tests; the release CI gate unit suite passes 11/11. The actual legal
artifact guard passes 357. checkLegalRelease retains exactly the four known
preactivation issues: release_prerequisites_unresolved,terms_selection_mismatch,
privacy_selection_mismatch,release_evidence_incomplete. No readiness/activation
claim is made. Immutable r9 owner review and notice clock carry.

Disposable proofs carry by exact runtime, SQL and proof identity: migrations
31–37 historical 110/110; 38+39 lifecycle 19/19; 40 text receipt 13/13 including D066.
The only backend-tree delta since proof source f3f5a861 is the previously approved
OPEN_POST_MODAL bodyHash/bodyChars fold in intent-surface.json. It does not change
the database proofs; the fresh ordinary build passes all 9813 freeze assertions.
The final hosted Security Node Suites must also pass its configured proof set.
Android's a3 all 10 CI and 54 matrix / 5 controls / 6 regressions / 50 boundary presentation
proofs are carried peer evidence; they do not certify the new release SHA.
The final R runs every required CI job, including worker proofs and secret scans.
The configured optional Public Schema Exposure Gate skip is reported as skipped,
never a required-job pass. No CI guard or workflow is changed or rerun.

## Production proposal and unresolved outcomes

release-proposal-2-2-5.md is updated to these exact sources and contains the entire
operator grant sequence: P0 with rel.mjs ci and live active prior (expected API 8876b7ef,
prod-pin R2.2.4), sha-checked SQL 31→40 before API, catalog/ACL/runtime verification,
D066 for new tables 31/40, worker after 33, guarded API and web release, both www
association files as 200 JSON without redirect, bounded smoke and explicit
runtime-first/data-preserving rollback. Existing old-client routes and truthful
unknown receipts remain; rollback fences keyed creates before old API can serve.
No new variables, dependency changes, user email or legal activation are bundled.

Both older account 28 creates remain UNKNOWN. The 22-query READ ONLY snapshot from
5f9 is carried without repeating already-completed temporal aggregates. Those
zero-retained-row counts are not account/operation-bound receipts, nor proof of
absence after deletion. evidence/release-2-2-5-release-assembly/reconciliation-carry.json
pins the original receipt. Missing proof remains operator-authorized identity-bound
request/status logs or authoritative post/admission correlation. No privilege
fallback, widened grants, resend, discard or inferred cleanup. P0 names both
4 Nov 21:11:14Z and 5 Nov 09:19:03Z operation f7fa063d separately. No fresh production
read or write is needed to relabel the same unknown evidence in this assembly.

Peer #2095 installed 93+d2 accepts 747 routing and 731/C731/R221-A2 at cold entry,
native scroll, Remove/confirmation, DELETE200, focus-close and authenticated404
scope. 748/749 and scoped 742/745/746 carry. 750/Android472 is fixed in a3 but remains
unverified on iPhone for initial visible landing; proof is scheduled post-release,
with no pre-release phone round. Manual scroll is not 750 acceptance. 473 is an
open source/fixture-only repeated-route issue carried to 2.2.6 per #2104; native
reachability UNKNOWN. PS466 development tooling stays separate (3 high / 9 moderate
in dev, runtime 0, unchanged locks). Deferred 075/080b/081, C-PRIV live matrix,
www hosting, store inputs and full legal activation readiness remain explicit.

Private 3511/3512/3513 are already reversed with DELETE200/authenticated404;
never repeat their creates or cleanup. Both original unknowns and the 12 original
recovery rows remain preserved. Last peer 21:45:51Z account 28/MainFeed/BODY/0dialogs,
durable 61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6.
No fresh server phone observation, A16 action or social ledger entry. Protected
Photo312/event1917,Video323/event1928 and closed recovery remain unchanged.

PS-3.11,PS-3.26,PS-4.02 remain in_progress. A source-ready release is not a live,
installed, store-ready or owner-accepted release. MAIN UI TOUCHED: none authored;
included reviewed client consumer changes are exactly a3. Skills: none applicable.
