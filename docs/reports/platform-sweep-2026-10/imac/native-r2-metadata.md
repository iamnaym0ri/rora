# Phase 3 native metadata: iPhone scope, privacy and Apple sign-in

PLATFORM-SWEEP revision 2, `imac-fix`, execution `imac-mvtu1hxr-0edvm`.
Authorized by owner fix-plan #1146, message
`c712203f-6675-49eb-982e-263a3f04224d`, and Part 4. Base is
`d093fd9f8a28faf7b696fd75aeba4947238a5a80` on `ios/platform-sweep`.
The remote base was fetched and matched before editing. Phase 1 cross-check
#1142 carries; no audit restart. The five inherited untracked entries remain.

## Implemented and reviewable

| Finding | Change | Proposed state and limits |
|---|---|---|
| PS-STORE-IOS-700 | Both App and RoraNotificationService target family 1 in Debug and Release. Removed the unused iPad orientation declaration. Existing iPhone portrait behavior remains. | **fixed-unverified**: source and unsigned archive prove the scope; independent review and final signed release/ASC validation remain. |
| PS-PRIV-IOS-701 | Added EmailsOrTextMessages, Contacts, CustomerSupport and OtherDiagnosticData, each linked, non-tracking, app functionality. Contacts means Rora's social graph, not address-book access. | **fixed-unverified**: the demonstrated omissions are corrected in source and the built aggregate; final combined processors/purposes and store forms need reconciliation. |
| PS-STORE-IOS-703 / R-016 | Added `com.apple.developer.applesignin = [Default]` to the app's entitlements and enabled its Xcode capability. | **open P0, partially implemented**: native capability only. O-15, shared-client visibility, signed provisioning, real login and deletion/token-revocation proof remain. |
| PS-AGE-API-031, item 16-4 | Added [release-age-checklist.md](release-age-checklist.md), with owner/coordinator receipts, platform differences and mock/sandbox cases. | Checklist prepared; no store notice or age-policy implementation claimed. |

The four native files above are the entire product diff. No Swift, web asset,
shared client, backend, dependency or notification-extension entitlement changed.
`SceneDelegate.swift` and the B4/B5 outer-scroll hold are byte-identical. Existing
associated domains, push entitlement and Keychain groups compare equal after
removing the new Apple key. No provider flag or environment value was changed.

The current native `TrialAuthPlugin` already accepts the Apple OAuth start path
and uses ASWebAuthenticationSession. The server owns its state/nonce, token
exchange and revocation service. This patch does not replace that established
flow with a second token exchange or claim that adding an entitlement enables
the provider. Apple documents the `Default` entitlement value and capability
setup in [Sign in with Apple Entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.applesignin).

The collection mapping carries the source and installed evidence in
[privacy-storage-audit.md](privacy-storage-audit.md). All nine previous categories
and their purposes are unchanged; the four additions resolve the specific
demonstrated omissions. The types are Apple's
[documented collection categories](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacycollecteddatatypes/nsprivacycollecteddatatype).
No new API use or required-reason entry is introduced. Search retention, call
provider retention and any newly added error tracker must be reconciled against
the final combined source; the current declarations are not certification of
future server changes or of App Store Connect answers.

## Verification

`check_go(ios-build)` allowed the local build. An isolated snapshot under this
managed worktree contains the exact 39 tracked native files, the prior audited
152 web assets and config, and the same Capacitor dependencies. No frontend
build or sync was run. Source hashes are in
[build-inputs.json](evidence/native-r2/build-inputs.json).

Xcode **26.3 (17C529)** / **iPhoneOS SDK 26.2**, Release `xcodebuild archive`:
**exit 0, ARCHIVE SUCCEEDED**, no reported compiler warnings/errors. Explicit
`CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO` applies only to this local
verification command. Project signing settings are unchanged. This avoids a
provider/provisioning change ahead of O-15; the artifact is not installable or
an App Store distribution artifact. No signing, validation, upload or device
pass is implied by compilation.

[archive-verification.json](evidence/native-r2/archive-verification.json) proves:

- Built App and embedded extension both have `UIDeviceFamily=[1]`; all four
  source configurations agree. No iPad orientation key in the built app.
