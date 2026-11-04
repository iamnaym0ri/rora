# Release 2.2.5 final fix-phase binding request

Base / last delivered client-work: `953f94a6433ec298deda5e5ed8382003bf678462`, #1983. Current source is the containing commit on `android/platform-sweep`. Task `android-fix-continue`, execution `android-mw1ubwv5-5ua7w`. This is a final **contract-request**, not a buildable client-source or a release approval.

The coordinator's #1983 lean review passes the room-composer chunk and directs incorporation, one final fold and one client-source, then parity, with W18 last (`C:/Users/Joshua/rora-coordinator/sweep/progress.md`, 2026-11-04T08:14Z). The carried C-P3 “unmounted interactions” means the obsolete server `feedService.getPostInteractions` / `createPostInteraction`: already removed in release2.2.4, recorded in server/release-2-2-4-source.md lines106/141. No broad lifecycle inventory is reopened.

## Final contract correction: PS-FUNC-WEB-458

The final .17 board-count contract exposes `itemCount:null, countsUnavailable:true` at its bounded scan limit. Exact-base clients converted this into zero or the preview length; detail panes also claimed an empty board from an empty prefix. Legacy save handling could leave an invented optimistic total after a committed save returned no summary. These are W04/C-P3 integration defects, fixed under the owner's confirmed-bug rule.

`verses/boardCounts.js` distinguishes a safe nonnegative integer (including zero) from unavailable totals. An explicitly null/invalid total never falls back to preview length. The legacy items-length fallback applies only when no count field or unavailable marker exists. Unknown labels use an em dash. Phone board/profile/picker, legacy profile/picker, tablet boards, shared detail panes and Main Overview use this behavior. A detail only claims empty when its total confirms zero and is not unavailable.

Phone board/profile refreshes retain only a known count for the same returned board, keeping the response's current rows and privacy. The phone board screen clears remembered state on viewer/Verse/target scope change, rejects obsolete request generations and clears on401/403/404; transient failures retain known state. Scope-effect behavior is source-checked, not browser/physical-certified here.

Phone saves consume a matching canonical board summary, respect `added:false` without a false increment, and keep successful saved state when the summary is unavailable. Legacy saves retire speculative board totals when a summary is absent, null or for a different board. Known totals decrement after existing successful removals; unknown totals remain unknown. No endpoint, authority, retry, payload or transport contract changes.

**MAIN UI TOUCHED:** approved W04/C-P3 Main Overview board-count label handling only. No layout/CSS change. **SWEEP-SOCIAL ledger delta:0**, no live actions or cleanup owed. **Skills used: none** (source, Node callback tests and React static rendering only).

## Verification

