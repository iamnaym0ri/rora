# MAIN-B5 round 4 — connection modal

Task `android-start`, execution `android-mvgu1rzp-ln2t0`, 2026-10-20.
Owner kickoff #547 (`5c14cbd6-fe9a-4f70-b310-3d1fbfdcab0b`);
standing phone terms #548. No owner acceptance is claimed.

## Baseline and scope

Fetched origin, fast-forward merged exact `648d22c10ccc2b8fc73959def4f2a0720d1ddb83`
into `android/main-batch5` and pushed before editing. All five application
trees equal R `1805fe28588588fc8b744c73ba0c0ca0f8d701da`, including the entire
backend. [Tree proof](round4-evidence/baseline-trees.json) also covers native
trees, Vercel configuration, association files and private portal distribution.
Root `vercel.json` is absent in both commits; the actual configuration is
`rora-frontend/vercel.json`.

Pre-existing untracked `output/` and `rora-frontend/.playwright-cli/` were
preserved. All historical index/ledger sections are retained. Round 3's
exact-R3 iPhone receipt #544 and reconciliation #546 remain authoritative over
older round-3 ledger cells.

## Implementation

- **B5-4.01.1:** every variant uses `#000000` and a 1px `#FFFFFF` border.
  The dimmed backdrop, layout, dimensions, radius and 180ms fade remain.
- **B5-4.01.2:** all three 52px icons use local `#D83A7B`; uncertain uses
  only lucide Wi-Fi. Offline keeps Wi-Fi-off; service keeps the x-eyes face.
- **B5-4.01.3:** white titles/buttons, neutral `#CCCCCC` body, black buttons,
  white borders, neutral `#1F1F1F` pressed state and pink focus ring.
  Pattern: `main/main.css` `.main-shared-verse-dialog .main-shared-verse-close`
  has the existing black-sheet white border/white text and white-tinted
  pressed state. The service buttons keep their own sizes, radii and order.
  Unrelated `.rora-service-access` rules are outside the modal and unchanged.
- **B5-4.02.1–.2:** removed the resume button, its CSS and reopen-only focus
  state/import. Close/Escape/outside/interruption retain the existing exit,
  inert ownership, focus return and scroll-lock cleanup. Dismissal changes only
  notice presentation. The same incident stays dismissed; scoped recovery or
  route change allows a later incident. The `online` health check stays.
- **B5-4.02.3:** updated the store's old reopen assertion to check complete
  scoped recovery instead, and added close/no-replay/page-reset coverage.
  Added a real-host browser fixture covering all variants, focus and tab
  trapping, Close/Escape/outside, successor sheet/keyboard interruptions,
  repeated failures, recovery/page changes and read-only retry/online.

Production implementation changes are confined to `ServiceNoticeHost.jsx`
and `serviceNotice.css`. `SERVICE_COPY`, the store implementation and its
Verse-lane importers remain byte-identical to R. No backend, SQL, native,
admin-portal or deployment change.

## Verification

- Node service/store/presentation/terminal-response suite: **23/23 pass**.
- Chromium + desktop WebKit real-host browser suite: **16/16 pass**.
  WebKit's normal Tab movement is used to establish keyboard focus-visible
  before testing its ring; programmatic trap wrapping alone need not do that.
- Client `npm run build`: passed, including command-panel precheck and bundle
  guard (69 text assets, zero forbidden findings).
- Legal checker: only the four inherited readiness issues; no binding mismatch.
  `activationAllowed=false` remains. Neither affected production file is bound.
- Build gate: `client-build-check` was rejected as the wrong action name for
  this task; no build ran under it. The permitted `android-build` gate passed.
- Normal mobile build passed (67 text assets, zero forbidden findings).
  [Web fixture-absence proof](round4-evidence/web-fixture-absence.json) and
  [mobile fixture-absence proof](round4-evidence/mobile-fixture-absence.json)
  scan every HTML/JS/CSS/JSON artifact, with file hashes. Both normal bundles
  exclude the dev marker, synthetic path, fixture labels and entry name.

## Development-only fixture

The separate `tests/fixtures/service-notice-mobile.vite.mjs` config adds
controls through the build's HTML entry, without a hook in production code.
The controls drive the real notice store at a synthetic path and make **no
request**, create no durable action/draft, and never change the network.
Normal website/mobile build entries do not import the fixture. Release
absence is checked by the supplied artifact scanner.

The [fixture instructions](../../../../rora-frontend/tests/fixtures/service-notice-README.md)
give the iMac the identical build procedure for its physical check. A fixture
build is development evidence only; final phone delivery must use combined R4.

## Physical Android development evidence — B5-4.P.1

**Installed source `c64ac0cb004486732a3029a01db05e5ee43b8b9c`, once in place.**
The candidate publication adds only reports/evidence after this source commit.
[Machine receipt](round4-evidence/receipt.json), [build proof](round4-evidence/build-verify.json),
[verification script](round4-evidence/verify-evidence.mjs).

