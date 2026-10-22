# Android Unit A — physical baseline supplement

Execution `android-mvhcm0hw-m6vjk.a2`, 20 October 2026 Central / 21 October UTC. Continues the [first checkpoint](unit-a-2026-10-20.md) at `eca963376f0b6a15eb88651bd3a8e56c0e3c9a6e`; the disconnected-device blocker in relay #569 is resolved. The existing baseline, import and source map were retained, not repeated.

The requested Android baseline round is available to iMac. It physically confirms Reader safe-area defects and the desktop-style member menu, verifies keyboard dismissal and root Back, and records a lost Main return position. **These are baseline findings, not fixes.** No product code, build, install or production change was made. MAIN UI TOUCHED: none.

## Exact source and retry reconciliation

Before mutations, remote `android/verse-b6` and local HEAD both resolved to `eca963376f0b6a15eb88651bd3a8e56c0e3c9a6e`; the only untracked items were the preserved B5 `output/` and `rora-frontend/.playwright-cli/`. Board #569 confirmed the prior attempt had published documentation only. Phone status showed launcher foreground, awake/unlocked, no Rora process, no lock and no forwards. No earlier installation was repeated.

The phone's own `sha256sum` over its installed `base.apk` returned:

`398947a5c55152d5ec8be237fe41629940cb0503f9632c52bc2e2c9cb7d1d909`

This exactly matches the B5 owner-fix APK built from `7e5e51fa99dde20e50f9a0d1945720ea3e38c9da`, so its source/signing provenance carries by identical bytes. App ID `com.rorasocial.app`, version 1.0.0/code 2, last update `2026-10-20 14:45:42` device time. No new signing extraction or APK build is claimed. The B6 baseline remains `dec33f2181d378b97cae4d62e7281a672d27692d`, with unchanged executable trees.

Device: Samsung A16 `SM-A166U`, serial `R5GL54K932P`, Android 16, WebView `155.0.8059.43`, 1080×2340 physical pixels, density 450, 384×832 CSS viewport, DPR 2.8125. Three-button Android navigation; no system text-size or network setting was changed. The live Reader was **MY LIBLARY / Verse 303 / Reading Room**, member role, four works. Ink Archive and Broadsheet were not represented by this safe live membership.

## Native observations and findings

All native inputs used the exclusive lock `android VERSE-B6 android-mvhcm0hw-m6vjk.a2`. Each tap used a freshly inspected element with native injection; no cached coordinates or synthetic click/value mutation was used. Geometry reads are **js-inspection**, not touch proof. Images and input records are in [evidence/unit-a-phone](evidence/unit-a-phone/).

| Finding | Exact observed result | Evidence / requirement |
|---|---|---|
| A6-PHONE-01: Reader does not consume its safe areas | On arrival the official title overlaps the status-bar clock/icons. The Index/Share dock overlaps Android navigation. Runtime variables are already `--verse-safe-top:36px` and `--verse-safe-bottom:48px`; `.ra-topbar` starts at y=0, height 56. `.rd-scroll` starts at y=56, height 713.29. | Android physical + C; P2 incomplete. `reader-root.png`, `reader-root-geometry.json`, `enter-reader.json`. B6-1.02/.04/.06/.24. |
| A6-PHONE-02: member Command Panel remains a desktop modal | The heading occupies two large lines; horizontal tabs require a swipe to reveal People; a fixed footer uses Escape guidance. Arrival focuses the panel, not a search input; no automatic keyboard for this member role. | Android physical; `member-menu.png`, `open-menu.json`. B6-1.16/.24. Owner-search autofocus remains source-only, not covered by this role. |
| A6-PHONE-03: keyboard signal reaches Reader but does not fit this menu | Native focus of an empty People search opens Samsung keyboard. Input remains visible at y=257.24–297.24; document scroll=0 and visual viewport top=0. Keyboard cover/runtime inset=358px. Panel stays y=42.71–777.29 while keyboard covers below y=474, obscuring its lower content/footer. No blank keyboard gap or outer page pan was observed on this search path. | Android physical + js-inspection; `focus-member-search.json`, `member-menu-keyboard.png`, `menu-keyboard-geometry.json`. B6-1.06/.16. Does not certify a bottom composer or iOS. |
| A6-PHONE-04: ordered Back works on the sampled baseline path | Hardware Back from the member menu closes only the menu. Hardware Back at Reader root returns to `/main/verses`. A further Back remains in Main and does not reopen Reader. A second deliberate Enter reaches the Reading Room root. | Android physical + route readback; `back-from-menu.json`, `back-from-root.json`, `root-return.json`, `back-after-return.json`, `reentry-check.json`. B6-1.05/.22. This is one entry path, not all deep links or content depth. |
| A6-PHONE-05: Main list position is lost on return | Before first Enter, `.main-verses-mobile-stage.scrollTop=418.84445`; after root Back it is 0. The originating route is correct but the previously visible Reader card is below the fold again. | Native entry/Back plus js-inspection and local screenshots. B6-1.05/.22. A necessary return-state seam repair may proceed in Unit B without changing Main appearance; no repair shipped here. |
| A6-PHONE-06: modal isolation is present for the global menu | While open, `.verse-surface` is inert and the launcher has an inert ancestor. No background action was attempted. Native Back closes it. | C + js-inspection and native dismiss, `menu-isolation.json`. This does not clear ReaderDialog or Focus isolation: their ownership is different. B6-1.06. |
| A6-PHONE-07: keyboard Back and explicit exit | First Back after search focus hides keyboard, keeps menu open and leaves search empty. Explicit **Exit Verse** returns to `/main/verses`, with zero modal elements and keyboard cover 0. The distinct Leave membership control was never used. | Android physical + readback; `dismiss-keyboard.json`, `explicit-exit.json`, `exit-cleanup.json`. B6-1.05/.06/.16. |
| A6-PHONE-08: slug loading label persists | Immediately after Enter the rendered text is `ENTERING THE / MY-LIBLARY / VERSE`. The loaded root shows `MY LIBLARY`. | js-inspection on installed phone, not a captured loading screenshot. B6-1.04/.19; the known U11 defect remains. |

