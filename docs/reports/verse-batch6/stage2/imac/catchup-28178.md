# CP-00: R1–R10 iPhone catch-up review

25 October 2026. VERSE-B6S2 revision 2, `imac-adapt-round`, execution `imac-mvoc7l6s-pwcq5`; input #773 / `ab11eac1-6a4f-4d0e-b673-7459ae2cc11d`.

**Verdict: changes required on shared client `28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359`.** The ordinary catch-up build is installed in place and account preservation passes. The accumulated delta has physical iPhone evidence across all nine layouts. Correct the header Back hit regions and Reader large-text wrapping in one successor round; batch the smaller Promenade accessible-label correction with it. No measured defect requires an iOS native change. The coordinator's parity gate remains open; this is neither release clearance nor owner acceptance.

## Exact composition and installation

| Item | Identity |
|---|---|
| Reviewed shared client | `android/verse-b6-s2 @ 28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359`, fetched from origin |
| Product base | R `9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc` |
| Last client product commit | `23ca4254`; 28178 adds documentation |
| Shared-client tree | `c44635123a56cf5c59729234e508e27a90c11e6f`, identical at 23ca4254 and 28178 |
| Reviewed iOS source | `ios/verse-b6-s2 @ f5ab428d58abaa08c1f09503ed2759e235772f55` |
| Native source tree | `3c19c1672ae73f92c270ef583e5d9100c39490c8`, identical to client input and R |
| Ordinary installed ZIP | `da7f9d43d41470775a94426897ea57072df4683d26715219303e0cf6c32bb449` |
| Isolated review fixture ZIP | `1faef80eeea21489d8e62fbfecdaad2c970334fb44b94d25f1339427c7600d33` |
| Installed identity | `com.rorasocial.app`, Rora 1.0.0 (1), iPhone 11 / iOS 27.0 |
| Ordinary WebView / API | `capacitor://app.rorasocial.com` / approved API; site origin `https://rorasocial.com` |

Composition and logs: [composition.json](catchup-28178-evidence/composition.json). The isolated managed checkout is `.b6-builds/cp00-catchup-28178`; artifacts are `.b6-builds/cp00-catchup-artifacts`. Both builds and both in-place installs received `check_go` approval. Strict signing checks passed; signer and entitlements match Stage 1. Package locks match R. Capacitor generated six local `Package.swift` dependency-path changes because the exact-lock dependencies are symlinked to the retained R build. Those paths resolve to the same packages; no native application code was edited. This packaging delta is explicitly recorded, not presented as a byte-identical generated project.

The final ordinary app has **152/152 installed assets matching** the artifact and **no fixture hook**. [Installed assets](catchup-28178-evidence/phone/ordinary-installed-assets.json), [identity](catchup-28178-evidence/phone/installed-identity.json), [ordinary smoke](catchup-28178-evidence/phone/ordinary-smoke.json). The ordinary app remains installed; it is a development review composition, not combined R2.

## Preservation and proof boundary

Fresh ordinary baseline at 21:36 UTC and final check at 22:05 UTC: **account 28, authenticated `/rora/main/me` 200; 4 drafts, 3 failed actions, 0 mutation rows**. All seven row hashes, whole journal, durable journal and push-state hashes are unchanged. Journal SHA256 `ed578bc8205ea87c87294b02aa4f3729fb81dfb8354b6c37282a944b8e60b1d2`. A read-only WebKit container copy immediately before restoring ordinary also proved that exact ordinary journal and durable copy survived the fixture session. Historical 19-draft counts are stale; the preceding readiness report explains the 15 expired records. Nothing was restored, cleared or switched.

[Final preservation receipt](catchup-28178-evidence/phone/preservation-receipt.json), [pre-restore storage proof](catchup-28178-evidence/phone/preservation-before-restore.json). On launch the ordinary app opened an existing profile route. The first safe-Feed assertion therefore failed while every preservation assertion passed; that result is retained in [arrival check](catchup-28178-evidence/phone/postinstall-arrival-check.json). A fresh native Feed tap returned it safely, followed by the successful final checks. This route observation is not attributed to a new defect without evidence.

At 22:06 UTC the ordinary Feed had finished loading, body focus, no dialog or keyboard, outer scroll 0, viewport 414×896 / offset 0 / scale 1. Live screenshots and raw snapshots remain private, with hashes published. WebDriverAgent and its two forwards were stopped and the `imac-managed` device lock released: [cleanup](catchup-28178-evidence/phone/cleanup.json).

