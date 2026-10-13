# Feed Batch 1 — complete Android/shared-client proposal

Delivery update: reviewed exact R8 is installed on Android as pr-19; preservation/preflight PASS with six fresh drafts. AND-R8-FRIENDS-01 remains open; iPhone R8 receipt is pending. See `r8-android-install/report.md`, current `ledger.md` and `verse-activity-follow-up.md`. Earlier pending-review/rollout/installed and generic-notification-parity statements below are historical and superseded by these reports. R8 source/contracts are unchanged.

Current correction: `friends-correction/report.md` and `publication.md` supersede the original source/contract references below. iMac review 195c68f0 independently passes IR-FB1-01/02/03 on C6f92; IR-FB1-04 is fixed in this successor proposal and awaits exact-source recheck. Final B remains `ad5159af8b7157ff8a38319a364ca6b833403191`. The remainder records the original complete proposal.

Status: implemented client proposal for independent exact-source review. Not reviewed, assembled, deployed, built as a device artifact, installed, or owner accepted. Immutable source identities are in `publication.md` once published. Branch: `android/feed-repair-batch1`; worktree: `C:/rw/feed1`.

## Changed behavior and cause

- Search uses a dedicated thin grip with a 104×36 hit area. The previous sheet-wide gesture competed with nested result scrolling. The entire returned result list now scrolls; phone history displays the latest three without deleting older stored history. Swipe removal exposes a circular red X. Search response ownership includes the account/session and query generation. Touch return focus does not leave a ring; Tab/Escape retain keyboard focus treatment.
- Friends measures five complete rendered rows, scrolls additional rows, and clamps to available height. The height clamp no longer animates behind a keyboard change. Its route-entry snapshot preserves expanded context and scroll through profile/Back; explicit dismissal retires restoration. A late profile lookup cannot navigate the next session.
- Inbox has an envelope/title, balanced wrapping filters, deliberate upward handle, and immediate cancellation of the red delete appearance. Mark-all-read and refresh are guarded while pending; only confirmed read success shows the brief green check. Failures remain visible. Existing v2 snapshot authority is retained.
- Reader preview is centered within available height, capped at 80%, with its title/X above and work actions plus one Enter Verse below. Card padding/non-control areas open the preview. Nested actions remain independent. Likes use optimistic state with definite-failure rollback and read reconciliation after uncertain outcomes. Saves use the native Reader desired-state endpoint; uncertain generic toggles are checked before a later intentional toggle.
- Main comment actions now open one shared sheet for the exact Verse/work/recipe. Reader and Showcase reuse their native row components, thread structure and management capabilities. Other recipes use the standard presentation. The outer sheet is at most half the available viewport with a pinned composer, accessible Send icon, Enter submission, Shift+Enter and IME guards. Pending rows keep their React identity through acknowledgment; late reads cannot erase a newer acknowledged mutation. Newer draft edits remain separate. R7 generic drafts/attempts are imported; cancelling an imported reply remains cleared after reload.
- Native creates consume the proposed server paired operation ID contract. The existing bounded recovery journal persists the opt-in before dispatch and sends the same body/header after restart. Recovered rows are matched by work/text/parent; Main recovery identity is never presented as a native Verse persona. Typed native reads restore persona and current permissions. Empty filtered native pages advance with a bounded loop and explicit continuation.
- Save/copy/confirmed internal-send feedback uses one black top pill, coalesced and announced politely. Clipboard confirmation does not wait for attribution. Native chooser completion never claims delivery. In-flight share protection survives close/reopen. Sheets retain focus/body locks through exit and then release them; handle drags support reversal and reduced motion.

## Source and ownership

Base R7: `6da463d5717148160dd05c243ae3f38c6b3d2b39`. Early scope publications: `f15aa009ca79e97e8ede5d769c2ad2fbdd78c744`, `2276c75e6b6348cef98c5b2b4f565e32e3d2cb3f`.

Consumed server contract/source: `97a42fada8ce9c43ff4fcd91a02ace3e05ed5b75`, `server/feed-batch1`, `docs/reports/feed-batch1-server-contracts.md`. This supersedes the initial native retry block at `119cf194...`. It also provides Reader saved lookup/Main Saved re-entry and native write capabilities. Backend source was read, not merged into this client branch. No SQL or runtime changes were made here.

