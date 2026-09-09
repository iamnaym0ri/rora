# Legal release — current status

**The release is consolidated into one checkout, committed, and waiting on one
push.** Nothing has been deployed, no migration has been applied to production,
no policy has been activated and no notice has been sent.

There is a single checkout: `/home/iamnaym0ri/projects/rora`, branch `main`.
`/home/iamnaym0ri/projects/rora-legal-release-2026-09-07` was a **linked
worktree** of this same repository — `git rev-parse --git-common-dir` resolved to
`/home/iamnaym0ri/projects/rora/.git` from both, and its `.git` was a file
pointing into `.git/worktrees/`. Its branch and objects were therefore always in
the surviving repository; nothing had to be transferred. It is merged and
removed. `release/public-media-cache-2026-09-08` is kept as a branch ref, with
`refs/backup/2026-09-09-main` (`de7cf71f`) and `refs/backup/2026-09-09-release`
(`ba02b23b`) recording both tips as they stood before the merge.

Re-check remote ancestry immediately before pushing and use the head at that
moment rather than a SHA copied from here.

How the two checkouts became one, and what the archive moved, is recorded in
[consolidation-2026-09-09.md](consolidation-2026-09-09.md).

## 1. The problem this continuation existed to solve

The prepared release could not be deployed as an application. `legalRelease
Boundary` answered **503 `legal_release_not_ready`** to signup, login, password
reset, birthday collection, assent and every other account API. Only public
legal, catalog, CSRF, logout and separately guarded media stayed reachable.

The cause was one gate answering the wrong question. `assertLegalReleaseReady()`
decides whether the *intended future* Terms/Privacy pair may be **activated**:
it requires every recorded prerequisite, an effective date, and a catalog
already pointing at that pair. All three are false on purpose while existing
account holders are inside the advance-notice period for those documents. An
ordinary request was made to depend on that answer, so a policy date
deliberately set in the future read as a total outage.

The owner's two instructions — deliver notice 30 days ahead, and email only
after a working deployment — were therefore not actually in conflict. They only
looked incompatible because one boolean conflated serving with activating.

## 2. What changed

**Serving is now a separate question from activating.** `inspectLegalServing`
asks only what a request genuinely depends on: are the documents this deployment
*shows* attestable — the exact bytes whose digest is published, parsing to the
structure served, under the id derived from them — and is none of them presented
as current before its own effective date. That is true today, so the application
runs. `inspectLegalRelease`, `assertLegalReleaseReady` and
`activateLegalCatalog.mjs` are unchanged and still refuse.

**The transition state is the one the code already anticipated.**
`permitsLegacyLegalSettings` names exactly this pair:

- Terms stay `terms:2026-03-12:0fd2e027afe65b6a`, unchanged, so no new
  obligation lands on any existing holder.
- Privacy moves to `privacy:2026-09-05:067c5d437baa43d7`. Checked paragraph by
  paragraph against the deployed page: 28 of 31 paragraphs are verbatim the live
  March text. The three differences are the disclosure that a date of birth is
  collected, the disclosure that it is checked against the minimum age, and the
  working contact address. Disclosure precedes the collection rather than
  following it.

**A latent defect that would have broken signup regardless.** The birthday
routes compared `X-Rora-Privacy-Document` against
`release.intendedSelection.privacy` — a document no client can display — while
the client sends the id of the document it actually showed. That pairing could
only ever return 409. It now pins to the served document, which is what makes
the consent meaningful.

**Fail-closed no longer traps the account holder.** When the shown documents
cannot be attested, the boundary still closes, but reading a policy, checking
what you agreed to, reporting a problem, signing in, resetting a password,
requesting or cancelling deletion, and logging out stay open. Recording
agreement deliberately does not: consent to a document Rora cannot attest is the
exact thing the boundary exists to prevent.

**The upcoming documents ship as readable, not-in-effect records.** Terms r5,
Privacy r5 and Privacy r6 join the catalog as immutable entries with an
`upcoming` pointer. `/legal/upcoming` renders them, is registered at the top
level so the notice link answers a signed-out cold visit, and is named on the
current documents, in the legal history and in the legal navigation. Nothing on
that page records agreement.

**The effective date could not be a build constant**, so it is not one. It is
the later of actual publication and actual delivery plus the interval, and both
of those happen after the bundle exists. Baking it in would mean inventing a
date or spending a second deployment to correct it. The additive migration
`2026-09-09_legal_upcoming_notice.sql` records the two events and *derives* the
date, rounding up to the next 00:00 UTC so a deadline later in the day is never
truncated into an early activation. A date cannot be written without both
events, an event cannot be in the future, and it cannot be recorded twice. The
public catalog route serves what was recorded, and a database that cannot answer
costs the dates, not the documents.

