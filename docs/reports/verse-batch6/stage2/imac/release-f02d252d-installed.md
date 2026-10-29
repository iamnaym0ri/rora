# R2 iPhone installed receipt and read-only smoke

27 October 2026. `ios-release`, execution `imac-mvr2a5hh-n8xl3`, owner retry a2; causation deploy-verified #1015 `0d727dfb-75d4-426d-b1c4-00fb5c168527`.

**Exact R2 f02d252d59dccdc2b92b4cc285495b340b8ee91f is installed in place. Account 28 and recovery data are preserved. The smoke has exceptions; this is not a clean smoke verdict, owner acceptance or batch closure.** The phone is on Main Feed with no keyboard/dialog, WDA stopped and the holder released. Remain on standby for the owner's review.

This receipt supersedes the disconnected-device disposition in [the first attempt](release-f02d252d.md). That historical failure and its evidence remain intact. No second build was needed, and the retry performed exactly one installation.

## Exact source, retry reconciliation and install

C/I: The context at pushed `b5b815dae2405d9a1555dbe54ff54fc5b2898df9`, prior report, remote refs and this execution's board messages were reconciled before mutation. #1018 established that attempt a1 built but did not install; Android #1019 supplied the other phone's separate R2 receipt. The current device's installed app URL matched the ordinary candidate from #1010 (`3A4F7594-6CA5-4495-B7D6-082728F1760A`), establishing that the R2 install had not already happened. A fresh USB read established account 28 and the unchanged recovery journal; fresh native captures showed idle Feed. The ready R2 ZIP and every app file hash were verified unchanged. Remote iOS still pointed to b5b815da; the server release branch had advanced by documentation to b409cbf9, so the exact fetched f02d252d checkout was retained.

O/I: `check_go("ios-build")` and `check_go("ios-install")` both returned `go=true` with this reconciled `state_verified`. The ready artifact was reused, then `devicectl device install app` succeeded once. New installed URL: `file:///private/var/containers/Bundle/Application/00F45526-C317-4CED-932C-136CD8ED29A1/ordinary.app/`, database sequence 5240. The final device app listing matches that URL. WDA was started immediately after installation and succeeded on start 1; no passcode prompt, request or entry occurred.

| Identity | Exact value |
|---|---|
| Source | `f02d252d59dccdc2b92b4cc285495b340b8ee91f`, `server/verse-b6-s2-r` |
| Reviewed candidate | `c0d3fcfe87218dab71cf06289ac8adc9772bcf5c`; zero non-document differences |
| Frontend / native trees | `447840934228d160e0418928097ea390f44c2406` / `3c19c1672ae73f92c270ef583e5d9100c39490c8` |
| Ordinary ZIP | `f2cda97540b4f12f4067926459b62b858d7cb73f304c6fc9b074136b6da1242e` |
| App executable | `7b03279ab3fb2931d7424c8f20273d7bac69f6438661dace5baea3f0e213cb68` |
| Complete app file manifest | `49db720ea21ca76d73416a8acbd93e05910c5923df335deef3e2098eec0af442` |
| Installed asset readback | **152/152 equal**, ordinary build, fixture absent |

The app retains `com.rorasocial.app`, version 1.0.0/build 1, existing team/signing and ordinary release-channel Debug configuration. Native host is `app.rorasocial.com`, site origin `https://rorasocial.com`; `activationAllowed=false`. Build/signing, isolation 17, operations 18/18, freeze 9813/9813, Vite/private-data-plane and Capacitor/Xcode passes carry from the exact first-attempt artifact. No product files, signing, deployment, database or environment were changed.

## Preservation and input boundaries

P2/I: Fresh native screenshots and read-only USB Inspector reads bracket the installation. Private read-only copies of WebKit storage were independently checked with SQLite `mode=ro` before and after. The installed first read and final read both retained account 28 with authenticated `/rora/main/me` status 200.

| Preserved item | Before → final |
|---|---|
| Account | 28 → 28 |
| Draft / failed action / mutation rows | 0 / 3 / 0 → 0 / 3 / 0 |
| Whole recovery journal SHA256 | `2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8` → exact equality |
| Every row and value hash | Exact equality |
| Durable journal | Exact working-journal match; independently confirmed in the copied store |
| Push-state hashes | Exact equality |
| Final UI | `/main/feed`, BODY focus, 0 dialogs, 0 keyboard cover |

All three existing failed actions were left untouched. No draft expired or needed reconciliation during this install. No uninstall, storage clear, logout, account switch, network change, OS text-size change, save, send, invite, report, upload, join or role change was performed. No real content was created to fill an empty screen.

