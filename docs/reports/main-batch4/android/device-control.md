# MAIN-B4 — Android managed native-control receipt (D1)

Owner request #67, `d7526de3-7715-476a-a675-a33f9af45b96`; task `android-owner-observation`, execution `android-mvaq0mlq-11u5e`. Observed 2026-10-16 **09:01:57–09:05:36 UTC** on JOSH-LAPTOP. Starting source was clean `android/main-batch4` at `d96228ed4a1f13fa9e79a975eb70ee44eb0bbb9f`. This checkpoint changes reports/evidence only.

**Result:** the managed Android agent can operate native taps, swipes, text entry, deletion and keyboard dismissal. The owner's bounded proof passed. An additional bounded Messages gesture observation reproduced R12's reported wrong direction. No Batch 4 implementation was built or installed, and no requirement is marked fixed from these baseline observations.

## Authorization and setup

Read `C:\Users\Joshua\rora-device-tools\android\README.md`, the `rora-android-phone` skill and setup receipt **#55** (`b39e8373-9f96-4a24-ab5e-a3ee1df6dd2e`). Receipt #55 documented setup-session control but left managed-session proof pending. This report supplies that missing proof; it does not reclassify JS-only inspection as native input.

The fresh check found the Samsung A16 SM-A166U (serial ending 932P), Android 16, awake and unlocked at the launcher, with no lock or adb forward. The managed holder acquired the exclusive lock at 09:01:57 UTC for this bounded sequence. Every changing command carried the same holder: `android-managed MAIN-B4 android-mvaq0mlq-11u5e`. Rora was resumed through its launcher intent, not reinstalled or restarted.

Fresh package facts: `com.rorasocial.app`, version 1.0.0 (2), last update `2026-10-14 20:39:53`. These match the recorded R12 installation (R `8de78a8b100e91055ed02401c9864bdb53af21c2`, Android receipt `69b976adf2b606b79376ca0a9f12d830b65f8ff0`). No new APK hash/signing comparison was performed; this was not a replacement boundary. The source-only U1–U3 changes are not on this phone.

## Labelled observations

| Step | Input evidence | Observation and limit |
|---|---|---|
| Launch and Feed | `native` launch, `native-js-located` tap on Feed | App resumed to `/main/feed`; existing authenticated session remained available. |
| Feed vertical swipe | `native` adb swipe `(540,1700) → (540,900)`, 350ms | `.main-packet-list` moved **0 → 404.6222 CSS px**. `document.scrollingElement.scrollTop` stayed **0**. Before/after screenshots captured. Scroll measurements are labelled `js-inspection`, not the touch proof. This was Feed without a comments overlay. |
| Open Messages Search | `native-js-located` Messages and Search contacts taps | The field was verified empty before focus. Android reported Samsung HoneyBoard visible. No conversation was opened. |
| Temporary typing | `native` adb text `zz` | Screenshot showed the two temporary characters and real Samsung keyboard. Read-only measurement found length 2 and selection `[2,2]`. This is a simple ASCII keyboard-control proof, not an IME/composition or comment-caret certification. |
| Remove and dismiss | `native` DEL twice, BACK | Search returned to length **0**, keyboard reported hidden; screenshot captured. Outer document scroll 0 and visual viewport offsetTop 0 after dismissal. |
| Existing Messages direction | `native` right swipe `(200,480) → (900,480)`, 350ms | From DMs, **Look Into became selected**, route remained `/main/messages`. Screenshot plus read-only `aria-pressed` inspection confirm the reported R12 behavior that section 7 must reverse. |
| Existing reverse gesture | `native` left swipe `(900,480) → (200,480)`, 350ms | Look Into returned to **DMs**; Search remained empty. No chat, media, social action or notification control was activated. |
| Return and release | `native-js-located` Feed tap, `native` HOME | Feed returned to scrollTop 0; current Main provider account ID was **30**. Phone returned to its original launcher, keyboard hidden. Exclusive lock released; final forwards and lock both null. |

The native-input result is supported by **13 labelled native/native-js-located operations**, **39 successful command receipts** and **nine original screencaps**. [Sanitized evidence and capture hashes](device-control-evidence.json) retain the distinctions. The command wrapper is [device-control-step.mjs](device-control-step.mjs); [verify-device-control.mjs](verify-device-control.mjs) verifies the existing local receipts without touching the phone.

The inline DOM inspection immediately after returning to Feed found no comment controls during initial rendering. It was not treated as an absence or access finding, and no comment interaction followed. A later read confirmed `/main/feed`, account 30 and the restored list position. Comments geometry/reply/edit observations remain for the appropriate implementation/release checks.

## Preservation and cleanup

Before and after: **13 draft rows, zero action rows**, scoped to account 30. The **entire durable journal raw value has the same SHA-256**, not merely equal counts:

`c6164b4dfb4fbf50da8aa6bd118444334ea3d86fb686667779cfe170303a39ea`

The journal was read through an IndexedDB readonly transaction; no journal values or member message bodies were returned to the report. Rora's process ID remained 9966, package version/update timestamp were unchanged, and the same Main account remained displayed. No logout, account switch, settings change, application/data clearing, install, build, deployment, send/save, like, share or report was performed. Photo312/event1917, Video323/event1928 and closed recovery evidence were not touched; neither prohibited operation was replayed.

Final state at 09:05:36 UTC: original launcher in front, keyboard hidden, Rora backgrounded, no exclusive lock, no adb forwards. The helper opens and removes its own WebView forward per inspection. There is no persistent diagnostic connection to clean up.

Original screenshots may include member content, so they are **not committed or posted**. They and raw receipts are retained locally under the existing ignored directory:

`C:\rw\main-b4\rora-frontend\output\playwright\main-batch4-device\android-mvaq0mlq-11u5e\`

The receipt includes their filenames, sizes and hashes. Captures were initially written under `output/main-batch4-device` and then archived within the worktree's existing ignored `output/playwright` directory; original command receipts preserve their capture-time paths. No other checkout/session or external evidence was moved or changed.

## Verification, remaining work and owner-only steps

`verify-device-control.mjs`: **PASS** — native observations, empty-before/after Search, keyboard visibility, gesture selections, equal complete journal, same app process/update timestamp, original launcher, released lock and empty forwards. Both report scripts pass `node --check`. No application test suite was restarted for this documentation-only observation.

No owner-only action is currently required to operate Android touch or its keyboard. Further bounded native observations can use this method under the standing terms after fresh readiness checks. Native picker/video preview, comments keyboard/root-scroll/background isolation, initial comment caret, IME composition, accessibility, gesture arbitration and affected performance still require their own scoped observations. In particular, D1 is not closure of B4-01 or B4-03.6 and not proof of the corrected B4-07 order/history. Nothing here certifies the iPhone.

Next client unit remains section 7 direction/history, now with actual Android baseline evidence, subject to validated peer-source tasks. Future installation still requires a reviewed exact combined R, verified production dependencies, fresh account/draft/pending/signing checks and relay `check_go`. The owner's production gate remains separate from this successful device-control task. Independent review, new installation and owner acceptance stay open in the ledger.
