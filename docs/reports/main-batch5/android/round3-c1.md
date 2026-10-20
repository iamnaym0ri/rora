# MAIN-B5 round 3: C1 native Aesthetic font correction

Task `android-address-review`, execution `android-mvgip7t9-0a90p`, 2026-10-20.

**C1 is corrected in application source `6fb1e880878a3b41489d744f12c0eae6648affc8`.** This is a bounded candidate delta from reviewed `3c540600df9104274fc46bc254f0ef66b1ff18dc`; independent re-review is requested. The only production source changed is `rora-frontend/src/main/main.css`.

## Cause and correction

The iMac's [review #531](https://github.com/iamnaym0ri/rora/blob/c49ae8e4021ad9c5d50e021023bc4086063937d6/docs/reports/main-batch5/ios/review-client-3c540600/report.md) correctly identified a stale Main alias. Predefined Aesthetic supplies `nativeFontFamily: null`, so its names use Main's class fallback. `--verse-font-aesthetics` still held the legacy Edu family, while the actual Aesthetic runtime's `--av-display` uses `--rora-aesthetic-identity-font`, whose first family is Playwrite IS.

Main's alias now references that existing identity token. This fixes both `.verse-font-aesthetics` and `.main-aesthetic-verse-label`, including the existing card, comments, preview/info, inbox, share/DM and Look Into consumers, without duplicating a font stack or editing the native Verse runtime. Compiled instance overrides retain precedence. The preview's `✨ Aesthetic ✨` construction at `VersePreviewPage.jsx:317` is unchanged; other names remain undecorated.

Tech, Anime and Car were checked through the same actual card/detail/comments components. Tech retains IBM Plex Mono; Anime and Car retain Rora's Sora default. Their configs remain scaffold-only and define no separate native title token. No font or Verse-runtime change was needed for those three.

## Focused verification

- Fetched exact review publication `c49ae8e4021ad9c5d50e021023bc4086063937d6` from origin. Its report SHA256 `230d153436e9ef15e0177519ba31e12ef2dc3c4947fe1cda3e878af9adb7dc02` and manifest SHA256 `7966fc24dc7c5086c07230b60b55136ea96dde7a9d5360438b07f1aff32b2022` both match the validated input.
- Extended the existing cards fixture with a predefined-only mode using explicit null compiled fonts, plus the application's identity stylesheet and bundled font loader. All fixture API methods remain isolated. The browser route allows only local resources; no external request or fixture write occurred.
- **Before:** 12 Aesthetic-family assertions failed across Joined card, comments title, detail overlay and Library at 390/834/1440. Other predefined families and the custom Georgia override passed.
- **After: 67/67 assertions pass.** All four predefined families, exact ordered native Aesthetic fallback, null-override behavior, undecorated display names, loaded bundled faces and custom override are checked. The runner compares canonical family lists because CSSOM removes optional quotes around single-word names; an initial strict-string probe exposed that test-format distinction, not another font defect.
- Screenshot `output/playwright/r3-c1-fixed.png` was visually inspected at 390px. The Aesthetic title fits the fixed card; this is browser evidence, not native-phone evidence.
- Focused JSX lint: **zero errors, one existing fast-refresh fixture warning**. `git diff --check` passes.
- A relay `android-build` GO allowed the isolated Vite compilation. No release bundle, APK, sync or native install was needed for this single-token correction. Unchanged broad suites/builds carry from the candidate and independent review; they were not rerun.
- Own Playwright session and Vite process closed. Original untracked `output/` and `.playwright-cli/` content preserved.

[Before measurements](round3-c1-evidence/before.json), [after measurements](round3-c1-evidence/after.json), [repeatable browser check](round3-c1-evidence/browser-check.js), [verification summary](round3-c1-evidence/verification.json).

## Carried review and physical evidence

The server's exact `703aa118` is complete (#527) and independently passed (#528); complete iOS source `795bfbe4` remains integrated. The iMac reviewed `3c540600` with C1 as its only requested product correction: 48 Node tests and 454 isolated browser assertions passed. This does not constitute a pass on the corrected candidate.

The #531 iPhone development install has ZIP `b06142e1285e1e39b9b9b29ec87d5621d6ab1edad0ae9ff12cc1aed0516973bf`, original certificate and 160 matching assets. Its physical results carry only for unchanged paths:

| Scope | Carried iPhone observation |
| --- | --- |
| Cards | Joined, Library and Owned; 159 measurements, bottom rows and resting star; existing Aesthetic like scarlet. C1 prevents treating old Aesthetic typography as passed. |
| Keyboard | Comment, profile/post Share and generic support sheets stay anchored; field/Send rise; no content sent. |
| Open posts | Feed Reader with nested Share and independent child close; chat Showcase bare viewer/outside close. Saved Reader hit an API timeout and remains unverified on iPhone. |
| Gestures | DM edge/nonedge/short/long; profile, Settings root/subpage and preview checks. 226 native frames and 760 DM animation samples. No frame-time certification. |
| Outside guards | Dirty feedback retained; cleared feedback closes. Reader/Showcase outside close. Destructive phone guard encountered an inherited offscreen Block host and remains unverified; fixture guards pass. |
| Motion | Native star/Sent mutations were not exercised; fixture evidence only. |

**Preservation incident carried explicitly:** iMac #531 reports an unintended call join from reused coordinates, left at 10:00:05Z. Possible notification/history effects were not established or erased. All original 29 drafts + 3 failed actions remained unchanged, but one new empty DM draft was retained, leaving **30 drafts + 3 failed actions**. B5-3.R.5 is not certified for that iPhone turn. This is a disclosed execution incident, not a product finding to change in C1.

No phone was accessed this turn. Android's last source remains `361ef6920`, APK `66b1acc0…`, with the previous six-snapshot receipt preserving account 30/all 12 drafts. That is historical evidence, not a new preservation measurement. The new font correction has not been installed or physically observed on either phone.

Remaining: bounded C1 re-review and native font observation; iPhone Saved retry when the API is available; broader recipe/context and native star/Sent limits; inherited destructive-host observation; server assembly, owner release grant, deployment verification and same-R installations. The catalog/join backend remains an unreleased dependency. Round-2 owner checks remain unclaimed. No owner acceptance or production action is claimed.

## Coexistence

VERSE-LANE FILES TOUCHED: none. Existing `src/verses/identityFonts.css`, Aesthetic's `--av-display` and Tech/Anime/Car scaffold configs were read and reused without edits. The previous candidate's 18 declared territory changes remain unchanged.

VERSE-LANE CONTACT: none. Only B5 remote refs and the managed worktree were used; no Verse branch/worktree/session or phone access.
