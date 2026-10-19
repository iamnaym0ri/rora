# MAIN-B5 iMac unit 2 — build prepared; device automation blocked

**Later evidence:** [attempt 2 checkpoint](unit-2-retry-checkpoint.md) contains a native screenshot of the actual XCTest passcode authorization prompt. The prepared artifact remains uninstalled.

Task `imac-continue-after-source`, execution `imac-mvd1mwzp-9gnfx`, from ios-source #322 (`065b98d859cc4d00ec49813e21c0c140cc5fa028`). Coordinator specified client #323 (`6476b5b47d927c084dde2575e436c81f7ec961cb`). Both exact sources were fetched and used. The native/link implementation is unchanged.

**A signed development build of those inputs is ready. It was not installed.** The iPhone's USB inspector now works, but XCTest cannot enable UI automation. No gesture, keyboard, pinch or native screenshot evidence was obtained. The physical R3 baseline must still be recorded before installing the prepared build.

## Fresh device baseline, replacing the old 25-draft assumption

At 00:00:51Z on 18 October 2026:

- CoreDevice reports connected, unlocked since boot, `passcodeRequired=false`. Rora is foreground (`app-state=4`), visible on `/main/feed`, no editable focus or dialog. This is read-only state evidence; native screen capture was unavailable.
- Installed app is still `com.rorasocial.app` 1.0.0 (1), container `85A64914-E123-4587-9424-39031C99C923`, matching R3 archive `284457496b67aece721c403a4f2d2fa0946a569a5c532a6e5b25684555390110`. Loaded entry remains `index-B6SM81l3.js`.
- `/rora/main/me` returns 200 for **account 28**.
- The journal now contains **32 draft rows and three failed share-action rows**, not the historical 25 drafts / zero actions. Those are legitimate current state and were preserved. No retry, dismissal or clearing was attempted. Zero mutation rows; no unknown row types. Durable and working journals agree.
- Owner availability #318 and the coordinator's USB-connected note were read. No request for renewed installation permission was made; the missing prerequisite is device automation authorization.

[Baseline snapshot](unit-2/session-baseline.json) contains metadata and value hashes, not draft text or action payloads. The helper's own temporary inspector result key was removed normally and excluded from the diagnostic-key summary.

## Physical input blocker

The first WDA screenshot request failed with `XCTDaemonErrorDomain Code=41`, **“Not authorized for performing UI testing actions.”** WDA could read the app's running state but could not capture or drive it.

One bounded restart of the **device-only WebDriverAgent test runner and its USB forwards** was attempted under the exclusive device lock. It did not restart any Codex/relay daemon or app-server. Xcode's `test-without-building` then failed:

> The test runner failed to initialize for UI testing. Underlying Error: Timed out while enabling automation mode.

The failed runner exited; its newly started port forwards were stopped afterwards. No system prompt could be visually inspected because native capture was unavailable. The device was not reported locked. No attempt was made to change device settings or enter a passcode. [Failure receipt](unit-2/automation-failure.txt).

**Owner action:** authorize UI Automation on the iPhone in **Settings → Developer → UI Automation**, approving any passcode/automation prompt. Return the phone to Rora's Feed, leave it idle and USB-connected, then run:

```sh
relay admin retry imac imac-mvd1mwzp-9gnfx
```

This is the normal blocked-task retry described in relay `docs/batch5/launch.md`. It does **not** consume the batch's one-time `iphone-observation` gesture wake. The owner is not being asked to perform the test gestures.

## Prepared development build

- Separate detached checkout: `.b5-builds/dev-065b-6476` inside the managed workspace, locally excluded from the parent checkout.
- Local development merge `737d0c417a260efbe19804c1b09556cd0bd8d2eb`: parents are exact iOS `065b98d8` and client `6476b5b4`. Only conflict was the documentation index; both role sections were retained. This local test assembly is **not the combined release R** and is not the source handed to downstream release roles.
- Frontend `src` tree equals client #323 exactly; native iOS tree equals ios-source #322 exactly. Backend and infra trees equal the B5 baseline. No Verse-lane branch/worktree was used. No runtime edits were made in the build checkout.
- `check_go("ios-build")`: GO for this execution before the build. `npm ci`, `npm run build:mobile`, `cap sync ios`, and Xcode Debug arm64 iPhoneOS build all completed successfully. The mobile build's private-data-plane assertion passed: 67 text assets, 7,967,613 bytes, zero forbidden findings.
- Build used the R3 identity and site values: `com.rorasocial.app`, `Rora`, 1.0.0 (1), `RORA_LINK_HOST=app.rorasocial.com`, API `https://api.rorasocial.com`, mobile site `https://app.rorasocial.com`. These are process-local build values; no production environment was changed.
- `codesign --verify --deep --strict` passes. App and notification extension identifiers, team, development APNs, keychain sharing, both Associated Domains and the five social query schemes match expected values. Leaf certificate SHA256 `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4` equals R3's.
- Archive **`Rora-B5-dev-737d0c41.app.zip`**, 16,608,667 bytes, SHA256 **`13c2eb9ff16fcbab7847161a5db2a8f976b94a5a785a6859b9992a6048c37794`**.
- Packaged web files: **159**. This build path is outside `node_modules`, so it avoids B4's path-dependent 98-file vendor chunking. This is recorded as a new development artifact, not asserted byte-equivalent to R3.
- Build checkout remains clean. Combined legal check has only the four inherited readiness issues, no source mismatch; activation remains false.

