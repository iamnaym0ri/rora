# MAIN-B5 round 4 — Android release receipt

Exact combined R4 `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3` was built with the
normal mobile configuration and installed **once in place** on Samsung A16
`R5GL54K932P`, 2026-10-20 at 16:38 UTC. Account 30, all 12 drafts, zero pending
actions, session, push identity and signing were preserved. No owner acceptance
is claimed. This is the Android receipt; the iPhone final receipt remains the
iMac's independent publication.

## Authority and exact source

- Task `android-release`, execution `android-mvgwg6ap-ywadf`.
- Combined-source #554 (`34ad290f-67e9-4293-9484-13900934a793`) binds R4.
- Deploy-verified #557 (`b5c3a667-a57f-498e-b9b9-60d49daef52d`) precedes this
  build/install. Both production hosts serve R4 from Vercel
  `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`; the API remains Railway `9df352ba` on R
  `1805fe28`, per the server's read-only receipt.
- Owner availability #548 (`dbe19963-f61a-4ca6-855d-934b952b27fa`) allows the
  in-place install after fresh connected/unlocked/idle checks. Both relay
  `android-build` and `android-install` gates returned GO.
- Fetched origin and fast-forwarded the existing `android/main-batch5` from
  reviewed candidate `a422d17433a2a1125c9aa6bf6b311393395c81fc` to **exact R4**.
  HEAD stayed R4 throughout build and install. Only receipt/ledger/index files
  were authored afterward. Existing untracked `output/` and
  `rora-frontend/.playwright-cli/` were preserved.
- All 13 supplied assembly/deployment artifact SHA256s match fetched Git
  objects. Frontend and protected application trees match the candidate.
  [Input proof](release-r4-55a42b25/inputs.json).
- A fresh API health GET confirms status `ok`, 14 workers healthy and deployed
  SHA `1805fe28588588fc8b744c73ba0c0ca0f8d701da`. An initial Python-default-UA
  request returned 403; a subsequent curl request with browser UA returned
  200 and the expected health body. No production change was made.

## Artifact and verification

| Field | Value |
|---|---|
| APK SHA256 | `4d2a1403f9b72abbb9f722fd0d8e20035f398ad5022a320efcc627b0e20ff3ab` |
| APK bytes | 26,585,345 |
| Signer SHA256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Package | `com.rorasocial.app` |
| Version | `1.0.0`, versionCode `2` |
| Replaced dev APK | `31afa827799d00e08ec7b40579e9e7199431ef63864cbd6096767a3c18c9f8ff` |
| Installed JS entry | `/assets/index-DZoqmAs1.js` |
| Receipt URI | `receipt://android/55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3/app-debug.apk` |

`npm run build:mobile`, Capacitor Android sync and Gradle
`assembleDebug --no-daemon` passed. Debug is the established signed delivery
artifact; the frontend uses the **normal release-channel mobile configuration**,
production API and site origins, with no fixture config. Private-plane scanning
passed with 67 text assets and zero findings. The five-marker fixture exclusion
check passed. Gradle completed 277 tasks, 27 executed.

The built APK's 160 packaged public assets equal the synced assets; all 158
`dist-mobile` files equal the packaged bytes. The installed `base.apk`, pulled
after the single successful `adb install -r`, has the exact same SHA256.
Read-only inspection of the running physical WebView fetched all 67 local
HTML/JS/CSS assets: every status was 200 and every hash matched the APK.

Packaged and loaded modal CSS has black dialog/buttons, 1px white borders, pink
icon/focus and no old purple-grey modal colours. The service-access selectors
are outside this modal and remain unchanged. No fixture markers, resume class
or warning class exist in packaged text assets. The installed DOM has **zero
fixture controls, notice layers, resume controls or inert nodes**; no body/html
overflow or touch lock remains. Viewport scale is 1.

Evidence:
[build and asset manifest](release-r4-55a42b25/build-verify.json),
[installed WebView inspection](release-r4-55a42b25/installed-inspection.json),
[machine receipt](release-r4-55a42b25/receipt.json).
`verify-build.py` and `verify-install.py` passed. They check recorded bytes and
preservation facts; no application mutation or network outage is simulated.

## Physical observation and preservation

Initial device state was unlocked idle Recents with Rora in the background.
Two native readiness screenshots 30 seconds apart were byte-identical. The
expected dev APK was freshly pulled and verified before replacement. No
different-lane build was present. The app was launched, and a fresh screen and
preservation snapshot were read again immediately before installation.

