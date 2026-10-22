# Unit A: physical findings and Reader direction

20 October 2026 Central / 21 October UTC. `imac-start`, execution `imac-mvhcm0lp-d9e47`, attempt a3. This supersedes the device blockers in the two earlier checkpoints. **The reconciled findings are consumable by Android for the first Reader slice.** No product fix, complete physical acceptance, native review pass, installation or owner acceptance is claimed.

Moved B6-1.02, .04–.10, .16 and .24 through evidence/design. MAIN UI TOUCHED: none. NEW SYSTEM: none. VERSE DIRECTION: D1/D2/D3/D5/D6/D8/D9/D10 advanced with current observations and boards; D4 advanced for the three Reader compositions only; D7 constrained by source contracts, not proven by save/round-trip testing.

## Exact sources and device boundary

- Managed branch `ios/verse-b6` resumed at `a9cc6748a5fb35cbb49bd27e69aaf6fd72c4218f`. Local and remote matched before this retry. Only the unrelated B5 readiness note was untracked; it remains untouched. Product source is still exactly B6 base `dec33f2181d378b97cae4d62e7281a672d27692d`, executable `7e5e51fa99dde20e50f9a0d1945720ea3e38c9da`. This publication contains documentation/evidence only.
- iPhone 11, iOS 27.0 (24A437), 414×896 CSS/points, 828×1792 native captures; account 28, member. WDA 16.15.0 XCTest native input, exclusive `imac-managed` device lock. Web Inspector measurements are labeled separately and never substitute for native input.
- Installed entry remained `index-CoUpniGg.js`. The preceding retry verified all 152 bundled web assets against the `dec33f21` installation receipt. That unchanged evidence carries; no Rora build/install occurred. Recorded ZIP `d9b568b7392846110806912e87d7d53f8b2ce434506afeaa8f6d2c86dcdf5f85`; native executable/signature not freshly re-extracted.
- Android evidence is exact source `9b598e980fd4febb3611a577da732a7d3cb42eec`, board #575, `docs/reports/verse-batch6/android/unit-a-phone-2026-10-20.md`. Galaxy A16, Android 16 / WebView 155, 384×832 CSS, account 30/member, MY LIBLARY/303/Reading Room; installed APK `398947a5c55152d5ec8be237fe41629940cb0503f9632c52bc2e2c9cb7d1d909`, executable `7e5e51fa`. Selected unmodified captures/geometry are copied under [android-received](evidence/android-received/provenance.json), with exact provenance/hashes. The iMac did not perform Android inputs.
- Contract source consumed: server `6837a695be874524d345d96aeac3835deb352760`; no formal server-review verdict. The remote server tip moved during this retry; this report does not clear its newer delta.

Fresh controls and #575–578 were read once, not polled. `check_go(ios-build)` allowed both starts of the **existing WDA test-without-building runner** with current-state verification. No production, schema, signing, native, legal or shared-client change occurred.

## Physical findings for the first slice

The iPhone Reader fixture was the already-joined **Quiet Machines**, Verse219, route `/verse/quiet-machines-6n89b/feed`, **Reading Room**, design-bound, slate background `#0D1014`, IBM Plex Mono interface, Space Grotesk archive identity. Work **2922**, “On-Call Notebooks, 2009–2024,” was opened through its collection title. Official title, archive name and work author remain separate evidence fields. The anonymous-looking slug is not used as a display label in this report.

All paths below are relative to [evidence/unit-a-phone](evidence/unit-a-phone/). **P2 means the stated finding has both-phone observations; it never makes the whole row or all layouts passed.**

