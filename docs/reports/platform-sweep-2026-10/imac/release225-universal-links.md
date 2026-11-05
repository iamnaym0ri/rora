# Release 2.2.5 — iOS Universal Link delta

PLATFORM-SWEEP r3, `imac-fix-continue`, execution
`imac-mw0cjwhp-wpdxx.a2`, 3 November 2026. Native source
`0a7ac8fc2c304bfcfe8022a7d4ca9e42eb043e30`, base
`3d0b831ae88d4200d1f9bc29a955cfab8be63169`.

## Outcome and retry reconciliation

W-06 has a reviewable native delta. The whole item remains **partially fixed**:
new PS-FUNC-IOS-741 P2 stays **open** until the companion web/client changes and
physical cold/warm checks pass. PS-3.11 remains in_progress. No other finding
has been closed. There is no owner-acceptance, installed or release claim.

The earlier retry really did publish informational #1861 at `3d0b831ae`.
It was correct under the then-current hold; it is not an owed source handoff.
The 3 November owner directive lifts that hold and authorizes the 2.2.5 package.
The remote branch matched the local start, both #1859 input hashes matched,
and all five inherited untracked entries were preserved. No earlier build,
install or social action was repeated.

## Implemented native changes (C)

1. `App.entitlements` adds the exact `applinks:www.rorasocial.com` domain,
   alongside the existing bare and `app.` domains. No wildcard domain is added.
2. `rora-build.sh` requires the same three domains in the **signed app**.
3. `SceneDelegate` arms Capacitor's cold-start delivery before making the
   window visible. Capacitor 8.5.2's `SceneDelegateProxy` waits for the first
   `capacitorViewDidAppear`; `CAPBridgeViewController.viewDidAppear` emits it.
   Registering first removes a possible lost-event ordering when appearance
   happens during window presentation. This is source-level ordering evidence,
   not a reproduced cold-launch phone failure.

Existing warm URL/user-activity forwarding stays with `SceneDelegateProxy`.
`AppPlugin` retains an `appUrlOpen` event until consumed; the existing shared
`nativeLinkOwner` owns deduplication, session restoration and target-ready
acknowledgement. No new native router, JavaScript injection, persistence,
dependency, URL logging or authority rule was introduced.

The entire bridge implementation below the scene delegate, including the
B4/B5 outer-scroll hold, keyboard insets, plugin registration and text sizing,
is byte-identical to the base. W-02/W-11 have no measured native correction yet.
No shared client, backend, contract or legal binding was edited. All three
Vercel deployment guards remain false; legal activation remains unchanged/false.

## Domain and signing evidence (I)

Passive public HTTPS GETs at 22:51:27 UTC, with redirects disabled:

| Host | Result | Consequence |
| --- | --- | --- |
| `rorasocial.com` | 200, JSON, correct app ID | Origin association file passes this read. |
| `app.rorasocial.com` | 200, same JSON and app ID | Origin association file passes this read. |
| `www.rorasocial.com` | 307 to the bare host | Direct association is missing; server/web companion required. |

Both successful AASA bodies have SHA-256
`ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2`.
They retain the `/s/*?rora_web=1` browser exclusion. These are origin reads,
not an Apple CDN-cache or device-association certificate.

Apple requires each claimed subdomain to serve its own association file without
redirection. See [Supporting associated domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains)
and [TN3155](https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links).

**Server AASA identity:** team/application prefix `9W8CN9V8NR`, bundle ID
`com.rorasocial.app`, exact `appIDs` entry `9W8CN9V8NR.com.rorasocial.app`.
Keep the current path list and browser escape; never claim the API host.

**Portal step:** the existing 31 October development profile already permits
Associated Domains (`*`), and the new app signs with all three exact domains.
No owner capability change or profile regeneration is required for this
development build. If a later profile lacks the capability, the exact owner
path is Apple Developer → Certificates, Identifiers & Profiles → Identifiers →
`com.rorasocial.app` (team `9W8CN9V8NR`) → Associated Domains → enable/save;
then refresh the development profile through the authorized Xcode automatic
signing build (`-allowProvisioningUpdates`). Do not create an App Store Connect
record or upload. Distribution-profile validation remains the store task.

## Checks and build (I/C)