[Build receipt](unit-2/build-receipt.json) gives exact trees, binary hashes, local archive path and build-log hashes. [Build commands](unit-2/build.sh) and [web manifest](unit-2/web-files.json) are retained. The complete logs and archive stay in `.b5-builds/unit2-evidence` for the retry. The receipt is reviewable in the pushed documentation; a local archive path alone is not a handoff.

No `ios-install` action or install command ran. The install is withheld because the required real R3 baseline and safe native observations cannot yet be completed, not because install authorization is missing.

## Cleanup and preservation after the failed automation attempt

Rora was foregrounded through CoreDevice without termination or replacement, then inspected read-only at 00:04:40Z. It remains on Feed, with no keyboard/editable focus, dialog or diagnostic key.

- Account 28, `/main/me` 200.
- **All 35 row value hashes equal and the complete serialized journal is byte-equal** before/after.
- All 32 drafts and all three failed actions remain, in the same order; durable equals working.
- All four push-binding hashes equal.
- One authenticated session cookie is present; only its hash and non-secret attributes were retained. A same-turn pre-attempt cookie snapshot was not captured, so cookie byte equality is not claimed.
- No touch, typing, clipboard operation, retry, send, join, report, like, share, installation, uninstall, storage clear, logout or account switch. No production modification or deploy.
- Device lock released; owned failed-test diagnostics stopped. Shared agent daemons untouched.

[Final snapshot](unit-2/session-final.json), [cookie evidence](unit-2/session-cookie-final.json), [preservation comparison](unit-2/preservation-comparison.json).

## Requirement status and resume plan

| IDs | This attempt | Remaining |
| --- | --- | --- |
| B5-04.1–04.4 | R3 source/build identity and device state established; touch prerequisite failed. | Real two-finger image/video baseline, including B4's top-left anchor concern; later DOM-zoom candidate observations. No zoom pass claimed. |
| B5-15.7 | Exact client #323 keyboard-reveal code is included in the signed prepared build. | Install after fresh readiness, native Profile focus/keyboard measurement and small-gap verification. |
| B5-11.3 / B5-13.1 | Same physical-control blocker. | Drag reorder and Create swipe-back feasibility with native input, followed by candidate verification. |
| B5-17.1 / B5-P.1 | No physical motion/performance observation. | Capture and inspect actual gestures/animations in the batched device run. |
| B5-R.4 | Fresh baseline, exact dev source, signed artifact and preservation receipts saved. | Dev install, installed asset readback, observations; final same-R delivery remains separate. |
| B5-R.5 / B5-R.6 | Preservation and coexistence verified for this attempt. | Continue these boundaries on retry. |

After owner retry: inspect automation readiness and fresh current account/session/all draft and action rows again (do not assume the counts are still 32/3). Record the R3 physical baseline, then verify the retained artifact and call `check_go("ios-install")` immediately before in-place install. Under retry, supply the gate's required `state_verified` evidence. Rebuild only if source/artifact checks or the active coordinator note justify it; any new build still needs build GO. Observe Profile focus and the related gesture items, label native input separately from DOM measurements, preserve all legitimate state, and return to Feed.

No independent client-review verdict, installed observation, ios-complete or owner acceptance is claimed.

VERSE-LANE FILES TOUCHED: none in this source (iMac reports only). The development artifact consumes client #323's already-declared minimal Main/recipe entry-point changes; no additional edit was made there.

VERSE-LANE CONTACT: none. Installed Rora remains R3, and the build uses only the two explicitly specified B5 sources.