All input used the `imac-managed` phone lock, a fresh native screenshot and current hit-tested target. Inspector supplied read-only geometry/state, not DOM clicks. Existing owner memberships/personas for Hub211, Reader213 and Showcase215 predate the turn; `retry-entry-safety.json` records those facts. An initial legacy138 entry was exited and is excluded from recipe proof. Normal app entry/presence/channel-read telemetry occurs during navigation; this report does not claim zero HTTP writes. There were no user-initiated social or configuration writes.

Full live screenshots and UI text remain in the private artifact directory, not Git. `retry-private-capture-index.json` publishes hashes, times, routes and limited state flags for 86 paired observations. The separate private native input log records 82 taps and 3 scroll gestures, including navigation to and from the three recipes. The final preservation read was at **19:55:39.736Z**.

## Proposal §8, item by item

P2 = native phone input/capture; I = read-only state inspection; C = source equality carried. These are installed observations of the listed states, not renewed proofs of all settings or tiers.

| §8 | Installed observation | Verdict and evidence basename |
|---|---|---|
| 1 | Main opens; account 28 unchanged; Feed and Verses load. First post-install launch landed on the existing own profile, then native navigation opened Feed/Verses. | **PASS**, `retry-first-read`, `smoke-feed`, `smoke-verses-loaded`, `smoke-final-feed`, final preservation. |
| 2 | Reader213, Showcase215 and Hub211 opened; each Exit returned to its exact Main preview origin. Hub's first entry timed out; after a successful GET resolve and verification of its existing persona, one entry-hydration retry opened it. | **RECOVERED WITH FAILURE RETAINED**, `smoke-channel-root`, `smoke-channel-timeout-close`, the successful Hub observations, and the three `smoke-*-exit` captures. READ-FAIL-01 below. |
| 3 | All three lit Command Panels open. Reader Overview/Insights show Topics/Works/Reports; Showcase Series/Works/Reports. Neither presents Posts, Rooms or Channel-request metric cards. Hub shows Channel requests waiting (0), Channels/Rooms/Messages. | **PASS for observed owner states**, `smoke-{channel,reader,showcase}-{panel,overview,insights}`. |
| 4 | Hub Health ended at “Couldn't load this.” Reader and Showcase show “We can't vouch for this Verse right now” / “Rora is checking this Verse,” with check-ins at 14:45 and 14:50 local respectively. Neither was observed as “current.” | **FAIL / expected-state mismatch**, `smoke-channel-health-error`, `smoke-reader-diagnostics`, `smoke-showcase-diagnostics`. Both read failure and Health-state findings remain. No healthy/current claim is inferred from a recent heartbeat. |
| 5 | Each ordinary Resource shelf loaded “Nothing here yet.” No separate own-pending-upload section appeared. No item was added to obtain coverage. | **PARTIAL**, `smoke-channel-resources-settled`, `smoke-reader-resources`, `smoke-showcase-resources`. Empty-state observation passes; populated items and own-upload state remain unobserved. |
| 6 | Owner Members, Roles and Reports opened in all three recipes. Final rosters were Hub2, Reader1, Showcase2; Roles showed no custom roles; Reports showed no reports with this status. Hub's first roster read failed and showed an explicitly stale 0-member list; returning from Roles later showed 2. | **RECOVERED WITH FAILURE RETAINED**, `smoke-*-members`, `smoke-channel-back-moderation`, `smoke-*-roles`, Reader/Showcase `smoke-*-reports`, `smoke-channel-moderation`. No moderation/role action. |
| 7 | Hub Content and identity opened its rooms/channels task list with H2 focus, no keyboard and outer scroll 0. | **PASS**, `smoke-channel-identity`. |
| 8 | Showcase Content and identity shows “Wall identity” and “Works, series and featured.” Statement editor opened with the actual current value: blank. Read-only inspection confirmed textarea = editor initialValue = runtime model statementValue; Save disabled. Closed without editing/saving and returned to the same panel section. | **PASS for this current value**, `smoke-showcase-recipe`, `smoke-showcase-statement`, `retry-statement.json`, `smoke-showcase-statement-closed`. Nonempty canonical/no-op/edited persistence proof carries from #1010's isolated fixture; no live save proof is claimed. |
| 9 | Setup agrees with the displayed rows and Overview: Hub1/5 complete, 4 remaining; Reader1/6 complete, 5 remaining; Showcase2/7 complete, 5 remaining. | **PASS for observed counts**, `smoke-*-setup`. No checklist action or fresh mutation used. |
| 10 | Worded Exit Verse is last in each index and returns to the corresponding Main preview. Final Feed restored. | **PASS**, `smoke-*-exit-index`, `smoke-*-exit`, `smoke-final-feed`. |