Consumed iMac findings: `ea891d556a7693d6443dc720df4801f8d21b7267`, `ios/feed-batch1-review`. IOS-FEED-01/02/03 are addressed by handle-only dismissal, IME guard and late-read merge respectively. That publication contained findings/evidence, with no native implementation to incorporate. Android continues shared-file ownership; iMac reviews this complete source independently.

Only the MainShell and FeedSection content hashes were refreshed in `shared/legal/release.json`. Policy selection, activation, prerequisites and document hashes were not changed. No native package, signing, dependency, environment or deployment setting changed.

## Verification and evidence

- `evidence/focused-tests.txt`: 56/56 focused tests pass: gesture decisions, exact resource/identity projection, native paired retry after restart/lost acknowledgment, existing account/session recovery, inbox account/snapshot boundaries and reduced motion.
- `evidence/build.txt`: full `npm run build` including required Command Panel prebuild and private-data-plane postbuild passes. Existing chunk-size warning remains.
- `evidence/touched-eslint.txt`: four existing unused-variable/function errors in FeedSection and the existing MainContext Fast Refresh warning. `evidence/r7-eslint-baseline.txt` reproduces the four errors from exact R7. No newly introduced lint errors; no claim of a clean repository-wide lint run.
- `evidence/browser-observations.md` and adjacent CLI probes/screenshots: isolated Chromium checks of actual rendered components and app routes, with fake authenticated fixtures/API responses. No live social action, inbox bulk mutation or production fault injection occurred. Fixtures simulate a lost response/denial locally.
- `ledger.md`: all 61 product requirements have separate implementation, verification, installation and owner acceptance dispositions. Source/build/isolated results do not certify native behavior.

Related defects discovered and fixed within this batch: native Reader save namespace mismatch (client uses native PUT; server supplies projection), uncertain toggle handling, cross-reopen share duplication guard, legacy cleared-reply resurrection, keyboard-height transition overshoot and lingering Inbox delete color.

## Remaining delivery and coverage

1. iMac exact-source review is pending. Trusted iPhone/Android gestures, software keyboard/IME, Dynamic Type/system text scaling, clipboard/native share and screen-reader announcement/occlusion remain platform acceptance work. Browser viewport/font proxies are explicitly partial coverage.
2. Native reliable comments require the operator-owned API/database rollout described in the server proposal. This client includes mandatory body `operationId`; older APIs reject it before writing, and there is no unkeyed fallback. Do not install against an unrecorded dependency rollout.
3. Server must assemble one reviewed combined candidate and publish R/C/frontend/root/review identities. Build/install that exact candidate at a safe owner stopping point with fresh account30/session/draft/pending-state inspection. Historical three-draft receipts are not replacement inspection.
4. Existing native notification parity is unproven (native Reader/Showcase have no explicit inbox event); generic parent-author notification parity is also absent. Native reply continuation is unavailable above the documented page fanout; generic read pagination/tie-break/cap limitations remain. Empty-page continuation is handled, not fabricated completeness.
5. Like/save/count reconciliation uses the existing first joined-feed page. If a deep item is absent or the read fails, the outcome stays uncertain and no blind toggle retry occurs; reopen Feed to refresh. Recovered comment count reconciliation may await the next authoritative feed read. A lost non-idempotent share response remains uncertain; there is no automatic resend or delivery claim.
6. Existing incorrectly duplicated generic Reader bookmarks are not rewritten. Reader Saved re-entry requires the server projection and is covered by server isolated evidence, not by a live app journey here.
7. Broad accessibility audits, missing fixtures and store-release obligations remain deferred. Website W `deddcfb937bbd2327cf7d319259a76a187b6f057` / Aesthetic `1c37a9ed053d366d28723897a6038185245cf548` must retain its design in future integration. This phone branch must not replace that website tree.

Installed state remains Android pr-18/account30/R7 and iPhone account28/R7 by the accepted receipts. No phone polls, collectors, device builds, replacements, data clears, migrations, production deploys or real sends/calls were performed. Photo312, Video323/event1928 and closed recovery proof are preserved; operations 0947aa67 and 20dcb1ce were not replayed. Automatic deployments remain disabled.

Owner retry: none yet. After reviewed combined installation, the natural recheck is Search/three recent searches, Friends→profile→Back, Inbox feedback, Reader preview actions and in-context comments. Detailed test operation remains agent-owned.

Local cleanup: Playwright browser and local Vite process stopped. Automatic approval review rejected the command containing temporary `.playwright-cli` log removal with only `blocked by policy`; those logs are left untracked and excluded from publication. Curated evidence is copied into this report folder. No cleanup against owner data was attempted.
