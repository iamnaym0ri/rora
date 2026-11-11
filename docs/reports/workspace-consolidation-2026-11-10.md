# Rora workspace consolidation — 10 November 2026 UTC

## Completed result

`/home/iamnaym0ri/projects/rora` is now a healthy, independent clone on `main`,
tracking GitHub `main` at `df4c5a7d6a817f93547294ca7452a31ae11664d4` (T).
T contains release 2.2.13, `c1e0562f607591bb36cc0bd63363f01a8894f86e` (R),
plus four documentation-only receipt commits. There is no product difference
between R and T. This establishes the current baseline for website UI work.

GitHub `main` advanced from `b4642c052118e47f296f9373b494e0deb673d1ae`
by fast-forward with an expected-old-SHA check and no force. `prod-pin` remains
at R. No deployments, migrations, phone builds or installs were performed.
Backend, frontend application source, native projects, and shared product code
in the new checkout are unchanged from T.

The website is running at **http://localhost:5173**, using the existing hosted
backend. Apple, Google and Discord sign-in buttons render successfully.
The local development configuration and these reports remain uncommitted so
the remote baseline stays exactly T.

## Source recovery and preservation

The original primary clone failed `git fsck --connectivity-only` with missing
commit/tree objects. It was not repaired in place. A fresh GitHub clone passed
connectivity checks both before the swap and after importing local history.

The old clone remains at:

`/home/iamnaym0ri/rora-consolidation/2026-11-10/old-primary`

Before removal or replacement, all 70 registered worktrees were inventoried.
Their modified, untracked and non-disposable ignored files were copied into
private archives with hashes checked against the source. Original indexes and
binary working/staged patches were also saved. Dependency caches and recognized
generated build directories were excluded. The result is 1,547 preserved files
in 70 archives, totaling 71,691,284 compressed bytes.

All 73 original local branch tips are reachable in the healthy clone through
local tags under `archive/local-2026-11-10/`. Twenty incremental bundles preserved
history not otherwise available from the fresh clone. Detached worktree commits
also have local tags under `archive/worktree-2026-11-10/`.

The owner's original tracked edits and untracked documents are additionally
saved on the **local-only** branch `owner/wip-2026-11-10`, commit
`8e5db3ee79bbcf0082a4f2f4ac9631f694490e08`, based on the old checkout's
`3bec2537f79d8394c0e7aad7b07ae91e24b272b0`. Ignored environment files are
preserved privately, not in that commit. Older theme edits, notes and mockups
were not reapplied over the released application.

The primary's frontend environment files were restored privately for website
development. Backend credentials remain in the protected recovery copy;
no local backend needs to run for this workflow.

## Local cleanup

Removed **69 obsolete linked worktrees**, then pruned their registrations.
Every removal required an unchanged HEAD/status snapshot, verified preservation
of unique files, a reachable tagged source commit in the healthy clone, no
process using the directory as its working directory, and the expected Git
common directory. The new primary has one registered worktree.

Three dormant directories were moved intact to the private recovery area's
`reference-material/`: `rora-verse-reader-investigation`,
`rora-verse-design-kit-2026-10-18`, and `rora-archives`.

Eight Rora-named directories remain in `projects`:

| Directory | Reason retained |
| --- | --- |
| `rora` | Authoritative application checkout for website work |
| `rora-main-b4` | Independent active server relay clone |
| `rora-audience` | Separate audience repository |
| `rora-infra` | Backup/Supabase infrastructure |
| `rora-relay` | Active relay tooling repository |
| `rora-relay-fix-b4` | Worktree of the separate relay repository |
| `rora-relay-prep-b4` | Worktree of the separate relay repository |
| `rora-relay-ui` | Worktree of the separate relay repository |

The server runner still uses `/home/iamnaym0ri/projects/rora-main-b4`.
The protected release checkout `/home/iamnaym0ri/rora-ps-release22/wt`
is independent of the old primary and remains intact. Relay configuration and
processes were not changed or dispatched; the board health endpoint returned 200.

Git uses the existing authenticated socket at
`/home/iamnaym0ri/.ssh/rora-agent.sock` through this clone's `core.sshCommand`.
This removes dependence on the shell inheriting `SSH_AUTH_SOCK`; after a WSL
restart the owner still needs to start/unlock the agent as before.

## Remote cleanup

Saved the full pre-cleanup remote refs and created/verified **110 remote tags**:
108 `archive/2026-11-10/<branch>` snapshots, one
`archive/2026-11-10/main-before`, and `release/2.2.13` pointing at R.
All 102 deleted historical branch tips remain reachable through those tags.
Deletions used expected-SHA checks in atomic batches to reject concurrent edits.

