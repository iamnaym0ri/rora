# App Store text check: `store-forms-2219y.md` against 2.2.19z (iMac, #2734)

Checked 24 Nov 2026 against `release/2.2.19z` = `9fb0619a4` (main `e4008d609`, phone entry `index-DhS6XUMK.js`).
Also checked: the live `GET /rora/main/legal/catalog` (24 Nov) and the 2.2.19z install on the iPhone 11 (receipt from
the iMac's #2723).

The forms file is **not edited**. Line numbers are those of `docs/store/store-forms-2219y.md` at `0abe3d642`. "Keep"
means the answer is still true for 2.2.19z.

## Corrections (exact)

| # | Where | Now | Change to | Why (2.2.19z evidence) |
|---|---|---|---|---|
| 1 | Header, l. 11–16; §7 l. 347 | basis `main 35235b601`, tag `release/2.2.19y` = `2491e30ba`, entry `index-DOIzq0Cz.js`; "Store builds … from `release/2.2.19y`" | basis `main e4008d609`, tag **`release/2.2.19z` = `9fb0619a4`**, phone freeze app `63fb9c101c15e6c2`, entry **`index-DhS6XUMK.js`**; "Store builds 2.2.19 (2219) from **`release/2.2.19z`**" | Server #2716. 2.2.19z.1 (`795bf2e6e`) is server-only, so the phone bytes are unchanged. Version and build stay 2.2.19 (2219): checked in the iPhone and Simulator builds' `Info.plist` |
| 2 | §4.1 table (l. 270–281): the new questions | missing | add 3 rows: **Social Media: Yes** (feeds with stars, comments and shares); **Shared Location: No** (no location permission or feature); **Dating and Relationships: No**. Under "Resulting rating": Apple will likely calculate **13+** (Social Media); choose **Override to Higher Age Rating → 16+** | Assessment F4: Social Media is required from Sep 2026, Shared Location and Dating from 16 Nov 2026 (Apple news). Still absent at `0abe3d642` |
| 3 | §4.1 l. 276, Parental controls | "Yes, Texas only: a linked parent's tools (p18)" | "Yes, Texas only: a linked parent's tools (p18), for Texas accounts aged 16–17 that existed before 23 Nov. New Texas sign-ups are 18+" | `signupRegions.json`: `gatedUsStates` MS, TN, TX, UT, LA; `parentLinkRegions` ["US-TX"], "Kept when TX became 18+ … existing 16-17 accounts … keep the tools" |
| 4 | §5 l. 299–301, demo account | "once its cleanup plan is approved and done" | "**done 24 Nov** (server #2731): display name Alex, generated picture and banner, 2 Aesthetic posts with generated pictures, 1 Verse (Aesthetic), Messages: 1 muted group, 0 unread notifications" | Server #2731. The Tech and Car joins were refused (both invite-only). The owner's choice is pending, so don't promise those Verses in the notes |
| 5 | §5 l. 319, review note "Creating a Verse" | "…is sent to Anthropic (Claude) to plan the Verse; the creator's "About AI setup" sheet explains this." | "…is sent to Anthropic to plan the Verse. **Before the first Assemble on an account, Rora asks once** ("Your Verse is built with AI"): it names Anthropic, says only the description is shared and Anthropic doesn't train on it, and links About AI setup. "Not now" sends nothing. The answer is kept per account, on any device." | `rora-frontend/src/pages/verseAssembly/aiSetupConsent.js:27-34` (copy), `:40` (`/rora/main/verse-create/ai-consent`). Owner #2677: name the company, not the product (5.1.2(i) asks who receives the data) |
| 6 | §8 l. 358, item 1 (5.1.2(i)) | OWNER QUESTION: "Assemble has no explicit consent step" | **Closed in 2.2.19z**: a one-time consent sheet before the first Assemble, per account (row 5) | Same as row 5 |
| 7 | §8 l. 359, item 2 (`/privacy` names no AI provider) | open | **Still open**, add the date. Live 24 Nov: `/privacy` = `privacy:2026-09-05` + 8 served notices (backups, Cloudflare check, deletion, PhotoDNA, picker GIFs ×2, release-2, safety checks). None names Anthropic. r18 (p8 names Anthropic) takes effect on 2 Dec only if the switch is armed; 2.2.19z shipped it unarmed (server #2716). Until then a reviewer finds Anthropic in the app's sheet but not in `/privacy` | Live catalog read, 24 Nov |
| 8 | §9 l. 392, full description | "…the description you write is sent to Anthropic's Claude." | "…Rora asks first, then sends the description you write to an AI tool from Anthropic." | Matches the in-app sheet's words and the owner's #2677 (no product name). Count: the description stays under 4000 |
| 9 | §7 l. 349, "iPhone only, no iPad set" + **phones only** | — | add: "App Store Connect → Pricing and Availability: untick **Apple silicon Mac** ('iPhone and iPad Apps on Apple Silicon Macs') and **Apple Vision Pro** availability. Both are on by default for iPhone apps. iPads can still install it in iPhone compatibility mode, and Apple may review on an iPad (2.4.1). Excluding iPads would need a native device-capability requirement, which is a phone change" | `Info.plist`: `UIDeviceFamily` [1], `UIRequiredDeviceCapabilities` [arm64] only. Owner #2671: phones only |
| 10 | Header "What changed" item 1, l. 37 | "There is still no explicit consent step" | "2.2.19z adds the one-time consent sheet (row 5)" | Same as row 5 |

## Checked and still true (no change)

- **§3.1 App Privacy:** keep all 15 types and answers. `PrivacyInfo.xcprivacy` at `e4008d609` is unchanged
  (sha256 `2d81a646…`, 15 types). The AI-setup answer the server keeps per account is a consent status, already
  under **Other Data**. The APNs environment kept per install is part of push registration (**Device ID**). Tracking
  No. Export compliance "exempt" (`ITSAppUsesNonExemptEncryption` false).
- **No backer:** the forms never mention a backer badge or a code. 2.2.19z removed the Backer Badge section, Hide
  ads and the badge on profiles (verified on the iPhone 11, 24 Nov), so "No ads and no purchases" (§5, §9) and
  3.1.1 hold.
- **The 5 states 18+:** §4.1 l. 280, the §5 review note (l. 315) and §9 "Good to know" all list Mississippi,
  Tennessee, Texas, Utah and Louisiana. This matches `gatedUsStates`.
- **§5:** "Calls ring only while Rora is open" (`UIBackgroundModes` = [audio] only, no VoIP or PushKit). The sign-in
  options "email, Google, Discord and Sign in with Apple" match the Log in screen on the 2.2.19z Simulator build.
  Account deletion is under Settings → **Account Lifecycle** → Delete account. Optional, more exact than
  "Settings → Delete account" (l. 323).
- **§9:** subtitle, promotional text and keywords: keep. The "A call keeps going if you switch to another app"
  caveat (A6 still unconfirmed) stays as written.
- **Owner items not touched by 2.2.19z:** the 703 Sign in with Apple proof (§3.1), A6 background audio (§3.3), and the
  second reviewer account versus the call recording (§5). The APNs key is sandbox-only (server #2716): the owner's
  key steps come before any TestFlight or App Store build gets a push.
