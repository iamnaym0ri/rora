# Phase 8 handoff — external validation, signing and submission

September 23, 2026. Phase 7 construction is on
`track-b/p7-distribution-preparation`. The
[implementation report](../reports/mobile-construction-phase-07.md) records
exact provenance and verification. **This handoff is not authorization to run
Phase 8, merge, deploy, migrate production, enroll accounts, activate
providers, distribute a beta or publish an app.**

Phase 8 is **test — fix — retest**. It is not a ceremony that confirms current
source is already correct. A phone test that fails is a repair assignment with
a named owner, not a note in a register.

## 1. Starting point

| | |
| --- | --- |
| Branch | `track-b/p7-distribution-preparation` |
| Worktree | `/home/iamnaym0ri/projects/rora-p7-distribution-preparation` |
| Base (complete Phase 6 tip) | `242b412d3986ea47620728a8f251367d673abc7f` |
| Opening fix — fair push recovery | `8f8493aa` |
| Release preparation and store controls | `b0ba1d13` |
| Documentation | the commit that carries this file |
| Final complete SHA | stated in Phase 7's closing message; a commit cannot contain its own hash |

Read first: [release manifest](phase7-release-manifest.md) for what to apply and
in what order, [store readiness](phase7-store-readiness.md) for what each store
requires and which decisions are still open, [data and
disclosures](phase7-data-and-disclosures.md) for the forms, [listing and
review](phase7-listing-and-review.md) for the listing and reviewer plan,
[recovery contract](phase7-recovery-contract.md) for what push recovery does and
does not promise, and the single [deferred register](deferred-evidence.md) for
everything still owed. **Do not start a competing register.**

## 2. Setup order

Each step has a reason to be where it is. Reordering them produces a failure
that looks like something else.

1. **Owner decisions first.** App id, display name, version and build, launch
   regions, developer account type, and the choices in
   [store readiness](phase7-store-readiness.md) §3. Everything downstream binds
   these values into artifacts and registrations that are awkward to change
   afterwards, and a Play organization account needs a D-U-N-S number with its
   own lead time.
2. **Enrollment.** Apple Developer Program and Google Play Console. Record the
   Play account's creation date — the closed-testing rule depends on it.
3. **Migrations, then code.** Apply the three Track B files in order, then run
   `preflight:mobile` against the intended release database and require
   `phase7-recovery-v1`. The third file's concurrent index must not be wrapped
   in a transaction. Take a verified backup with a tested restore first.
4. **Shared review.** The `inbox_events` index and the account-deletion manifest
   entries need the schema owner. The Apple token migration needs both
   strategies. Neither has happened.
5. **Providers.** APNs key, Firebase project, `google-services.json`, FCM
   service account, following
   [phase5-push-configuration](phase5-push-configuration.md) §6 in order.
   Nothing sends before its step 6.
6. **Signing.** Generate an RSA 2048+ upload key valid past 2033-10-22, kept
   out of Git. Export the four `RORA_ANDROID_*` variables and set
   `RORA_REQUIRE_SIGNING=1` so an unsigned artifact becomes a build failure.
   Collect **all three** Play App Signing fingerprints.
7. **Associations.** Run `associations.mjs` with the real team id, the three
   fingerprints and the real host; serve the two files; sign the entitlement.
   App Links cannot verify before this.
8. **Workers.** Schedule the dispatcher and the daily receipt cleanup, and keep
   the protected-data verifier keys available across the thirty-day receipt
   window.
9. **Then build, install, and start testing.**

## 3. Compilation and signing

| Task | Expected result | Owner |
| --- | --- | --- |
| iOS: resolve SPM, compile on Xcode 26+ with the iOS 26 SDK | Builds. **iOS has never been compiled** — source and plist syntax are all that has been checked. Expect real errors on the first attempt and treat them as repair work | Release builder |
| iOS: archive and read the aggregated privacy report | It names every required-reason API the compiled dependencies use. Phase 7 declared only `FileTimestamp`/`C617.1`, on the evidence of the shipped plugin sources. **If the report names another category, add it with the reason that matches the actual call — never paste an approved code to clear a warning** | Release builder |
| iOS: verify the Capacitor pod's privacy manifest and signature | Capacitor and Cordova are on Apple's mandatory list | Release builder |
| Android: `mobile:release` with signing configured | A signed AAB. Confirm `verifyArtifact.mjs` reports `signed`, that the applied identity matches the profile, and that all four native libraries stay 16 KB-aligned | Release builder |
| Android: upload to the internal track | Play's App Bundle Explorer confirms 16 KB compliance independently | Release lead |

## 4. The test matrix

Everything below is unverified on hardware. Each row states what "passed" means,
because "tested notifications" is not a result.

### Accounts, deletion and providers

| Scenario | Passes when | Owner |
| --- | --- | --- |
| Sign-up with a birthday under 16 | Refused, in the browser and in the app, and the session-scoped hold behaves as documented | Astra |
| OAuth sign-up, all live providers | Birthday screening survives the provider round trip; a mismatched birthday hash is refused with `eligibility_changed` | Auth owner + Astra |
| Sign in with Apple, after the migration and registration | Appears only when the server says ready; linking, first sign-in with a private relay address, and an existing account all work | Auth owner |
| Delete a password account | Reauth required; content hidden; owned Verses closed; other sessions ended; push detached; Restore works inside 30 days; signing in does **not** cancel | Astra |
| Delete a provider-only account | The emailed-code path is offered instead of a password, and works | Astra |
| Apple revocation on deletion | A real linked account's token is revoked at purge; an unreachable provider **retries and erases nothing** | Auth owner |
| Purge completion end to end | The account is actually erased, and the published timeline is one the manual review step can meet. See store readiness D-1 | Account-lifecycle owner |
| Web deletion request | `/delete-account` loads signed out on the production domain; the email route reaches a monitored inbox; nobody is sent back to reinstall the app | Release lead |