**`main` was merged in.** `main` carried three media commits from 2026-09-08
that the release branch never saw. Nine files conflicted; the release version of
each is the later draft of that same work, not a rival — prefix purge is
preserved (the certified form; `files` returns success and evicts nothing), the
browser window is shorter, `main`'s object classification is kept verbatim, and
the moderation purge became durable instead of fire-and-forget. `main`'s
unreferenced admin bundle was dropped so the served bundle stays one build.
`2026-09-08_owned_media_historical_inventory.sql` is byte-identical on both
sides and stays applied-and-external.

## 3. Implemented media behaviour (unchanged, carried forward)

| Area | Result and evidence boundary |
| --- | --- |
| Public caching | Anonymous authority is checked first. Public user uploads and genuinely public Resource delivery may share caches: versioned edge lifetime 3,600 seconds, unversioned 300 seconds; browser `max-age=0, must-revalidate`. Independent source review expiry can shorten this. No per-upload manual source review is imposed on ordinary uploads. |
| Restricted delivery | An anonymous denial cannot become public because a signed-in viewer is allowed. Viewer-specific delivery stays private/no-store. Authority is rechecked before sending Storage results, including conditional responses. Public streams are bounded to 30 seconds. |
| Durable cleanup | Old pointers and registered derivatives are captured transactionally. Main, Verse, resources, account cleanup and ChannelHub storage removals use the durable fence. Supported writers lock the same fence before changing references. No database lock is held across a Storage network call. |
| Remaining references | A surviving reference retains the shared file without claiming byte deletion; current audience checks still govern access. A committed removal fence rejects reattachment. Storage metadata must confirm removal before completion. |
| Retry and progress | Claims, expiry and generations prevent stale completion. Failed cleanup retains pointers and retries. Namespace purge uses first purge, a ≥60-second refill drain and a second purge. A saved response is never reported as completed revocation. |
| Continuous worker | Bounded batches of five every 15 seconds, non-overlapping, SQL-coordinated. Immediate alert on thrown failure, overdue alert after two minutes, throttled 15 minutes per process, failed delivery retried. Restart may repeat an alert. Staged, unsent, unobserved. |
| Existing protections | 30-day voluntary recovery, urgent reviewed enforcement, distinct known-under-13 handling, correction/review, minimum age 16, exact assent and Verse continuity all remain. No real user deletion was used as a test. |
| Historical assets | 298 seed/library files and nine artworks remain unresolved and denied, with local SVG and neutral hero fallbacks. Pexels labels and `can_store_binary=false` were not converted into permission. |

## 4. Verified in this pass

- **Tests:** 121 across 21 files in the affected legal, signup, birthday and
  media scope, run serially. `legalRelease.test.mjs` was rewritten: the test
  that encoded the blanket 503 is gone, replaced by tests for a working account
  release, the shown-document pin (including refusal of the *later* document),
  the open-when-unattestable set, the UTC date boundary, digest tampering, and
  a check that the served privacy document actually discloses the birthday
  collection the app performs.
- **Migration rehearsal** on an isolated PostgreSQL 17.6 container (1 CPU,
  512 MiB, isolated network), applied on its real dependency: eight cases —
  ordinary round-up (18:00Z + 30d → the following date), exact midnight (no
  spurious round-up), later-of-two, future-event refusal, missing-event
  refusal, double-record refusal, the CHECK that forbids a date without its
  events, and the unrecorded end state. Container stopped afterwards.
- **Owner approval verified, not asserted:** Privacy r6 is r5 plus exactly
  three paragraphs, one each in P8, P9 and P10, matching the approved text
  verbatim — nothing removed, nothing else added, 14 identical section ids and
  titles. Terms r5 and its T19 hash match the recorded September 8 approval.
  Harness `harness/verify-privacy-r6-approval.mjs`; record
  `owner-approval-2026-09-09-privacy-r6.json`.
- **Builds:** frontend build passes with the legal-release integrity plugin and
  the private-data-plane bundle assertion (66 text assets, 0 forbidden
  findings). The admin bundle rebuilds **byte-identically** to the committed
  one. Backend production layout 4/4 (721 local modules, deterministic failure
  on a missing core module, honest degraded health, clean SIGTERM, non-zero
  fatal paths). Backend syntax checks pass.
