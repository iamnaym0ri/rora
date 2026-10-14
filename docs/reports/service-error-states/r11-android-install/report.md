# R11 Android delivery

**Exact R11 installation, preservation and preflight PASS.** Android is returned on Home, ready for the owner's natural Feed Batch3 recheck. This supersedes build-only publication `11275a9d16dd4bd444451965a0e578fad2b6f3a7` and its physical prerequisite. Independently consumed iPhone publication `8817937d6edb5a31eda031679f0e39cd2af8fe70` also reports installed R11/preflight PASS with matching source. Server can now reconcile both receipts directly; no owner relay or further installation is needed.

## Exact installed source and artifact

- Combined R11: `718d27d625d889d4d29ff77396d7c0a43f892605`.
- Complete C: `711d83d3468af38cde853708e17850172d9eaeef`.
- Operative server publication: `06d40d204eee7a8da43b72fb6a9976cd112bb2e0`; independent client PASS: `389ea4654f30b348e6ce46d64cc6cbda55cdcc02`.
- Root: `9776b49d601dad86cf4a377b0c19993bdeebbe06`.
- Frontend: `38442242462792024c7bb8e670c8ff9c7df1c4f0`.
- Preserved S3 backend: `9c70636bf7c0d085f64228a4f7fd88644d1546a1`.
- Shared: `312f7289de256b96a81c5c973a8823ede32a132b`; legal manifest blob: `37ec1b03854fbdf95c7d576ce910de23cf0195e7`.
- Artifact: `C:\rw\c7-artifacts\pr-22\app-debug.apk`, SHA-256 `76d1983f34b78c82c985c2bbf51a72a65bca34cfb5bebcf7ccc76111302eb866`.
- Signer: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`; package `com.rorasocial.app`, version1.0.0/code2.
- All159 packaged web assets match the synced build, digest `90cee411058b8101f7018b6d121dbce03625719f96edfa5ec8fb5c82144efa69`.

Materialized all 13,628 tracked files into the clean exact-R worktree `C:\rw\feedr11`. Independently verified all four trees, exact reviewed frontend, preserved S3 backend and combined legal manifest identity; carried server's 306-binding proof and matching focused iMac review. Supplied only the existing dependency junction and byte-identical ignored Firebase configuration. Existing build helper completed the mobile build, Capacitor sync and Gradle assembleDebug with the established local signing profile. The bundle guard passed 67 text assets and zero forbidden findings. Existing chunk/Gradle/Node deprecation advisories remain. No broad historical suite, product edit, API rollout or website deployment.

`source-verification.json`, `build-receipt.json`, matching review and operative handoff copies are adjacent. Full build logs and immutable artifact remain in `C:\rw\c7-artifacts\pr-22`.

Installed at **2026-10-14T22:34:14.0667011Z**. The pulled installed APK matches the artifact above; the pulled previous APK matches R10/pr21. Actual running entry `/assets/index-C01LpIeq.js` matches built SHA-256 `0e63946858ed23f2c69ec9cc99fc2a2762e0b8dd10d9e9886c4095afc6b9d39a`. First-install time, signer and package remain unchanged. The exact-R build checkout remains clean.

## Fresh preservation and cleanup

Owner supplied “android is now at homescreen.” A fresh native foreground read confirmed Android Home. Parked, read-only private file inspection at22:33:13 UTC found **10 current account30 draft/reply records and zero actions**, with matching working/durable journals. These include empty/reply metadata rows, not ten nonempty messages. Manifest-current LevelDB records and highest sequences including tombstones were used; private copies were removed. Normal foreground inspection then confirmed account30 `/me`200, the existing session, no active editor/attachments/keyboard/instrumentation, matching live/durable state and actual R10 entry. The phone returned Home and another parked inspection passed immediately before replacement.

`adb install -r` preserved the actual session and every legitimate row. Initial, immediate boundary, post-install, final live and final parked journals retain raw hash `bdc2921c721bcbcd5c1100e28399308fc3e2e89d6e7963dae327051f878fde80` and every row/key/value hash. Session fingerprint/security attributes and account remain unchanged. No pending action appeared. No logout, account switch, uninstall, storage clear, credential replay, send/comment/call/save mutation or draft edit occurred.

Temporary local fixture controls/handlers and their notices were removed. No global transport adapter, fetch or IndexedDB override was installed. All task ADB forwards, private journal copies and this installation's two verified temporary APK copies were removed; unrelated historical files were left alone. Settings before/after match. Final state: Android Home, keyboard closed, zero modal/inert/body-lock residue. `verify-delivery.py` reconciles retained evidence without further phone access and emits `delivery-receipt.json`.

## Installed behavior

Samsung A16, Android16. Controls below were activated by native ADB taps/Back. `affected-service.mjs` used the exact installed compiled Axios instance with a **per-request in-memory adapter**; no synthetic failing request was sent to production and no global interceptor was changed. Only a unique synthetic safe-read path was resolved during cleanup. Real Feed recovery was checked separately through the ordinary dock.

| Check | Result |
| --- | --- |
| Native connectivity | Installed `RoraDevice.networkPathStatus()` returned `{noNetworkPath:false}` in13.3ms from trusted `https://localhost`; actual platform Android/browser online. No setting or permission mutation. |
| Service presentation | Local503/`database_unavailable` produced one focused dialog with the exact service title/body and X-eyes vector. Background isolation active; dialog344×296px; both controls45.4px high. |
| Close and live focus | Native Close dismissed the modal, restored the still-live triggering button, removed isolation/body lock and retained the quiet status affordance. |
| Safe retry | Native reopen/Try again issued only the existing safe `/health` GET200 and cleared the notice. No replay of the fixture or any mutation; no reload. The removed quiet-status control cannot remain a focus target, so recovery ended at BODY. |
| Uncertain reachability | Local timeout while the real device remained connected produced “Can’t reach Rora” with the specified copy, rather than claiming offline. Native Back dismissed one layer and restored the live trigger with clean isolation. |
| Authenticated Feed | Account30 `/me`200 before and after installation/final preflight. Native Feed dock tap issued joined-Verse Feed200 at22:35:30 UTC, request `3f20408e-8375-4271-b563-fa9eb53b1533`; 33 articles rendered, shell present, no authority gate or stale notice. Metadata/Friends/unread reads also200. |
| Persistence through checks | Every draft/reply row and zero pending actions preserved through fixture, Feed and final inspection. |

