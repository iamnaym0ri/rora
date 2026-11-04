# Release 2.2.5 — cumulative server source and release prerequisites

PLATFORM-SWEEP r3; server-fix-continue `server-mw1ozsbg-sgz3b`.
This source is the commit containing this report on `server/platform-sweep-22-r`;
the structured handoff binds its exact pushed SHA. It is ready for independent
source review and client integration. It is not a combined release or a deploy
authorization. No live, installed or owner-accepted completion is claimed.

## Review boundaries and current disposition

- Turn base: `aa899c449af63c46cc7cd5c2b7a5c277053899d5`, delivered #1960,
  message `15466c36-2ff1-4ef0-a7ff-8ef3de18defb`.
- Cumulative 2.2.5 base: `e3465cd9caacbdc515634e5e6e85c440ac25cac8`.
  Its backend, worker, shared, infra, portal and workflow trees equal the
  receipt-bound R2.2.4 source `77f4db665eb4de6f95fadad6780ce5315615ce01`.
  This is a Git comparison, not a new production observation.
- `evidence/release-2-2-5-source/package-manifest.json` inventories every
  cumulative product/test path and hash. Existing per-chunk reports retain
  their focused reproduction and correction proofs. Carry accepted passes by
  identity; review unreviewed changes and touched surfaces, not historical code.
- All ordered server implementation is complete through calls and disabled
  setup. W-06 hosting/client delivery, independent review, final client bindings,
  combined release, live matrices and phone parity remain. The source-ready
  declaration does not close those requirements.
- Contract `walkthrough-2026-11-04.17` changes only readiness/version metadata
  from .16. All wire definitions and all 92 desired examples are identical.
  The former CONTRACT_ONLY status is obsolete. Calls .15 and setup .16 remain
  the relevant wire deltas for Android; E2EE remains OFF.

## Implementation and limit index

All “implemented” entries below are source/isolated proof only and retain
`fixed-unverified` in the register. Earlier reports' NEXT sections describe
historical scheduling; this index is the current scope/disposition.

