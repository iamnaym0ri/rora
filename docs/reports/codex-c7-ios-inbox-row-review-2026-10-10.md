# Update020 — final inbox successor incremental review

**PASS for source review** of client `41d97a3a574d97d79fa651478e250cd389ee4be3`, frontend `a46d44f2daf7c99c948f6645252a048da7a6ea47`.

- **INBOX-ROW-FOOTER-LARGE-TEXT-STRESS: corrected for source review.**
- **INBOX-ROW-NESTED-KEYBOARD-ACTIVATION: corrected for source review.**
- Corrected-build physical acceptance remains pending. These are not live invitation/read/dismissal acceptance results.

## Exact identities and incremental scope

Direct parent `d3d201fc9491428a049279b655594d383cddbf30`, frontend `91d51f5769f70fef16f43e9c0f19e964a414c1b5`. Filter review `3828ebb0e3cda5bc75da1fc6ce748989712c9304` and prior scrolling/native-keyboard review `ceddff3639150dfc564ed0670f3e33d3bbaada7d` carry forward within their verified boundaries.

Android branch `android/c7-inbox-row-layout`; report pinned at documentation head `cb1b7d9079763a55259bbe0fde4ec84b8714fa8d`. GitHub comparison confirms two runtime files:14 CSS additions and2 MainInboxItem additions. Two fixture/test files are added. No request/response or native-interface change.

The isolated worktree `/Users/josh/Projects/rora-ios-c7-row-review` reconstructs the verified parent frontend and applies the exact comparison. Its Git frontend subtree equals the remote/coordinator tree. Tracked runtime files remain unchanged after reconstruction. HEAD is still R2; this is exact frontend review, **not a complete combined-R checkout for building**. Test-only overlays are untracked.

MainInboxOverlay, inboxSectionSwipe, useMessageScroll, nativeKeyboard and the prior filter spec match parent bytes; hashes are recorded. Footer CSS sits inside existing phone/mobile-sheet selectors. The select-action strip retains nowrap; only row actions gain wrapping. Desktop CSS is unchanged, while the MainInboxItem key guard applies at all widths.

## Implementation assessment

Footer and metadata wrap; metadata cannot exceed the available width; action buttons can reflow as a group. Labels/order, spacing and action callbacks stay unchanged. Wrapping deliberately makes invitation footers taller. In this WebKit normal384px fixture, mention/conversation footers remain22px while invitation is47px. The latter is an intentional layout change, not a pixel-identical claim.

The row key handler returns for events whose target is a descendant. Native controls therefore retain Enter/Space behavior; the focused article still prevents default and calls the same handleOpen path. Existing pending/dismissing and selection checks remain in that path. Nested button click handlers still stop propagation; no API action ordering was changed.

Representative rows are a mention, unread direct conversation, and actionable Verse invitation with proper action payload/status. All callbacks record local intent only. No production invitation, dismissal, read credit or other account mutation is issued.

## Verification

| Check | Result |
| --- | --- |
| Row layout/action matrix384/100%,384/150%,320/200%,412/150% | 4 PASS /12 row variants |
| Real-keyboard ownership384px and1280px | 2 PASS |
| Actor link/conversation-avatar Enter/Space at384 and1280 | 2 independent PASS |
| Taller populated header/list access at320/200% | PASS |
| Coordinate filter activation, list keyboard access, close/reopen | PASS, normal motion; unchanged prior motion proof carried |
| MainInboxItem ESLint; exact-tree/whitespace checks | PASS |
| Old-guard negative control | Expected FAIL: read/dismiss become open/open |

The layout checks record metadata text rectangles, row bounds and nine hit-test points per action **before keyboard/focus-assisted movement**. Only vertical list positioning is used to expose footers; horizontal scrollLeft stays0. All12 variants have no measured metadata/action collisions, no horizontal metadata loss, and hit-testable buttons. Additional inspection finds no button text outside button bounds. Coordinate pointer callbacks match read/dismiss or accept/decline/dismiss, and keyboard callbacks match the same intended controls.