Gesture and keyboard observations below use the **installed isolated fixture**, the actual shared components and reviewed native frame, a separate `b6-reader-fixture.local` WebKit origin, synthetic records and deny-by-default network fixtures. These are real XCTest touch/keyboard observations; API responses and write outcomes are fixtures. They do not prove live writes, moderation, backend persistence, live media availability or OS Dynamic Type. No real save, send, invite, report, upload, join, role change, account switch, logout, network change or store-policy test occurred. The ordinary smoke confirms build identity, session preservation and Main Feed only; it does not repeat the full fixture tour on real accounts.

The A16 side is the supplied #773 receipt: `s2-r10b`, APK `30cc6af7af22c073f6db416e8e2fcdb482f8953f50dabe971781cbf4aa497ceb`, source 23ca4254, owner acceptance reported by android. The shared tree now matches the iPhone composition. This turn makes no new Android physical or owner-acceptance claim.

## Accumulated delta observations

The authoritative per-round asks/changes remain `android-realtime-log.md` at the reviewed commit. This table groups the accumulated changed surfaces rather than repeating the ten rounds. All capture names below resolve inside [phone evidence](catchup-28178-evidence/phone/); PNGs are native screenshots and JSON geometry is a read-only supplement. Eighty captured fixture states retain outer scroll `(0,0)`; that count is an evidence inventory, not eighty independent test cases.

| Changed surface | Installed fixture result and evidence |
|---|---|
| Reader headers, bare Back, circular `>_` | All three layouts observed. Nested Back returns to the Verse home; another edge gesture stays there. `broadsheet-edge-home`, `broadsheet-root-holds`, `room-saved-back`, `ink-home-notes`. Back target finding below. |
| Shared Reader work view, options and Focus | Native work entry, action row, worded owner options without executing them, Focus entry/return, discussion close/focus restoration. `broadsheet-work`, `reader-work-options`, `reader-focus`, `reader-sheet-return`, `room-work`, `ink-work`. |
| Reader discussion/NR-1 | Half/full sheet via handle, native editor focus, native Done. Field bottom 500 within visual viewport 508; outer 0 / top 0. `reader-sheet-half`, `reader-sheet-full`, `reader-sheet-keyboard`, `ink-discussion-keyboard`. Keyboard covering the anchored sheet while its active field floats is the existing Main contract in `useAnchoredSheetKeyboard.js`, not a newly inferred defect. |
| Reading Room / Ink details | On-the-desk ordering, worded room destinations, Saved Back, curator notes alongside identity, title/action treatment. `room-home`, `room-saved-back`, `ink-home-notes`. Native work scroll changed internal position while outer stayed 0: `reader-after-swipe-ack-failure` (acknowledgement failure disclosed below). |
| Broadsheet | Lead opens work; “Also in this edition” centred; catalogue filter uses the native picker with topic counts. Native “Essays (18)” selection updates `?section=archive&topic=essays`. `broadsheet-home`, `broadsheet-native-filter`, `broadsheet-native-filter-tree.json`, `broadsheet-filter-essays`. |
| Hub layouts / floor swipe | Switchboard, Stage Rail and Terraces observed. Switchboard horizontal floor gesture changes room 1000→1001 and tabs follow; edge Back on floor stays in Verse. `hub-floor`, `hub-floor-next-room`, `hub-root-holds`, `hub-rail-floor`, `hub-terraces-floor`. |
| Hub channel row / docked pages | Channels, People, Material and References remain one row; native page taps open docked content; edge Back closes the docked page before channel→floor. `hub-people-docked`, `hub-material-docked`, `hub-references-docked`, `hub-docked-back`, `hub-terraces-channel`. |
| Hub keyboard / GIF sheet / message menu | Composer field bottom 447 within viewport 508; GIF sheet opens from keyboard, GIF search floats to bottom 500; no outer pan. Native message selection reveals vertical ellipsis and opens Reply/Copy menu, then closes without an action. `hub-composer-keyboard`, `hub-gif-sheet`, `hub-gif-keyboard`, `hub-message-menu`. GIF results in this fixture are empty; no live GIF search or send is certified. |
| Hub attachment preview | Synthetic bundled PNG, real composer/controller; fixture stage refuses 503, thumbnail and error remain, native removal clears it. `hub-attachment-error-thumbnail`, `hub-attachment-removed`. One picker default was suppressed in fixture setup and a synthetic File delivered after the native Attach action captured its session generation. This is **not native file-selection or successful-upload proof**. Live one-image limit remains in source; five-image activation/receipt stays withheld. |
| Showcase Home Rail / section bars | Featured Work lead, native work entry, three action circles, owner-options sheet, section bar Works→Back→home containment. `showcase-homerail`, `showcase-work`, `showcase-work-options`, `showcase-works-bar`, `showcase-root-holds`. |
| Showcase Full image | Actual two-finger pinch reaches 3.5×, single-finger pan reaches x−254, double tap resets then reaches 2.5×; WebView scale remains 1 and outer 0. Close returns focus to Full. `showcase-full-*`, [native gesture script](catchup-28178-evidence/phone/zoom.py). Source tests cover bounds through 5×. |
| Showcase discussion | Native focus/Done and close; editor bottom 500 within viewport 508, no outer pan. `showcase-discussion-keyboard`. |
| Promenade | Whole island opens sections; drag half→full→half→dismiss returns focus to island. Work circles step scrollLeft 0→398→0; room arrows also step. Series room has 44-high All rooms beside header; it returns to rooms. `promenade-sections-*`, `promenade-sheet-dismissed`, `promenade-works-*`, `promenade-next-room`, `promenade-room-all-rooms`, `promenade-all-rooms-return`. |
| Cabinet | Distinct top section strip and catalogue rows. Native horizontal body swipe changes Wall→Works, edge swipe returns home. `cabinet-home`, `cabinet-swipe-works`, `cabinet-edge-home`. |
| Command Panel shell | Centred title, lit circular `>_`, scheme-specific surfaces, index holds Back, inner Overview returns to index, Exit Verse last and returns to Main. All three recipes captured: `reader-panel-*`, `hub-panel-shell`, `showcase-panel-shell`, `reader-exit-main`. No CP implementation or claim that existing inner-page defects are fixed. |