| Work / register IDs | Implemented server behavior | Evidence / remaining limit |
| --- | --- | --- |
| W-10, 073 | Provider origin/ID verification, tolerant optional dimensions, text+GIF validation; original-byte L1 before provenance/storage; Main DM and Look Into fresh receipts/outbox, mixed per-object policy; Hub stage and provider-only immediate delivery. No fabricated L2 verdict. | `release-2-2-5-media.md`, `-provider-gif.md`, `-gif-delivery.md`, `-gif-responses.md`, `-gif-mixed.md`, `-hub-gif-stage.md`, `-hub-gif-delivery.md`. Migrations31–35 required before new runtime. Original owner blocked-GIF incident remains uncorrelated live. |
| W-10 wording, 073 | Catalog notices explain the configured-provider L1-only exception; ordinary uploads retain their screening. | `release-2-2-5-gif-wording.md`. Ship Android's requested UpcomingPolicy summary with notices and behavior. Immutable legal documents and notice clock unchanged; no user email. |
| W-15, 074 | Overview payload uses GIF, then hero, then black; never background. | `release-2-2-5-media.md`; final client/phone presentation pending. |
| W-04, 076, 086/087 | Authorized batched counts and fresh actor mutation/recovery counts; unknown remains null/unavailable; postcommit cache failures do not convert success into failed sends. | `release-2-2-5-counts.md`, `-count-outcomes.md`, `-privacy-counts.md`. Migration36; clients retain known counts and quietly refresh, never resend a mutation for counts. |
| W-05, 077 | Crawler metadata only for public, released, live, readable content; fresh image authority/no-store; unknown/private/held/removed generic; human destination preserved. Crawler GET does not increment shares. | `release-2-2-5-share-cards.md`. Legacy board/tracker crawlers remain generic; no proven released-content projection. Live anonymous and signed-in matrix pending. |
| W-06, 078 | Server-owned exact website association request/payloads and certificate evidence prepared. | `release-2-2-5-links.md`, `contracts/website-association-request.json`, `contracts/association/`. Website files belong to Android. Bare/app previously200; www previously307. Hosting fix and Play signing certificate UNKNOWN, not completed here. |
| W-07, 079 | Cold resolver adds identity.recipeKey under the same existing visibility gates as name/font. | `release-2-2-5-links.md`; client integration pending. |
| W-09, 080 | Main DM, existing Look Into DM targets and authorized LISTED Hub target counts feed strict row/section sums; failed rails are unavailable. Existing read markers only. | `release-2-2-5-unread.md`, `-unread-targets.md`, `-unread-finish.md`, final restoration in `-aesthetic.md`. The temporary DM-only narrowing in `-image-save.md` is superseded. |
| W-22, 082 | Default-true allowImageSave; existing owner authority, revision/CAS write, reader-safe policy endpoint. | `release-2-2-5-image-save.md`, migration37; image-save policy is an app capability, not prevention of screenshots or external copying. This turn completes both exact Android freeze additions. |
| W-24, 083 | Explicit canShare for current public Verse/item capability; private/unavailable hidden; public Reader work identity corrected. | `release-2-2-5-share-capability.md`. Original owner incident UNKNOWN; source reproduction/fixtures only. |
| W-26, 084/085 | Aesthetic new-room creation refused server-side; existing rooms preserved. Tracker uses canonical target identity and truthful concurrent/update outcomes. | `release-2-2-5-aesthetic.md`; no existing room deletion or migration. |
| C-PRIV, 071/737/734/735/736 | Existing read boundaries exercised through actual handlers with isolated IO; owner-held normal rendering and other-viewer exclusion preserved. | `release-2-2-5-privacy-counts.md`. Signed-in/moderation live matrix and installed parity still UNKNOWN. |
| P3, 069/067 | Portal pending-stage labels follow current lifecycle, queue/detail share helper; raw metadata.moderationGate omitted from public post response, persisted gate untouched. | `release-2-2-5-portal-projection.md`. Portal compiled under an allowed check_go; source/build hashes carried. Read-only served asset/portal comparison pending. |
| P3, 088–094 | Readable board totals before pagination, owner/saved privacy, strict Verse-card snapshots, whole-Verse public released totals and owner metrics; errors/truncation never zero. | `release-2-2-5-board-counts.md`, `-verse-metrics.md`. Bounds/unknown semantics and fixture-only authority proof retained. |
| P3, 061 | Completion logging captures safe router-relative patterns, never raw URL/headers/query; unknown stays null. | `release-2-2-5-request-logs.md`. Relative patterns can be ambiguous across mounts; live receipt-bound log check pending. |
| W-18 server, 095–100 | Authorized 1:1 terminal handling, cleanup/replay receipts, unique provider rooms, join/token fencing, truthful unavailable counts and bounded provider cleanup. Existing minor/follow/block rules preserved. | `release-2-2-5-calls.md`. SDK mute/camera and UI-only deafen state contract; no server media processing. Provider cleanup partial flags, issued-token limits and no distributed lock remain explicit. |
| 101 / 911 server facet | Strict optional v1 setup at the existing token endpoint; transport-only ready/pending policy; required E2EE refused before mint. | `release-2-2-5-call-setup.md`. No keys, persistence, new endpoint, variable or enablement. Android feature detection carried; iOS/browser UNKNOWN. |

### Explicit carried scope limits

PS-FUNC-API-075: mixed Hub provider GIF plus ordinary media retains the ordinary
assessment. No isolation work this release. Comment GIF endpoints were withdrawn
by the coordinator because no comment surface mounts a picker. PS-FUNC-API-081 /
080b: no new all-thread/native discovery, discussion/Reader/Showcase read markers,
or delivery-aware count work. Listed Hub behavior is included, not removed.
Unavailable rails are not represented as zero. These are declared deferred P3s,
not new blockers to the approved bounded package. W-06 provider/hosting facts and
C-PRIV live coverage cannot be closed by a source trace.

## New reconciliation fixes in this turn

**PS-SEC-CI-102:** the exact base workflow omitted all seven new migration proof
files. Security Node Suites now includes31–37 in its existing disposable-proof
loop (20→27). Triggers, timeout, concurrency, permissions, dependency installation,
secrets and all other jobs are unchanged. This repairs coverage; it is not a
hosted CI result. All jobs on the eventual combined commit must be green.

**PS-TEST-API-103:** the whole suite exposed a stale storage-order assertion. It
looked for `model.allocateStage(` after the Hub code adopted a common conditional
ordinary/provider allocation. The assertion now pins that actual common seam
after L1. Writer allowlist, test-seam ban and prepare/upload ordering remain;
actual blocked/refused/unavailable provider fixtures still forbid allocation and
storage. Baseline one failure; focused final 52/52. This is an audit/test mismatch,
not an L1 bypass and not a retired test.

**PS-TEST-API-104:** five catalog-preview success fixtures returned `[]` from an
aggregate whose SQL returns one row for every existing requested Verse. 091 now
correctly treats missing rows as unavailable, exposing the bad double. The double
now supplies real zero interaction counts and active membership count for the
requested existing rows. All denied/private/no-count assertions are retained;
missing-count runtime behavior is unchanged. Baseline5fail/3pass; final94/94 with
the engagement suite's explicit error/missing-snapshot controls.

