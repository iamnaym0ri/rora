# Consolidation — merge, archive, and what is left

2026-09-09. One canonical checkout, the release work merged into it, reports
older than a day archived, and the extra directory removed. Nothing is deployed.

Current runbook: [deployment-handoff.md](deployment-handoff.md).
Release status: [report.md](report.md).
Archive index: [../../archive/2026-09-09-consolidation/archive-index.json](../../archive/2026-09-09-consolidation/archive-index.json).

---

## 1. What the extra directory actually was

A **linked worktree**, not a clone and not a copy. The evidence, read from both
directories:

| check | `projects/rora` | `projects/rora-legal-release-2026-09-07` |
| --- | --- | --- |
| `--show-toplevel` | `/home/iamnaym0ri/projects/rora` | `/home/iamnaym0ri/projects/rora-legal-release-2026-09-07` |
| `--git-dir` | `…/rora/.git` | `…/rora/.git/worktrees/rora-legal-release-2026-09-07` |
| `--git-common-dir` | `…/rora/.git` | **`…/rora/.git`** | 
| `.git` entry | directory | file: `gitdir: …/rora/.git/worktrees/…` |

Both resolved to the same common Git directory, and `git worktree list`
registered both. Every object and ref was therefore already in the surviving
repository, so **no history had to be transferred** — the branch was never
anywhere else.

Why it existed is legible from the content rather than the reports: 140 of the
canonical checkout's dirty paths were the same files the release branch had
committed, and 105 of those were byte-identical to the release version. The
legal work was developed in the canonical checkout, then a worktree was created
to commit it without disturbing the ~300 dirty files around it. No process,
mount or task session was using the directory when it was removed.

## 2. The merge

`main` (`de7cf71f`) was an ancestor of the release head (`ba02b23b`), so the
integration was a fast-forward. It was blocked by **385 paths**: 73 tracked
files with local modifications and 312 files the release adds that already
existed untracked.

Every one was classified before anything was moved, rather than resolved with a
blanket "ours" or "theirs":

| classification | count | disposition |
| --- | --- | --- |
| byte-identical to the release version | 105 | superseded; nothing to lose |
| differs, content matches a release-branch commit | 1 | superseded by a later commit on the same branch |
| differs, content unique to the working tree | 34 | inspected individually (below) |
| untracked, added by the release | 312 | earlier copies of the same files |

For the 34 unique ones the test was whether every line the working tree added
over `main` still exists in the release version. Most were fully represented.
Where they were not, the release is the later and larger implementation of the
same concern — `legalReleaseBoundary.js` 1,424 bytes against 3,898,
`legal_media_authority.sql` 6,509 against 12,417 — except for the audience
files, where the release is deliberately *smaller* because audience processing
is paused in this release. The working tree's audience edits turned out to be
exactly the legal guards the release re-implements with an added purpose gate.

### Two files the release calls but had never committed

This is the finding that mattered. Merging the branch alone would have deployed
two silent breakages:

- **`identityModel.saveUser` took four arguments**; `authOnboardingService`
  calls it with five. Production carries both `save_user(text,text,text,text)`
  and `save_user(text,text,text,text,date)`, and `public.rora` has its
  `birth_date` column, so the four-argument overload would have resolved
  quietly and dropped the birthday — the one field this release exists to
  collect lawfully.
- **`Auth.jsx` passes `onExit={logout}`** to a `LegalConsentOverlay` that had no
  `onExit`. The prop was ignored, so the acceptance gate offered exactly one
  button: accept. That is the trap the release is supposed to remove.

Both are committed as `e7a8d912`.

### What was preserved, and where

| artefact | contents | location |
| --- | --- | --- |
| protective refs | `de7cf71f`, `ba02b23b` | `refs/backup/2026-09-09-main`, `refs/backup/2026-09-09-release` |
| branch ref | release tip retained | `release/public-media-cache-2026-09-08` |
| scoped stash | 73 tracked + 282 untracked | `stash@{0}`, kept until restoration is proven unnecessary |
| content archive | all 385 blocking paths | private recovery, `canonical-blocking-worktree-content.tar.gz` |
| worktree-unique files | 3,006 | private recovery, `worktree-unique/` |

The worktree did hold content that existed nowhere else: a 2,826-file baseline
snapshot, a larger `legal-completion` baseline, browser results, reference
sources, an older `docs/parking.md`, and a stale two-file draft of the landing
`experience/` components. All of it was moved to private recovery before the
directory was removed; the six superseded public-cache report bodies went into
the archive instead, because they are report bodies rather than working
snapshots.

`git worktree remove` then succeeded **without `--force`**, because everything
unique had already been accounted for and only verified duplicates and
disposable trees remained. The three `node_modules` entries were symlinks into
the canonical checkout and were unlinked rather than followed.

### Unrelated work that survived and was then committed

The merge left the canonical checkout's unrelated work untouched: 34 deletions,
28 modifications and 62 untracked files. Each coherent group was verified and
committed separately.

