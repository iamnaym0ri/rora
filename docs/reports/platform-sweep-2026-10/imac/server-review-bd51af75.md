# Round 2 server delta review — changes required

**Reviewed source:** `bd51af75259bda440e1f469b8e3637b13f1587bf`, server-source
#1189, against `fa6070fd54abb53035a4897f15cab73fd41d68a0` / changes-required
#1168. Task `imac-review-server`, execution `imac-mvtxmmpn-e67dj`, revision 2.
Both supplied artifact hashes match the freshly fetched source. The review
covers the 37 changed backend/shared/portal files and their evidence.

**Verdict: changes-required.** The prior #1168 corrections are accepted. The
new profile, media-review and recovery work has the defects below. The age
contract also needs a revocation-correlation amendment before native callers
depend on it. This does not affect the separate L1 pass #1181 on `656d99b1` or
expand Release 1 beyond its approved scope.

Evidence labels: **C** source; **I** isolated fixture; **D** carried disposable
database proof. **P2** physical two-phone proof and **O** owner observation:
none this turn. No phone, production, social, build or install action occurred.

## Required corrections

### PS-SAFE-API-011 / R-015 — two remaining profile bypasses (P0)

Criterion: Apple 1.2, pinned 28 Oct 2026; ASVS 5.0.0 L2; owner Part 4 text
screening before delivery/persistence. Keep the canonical finding **open**.

1. **Settings path normalization differs from the writer.**
   `middlewares/textScreeningGate.js:160` collects only a literal `bio`,
   `displayName` or `links` leaf after `profile.`. The real setter in
   `verseArch/verseService.js:6203` drops empty path segments. Consequently
   `path="profile..bio"` passes the new route gate with no text collected,
   then becomes `profile.bio`. The handler persists it at line 16258 and,
   because the original path starts with `profile`, syncs the profile at
   line 16268. **I:** the actual registered gate allows the operator canary;
   the exact extracted setter writes that canary into `profile.bio`. This
   fixture proves the gate/setter mismatch, not a live database write.

2. **The canonical Channel Hub profile save remains unscreened.**
   `verseArch/channelHub/profile/profileRoutes.js:67` mounts the revisioned
   `PATCH /:verseId/channel-hub/profile/me` handler without the gate.
   `profileSaveService.js:272` submits the normalized document to
   `mutateProfileDocument` without screening its text. The three newly gated
   settings routes do not cover this route; Channel Hub's legacy writes are
   retired. **I:** the real save service, with a synthetic authorized member
   and in-memory compare-and-set model, accepts `content.bio` containing only
   the operator canary, writes once and returns `ok:true` with the canary
   stored. Compatibility and media authority are isolated doubles; no remote
   service is contacted.

**Change:** share canonical path parsing with the writer or reject noncanonical
paths, and screen the canonical Channel Hub save's normalized text before a
new mutation. Preserve current membership, field authority, revision and
retained-receipt semantics. Add refused-canary and committed-replay tests for
that actual service. Audit its editable text fields together, rather than
assuming the generic settings shape is its contract.

Evidence: `profile-boundaries.test.mjs`, `reviewer-vitest.log`,
`channel-profile-boundary.mjs`, `reviewer-channel-profile.log` in the folder below.

### PS-SAFE-API-010 — recheck the serving mode before bytes (P1)

Criterion: ASVS 5.0.0 L2 authorization; owner B1, 29 Oct 2026. Proposed state:
**open**, with the accepted blur/root-audit implementation recorded separately.

`subjectMediaReviewService.js:499` and `:677` return from `sendBlurred` before
the existing streaming path's final authority/object recheck. Its download
and image processing are asynchronous. **I:** while the mocked download is
pending, a synthetic child-safety case is added; a fresh authority decision
correctly denies access, but the actual handler still sends HTTP 200 with the
fixture rendition. Only harmless text buffers and mocked case metadata are
used; no prohibited image or external report is involved.