**082 mechanical freeze completion:** Android #1958 source
`69e83457108f94343098dfa28845efbe0cc2a297` requests two cumulative direct GETs.
The content-policy entry was already applied at #1960. This turn adds only
`GET /verses/showcase/public/:x/wall`. The real scanner over94 exact virtual Git
blobs derives exactly both additions against the request's original inventory.
No client files are copied and no scanner, guard or runtime route is changed.

## Verification ledger

Fresh evidence in `evidence/release-2-2-5-source/`:

| Proof | Result and scope |
| --- | --- |
| Validated input | 18/18 artifact hashes from fetched aa899c449; exact Android request hash/base; clean start and SSH push dry-run. |
| Whole backend Vitest | 4,609/4,609 tests in294 files pass. Initial run6fail/4603pass; all six traced to the two fixture/assertion corrections above, no test retired. Sanitized runner blocks dotenv and uses isolated IO. |
| Focused corrections | 52/52 L1/Hub/CS1;94/94 catalog/engagement; reproduced red controls retained beside final logs. |
| Worker CI command | Seven worker proof files pass, same stdlib-only command as hosted job, isolated synthetic configuration. No network or credential. |
| Release CI gate | 11/11 pass. Existing exact-commit release gate tests; no deploy invoked. |
| Contract / freeze | 14/14 probes;92 unchanged examples;94 exact Android virtual blobs; both cumulative GET inventory additions only. |
| Source integrity | package/migration hashes, unchanged runtime and legal bytes in this turn,357 bindings valid,activationAllowed=false,three deploy guards false; same four inherited legal-readiness issues. |
| Secret/diff checks | Scoped local checks recorded in secrets.txt/checks.txt; excludes credentials and prohibited parking files. |

Evidence logs have terminal ANSI escapes and trailing whitespace removed; test
assertions, outcomes and diagnostic content are retained.

Carried evidence: seven disposable PostgreSQL proofs total110/110, including
runtime identity, constraints/authority, concurrency/negative controls and
lock-first/data-preserving rollback where applicable. `migration-manifest.json`
pins each SQL, rollback, proof source and successful proof log by hash. They
were not rerun merely to relabel unchanged evidence. Portal build receipt and
source/output manifest likewise carry by exact hashes. None is a live catalog
or provider verification. Whole Vitest is current; historical focused tests
remain available for diagnosis instead of being summed into a misleading total.

## Combined release prerequisite inventory (not a grant)

### Migrations and deployment order

`migration-manifest.json` is the exact31–37 SQL/rollback SHA-256 inventory.
All are pre-approved development work and proven on disposable PostgreSQL;
**none is applied to production here**. They apply only in the reviewed combined
release under the owner grant. No new migration was written this turn.

| Order | Purpose and sensitivity | Compatibility, retention and rollback |
| --- | --- | --- |
|31|Provider GIF clearance provenance; new private table/index/RLS and service RPCs. Sensitive moderation/account-deletion binding.|New backend requires it; older runtime compatible. Eligibility24h, stale pruning7days via existing path, account cascade. D-066 runtime read required. Rollback disables new use and retains evidence rows; no row deletion.|
|32|Main/Look Into provider delivery writer/trigger changes; sensitive moderation/publication authority.|Apply after31. Receipt/outbox semantics preserved; lock-first restore previous writers, retain delivered rows.|
|33|Mixed Main/Look Into per-object provider exemption; sensitive assessment authority.|Apply before new worker; ordinary media assessment preserved. On rollback stop/drain new worker and restore prior worker before restoring SQL semantics.|
|34|Hub provider stage binding column/RPC; sensitive provenance/ownership.|Apply before new Hub runtime; owner and recent L1 required. Rollback revokes new capability while retaining columns/stages/proofs.|
|35|Hub provider-only publication and outbox at final send seam; sensitive moderation authority.|Depends on34; single/multi send covered. Roll back35 before34, retain committed messages.|
|36|Bounded authorized current post-count RPC; sensitive read authority.|Service-only execute;1–50 targets, unreadable opaque. Rollback revokes execute and retains function/data; restore compatible API first.|
|37|allow_image_save/defaulttrue + revision0 checks and owner CAS RPC; sensitive owner authorization.|Additive, no lossy conversion or backfill; guarded locks first. Rollback revokes mutator, retains preferences/revisions/columns; do not erase owner choices.|

Detailed locks, affected functions, prior catalog reads and rollback instructions
are in the seven reports named by the manifest. No DROP, row deletion or lossy
type change is part of this plan; any later destructive step must first name a
verified backup. At the owner grant re-read current catalog/preconditions,
apply31→37, verify columns/constraints/indexes/RLS/grants and record receipts.
For31, repeat D-066 through the backend runtime role (read-only absent-ID
`provider_gif_clearance_v1` query), not merely the admin catalog role. Queries
and results are names/counts only. Follow each proof/report's exact parameters.