Glyph heights are measured, not assumed: metadata13px at baseline,19px at1.5×,26px at2×. The 320/2× footers grow to108px; the tested list remains usable. This confirms reflow, not truncation or action loss.

Both ownership cases use real keyboard traversal and Enter/Space for all three row types. The focused row still records open/open; in selection mode Space selects and Enter deselects. Independent actor/profile controls record actor/actor with no parent Open. No locator focuses the nested controls.

The negative control intercepts the served test module and removes only the new guard, recreating the old handler while keeping the fixture/keyboard mode the same. It fails with open/open instead of read/dismiss. It is a test-only response override, not a runtime patch or competing implementation.

## Harness fidelity and retained limits

The known unsupported desktop-WebKit text-size-adjust setup was **not rerun**. A local overlay uses the documented root-rem enlargement, retains glyph-growth/readability/hit/action assertions, and labels the model honestly. This can scale rem-based dimensions as well as glyphs; it is not actual Android fontScale, iPhone Dynamic Type or native WKWebView proof.

The first keyboard attempt used plain Tab. In this macOS WebKit environment it skipped native buttons, producing zero activated controls and empty callback lists; those runs are retained, not counted as product failures or passes. A minimal standalone probe verifies plain Tab visits input/body/explicit-tabindex row, while **Option-Tab (Alt+Tab)** visits both native buttons. Corrected tests use that native full-control navigation mode. They still use real Tab-key input plus Enter/Space; no tabindex repair or direct control focus is substituted.

Six initial row-suite failures and two actor-traversal failures reflect that navigation setup. Geometry/pointer results from those runs are identified separately. Corrected final row suite is6/6 and actor suite2/2. The two adjacent interaction cases passed in the initial adjacent run and were carried rather than repeated. Logs and artifacts retain the sequence.

CDP trusted touch-drag remains excluded from WebKit, as in Update019. Coordinate pointer/tap and keyboard list access do not certify physical section swipes or native accessibility. List/header access checks do not establish every event type or every screen-reader announcement. Counts overlap and are not broader beta acceptance.

## Carried proof, physical remainder and handoff

The scoped filter repair remains accepted. Earlier latest-reentry/early-Jump, native Android editor, recovery/deletion/reconnect source evidence remains valid by unchanged files and bounded interaction review. No unrelated suites, historical Photo312/A1/iPhone A7 cases or accepted installation checks were repeated.

Physical remainder on the agreed corrected build: representative activity, conversation and invitation metadata/actions at normal/larger text; all filters/header/list access; actual VoiceOver/TalkBack reading/focus/activation; vertical scrolling and section/dismiss gestures; hardware-keyboard nested-control and row Enter/Space where available. Restore accessibility settings. Any state-changing accept/decline/read/dismiss action requires an owner-authorized disposable fixture/window; these local mocked callbacks do not grant live authorization.

The iPhone remains R2 `1605270d40847ee95a9d9c869b7c0fa3496cd683`, account28, preserved signing/container/drafts. R3 installation was never started and remains held. Independent R2 physical cases remain incomplete pending owner availability. Android's installed R3 is separate.

This source PASS can be supplied to the server/coordinator for the next combined candidate. Build/install authorization resumes only with matching final client/review, verified actual combined tree/runtime, complete exact combined-R checkout, safe device/pending state and owner conditions. Do not build a documentation tip or review reconstruction. Physical acceptance and production deployment remain separately coordinated.

No phone action, collector, live send/upload, account switch, invitation response, dismissal, read mutation, installation or deployment occurred. All test traffic uses mocked callbacks/APIs with unmatched external requests and WebSockets blocked.

Evidence: `docs/reports/codex-c7-ios-inbox-row-review-2026-10-10-evidence/`. Local raw artifacts/screenshots/traces are hashed in the owner020 evidence directory. The exact guarded publication SHA is recorded in publication.json after commit creation; prior review receipts are preserved.