Representative screenshots:

![Reading Room title and dock overlapping native bars](evidence/unit-a-phone/reader-root.png)

![Member Command Panel before keyboard](evidence/unit-a-phone/member-menu.png)

![People search with native keyboard](evidence/unit-a-phone/member-menu-keyboard.png)

## Preservation and safety

Read-only snapshots `before.json` at `00:15:34.201Z` and `after.json` at `00:20:35.711Z` show account **30**, **12 drafts**, **0 actions** and exactly equal row hashes and durable journal:

`3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304`

All localStorage values and the `connect.sid`/`rora_push_install` cookie values are unchanged. The cookie count goes 3→4 because `XSRF-TOKEN` appears during ordinary authenticated loading; the session-cookie hashes remain equal. No credential or draft text is recorded. The older B5 journal hash `6bbde245…` is historical; no equality to that older snapshot is claimed, and this turn did not attribute intervening changes.

Only navigation, panel tabs, a tab-rail swipe, empty search focus, Back and Home were used. No text was typed. No work was opened: `useReaderRuntime` posts work-presence immediately on opening and every 25 seconds, and the work/discussion coverage should use isolated fixtures. Entering a joined Verse runs the existing enter/visit telemetry as part of the explicitly requested navigation observation; no membership, content, engagement or notification action was manufactured. No refresh control or membership/report/share/send action was used.

The app was left safely on Main Verse Hub, then the phone was returned to the launcher as found. `final-device.json` confirms keyboard hidden, Rora not foreground, lock=null and forwards=null. The phone skill/README were applied; no automatic approval rejection occurred. No build/install step was needed, so no build gate was invoked.

## Unit B starting decisions and limits

The iMac's `reader-direction.md` at `8fe881ad504f0adf9a221eb324db3111d3c0641f` was fetched and read from #570. Its existing-scroller, per-Verse palette, visible exit and reserved menu-slot direction agrees with the source map and these Android observations. It remains a blocked design checkpoint, not a physical `ios-source` review pass. The server's registry matrix at `6837a695be874524d345d96aeac3835deb352760` agrees on all nine layout IDs; this is read-only context, not a claim that its unpublished/latest review gate is satisfied.

1. Keep `.rd-scroll`; correct safe-area consumption at the Reader frame, not Android's already-working inset bridge. Reserve identity/exit/menu in the frame instead of relying on the floating launcher. Do not change Reading Room composition yet: the first implementation slice remains Ink Archive.
2. Give the phone Command Panel one page hierarchy and its own keyboard-aware visible region. Preserve desktop/tablet presentation and live capability/operation ownership. The sampled member search demonstrates that a runtime inset alone does not resize the overlay.
3. Preserve and restore the actual Main list scroll owner at the entry/exit seam; keep Main UI unchanged. Then prove list→work→Back and root→Main separately with isolated Ink fixtures.
4. Keep work/discussion, Focus, owner controls, denied access, failures and large-text tests isolated. No live data should be created to obtain the missing Ink/Broadsheet/owner fixtures.

The bounded Android Unit A evidence is complete for the task's hardware Back, inset and Main re-entry asks. P2 as a whole remains **incomplete**: iMac physical evidence, all-layout/deep-content journeys, ReaderDialog/Focus isolation, bottom composer visibility and text scaling are still required. Those are explicit coverage limits, not passed tests or Stage 2 deferrals. Unit B implementation is not claimed by this checkpoint; the reconciled phone/contract inputs must be carried into that vertical slice. No product fixes, independent source review, new installation or owner acceptance are claimed.

V15 is now part of the acceptance bar: the title/dock collisions and desktop menu above are Stage 1 repair obligations. MAIN UI TOUCHED: none; no design-kit skill was newly applied to implementation this turn. The iMac's pinned guidance is cited as its design input, not as Android skill execution.

Fresh-session entry: [Android index](../index.md#android). Carry prior C evidence by unchanged source equality; the new [verification receipt](evidence/unit-a-phone/verification.json) validates preservation, device cleanup, artifact hashes and the updated ledger without rerunning historical product suites.