The combined release changes API, worker, shared contract/legal and embedded
portal bytes; it needs the reviewed matching API+worker deployment, not an
inherited server-only pin. Apply schema before runtime. Publish website/client
only from the same reviewed combined source. Capture the current deploy IDs,
commit/tree hashes and verified backup in the grant's P0; this source index does
not invent new live facts. Roll back runtimes/client to the recorded compatible
release first, then reverse SQL capability changes in dependency order37→31,
including the migration33 worker-drain condition. Retain all user/evidence data.
Never use forbidden Railway79b56524 or4d2327da or dashboard Deploy.

### Variables, website, portal and legal

No new environment variable, SDK/dependency update, legal activation, user email,
provider credential or key exchange is introduced by2.2.5. Existing provider,
alert routing and access controls are preserved; release-time presence checks
use variable names only. No production values or backend .env are read here.

W-06 must be incorporated by Android from the exact association request. Keep
legacy/dev fingerprints and add the supplied upload fingerprint; Play signing
key remains UNKNOWN until store registration. iOS team/bundle is
9W8CN9V8NR/com.rorasocial.app. At grant inspect and record the www canonical
redirect's actual owner (Vercel/CDN), add only the two well-known exceptions,
and prove bare/app/www each return200 application/json with no redirect. Preserve
other canonical redirects and the `rora_web` escape. Restore recorded hosting
configuration/payload on rollback. No hosting/environment edit is made here.

The portal build is already included from f5685dfc8 and its allowed check_go
receipt, not an outstanding denied-build step. Compare source/lock/output hashes
with `evidence/release-2-2-5-portal-projection/portal-build-manifest.json` at
assembly. No rebuild is needed unless reviewed portal sources change. Verify
the served index/JS at release; read-only queue/detail checks use available owner
content only. Do not release held media or create a restricted report for proof.

Provider-GIF notices and Android's UpcomingPolicy summary ship with the behavior.
Existing r9 terms/privacy documents, accepted owner review and notice clock carry;
activationAllowed stays false until the separate activation grant. This source
passes artifact integrity but not full legal release readiness: the same four
prerequisite/selection/evidence issues remain. Do not mark legal release active.

### Client binding and final verification gates

The supplied Android client-work69e83457 and final pre-publication remote check
0bdad3c48746430ac9831d3b43605012b47fc335 both have boundFilesFinal=false and
explicitly request no intermediate fold. The latter request hash is recorded in
binding-disposition.json; no review of that newer client code is implied. Eight
client mismatches remain declared; all357 local server-source bindings match.
No intermediate bindings were folded here. Fold the exact final client-source
request once after verifying every required Git blob hash. Never import client
files into the server worktree to make a server-only build pass.

After independent review and final client/native inputs, the coordinator approves
assembly. The combined commit must pass every hosted required job, legal-source
integrity, actual freeze scanner, ordinary client build and relevant backend/
worker/disposable proofs. No server-only mismatch exception is carried into the
combined release. Build/install steps remain check_go-gated; deployments remain
owner-granted direct-session work. This turn ran no build or install.

Carry the C-PRIV live matrix from `release-2-2-5-privacy-counts.md`: owner-held and
Only-me rendering; stranger/member/owner boundaries; removed/under-review and
moderation-approved projections across profile, feed, focus, board and saved.
Record unavailable fixture coverage as UNKNOWN, never manufacture forbidden
production data. Also verify route-pattern logs, public/generic crawler cards,
count failure/real-zero semantics, image-save owner/reader policy and tracker.
Provider call cleanup/recovery requires its appropriate verification phase;
no calls/video through relay. Keep one final physical parity on both phones,
client call-state checks and capability detection separate from source evidence.

## Handoff and preservation

New proposed states:102/103/104 fixed-unverified;082 gains exact freeze evidence.
Earlier implemented/deferred/open register states carry unchanged. Pinboard3.01,
3.11 and3.25 remain in_progress: source completion does not mean release verified.
Next: iMac/coordinator review this cumulative server-source; Android consume the
final contract and submit its final candidate/bindings; combined assembly only
on its approval. No further call expansion or E2EE enablement.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta:0, no reversal needed. Skills:
none applicable. No phone, account, production read/write, deploy, variable,
email or external provider action. Photo312/event1917, Video323/event1928 and
closed recovery evidence preserved. No prohibited parking-file read.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this source.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-server-source.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-source/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
