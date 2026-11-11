# Website baseline — 11 Nov 2026

## Owner scope

The owner requested deployment of the completed website work as the new baseline. This commit collects the local website changes developed on top of `99026d7c267741b6619152052254996a05a04502`, their tests, development setup and earlier implementation reports.

- Main: centered feed loading; desktop comments dialogs; refined verse engagement controls, scarlet likes, library cards and shelf layout; preserved Create Verse behavior.
- Aesthetic: restored desktop presentation, full-width layout, natural masonry with at most three desktop columns, scrolling/focus/alignment polish, and repaired activity pictures and notification destinations.
- Approved tablet exception: Aesthetic feed uses two-column masonry. Other tablet surfaces retain their existing presentation.
- Local development: hosted-backend proxy, narrowly scoped HTTP development cookie handling, and secure-random UUID compatibility for the HTTP preview. The production build continues to use the original release Vite configuration; these development helpers are not production runtime changes.

The prior phone-web parity commit is already on main and is included in this website release. The current app and phone-web freeze references were preserved. No phone UI design work is added by this commit.

## Validation before publishing

- Main desktop browser suite: **11 passed**.
- Aesthetic desktop/tablet/phone regression suite: **18 passed**. Four phone PNGs match the existing iPhone/Android portrait/landscape references exactly; no baseline was re-recorded.
- Aesthetic UX regressions: **8 passed**; the three optional screenshot/audit-only cases were skipped. Those audits were completed in the earlier UX report.
- Activity browser suite: **6 passed**.
- Desktop activity model and development helper unit tests: **27 passed**.
- Targeted lint: **0 errors**, five previously documented hook-dependency warnings in the copied Aesthetic navbar.
- Repository secret scanner: **PASS**, 37,441 text files checked.
- Production build with Node 24 (matching the Vercel project's Node major): **PASS**, including the existing Command Panel prebuild contracts. Existing large-chunk warnings remain.
- Private-data-plane bundle guard on the newly generated output: **PASS**, 106 text assets, no forbidden findings. The standalone guard was run against the release output directory explicitly because the npm postbuild script uses the default `dist/` directory.
- `phone:freeze-check`: **PASS**. App 152 byte-identical files (`cacdad7a943aa6d5`); web-phone 192 byte-identical files (`ee650808577419f7`); native shells and locked dependencies unchanged.
- `phone:freeze-gate`: **PASS**, five desktop build files load on desktop and none load at the checked phone/tablet sizes. The exact-commit pre-push hook runs it again before publishing main.
- `git diff --cached --check`: **PASS** after removing trailing whitespace from two newly tracked desktop files.

## Release boundary

Only Vercel project `rora`, ID `prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0`, root `rora-frontend`, is a deployment target. The production request pins a full Git commit SHA and uses the existing one-production-POST release method. The project and current deployment are rechecked immediately before that request; a recorded request cannot be automatically repeated.

Measured rollback target: `dpl_631up54bANGLjHi6UbqfgWZQ97Bi`, source `c1e0562f607591bb36cc0bd63363f01a8894f86e`. At preparation time, apex, www and app all point to this deployment and serve the same previous entry bundle.

No changes to backend source, shared legal material, native shells, locked dependencies, freeze reference, portal source or production environment variables are included. `prod-pin` remains the API release pin and is not a target of this release. The website commit is not a new API or phone release.

The Railway CLI login returned `Not Authorized` during the optional provider-history read. Public API health still reports release `c1e0562f` and healthy database/session/Redis checks. Its account-deletion worker is already non-ok before this website release; that existing backend condition is outside this UI task. The final receipt compares API health and prod-pin again without claiming a fresh authenticated Railway deployment-history audit.

The SSH agent initially had no unlocked key. The connected GitHub account can publish Git objects; the existing release credential can fetch them over HTTPS. The candidate tree is compared byte-for-byte by Git tree SHA, fetched locally, and checked with the repository's pre-push hook before an expected-head, non-forced update of main. This retains the freeze checks while avoiding a dependency on interactive SSH unlocking.

## Evidence and deployment receipt

Evidence directory:

`/home/iamnaym0ri/rora-maintenance/2026-11-11-website-release/`

The original 54-file candidate is preserved in `candidate-before.tar.gz` with `changes-before.patch` and `candidate-files-before.json`.

Logs: `main-ui.log`, `aesthetic.log`, `ux.log`, `activity.log`, `unit.log`, `lint.log`, `secret-scan.log`, `build.log`, `bundle-guard.log`, `freeze-check.log`, `freeze-gate.log`, and the exact-commit pre-push check log.

Provider observations: `vercel-before.json`, `vercel-env-before.json`, `api-before.json`, `live-before.json`. No credential values are retained in these observations.

The commit/source binding, publication outcome, Vercel deployment ID, host verification and final unchanged-API/phone evidence are recorded after publication in the separate receipt:

`/home/iamnaym0ri/rora-maintenance/2026-11-11-website-release/release-receipt.md`

This report describes the tested release candidate and procedure; it is not itself a claim that deployment has completed. The separate receipt records the actual outcome without moving the source commit after deployment.