- **Image:** rebuilt from the repository-root Dockerfile at `dfc7c72d` —
  `sha256:bb7e3ddb2a61d0dceaf7d8c7e81f6f8e53e7a1ae5ff283b47132d7a70b0803bf`,
  913 source files, Node 22.23.2. Verified *from inside the image*: the
  Dockerfile's own legal integrity gate passes, the shipped catalog carries five
  documents with the right current and upcoming pointers, serving readiness
  reports zero issues, activation stays blocked with `legal_release_not_ready`,
  and a start without secrets exits 1. It supersedes `sha256:a6152645…`, which
  predated these changes. Packaging evidence only; Railway builds its own.
- **Source bindings:** 228, zero mismatched, regenerated through the existing
  generator rather than hand-edited.
- **Release requirements:** four of fourteen verified —
  `operator_identity`, `liability_choice`, `schema_and_workers` and now
  `reviewedFinalDocuments`. Activation correctly remains blocked and no date was
  invented.

Boundaries that still hold: these are local and isolated proofs. There are no
live cold/warm timings, origin-byte savings, warmed-variant removal
measurements, or observed production cleanup and alert outcomes for this
release.

## 5. Infrastructure — three open questions answered from live state

- **Cloudflare.** The maintenance token works; it is in `.env` as
  `RORA_RELEASE_TOKEN`, not `CLOUDFLARE_RELEASE_TOKEN`. Zone, zone settings,
  cache rules and Worker routes all read. Four rulesets exist and only one is
  zone-owned: the two certified cache rules, bypassing all of
  `api.rorasocial.com` except `GET|HEAD /media/v1/o/*`, which respects the
  origin for both edge and browser TTL. **Every transform phase is absent** —
  `10003 could not find entrypoint ruleset`, which is absence rather than
  denial because the same token reads the cache entrypoint. **Zero Worker
  routes**, so the account-level Workers Scripts grant that was requested has
  nothing to read and is not needed. `api` is the only proxied host. Cache
  Reserve and Regional Tiered Cache return `1135` (not entitled),
  `always_online` is off and `browser_cache_ttl` is 0. Therefore
  **`RORA_MEDIA_PURGE_EXTRA_PREFIXES` stays empty**: no alternate delivery,
  rewrite or alias namespace exists for a purge to miss. Capture:
  `public-cache-cloudflare-effective-state.json`.
- **Vercel.** Project `rora` (`prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0`), production
  branch `main`, root `rora-frontend`, **`sourceFilesOutsideRootDirectory` is
  already true** — which is what lets the build reach root `shared/`, imported
  by both `vite.config.js` and the legal pages. Framework defaults supply
  `npm run build` and `dist`. The prebuild runs backend contract scripts that
  use only Node builtins and already succeed on the serving deployment, so no
  `backend-logic` install is required. Node 24.x built the final source
  locally. **No change is needed.**
- **Railway.** Patch `fb3a0cbe-bb6b-48e6-900f-507b5d4527fa` is confirmed
  `STAGED`, `appliedAt: null`, and correct as written. **Writes on this
  environment apply live** — `serviceInstanceUpdate` does not stage and
  `environmentPatchCommit` commits — so no further settings can be staged ahead
  of the push. A probe established this; it was reverted, and `verse rec
  worker` now reads identical to the state found, with no deployment triggered.

**A gap the previous pass did not cover:** all three cron entrypoints
(`computeDailyStats.js`, `computeAudienceDaily.mjs`, `licensedAssetFetcher.js`)
import root `shared/legal/releaseGuard.mjs`, but the services run with
`rootDirectory` `/backend-logic`. After the push their builds still succeed and
their next scheduled **run** fails on a missing module. They need the same
repository-root Docker packaging, with their own start commands and schedules
preserved. Because Railway writes apply live, this must land *with* the
rollout — applied early it would point at a Dockerfile the deployed commit does
not contain.

**`audience daily` has been CRASHED since 2026-09-08T23:57Z**: it holds no
database credentials and fails at import. Its release gate and its purpose gate
would refuse it in any case, because new audience processing is paused in this
release. It was deliberately not given credentials, which would grant a paused
workload data access without an approved purpose.

Full capture: `public-cache-infrastructure-final.json`.

## 6. Production database state

Read directly from production before handing over (read-only, identity
`postgres`/`postgres`/17.6):

- **Ten applied ledger entries** — one prepare and nine controls — matching the
  documented set, the last being `2026-09-08_media_cache_preparation.sql` at
  `2026-09-09T02:42:08Z`.
- **All fourteen registered transitions pending**, every registered hash
  matching the file on disk.
- The historical inventory is **absent from the legal ledger** (0 rows), exactly
  as documented; it must never be replayed.
- `legal_documents` and `legal_current_documents` exist;
  `legal_upcoming_notice` does not yet.

