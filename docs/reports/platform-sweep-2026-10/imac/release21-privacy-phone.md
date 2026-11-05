# Release 2.1 — TAKE IT DOWN phone privacy declaration

The optional TAKE IT DOWN contact phone is now declared as
`NSPrivacyCollectedDataTypePhoneNumber`: linked to the user, tracking false,
App Functionality. This is the only native delta from reviewed source
`2f5ea072a27f21cf2c1786af13b683bcd01112d2` (server pass #1442).
Both Apple entitlements are byte-identical to that source.

PLATFORM-SWEEP r3 / `imac-fix-release` / `imac-mvx03a59-464rq`.
Input: release-findings #1592, `b08e382e-f798-4b88-ac76-60f2a10aee23`, bound to
release R `85b10e22ccc7936024b58d116487b95e304f324a`.
Coordinator scope: one native P3 correction, compile only; no install or archive.
Branch base: `7fd454423f256934676e959228a0d557dc22b1b7` on `ios/platform-sweep`.
Criterion: Apple privacy-manifest / App Privacy consistency, pinned 2026-10-28;
existing finding PS-PRIV-IOS-701, supplemental P3 from #1582/#1592.

## Source evidence (C)

All references below were read from the exact fetched R:

- `rora-frontend/src/pages/TakedownRequest.jsx:85-86` exposes safe contact email
  and an optional `type="tel"` phone input, 3–40 characters.
- `rora-frontend/src/pages/legal/takedownSubmission.js:15` includes
  `contactPhone` only when a nonblank trimmed value is supplied; `noticePayload`
  is submitted to `/rora/main/legal/takedown-requests`.
- `docs/reports/platform-sweep-2026-10/server/store-forms.md:124-143` explicitly
  maps Phone Number to linked, no tracking, App Functionality and identifies the
  missing native declaration. That server-owned document is not edited here.

Added one 13-line dictionary/comment next to EmailAddress in
`rora-frontend/ios/App/App/PrivacyInfo.xcprivacy`. A semantic comparison proves:
exactly one PhoneNumber entry; all its non-type fields equal EmailAddress; removing
that one new entry restores the previous parsed plist exactly. Collection types
increase from 14 to 15. No other category, reason, tracking or purpose changes.

All 42 tracked native files were compared to both reviewed native2f5ea072 and R;
those two inputs have identical native trees. Only the manifest differs in this
candidate. `App.entitlements`, the Xcode project, native Swift and notification
extension are unchanged. `com.apple.developer.applesignin=[Default]` and
`com.apple.developer.declared-age-range=true` remain present.
The changed path has no legal source binding; `shared/legal/release.json` stays
unchanged and activationAllowed remains false. All three Vercel deploy guards
remain false. No request/response contract changes.

## Verification (C / local compile)

`plutil -lint` passes for the privacy manifest and App.entitlements;
`git diff --check` passes. No implementation-mirroring test suite was added.
The focused semantic assertions and build packaging check are in the evidence.

Build gate: `check_go("ios-build")` returned go=true for this execution.
Toolchain: Xcode 26.3 (17C529), iPhoneOS SDK 26.2.
The generic iOS Debug compile uses `CODE_SIGNING_ALLOWED=NO`, so it neither
refreshes provisioning nor produces a new signed-install receipt:

```sh
xcodebuild -project source/rora-frontend/ios/App/App.xcodeproj \
  -scheme App -configuration Debug -sdk iphoneos \
  -destination 'generic/platform=iOS' -derivedDataPath DerivedData \
  -disableAutomaticPackageResolution -onlyUsePackageVersionsFromResolvedFile \
  CODE_SIGNING_ALLOWED=NO build
```

Build directory: `.b6-builds/platform-sweep-release21-privacy-phone/`, inside the
managed worktree. Native inputs are a byte-exact snapshot of the candidate.
Generated web resources and installed dependencies are reused from the previous
exact-R build (lock SHA256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`);
there is no frontend rebuild, dependency update or release-artifact claim.

**BUILD SUCCEEDED**, exit0. The packaged app manifest is byte-identical to the
source; three bundled manifests aggregate 15 collected types. App device family
remains `[1]`. All42 build-snapshot native hashes match current source. No errors.
The only warning is skipped AppIntents metadata extraction because there is no
AppIntents.framework dependency (both app and extension). No signing or physical
behavior is inferred from this unsigned compile.

## Hashes

| File | SHA256 |
| --- | --- |
| Previous PrivacyInfo.xcprivacy | `8b790f3e4b9c4f99bde30454719d8c13349b89c1d15e695c5bf9678d939da910` |
| New PrivacyInfo.xcprivacy | `2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee` |
| Unchanged App.entitlements | `d2595ba5ab74852003cde8a6ef49a89429f6e588aef2e8e45169d15137e47ced` |

Full native input hashes and exact diff:
`evidence/release21-privacy-phone/source-verification.json` and `native.diff`.
Build/artifact hashes: `evidence/release21-privacy-phone/build-verification.json`.

## State and limits

Implemented: #1592's native P3 / supplemental PS-PRIV-IOS-701 contact-phone
mapping. Proposed state for this new facet: fixed-unverified pending independent
review and incorporation into a subsequent combined/store build. The existing
release-2 installed701 evidence (#1588/#1591) carries for unchanged categories;
it does not prove the new entry was installed. Local701 remains fixed-unverified;
canonical register reconciliation belongs to server/coordinator.
PS-4.04 remains in_progress with this manifest prerequisite implemented.

Independently reviewed: native2f5ea072/#1442 carried except this new dictionary.
Installed and observed: no new phone action. Account28's last state/build remains
as recorded in release2-iphone-receipt.md and #1588; not freshly inspected today.
Owner accepted: no claim. App Store validation/registration remains separate.

Remaining: server reviews this narrow native delta and folds it into release2.1;
server updates store-forms.md's missing-entry note when incorporated. Migration21
review awaits the assigned server-source task; no backend or migration reviewed
or edited in this turn. F1/F2/062 and Apple-column application remain server work.
Nothing blocks delivery of this native source; later release/store gates remain.

P2/I/D: no new physical, interaction or database proof. O: coordinator scope only,
not acceptance. Prior evidence is carried, not rerun. No social actions, email,
phone access, install, archive, upload, Apple record change, production access,
SQL, environment change, deploy or legal activation. Five inherited untracked
entries are preserved; only owned native/report/evidence paths are committed.

MAIN UI TOUCHED: none.
SKILLS USED: none; source inspection, plist tools and Xcode compile only.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release21-privacy-phone.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release21-privacy-phone/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