- `check_go("ios-build")`: GO, with retry state and the absence of any previous
  attempt marker recorded. One new native build; zero installs.
- Xcode 26.3 (17C529), iOS SDK 26.2: `xcodebuild build` succeeded in a separate
  `.b6-builds/platform-sweep-225-w06/source` copy.
- Exact native tree: `258a28115a53d5d4943b8b97312be97325cf438f`.
  Shared source, exact-lock dependencies and public assets are copied unchanged
  from reviewed client `d90d4f0196a3e44322a6c674221ba878b47995a3`.
  This is a native build check, not the final 2.2.5 client candidate.
- Strict deep signature passes. Bundle `com.rorasocial.app`, Debug 1.0.0 (1),
  iPhone-only, three signed domains, Sign in with Apple and Declared Age Range
  retained, unchanged 15-type privacy manifest. All 154 public assets match
  the prior signed artifact exactly. No frontend rebuild or dependency install.
- Existing `urlPolicy`, `nativeLinkOwner` and `deviceIntegration` fixtures:
  **16/16 pass** on copied d90d4f01. They cover origin/route rejection, delayed
  launch delivery, duplicate callbacks, target acknowledgement and session
  changes. They do not establish UIKit timing or touch behavior.
- Plist syntax, build-script shell syntax and `git diff --check`: pass.

ZIP SHA-256:
`fedf60f7764e5ffaa47c89f82b3f0572a20e4cd5b7882847d376587b4f83bba8`.
It is a local development artifact; it was not installed, archived for the
App Store, distributed or uploaded. Exact binary and build-log hashes are in
`evidence/release225-w06/signed-build.json`.

## Phone readiness and remaining work (P2/I)

WDA started once. The fresh foreground was SpringBoard and the native capture
showed the Home Screen. Rora was not activated. Web Inspector returned no Rora
page. A separate read-only device inventory confirmed Rora 1.0.0 (1), but it
cannot distinguish release SHAs. Current account, drafts, pending work and
asset identity are therefore **unverified**, not inferred from the old receipt.
No touch, keyboard, network setting, account action or installation occurred.
WDA runner 5781 and forwards 5779/5780 were stopped; final status is empty.
The private Home Screen capture is not committed.

The last exact installed observation remains historical receipt #1847 on
R `77f4db665eb4de6f95fadad6780ce5315615ce01`. Its seven-row preservation and
732/740 passes carry without a new phone claim. SWEEP-SOCIAL ledger delta: **0**;
no new content or cleanup. Prior tests must not be replayed.

Required next work:

- Server: include a direct, no-redirect www AASA response in the authorized
  W-06 work/release proposal. The present bare/app responses already name the
  correct ID. No production change is authorized by this report.
- Android: add exact `https://www.rorasocial.com` support to the existing
  shared link-origin list, keeping its route/query validation and browser
  escape. Current `src/platform/native.js` omits it, so claiming the domain
  natively alone would open Rora without delivering its destination. Align
  any generated association metadata that is actually consumed; do not
  overwrite the native SIWA/Age Range entitlements with the older generator.
- Coordinator/owner: a safe phone stopping point, unlocked at Rora Main Feed,
  is needed before the physical work. No passcode or Apple ID is requested in
  text. After readiness, perform fresh account28/draft/pending-work preservation.
- iMac: W-02 keyboard overlay height; W-11 GIF search viewport; W-25/W-27
  Aesthetic edge Back staying inside the Verse; C-731 cold direct-focus deletion
  and Back preservation. Use only newly generated test content inside the
  SWEEP-SOCIAL fence and reverse it. No calls, Apple ID or consent taps.
- On Android's final fix source, do **one** combined iPhone parity pass,
  including W-06 cold/warm destination frame capture for bare/app/www and
  browser escape. Keep that distinct from later call UI review and release
  installation. No intermediate install was done by this turn.

Implemented: three native files. Independently reviewed: pending.
Installed/observed: pending for this delta. Owner accepted: not claimed.
Unverified dependencies block closing W-06, not publication of the native delta.

MAIN UI TOUCHED: none (native link delivery only).
Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md), read-only
readiness. Its foreground/preservation prerequisites account for the phone stop;
no new approval rule is inferred. No production write/deploy/environment change,
user email, store operation, real media or prohibited account action.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release225-universal-links.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release225-w06/
