# CP-00 parity successor — Android, 25 Oct 2026

CP00-IOS-01 and CP00-IOS-02 are source-fixed and installed/observed on the A16. The successor needs the iMac's focused delta review before the coordinator can pass parity. CP00-IOS-03 remains reported: its label belongs to Main and Q13 has not been approved. No Command Panel implementation is included.

## Source and scope

- Input: iMac #782, `700f7e15-de48-46db-b8ff-8e3e1b702742`, reviewing client `28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359`. Its report, checksum manifest and preservation receipt at `499622c1b7a4e730a6925c089bfb368dc5d3a053` match all three supplied SHA-256 values.
- Android base: `fbb0411b54865b9437549c80a5d90547cfdb23cb`, whose product equals the reviewed client. Product fix: `34514119a2de0732de1a3b394cabc1bbb0d9f40c`. Fixture-control correction: `660033216b60cf8942d193e6983a5010e7758abf`. The publication commit adds reports/context only; the relay supplies its full SHA.
- Shared `rora-frontend/src` tree: `a650986c00481e2139aeb19cb8bde14dcfa8f472` in both commits and the final publication. Android native, backend, contracts, freeze, iOS and Main are unchanged.
- Latest supplied server source is `a18d52adf201ea1451c5c1952bdec87fa55b97d3` (#780). Its CP contracts are not consumed by this CSS-only catch-up fix. No contract/freeze request is needed.

| Finding / proposed state | Product delta | Evidence and boundary |
|---|---|---|
| CP00-IOS-01 → source-fixed; Android installed/observed; independent review pending | Reader, Hub and Showcase Back boxes become 44×44 with −4px inline margins. Existing 36px layout allocation and glyph positions stay. | Browser before/after geometry; A16 measurements and native taps in the added edges return to each root. Reader includes Ink Archive, Reading Room and Broadsheet. |
| CP00-IOS-02 → source-fixed; Android installed/observed; independent review pending | Reader work headers use the existing platform large-text marker. The title gets a full-width second row; the mode control can grow; section tabs move to the third row. | All three Reader layouts at 100/130/200%, browser 384/414px and installed A16 384px. Text really grows 28→36.4→56px. No scale suppression or new measuring/inset system. |
| CP00-IOS-03 → remains reported, coordinator disposition | No edit to Main's hard-coded discussion handle label. | `MobileOverlayPrimitives.jsx` unchanged; no Q13 authorization supplied. |

The coordinator owns the canonical register. These are scoped subfindings of `UX-ALL-shared-01`; the broader row is not closed. `UX-S-recipe-01` and the remaining CP page findings are not advanced. B6-2.01/.02/.03 retain implemented status; CP-00 remains in progress. CP-02 and its map are unchanged.

## Delta map for the iMac

| File | Change / consumer |
|---|---|
| `rora-frontend/src/verse-reader-phone.css` | Back target and larger-text work-header grid; shared by ReaderPhoneBack in Reading Room/Broadsheet and Ink Archive. No normal-size grid/title/menu changes. |
| `rora-frontend/src/blocks/features/channel-hub/presentation/channelHubPhone.css` | Back target only; ChannelHubPhone header. |
| `rora-frontend/src/verse-showcase-phone.css` | Back target only; ShowcasePhoneFrame header. |
| `rora-frontend/tests/fixtures/verse-cp00-parity-controls.js` and `verse-cp00-parity.vite.mjs` | Explicit isolated proof entry, native-tappable scale controls and synthetic destinations. Ordinary builds never import them. |

Carry #782's unchanged layout, keyboard, discussion, preview, reel, zoom, sheet and native passes by source equality. Review only these header deltas and their nearby controls. The existing Reader content title below the header can still be dense at 200%; this task fixes the Verse work header identified in #782, not a new recipe redesign.

## Verification

**C — source.** Exactly three product CSS files changed. Legal artifact integrity passes; none of these files has a source-binding entry, and `activationAllowed=false` stays unchanged. No authority, data, command or native behavior changed. `git diff --check` passes. `src/platform/textScale.test.mjs`: 11/11.

**I — isolated browser.** Existing Playwright CLI, installed Chrome, synthetic fixtures. 36 Reader captures: three layouts × three scales × before/after × two widths. The before styles are read from exact base fbb0411b. All six normal-size comparisons preserve header/title/glyph/mode/menu geometry exactly. Hub and Showcase preserve their normal header/title/glyph/menu geometry too. No pixel-equality assertion is made. New Back hit strips pass `elementFromPoint`; the former 36px boxes fail the same outer points.

At 414px, Reading Room's original header is 79.19 / 143.06 / 415.13px high at 100 / 130 / 200%; the successor is 79.19 / 107.69 / 209.38px. At 200%, the title changes from six fragments to two full-word lines. All measured header text remains scaled and contained. `reader-metrics.json`, `reader-414-metrics.json` and the normal-comparison receipts retain the measurements and negatives.

**I / installed — A16.** Physical Samsung A16, native taps with a held device lock; separate `https://b6-reader-fixture.local` origin, memory-only API adapter, CSP and denied external fetch/XHR. Native notification bindings are stubbed in the fixture. No real social, report, upload, invite, save or role action occurred. OS font/network/account settings were not changed. Scale buttons declare the same WebView text-size-adjust signal used by iOS; this is installed WebView text-scale stress, not OS accessibility certification.

| A16 Reader | Header height 100 / 130 / 200 (CSS px) | Native extended-edge Back |
|---|---|---|
| Ink Archive | 181.51 / 168.39 / 278.93 | Returned from work to Archive |
| Reading Room | 79.20 / 107.68 / 207.60 | Returned from work to Archive |
| Broadsheet | 172.80 / 167.68 / 334.84 | Returned from work to Edition |

Every Reader Back is 44×44 at x=2; normal glyph x=10 and menu placement are retained. Hub is 44×44 at x=2; Showcase is 44×44 at x=4 (its existing glyph has a different inset). Both added strips hit the actual buttons; native right-edge taps return Hub's conversation to the floor and Showcase's work to the wall. All measured outer horizontal overflow is zero. Final 100% restored geometry matches the initial 100% measurement on all three Readers. Screenshots retain actual rendered states; inspector measurements alone are not called touch proof.

**I — ordinary build.** Release web profile, unchanged Android debug signing/assembleDebug, handed-over build script. Isolation: 17 files clean. Operations: 18/18. Freeze: 9603/9603. Bundle: 67 text assets, zero forbidden findings. Native build succeeds. Existing font/chunk-size/Node warnings remain warnings. Broader historical test failures were not rerun or renamed PASS: command execution145/149, resources129/131, moderation18/26, registry151/154, interpreter35/36, lifecycle13/14 and Phase4 abort retain their prior disposition.

**P2 qualification.** This is fresh Android physical evidence plus the supplied iPhone #782 baseline; the successor has not been physically reviewed on iPhone. **D/O:** no production/disposable-DB changes, owner review or owner acceptance claimed.

## Artifacts and preservation

Ordinary APK: `C:/rw/verse-s2-out/s2-cp00-parity.apk`, SHA-256 `18cb1f8f9dc89fa80a8e51c7c068f9e685ce34d37c00fe2cd3ad640de5a7f7df`, built at 34514119a. Final source has the identical product/native trees. Installed in place at 22:37 UTC after permitted check_go; pulled APK hash equals the source APK and all 152 public assets match. Fixture markers are absent and server hostname is localhost. Package remains `com.rorasocial.app` 1.0.0(2), signer certificate SHA-256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`.

Fixture2 APK (not the final installed artifact): `225bc961b2af7c0964c3d384d1a1e07177b46677899127163ab5284abb7c2458`, source660033216. First fixture `0ae37fe5e12775eb89c3588fc1d8b960ff831e40f89fb14bea699dde40a80d5a` was superseded only for test-toolbar placement. All builds/three in-place installs had check_go grants. No uninstall, clearing, logout, switch or network change.

Fresh 22:26–22:38 UTC preservation: account30 before/after, ordinary `/me` returned200, same profile route, BODY focus/no dialog/keyboard, zero drafts/actions, all journal rows and hash unchanged (`64cd6a43e576e320d421847e0418c7072e8a8dd9d3bce55115e7ea76739b1b23`), all16 localStorage entries unchanged. The session cookie and push-install cookie hashes are identical. Disk cookie count is3→2: the nonpersistent CSRF cookie is absent from the final SQLite snapshot. **Do not claim complete cookie-file equality.** The source gives that cookie no persistence lifetime; disappearance is consistent with process/session-cookie handling, but its exact flush/remint timing was not proven. The authenticated reads and unchanged session/push cookies establish account preservation independently. No cookie value was printed or used for a request.

Raw preservation and APK snapshots stay private at `C:/Users/Joshua/.local/state/rora-device/evidence/cp00-parity-android-mvodxfiu-ynnwu/`; only hashes/counts enter the receipt. At22:39 UTC the holder was released, forwards empty, ordinary app left on the original profile. Browser and this task's Vite process were stopped. The nine inherited untracked groups remain untouched. Generated local build directories last contain the isolated fixture build; the final ordinary artifact is the explicitly named `s2-cp00-parity.apk`. Always rebuild with the ordinary script before any future install.

## Retained harness failures and limits

- CLI's bundled Chromium was unavailable; used installed Chrome, no browser installation. HTTP fixture lacked secure-context crypto; the isolated browser origin was explicitly treated as secure. Neither is a product change.
- The first test toolbar overlapped Android navigation; moved this fixture-only toolbar above it. The older fixture clock overlay was dismissed using its native button; its28-minute clock advance affects synthetic data only. Ready checks initially ran too soon after navigation; raw refused taps are retained and readiness was corrected. No refused tap counts as a pass.
- A Showcase probe assumed Reader's absolute x coordinate. Actual Showcase has x=4; corrected the probe to use the button's measured edges, retaining the original negative. The44px product box needed no further edit.
- Optional screenshot pixel comparison could not run because Pillow is absent. Eight normal-size geometry comparisons and rendered screenshots are the stated evidence, not pixel identity. Some dev-only gallery assets return unavailable in the Vite fixture; installed synthetic artwork renders. No gallery-content contract conclusion follows from this header check.
- No new iPhone verdict, parity directive, CP implementation, contract acceptance, backend-live receipt, release or owner acceptance. No new owner action is required for these two fixes. Coordinator carries CP00-IOS-03/Main Q13 disposition.

## Skills and next review

| Skill / pin | Section and decision | Artifact / validation |
|---|---|---|
| Impeccable08d5b470 | layout, typeset, harden, adapt.native/android, craft-floor: preserve the accepted visual world; expand invisible hit area; let larger text reflow without reducing it. Craft-floor reread immediately before CSS edits. | Three stylesheets; before/after geometry, rendered screenshots, A16 native edge taps. |
| Vercel rules434b7f91 / skill063bee94 | command/accessibility principles: keep button semantics/accessible names; layout follows existing platform scaling rather than new event machinery. | Existing JSX and textScale module unchanged;11/11 existing scale checks. |
| rora-android-phone | Exclusive holder, fresh target inspection, native input, preservation. | phone-actions.jsonl, installed-artifact.json, preservation.json, final-status.json. |
| Playwright | CLI browser snapshots and isolated measurements; no new test-spec framework. | Browser captures, reader probe and normal comparisons. |

MAIN UI TOUCHED: none. VERSE DIRECTION: scoped D1/D2/D12 evidence advances (own schemes retained, nested Back and44px targets); remaining D checks carry unchanged, no fresh broad certification.

Next: iMac adapts the final published shared tree and checks only CP00-IOS-01/02 and adjacent controls at100/130/200%; server checks this CSS-only round for unchanged contracts. Coordinator records the two scoped states, carries03 and keeps parity open until the focused review passes. CONTEXT FILE: `docs/batch6/agent-context/android.md` at the full publication commit in the relay handoff.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-parity-successor.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-parity-evidence/
C:/rw/main-b4/docs/batch6/agent-context/android.md
