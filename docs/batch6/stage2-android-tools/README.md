# Stage 2 Android tools (handed over from the laptop's Track A, 25 Oct 2026)

These are what built and verified the ten realtime rounds R1–R10 on the A16. They are copied here with their paths parameterised for the android role.

| File | What it does |
|---|---|
| `build.ps1` | Ordinary release-profile build of a worktree: `npm run build:mobile` (freeze gate 9603 + CP contract 18 + vite + bundle guard), `cap sync`, Gradle. Writes `C:/rw/verse-s2-out/s2-<tag>.apk` and its sha256. A cold build takes about 4 minutes; incremental builds about 2–3. It restores the generated `capacitor.settings.gradle` afterwards. |
| `install.sh` | In-place install (`adb install -r`). It refuses if the phone is asleep or locked, the lock isn't held, a forward is present, or the pre-install preservation read fails. It compares preservation against the **pre-install snapshot of the account signed in now**. |
| `preserve.mjs` | A read-only preservation snapshot: account ids from the React tree, recovery-journal hash, row types and hashes, localStorage key hashes, cookie value hashes. It never prints values. |
| `ph.sh` | Shell helpers on `phone.mjs`: `ev` (read-only JS), `tapsel`, `tapl` (aria-label), `tapt` (text), `shot`, `key`, `swipe`, `path`, `enter`, `enter2` (Hub → Joined Verse by name). |
| `cp.sh` | Command Panel capture helpers: `cpopen`, `cpclose`, `cpback`, `cpdump`, `cpscroll`, `cppage`, `cpall`, `cpsome`, `cpsearch`, `cprun`, `cppagetext`, `ownedEnter`, `ownedExit`, `ownedVerse`, `ownedSome` (Hub → Owned → Preview → Enter). |

**Rules learned in R1–R10:**
- Take the phone lock with your own holder name (`node phone.mjs lock acquire --as "<holder>" --purpose ... --minutes N`). Release it when done.
- A tap that `tapsel` refuses ("not visible and unobstructed") usually means the element is below the fold. Scroll it into view first.
- **Owner panel indexes are taller than the screen:** Exit Verse is below the fold.
- Hidden elements still exist in the DOM. Check `getClientRects().length` before treating a match as visible.
- On a Verse's Owned card the buttons are Preview, then Enter, not Enter directly.
- **Account:** the A16 has run the owner's own account 28 since 25 Oct, the owner's choice. Preserve whatever account is signed in at each boundary; never switch accounts.
- **Owner's real data:** no saves, sends, invites, reports, uploads, joins or role changes on the owner's real Verses. Use fixtures for write proofs.
- **Reload trap:** `pushState({})` on the phone breaks Back (a NaN history index). Navigate through the app.
- Never commit the `cap sync` rewrite of `rora-frontend/android/capacitor.settings.gradle`.
- **Realtime log:** `docs/reports/verse-batch6/stage2/android-realtime-log.md` has the ask, change, checks and APK for every round. Keep appending to it per client-round.