The original-byte path has a related issue at `:509` and `:686`: the recheck
tests `allowed` and object identity, but not the **current serving mode**.
**I:** an initially ordinary pending item gains `adult_policy_violation`
before the first byte; a moderator's `beforeResponse` still returns true for
the original stream, without a root reveal. This was reproduced on the subject
route; the admission branch has the same omission by source inspection.

**Change:** after processing and immediately before response, re-read authority,
object identity, current classification and admission revision as applicable.
If a blur/reveal requirement changes, fail closed or restart through the
appropriate mode. Do not reuse an earlier root-audit decision for a changed
object. Cover both subject and admission paths with the race fixtures.

**Related portal observation (C):** `ContentDetailScreen.jsx:147` retains
`nudityRevealed` across `subjectType`/`subjectId`/`admissionId` changes; the
component is not keyed in `App.jsx:78`, and `loadItem` does not reset it.
`HeldMediaDecisionPanel.jsx:47` similarly keeps the flag across item changes.
Once root reveals one item, navigation to another item can request originals
without that item's explicit reveal. Scope reveal state to the exact subject,
admission and revision before rendering new URLs; add a navigation test.
This observation is source evidence, not a rendered-browser or phone claim.

Evidence: `media-boundaries.test.mjs`, `reviewer-media.log`.

### PS-SAFE-API-002 — make bounded recovery progress and isolate failures (P2)

Criterion: owner 29 Oct missing-job recovery decision; ASVS 5.0.0 reliability.
Proposed state: **open** for recovery; production `observe` refusal is accepted.

`mediaReviewRecovery.js:37` starts every run at page zero and stops after the
same five pages. Subjects already having jobs are not excluded until after
paging. A stable first 1,000 held subjects with jobs can therefore starve a
later subject with no job indefinitely. **I:** three runs with the same logic,
scaled to two pages of two rows, never normalize or queue the fifth missing
subject. The new test proves boundedness but not eventual coverage.

Also, `accountLifecycleScheduler.js:23` awaits recreation before dispatch.
One subject's requeue failure throws from `mediaReviewRecovery.js:62`, so
`recoverMediaReview()` is never called. **I:** the exact scheduler closure with
a failed real recreation fixture records zero existing-job dispatch calls.
This can obstruct otherwise healthy jobs whenever the new sweep fails.

**Change:** use a durable cursor or query missing jobs before applying the
limit, so repeated bounded ticks cover every candidate. Attempt the existing
worker dispatch independently even when recreation reports a failure, while
retaining a truthful failed heartbeat. Add repeated-tick and mixed-failure
tests. Do not change the publication hold or silently swallow failures.

Evidence: `recovery-boundaries.test.mjs`, `reviewer-vitest.log`.

### PS-AGE-API-031 — retain the provider's revocation correlation (P1)

Criterion: owner 16-1/16-3/16-4, 29 Oct 2026; published Google Play Age Signals
0.0.4 documentation (checked 29 Oct). Keep **open**; endpoints/storage remain
explicitly unfinished and are not demanded as completed by this review.

