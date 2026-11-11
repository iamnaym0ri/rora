# Website source and branch audit — 2026-11-09 Pacific

Historical audit, before cleanup. Local and GitHub `main` now point to `df4c5a7d`.
See [the completed consolidation report](workspace-consolidation-2026-11-10.md)
for the current workspace, branch inventory, and verification.

## Finding

The local website is serving an old checkout. Production release 2.2.13 is ahead
of both the local `main` branch and GitHub's `main`. The missing Apple button is
a confirmed frontend source difference, not an unavailable provider on the
backend used by the local browser.

| Source | Commit | Commit date (Pacific) | Relationship |
| --- | --- | --- | --- |
| Local `main`, served on port 5173 | `3bec2537f79d8394c0e7aad7b07ae91e24b272b0` | September 26 | 530 commits behind GitHub `main` |
| Current GitHub `main` | `b4642c052118e47f296f9373b494e0deb673d1ae` | October 8 | 1,627 commits behind `prod-pin` |
| Current GitHub `prod-pin`; release 2.2.13 | `c1e0562f607591bb36cc0bd63363f01a8894f86e` | November 9 | Matches the live API SHA and the verified web release receipt |
| Current release verification branch, `server/platform-sweep-2213-r` | `df4c5a7d6a817f93547294ca7452a31ae11664d4` | November 9 | Carries the release and subsequent verification documentation |

GitHub's live compare API confirmed both ancestry relationships. The combined gap
from local `main` to the production pin is therefore 2,157 commits. These are
Git history counts, including merges/documentation, not counts of UI features.
Pulling `main` alone would still leave the website behind production.

## Apple button: exact cause and verification

- Local `rora-frontend/src/main/utils/authProviders.js:30` uses
  `envFlag(import.meta.env.VITE_AUTH_APPLE_ENABLED, false)`.
- The local development environment has no Apple enable override.
- Current GitHub `main` contains that same older default.
- The `prod-pin` version uses the same expression with fallback **true**. Its
  comment records the PLATFORM-SWEEP 703 decision. The provider visibility
  contract still requires the backend to answer `available: true` before Apple
  appears.
- Both `http://localhost:5173/rora/main/auth/providers` and the hosted API answer
  `apple.available: true`.
- Fresh Chromium visits to `/login` confirmed production renders Apple, Google,
  and Discord; localhost renders Google and Discord only.
- The live entry asset `/assets/index-CbhjEWIT.js` contains the compiled Apple
  fallback `true`, consistent with the production release source.

Enabling the local flag could make this one button appear, but would not bring
the rest of this checkout up to the released website. No flag was changed during
this audit. The prior local OAuth callback limitation also still applies.

## Branch/worktree inventory

| Inventory | Count | Meaning |
| --- | --- | --- |
| Local branches | 73 | Named refs in this local repository |
| Registered local worktrees | 70 | Separate checkouts that can serve different source versions |
| Detached worktrees | 11 | Checkouts pinned to commits without an attached branch |
| Current GitHub branches | 110 | Enumerated through all three API pages, including the final empty page |
| Local branch tips fully contained in current GitHub `main` | 46 | Includes `main` itself: 45 historical topic branches are already incorporated by ancestry |
| Local branch tips not fully contained in `main` | 27 | Cannot be called active or obsolete solely from this result; production has continued beyond `main` |

Remote branch families: server 55, Android 26, iOS 16, coordinator 6; one each
for audit, fable, hotfix, main, phase11ux, prod-pin, and rollout.

There is substantial retained development history. Examples of older local
branches incorporated into `main` include the `track-b/p1-foundation` through
later mobile foundation phases and several Phase 8B branches. Current release
activity is visible on `server/platform-sweep-2213-r`, with a November 9 Pacific
verification commit. These observations support distinguishing historical and
recent work, but not deleting branches based on names or age.

The direct source-of-truth problem is that `main` stopped advancing while
releases continued through release branches and `prod-pin`. The local folder
named `rora` remained on an even earlier `main`. Branches and worktrees do not
automatically synchronize when another checkout publishes a release.

No complete deletion-readiness audit was performed: worktrees can contain
uncommitted/untracked files, branches may have unique or cherry-picked commits,
and release references may be needed for rollback. The 45 incorporated topic
branches are review candidates, not an instruction or authorization to delete.

## Recommended website baseline

Use the verified release commit `c1e0562f` as the starting point for website UI
work, preserve the owner's existing local changes, and carry forward the local
development proxy setup. Scope subsequent edits to the website UI while retaining
the released backend/native source unchanged. Separately establish which branch
is the maintained integration baseline and archive reviewed historical branches.

No checkout, merge, reset, branch deletion, environment change, production
change, backend edit, or phone UI edit was performed in this audit.

## Evidence and limits

- [Local-to-main comparison](https://github.com/iamnaym0ri/rora/compare/3bec2537f79d8394c0e7aad7b07ae91e24b272b0...b4642c052118e47f296f9373b494e0deb673d1ae).
- GitHub compare `prod-pin...main`: `status=behind`, `ahead_by=0`,
  `behind_by=1627`; merge base `b4642c05`, base `c1e0562f`.
- [Released auth provider source](https://github.com/iamnaym0ri/rora/blob/c1e0562f607591bb36cc0bd63363f01a8894f86e/rora-frontend/src/main/utils/authProviders.js).
- [Web/API deployment verification](https://github.com/iamnaym0ri/rora/blob/server/platform-sweep-2213-r/docs/reports/platform-sweep-2026-10/server/release-2-2-13-verification.md).
- [Release receipt](https://github.com/iamnaym0ri/rora/blob/server/platform-sweep-2213-r/docs/reports/platform-sweep-2026-10/server/release-receipt-2-2-13.md).
- Fresh public `https://api.rorasocial.com/health` read: `deployedSha=c1e0562f607591bb36cc0bd63363f01a8894f86e`.
- Fresh public browser checks on production and localhost; no sign-in or hosted
  mutation performed. This verifies button visibility, not an Apple OAuth flow.
- `git fetch origin` failed with `Permission denied (publickey)`. Current remote
  refs and file contents were verified through the connected GitHub tool instead.
  No successful fetch or pruning took place.
- A broad local `git log --all` also encountered a missing parent object
  (`234118611aa52e105af49c6eec7fa1fe1ce14a61`) while traversing
  `5d8e78da4ccc2918678b1d188a42be6913d9bd04`. The repository is not marked shallow.
  The cause was not investigated or repaired; verify object completeness before
  relying on broad local history for branch cleanup. The key version comparisons
  above were independently verified on GitHub.
