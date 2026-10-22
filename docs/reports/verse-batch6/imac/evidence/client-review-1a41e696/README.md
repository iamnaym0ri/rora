# Final candidate delta evidence

Client `1a41e69613a1d44c3db769445d5ff09d554f3991`, compared with `43be6ef3c6d98ee10ac11123b3d631e0105ab8c1`. Native `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8`; review composition `b55c637f34361cdcfb3f6f3101cd379568d8f44e` on `ios/review-1a41e-combined`.

Read [the final report](../../client-review-1a41e696.md) for the verdict. **Requested corrections pass; only I6-F-AESTHETIC-01 remains acceptance-blocking.** Do not infer overall passage from the successful correction matrix.

- `source-verification.json`, `validated-artifacts.json`: exact delta, trees and input integrity. The 1,225 peer manifest entries include historical attempts; hashing is not a test pass.
- `android-independent.json`, `android-selected.json`: 146 independently recalculated checks from the peer's final 340 checks; selected original Android captures with source hashes.
- `native-verification.json`, `phone/F-*`: 184 checks, 80 native iPhone fixture images, 28 keyboard sequences, eight Main returns. Native touch with fresh screen, target and foreground checks; Inspector measures only. CSS 100/200% is not OS Dynamic Type.
- `review-board.html`, `board-manifest.json`: eight paired comparisons, all captures original. This is a comparison board, not simulated phone proof.
- `native-gate.json`, `phone/aesthetic-*`, `phone/legacy-*`: the two previously unproven ordinary-build native classes. Aesthetic keyboard mirror retains hidden navigation after dismissal. The apparent 9.5–10.156px field overlap from `visualViewport` was retired by native image inspection: the actual floating accessory begins below the complete fields. **Do not reopen I6-F-LEGACY-01 as a product defect.**
- `phone/preservation-receipt.json`, `phone/ordinary-installed-assets.json`, `phone/cleanup.json`: final ordinary build, all 152 assets, unchanged 19 drafts + three failed actions / 22 rows / journals / push, Main Feed, WDA stopped.
- `artifacts.json`, install receipts and `logs/`: source, signing, asset and build identities. Ordinary ZIP `cf623eead6dac24a2b6b9930458913e8ccb5b071e91439a2139f2046fbabaec8`; fixture ZIP `47abdb052308aa612d091ea3a417db4a8ca4c01d3e7c02ec7a47bc83e37f05cd`. Build/install gates were called before each action. This is a development review, not combined R or release delivery.
- Browser captures and `logs/browser.log`: 12 scoped independent WebKit cases. These never substitute for native touch evidence.

Live phone screenshots and raw preservation inputs stay outside Git at `/Users/josh/Projects/rora-main-b4/.b6-builds/unit-f-review-artifacts/private/`. Receipts retain hashes and exact paths for a fresh iMac reviewer. Public evidence contains fixture images, geometry, state shapes and hashes; no real draft text, credentials or live content screenshots. The whole real-origin journal is unchanged.

The native scripts are an execution record, not a batch to rerun. `review-live-aesthetic.py` stopped before tapping an unreachable Compose target; `finish-live-native.py` completed that unperformed check after a safe remount. No repeated confirmed matrix is needed. Failed fixture-preparation attempts and the safely stopped WDA foreground guard remain documented; none is counted as a product pass. Product code was never edited by iMac.

`evidence-manifest.json` hashes every other evidence file in this folder. Final staging audit compares these hashes with Git blobs, checks local report/board links and Python syntax. It does not rerun unchanged product tests.
