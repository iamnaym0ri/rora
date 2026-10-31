# ios-review of 2f5ea072 (iMac ios-source #1438)

**Verdict: review-pass.** Delta from my last pass, `6e4f6c57` (commit `0d0bee57`: PS-PRIV-IOS-701, with 700 and 703-native carried).

Server review, PLATFORM-SWEEP revision 3, task `server-review-ios`, exec `server-mvvrg1yz-go9e0`.

- **Source:** `2f5ea072a27f21cf2c1786af13b683bcd01112d2` (`ios/platform-sweep`), fetched from origin. The native product commits in the delta are `2d7e8fe0` (the Declared Age Range bridge, ios-source #1403, which I hadn't reviewed) and `fa7b653b` (the Settings scroll hold). The rest is iMac documentation and evidence.
- **Native delta:** 8 files, all under `rora-frontend/ios`; nothing else in `rora-frontend` changed. No `rora-frontend/ios` path is in `shared/legal/release.json` `sourceBindings`; `activationAllowed=false`.
- **Criteria:** MASVS v2.1.0 (PLATFORM-1/2, PRIVACY-1/3/4, CODE-4); the Apple privacy manifest and entitlements, pinned 28 Oct 2026; contract `age-signal-2026-10-29.2`.
- **Proof labels:** source (both repositories); fixture (the iMac's fixture output run through the server's real schema here); the iMac's signed build and install evidence is attributed to the iMac. rora-Server has no Xcode, and nothing was built or installed here.

## 1. The Declared Age Range bridge (PS-AGE-API-031 / 16-1, iOS native; `2d7e8fe0`)

| Check | Result |
|---|---|
| Entitlement and capability | `App.entitlements` gains only `com.apple.developer.declared-age-range = true`; every other key is byte-equal. `project.pbxproj` adds the two source files to the App target only, plus `SystemCapabilities com.apple.DeclaredAgeRange enabled`. Minimal. **Pass.** |
| Request | `AgeRangeService.shared.requestAgeRange(ageGates: 16, 18, in: presenter)`, exactly the contract's `nativeGuidance.ios` (thresholds 16 and 18, so ranges map to under 16, 16-17 and 18+). `isEligibleForAgeFeatures` is deliberately not used as availability. |
| Status mapping | `declinedSharing` → `declined`; `AgeRangeService.Error.notAvailable` and iOS < 26 → `unavailable`; any other error or an unknown answer → `error` (the provider error is never exposed); `sharing(range)` → `shared` with the bounds. This matches the guidance. |
| Provenance | `selfDeclared` and `guardianDeclared` map directly; every `…Checked` declaration (iOS 26.2) → `verified`; anything else → `unknown`. |
| Consent | `consentStatus: "unknown"` on every shared answer. Sharing is never read as consent or revocation. That is correct: under the contract, a client report can only restrict, never lift, and Apple revocation facts stay UNKNOWN (O-15, server side). |
| What crosses the bridge (MASVS-PRIVACY-1) | platform, source, status, observedAt, the bounds/provenance/consent (shared only) and the app version (≤ 40 characters). No birthday, Apple account identifier or provider error; nothing cached or logged. Invalid bounds (out of 0..130, or lower above upper) become `error` with no band. |
| Who may call it (MASVS-PLATFORM-1/2) | `trustedDocument`: the WebView's current URL must have the bundled origin's scheme, host and port, with no user or password. It is checked before the request **and again** before resolving, so a navigation during the sheet gets `UNTRUSTED_DOCUMENT` / `PRESENTATION_CHANGED`. Other guards: one read at a time; a visible, foreground-active, unobstructed presenter. The fixture refuses `https://`, a look-alike host, another port, user-info and nil. |
| **Server acceptance (fixture, run here)** | The iMac's fixture output (`evidence/native-r3-age/signals.json` @2f5ea072, 14 signals) was parsed by the REAL `storeAgeSignalSchema` (strict) and `bandFromSignal` from `backend-logic/roraArch/contracts/storeAgeSignal.js`. **All 14 are accepted:** `[nil,15]` → under_16, `[16,17]` → 16_17, `[18,nil]` → adult, shared with no bounds → no band; declined, unavailable and error carry no band; the invalid ranges arrive as `error` with no band. The `…Z` timestamps pass `datetime({ offset: true })`. Script and output: `evidence/ios-review-2f5ea072/`. The iMac's copy of the contract is byte-equal to mine (sha256 `d30b8188…`). |
| Privacy manifest | Unchanged in this delta. The store age range is the same data type as the birthday already declared (`OtherDataTypes`: linked, not tracking, AppFunctionality: minor protections), so no new type is needed. **Pass.** P3 note: its comment says "Date of birth" only and could also name the store age range at the next native change. Not required. |
| Required-reason APIs, Info.plist | No new required-reason API; DeclaredAgeRange needs no usage string; no URL scheme, ATS or keychain change. |

## 2. Settings keyboard scroll hold (`fa7b653b`)

- **The change:** `RoraMainScrollPolicy.holdsOuterOrigin` also holds the outer WKWebView origin on the phone for exactly `/settings`, with a query or fragment allowed, on the bundled origin only. iPad is unchanged. It extends the B4/B5 hold in `SceneDelegate.swift` and doesn't replace it.
- **Fixtures:**
  - `/settings`, `?section=parentLink` and `#account` hold;
  - `/settings/extra`, `/settings-other`, `/verse-settings`, `https://`, another host and another port don't;
  - iPad doesn't hold for any of them.
- **Security:** a presentation-only policy with no data, authority or privacy effect. **Pass.**
- **Not in scope here:** whether it fixes the iPhone keyboard occlusion is the iMac's physical finding PS-UX-IOS-719 (partial; the rest is a shared-client correction for android).

## 3. Carried from the earlier passes

- PS-STORE-IOS-700 (iPhone only) carries, and so does 703-native (the Sign in with Apple entitlement).
- PS-PRIV-IOS-701 carries: the manifest is unchanged since `6e4f6c57`.
- `aps-environment development` remains as before; the release archive sets production signing (the archive step, unchanged).

## 4. Not claimed

- No build or install by this role. The iMac's signed Debug build and the in-place install of client `3eef61b3` plus native `fa7b653b` are their evidence.
- The real Apple sheet answers on device, and Apple revocation (O-15), are outside this source review.
- SWEEP-SOCIAL delta 0. No production read.

Skills used: none (direct source review, node against the server's schema).

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/ios-review-2f5ea072.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/ios-review-2f5ea072/validate-ios-signals.mjs
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/ios-review-2f5ea072/ios-signals-on-server-schema.json