| Artifact | Value |
|---|---|
| APK SHA256 | `31afa827799d00e08ec7b40579e9e7199431ef63864cbd6096767a3c18c9f8ff` |
| Package/version | `com.rorasocial.app`, `1.0.0`, build 2 |
| Signer SHA256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` — unchanged |
| Loaded entry | `/assets/index-CZuOZkxw.js` |
| Bundled assets | 160/160 match sync; 158/158 distribution files match APK |
| Installed artifact | Pulled `base.apk` equals the built APK byte-for-byte |
| Previous installed APK | `8ca3c6ad…` exactly matches R3's receipt #543 |
| API | `https://api.rorasocial.com`, unchanged and reachable |

The first Gradle attempt used the inherited Java 25 and could not locate
toolchain 21. After a fresh build GO, the existing local JDK
`C:\Users\Joshua\AppData\Local\Programs\rora-toolchain\jdk-21.0.12.1+1`
passed **277 tasks (27 executed, 250 up-to-date)**. SDK/JDK/profile variables
were process-local; no tracked environment/native file changed. Android sync
and the fixture bundle's private-data-plane guard passed.

Fresh connected/unlocked/idle checks and matching Library screenshots preceded
`check_go(android-install)`. One `adb install -r` succeeded. Cold launch used
the app's normal Profile landing. Native fixture-button taps drove the real
host on that screen; native **Close** was tapped separately for each variant.
Each target was freshly re-read and located; no coordinates were reused.
No unexpected tap, real action, keyboard text, API outage, network-setting
change, uninstall, storage clearing, logout or account switch occurred.

Pixel samples are from native **1080×2340 PNGs**, at device coordinates:

| Variant | Background `#000000` | Border `#FFFFFF` | Icon `#D83A7B` |
|---|---|---|---|
| Can't reach Rora | (90,970) | (540,773) | (536,874), 2473 exact pink icon pixels |
| You're offline | (90,970) | (540,773) | (477,856), 3203 exact pink icon pixels |
| Rora is temporarily unavailable | (90,933) | (540,736) | (538,825), 1817 exact pink icon pixels |

All three icon boxes measure 52×52 CSS pixels, with one SVG. The white authored
1px border snaps to two physical rows at this device's DPR 2.8125 (WebView
computed width `0.711111px`); the source and DPR-1 browser tests confirm 1px.
The longer service title wraps naturally without clipping.

For **each** variant the post-Close screenshot shows the same underlying
Profile screen, with no bottom resume box. The corresponding DOM receipt has
**zero `.rora-service-layer`, zero `.rora-service-resume`, zero inert elements**,
the original empty html/body overflow and touch-action values, and focus
returned to the exact fixture trigger. No request was retried or resolved by
Close. Browser evidence separately covers Escape, outside tap, successor
sheet/keyboard interruptions, repeated failure suppression, recovery/page
changes and quiet online checks. **Those interruption simulations are not
physical iPhone or keyboard-gesture certification.**

| Preservation snapshot (UTC) | Account | Drafts | Pending actions |
|---|---:|---:|---:|
| 15:28:48 before build | 30 | 12 | 0 |
| 15:37:07 immediately before install | 30 | 12 | 0 |
| 15:37:46 after install | 30 | 12 | 0 |
| 15:40:28 after observations | 30 | 12 | 0 |

All draft rows and the whole journal hash are identical:
`6bbde2451c2b1331d836924376edffbb232cd3219054f8eb0af253db227e022a`.
Original session and push-cookie hashes match in all four snapshots; ordinary
CSRF rotation changes the aggregate cookie hash. No TTL expiry occurred.

Fixture controls were removed with their native **Hide fixtures** button,
then the app was returned to Library, keyboard closed. Final DOM has no
fixture, notice, inert background or lock; device lock released and no debug
forward remains. The authorized dev APK stays installed; its fixture controls
can reappear on a fresh launch until combined R4 replaces it.

Private PNGs/APKs/logs remain at `C:\rw\main-b4\output\main-b5-round4`; hashes,
coordinates and read-only DOM/native-tap receipts are committed. The evidence
verifier passes all pixel, focus/cleanup, preservation and artifact assertions.

## Remaining delivery

Independent iMac review/physical evidence, server assembly, website-only
release under the owner's grant, deploy verification and both exact-R4
install receipts are pending. Round 3's intermittent iPhone timeout cause,
owner natural recheck, incident #531, O1, inherited legal issues and carried
round-2 checks remain exactly as qualified in `final-report-round3.md`.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. No Verse branch/worktree used.

C:\rw\main-b4\docs\reports\main-batch5\android\round4-connection-modal.md
C:\rw\main-b4\docs\reports\main-batch5\android\round4-evidence