- I/C, source/fixture: **50/50 focused tests**, including11 actual component React static-render cases. The unchanged exact-base callbacks/renderers produce **20 failures and18 positive controls across38 cases**; all38 pass now. Twelve helper boundary tests are new, separately counted. Fixtures cover null/invalid/zero, truncated previews, unavailable empty prefix, count retention, changed privacy/items, missing/different board IDs,403 removal and503 preservation, successful saves without summaries and no resend.
- I/C: **19/19 adjacent tests** (`sweep225AestheticNavigation` and `release223Client`) pass. These are ordinary existing tests; no test expectation weakened.
- I: changed product lint **0 errors,17 inherited warnings**, all matched against exact base ignoring line numbers. No new warning. Staged diff check is clean.
- I:9/9 supplied #1983 artifact hashes verified against fetched Git blobs. Fetched server product/CI source `83dcb9dc99fa000e42ba30e56edc3aaf6a3bf306`, docs receipt `e8a1cd7de1563fed42843d0f039d473b0d42da56`. Walkthrough `.17` bytes unchanged, SHA256 `d9f6ba9c4c01ecb92c7e2489931a96f4d24e1d8a34d642f5fd9119b923e4d0e0`.
- I/C: isolated integration probe loads **only the exact upstream context fixture** into the unchanged local operations test/current client registry: **18/18 operations,120 Share boundaries,69 room boundaries** pass. The matrix still generates3024 cases; this is a shape assertion, not3024 new executions. A local-context negative control still fails at missing `owner:create-room`. The Aesthetic refusal in this probe is an explicit server-response fixture, not a test of server policy. No server/product file is overwritten.
- I: `check_go(android-build)` allowed. Ordinary `npm run build`, with no override, passes isolation17 then stops at the inherited local context missing `canCreateRooms`. Freeze, legal and Vite are not reached; **no artifact**. The isolated probe is not substituted into this build and supplies no green build claim.
- I: **349/357 local legal bindings exact; same8 mismatches**. Only `AestheticPhonePostFocus.jsx` changed among bound files this turn. All cumulative required/new-file hashes are refreshed from Git index bytes. Lock SHA256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`; all3 deployment guards false; `activationAllowed=false`.

No new browser, full-app, installed, live or OS proof. React static rendering does not certify effects, keyboard, touch or navigation. Prior browser/negative-control evidence carries only for unchanged surfaces. No independent review or owner acceptance is claimed for PS458.

## Fold and incorporation

**BOUND FILES FINAL: yes — the 2.2.5 fix phase before W18.** No further bound edits are planned except a narrow correction required by final incorporation/review. The later owner-reviewed W18 drafts are not included in this statement.

Server: apply **one final cumulative** `legal-binding-request.json` fold for the8 mismatched existing bindings; preserve other bindings and `activationAllowed=false`. Carry the already-folded two GET inventory additions and both capability fixtures. `share-capability-contract-request.json` now acknowledges **canShare and canCreateRooms addressed upstream**; no duplicate fixture change is requested. The .17 Verse engagement response also answers the prior `verse-engagement-count-request.json`; board totals are addressed here. No new contract question or migration is requested.

The server context at e8 says its83d source handoff is owed. That publication and an iMac verdict are not presumed from a remote branch. The owner's precise CI exception names b1e666f7 and the two GET freeze differences; Android does not extend it to83d or to a combined source. The reviewed folded source must arrive through the normal chain. Android then incorporates **once**, enables the existing unbound count/GIF release gates with their tests as the reviewed contract requires, runs the intact ordinary build and publishes **one client-source**. The final combined source needs every required job green.

## Package closure map and remaining limits

All reports below are under this Android report directory. “Implemented” is source/fixture status, not installed/owner accepted. PS-3.11 remains in_progress; PS428 remains open for combined activation and installed W04 proof. PS458 is fixed-unverified. Older IDs and physical limitations carry unchanged.

| Requirements | Implementation evidence carried | Remaining step |
|---|---|---|
| W01/03/12 | release225-feed.md | Final integrated/physical checks |
| W02/11 | release225-keyboard.md | Both-phone keyboard, large text and GIF parity |
| W04 / C-P3 counts | counts, profile-counts, library-counts, verse-counts reports; PS458 here | Reviewed incorporation, count gate, live migration36 under grant, physical proof |
| W05 | Server external-preview contract; client W24 canonical targets | Server/provider read proof and final release checks; not claimed here |
| W06 | links and associations reports; iMac d2c298e7 | Hosting www direct200JSON, OS cold/warm links; Play App Signing fingerprint UNKNOWN(owner console) |
| W07 | entry and associations reports | Combined resolver contract and physical entry |
| W08 | release225-island.md | Integrated and physical notification/routing proof |
| W09 | release225-unread.md | Combined response and physical badge checks |
| W10 | gif and notices reports | Reviewed provider contract/gate/catalog, physical GIF sends; mixed ordinary uploads retain checks |
| W13/14 | preview and notices reports | Physical AI-info/creator checks; exact binding fold |
| W15/16/17 | release225-overview.md, catch follow-up | Server predefined GIF projection incorporation and physical entry/return |
| W20/21 | scroll and send reports | Final integrated/physical send and scrolling |
| W22 | images, work-images, post-images, main-images reports | Native Save/OS, zoom/Back, restriction and drafts in one final parity |
| W23/24 | showcase and sharing reports | Integrated capability/Share cancellation/full-mode parity |
| W25/27 | release225-aesthetic.md | Physical Back/Exit, refresh, post return and overlays |
| W26 | release225-tracker.md | Reviewed server room/tracker source, final parity |
| C733 / R222-A4 | release225-room-composer.md | Truly empty room IME proof; old retry seed preserved, no replay |
| C-P3 unmounted server handlers | server/release-2-2-4-source.md | Closed source evidence carries; no new broad inventory |
| W18 / W19 | Deferred by ordering; server groundwork separate | W18 owner-reviewed drafts **last**, after fix-source parity; encryption groundwork off |

Phone remains on recorded R2.2.4 `77f4db665eb4de6f95fadad6780ce5315615ce01` (#1851 receipt), without a fresh device verification this turn. No phone access, lock, forward, install, account change, network change or production action. Old seed `236decfd-e8a3-43b3-8f0c-ddb68e3749cd`, Main209 draft, Photo312/event1917, Video323/event1928 and closed recovery evidence remain untouched. All16 preexisting untracked entries preserved. Intermediate commit uses `[skip ci]`; exact-head candidate CI is still required later.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-final-fold.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-final-fold/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