| commit | work |
| --- | --- |
| `24af94a9` | recipe layouts, phone and tablet pass over all nine, plus the re-frozen intent surface |
| `a0bbfca6` | settings reads a policy in-app instead of a new tab |
| `ab1658e2` | feed deep link: a legacy predefined post carries a template key, not a Verse ID |
| `f3ad0a3e` | Linux visual baselines for signup and login |
| `82b2b612` | landing rebuilt around `components/experience/`, verified by rebuilding to the same asset hashes |
| `01cf5569` | brand screenshots re-shot against the current product |

Deliberately uncommitted: the five `docs/parking*` briefs, and untracked report
assets and baseline snapshots that were never in Git.

One hazard was closed in passing: `rora-frontend/dist-legal-preview` held 124 MB
untracked **and un-ignored**, one `git add -A` away from entering history. It is
now ignored.

## 3. The archive

Cutoff captured once at the start and applied to every candidate:
**2026-09-08T19:55:54Z**, the execution start minus 24 hours.

Dates came from the report's own evidence first — a date in the name, then Git
history, then file mtime — with the basis recorded per entry.

| | count |
| --- | --- |
| loose report notes moved | 43 |
| report directories moved | 13 |
| **total records** | **56** |
| tracked files now in the archive | 409 |
| untracked report assets moved beside their reports | 18 groups (66 MB, still untracked) |
| retained in `docs/reports/` with a named reason | 5 |

`docs/reports/` now holds four entries: the three live legal families, the
report assets, and one current report.

### Two date judgements worth naming

- **`cloudflare-cache-release-2026-09-08`** landed at 19:31Z, 24 minutes before
  the cutoff. Archived on that evidence rather than rounded up.
- **`recipes-mobile-refinement-2026-09-08.md`** has a date-only name and an
  mtime of 08:50Z, both before the cutoff — but it described work that was
  still uncommitted. It stayed, because archiving it would have filed away an
  unresolved obligation rather than a finished one. It has since been committed.

### Retained in place, with the dependency

| kept | why |
| --- | --- |
| `legal-release-execution-2026-09-07` | the current status and runbook; 28 of its files are source-bound, and `applyLegalMigration.mjs`, `activateLegalCatalog.mjs` and `restoreQuarantine.mjs` read `migration-phases.json` from it |
| `legal-completion-2026-09-06` | `refinement/prepare-release.py` and `notice_package.py` run on every regeneration; `activateLegalCatalog.mjs` reads `refinement/release/` at activation |
| `legal-final-repair-2026-09-07` | `readiness.json` feeds `prepare-release.py` and, with `liability-recommendation.md`, is source-bound |
| `docs/reports/assets` | report assets, not a dated report |

### References that followed the move

Five real data dependencies and two comments were updated: the two PostgreSQL
proofs that read `privacy-tos-recon`'s metadata, the cookie-session evidence
check, `build-report.py`, `finalize-execution.py`, and the two feed-latency
comments. Paths inside the untracked `refinement/baseline/` snapshot were left
exactly as they were — they are records of what was true then, not links to
maintain.

### Evidence kept out of the archive

143 untracked baseline files from two report directories went to private
recovery rather than into a public archive: they were never in Git and they are
working snapshots. One archived note carried the operator's personal Gmail
address, which appears nowhere in the tracked repository; the committed copy is
redacted and the unredacted original is kept privately.

### What the gates caught

Regenerating the source bindings after the moves surfaced a real defect that had
nothing to do with archiving: an `owner-decisions.md` edit made after the
previous regeneration left binding 30 stale, which would have failed the Vercel
build at `assertLegalArtifactIntegrity`. Bindings now stand at 234, zero
mismatched.

## 4. Verification from the single checkout

| check | result |
| --- | --- |
| affected legal, signup, birthday, media and activation tests | 128 passed across 22 files |
| Command Panel operations + freeze contract | 18/18 and 9,526/9,526 |
| backend production layout | 4/4, 721 local modules |
| frontend build + private-data-plane bundle assertion | pass, 0 forbidden findings |
| landing build | pass, reproduces the committed asset hashes |
| admin bundle | rebuilds byte-identically |
| source bindings | 234, 0 mismatched |
| backend image | rebuilt from `main`, verified from inside |
| production ledger | 10 applied, 14 pending, hashes match disk, applied hashes untouched |
| references to the removed path | only in `.log` evidence, which is historical fact |

The rebuilt image is
`sha256:4d7e4755a27e3c010fa686ead03e72d8fb25cc54d9964119161a5ca6ff23f005`. It
supersedes the two earlier images, which predated the two files the release
calls. Inside it: the Dockerfile's own integrity gate passes, the catalog
carries five documents with the right current and upcoming pointers, serving
readiness is clean while activation stays blocked, the birthday argument is
present, and the activation gate ships.

## 5. Two operational changes made during this pass

- **`audience daily` is suspended, not repaired.** It had been crashing nightly
  since 2026-09-08T23:57Z for want of database credentials. Its Railway cron
  schedule is cleared, so the failure stops; nothing else about the service
  changed. It was deliberately not given credentials — that would hand a paused
  workload data access with no approved purpose, and both its release gate and
  its purpose gate would refuse it anyway. Resuming is one field, recorded in
  the runbook.