The strict schema in `roraArch/contracts/storeAgeSignal.js:27` has no
`installId` or equivalent provider correlation field. **I:** its ordinary
synthetic Android signal parses, but adding a synthetic `installId` fails.
The published guidance treats revocation payloads as a future owner console
fact. Google documents that revocations are correlated by this installation
ID, including a console CSV workflow; that mechanism is already a public API
fact. Without preserving a supported correlation, the later server flow cannot
associate the revoked installation with its account.
[Google revocation documentation](https://developer.android.com/google/play/age-signals/revoked-app-approval)

**Change:** specify a privacy-scoped provider-correlation field in this contract
(or explicitly name its companion endpoint), its lifetime and account binding,
and fixture-test the mapping. Pin the native SDK/status mapping: the active
documentation now specifies 0.0.4, with `ageSignalsStatus`, `ageRangeSource`
and a separate significant-change status; the report currently describes the
older verified/supervised vocabulary without a version. Document declined,
verification-required and pending/denied-change outcomes without collapsing
them into an age value. Console setup can remain owner-supplied; the wire
mapping should be agent-resolved before native implementations depend on it.
[Integration version](https://developer.android.com/google/play/age-signals/use-age-signals-api),
[response fields](https://developer.android.com/google/play/age-signals/understand-age-signals-responses)

Evidence: `age-contract-check.json`. This is a contract gap, not a claim that
the new age endpoints are already deployed or mishandling real accounts.

## Accepted corrections and carried evidence

- **#1168 / 011-A:** forwarding screens the authorized source text before
  destination creation, staging or insert; staged Look Into is now gated.
- **#1168 / 011-B:** keyed existence probes precede screening on reliable
  routes. Existing receipt handling still owns conflict/expiry and current
  visibility decisions. The 11-route probe fixtures pass; the actual Main
  attachment and staged Look Into regression suites pass. This is source and
  fixture acceptance, not phone or live replay proof.
- **#1168 / 011-C:** missing term IDs are opaque hashes; the no-ID canary is
  absent from matched log fields. Curated lists and hold handling remain open.
- **#1168 / 012-A:** the portal clock derives from `dueAt`, ticks and refreshes,
  with a manual refresh control. Rendering still needs release verification.
- **States:** 011 and 012 are correctly restored to open P0s, with incomplete
  language/hold and copy-removal/alert-retry work named separately.
- **Identity hook:** engine exceptions now refuse saving. Reader/setup callers
  expose unavailable outcomes; the documented Verse-config wording limitation
  carries. Standard profile settings paths reject the canary.
- **002 partial:** production `observe` is refused; the hold remains enforced.
- **010 partial:** ordinary steady-state blur, root-only explicit reveal,
  required reveal audit, and child-safety refusal at every tier pass. These do
  not cover the races and navigation state above.
- **031/903 partial:** lowest-band and revoked-consent pure rules, strict basic
  shape, quiet-hour boundaries and unknown-zone suppression pass. School-hour
  statutory scope is still **UNVERIFIED** and belongs to the coordinator's
  16-16 check; the official statute fetch returned 403 here too. No legal
  conclusion or current enforcement is inferred from the policy fixture.
- **008 and 012 intake:** prior accepted authority, SQL, retention, rollback
  and D-066 disposable proofs carry. Migration 05 is unchanged. Migration 06
  changes only its sensitivity comment; executable SQL is identical to the
  independently proved prior source, so its 7/7 disposable checks carry. Both
  are sensitive, owner-preapproved, and still require the release's catalog,
  runtime and live checks. No migration was written/applied in this review.
- **Bindings:** all 12 changed hashes match their exact server blobs or fetched
  Android `1a9266d5` blobs. Other legal fields are unchanged;
  `activationAllowed=false`. All three Vercel deployment guards remain false.

## Verification and limits

Fresh isolated snapshot: `.b6-builds/platform-sweep-review-bd51af75/source`.
No environment files, test-code CSV, parking files or dependencies were copied
from the candidate. Existing local dependencies were reused; loopback dummy
configuration and mocks were used, with no database/provider actions.

**Candidate checks:** 8 focused Vitest files, **161/161**; candidate node:test
media review, **18/18**. **Independent reviewer checks:** 3 Vitest reproductions,
2 node:test media reproductions, and 1 real Channel Hub service reproduction,
all confirm the described defects; one schema probe confirms the missing field.
Passing defect reproductions are not product passes. Initial local harness
errors (dependency link, test registration order and incomplete module mock)
were corrected; final logs contain the successful runs.

No broad historical suite rerun. The server's seven inherited whole-suite
failures remain carried, not independently reclassified. No portal build or
render test, production catalog read, phone gesture, install or owner
acceptance is claimed. Own 18-finding register and social ledger are unchanged.
Canonical server findings should receive the proposed states above; no
duplicate IDs were created in the iMac register.

MAIN UI TOUCHED: none. Skills used: none. Five inherited untracked entries
preserved. Source/frontend/native files untouched. Release 1 and its remaining
owner grant, deployment and benign phone proofs remain separate.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-bd51af75.md

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-bd51af75/

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
