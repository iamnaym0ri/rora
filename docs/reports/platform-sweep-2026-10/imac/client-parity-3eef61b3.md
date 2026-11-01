# Client parity checkpoint — 3eef61b3

PLATFORM-SWEEP r3, `imac-parity-client`, execution `imac-mvvmng77-ifif9`.
Causation `d92ced49-a535-4e8e-99e9-c582d899b751` (#1413).

**Physical parity is BLOCKED by two owner prerequisites:** the iPhone requires
its passcode, and the installed development provisioning profile lacks both
Declared Age Range and Sign in with Apple. No install or flow pass was attempted.
This checkpoint does not grant `client-parity` or clear the server's #1405
release blockers.

## Exact inputs and scope

- Client: `3eef61b3212a2a24bbebf739abd1d13b20a643ce`, fetched from
  `origin/android/platform-sweep`; delta from
  `7f1d6b11372b9754d3654a72270c2ae6a95df90b` (#1352).
- Native overlay: `2d7e8fe071bdf5f6afd8c60d158a1d6030a81107`, 42 exact native
  files, including the 031 age bridge. Documentation base:
  `29ca951baf41ee5e0664c68a56ca7ae9942012e7` on `ios/platform-sweep`.
- Review snapshot only, under `.b6-builds/platform-sweep-client-parity-3eef61b3/`;
  it is not a combined release commit. No peer product files changed in the
  managed worktree.
- All three validated artifact hashes match. 5,251 candidate blobs were
  extracted and checked against git objects. All 349 legal bindings match after
  the native overlay; `activationAllowed=false`.
- Exact frontend lock SHA-256:
  `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.
  A fresh `npm ci --no-audit --no-fund` installed 288 packages in the snapshot.
  Axios 1.21.0, follow-redirects 1.16.2, Capacitor core/iOS 8.5.2 match that lock.
  The backend prebuild checks use the existing cached backend dependencies;
  this is not a backend exact-lock verification.

The delta contains 57 frontend paths, including 40 under `src/`. It adds the
904 parent relationship, controls, data and time-limit screens and connects
014/904 restrictions to Main and Verse settings. Earlier accepted facets carry;
earlier physical gaps do not become passes. No CS-1 implementation is included
in this client input. Its backend/admin/shared trees are the Round 2 carry
`1bc24f8a`, whose 012 corrections remain under server review.

## Evidence and conclusions

**I — focused fixtures:** 83/83 Node tests pass on this exact client source.
They cover parent invitations and consent, durable operation recovery, atomic
controls receipts without a second write, uncertain deletion recovery, typed
deletion refusal, data export cleanup, opaque event cursors, setting limits,
cache invalidation and time-limit behavior. These are synthetic fixtures, not
real minor accounts or phone observations. See `focused-node.log`.

**C — source inspection:** checked the new parent screens and controllers,
Main/Verse settings reconciliation, inbox invalidation and time-limit overlay.
The screens expose explicit confirmations and request-status recovery. The
deletion controller retains uncertain requests instead of treating an absent
receipt as success; the export uses the existing native Filesystem/Share
plugins and removes its temporary copy. Restriction refresh preserves allowed
draft changes and leaves failed refreshes unsaveable. The time-limit screen
keeps settings and safety exits available. Physical focus, text size and touch
behavior remain unverified; source markup and CSS do not prove them.

**C — ordinary mobile build:** `check_go(ios-build)` returned GO before the
build steps. `npm run build:mobile` passes without bypasses: 17-file isolation,
18/18 operation checks, 9,813/9,813 freeze checks; the private-data-plane guard
reports zero findings across 69 text assets. The ordinary bundle has 152 files.
The font CSS is present in the final bundle despite Vite's build-time warning
caused by the mobile configuration copying public assets at closeBundle.
Capacitor sync succeeds with the six existing plugins. No fixture build or
production request was used. The parent's 327 Chromium assertions are author
evidence and were not repeated here.

**C — native build:** unsigned Debug compilation succeeds on Xcode 26.3
(17C529) / iOS SDK 26.2. Identity, iPhone-only family, the notification extension,
all 152 mobile assets plus two generated Cordova bridge files, and three privacy
manifests are verified. Only two AppIntents metadata warnings remain. See
`evidence/client-parity-3eef61b3/build-receipt.json` for hashes. The ordinary signed Debug build
exits 65 with these capability errors:

> Provisioning profile "iOS Team Provisioning Profile: com.rorasocial.app"
> doesn't include the Declared Age Range capability.

It also lacks Sign in with Apple and the corresponding
`com.apple.developer.applesignin` / `com.apple.developer.declared-age-range`
entitlements. The attempt did not allow provisioning updates. Required
entitlements were retained. An unsigned compile is only build evidence and
cannot be installed as the ordinary signed app or used as store validation.

**P2 — unavailable:** a fresh passive `devicectl ... info lockState` succeeds
and reports `passcodeRequired=true`, `unlockedSinceBoot=true`. WDA was not
started; no app screen, draft or installed asset was freshly inspected. No
`ios-install` action was requested because preservation prerequisites were not
met. Historical account 28 / ccee4b3f preservation remains historical only.

## Register and remaining proof

| Register item | Proposed state from this checkpoint |
|---|---|
| PS-AGE-API-904 / PS-SAFE-API-014 | Client fixture/build evidence added; physical parity still pending. No canonical closure. |
| PS-AGE-API-031 / PS-AGE-API-910 | Native source proof carries; current provisioning blocks a signed composition. Store responses remain unverified. |
| PS-STORE-IOS-703 | Open; O-15 setup and a development profile carrying SIWA are required. |
| PS-UX-IOS-704 / PS-FUNC-IOS-717 | Deletion-dialog Close and local draft follow-up remain open; no owner data touched. |
| PS-SAFE-API-012 | #1405 backend blockers retained. #1410 reports corrections on 92c79842, but that work is not this input and has not received the iMac verdict. |
| PS-3.11 | Remains in_progress: composition build checkpoint, no install or release verification. |

This checkpoint adds no finding ID and changes no finding state.

The phone retry must first take a new account/session/draft/failed-action/
pending-work/build preservation read. It must then use a signed composition
under fresh build/install gates and check the touched screens: parent links,
controls, data tools, time-limit/safety exits, Main/Verse settings restrictions,
safe areas, keyboard, edge Back, VoiceOver and largest standard text. Use mocks
or sandbox signals for all minor cases. The earlier 704/717 and broader Round 2
physical gaps remain; a fixture or desktop result cannot close them.

## Owner prerequisite and boundaries

Owner: complete the Apple capability setup for `com.rorasocial.app` and make
an updated development provisioning profile available containing Declared Age
Range and Sign in with Apple (O-15 for SIWA). Unlock the iPhone, leave Rora at
Main Feed at a safe stopping point, then run admin retry for
`imac imac-mvvmng77-ifif9`. Approve UI Automation on-device if prompted; never
send the passcode in text. No request to create an App Store record or upload.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
Its instruction is: "If the phone is locked or shows an OS passcode/trust
prompt, stop and request that one owner prerequisite." This also prevents the
fresh preservation required by the task. Owner-step blocking is appropriate
for this review task under directive #191; the previous ios-work unlock request
alone did not authorize bypassing the lock or provisioning.

MAIN UI TOUCHED: none by this iMac checkpoint. The reviewed Android delta
contains the owner-approved parent tools, time-limit screen and settings
restriction presentation. SWEEP-SOCIAL ledger delta: zero. No device setting,
account, network, production, environment, migration or store change. All three
Vercel deployment guards remain false; the five inherited untracked entries
remain untouched. No source defect is newly established by this checkpoint.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-3eef61b3.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-3eef61b3/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
