# 2.2.17 — Aesthetic profile and tracker (items 7, 11, 12, 14, client parts)

Branch `laptop/2217-profile` (worktree `C:\rw\c2217b`), base `aa7e91aa`. Client only. Not pushed.

## Status per item

| Item | Status | What changed |
|---|---|---|
| 7 Message button | **Fixed (client)**; server half open | Request unchanged. Success still opens the thread straight away (`OPEN_DM_THREAD` → full-screen DM). Failures used to be swallowed; now the reason shows under the button (Verse DM policy, blocked, unavailable, network) and the button says "Opening" while it works. The likely cause on the phone is still the server's `dm_policy_blocked` (see For the server). |
| 7 Pull to refresh | **Fixed** | Rora Main's spinner (same markup and values as `.main-profile-pull-indicator`) sits in the pull gap on every Aesthetic profile. Before, only screen-reader text was rendered. On someone else's profile the content moves under a fixed "Profile" bar, so the spinner is never clipped. |
| 11 Profile editing | **Fixed (client)**; server notes | Banner/picture upload at once and count as *submitted*. The tile keeps your preview marked "Checking" (before, it snapped back to the old picture). The editor watches for the release and says "Your new picture is live". Save: an obvious "Save changes" bar, confirmations through `confirmRora`, failures through `failRora` or shown in place. A held text field locks only itself and explains this in place (with the guidelines link); a field that was not approved says so and offers Undo. `409 username_taken`, cooldown and invalid-username errors show under Username. After any confirmed save the own profile refreshes itself with the pull spinner as soon as it is visible again. The profile now prefers `profiledata` (where released pictures are installed) over the settings copy. |
| 12 Tracker | **Fixed (client)**; matching fault for the server | The colour follows the displayed aesthetic (`themeForAesthetic`; neutral bone before any lead). Gold is gone, and so is the hero gradient. A core that is still forming reads "Still forming · Leaning towards X" with a progress bar and the three backend gates (Activity n/18, Range n/2, Clarity). It is never shown as the core. Locked tabs stay tappable and say what opens them and how close you are (the server's `lockedReason/lockedHint`). Motion uses transform/opacity only and stops with reduced motion: a breathing ring (slow and dashed while forming, faster while evolving), fills, count-up numbers, staggered sections, a thin refresh line. |
| 14 Tag sync | **Fixed** | The tag and the tracker read one source: the existing shared tracker store. Every tracker response is published there (newest revision wins), and the profile does a light, deduplicated read (60 s) plus a forced read on pull to refresh. The tag uses the same words and colour as the hero and opens the tracker. |
| 14 Inbox item | **Client done; deferred on the server** | The Aesthetic inbox renders a tracker-update item (tinted mark, server headline or eventType copy) and opens the member's own tracker through `OPEN_AESTHETIC_TRACKER`. It never follows an intent carried in the item. The server must create the item. |

## Commits

`b2e0e918` tracker reading + shared source · `bfdd57f0` tracker UI (item 12) · `93bf3fff` editor (item 11) · `4ad144a6` profile Message/spinner/tag · `ff11603b` inbox item · `46a71a81` tests · plus this report.

## Files

New: `src/verses/aestheticTrackerDisplay.js`, `src/verses/aestheticTrackerShared.js`, `src/verses/aestheticPhone/AestheticPhoneProfileEditor.jsx`, `aestheticProfileActions.js`, `useAestheticAutoRefresh.js`, `src/platform/aestheticProfile2217.test.mjs`.
Changed: `AestheticPhoneProfile.jsx` (header/Message/pull/tag regions only; the 1050–1400 region was not touched), `AestheticPhoneSettings.jsx`, `AestheticPhoneTracker.jsx`, `AestheticPhoneActivity.jsx`, `aestheticPhoneUtils.js`, `verse-aesthetic-phone.css` (four appended 2.2.17 sections), `useVerseSettingsReview.js` (opt-in `fieldScoped`; desktop behaviour unchanged), `settingsReview.js`, `useAestheticTracker.js`, `trackerStore.js` (one stable empty value, which `useSyncExternalStore` needs), `tests/contracts/sweep225Tracker.test.mjs` (harness binds the two new names).

**Legally bound:** only `rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx`. Its legal copy is unchanged; the Profile group moved into the editor and the save handler changed. The binding needs re-recording:
`2f91ac3f47d16e600aecea0c69761fcae08f5a49d7f649c9dcfe1b617c8ef539` → `d841f6e40886a5d6693ea672e824b5faba51ad8b4a1b949262909b0698186d80` (LF, HEAD).
The base was already failing on a binding before this work: `verseNav.jsx` changed in `aa7e91aa` (item 9) and was not re-recorded. Its hash at HEAD is `dd7fbe90536a46877b92280cfe2003a59f630035db61597a96caae37ad7c028e`. I did not edit `release.json`.

## Verification

- `npx eslint` on every changed JS/JSX file: 0 errors, 0 warnings.
- `npm run test:mobile`: 657 tests, 653 pass, 0 fail, 4 skipped. This includes the 21 new tests in `aestheticProfile2217.test.mjs`.
- Related contracts: `tests/contracts/sweep225Tracker` 43/43, `sweep225BoardCounts` 50/50, `postReviewResponse` 16/16, `src/verses/settingsReview.test` 6/6, `backend-logic/tests/pipelineReconstructionPhase5Frontend.contract` 44/44.
- `npm run build`: the prebuild passes. The vite build stops at the legal guard with exactly the two `source_mismatch` entries above. With only that plugin removed (a wrapper config in my scratchpad), the same vite build passes and `assertPrivateDataPlaneBundle` passes (0 findings).
- `phone:freeze-check` was not run because it needs `dist-mobile`. The phone UI changes on purpose for 2.2.17.

## For the server

1. **Item 7 — Verse DMs:** `createDmThread` → `assertDirectMessagePersonas` returns 403 `dm_policy_blocked` (Main's DM rules applied inside a Verse). The client now says so in place. The server change you planned is still needed for the success path.
2. **Item 11 — partial write on a refused username:** `patchVerseSettings` calls `persistRuntimeViewerSettings` *before* `syncProfileSettingsToSubAccount` throws `409 username_taken` / `429 username_cooldown` / `400 invalid_username_*`. The settings row then keeps the refused username while `profiledata` keeps the old one. Validate the username first.
3. **Item 11 — pictures:** please confirm the media worker releases `verse_profile` slots in production; the owner saw nothing change. When it releases a slot, also update `verse_settings.profile.pfp/banner`, which otherwise stays stale (the client now prefers `profiledata`). Expose the owner's pending view on `GET /verses/settings`, e.g. `pendingProfileMedia: { pfp: { admission: { state, since } , previewUrl }, banner: … }`. Then "Checking"/"Not approved" can survive app restarts; today it is session memory plus polling `GET /verses/users/subacc/:id`.
4. **Item 12 — the matching never forms a core (main cause):** `embClassificationToTasteVec` normalises cosine similarities to *all* ~100 canonicals into a near-uniform vector. `identityConfidence` (concentration + relative clarity) then stays around 0.05–0.13, below `minReadyConfidence` 0.34. `nonZeroTasteKeys` ≈ 100, so that gate passes trivially. Measured with `deriveIdentity`, 40 interactions: base 0.22 ± 0.06 with leader 0.32 → 0.046; base 0.20 ± 0.10 with leader 0.45 → 0.133; only a leader that clearly dominates (0.6 over a base of 0.1) reaches 0.376 and "ready". So an embedding-path member stays "forming" for good while a name (the leader) exists, which is exactly what the owner saw. Sharpen before normalising: a softmax with a low temperature, or keep the top ~5 after subtracting the median similarity. Or derive confidence from the raw similarity margin. Also: `snapshot.widget.headline` reads `coreIdentity.primaryAestheticLabel`, which the layer identity does not carry (it is `label`), so a ready headline shows the slug. Please add `layers.core.readiness: { interactions:{have,need}, tasteKeys:{have,need}, confidence:{have,need}, reason }`; the client already reads it and falls back to the 18/2/0.34 copy.
5. **Item 14 — Aesthetic-inbox item shape (client codes against this; extra fields are ignored):**
   ```
   { id, created_at, is_read,
     activity_type: "aesthetic_tracker_update",
     object_type: "aesthetic_tracker", object_id: "<subAccId>",
     payload: {
       kind: "aesthetic_tracker",
       eventType: "core_formed" | "core_changed" | "core_evolving" | "lately_shift",
       headline: "Your core aesthetic is now Dark Academia",   // plain text, ≤140
       subline: "…",                                           // plain text, ≤180
       aestheticId: "dark_academia", aestheticLabel: "Dark Academia",
       previousAestheticId?, previousAestheticLabel?, driftTargetLabel?,
       revision: <snapshot.revision> } }
   ```
   Send it when a committed snapshot's widget event is `core_formed`, `core_changed` or `core_evolving` (and `lately_shift` if wanted). Send at most one per revision; deduplicate per persona, event and aesthetic over about 24 h. Count it in `/verses/activity/unread-count`. Any `payload.intent` is ignored by the client.

## What to try on the phone

1. **Message (7):** As A, search B in Explore, open the profile, Follow, then Message. Either the DM opens full screen, or a line under the buttons says why (e.g. "B isn't accepting messages from you right now."). Never nothing. With airplane mode on: "Couldn't reach Rora…".
2. **Spinner (7/11):** Pull down on B's profile and on your own (You tab). A round black spinner with a white arc appears in the gap, spins, and the content springs back. There is no text line.
3. **Edit (11):** Profile → Edit. Change the bio and tap "Save changes". The island says "Profile saved"; go back and the profile refreshes itself with the spinner and shows the bio. Then try a taken username (e.g. user 28's): a red line under Username, and the other fields still work. Then Picture → choose an image: "Uploading", then "Checking", and the island says "Picture uploaded. It shows once it's checked." Do the same for Banner. Stay up to ~3 min: "Your new picture is live", and the profile shows it.
4. **Tracker (12):** Open it from the rail or the banner tag. Check that it is not gold and that the colour matches the aesthetic; forming reads "Leaning towards X" with three rows; locked tabs open an explanation with progress. Watch the ring, the fills and the count-up. With Android "Remove animations" on, everything is static. Refresh: a thin line and "Tracker refreshed".
5. **Tag (14):** The banner tag reads the same words in the same colour as the tracker hero, and still matches after a tracker refresh. Inbox item: can be tested once the server creates it; tapping it should open the tracker directly.