| ID / requirements | Expected → observed | Evidence and scope |
|---|---|---|
| I6-PHONE-01 · .02/.04/.24 | Identity below the native status area → Reader title overlaps clock/icons. Runtime already receives top **48px**, bottom **34px**, but `.ra-topbar` starts at y=0, height56. The dock reaches the home-indicator region. | `reader-arrival.png`, `reader-arrival-geometry.json`. **P2** with Android A6-PHONE-01 (top36/bottom48 received, also ignored). Fix shared consumption first; no new inset bridge is justified. |
| I6-PHONE-02 · .02/.09/.16/.24 | A useful Reader home and Verse-owned command pages → tall identity/statistical preamble, engineering copy, large rows; menu switches to a black desktop overlay with clipped horizontal tabs, huge heading and Escape footer. No automatic keyboard on member arrival. | `reader-arrival.png`, `reader-menu.png`, `open-menu.json`. **P2** for the member panel defect with A6-PHONE-02. Owner-search autofocus remains C only. D2/D5/D8 fail on these baseline surfaces; not a B6 implementation verdict. |
| I6-PHONE-03 · .06/.16 | Focus should retain the outer origin and fit visible content → empty People search opens native keyboard; document scroll **0→37**, viewport offsetTop **36.5**, panel y55→18, still height800. Input remains visible, header collides with status region, lower panel extends behind keyboard. | `menu-before-focus.json`, `menu-focus-input.json`, `menu-keyboard.png`, `menu-keyboard-geometry.json`. **iPhone physical + C; not P2 for pan.** Android A6-PHONE-03 has zero outer pan, but panel behind IME. |
| I6-PHONE-04 · .05/.07 | A newly opened work starts at title → collection scroll611 becomes work scroll583, showing mid-prose while title and Back are above the viewport. After scrolling work to top and using Back to archive, collection returns to **0**, not611. | `collection-before-work.json`, `open-work.json`, `work-arrival.png`, `work-arrival-geometry.json`, `work-top.png`, `back-to-archive.json`, `collection-return-geometry.json`. **iPhone physical + C**; older browser I cause reproduced, Android work path still pending. |
| I6-PHONE-05 · .06/.11/.24 | Editor focus should keep the WebView outer origin → tapping the empty discussion textarea moves document/visual viewport by **388px**. `.verse-surface` y=-388, `.rd-scroll` y=-332, its internal scroll stays583. Field is visible; whole outer app has moved. | `discussion-focus.json`, `discussion-keyboard.png`, `discussion-keyboard-geometry.json`. **iPhone physical + C.** No text entered or submission triggered. B4/B5 native hold is currently scoped to Main/profile, excluding Verse routes. Coordinate the native hold with the first shared frame; do not add competing inset systems. |
| I6-PHONE-06 · .06 | Done closes keyboard without leaving the task → verified on resumed member-search and discussion paths. Viewport returns896/top0, outer scroll0; empty fields remain empty. Close Verse menu then leaves zero dialogs. | `menu-dismiss-resumed.json`, `menu-after-dismiss.json`, `menu-close-resumed.json`, `discussion-dismiss.json`, `work-after-dismiss.json`. **P2 for empty member-search dismissal** with Android A6-PHONE-07; iPhone discussion only. OS-interrupted earlier attempts are excluded below. |
| I6-PHONE-07 · .06/.07 | Focus isolation → the sampled Focus marks the dock and launcher inert. The launcher remains visibly drawn over reading content. Focus preserves the configured slate scheme, but duplicates the large title/summary/action hierarchy before prose. | `focus.png`, `focus-state.json`, `focus-open.json`, `focus-close.json`. **iPhone physical + C**, short work only. Corrects the older blanket launcher-interception hypothesis: no active interception is claimed here. ReaderDialog and long/fitted paging remain separate gaps. |
| I6-PHONE-08 · .05/.22 | Root exit restores Main origin and position → explicit Exit Verse returns `/main/verses`, no dialog/keyboard, but Main list scroll **1956→0**. One left-edge native swipe at Reader root had no navigation effect. | `main-before-reader.json`, `root-edge-swipe.json`, `root-edge-result.json`, `root-exit.json`, `root-exit-result.json`. **P2 for correct route but lost position**, Android A6-PHONE-04/05/07. iPhone swipe is a single sample, not a universal gesture verdict. Android hardware Back/no-reentry is carried from #575; not reinterpreted as an iPhone test. |

Safe operations: native navigation, tab-rail swipe, empty field focus, keyboard accessory Done, reading, Focus, contextual Back and explicit Exit only. No sends, edits, saves, shares, joins, reports, calls, network or account changes. Entering already-joined Verses produces normal visit telemetry. Opening work2922 produces the existing immediate/25-second ephemeral presence heartbeat (`useReaderRuntime.js`; `heartbeatReaderWorkPresence` upserts presence and performs stale-presence cleanup). This was inspected before opening and is incidental to the explicitly requested reading observation, **not a claim of zero HTTP writes**. No manufactured social fixture was created. No old operation was replayed.

## Interrupted step, recovery and preservation

