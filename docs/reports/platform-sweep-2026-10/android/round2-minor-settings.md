# Round 2: minor-mode settings and parent-lock refusals

Source: containing `client-work` commit on `android/platform-sweep`. Base: `86e0e009c5146044f3880556efdd11f15138ebb7`. Execution: `android-mvvbfhyg-jh60y.a2`, task `android-fix-continue`; input #1354 / `0208a5a1ec84e80eb5892ca2744828426b49d0dd`.

## Disposition and scope

PS-SAFE-API-014: client settings facet implemented and fixture-verified. PS-AGE-API-904: teen-side settings-refusal consumer implemented and fixture-verified; parent-link screens remain to implement. These are proposed **fixed-unverified source facets**, not closure of the canonical findings. PS-3.08, PS-3.13 and PS-3.14 remain in_progress. The Android findings and SWEEP-SOCIAL ledger are unchanged. No real minor accounts, social actions, build, install or production changes.

The retry verified that the prior idle checkpoint at the base had actually been pushed and published as #1356. Its context's instruction to wait is superseded by the new coordinator directive to develop 904/014 against the published fixtures while the server finishes Round 2. The local/remote base matched, all three #1354 input artifact hashes matched, the original 12 untracked entries were retained, and the combined inbox through #1358 contained no newer consumable server source. This is new authorized work, not a repeated idle handoff.

Exact source inputs (fetched from origin, not merged):

- `parent-link-2026-10-30.3`, `c6ec95a57d9ede111ed78eb080e7f5b8e0423c09`, #1324. Exact JSON SHA-256 `0ce75c9d96e9dc7425ccdc00867a9c410740b5364d4c97263ea1bfb44b9e0b60`.
- `minor-mode-2026-10-30.1`, `8fedf215096827b3fe31c9ce4c220c582bb26534`, #1340. Exact JSON SHA-256 `5a6bf45025e6cf12da50e14cb81e1b92e3a90f40da2eec9b0c52a6f76e900983`.

Both immutable contracts are copied under this report's evidence directory. They are server-work, neither independently reviewed nor deployed. Incorporated backend remains `eeb1531515f5dc205f9dce9e617fa4d8968caf42` (held-text .6, iMac #1311). No edits to server, contracts, shared legal bindings or iOS territory.

## Implemented

The Main and Verse-root Settings hooks retain `meta.minorMode`, including through successful PATCH responses that omit it. The server's allowed choices disable unavailable select options and learning switches, with a description attached to each control. Unknown/unavailable policy freezes the four policy-sensitive fields without inferring an age. Adult and legacy responses retain their existing choices.

Both exact 409 codes (`setting_limited_by_minor_mode`, `setting_locked_by_parent`) now attach an error to the full field path. Only a path in the actual submitted patch can restore a draft field. A rejection restores that field's last confirmed value, retains other edits, does not claim success and does not trigger the legacy fallback or another mutation. Remembered restrictions survive unrelated successful saves. Failed/unknown saves keep the attempted draft. The server remains authoritative; none of this grants a parent or teen new permissions.

A visible Reload account limits action performs a GET and replaces stale policy/refusal state. It is disabled while unsaved edits exist so recovery cannot silently discard them. Fresh reads also clear learned locks that no longer apply. Parent-link-ended notice handling belongs to the upcoming 904 screens, not this change.

Verse-root saves now update their confirmed settings snapshot, including partially successful groups. Previously a subsequent rejection/discard used the pre-save snapshot. The Main DM policy description is now "Who can send you direct messages"; it no longer incorrectly promises that existing threads are unaffected by the new server rule.

MAIN UI TOUCHED: approved 014/904 Settings choice availability, field explanations and refusal errors; Reload account limits recovery action; Main DM policy description. No CSS/layout or other Main changes.

## Verification

- **I:** 7 Node tests, 7 pass. Exact refusal/status/path matching; boolean/string handling; malformed limits; parent locks; immutable field-only rollback; metadata omission/adult replacement.
- **I:** Playwright CLI, actual Main Settings and Verse Settings pages plus their hooks in isolated Chromium: **99 checks pass**, zero external or real API requests. Exact baseline at `86e0e009` reproduces discarded metadata and retained rejected values in both hooks. Current checks cover allowed/forbidden writes, both refusal codes, sibling draft retention, second deliberate save, confirmed snapshots, CSRF/credentials, unavailable reads, explicit recovery, adult compatibility, actual disabled options/toggles, and phone-width Main rendering.
- **C:** ESLint on 9 product files plus fixture: zero errors/warnings. `git diff --check` passes. New fixture has DEV + loopback gates and a serve-only config; no application source imports the fixture. No release artifact exists to certify fixture absence from a bundle.
- **C:** 349 source bindings inspected, exactly **7 mismatches**. The six already submitted with #1348 are byte-identical; SettingsPage.jsx is the sole new mismatch. Cumulative `legal-binding-request.json` updated for the later delta candidate; **no intermediate refresh request**. `activationAllowed=false`; all three Vercel deployment guards remain false.
- **P2:** no physical interaction proof. Read-only retry check at 20:22:43Z: account 30, route /main/messages, 5 drafts / 0 actions / 0 mutations, journal and mirror SHA-256 `324e4d1d3315b157f006efafc5e7cd0dfa10f05f857464a910254de59bed7e89` unchanged from Release 1. Installed APK `46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b`, 1.0.0+2 unchanged. Own lock released, no UI input or install permission inferred.
- **D/O:** none; no deploy, database mutation, store action or owner acceptance.

Initial fixture runs omitted the inert CSRF meta tag, so the traffic guard aborted local CSRF reads (no external/API traffic reached a server). The tag was added and all checks rerun with CSRF/credential assertions. A legacy stylesheet accidentally imported only by the fixture was removed after inspecting the capture; the final phone-width image was inspected. Windows text-encoding changes introduced during editing were corrected before final lint/browser checks; the final diff contains only intended copy changes.

Reproduce from rora-frontend: `node --test src/main/settings/settingRestrictions.test.mjs`; serve `node node_modules/vite/bin/vite.js --config tests/fixtures/platform-sweep-minor-settings.vite.mjs`; run `npx --offline --package @playwright/cli playwright-cli -s=sweep-minor-settings run-code --filename tests/fixtures/platform-sweep-minor-settings.browser.mjs`. Use a dedicated local browser, not an authenticated profile. Owned browser and Vite process were stopped. Prior candidate 1003-pass/4-skip evidence and iMac 102 focused passes carry at their original sources, not rerun here.

## Remaining work

Next coherent chunk: 904 Settings entry, invitation/link lifecycle and status-first recovery, controls, usage/time limit, data review/download/delete, event log and notice navigation/cache invalidation against parent-link .3 fixtures. Never use accounts 28/30 for deletion. Then incorporate the consumable reviewed Round 2 server source (including six candidate binding hashes, profile .7 and share CSP), reconcile the delta request and return a guarded, lockfile-backed buildable delta client-source. #1348's candidate review context carries; no new client-source yet. Ordinary build, independent reviews, both-phone observation and final-release proof remain required. No owner step is needed for this progress.

Skills used: rora-android-phone (read-only retry preservation) and playwright (isolated actual-component checks). No sub-agents.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-minor-settings.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-minor-settings/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
