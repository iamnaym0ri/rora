# iPhone parity — release 2 CI correction 53483b81

**CHANGES-REQUIRED: PS-UX-IOS-720.** The recipe opt-out still prevents a member from opening the Command Panel and reaching structural Exit. The ordinary member flow passes. This is one consolidated finding on the specifically requested opt-out/navigation surface; unchanged #1548 facets carry.

PLATFORM-SWEEP r3 · imac-parity-client · execution `imac-mvwqgeid-7b6ul` · input #1558 / `6ca56eae-57fd-49e3-9ed6-7d37d91fa286`.

| Identity | Source |
| --- | --- |
| Reviewed client | `53483b81cc657786cc558970771d4d385f39ead1` |
| Delta base / prior parity #1548 | `cc2bb412aac9d47ced8d639497f15286aff5d0a2` |
| Reviewed native composition, #1442 carried | `2f5ea072a27f21cf2c1786af13b683bcd01112d2` |
| Documentation base | `008b77610ef3c1cef69f802c6f92d3ef09e5960f` |

P2 = physical iPhone; I = controlled runtime input; C = source/artifact; D = disposable database; O = owner observation. No new D proof or owner acceptance. Criteria: WCAG 2.2 AA / Apple HIG, pinned 28 October 2026; existing Command Panel audience/Exit invariant and this turn's explicit coordinator checklist.

## Actionable finding

**PS-UX-IOS-720, P1, open; shared-client owner: android.**

Phone: iPhone 11 / iOS 27.0, ordinary signed Debug 1.0.0(1), exact composition above. Account28 is an existing member of Reader219, Quiet Machines (`quiet-machines-6n89b`), persona315. The account and authority projection were never changed.

Expected: with `manifest.runtime.commandPanel.enabled=false`, the member's menu still exposes the audience shell and Exit. Operator-console opt-out must not remove ordinary navigation.

Observed P2/I: entered through the real Joined card. One temporary response getter changed only that manifest flag in the real successful `/verses/enter/219` response (original true → false). Native tap on the visible **Open Verse menu** button did nothing: no panel, Exit or feedback appeared, including after settling. One native edge swipe at the Reader root also remained at `/verse/quiet-machines-6n89b/feed`. Thus this check did not provide an alternative exit. Evidence: `reader-root.json`, `audience-optout.json`, `optout-menu-settled.json`, `optout-edge.json`, screenshots01–04 and `native-events.jsonl`.

C cause: `rora-frontend/src/verseNav.jsx:3598` unconditionally returns PANEL_DISABLED for OPEN_COMMAND_PANEL before the audience renderer is reached. The renderer's operator-only condition at `src/blocks/features/commandPanelBlock.jsx:965` cannot help. The related OPEN_COMMAND_HELP guard is at3738; route-lock selection at990 also reads the same flag. Android should reconcile the intended member/visitor versus operator behavior across this actual entry route and its touched navigation, retaining authorization and modal isolation. Add a runtime test through the launcher/intent path; the current phase6 check at `backend-logic/tests/commandPanelPhase6.contract.mjs:524` inspects renderer strings and does not exercise this gate. Do not weaken that existing check.

**Provenance:** verseNav.jsx is byte-identical between cc2bb412 and53483b81. This is an inherited failure on a surface the correction claims to restore and the coordinator explicitly required physically. It is not attributed to the relocated hook as a newly introduced regression. It blocks this candidate's parity pass and release2 reassembly until addressed. No Main redesign or native change is requested.

## Accepted delta and positive control

C: fetched exact source and verified all3 supplied artifact hashes. The moved Leave hook body is identical after export/quote normalization; helper behavior and durable-operation semantics carry. Context hooks now run unconditionally, and the optional accessor preserves missing-provider behavior. The remainder is the documented unused-binding/config cleanup. All42 native files match the reviewed source;349/349 legal bindings match, activationAllowed=false, and all3 deploy guards remain false.

I: independently ran selector tests5/5; phase6 contract39/39, authority parity7/7 with61440 assertions, authority contract51/51. Ordinary mobile build passes18 operation checks and9813 freeze checks, with zero forbidden private-plane findings. These passes do not override the phone failure above. Android's other exact-head CI receipts carry within their stated limits; full combined-R gates remain server work.

P2 ordinary positive control: restored the native XHR descriptors and performed an ordinary page reload to discard the temporary response. The same real member then opens the menu successfully (`tier=member`). Settings renders the relocated Leave control without submitting it. Edge Back returns Settings to the audience index. Structural **Exit Verse** returns to `/main/verses`; a read confirms account28 remains joined with persona315. `ordinary-menu.json`, `ordinary-settings-edge.json`, `ordinary-exit.json`, screenshots05–07. Outer WebView remains0. Menu occupies y48–862 in the896-point viewport;44-point header controls and48.39-point Exit are visible. No new keyboard/VoiceOver/text-size claim: unchanged #1548 evidence carries and these settings were not changed.

## Build, safety and preservation

`check_go` approved each setup/build/sync/sign/install step. Exact frontend lock installed with npm ci; ordinary build:mobile, cap sync and Xcode26.3/SDK26.2 signed Debug build succeeded. Existing development profile refreshed with `-allowProvisioningUpdates`; both Apple entitlements present; iPhone-only family; codesign deep/strict pass. One in-place install. No store record, archive, distribution or upload.

Executable SHA-256: `87fbdb8892827ff73797a12cd7d7cfc983f160b202a72577637e134930678688`.
Debug dylib SHA-256: `d5de1feea69b3f7f323ca13ec1bca5bcf913d677e0b17cdc50a965bf07b044cc`.
Installed entry: `assets/index-u10G9oEV.js`. Installed HTML/JS/CSS match the signed artifact. All fixture/probe code stayed outside the artifact.

The opt-out setup was a narrowly scoped response-only test, not a saved recipe setting. It did not import fixture modules, create iframes, replace storage/bridges, alter requests or fabricate authority. The retired #1548 harness was not used. Its getter was restored before ordinary reload. A temporary search was cleared and closed without selecting a result. No report, membership Leave, social send, call, account switch, logout, network change, draft discard or production setting change occurred. Normal entry activity may be recorded by the existing entry handler.

Account28/me200, all5 recovery rows, every row/value hash, working/durable journal and push bindings match before installation, after installation and final read. Journal SHA-256: `241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f`. Includes3 failed actions,1 draft and717's1 mutation. The initial startup snapshot had a different `rora.push.installation.v1` hash before the fresh preinstall read; no manual write occurred, and preinstall/after-install/final push hashes are exact. Final Main Feed, BODY focus, no dialog; automation and both forwards stopped. One transient SpringBoard active-app response correctly prevented a cleanup tap; a fresh screen/read permitted the later native Feed tap. Private captures stay in the ignored build directory. Five inherited untracked entries preserved.

## Handoff

Android: fix720 on this source, publish one corrected client-source, and retain the already accepted CI correction and #1548 facets. Re-review only the actual opt-out launcher/audience/Exit and touched Back paths. Server/coordinator: do not use this source for release2 parity approval; unchanged server7bff04a5/#1557 and native2f5ea072/#1442 remain accepted. Old R68c9945a remains unrepaired. Other live/provider/store gates,717 cleanup and deferred work carry unchanged.

PS-3.11 remains in_progress with720 blocking parity. No other canonical finding closed. MAIN UI TOUCHED: none. Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at this report's containing documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-53483b81.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-53483b81/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
