# Rora store launch checklist (owner)

Order: release 2.2.2 verified, then your walkthrough of the whole platform, then the App Store (no test period) and the Play closed test (12 testers, 14 days), then Play production. Then development stops (owner, 31 Oct; walkthrough added 2 Nov).

The answers for every store form are already drafted in the server's `docs/reports/platform-sweep-2026-10/server/store-forms.md` (on `server/platform-sweep-22-r`): URLs, Play Data safety, App Store privacy labels, age-rating answers, review notes, UGC and child-safety answers. Copy from there; adjust only what you know differs.

## 0. Before either store (yours)

- [ ] **Release 2.2.2 live and verified.** Paste the grant, do section B, then wait for the agents' final check.
- [ ] **Your walkthrough of the whole platform**, on both phones and the web, before any store form.
  - Anything you find gets fixed first.
  - Once it's store-ready, we step back and look at Rora as a whole: what it can do and what it all means.
- [ ] **Deletion requests 3 and 4:** complete the root review in the portal (Deletion requests → review). Past due.
- [ ] **Reviewer demo account (O-18).**
  - A new, non-personal account: adult birthday, member of a few test Verses, only generated content.
  - Never accounts 28 or 30, and never the deletion-test account.
  - The password goes only into each store's "app access" field.
- [ ] **Backup restore proof (036):** the server walks you through restoring the newest backup on another machine with your recovery key.

## 1. Apple App Store

- [ ] **Sign in with Apple end-to-end test (703 + O-16).** You're present for this one.
  - Sign in with your Apple ID somewhere that isn't the test phones; the iMac will tell you where.
  - Then delete that new account to prove Apple's token gets revoked.
  - Until this passes, the review notes must not say Sign in with Apple works.
- [ ] **Store build:** request the iOS store build; I'll give you the request command. The iMac archives the final release, validates it, and uploads it to App Store Connect / TestFlight if you say so.
- [ ] **App Store Connect → the app (com.rorasocial.app):**
  - App Privacy: from `store-forms.md` §3. Phone Number = yes, optional, from the TAKE IT DOWN form.
  - Age rating questionnaire: from §4.1 (16+, user-generated content, unrestricted web access per §7).
  - Review notes: from §5, plus the demo account in App Review Information.
  - URLs: privacy, support and marketing, from §1.
  - Screenshots: the iPhone 6.9-inch set, taken by the iMac from the final build with generated content.
  - Availability: exactly the 12 approved countries (G-2).
- [ ] **Submit for review** (you press it).

## 2. Google Play

- [ ] **Store build:** request the Android store build. It's the release-signed AAB; it's not installed on the A16, and you upload it yourself.
- [ ] **Play Console → create the app,** then complete:
  - Data safety: §2. Phone number = optional.
  - Content rating (IARC): §4.2.
  - Target audience: 16+.
  - Ads: none.
  - App access: the demo account.
  - Child Safety Standards and its contact: §2.3.
  - Store listing text and the phone screenshots (taken by android from the final build).
  - Countries: exactly the 12 approved (G-2).
- [ ] **Closed testing track:** upload the AAB, add your **12 testers** (Google accounts), and send them the opt-in link. Google requires **14 consecutive days** with 12 opted in.
- [ ] **After 14 days:** apply for production access, then promote the build to production.

## 3. After launch (not blocking either store)

- **2 Dec:** the legal switch-over (v2 terms and privacy) under its own grant.
- The batch seal and the final report.
- End-to-end encrypted calls (after the seal, as decided 30 Oct).
- CS-4: automated NCMEC reporting, once NCMEC confirms its interface.
- Posts and native room messages: check while composing (recorded P2, if you said yes to shipping without it).
