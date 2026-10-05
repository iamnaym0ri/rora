# C0 auth/platform compatibility review — 2026-10-05

Accepted all 51 assigned files from pinned C0 `32b75fb04eb02180e64c8ecc354af0eda4b9a2e6`, with exact Git blob verification, in implementation commit `c830d5be31ed031a7c68541a7e2936d453b13b20`. Base: `fec33418f65f2e7c755e5299fc0783592c18eced`. The adjacent JSON receipt lists every accepted path and blob SHA. No assigned file was rejected or held merely because C1 is pending.

## Compatibility findings

Usable browser changes include login error accessibility, local avatar fallback for recognized managed avatar media, and classification of an interrupted background request as `app_suspended`. Classification preserves completion uncertainty and does not resend a mutation. Shared text-scale measurement and reduced-motion helpers support the accompanying root-owned styles.

Native notices, launch cover, push/badge/binding reconciliation, native picker/select/keyboard integrations, and protected-media blob loading remain guarded by native platform checks. Browser Toaster, warm-session retry banner, and direct media URLs retain their browser behavior. Auth/session boundaries carry explicit reset reasons; push registration/binding generation checks prevent stale account results from applying. Protected-media cleanup purges on a session boundary and does not introduce a storage URL fallback or authorization bypass. Login layout additions are scoped to the native app root.

`notificationBridge.js`, `NativeSelectMenu.jsx`, and `motionPreference.js` are included, closing the dependencies specifically requested by the messaging and profile/settings reviewers. Notification protocol review is source compatibility evidence, not a phone or provider acceptance result.

## Checks and integration requirements

- Exact source blobs: 51/51. Syntax transforms: 48/48 JS/JSX/MJS files; no bundle run.
- Independent service-error/platform tests: 89/89. Existing media fallback tests: 3/3. Existing auth-provider visibility tests: 4/4.
- Dependent device/recovery tests against this isolated base: 15/17. The two failures require C0 `src/main/utils/safeNavigation.js` (configured Capacitor host parsing) and `src/platform/reliableActions.js` (`peek`). They are not recorded as passing.
- Relative-import scan found only `notificationBridge.js -> ./conversationKey.js` missing from this isolated slice; the messaging helper owns that C0 file. Implementation whitespace check passed.

Root owns combined import closure, the dependency test rerun, and the full build. Root also owns C0 main/mobile/theme CSS, MainContext/MainShell, Main-entry VersePreviewPage, and the default avatar asset. These provide the selected native select/picker/opening/text-scale styles. The assigned exclusions remain with the messaging helper: reliableActions, useReliableAction, reliableSendPolicy, threadLoadOrder, conversationKey, coalescedRuns, and ownReadEcho.

Root must refresh `shared/legal/release.json` fingerprints after combining changes. This slice changes four bound files: `src/Auth.jsx`, `src/axios.jsx`, `src/pages/Login.jsx`, and `src/utils/mediaFallback.js`. This helper did not change legal activation or legal copy.

No live operations, credentials, deployments, native binaries, or phone tests were used in this review. Inner Verse blocks, recipe setup, and Aesthetic-specific changes remain outside the delegated Main integration scope. This receipt does not advance a phase.
