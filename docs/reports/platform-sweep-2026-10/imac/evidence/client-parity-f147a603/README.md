# Client parity checkpoint — f147a603

Source: f147a603bdddcc5e4b3a200181e975c6bc0e6abc, delta from65c5bb7a. Physical review pending. No fixture was installed on a phone.

- `inputs.json`: exact three relay artifact hashes.
- `source-identity.json`: extracted source and 356 legal bindings, exact 42-file native identity and lock hash.
- `focused.txt`: 55/55 independent Node tests. Run in the snapshot `rora-frontend` directory with Node22.23.3: `node --test tests/contracts/release223Client.test.mjs tests/contracts/release223HeldReads.test.mjs tests/contracts/aestheticPostDelete.test.mjs tests/contracts/composerStageRecovery.test.mjs`.
- `browser.json`, `release223-*.png`: source browser fixture executed independently in installed Playwright Chromium. All data synthetic; 14/14, zero external requests, zero runtime errors. Geometry parameters are simulated, not physical keyboard evidence.
- `ci.json`: three exact-head successful workflows, nine executed passes, two configured skips.
- `mobile-build.log`, `cap-sync.log`, `xcode-summary.txt`: ordinary mobile and signed development build results. Full private Xcode log stays in the local build directory.
- `signed-build.json`: strict signature, entitlements, privacy declarations, 154 packaged asset hashes and reusable ZIP identity. Built, not installed; not an App Store archive.
- `device-stop.json`: exact WDA timeout, missing preservation prerequisite and cleanup. No current device screen was observed and no passcode prompt is claimed.

Local artifact root: `/Users/josh/Projects/rora-main-b4/.b6-builds/parity223-f147a603/`. Reuse the verified app on the owner retry; do not run another build or the old release222 mutation/install scripts. Fresh preservation and an `ios-install` GO are mandatory before the single authorized installation.
