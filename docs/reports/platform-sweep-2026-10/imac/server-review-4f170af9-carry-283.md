# Release 2.2 server review — carry under coordinator #283

**REVIEW-PASS** for `4f170af99548da92c9e8dbce3335fca5f9ac0375`,
`server/platform-sweep-22-r`. Coordinator #283 resolves the only gate left by
review #1660. The fetched source is exactly identical: no product or docs delta
on the reviewed source, so all accepted facets carry without re-review.

Task `imac-review-server`, execution `imac-mvxbvek2-r06uz`, PLATFORM-SWEEP r3.
Input #1662, causation `d9ecc612-5800-43b8-8d42-76001c24a2a6`.
Previous verdict #1660 is recorded at iMac docs commit
`7aee43b82a0fcf4a25902a3285b1812c59d77102`. This report supersedes its CI-only
changes-required verdict; it does not replace its detailed evidence.

## Identity and CI evidence (C)

Fetched `server/platform-sweep-22-r` from origin; exact head equals the reviewed
commit. Both supplied artifacts match their SHA-256 values:

- Server release report at `4f170af9`:
  `e49a0b80e9780479f440d9551ebb6b7d03f7cfcd8be767c1ee77ed66d8f22e2a`.
- Server context at fetched `ba895717de9a026ed613729443f4447d18317b33`:
  `0c0687f1e7e14bd2b0c9143b8d06f83d85d744b6d204e39568a2f38b4e1c1bc2`.

Fresh read-only GitHub check-run evidence is saved in
`evidence/server-review-4f170af9/carry-ci-283.json`. No CI run was triggered.

| Exact-head run | Results |
| --- | --- |
| [41272185848](https://github.com/iamnaym0ri/rora/actions/runs/41272185848) | Whole backend Vitest, Security Node Suites and Embed Worker Proofs succeed. Legal Artifact Integrity job 124747045338 fails only the accepted three-file guard. |
| [41272185846](https://github.com/iamnaym0ri/rora/actions/runs/41272185846) | Backend Syntax, Admin Control Plane and Protected Data Codec succeed. Frontend Lint And Build job 124747045584 fails only the same guard. Public Schema Exposure Gate is conditionally skipped. |
| [41272185902](https://github.com/iamnaym0ri/rora/actions/runs/41272185902) | History Secret Scan and Tracked Source Secret Guardrail succeed. |
| [41272185269](https://github.com/iamnaym0ri/rora/actions/runs/41272185269) | Other branch run: backend syntax, portal and codec succeed; frontend job 124747043878 has the same accepted failure; Public Schema is conditionally skipped. |
| [41272185458](https://github.com/iamnaym0ri/rora/actions/runs/41272185458) | Other branch run: both secret scans succeed. |

Across 18 completed checks: 13 success, 3 failure instances of the two exempted
jobs, 2 existing conditional skips. No other failed or pending check. The
Public Schema job runs only for pull requests, main or master under
`.github/workflows/rora-baseline.yml`; this role-branch skip is not a test pass.

The carried failing-job excerpts identify exactly:

- `rora-frontend/src/axios.jsx`
- `rora-frontend/src/pages/legal/UpcomingPolicy.jsx`
- `rora-frontend/src/main/messages/lib/nativeAttachmentActions.js`

Their bindings already name Android `a9f04301` bytes. The Vite build-start hook
and Legal Artifact Integrity call the same guard. Coordinator #283 explicitly
accepts both jobs for these three files on this server-only source. The exception
does not extend to compilation, another file, another cause or the assembly.

## Accepted corrections and limits

R3 / PS-SEC-API-725 and R4 / PS-FUNC-API-726 remain **fixed-unverified**,
independently accepted in #1660. Room status and replay preserve moderation's
projection; unproved Hub receipt absence grants no replay. R1/723, R2/724 and
R5/727, prior migrations and all other accepted facets carry unchanged.
Room contract `.4`, Hub receipt `.3`, the exact 17-entry Android binding fold
and virtual composition's 349/349 hash match carry by source identity.

I (carried): 31/31 candidate fixtures, 3/3 reviewer cases, negative controls.
D (carried): migration 25's 9/9 checks and real-API legacy rollout with zero
recovery writes; prior source writes one. Migration 25 comment-only SHA remains
`a36b728d96be841073c3364c5b169b1ea8f24178fd8d14e37edd42249ddc75ac`.
Sensitivity, rollback, runtime-role and other disposable proofs are unchanged.
Cached-dependency and local PostgreSQL limits remain as recorded in the prior
report. No suites were rerun for an identical source.

**Remaining release gates:** Android completes incorporation and its source
review/parity. The combined 2.2 assembly must be green on every required CI job;
this exception cannot be carried into it. Live application, catalog and D-066
receipts, phone observations and owner acceptance remain separate. No unresolved
item blocks this server-source review. No register item is newly verified live.

No product edit, build/install, phone interaction, production access, migration
application, environment change, deploy, email or social action. All three Vercel
guards remain false on both local and reviewed heads; legal activation stays
false by identical source. Five inherited untracked entries remain untouched.
P2: none new. O: no owner action or acceptance in this review.
PS-3.01, PS-3.11 and PS-3.26 remain in_progress with this accepted source gate.
MAIN UI TOUCHED: none. Skills used: none; GitHub connector used read-only.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-4f170af9-carry-283.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-4f170af9/carry-ci-283.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