- The app's built privacy manifest equals the edited source byte for byte.
  Three bundled manifests aggregate **13 categories**, including all four
  additions; the prior aggregate contained nine.
- All **152/152** web resources equal the previously audited ccee4b3f archive.
  The preserved archive host is `app.rorasocial.com`; this is a metadata
  verification build, not a proposal to change the release origin.
- App executable SHA256:
  `46a6ebefc7506416cd5cb6fb3832c8d2da6b8fbdfb1c2a3d5000ef1337286cfa`.
- Extension executable SHA256:
  `08dedd6d852d21632ef6c751cffda2513f8357f33a524135e0319a3d0f5e7ef8`.

All four plist/project files pass `plutil -lint`. The focused comparisons in
[source-verification.json](evidence/native-r2/source-verification.json) also
prove unchanged prior entitlements, collection entries and required reasons.
No edited file appears in `release.json.sourceBindings`, so the exact binding
refresh set is empty. `activationAllowed=false` and all three Vercel deployment
guards remain. No unrelated suites were rerun for metadata changes.

## Next native increment and integration dependencies

**16-1 / 031:** the installed SDK exposes `AgeRangeService.requestAgeRange`,
sharing/declined results, optional bounds, declaration provenance and parental
control flags; 26.2 also exposes eligibility. Interface paths/hashes are in the
source receipt. The bridge is **not implemented** in this source. Server and
Android should settle the common payload and authenticated launch/sign-up
submission first: preserve nullable bounds, declined versus unavailable versus
error, provenance and platform capability. None of those unknown states may
silently become an adult signal. Lowest-age enforcement, revocation and state
restrictions belong on the server. A client report alone is not cryptographic
attestation. Native implementation follows that consumable contract, with mock
or sandbox signals only and no real minor accounts.

**903:** quiet-hours implementation is also outstanding. Coordinate the IANA
device timezone field and refresh behavior with server/Android. Enforce the
policy before APNs dispatch; a notification extension is not the authoritative
minor-policy boundary. Calendar windows and unknown-timezone policy need the
server/coordinator contract. No local push suppressor or new notification
storage was added in this metadata patch.

**O-15 / 703:** owner enables Apple provider/App ID configuration. A later
signed build must prove the profile and app include the entitlement. Use the
owner-created O-16 account, signed in by the owner on the authorized isolated
browser/emulator, for destructive deletion and provider revocation evidence;
never delete or switch accounts 28/30 on the phones. Server proof must establish
actual token revocation, not just absence of an identity row. iPhone parity
must respect session preservation and the available sign-in test path.

**Round 3:** owner creates the App Store Connect record. Then build the exact
reviewed combined release with normal signing and run Validate App only.
Never create a record, accept an automatic creation offer, or upload. The local
unsigned archive does not close this requirement.

## Register, evidence and preservation

The owner's Part 4 triage is now reflected in the iMac register: 702 accepted
platform trust; 705/706/707/708/718 deferred unless final smoke reproduces them.
707 still gets the server's one read-only log correlation. These state changes
are **owner decisions**, not new technical passes. 704 is approved for Android's
Main round; 717 remains open for the safe discard/recovery and residue fix.
18 records remain: 3 P0 / 8 P1 / 7 P2; 3 open, 8 fixed-unverified, 5 deferred,
1 accepted-risk and 1 duplicate. 703 remains the open iMac P0.

C: source and local unsigned archive evidence. I/P2: no new installed or
both-phone proof. D: no database, migration, live production or disposable-DB
action. O: owner #1146 triage followed; no owner acceptance of this source.
No phone was accessed, no WDA process started, and no preservation read is
claimed this turn. The prior account28/ccee4b3f/ZIP527312c1 receipt carries.
SWEEP-SOCIAL delta is zero; 717's draft and upload residue remain untouched.
MAIN UI TOUCHED: none. Skills used: none.

Full context: [context.md](context.md). Prior L1 review #1103 on exact
`656d99b1` carries by source identity; no new server-source was included in the
validated inputs of this fix turn. Round 1 release/proof now happens first per
Part 4, superseding the earlier Phase 1 instruction to wait for the final release.

Local archive:
`/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-native-r2/Rora-native-r2.xcarchive`.
Local raw build log (no service credentials):
`/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-native-r2/archive.log`.
