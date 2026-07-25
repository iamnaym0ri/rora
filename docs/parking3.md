Continue the current R7C execution in the same context. Perform a bounded dependency-remediation closure for `P2-AUDIT-01`; do not restart the canonicalization or archive work.

## Objective

Clear the newly reported package advisories and move R7C from YELLOW to GREEN without weakening, reverting, or expanding the completed Channel Hub canonicalization.

Current audit state:

- Frontend: 7 high, 0 critical.
  - React Router runtime advisory.
  - ESLint/minimatch/brace-expansion tooling chains.
- Backend: 3 high, 0 critical.
  - nodemon/minimatch/brace-expansion tooling chain.

## Required work

1. Capture the exact current `npm audit --json` results and advisory dependency paths for both package roots.
2. Use `npm explain` and manifest/lockfile inspection to distinguish direct, transitive, runtime, and development dependencies.
3. Select the smallest compatible fixed versions.
4. Update only the necessary frontend/backend dependency manifests and lockfiles.
5. Do not use:
   - `npm audit fix --force`;
   - blind major upgrades;
   - broad dependency refreshes;
   - speculative overrides/resolutions;
   - advisory suppression;
   - removal of required tooling merely to hide an audit result.
6. If a major version is genuinely required, inspect its official migration/compatibility requirements and make only the smallest necessary source/config adaptation.
7. Preserve all R7C canonicalization, unavailable-state, archive, Creator, pinned-legacy, predefined, and bundle-isolation behavior.
8. Do not modify the archived legacy artifact unless dependency remediation proves its checksum or contents were accidentally changed. Its existing checksum should remain exact.
9. Do not create or apply a migration.
10. Do not commit, push, deploy, change environment variables, access an authenticated production session, or mutate production.

## Required verification

Reach:

- `npm --prefix rora-frontend audit --json` → 0 vulnerabilities.
- `npm --prefix backend-logic audit --json` → 0 vulnerabilities.
- Frontend and backend `npm ci --dry-run --ignore-scripts` → pass.
- Frontend production build → pass.
- Targeted lint and backend syntax → pass.
- Every Channel Hub contract/controller/isolation suite → pass.
- Complete retained Switchboard Playwright floor, including R7C → 191/191 or the new exact total if additional cases are added.
- All seven accepted disposable PostgreSQL proofs → pass.
- Command, Resource, Variant Layer, Creator, pinned-legacy, predefined, security, reliable-send, attachment, Context, and dock regression floors → pass.
- Production bundle/archive isolation → pass.
- Archive checksum/inventory → unchanged and valid.
- All three accepted SQL SHA-256 hashes → unchanged.

Investigate any failure rather than weakening its assertion.

## Report closure

Update the existing R7C report in place with:

- exact advisory IDs and dependency paths;
- old and new direct dependency versions;
- transitive changes;
- why each selected version is compatible;
- manifest and lockfile diff summary;
- exact test/audit/build results;
- confirmation that no R7C behavior or archive content changed;
- findings and residual risks;
- no-commit/no-push/no-deploy/no-production statement.

Change the verdict to GREEN only if both package-root audits report zero and the complete floor passes.

Expected final statement:

**R7C GREEN — Switchboard is repository-canonical, the retired Channel Hub is preserved only as a non-runtime artifact, both package roots audit at zero vulnerabilities, the complete regression floor passes, and the reviewed closure is ready for owner commit and deployment.**

If no compatible remediation exists without an unjustified breaking change, stop YELLOW and report the exact dependency/advisory blocker instead of forcing the upgrade.