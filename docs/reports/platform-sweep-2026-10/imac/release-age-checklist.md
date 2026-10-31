# Release checklist: age signals and significant changes

PLATFORM-SWEEP r2, Part 4 items 16-1 through 16-4, 16-15/16-16; canonical
PS-AGE-API-031, with 405/901/902/903. Prepared by iMac for server release
assembly, Android and the coordinator. This is a required release record, not
a completed store notice, legal conclusion or implementation receipt.

## Toolchain and first-release decision — 29 October 2026

The coordinator's standing directive records the owner's host constraint:
macOS Sequoia **15.7.9**, which the owner cannot update. The local read agrees.
Rora stays on **Xcode 26.3 / iOS SDK 26.2**. Xcode 26.4 requires a newer host
and is not a permitted implementation dependency here. Do not install a new
toolchain or write calls requiring SDK 26.4 on this Mac.

For this batch, the coordinator's decision is that the **first store release
needs no significant-change notice because no existing app version exists**.
Record the first-version disposition in the final proposal; do not hold that
initial submission for a significant-update API or invent a notice receipt.
This does not waive age-signal, minor-mode, revocation, legal advance-notice,
store-form or other release requirements.

For later releases affecting age rating, terms/privacy or core behavior,
route significant-change notice work to a **newer supported toolchain**, through
Xcode Cloud or a Tahoe Mac. The owner/coordinator chooses and records that
route before the change ships. The older PermissionKit API is not an alternate
implementation task on this Mac under this decision. Remaining notice and
consent checklist rows below apply when such a later update is in scope.

## Before a later release changes terms, privacy, age rating or core behavior

- [ ] Coordinator identifies the exact release commit, affected behavior,
  noticed text/version and effective date. Owner records whether each change
  is significant under the applicable rules. Recheck the state list from
  current primary sources (16-16); no state list is inferred from old findings.
- [ ] Server/Android/iMac bind the common store-signal contract and fixture
  results to that commit. Under-16 refusal, 16–17 mode, lower conflicting age,
  declined/unavailable/error, unknown bounds, revocation, gated state and old
  OS cases must have explicit outcomes. Unknown is not automatic adulthood.
- [ ] Coordinator records which platform notice/consent mechanism applies,
  its supported OS/SDK, effective date, and receipt. A store age rating is not
  an account-age proof or consent receipt.
- [ ] Owner performs any console/provider actions. Agents do not create store
  records, configure production variables, notify real parents or upload builds
  without the relevant owner authorization.
- [ ] Server enforces unresolved consent/revocation restrictions. Client and
  native code display/transport the result without overriding that authority.
  An accepted update must be bound to the version the user/guardian approved.

## Apple implementation and receipt

The local Xcode 26.3 / iOS 26.2 SDK has DeclaredAgeRange's 26.0 request API,
26.2 eligibility and declaration methods, parental-control flags, and
PermissionKit's `SignificantAppUpdateTopic`. Its interface does **not** expose
`requiredRegulatoryFeatures` or `showSignificantUpdateAcknowledgement`.
The current online guidance describes those as 26.4 additions. Therefore do
not copy newer sample calls into this SDK or claim they were tested here.
[Apple age assurance Q&A](https://developer.apple.com/support/age-assurance/).

- [ ] For a later significant update, coordinator routes the implementation
  to a newer supported toolchain, Xcode Cloud or a Tahoe Mac. Its executor
  records the supported API, entitlement, signed profile and receipt. This
  iMac does not implement SDK 26.4 calls. No toolchain was installed.
- [ ] Verify the availability path for iOS 15–25, 26.0/26.1 and 26.2+ using
  mocks/sandbox. Request the necessary age gates for the 16/18 policy, preserve
  declined and unavailable separately, and submit at sign-up and each launch.
- [ ] On that later-update route, implement and test the significant-update request and its
  pending/declined/approved behavior. A checklist entry or generic push does
  not substitute for the system permission/acknowledgement flow.
- [ ] Server records the App Store server-notification configuration and
  verifies `RESCIND_CONSENT` handling with authorized sandbox/fixtures. Apple
  sign-in token revocation and parental consent revocation are separate paths.
- [ ] Owner/coordinator records the actual platform receipt and affected
  later release/version; until then that later notice is unverified. The
  first release uses the decision above. Consent-revocation proof (16-3)
  remains required for the initial age-signal implementation.

## Google coordination

Play's significant-change notice is separate from uploading an app release.
Owner records the notice on the Play Console Age signals page, with description
and effective date; Android/server must honor the returned approval status and
approved change date. Test pending, declined and approved outcomes against the
specific release. [Google's significant-change workflow](https://developer.android.com/google/play/age-signals/notify-significant-changes).

- [ ] Android records its native Age Signals version and sandbox/mock results.
- [ ] Owner records Play's notice/effective-date receipt after app registration.
- [ ] Server/Android record restriction behavior while consent is unresolved
  or revoked; store upload success does not satisfy this check.

## Final combined release

- [ ] Coordinator compares shipped behavior against the noticed terms/privacy;
  any slipped behavior is reconciled before those texts become effective.
- [ ] Server records timezone-based quiet-hours boundaries and failure cases;
  both native clients report the agreed device-local timezone. Mock/sandbox
  only for minor mode; never create a real minor account.
- [ ] O-15 Apple provider setup and signed entitlement proof complete; O-16
  deletion/revocation on the isolated owner-signed-in test account. Never
  deletion, logout or account switch on the owner phones.
- [ ] Owner creates store records in Round 3, sets exactly the approved 12
  countries and supplies O-18 reviewer account. Review notes explain country
  gating. iMac validates the final signed archive without creating/uploading.
- [ ] Legal activation remains false until all release requirements and the
  owner's activation gate are met. No source review implies owner acceptance.

Read alongside [native-r2-metadata.md](native-r2-metadata.md) and the server's
final release proposal. Unchecked rows remain outstanding when applicable;
the first-release notice disposition above is explicit, not a claimed execution.
