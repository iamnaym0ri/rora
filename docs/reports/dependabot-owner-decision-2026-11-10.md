# Dependabot owner decision — 10 November 2026

## Outcome

The scheduled-update pause and all 23 requested PR closures are complete.
**Portal PR #13 remains open and unmerged because its test gate failed.**
The portal builds successfully, but its registered browser suite reports
22 passed and 9 failed. All nine failures also reproduce with the released
baseline's original dependencies. No tests or application code were changed
to bypass that condition.

No deploy was triggered. `prod-pin` remains
`c1e0562f607591bb36cc0bd63363f01a8894f86e`, and production deployment IDs
remain unchanged. Phone UI, backend source and website application source
were not changed.

## Completed: scheduled updates deferred

GitHub and local `main` now point to
`5c1968d4f49f58c536bf1af9412cddf2b15ad1c5`:

`chore(deps): pause scheduled Dependabot PRs until after store launch [skip ci]`

This single commit changes only `.github/dependabot.yml`. All nine entries
have `open-pull-requests-limit: 0`: seven npm directories, the embed worker's
pip entry and GitHub Actions. An explanatory comment records the owner decision
and the requirement to retain security alerts. Resuming scheduled updates after
launch will require an explicit configuration change; no timed resume was added.

Closed, without merging: PRs **#3–#12 and #14–#26** (23 total).
GitHub's subsequent open-PR search returned only PR #13. The closure receipts
record each PR's state and unmerged status. No comments were sent to other agents.

Repository security-alert settings were not changed or disabled. An attempted
read of the dedicated vulnerability-alert setting using the existing local
token returned HTTP 403 (insufficient token permission); the connected GitHub
repository response did not expose that setting. Therefore this report does
not independently attest to the current toggle's value. The YAML pause does
not modify that repository setting.

## Held: portal dependency PR #13

PR: https://github.com/iamnaym0ri/rora/pull/13

Tested head: `e6a3509a577ba66443a4fb0ef57730773b61ad2d`.
The diff contains only `rora-admin-portal/package.json` and its lockfile.

| Dependency | Baseline lockfile | PR lockfile |
| --- | --- | --- |
| react | 19.2.4 | 19.3.1 |
| react-dom | 19.2.4 | 19.3.1 |
| react-router-dom | 7.13.1 | 7.18.5 |
| @playwright/test (development) | 1.58.2 | 1.65.0 |

Used Node 22.23.4 in a temporary detached worktree. `npm ci --no-audit --no-fund`
passed without changing the lockfile. `npm run build` passed, transforming
1,785 modules. The existing bundle-size warning remains.

Ran all five registered TypeScript Playwright specification files with:

```sh
npm run test:visual -- '.*\.spec\.ts$'
```

Result: **22 passed, 9 failed** in 5.1 minutes, using the repository's
120-second per-test timeout. The separate standalone Intelligence browser
probe was not run after this gate failed.

Reproduced the failing cases using a separate copy of baseline
`df4c5a7d6a817f93547294ca7452a31ae11664d4` and its original lockfile. The
baseline suite ran in two batches (4 navigation cases, then the remaining
27 cases), using a 20-second timeout to bound the already-known missing-control
waits. Combined result: **22 passed, the same 9 failed**. This establishes
pre-existing failures; it does not make the merge gate pass.

| Failing test in `tests/visual/portal.spec.ts` | Observed failure on both versions |
| --- | --- |
| Moderator navigation, line 64 | Audit Log expected in the default workspace |
| Admin navigation, line 79 | Accounts link expected in the default workspace |
| Root navigation, line 232 | Emergency Controls expected in the default workspace |
| iPad drawer navigation, line 263 | Click waits for Emergency Controls without selecting its workspace |
| Queue confirmation, line 300 | Quarantine button locator does not resolve |
| Header spacing, line 409 | Expected positive spacing receives zero |
| System confirmation, line 445 | Test expects no TOTP field; one is rendered |
| Policy activation, line 507 | Expected Step-up required text is absent |
| Emergency lockout, line 544 | Expected session-lockout message is absent |

The current portal uses workspace tabs: Audit Log is under Platform; Staff
Accounts and Emergency Controls are under Administration. The navigation
assertions predate that structure. The other failures need their own test/UI
contract reconciliation, particularly the step-up and lockout expectations.

No merge was attempted. PR #13 is still at the tested head and remains available
for completion after the portal test failures are resolved. Consequently there
is no merge commit or merge message to report yet.

## Preservation and verification

- Local main fast-forwarded to the pause commit while preserving the existing
  uncommitted website development configuration and earlier reports.
- The only committed difference from the previous baseline is the Dependabot
  configuration. Portal dependencies remain unchanged on main.
- `prod-pin` was compared before and after and did not move.
- The API health SHA remains release 2.2.13. Latest Railway service deployment
  IDs and the three Rora Vercel deployment IDs match the earlier snapshot.
- Temporary portal build output was confined to the temporary checkout. Logs,
  failure traces and screenshots were preserved before deleting the temporary
  worktree and baseline copy. No temporary development branches were published.
- The canonical website server on port 5173 remains available.

This report is local and uncommitted; the requested pause remains a single
configuration-only commit with `[skip ci]`.

## Evidence

`/home/iamnaym0ri/rora-maintenance/2026-11-10-dependabot/`

Key files: `github-results.json`, `closed-prs.json`, `pr13.patch`,
`portal-build.log`, `portal-tests.log`, `baseline-tests.log`,
`baseline-remaining-tests.log`, `test-summary.json`, both test-results archives,
`security-alerts-before.json`, `production-state.json`, and `final-checks.json`.
