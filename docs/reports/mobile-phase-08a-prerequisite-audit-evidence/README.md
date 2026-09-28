# Phase 8A prerequisite audit evidence

Base: `3bec2537f79d8394c0e7aad7b07ae91e24b272b0`; local repair branch
`audit/phase-08a-prerequisite-20260927`, September 27, 2026 America/Chicago.
UTC receipts cross into September 28. No production mutation or device test.

| Files | What they establish |
| --- | --- |
| `authority-provenance.json`, `historical-8a-parking.md`, `historical-8a-parking3.md` | Exact recovered 8A authority/addendum from Git history. Historical authorization does not replace the current brief or operator-only rules. |
| `remote-main.json`, `integration-manifest.json` | Authenticated remote main SHA; local ancestry and complete deletion-manifest union comparison. |
| `public-live-checks.json`, `native-cors-controls.json` | Bounded unauthenticated health/provider GETs, native/web/unrelated-origin controls, association paths/DNS. These are not authenticated service journeys. |
| `local-environment.json`, `node-toolchain.json`, `npm-*-ci.log` | Actual Mac/tool availability, verified official Node 22 Intel archive, lockfile installations. |
| `migration-inventory.json` | Source SQL checksums and prior reported application status only; no fresh catalog or migration execution. |
| `mobile-tests-before.log`, `push-tests.log`, `backend-content-tier.log`, `content-tier*.log` | Local mobile/push/tier contracts. No phones or live provider delivery. |
| `hold-write-before.log`, `media-enqueue-before.log`, `hold-write-after.log` | Reproduced attempted hold overwrite and dropped Main media/type mismatch; eight post-repair tests of actual services with mocked persistence. |
| `publication-gate-before.log`, `policy-absence-before.log`, `publication-gate-after.log` | Existing gate baseline, new failing absence case and successful final contract. |
| `safety-provider-before.log`, `safety-unanswered-before.log`, `safety-provider-after.log`, `safety-unanswered-after.log` | Existing provider baseline, malformed/unavailable-result reproduction and passing final proofs. No external provider requests. |
| `legal-integrity-before.json`, `legal-binding-repair.json`, `legal-integrity-after.json` | Inherited source drift; exact hash changes; unchanged approval fields and final artifact integrity. Activation stays blocked. |
| `release-profile-plan.log`, `mobile-web-build.log`, `current-build-receipt.json` | Real public release profile; connected web build/guard; exact output and local source hashes. No native package/signature/install. |
| `disposable-postgres-attempt.log` | Actual helper failure: Docker executable absent. No SQL proof result is inferred. |

The parent report separates fixed-local, partially fixed, deferred and audit
mismatch findings. The operator handoff specifies missing live receipts and
the remaining media-worker proof. Historical 8A production/artifact receipts
remain in their original directory and were not overwritten.
