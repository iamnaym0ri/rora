# Server fold review: round 2.2.8

**REVIEW PASS under the coordinator's exact-head CI disposition** on
`1d87fca820350e6139d3f0ea96f25d1ffcab1e48` (`server/platform-sweep-228`, also
`server/platform-sweep-228-r`). Fetched from origin; its parent is the previously
accepted `e76f4696a30adc56173ca382cba89ae12d34dee7` (#2316).
Task `imac-review-server`, execution `imac-mw8k0ljf-sxaq0`, source #2315,
causation `da5f97e3-5b89-4454-abd0-6a070cbe2f79`.

The review covers only android's four binding hashes and one frozen body hash.
No backend implementation, migration, executable test, API contract or client
source changed. The other four changed files are server documentation. Earlier
778/779 acceptance and its SQL/handler evidence carry without rerunning them.

## Exact fold checks (C/source)

Compared recursive JSON differences and immutable Git blobs, independently:

| Binding | SHA-256 of android b18d4d5e blob and new binding |
|---|---|
| verseNav.jsx | 818eb013cd0d9734abd41d3d72c58b3bd68febff4ed832553025dcc175c67009 |
| AestheticPhonePostFocus.jsx | 4bc70e09d8c65d5a231bd367fcf0d7d6f9035df7ecac8c161c75b00123775fce |
| composerStages.js | e897a9e3a1d130a6d93b576e5bdd48e2d88a25774cd82b7a315d45d5a8d76327 |
| useComposerStages.js | e2b998d7a9f048ffc6a66a6abc22ba5a48e763b655d4f07d450f01205f79622d |

All four old values equal android's request's `current`; all four new values
equal its `required` and the actual android blobs. No other release.json field
changed. Binding count remains 357 and `activationAllowed=false`.

Freeze JSON changes **only `/arms/102/bodyHash`**, from `02185f8b2b5de6f1` to
`edc55d0d6ccadd04`. The arm is exactly `OPEN_POST_FOCUS|OPEN_POST`. The entire
prior freeze file matches the request's original SHA-256. Line, bodyChars and
all other metadata remain unchanged, as explicitly requested. Independently
ran the unchanged server `extractIntentCases` parser over the exact android
verseNav blob: it derives `edc55d0d6ccadd04`. No baseline regenerated and no
guard relaxed.

Android reference: `b18d4d5e005403c67dade7a522470d5b98f129bf`, fetched from origin.
Request SHA-256 values match the dispatch:

- legal-binding-request.json: `d024e991af91013c78e066960aacfb5541589f0867c38e0395f15053e9125ffd`
- round228-final-fold-request.json: `7e6af84ea481874a3eb412cbbf82016dc6c3f86fa5734bf86025e4bbccb86713`

## Hosted CI disposition (C/hosted)

All runs are push runs on exact `1d87fca8`. **Eight required jobs pass; two
fail for precisely the approved reasons. This is not a 10/10 green head.**

- Baseline run42543100753: Frontend Lint And Build job128922184144 fails in
  prebuild at the sole frozen arm: 9812/9813, expected new hash versus the old
  verseNav bytes retained on this server branch. The other three required
  Baseline jobs pass. Nonrequired Public Schema Exposure Gate is skipped.
- Backend run42543100748: Legal Artifact Integrity job128922443009 names
  `source_mismatch` on exactly the four client files above. Whole backend,
  Security Node Suites and Embed Worker Proofs pass.
- Secret Scan run42543100761: both required jobs pass.

The unmodified release gate returns `ok:false`, as expected, and that raw
result is retained. The review pass applies the coordinator's separately
recorded exception for this server-only head. It does not alter any gate or
extend the exception to android's combined client-source or the release:
those must have all ten required jobs green.

The server reports a conflict-free combined-tree freeze 9813/9813 and legal
integrity pass. Those results are supplemental server evidence, not a local
combined build or final-client verdict from this review. Android #2317's
compatibility source is context only; no additional product review was done.

## Carry and next action

PS-SEC-API-778 and PS-FUNC-API-779 remain independently accepted at source,
`fixed-unverified` pending release/live proof. No new finding. PS-3.01 stays
in_progress. Sensitive migration 49 and its restore-point/historical-unlike
choice remain owner release decisions; no production SQL is authorized here.
Android can incorporate this reviewed head and publish one combined source
with all required CI jobs green. Subsequent reviews cover exact deltas.

No product code, build, install, phone, production, deploy, environment, user
email or social action. Five inherited untracked paths preserved. Completed
497 direct phone work (#2301) was not repeated. MAIN UI TOUCHED: none.
Skills used: none. Documentation publication uses [skip ci] on the guarded
`ios/platform-sweep` branch.

Report: /Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-1d87fca8.md
Evidence: /Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-1d87fca8/