No UI observation is pending XCTest authorization. The incomplete rows above are actual failures or data-coverage limits, not passcode blocks.

## Release findings and dispositions

**CP10-IOS-READ-FAIL-01 — P2, installed/reproduced; server and android to triage under coordinator placement.** On ordinary R2 and existing owner Hub211, entry initially timed out, Health failed to load, and the first member read failed. Entry later succeeded; the member list later recovered on nested return without using its retry control. Health was left as an observed failure. These affect §8.2/4/6 and canonical `LG-ALL-DIAG-01/02`, `LG-ALL-members-01`. Initial failures remain failures. Available sanitized resource timings contain completed calls only and cannot establish the cause of the timed-out request. The device network was not changed, no outage induced, and no server root cause is asserted. No fixes were attempted on the real account.

**CP10-IOS-HEALTH-STATE-01 — P2 release-verification mismatch, observed; server/operator to reconcile with E1 and the existing Health-monitoring disposition.** Reader213 and Showcase215 present “checking,” not the proposal's expected “current,” despite recent check-ins. Canonical `LG-ALL-DIAG-02` / S3 remains subject to that live evidence. The UI correctly distinguishes a check-in from a feature check; this is not evidence of a false healthy success. Server should determine whether this is expected commissioning state, missing checks, or a defect. No production database access or operator change is authorized by this report.

**CP10-IOS-RESOURCE-SMOKE-01 — coverage gap, not an established product defect.** All three shelves are empty and the conditional owner-upload section did not appear. `LG-ALL-res-01` has installed empty-state evidence only. Populated shelves, managed-asset exclusion and own pending/held items retain prior fixture/disposable proofs, not new live-phone proof. Do not manufacture live uploads to close this gap.

Earlier P2 `CP09-IOS-SEARCH-FOCUS-01` and `CP09-IOS-LIGHT-ACTION-01`, all eighteen P-half reasons, W-item dispositions and server #1015's `SR-MODHIST-GRANT-01` / `SR-PURGE-COPYREVIEW-01` carry unchanged. Android's #1019 receipt is separate evidence, not re-reviewed here. The coordinator decides placement; no further product work is inferred from these observations.

## Carried checks, harness limits and register proposal

C/P2/I/D: #1010's scoped candidate physical review; #1008's thirteen checks and source/build identity; #1004 Resource/About delta; #1001 native completion and #1000 independent native review; #983 final server review; #950/#962/#996 physical/normal-range OS/CSS results all carry unchanged. No historical suite or candidate mutation flow was rerun. Previous build-harness failures and inherited test failures are not renamed PASS.

Retry harness issues were contained: the initial screenshot invocation expected a shared tunnel service; the corrected userspace DVT route worked without starting a daemon. A dependent read used a not-yet-written evidence filename. One native active-app guard and one premature target lookup refused input; fresh inspection and the actual nested Back chain resolved those navigation assumptions. Initial in-flight snapshots are retained and are not load passes. None required another build/install or a product change. The legacy138 detour is excluded from the three-recipe result.

Proposed register advancement is limited to **installed read/navigation links**: `LG-ALL-HOME-01`, `LG-ALL-INS-01`, `LG-ALL-SETUP-01`, `LG-C-recipe-05`, `LG-S-recipe-02` and `CP09-IOS-STATEMENT-01`; partial installed observations for `LG-ALL-res-01`, `LG-ALL-members-01/03`. This does not close an entire row or replace fixture/disposable authorization/persistence proofs. Health and the new read failures remain unresolved. B6-2.13 / CP-10 now have the iPhone's exact release install receipt; CP-09 adds the scoped observations and gaps. M01–M40 states are untouched.

MAIN UI TOUCHED: **none**. VERSE DIRECTION: installed confirmation of accepted recipe schemes, lit panel, nested Back and last Exit/return, with no redesign; earlier full D-checks carry. No native UI edits.

Skills-used: **rora-iphone** lock/fresh-target/native-input discipline changed the retry decision to reuse the proven build, refuse unsafe target assumptions and verify storage independently. **Impeccable08d5b470**, verified 123-file kit carried, `operate`, `adapt.native`/`ios`, `layout`, `typeset`, `harden`, `audit.native`, read as text only: distinguish uncertain/failed reads from healthy outcomes and preserve the accepted frame. Artifacts are the ten-row smoke table, native capture index, statement value/hash and preservation receipts. No launcher or hooks.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the documentation commit in the handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/release-f02d252d-installed.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/release-f02d252d-evidence/retry-install-receipt.json
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/release-f02d252d-evidence/
