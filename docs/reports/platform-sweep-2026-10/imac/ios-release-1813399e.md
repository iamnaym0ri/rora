# iPhone release 2.2.7 — 1813399e

Installed exact combined release `1813399ec330a78223034c69073ac228effcea32` in place on the iPhone. Rora launched directly to Main Feed, signed in as account 28, without an observed crash. No navigation taps or feature tests were performed. The owner tests calls, vibration, OS camera/microphone permissions, close buttons, Feed and Forward.

## Authority and scope

PLATFORM-SWEEP r4, task `ios-release`, execution `imac-mw8ecm3c-1vnyb`, causation `51faf119-866c-4e47-98a8-a9462dad3454`. Release-source #2291, owner backend-live #2292, deploy-verified #2294 and standing phones-available #2122 authorize this install. The coordinator explicitly limited this turn to one guarded ordinary build, one in-place install and a launch check. That overrides the generic task's upload/flow language.

Moves PS-3.11 / Part6 I-04, retained in_progress pending the other receipt and owner tests. No register finding is closed by a launch check. PS-4.03 release/store-signed builds remain separate: this is a development-signed Debug app, not an App Store artifact.

## Build identity — source/host proof (C)

- Exact R freshly fetched from remote `server/platform-sweep-227-r`; newer docs-only branch tips were not built.
- Client `5a0615840fdc2e9ce0605ba97aa50f62b9d56173` plus the three island files from `4e4d2c906efcc3ad629aaf01ece095a7fb55db23`.
- Native `ba8ca5cab5db41c1da5a667a869930090ed8da57`, tree `73143ac596a1883073987b950e98b67c2a9cd398`, exactly equal to R.
- Selected exact git archive: 3,769 component/support files, no overlays, no fixture configuration. All 3,060 tracked frontend/shared/build-script files still matched R after sync and build.
- `npm ci --no-audit --no-fund` on the exact lockfile, `npm run build:mobile`, Capacitor iOS sync, then ONE `xcodebuild build` Debug with automatic development provisioning updates. Every stage had its own `check_go(ios-build)` = true. All four stages exit0. Command Panel freeze 9813/9813.
- Xcode26.3 / iOS26.2 SDK. Ordinary `com.rorasocial.app`, version1.0.0(1), iPhone family only. Deep/strict signature validation passed; Sign in with Apple and Declared Age Range entitlements present. No distribution/upload/record creation.
- Effective WebView host `app.rorasocial.com`; bundled site origin `https://rorasocial.com`, API `https://api.rorasocial.com`. Local app origin remains `capacitor://app.rorasocial.com`.
- Privacy manifest unchanged, 15 aggregate collected types including PhoneNumber; camera/microphone and Photos usage descriptions present. Legal bindings357; activationAllowed=false.

Artifact: `.b6-builds/platform-sweep-release227-1813399e/Rora-1813399e.app.zip`

SHA256 `e81b6257cb3ee85f55a855f8459c56e2b3a9e69f927df6dc8eb74308964a2243`.
App binary SHA256 `820807bcc93702ee02c6251ed52227c8f16cde4872d559274f0f096c7da5cbca`.
App.debug.dylib SHA256 `c5347db81e51d75adaa5ac464e71fd327763086575edca1025abd87c0c0c06a2`.

Receipt URI: `receipt://imac/1813399ec330a78223034c69073ac228effcea32/com.rorasocial.app`.

## Preservation and install — installed evidence (I)

Fresh native screenshot showed an idle, unlocked Rora Main Feed before building and again immediately before installing: no dialog, keyboard, call screen or other foreground app. WDA became ready normally; no UI Automation toggle, passcode, consent or Apple ID interaction was needed.

Fresh account28 `/me`200 reads at 22:24:29.152Z and 22:27:55.740Z established 20 saved journal rows: 14 drafts, 6 actions, 0 mutations. This supersedes the historical 14-row release2.2.6 snapshot. The working and durable journals match SHA256 `41c0b5c55fb85ea5b579a5f67ee468072b716adb35b3c8eb63669549ffeb3317`.

The install helper compared every complete row, both journals and push-state hashes before invoking devicectl. `check_go(ios-install)` returned true immediately before the ONE install. devicectl returned success for the normal in-place upgrade. No uninstall, data clear, logout, account switch, settings/network change or draft/action clear occurred.

Rora was launched once after the installer returned to the Home Screen. After-launch account28 `/me`200 at 22:28:44.003Z and final read22:29:14.907Z retained all20 exact rows, both journal hashes and push-state hashes. Focus BODY, zero dialogs, visible Main Feed. The app remained foreground at22:29:40.607Z, PID7349; no crash observed during this launch check. Screenshot independently shows the loaded Main Feed. No navigation tap was needed.

The installed entry changed from `index-1VzmKINv.js` (prior R2.2.6) to `index-BbznL8xi.js`. All five local index-referenced assets (HTML, app JS, vendor JS, CSS and font CSS) hash-match the signed artifact. Version numbers are reused, so the entry hashes and devicectl receipt establish this install's identity. Full signed asset inventory is in signed-build.json; no whole-device asset inventory is claimed.

WDA runner and both USB forward processes were stopped. Rora was left at Main Feed. Raw owner screenshots and full journal metadata stay private; committed receipts contain only hashes, counts and required account/build state.

## Limits and remaining work

Implemented and independently reviewed source carries from #2215, #2260, #2269, #2277 and #2289 at their scopes. Installed/launch-observed is now established for this exact R. Owner acceptance and behavior of calls, media permissions, audio/video, vibration, close buttons, Feed and Forward are unverified here. No social action, call, upload, post, message or phone test occurred; social-ledger delta zero.

No product code, Main UI, production, environment, deployment, migration, email or store state was changed this turn. MAIN UI TOUCHED: none authored; installed previously approved release changes. No new finding. Existing backlogs and owner portal actions remain with their owners, including 775,495,PS-FEAT-CALL-PUSH and the separately reported held/deletion items. These do not block this install receipt.

Five inherited untracked paths were preserved. The managed branch contains only this turn's own reports and sanitized evidence. Vercel git deployment guards remain disabled; documentation commit uses [skip ci].

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md) for native screen inspection, app launch, exclusive device access and automation shutdown. Journal/asset reads are labeled JavaScript inspection, not touch or feature proof.

Evidence: [release227-1813399e](evidence/release227-1813399e/README.md).
Context: [context.md](context.md).