| UTC snapshot | Account | Drafts | Actions |
|---|---:|---:|---:|
| 16:31:58 before build | 30 | 12 | 0 |
| 16:37:45 immediately before install | 30 | 12 | 0 |
| 16:38:17 after install | 30 | 12 | 0 |
| 16:38:44 after observation | 30 | 12 | 0 |

All four whole journals and all row hashes are identical:
`6bbde2451c2b1331d836924376edffbb232cd3219054f8eb0af253db227e022a`.
No expiry occurred and no row was created or removed. `connect.sid`,
`rora_push_install`, and every `rora.push.*` local-storage value retain their
hashes. The CSRF cookie rotated normally; it is not the authenticated session.
Snapshots contain hashes and row identifiers, never draft text or credentials.

After launch, R4 displayed the owner's Profile, authenticated, with no fixture
controls or notice residue. No service failure occurred naturally and none was
induced. The all-three modal screenshots/pixels and native Close evidence carry
from Android dev `c64ac0cb0` and iPhone review #552, whose production frontend
tree equals R4. This does not claim a fresh modal display on the final release.

There were no screen-coordinate taps this turn: only authorized native launch
and Home, the in-place installation, screenshots and read-only inspection.
No sends, calls, joins, shares, likes, favourites, comments, reports or other
real social writes were exercised. No uninstall, data clear, logout, account
switch or network-setting change occurred. The production API URL stayed
reachable and unchanged. Final device state is Home, Rora backgrounded, keyboard
closed; the exclusive device lock is released and no debug forwards remain.

Native PNGs, APKs and full build logs remain private under
`C:\rw\main-b4\output\main-b5-release-55a42b25`; their hashes are in the receipt.
The postinstall PNG was visually inspected. The small existing 3/5 onboarding
progress circle is unrelated to service notices; the removed service resume
control is absent both from the bundle and DOM.

## Requirement disposition

| IDs | Result and limit |
|---|---|
| B5-4.01.1–.01.3 | Implemented by c64ac0cb0; exact candidate a422d174 independently passed #552. All three physical dev variants have exact black/white/pink pixels. Final Android R4 carries identical reviewed source and verified loaded CSS. |
| B5-4.02.1–.02.3 | Independent review passes. Native dev Close/outside, browser Escape/interruption/recovery/online checks carry. Final R4 has no resume/warning code, no fixture, layer, inert node or lock. No final-release outage was forced. |
| B5-4.P.1 | Physical dev evidence complete on both phones; Android final R4 fixture exclusion independently verified in APK and running WebView. |
| B5-4.R.1 | iMac #552 PASS on exact a422d174 before assembly, published at 948f0e5a. |
| B5-4.R.2/.R.3 | Server #554/#557 assembly and website-only deploy verification consumed; artifact hashes match. API remains on R. No deploy performed here. |
| B5-4.R.4 | Android exact R4 installed once in place; all12 drafts/0 actions preserved. iPhone final R4 receipt is separate and still to be reconciled. |
| B5-4.R.5/.R.6 | Preserved throughout this turn; no Verse-lane edits/contact. |
| B5-4.R.7 | Server final reconciliation/report remains, after both independent install receipts. |

The [iMac exact-candidate review](https://github.com/iamnaym0ri/rora/blob/948f0e5aa2710bc7faac09ae97aade7ce2fe6a77/docs/reports/main-batch5/ios/review-client-a422d174/report.md)
records all-three iPhone dev pixel/native Close proof and 30 drafts + 3 failed
actions preserved. Its macOS Tab-vs-Option-Tab harness portability note is
nonblocking: unmodified suite 13/16, report-only portable variant 16/16; no
candidate correction was requested. Phone focus interruption there is explicitly
diagnostic, not a real product-form test.

Round 3's natural owner recheck, intermittent iPhone timeout cause, incident
#531, O1/H1, inherited legal readiness issues and earlier qualified coverage
remain as stated in `final-report-round3.md`. No old ID was reopened. No new
Android release blocker was found. Server should reconcile this exact-R4
receipt with the iMac's and write `final-report-round4.md`; owner acceptance
remains separate.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. Only the B5 branch and expected B5 phone build were used.

C:\rw\main-b4\docs\reports\main-batch5\android\release-r4-55a42b25.md
C:\rw\main-b4\docs\reports\main-batch5\android\release-r4-55a42b25\receipt.json
C:\rw\main-b4\output\main-b5-release-55a42b25
