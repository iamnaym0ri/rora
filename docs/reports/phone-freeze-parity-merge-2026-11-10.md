# Phone freeze and web-phone parity merge — 10 November 2026

## Completed

Local and GitHub `main` were fast-forwarded from
`5c1968d4f49f58c536bf1af9412cddf2b15ad1c5` to the requested parity head,
**`99026d7c267741b6619152052254996a05a04502`**.

All three incoming commits already carry `[skip ci]`. No merge commit, rebase
or force update of main was used. The `web-phone-parity` branch was deleted
locally and remotely after verifying the new remote main head. Its commits
remain reachable through main.

Enabled `core.hooksPath=.githooks`. The tracked pre-push hook is executable on
Linux and ran both freeze checks successfully during the actual main push.

No freeze reference was re-recorded. No deployment or phone installation was
performed. `prod-pin` remains
`c1e0562f607591bb36cc0bd63363f01a8894f86e`.

## Clean-checkout validation

Fetched origin and verified the requested branch SHA. Preserved the existing
uncommitted website setup and reports in local stash
`4e4d8e815113356449aa0bc5091426134fbd04cb`, then switched to the parity branch.
Git status was empty before dependency installation and validation.

Environment: **Linux x86_64, Node v22.23.4**. The unchanged reference manifest
records Windows with Node v24.21.0; the checks nevertheless passed on Linux.

`npm --prefix rora-frontend ci` completed successfully. Then both requested
commands exited zero and printed PASS:

```text
PHONE UI FREEZE: PASS against release/2.2.13 (c1e0562f6075).
  app        byte-identical: 152 files, cacdad7a943aa6d5; native shells and locked dependencies unchanged
  web-phone  byte-identical: 192 files, ee650808577419f7

PHONE UI GATE: PASS (no desktop modules exist yet; nothing can load on phones or tablets).
```

The gate currently finds no desktop modules and returns PASS without launching
the viewport browser loop. This is the check's intended behavior for this head;
it is not evidence of a newly introduced desktop module's isolation. Future
desktop modules must pass the runtime phone/tablet checks when they exist.

The legal-document renderer emitted the documented temporary Vite dep-scan
messages during some runs. The checks' final results were PASS with exit zero.

## Hook, restored setup and preservation

After enabling the hook, switched to main, performed the fast-forward and
pushed normally. The pre-push hook verified a clean frontend/shared tree and
reran both checks; both passed before GitHub accepted the update.

Restored the saved local website development configuration and previous reports
after the push and branch deletion. The package script merge was clean and
retained all four new freeze commands. Ran both checks once more against this
restored setup: both again passed. The only pre-existing tracked local changes
remain the frontend README and development script; the separate
`vite.website.config.mjs` and prior reports remain uncommitted as before.

The recovery stash is retained. Restarted the website development server at
http://localhost:5173 using the restored hosted-backend proxy. No application UI
work was added beyond the expressly approved parity branch.

The SHA-256 of `rora-frontend/phone-freeze.json` stayed unchanged throughout:
`bcd1bde1d9b763d71705a43ee725e17e2c07c95600ab15de155f3d3a7b620704`.

## Scope for all subsequent website work

Follow `rora-frontend/PHONE-FREEZE.md` and the merged `AGENTS.md` rules:

- Desktop UI, CSS and assets belong in `rora-frontend/src/desktop/`.
- Load desktop code only through the documented compile-time and runtime gate:
  non-mobile bundle, desktop not compiled out, neither the phone query nor
  `MAIN_TABLET_MEDIA_QUERY` matching.
- Scope desktop CSS under the desktop root attribute and remove that attribute
  when the viewport crosses into phone/tablet territory.
- Shared components are read-only for desktop work; desktop assets do not go
  into `public/`.
- App, phone website and tablet output stay frozen. Run both checks before
  every commit going to main. No reference recording without the required
  owner-approved phone release/change.

## Final verification and limits

- Local HEAD, origin/main and GitHub main agree on `99026d7c2`.
- The parity branch is absent locally and remotely; prod-pin did not move.
- The hook remains enabled and executable.
- Backend source and native shells were not changed by this integration.
- API health still returns release SHA `c1e0562f607591bb36cc0bd63363f01a8894f86e`.
- Latest Railway service deployment IDs match the earlier snapshot.
- Apex, www and app all still serve release asset `assets/index-CbhjEWIT.js`.
- The existing Vercel API token now returns HTTP 403 `invalidToken`, so current
  Vercel deployment IDs could not be independently inspected this time. The
  live website asset comparison passed instead. No login/settings changes or
  deployment attempts were made to resolve that read-only limitation.

This report is local and uncommitted. The main branch remains exactly the
approved parity head.

## Evidence

`/home/iamnaym0ri/rora-maintenance/2026-11-10-phone-freeze/`

Includes environment and clean-status evidence; npm installation output;
initial freeze-check/gate logs; the main push log containing the hook's PASS
results; restored-setup check logs; preserved-work metadata; ref snapshots;
Railway deployment observations; live API/website observations; and final checks.