- **Activation no longer depends on anyone remembering a date.**
  `npm --prefix backend-logic run check:legalActivation` answers, read-only and
  safe to schedule, whether the 30-day date has arrived and if not why — no
  transition yet, no recorded events, or a date still ahead with the days
  remaining. When due it either names every unmet prerequisite or prints the two
  steps activation actually needs. It performs neither. Seven tests cover the
  branches that only occur weeks out, including the day-before/day-of boundary.

---

## 6. What is left

### The one action that starts everything

```sh
cd /home/iamnaym0ri/projects/rora
git push origin main
```

`main` is **43 commits ahead of `origin/main`** (`4fc7df43`). Re-check remote
ancestry immediately before pushing and use the head at that moment. Both Vercel
and Railway deploy from GitHub `main`, so the one push moves the frontend, the
backend and the cron services together. Then apply Railway patch
`fb3a0cbe-bb6b-48e6-900f-507b5d4527fa` to the `rora` service.

### Owner-only, and genuinely blocking

1. **The push and the Railway patch**, plus the writer/traffic window.
2. **The retired hosted project `tsghhaohnxlbdsrawsbc`.** The one credential
   still missing. Its own Storage administration is required to close its public
   delivery path; the self-managed key must never be sent to it. Until then that
   origin stays open and `origin_and_cdn` cannot complete. Its S3 endpoint is
   still configured in the backend environment.
3. **Mailbox coverage** — reply to the message already received, confirm it is
   visible in the contact inbox, and confirm the checking arrangement.
4. **Remaining geographic, provider and copy facts** — EU/UK participation and
   targeting, the size and affiliate facts, applicable teen safeguards, hosting
   plan and regions, and the copy-specific hold and expiry decisions.

### Agent-owned, immediately after the push

1. Verify serving identity: Vercel deployment, Railway deployment, `/health`
   `deployedSha`, admin bundle.
2. Apply repository-root Docker packaging to the three cron services, preserving
   each command and schedule. Their entrypoints import root
   `shared/legal/releaseGuard.mjs`, so under the current `/backend-logic` root
   their builds succeed and their next scheduled run fails on a missing module.
   Railway writes apply live here, so this must land with the code, not before.
3. Fresh data backup and restriction/erasure authority capture; quiesce
   incompatible writers while keeping public legal, help and exit reachable.
4. Run the **14** registered transitions once through `applyLegalMigration.mjs`
   with a new private receipt. The media cutover stays after the older
   authorizer postlude; the historical inventory stays external and is not
   replayed.
5. Close the self-managed `rora-media` raw-public bypass, and the retired origin
   if its credential arrives. Verify anonymous denial at the raw URL and at a
   warmed edge path — an application denial is not enough while a public bucket
   URL still serves bytes.
6. Live acceptance: warm `CF-Cache-Status: HIT` with POP and Age, origin-byte
   saving, private denial, real revocation against warmed
   GET/HEAD/Range/conditional URLs, shared-reference cleanup, worker
   failure/retry/drain/restart, and the deployed cleanup and attention route.
7. Record the publication and delivery events, read back the derived date, and
   send the authorized notice to the refreshed recipient list.

### Release requirements

**4 of 14 verified** — `operator_identity`, `liability_choice`,
`schema_and_workers`, `reviewedFinalDocuments`.

**10 outstanding** — `contact_and_market_scope`, `origin_and_cdn`,
`retained_copies`, `deployed_scheduling`, `provider_configuration`,
`mailbox_delivery`, `absence_and_removal`, `age_and_regions`, `advance_notice`,
`admin_data_handling`. Most close on the live measurements in step 6, not on a
decision.

### Future, and not blocked

The updated Terms and Privacy take effect 30 calendar days after the notice,
rounded up to the next 00:00 UTC. Activation is a separate step then, gated by
`check:legalActivation` and performed by `activateLegalCatalog.mjs` plus a
deployment installing `catalog.next.json` as `shared/legal/catalog.json`. No
date exists yet, by design, and none was invented.

## 7. Status at the real environments

| environment | state |
| --- | --- |
| GitHub `main` | `4fc7df43`; 43 commits behind the local candidate |
| Vercel (`rora`) | serving `4fc7df43` since 2026-09-05; no change required |
| Railway `rora` | serving `4fc7df43`; patch `fb3a0cbe` staged, unapplied |
| Railway crons | `verse rec worker` and `scrapper` scheduled; `audience daily` schedule cleared |
| Production database | 10 applied, 14 transitions pending; `legal_upcoming_notice` absent |
| Cloudflare | 2 certified cache rules, 0 Worker routes, 0 transform rulesets; no change required |
| Self-managed `rora-media` | still raw-public; closes at the cutover |
| Retired `tsghhaohnxlbdsrawsbc` | still open; blocked on its own credential |
| Policy selection | Terms 2026-03-12, Privacy 2026-09-05; r5/r6 published as upcoming, not in effect |
| Service notice | not sent |