## Findings for android — one successor round

The canonical register is coordinator-owned and was not edited. Related canonical families are **UX-ALL-shared-01** (page headers), **UX-S-recipe-01** (Showcase recipe controls); these references do not close their broader CP scope. Propose the following catch-up subfinding additions as **reproduced** and let the coordinator assign their canonical placement. CP-00 and B6-2.04 remain in progress.

| Proposed subfinding | Expected / observed / requested correction |
|---|---|
| **CP00-IOS-01 — header Back hit region**; related UX-ALL-shared-01; correction required | D12 requires 44pt targets. Reader, Hub and Showcase header Back buttons are **36×44**, with no expansion. Reader's actual hit-test span is x6–41 inclusive; both pseudo-elements have `content:none`. Native screenshots and `reader-back-hit-region.json` support this. Source: `verse-reader-phone.css:212–223`, `channelHubPhone.css:310–311`, `verse-showcase-phone.css:375–378`. Expand the hit region to ≥44×44 while preserving the accepted bare chevron appearance and spacing. The 36px work action circles already have expanded hit regions and are not this finding. |
| **CP00-IOS-02 — Reader header at large text**; related UX-ALL-shared-01; correction required | With fixture-only WebKit text scaling, Daylight Rooms' work header grows **79.19px →142.97px at130% →415.13px at200%**. Title width shrinks 137.53→120.89→82.08px while Ink/Paper/options/Command remain in one row; at200% the title breaks into six fragments and consumes about half the usable screen before the work. `reader-header-normal/130/200/restored`, `header-scale-metrics.json`; source `verse-reader-phone.css:21–24,212–217,414–416`. Reflow the header/title-actions at large text without suppressing scaling or altering the accepted normal-size recipe design. This is real iPhone rendering with CSS stress setup, **not an OS Dynamic Type certification**. |
| **CP00-IOS-03 — Promenade sheet handle name**; related UX-S-recipe-01; minor, batch with the above | The sections sheet handle announces **“Expand discussion” / “Collapse discussion”**. It operates sections, not discussion. `promenade-sections-half/full.json`; `ShowcasePromenadeRoot.jsx:701–705` uses the generic sheet labels. Give this usage accurate section labels, preserving existing Main labels/behaviour. No VoiceOver traversal was performed; the accessible-name mismatch is source/DOM evidence on the installed screen. |