An unrelated iOS mail-account password prompt appeared during the first keyboard-dismiss attempt. `menu-dismiss-keyboard.json` reports keyboard not visible; `menu-close.json` reports no matching element. A queued content swipe had no product navigation effect. Those attempts do **not** prove dismissal or Back. Once the prompt was seen, native input stopped and WDA/forwards were stopped. The prompt screenshot remains outside the repository because it contains private account information.

The owner then directly said they dismissed it. Fresh unlock/app/journal checks and a second allowed check_go preceded restarting the existing WDA. `menu-dismiss-resumed.json` proves accessory Done, followed by fresh menu closure and the remaining journey. There is **no remaining OS/device prerequisite** and no approval rejection. The skill’s OS-prompt boundary was followed; no account password was entered.

Fresh snapshots: before **00:33:47.735Z** and final **00:46:17.998Z** on 21 October UTC. Account28/session remained active. **30 draft rows became28; all three failed actions and every retained row are byte/hash-identical.** Do not write “all30 unchanged.”

- The only missing keys are `draft:comment:237:reader:2937` and its `:reply` row, timestamp **2026-10-14T00:30:42.765Z**, seven-day deadline **2026-10-21T00:30:42.765Z**. They concern a different work than the inspected2922.
- Exact stored hashes identify the first as an empty string and the second as `false`. No nonempty draft/file/action disappeared. No row was added or otherwise changed. These expired rows were still present in the raw snapshot until a later ordinary store write persisted filtering.
- Current `recoveryStore.js` exempts actions/mutations from expiry and filters drafts after seven days. [verify-expiry.mjs](evidence/unit-a-phone/verify-expiry.mjs) compares exact missing keys/timestamps/hashes and exercises the current store in **isolated memory**: its expiry predicts exactly those two removals and all remaining keys. This demonstrates consistency with expiry; the exact runtime caller that persisted pruning was not instrumented. Nothing was restored or overwritten on the phone to conceal the count change.
- Final journal/durable hash: `0ff31d78669cf46835838cfa819323c50aef1098d97c9371021a10e0a23e6419`; durable matches working. Push hashes unchanged. See [final comparison](evidence/unit-a-phone/final-preservation-comparison.json), [delta](evidence/unit-a-phone/journal-delta.json), [expiry proof](evidence/unit-a-phone/expiry-verification.json).

Final native navigation returned to **Main Feed**; final inspector shows `/main/feed`, BODY focus, zero dialogs, viewport896/offset0. The initial Feed capture caught loading; this is a safe-surface receipt, not a Feed content-load performance pass. WDA and both forwards stopped; [cleanup](evidence/unit-a-phone/cleanup.json). No Rora install, fixture hook or temporary runtime CSS/JS modification was introduced. Read-only inspector helpers collect shapes/hashes and do not write draft data.

## Aesthetic shift: principles, not a copied style

The [principles board](boards/verse-principles.html) includes actual iPhone Main → Aesthetic Feed → Explore captures, then maps six principles onto Ink Archive, Reading Room and Broadsheet. [Portable capture board](boards/aesthetic-shift-iphone.png).

| Dimension | Observed on iPhone / source | Reader consequence |
|---|---|---|
| Chrome and colour | Main header/dock replaced by Aesthetic-owned topbar and labeled navigation. Aesthetic itself uses near-black neutral surfaces, muted ember and bone; its distinctness does not require a bright background. | Whole frame uses each Reader’s scheme, including light presets; never impose Aesthetic near-black or Main black. |
| Typography | Aesthetic’s editorial display face and quieter body text differ from Main. Loaded Reader slate has its own separate identity/interface/body faces. | Preserve official/archive/curator/author/persona distinctions and contracted fonts. No decorative body inheritance. |
| Navigation and page structure | Aesthetic Feed and Explore are full destinations; explicit exit returns to Main Hub. | Archive, shelf and edition navigation follow their purposes. Continuous work and command task pages; no copied Aesthetic social dock. |
| Controls and rules | Existing Aesthetic discovery/feed controls are recipe-specific. Source keeps URL-derived tabs, intent-based exit and Verse-scoped authority. No social controls were exercised. | Preserve capability filtering, structural locks and canonical resources. Do not create chat or notification models to resemble Aesthetic. |
| Motion | Route changes were observed; source has short transitions and reduced-motion rules. No frame recording or measured animation/performance comparison was collected. | Carry motion as an explicit next-slice acceptance check, not a certified principle outcome. |