The registered order is the previous thirteen plus
`2026-09-09_legal_upcoming_notice.sql` last. The media cutover still runs after
the older authorizer postlude, so v3 is not overwritten.

## 7. What remains

### Owner-only

1. **The push.** `git push origin release/public-media-cache-2026-09-08:main`,
   a fast-forward. Then apply Railway patch `fb3a0cbe` to the `rora` service and
   pick the writer/traffic window.
2. **The retired hosted project `tsghhaohnxlbdsrawsbc`.** The one genuinely
   missing credential. Its own Storage administration or a scoped service-role
   key is required to close its public delivery path; the self-managed key must
   never be sent to it. Without this, that origin stays open and
   `origin_and_cdn` cannot complete. Its S3 endpoint is still configured in the
   backend environment.
3. **Mailbox coverage.** Reply to the message already received, confirm the
   reply is visible in the contact inbox, and confirm the checking/absence
   arrangement in `closure-operations.md` or an equally workable one.
4. **Remaining geographic, provider and copy facts.** Actual EU/UK
   participation, targeting and monitoring; the narrow size and affiliate
   facts; applicable teen safeguards; hosting plan, regions and retention
   facts; and the copy-specific recovery, hold, review and expiry decisions.
5. **The `audience daily` schedule** — pause it until activation, or accept the
   nightly failure as expected.

### Agent-owned, after the push

1. Verify serving identity: Vercel deployment, Railway deployment, `/health`
   `deployedSha`, admin bundle.
2. Apply the three cron packaging changes.
3. Fresh data backup and restriction/erasure authority capture; quiesce
   incompatible writers, keeping public legal, help and exit reachable.
4. Run the fourteen transitions once through `applyLegalMigration.mjs` with a
   new private receipt.
5. Close the self-managed `rora-media` raw-public bypass, and the retired
   origin if its credential arrives. Verify anonymous denial at the raw URL and
   at a warmed edge path.
6. Live acceptance: warm `CF-Cache-Status: HIT` with POP and Age, origin-byte
   saving, private denial, real revocation against warmed GET/HEAD/Range/
   conditional URLs, shared-reference cleanup, worker
   failure/retry/drain/restart, and the deployed cleanup and attention route.
7. Record the publication and delivery events, read back the derived date, and
   send the authorized notice to the refreshed recipient list.
8. Commit the outcomes and close the remaining requirements the live evidence
   supports.

### Genuinely future, not blocked work

The updated Terms and Privacy **activate 30 calendar days after the notice**,
rounded up to the next 00:00 UTC. That is a separate later step using
`activateLegalCatalog.mjs` with its own prerequisite and ledger gate. It is not
part of this task and must not be labelled complete today. Ten of the fourteen
release requirements remain unverified, and most of them are closed by step 6
above rather than by a decision.

## 8. Policy and package identities

- Terms in force: `terms:2026-03-12:0fd2e027afe65b6a`.
- Privacy in force on deployment: `privacy:2026-09-05:067c5d437baa43d7`.
- Upcoming Terms: `terms:2026-09-08.r5:d8976c930f732319`; T19 SHA
  `d28e16593ad1a4fa4315b7dd8171cdb0dc822081d1d06c333e12c3982ae77df8`.
- Upcoming Privacy: `privacy:2026-09-09.r6:6c07fc4c65bec7d8`, owner-approved,
  superseding `privacy:2026-09-08.r5:846bdf702679b580` which keeps its own
  immutable record.
- Publication, delivery and effective dates: **unset**, by design.
- Notice wording: the owner-authorized body in `changes-notice.json`. The only
  permitted substitution is the verified link. The previous ten-paragraph draft
  is superseded and preserved in the archived copy.

The prepared static package under
`../legal-completion-2026-09-06/refinement/release/notice-package/` is retained
as evidence but is **not** the adopted route. The in-app route serves the same
approved bodies, answers a signed-out cold visit, and shows the recorded date
without a second deployment or separate host header mapping.

## 9. Resource execution

One substantial job at a time, no subagents, no parallel builds. Heavy work ran
under `nice 10` and best-effort I/O priority 7. The rehearsal database was
capped at one CPU and 512 MiB and stopped afterwards; the BuildKit builder was
capped at one CPU, 1,536 MiB, no swap, and was removed after the image build.
Memory availability stayed near 3 GiB and swap counters did not grow throughout.
Progress is checkpointed in `execution-progress.json`. Existing evidence was
reused rather than regenerated; the private recovery snapshot was not recopied.

Current runbook: [deployment-handoff.md](deployment-handoff.md).
Owner actions: [owner-decisions.md](owner-decisions.md).
Timing: [notice-timing.md](notice-timing.md).