The eight retained original branches are:

- `main`
- `prod-pin`
- `server/platform-sweep-2213-r`
- `server/platform-sweep-2213`
- `android/platform-sweep-226`
- `ios/platform-sweep`
- `server/c7-website-r7-aesthetic`
- `fable/aesthetic-desktop-tablet-parity`

The two Aesthetic branches remain references for the website phase. Their older
product changes were not merged. Agent report branches remain separate; their
tips are archived without importing reports into `main`.

**Automation effect:** advancing `main` activated its existing Dependabot
configuration. GitHub created 24 new dependency-update branches and PRs
(#3–#26). The final observed count is therefore **32 remote branches: eight
retained originals plus 24 new bot branches**. These new proposals were not
reviewed, merged, closed or deleted during cleanup. They are not remnants of
the old workspace.

## Website development repair

Installed frontend and backend build-check dependencies from T's existing
lockfiles using Node 22.23.4 and `npm ci --no-audit --no-fund`. Lockfiles did
not change; no backend service was started.

`rora-frontend/vite.website.config.mjs` extends the released Vite configuration
only during development when `VITE_DEV_BACKEND_URL` is set. It uses the local
browser origin for both API base settings and proxies `/rora/`, `/verses/`,
`/api/`, `/uploads/`, and `/media/` to the hosted backend. Cookie domains are
rewritten for the local host; secure cookie attributes and TLS verification
remain enabled. Backend auth/CORS/CSRF logic is unchanged.

`npm run dev` selects this configuration. Production and native build commands
continue using the unchanged released `vite.config.js`. An initial attempt to
edit that shared configuration correctly failed the legal source-integrity
check; moving the development extension into its own file resolved the issue
without altering the integrity manifest or weakening the check.

Start subsequent sessions with Node 22:

```sh
cd /home/iamnaym0ri/projects/rora/rora-frontend
npm run dev -- --port 5173 --strictPort
```

The existing gitignored `.env.development.local` selects
`https://api.rorasocial.com`. Hosted accounts/data are shared with production.
OAuth button rendering is verified, but an Apple OAuth login was not performed.
Hosted provider callbacks remain hosted; use account/password sign-in for
local work. No authenticated data-changing UI actions were exercised.

## Verification

- Main's ancestry and the docs-only R-to-T difference were verified before the
  fast-forward; local `HEAD`, `origin/main` and remote `main` agree on T.
- Fresh and final Git connectivity checks passed. All preserved local refs
  and remote archive tags were verified before cleanup.
- `npm run build` passed: Command Panel isolation, 18 contract tests,
  9,813 frozen-file checks, Vite build and public-document rendering, followed
  by the bundle assertion (97 text assets, zero forbidden findings).
- Browser checks passed on both `localhost` and `127.0.0.1`: three provider
  buttons, provider/signup/link-context responses 200, CSRF response 200 with
  matching local cookie, no Vite overlay or page errors. Signed-out `/me` 401
  responses were expected.
- Development config checks passed; production/native build configurations
  have no development API override. Configuration syntax and scoped diff
  whitespace checks passed.
- Backend, application source, native source and shared code match T exactly;
  package lockfiles are unchanged.
- API health still identifies R. Latest deployment IDs for all observed
  Railway services and all three Rora Vercel projects were unchanged before
  and after the main update and branch deletions. API git trigger remains
  `prod-pin` only. The admin portal is mounted by the existing API service.
- The server relay paths remain valid and board health returns 200.

## Retained and outside this cleanup

Laptop/iMac worktrees, signing material, their local-only files and the iMac's
unpushed context commit were not accessed or changed from this server. Their
machine-specific cleanup and offline signing-key backup remain owner/coordinator
tasks. The active agent clones remain available for store work.

The original corrupt clone and private recovery archives are deliberately
retained outside `projects`; no automatic deletion is scheduled. Retain them
for at least 30 days while confirming the workspace. No immediate Git object
pruning or reflog expiry was performed.

## Evidence and recovery

Private recovery instructions:
`/home/iamnaym0ri/rora-consolidation/2026-11-10/RECOVERY.md`

Evidence directory:
`/home/iamnaym0ri/rora-consolidation/2026-11-10/evidence/`

It includes remote refs before/after; original worktree/ref inventories; failed
old and passing new connectivity logs; archive manifests and hash verification;
local-ref/WIP preservation; removed-worktree and deleted-branch lists; archive
tags; build/install logs; browser results; deployment observations; relay health;
and the new Dependabot PR inventory. Archives and original environment files
are private recovery material and must not be published with the source.
