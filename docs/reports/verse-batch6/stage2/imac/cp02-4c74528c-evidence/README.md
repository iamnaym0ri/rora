# CP02 exact-client review evidence

Bound to client4c74528cf5d9b8c6e1ac0395f2f84d4ea7a89986, nativecb2b729eb9accb6c53013d38825948e0e31ae30f (equal native tree).

- `inputs.json`: four dispatch artifact hashes and native/source identity.
- `build-receipt.json`, `build-log-hashes.json`, build scripts: completed compositions, signatures, marker isolation; neither installed.
- `focused-tests.log`:58/58 client contract tests; no whole-suite assertion.
- `unknown-negative.json/png/mjs`: independent compiled-browser fixture reproduction of CP02-IOS-01. Requests are synthetic, memory-only. A new request after unknown/edit/revert violates the expected recovery boundary. This is a failure reproduction, not a passing regression test.
- `xctest-passcode-prerequisite.png`, `device-readiness.json`: real native system screen from read-only DVT capture, no app touch proof. No passcode entered or recorded.
- `source-integrity.json`: shared source equality and final automation cleanup.

Reproduce the browser negative from the repository root after the exact isolated fixture has been built to `.b6-builds/cp02-round-artifacts/fixture.app`. Run the committed `unknown-negative.mjs` with the iMac's pinned Node executable. It starts and closes its own127.0.0.1:4198 static server, blocks external requests, writes only synthetic evidence into the private artifact directory, and closes Chromium. It does not use the phone or real account. Do not run the build scripts without a fresh relay check_go.

Native touch/keyboard, fresh account preservation, Q13 observation, text scaling and ordinary installation remain pending owner XCTest authorization. These files do not establish round-parity or the design gate.
