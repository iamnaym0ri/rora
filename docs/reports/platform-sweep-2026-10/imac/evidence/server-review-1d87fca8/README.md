# Exact fold evidence

Reviewed source 1d87fca820350e6139d3f0ea96f25d1ffcab1e48, parent
 e76f4696a30adc56173ca382cba89ae12d34dee7. Android reference
 b18d4d5e005403c67dade7a522470d5b98f129bf. All fetched from origin.

`fold-proof.json` records parent identity, all six changed paths, recursive JSON
pointers, before/after arm, request file SHA-256 and four android Git blob IDs
and SHA-256 values. Each new binding equals its request and actual android blob.
`android-binding-request.json` and `android-freeze-request.json` are exact Git
bytes of the two requests at b18d4d5e.

`derived-android-arm.json` uses the exact source intentSurface.mjs/paths.mjs and
android verseNav.jsx in scratch, with no edits. Import extractIntentCases(),
select the sole arm containing OPEN_POST_FOCUS and OPEN_POST, and assert its
bodyHash equals the request's required hash. This is a pure source derivation,
not phone evidence or a full client review. No dependency install or build.

`hosted-ci.json` contains the exact-head push runs and required-job results.
`hosted-failure-excerpts.txt` contains the two failure causes. `ci-gate-raw.json`
is the unmodified evaluateCi result (false); ciGate.mjs is unchanged from the
previous reviewed source. `ci-disposition.json` separately records the scoped
coordinator exception, eight required green jobs and the two accepted failures.
No result is rewritten to claim 10/10. The combined client and release need10/10.

Existing backend, migration and contract proofs carry from review #2316 and
its server-review-e76f4696 evidence. No unrelated historical suite rerun.
