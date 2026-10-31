# Settings lifecycle viewport and overlay correction

PLATFORM-SWEEP r3, `android-fix-continue`, execution `android-mvvs77lv-sy7qh`. Exact base/input #1448: `9e932be757ab5ac63c296d74c1c24becd8a35f6b`. The containing commit is new **client-work**, not a candidate or release.

## Disposition and scope

**PS-UX-IOS-719 shared-client subset: fixed-unverified on source and isolated fixtures.** The canonical iMac finding stays open for independent review and physical parity. PS-3.17 remains in progress. Criterion: WCAG 2.2 AA and the approved 704/407 Settings flow; companion to iMac source `2f5ea072a27f21cf2c1786af13b683bcd01112d2`, reviewed by server #1442. The iMac's native outer-pan correction is not imported here. This result does not certify native keyboard, touch, system text-size or screen-reader behavior.

Start check: local and fetched remote matched #1448, no tracked changes, twelve inherited untracked status entries preserved. All three supplied artifact hashes were verified from exact Git blobs. Combined inbox updates through #1449 were read. The remaining CS-1 consumers were traced but not edited; this turn completes the newly approved Settings companion as one coherent chunk.

## Reproduction and implementation

The isolated fixture mounts the actual `SettingsLayout` and `SettingsDangerZone`, with the real styles and a synthetic account. Before editing, a simulated visual viewport of 508 pixels left the dialog at y=154.23, height=587.53, bottom=741.77. The optional feedback field ended at582.23. The outer page stayed at0. The dialog was nested under `.main-settings-card-body`, below the page header's stacking context. See `evidence/settings719/before.json` and the baseline-only reproduction script.

The lifecycle and handover dialogs now use `SettingsLifecycleDialog`. It mounts through the existing `MobileOverlayLayer` before focus/keyboard hooks bind. On phones, the committed Settings shell becomes the host. The page header, content and other shell siblings are isolated by the existing modal-focus contract. The overlay can paint above the page header at enlarged text sizes without changing that header.

The existing `useKeyboardInset` supplies visible top and height from the visual viewport or Android's native keyboard-cover signal. The overlay uses that rectangle with safe-area-aware padding; the dialog is capped to the resulting grid area. Border-box sizing keeps its card and fields within the horizontal bounds. It has one inner scrollport with contained overscroll.

The existing `useFormFieldReveal` reveals the active editor within that scrollport. `data-field-reveal="contained"` keeps Android's generic keyboard reveal from adding a second padding adjustment. Text and caret remain native. Manual scrolling retires automatic reveal until the hook's existing rearm conditions apply. Close is available at the top of the same scrollport; it may scroll out while a lower field is focused. Cancel remains reachable at the end.

Focus enters and returns through `useModalFocus`. Escape and native Back use the same busy guard; Back now addresses the modal before the Settings page. A busy dialog absorbs both. Route removal releases the dismiss owner and inert holds. No account-action handler, request, response, validation, authorization, legal copy or endpoint changed. Desktop retains its inline host and existing isolation scope.

## Verification

- **I, actual-component browser:**95 assertions pass, with zero page runtime errors, external requests or real API requests. Cases include 414×896 and 360×740 viewports, a 25px root-font stress case, deletion/password and email-code forms, deactivation, handover confirmation, visual viewport offset, viewport resizing, field visibility, text/caret preservation, manual-scroll ownership, hit testing, Tab/Shift+Tab, Escape, native dismiss dispatch, busy guard, focus return and route cleanup. No account mutation was submitted, including in the fixture.
- **I, Android branch fixture:** the real `nativeKeyboard` module and `useKeyboardInset` handle a synthetic407px cover on a915px layout. The dialog and focused field fit above508, outer scroll remains0, and no duplicate inline padding is applied. This proves the shared branch, not an Android device.
- **I, measured result:** default simulated keyboard viewport places the dialog at20–488 and the editor at354.94–448, fully inside508. Enlarged-text editor is228.13–361.13 inside a20–370 dialog. The page header is inert; Close hit-tests successfully after scrolling the dialog to its top. Screenshot inspected at414px; it does not show a real keyboard.
- **I, Node:**23/23 existing accessibility, reduced-motion and lifecycle-recovery checks pass. No historical broad suite rerun and no new redundant unit test.
- **I, lint:**five product/fixture JS/JSX files pass; scoped `git diff --check` passes.
- **C:**source hashes, input hashes, measurements and guard receipt are in `evidence/settings719/verification.json`. Backend/shared/admin trees still equal `1bc24f8a`. Lockfile SHA-256 remains `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. All three Vercel guards are false; `activationAllowed=false`.

The first extended browser run reached the busy-state test before React committed its enabled state and timed out waiting for dismissal. The fixture now waits for the committed disabled/enabled state. The completed run passes; no product workaround was added. The initial fixture favicon404 and dev-server restart connection messages are tooling output, not a zero-console claim. The named browser and both owned Vite sessions were stopped.

Run the serve-only `tests/fixtures/platform-sweep-settings-keyboard.vite.mjs` on loopback4256 and execute `platform-sweep-settings-keyboard.browser.mjs` through Playwright CLI. Its native flag is confined to the serve-only fixture config; no application entry imports the fixture. Final release-artifact exclusion remains a candidate-build check.

## Binding and delivery state

One newly changed bound file: `rora-frontend/src/main/settings/components/SettingsDangerZone.jsx`. Its replacement hash is added to the cumulative `legal-binding-request.json`, now nine files. The earlier eight requested hashes are unchanged. Current checkout:346/349 bindings match; the two inherited settings mismatches plus this new one remain. **BOUND FILES FINAL:no** for the complete CS client delta. Per directive243, the server folds the latest cumulative request only when publishing the CS server-source; no intermediate refresh is requested.

No ordinary build or install was run. After the CS server-source lands, incorporate it once, run the guarded ordinary build on the exact lockfile, and publish one client-source containing the R3C fixes `594b9141..59b410e4`, CS client changes and719. Review and both-phone parity follow on that completed delta. Physical719 acceptance needs native default/largest-standard-text focus/type/dismiss, inner scrolling, Close/Cancel, Back and accessibility labels with the reviewed iOS native companion. Never submit deletion/deactivation on accounts28 or30.

## Remaining work and preservation

CS-1 desktop Aesthetic `postCuration.jsx`, VerseDM and LookInto consumers remain open; no claim against those paths changed. The legacy desktop composer has direct multipart/generic refusal handling. Later CS2/5/6 work and the Discord-avatar consumer use published server contracts only. Server #1446 (`1215a09e`) describes the existing retryable503 `media_upload_transient` for unstored video covers; it adds no new client wire shape and was not incorporated or treated as deployed.

Final CS source, cumulative bindings, candidate build/reviews, physical parity and live verification remain. Accepted prior facets carry. No owner acceptance or stage completion is claimed. A16 was untouched; its preservation evidence remains historical in context. Social ledger delta:0. No phone, production, deploy, environment, migration or store action.

MAIN UI TOUCHED:approved704/407 Settings lifecycle and handover dialog viewport sizing, focus reveal, containment and overlay stacking. Skills used:playwright, isolated actual-component fixtures.

Context: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing commit.
