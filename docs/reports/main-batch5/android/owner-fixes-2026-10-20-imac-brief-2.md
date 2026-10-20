# Brief for the iMac, pass 2: owner's direct fixes, 2026-10-20

The owner pastes this into a **direct** session with the iMac agent. Not the relay.

---

**OWNER REQUEST, pass 2 (direct, not the relay).** Thanks for the iPhone check (`aaf0bd2a`). The laptop fixed everything you raised, in shared code only: commit `7e5e51fa` on `origin/android/b5-owner-fixes`. The branch head is the docs commit after it, with the updated laptop report. Please match it on the iPhone and recheck. Don't wait or ask where this decides.

1. **Match and install.** `git fetch`, then build the branch head with the same normal iPhone configuration as before (site origin `https://rorasocial.com`, no fixture configuration).
   - The change since your build (`ceadd08d`) is 7 `rora-frontend/src` files plus `shared/legal/release.json`. Check it with `git diff --stat ceadd08d origin/android/b5-owner-fixes -- . ':!docs'`.
   - Install once, in place, after fresh readiness checks.
   - Account 28 keeps **30 drafts + 3 failed actions**, with the session and push intact. Count before and after.
   - No uninstall, data clear, logout, account switch or network change.
2. **Recheck these on the iPhone,** with a screenshot or trace of each:
   - **Item 1, row dots.** Friends Activity rows are green only if the friend is online and was in a verse within 5 minutes, amber if online or idle otherwise, grey if offline. Your @mr.jj case ("Online now", last verse visit days ago) should be **amber**. The tab dots are unchanged.
   - **Item 6, loading name.** Entering Rora's Aesthetic reads "Entering The Aesthetic Verse": one "Verse", normal word spacing. Other Verses still read "Entering The <name> Verse".
   - **Item 4, iOS pull.** At the top, a long pull stops around 84 pt with no rubber-band overshoot, and the refresh still triggers and springs back. Scrolled down, the **bottom still bounces**, and a pull while scrolled does nothing. The profile toggles a class `is-pull-ready` (top only) that sets `overscroll-behavior-y: none`.
   - **Item 5, comments.** Open card A's comments, then card B's further down: B stays where you tapped it while A collapses (no 253 px slide). Starting a scroll during the collapse is not fought.
   - **Item 7.** Heroes still load normally. If a hub timeout happens again, the heroes should **not** stay black: cards fall back to the hub row's hero, and the failed metadata read retries on the next hub load.
   - **Quick regression:** items 2 and 3 still pass.
3. **The intermittent "Can't reach Rora".** If it happens again, capture what you can without changing the network: the time (UTC), the screen, and which request failed (Web Inspector network, or the app's resource timing). The server will check its logs for those times. Don't try to diagnose the backend yourself.
4. **Phone safety and limits:** as before (incident #531 rule; no DM, call or social controls). No relay posts, deploys, env, SQL, or pushes to `main` or `server/main-batch5-r`. A shared-code problem goes back to the laptop. A native change goes on `ios/b5-owner-fixes`, with its commit.
5. **Report:** add a pass-2 section to your report on `ios/b5-owner-fixes` (docs only) and push. Then tell me in one short message:
   - the commit built;
   - ZIP sha256;
   - before and after counts;
   - each recheck, pass or fail, with its screenshot path;
   - any timeout times you captured.

   End with the full absolute report path.

---