Android’s Aesthetic study is still required. Blank Aesthetic feed media at arrival and engineering copy in Explore were observed; the reference is not a blanket certification of every Aesthetic surface. No repair to Aesthetic or Main was made under this task.

The new **same layout, two Verses** board uses exact registered **Ivory Dossier** and **Scholarly Slate** V2 projections with invented content. It covers home, work, member Command Panel, discussion and error composition. [Home](boards/same-layout-two-verses.png), [Command](boards/same-layout-command.png), [Discussion/errors](boards/same-layout-discussion-errors.png), [projection values](boards/same-layout-configurations.json). Actual fonts load from the current repository. Simulated414×896/48top/34bottom geometry is labeled I; it is not the phone runtime. The archive-name scale remains within the official-title hierarchy. V1’s eleven and V2’s twelve coordinates remain distinct; no unbound/V1/V2 save round trip is claimed. No new media/lock capability is invented.

The owner’s single Reader checkpoint can review the existing three-layout before/after boards together with these principles and identity-continuity boards. Recommend Broadsheet’s compact persistent official title instead of a repeated large masthead. The settled reading/Focus/root-exit/panel-page choices do not need asking again. O remains pending.

## Coverage and implementation handoff

| Check | iPhone | Android | Remaining |
|---|---|---|---|
| Arrival/safe areas/member menu | Physical Reading Room, configured slate | Physical Reading Room, MY LIBLARY | Ink/Broadsheet/owner, all-nine-layout design and safe-area reviews |
| Root exit/Main origin | Explicit exit; one edge-swipe sample; Main scroll lost | Hardware Back, explicit exit, no sampled re-entry; Main scroll lost | More entry/deep-link origins; iPhone re-entry after exit |
| Work/list return | Work2922; initial offset inheritance and lost collection position | Not opened | First Ink slice both phones |
| Editor/keyboard | Empty menu search + discussion, pan reproduced; dismissal verified | Empty member search, no pan, obscured lower panel | Long/dirty/IME/interrupted editors and native fix verification |
| Isolation | Global menu inert surface; Focus dock/launcher inert, visual overlap | Global menu inert inspection + native dismissal | ReaderDialog, nested dirty forms, focus restoration under interruptions |
| Large text/reduced motion/performance | Current device text size only; no settings changed | Current device text size only | Isolated enlarged-text fixtures on both phones, system accessibility, measured motion/stalls |
| Aesthetic principles | Main/Feed/Explore/exit observed | Pending | Android study + measured motion; then final owner direction checkpoint |
| Design Studio/operations | Two registered preset projections and synthetic boards | Contract/source map | Unbound/V1/V2 actual round trips; owner/custom roles; isolated mutation/failure tests |

Android can now implement Unit B using I6-PHONE-01–08 plus A6-PHONE-01–08 and the current server contracts: preserve `.rd-scroll`, consume existing insets, reserve identity/exit/menu, add route-scoped position restoration, build phone command pages, carry configuration through every surface, and protect shared Main renderers. **The iOS outer-origin adaptation is measured but not fixed here**; iMac must coordinate it with the first frame and test the same empty fields. No new native dependency is proposed.

Serious limits stay explicit: B6-1.06 native pan (primary interaction failure), B6-1.05 position loss, B6-1.24 large-text coverage missing, B6-1.02 Android Aesthetic study missing. Contract limits C6-OP.1 work-create ambiguous-response retry and C6-OP.3 native edit recovery remain server/isolated-operation dependencies, not visual-board successes. No failed D-check is deferred to Stage2 to call Stage1 complete.

## Verification and status

- **P2:** paired Reading Room safe-area/member-panel/exit-position findings, with per-platform differences retained. Full P2 and all layouts are not complete.
- **I/C:** current recovery-store expiry exercise passes; two actual preset token projections render; four current fonts and all board images load; no horizontal overflow in eight synthetic phone frames. Imported138-file evidence,35/35 baseline layout contract proof and product-tree equality carry unchanged.
- **D:** not applicable. **O:** pending. Skill-use record remains in [Reader direction](reader-direction.md), now tied to these observed failures and boards.
- Implemented: evidence/design documents only. Independently reviewed: no B6 source review claimed. Installed/observed: existing B5 app observed, no new install. Fixed: none. Owner accepted: none claimed.

Fresh-session entry: [iMac index](../index.md#imac). Resume missing checks/native slice integration; do not repeat imports, branch setup or the two resolved OS blockers.
