# Revision 3 iOS age bridge and encoded-transform readiness

Execution `imac-mvvkwtic-sy2bb`, task `imac-fix`, owner request #1396
`3703e304-8591-4fcf-b57b-484bf3be0a35`. Native/documentation base:
`04c83c9f1f8f59eb9690312f0680050c0adb8b7c`, branch `ios/platform-sweep`.
The source is the commit containing this report. This is `ios-work` progress,
not an install, store validation, independent review or release approval.

## Outcome and register

| ID | Result | Proposed state and remaining proof |
| --- | --- | --- |
| PS-AGE-API-031 / 16-1 | Native `RoraAgeSignals.read()` bridge implemented against contract `age-signal-2026-10-29.2` | Native subset fixed-unverified; the whole item stays open pending signed integration, provider responses and combined-client physical proof |
| PS-AGE-API-910 / CS-5 | Same bridge supplies an Apple age range where available | Partial source contribution only; birthday-at-next-sign-in and lower-age enforcement remain server/client responsibilities |
| PS-PRIV-API-911 | SDK predicate identified and a feature-only probe prepared | Device results UNKNOWN: locked iPhone prevented both installed WKWebView and Safari evaluation; no support claim |
| PS-UX-IOS-704 / PS-FUNC-IOS-717 | No physical follow-up possible | Existing open states carry; no draft or failed action changed |
| PS-STORE-IOS-703 | No new work | O-15 remains needed; capability-only evidence carries |

Criteria remain the owner's Part 4 age-signal contract and Part 5 addendum
(30 October 2026), MASVS v2.1.0, and Apple criteria pinned to 28 October 2026.
No new canonical finding is created. No change to the local 18-finding states.

## Native implementation

`RoraAgeSignalsPlugin.swift` registers through the existing custom bridge in
`SceneDelegate.swift`. It requests age gates 16 and 18 using the iOS 26 API.
The existing shared-client adapter already calls plugin `RoraAgeSignals`,
method `read`, and consumes `{ signal }`; no shared-client edit was needed.

Only the trusted bundled origin may invoke the bridge. The request requires
an active foreground presenter with no other modal, refuses overlapping
requests, and rechecks the origin and active window before returning an age.
The native code does not report to the server, cache provider values, infer
an account identity or log an Apple response. Client generation checks and
server effective-age decisions remain in their existing owners' code.

`RoraAgeSignalPolicy.swift` emits the fixed iOS/provider names and timestamp.
Shared ranges retain nullable bounds and declaration provenance. Invalid
bounds produce `error` without an age. A declined choice, unavailable service
and other failure stay distinct and never carry a range. Consent is `unknown`:
sharing an age range or receiving parental-control flags does not establish
consent or revocation. No exact birthday or Apple account identifier crosses
this bridge.

The app entitlement enables Declared Age Range. Apple documents this as a
Boolean entitlement; the installed Xcode capability catalog also identifies
`DECLARED_AGE_RANGE` with that entitlement. This is source configuration only;
the actual signing/profile result is not established by an unsigned build.
[Apple entitlement documentation](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.declared-age-range).