Suggested successor verification: exact source diff plus the affected header hit regions, Reader normal/130/200 fixture reflow and work/Back/keyboard consumers, and the Promenade handle names. Carry unchanged zoom, reels, layouts, shell, source contracts and preservation methodology. Do not re-run the entire R1–R10 tour unless the correction changes those surfaces.

## Source review and checks

The input changes 59 shared source files since R. Independent source review focused on navigation/frame consumers, Reader compositions, Hub composer/message/context handling and Showcase frame/zoom/reels. Backend/admin/native product trees do not change in this input. No new authority or server contract was assumed. The command freeze remains server-owned; it was checked, not regenerated. The optional sheet mode preserves the existing Main GIF-picker default. Main appearance was not edited in this turn.

Focused delta command: `node --test src/platform/verseHistory.test.mjs src/platform/fullscreenBack.test.mjs tests/verse-b6-showcase-fullzoom.test.mjs src/blocks/features/channel-hub/runtime/__tests__/stageAdapterReply.contract.mjs src/blocks/features/channel-hub/runtime/send/__tests__/reliableMultiAttachment.contract.mjs`: **16/16 node tests**, including stage reply **4/4** and attachment controller **8/8**. [Raw result](catchup-28178-evidence/delta-tests.log).

`npm run test:command-panel-phase2`: operations **18/18**, freeze **9603/9603**; [raw result](catchup-28178-evidence/command-gate.log). Ordinary mobile build and Xcode build succeeded, mandatory isolation/contract gates passed, release fixture absence verified. Full build-log hashes are in composition.json; retained local logs are under the artifact directory. Android's broader 248/249 and 349/364 baseline results remain supplied evidence, not newly rerun passes. The brief's known baseline failures remain unchanged/unreclassified.

Retained harness failures are not product PASSes: hidden duplicate/incorrect selectors stopped before tapping; a sheet footer needed direct-hit visibility handling; two attempted fixture route shortcuts returned to Main and were replaced by native search entry; the fixture clock control obstructed a scroll and was removed using its native test button. A synthetic file without a captured picker generation was correctly ignored by the native session guard; the later prepared case exercised the real guard and truthful fixture refusal. One Reader swipe returned an acknowledgement error: it was **not replayed**; fresh foreground/screenshot/geometry showed the internal scroll had moved and the outer view had not. The first ordinary safe-Feed assertion and metadata-list cardinality assertion also failed; their assumptions were corrected without changing product code. [Native event record](catchup-28178-evidence/phone/native-events.jsonl) retains the attempted targets and actual observations.

## Skills, limits and handoff

Impeccable **08d5b470495d242ca0470f4aeae1956c3a074f83**: operate/audit.native kept source, geometry, fixture writes and physical input separate; adapt.native/ios preserved the existing outer-scroll and anchored-keyboard contracts; layout/typeset/harden led to measuring hit regions and 130/200% reflow rather than inferring accessibility from normal-size screenshots. Artifacts: header metrics, native event log, keyboard and zoom captures. Validation: installed iPhone native input plus exact-source tests. Kit path `/Users/josh/rora-verse-design/kit-2026-10-18/rora-verse-claude-design-kit/`, manifest `d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6`, 123/123 verification carried from readiness. Text only; no kit launcher, hooks or installer. No native UI edits, so craft-floor was not invoked for an edit.

[rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) drove native input with fresh target/screen checks and the exclusive holder, and required final WDA cleanup. No owner gesture was needed.

Evidence: **C** source/build/signature/hash review; **I** isolated fixtures and focused tests; **P2** supplied A16 receipt plus new iPhone physical fixture observations, with the limitations above; **D** no deploy; **O** no new owner acceptance. **MAIN UI TOUCHED: none. VERSE DIRECTION:** nested Back/root containment, recipe schemes/distinct layouts, shell and NR-1 advanced through installed fixture evidence; D12 has CP00-IOS-01 unresolved. `activationAllowed=false` unchanged. No native dependency, migration, production action or real social write.

Remaining: android's batched successor for CP00-IOS-01/02 and minor03; coordinator canonical registration/parity decision; OS text-size/VoiceOver proof and full CP end-to-end coverage remain future tasks. No owner action is required. Await a new validated client-round; a no-input continue is idle.

CONTEXT FILE: `docs/batch6/agent-context/imac.md` at the iMac report commit carrying this report (full commit named in the relay handoff).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/catchup-28178.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/catchup-28178-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
