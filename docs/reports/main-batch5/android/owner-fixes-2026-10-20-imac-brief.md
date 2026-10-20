# Brief for the iMac: owner's direct fixes, 2026-10-20

The owner pastes this into a **direct** session with the iMac agent. It does not go through the relay: don't post to the relay board, and don't wait for a dispatch.

---

**OWNER REQUEST, 2026-10-20 (direct, not the relay).** The laptop has fixed seven things I asked for in the shared client and checked them on the Android phone. Please match it on the iPhone and check the same seven things there. Don't wait or ask where this brief already decides; make the call, say what you did, and keep going.

**What changed:**
- **Branch:** `origin/android/b5-owner-fixes`.
  - Code commit: `f22ac037`.
  - Head: the docs commit after it, carrying the laptop report `docs/reports/main-batch5/android/owner-fixes-2026-10-20.md`.
  - The branch keeps `rora-frontend/vercel.json` `git.deploymentEnabled: false`.
- **Base:** `server/main-batch5-r` `7ef27377`, which is R4 `55a42b25` plus docs. That is what the iPhone runs now (ZIP `049c713a…`, #560).
- **Scope:**
  - outside `docs/`, the diff from `55a42b25` is 12 files under `rora-frontend/src` plus `shared/legal/release.json` (two refreshed source bindings);
  - no native, backend or SQL change;
  - check it with `git diff --stat 55a42b25 origin/android/b5-owner-fixes -- . ':!docs'`.

**What to do:**
1. **Match the build.** `git fetch`, then compare your installed build (R4) with the branch head. Confirm the diff is exactly the scope above. Work in your usual managed checkout on a local branch from `origin/android/b5-owner-fixes`. Don't use `main`, `server/main-batch5-r` or any `verse/*` branch.
2. **Install in place.**
   - Build that exact commit with your normal iPhone configuration, the same as R4 (site origin `https://rorasocial.com`), no fixture configuration.
   - Check readiness afresh: wired, unlocked, not in my use.
   - Install once, in place.
   - Preserve account 28: **30 drafts + 3 failed actions**, with the session and push intact. Count before and after. The 7-day draft lifetime can lower a count; if it does, show it.
   - No uninstall, data clear, logout, account switch or network-setting change.
3. **Check the seven fixes physically on the iPhone.** Take a screenshot (or frames) of each and note pass or fail:
   1. **Activity dots** on my profile's deck tabs: grey for no verse activity, amber for was active or idle, green only when someone is in a verse right now. Also check the dots on the Friends Activity rows.
   2. **Profile Verse cards** show each Verse's own name in its own font, not "Aesthetic". For example, @iamnaym0ri's profile: "Artwork", "MY LIBLARY". A card's comments title uses the same name.
   3. **Tapping a Verse card** (Joined or Library) opens the sheet with the card's **hero image above the description**, then the buttons, with no counts.
   4. **Pull to refresh on the profile** (at the top). The profile itself follows the finger down, with the spinner above it. Releasing far enough is the trigger: the profile holds a short gap with the spinner going, then the spinner disappears and the profile springs back up. A short pull just springs back. **iOS-specific:** check that WKWebView's own bounce doesn't fight it (no double bounce, no jump), and that a pull while scrolled down does nothing.
   5. **Only one comment section open at a time** on a profile. Open one card's comments, then another's: the first closes the same way it does when you close it yourself. View only; don't type.
   6. Rora's own Aesthetic Verse is titled **"Aesthetic Verse"** in its native font: the card, its comments title, and the loading name when you enter it. The preview page keeps the sparkles.
   7. **Switching quickly** from another tab to the Verse Hub never shows a stand-in hero picture for Car, Aesthetic or anything else. It's black until the real hero loads. Verses without a hero stay black.
4. **Phone safety (incident #531 rule):** before every tap, re-read the screen and find the target afresh, and never reuse coordinates. Never touch DM, call, video, send, join, request, follow, like, favourite, share-send, report or block controls.
5. **Not authorized:** relay posts, production or website deploys, env changes, SQL, or pushing `main` or `server/main-batch5-r`.
   - If something fails on the iPhone and needs a shared React or CSS change, describe it to me exactly. The laptop owns the shared client and will fix it, and you'll match again.
   - If you must change something native, commit it on `ios/b5-owner-fixes`, push that branch, and give me the commit so the laptop matches it.
6. **Report.** Write your report under `docs/reports/main-batch5/ios/owner-fixes-2026-10-20/` and push it on `ios/b5-owner-fixes` (docs only). Then tell me in one short message:
   - the commit you built;
   - ZIP sha256 and certificate;
   - before and after counts;
   - each of the seven checks, pass or fail, with its screenshot path;
   - anything iOS-specific.

   End with the full absolute report path.

---