`isEligibleForAgeFeatures` is deliberately not an availability gate: Apple
describes regulatory eligibility separately from requesting a range.
The implementation compiles against the installed 26.2 SDK and uses no 26.4
API. That SDK exposes `notAvailable` and `invalidRequest`; newer error cases
visible in current documentation take the generic error path without an age.
[Apple eligibility documentation](https://developer.apple.com/documentation/declaredagerange/agerangeservice/iseligibleforagefeatures),
[Apple error documentation](https://developer.apple.com/documentation/declaredagerange/agerangeservice/error).

## Contract and binding identity

- Fetched server `34f267ff11de3655d8f6127ab176d8b9cecf7bf2`; age contract SHA256
  `d30b8188a0e6313b0a70d61439cddd83b74a382c72b19f4047ff7a0838700341`.
  The age contract is unchanged from full server pass `eeb15315`. Reading it
  does not constitute a review of #1394 or its takedown correction.
- Fetched Android `be9a22ce02278fe30d3699209e8de74c2256f879`; copied its exact
  adapter and normalizer into the evidence directory for interoperability
  checks. No peer source was merged into this worktree.
- Changed native files do not intersect current legal source bindings.
  Required binding refresh set is empty; `activationAllowed=false` remains.
  All three Vercel deployment guards remain false.
- MAIN UI TOUCHED: none. The one bridge-registration line leaves the existing
  outer-scroll policy intact. No native dependency was added.

## Verification

| Proof | Result | Limit |
| --- | --- | --- |
| I: Swift fixture executable | 64 checks passed: origin refusal, nullable age bands, non-shared stripping, malformed bounds, provenance, timestamps and version limit | Synthetic values only; does not call Apple |
| I: exact Android normalizer | 14/14 emitted Swift signals normalize without change | Does not exercise network enforcement |
| C: property-list validation | Project and entitlements valid | Does not establish provisioning |
| C: unsigned Release archive | Xcode 26.3 (17C529), iOS SDK 26.2; archive succeeded, exit 0 | Not signed, installed, exported, uploaded or App Store validated |
| C: archived artifact inspection | 42 native source files equal worktree snapshot; 152 ordinary web assets equal prior audited ccee4b3f archive; all three privacy manifests unchanged; family `[1]` | The web assets are deliberately the existing build, not Android's pending candidate |
| C: old-OS compatibility | `DeclaredAgeRange.framework` is `LC_LOAD_WEAK_DYLIB`; deployment minimum remains iOS 15; API use guarded at iOS 26 | No physical old-OS run |
| P2: physical phone | Not obtained: Xcode refused WDA startup because iPhone was locked | No fresh preservation read or gesture performed |

`check_go(ios-build)` returned GO before the fixture compilation and again
before archive construction. The archive emitted only the existing-style
AppIntents metadata-extraction warnings for the app and extension, because
neither links AppIntents. No package install or dependency resolution change.

Archive:
`/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-native-r3-age/Rora-native-r3-age.xcarchive`

Executable SHA256:
`4692713e1c1b69356f8724c6de1ec98a27df85672f7b4002754121184ae5cc85`.
Build inputs and archive inspection are recorded in `build-inputs.json` and
`archive-verification.json` beside the other evidence. The full build log stays
in the ignored build directory; its hash is in the receipt.

## 911 feature detection and physical preservation

The cached `livekit-client` 2.17.2 predicate tests for `RTCRtpScriptTransform`
or sender `createEncodedStreams`. The prepared probe also records sender and
receiver transform properties, worker/stream availability, secure-context
state and browser identity. It creates no peer connection, media track, worker
or call and changes no settings. Constructor detection alone cannot prove a
future media flow. [Pinned LiveKit source](https://github.com/livekit/client-sdk-js/blob/v2.17.2/src/e2ee/utils.ts).

| Required surface | Observed result |
| --- | --- |
| Installed Rora WKWebView on iPhone | UNKNOWN — device locked; probe not executed |
| Current Safari on iPhone | UNKNOWN — device locked; Safari not opened |

The WDA startup refusal was “device is locked.” Only this task's failed
startup/status processes were terminated, then `iphone stop` completed.
Final status has no runner, WDA or 8100/9100 forwards. No shared daemon was
restarted. No touch, Web Inspector evaluation, account read, draft change,
install, social action, network change or accessibility change occurred.
SWEEP-SOCIAL ledger delta: zero; the existing ledger is unchanged.

Last known preservation remains the release-1 receipt, not a fresh observation:
account 28, app 1.0.0(1), original two drafts and three failed actions. The
717 draft still requires the ordinary client discard/recovery path; the
source-only archive cannot prove 704/717 on the installed older client.

## Next steps and limits

1. Owner: unlock the iPhone, leave Rora at Main Feed at a safe stopping point,
   and confirm done to the coordinator. If iOS asks to enable UI Automation,
   approve it on the phone. Do not send a passcode. This is an `ios-work`
   progress stop under directive #191; no repeated owner-input command or
   admin retry is requested.
2. On the next phone task, obtain fresh account/draft/failed-action/build
   preservation first; then run feature detection in each required browser
   context, without media. Record the actual browser/OS versions.
3. Signed age-bridge integration needs provisioning that contains the declared
   age entitlement, the reviewed combined client, and the allowed install
   gate. Verify plugin lookup, unavailable/declined handling and launch/sign-up
   consumption using mock or sandbox age signals, never real minor accounts.
4. 704/717 need the reviewed shared client on the phone. 703 remains dependent
   on O-15 and its separate O-16 disposable-account proof. Store record creation,
   archive distribution validation and submissions remain owner-gated.
5. The server-source review and client-parity review arrive as separate tasks.
   Carry accepted facets of #1392; do not treat fetched #1394 as reviewed here.

Skills used: `rora-iphone` (device startup, refusal evidence and cleanup).
No production read/write, migration, deployment, environment change or legal
activation occurred. No call encryption setting was enabled.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/native-r3-age-and-capabilities.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/native-r3-age/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