### Notifications, on two devices

| Scenario | Passes when | Owner |
| --- | --- | --- |
| Permission | Prompted only from the Settings control, never at launch; denial recovers through the OS settings screen | Astra |
| Registration and rotation | Initial attach; rotation after reinstall and after an OS restore; a second device on one account both receive | Astra |
| **Account A → B on one device** | A's queued notification never reaches B. This is the one that matters most | Astra |
| Offline logout | Airplane mode, sign out elsewhere, reconnect: nothing arrives after the bounded interval | Astra |
| Delivery states | Foreground, background and terminated receipt on both platforms; force-quit recorded as OS behaviour, not as a delivery guarantee | Astra |
| Tap replay | A duplicate tap across cold and warm start navigates exactly once; a tap while signed out survives login and 2FA; a tap for an expired, moderated or deleted notification shows one truthful state | Astra |
| Lock screen | The text carries no name, Verse or content. Confirm by looking at it | Astra |
| Provider failures | Against real providers: an unregistered token retires exactly one row; a rotated token survives a verdict about its predecessor; throttling honours `Retry-After`; a deliberately wrong key retires **nothing**; an ambiguous timeout leaves `outcome_uncertain` and collapses on retry. Phase 5 checked all of these against a fake transport only | Astra + push owner |
| **Fair recovery under real load** | Kill the dispatcher mid-batch during a burst and confirm the holes close within the documented window; confirm `exhausted` appears when the budget is genuinely exceeded and not otherwise. The Phase 7 proof is 260 synthetic rows against a fake provider | Astra + push owner |
| Android notification icon | `ic_stat_rora` reads as a recognisable silhouette in a real status bar at several densities and in dark mode. The existing evidence is an ASCII preview | Astra |

### Media, calls, links and lifecycle

| Scenario | Passes when | Owner |
| --- | --- | --- |
| Private images and video in both WebViews | Credentialed CORS, correct type and length, 200/206/416/HEAD/If-Range, seek forward and back, bounded memory over a realistic duration | Astra + media owner |
| Revocation mid-playback | New byte requests deny before streaming; already-decoded bytes are not falsely promised revocable | Astra |
| Camera, pickers, export and share | Grant, deny, permanently deny, open Settings and return; limited photo access where the OS offers it; cancel and complete an OS share; the app-owned temp namespace clears after a restart | Astra |
| Cold and warm links | Post, Verse, profile, invite and preview links route once; malformed and API-host links refused; login, signup and 2FA preserve the destination; opening an invite never joins | Astra + domain owner |
| Process death while editing | Restore only the right account and target, with meaningful text, reply and caret; missing files require reselection; a corrupt or full store gives a notice and keeps the live draft | Astra |
| Uncertain send | Commit while losing the response, restart, and reconcile the original identity without a duplicate. Stop-waiting must never claim a rollback | Astra |
| Foreground calls | Deny or delay permission; leave, switch account or background before connection; all tracks stop, an obsolete completion cannot reopen a room, and foreground needs an explicit rejoin | Astra |
| Accessibility and keyboard | Every composer above the OS keyboard, safe areas, one-layer back, edge gestures, modal focus, VoiceOver and TalkBack, 125–150% text and reduced motion | Astra; visual fixes to Fable |
| Performance | Launch and resume, long feeds, memory, keyboard interaction — on devices. Bundle sizes and fake-SSE timings establish nothing about a phone | Astra + release lead |

### Store-facing controls, on the real app

| Scenario | Passes when | Owner |
| --- | --- | --- |
| Report a post, a comment and a reply | The new actions appear for content the viewer did not write, the modal files against the right subject, and a repeat shows "already reported" rather than an error | Astra |
| Report a person, block, restrict | All three reachable from profile and DMs; a block severs both directions | Astra |
| Child safety reason | Escalates immediately rather than waiting on a threshold, and the operational side of that escalation actually exists | Moderation owner |
| `/child-safety` and `/delete-account` | Load on the production domain, signed out, on a phone | Release lead |

## 5. Beta and submission

Nothing here may start before the owner decisions and enrollment.

- **TestFlight.** Internal testing first; external testing needs Beta App
  Review. No tester is recruited by Phase 7.
- **Play closed testing.** 12 testers opted in **continuously** for 14 days for
  a personal account created after 2023-11-13, then up to 7 days' review of the
  production-access application. A tester who opts out and back in restarts
  their 14 days. **This sets the earliest possible submission date, and no date
  should be quoted that ignores it.**
- **Feedback is repair work.** A beta finding is fixed and retested, not filed.

Submission itself requires: the age-rating questionnaire including the
social-media questions that became required this month; the App Privacy and
Data safety forms from
[data and disclosures](phase7-data-and-disclosures.md); the child safety
certification with a named contact; the five URL fields; screenshots from the
real app; and the account holder's own attestations. **Phase 7 authorises none
of it.**

## 6. What Phase 8 must not do

- Do not weaken a gate to get a green result. `checkLegalRelease` reporting its
  four known activation issues is correct; `source_mismatch` is not.
- Do not use `--mode legal-preview` to get a build through. It bypasses the
  legal artifact check entirely.
- Do not create an auth bypass, a reviewer-only mode, or a post-review content
  switch. All three are grounds for removal.
- Do not paste an approved required-reason code to clear an Xcode warning.
- Do not register one signing fingerprint and assume the rest follow.
- Do not describe an asynchronous deletion timeline the manual review step
  cannot meet.