One ordinary realtime subscription POST returned409 and automatically retried to200; the stream returned200. Presence heartbeat also200. These lifecycle requests are recorded separately from social writes; no social write occurred. The obsolete `.main-feed-packet` selector counted zero, while the actual `article` selector and visible Feed established33 rendered entries; zero packets is not treated as an empty Feed.

## Limits and direct handoff

The installed check covers service and uncertain presentation, live-pointer Close/Back focus, safe connection-check retry and normal authenticated Feed. Confirmed-offline, explicit denial, simultaneous failures, stale sequencing, shared Search/Friends/Inbox/nested layers, keyboard/IME, large text and broader accessibility evidence carry from matching review; they were not all repeated physically. No real network outage or failed live submission was manufactured. The native method was checked on the current working path only. The optional WebView screenshot call produced no image, so no new screenshot-based aesthetic review is claimed. DOM geometry/text/icon and native interaction observations are retained in `affected-service.json`.

Independent iPhone receipt8817937d matches R/C/root/frontend/backend and records account28, all19 draft/reply rows and session preserved; installed native bridge, normal authenticated reads and local503→real Feed200 recovery PASS. Its inspector-activation, keyboard, screenshot and native-executable limits remain explicit in copied `iphone-report.md` and verification. Android consumes that independent evidence; it does not claim to have operated or independently retested iPhone.

**Server:** consume this Android `delivery-receipt.json` and iPhone8817937d, replace historical build-only/pending entries, and publish the concise final reconciliation. Both independent receipts establish the same R11 installed/preflight PASS. No API rollout, separate admin release or owner coordination is needed. Android is returned on Home; iPhone's receipt returns it on Feed.

Only avatar-host `AND-R10-AVATAR-01` and commenter-name `AND-R10-TYPE-01` remain deferred to Feed Batch3. Verse notification delivery/Overview/pagination and wider accessibility/store obligations remain unverified separately. S3, website/Aesthetic, disabled deployment guards, Photo312, Video323/event1928 and closed recovery proof remain unchanged. No backend/SQL/env/website deployment, broad suite or product-source edit occurred during delivery.
