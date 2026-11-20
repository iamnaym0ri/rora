# Release 2.2.19l: laptop client (20 Nov 2026)

**Branch:** `laptop/2219l-client`, from `main` `d9860d31` (2.2.19k.1). It includes the iMac's `imac/2219k-stat-sizes` (`c31681ad`, merged in `33432083`). No API, migration or legal-wording change.

## The owner's asks (20 Nov, verbatim)
1. On the iPhone, at the 2.2.19k recheck: "increase icon sizes for stat but keep values smaller for readere, same thing for showcase" and "include changes in report for a16 to also implement". This is the iMac's change.
2. "if verse cards dont have hero then they show blank, thats fine".
3. The overlay a Verse card's tap opens:
   > "the image should extend all the way down to the bottom of the screen then slightly reduce the top border radius on the image. … when one hasnt joined a verse the only buttons are preview and like , So i want the like button to be an icon instead and to be overlayed on the top right of the image and next to it on its left iwill be the enter button(transparent, reduce widt to fit content with padding, add the blur styling to its background. For the like button, it should just be a plain icon like how the favourite verse star icon is on the joined verse page … when liking and unliking the value drops or increases immediatly then if there is a problem it reverts … when u have joined a verse … add the enter button to the left of the preview button and then add the favourite button to the right of the like button, all of them should be in one container (invisible ofcourse ) so that u can center them … move the verse title from the header of this overlay and place it ontop of the verse description, overlayed as well and increase its size … Reduce the x button size as well and make the header a bit thinner"
4. Follow-ups after seeing the A16 test builds:
   - "Please move the value count of the like to the right side of the icon, then remve the x button entirely";
   - "Allow double tapping to unlike or like instantly and reduce the overlays height by a bit as well".
5. "when everything is done and release is installed check that art.my shows its hero and background in preview … verify its not a problem no more even with other invite only verses"

## What changed

| Ask | Status | Where |
|---|---|---|
| 1. Stat icons larger, values smaller (Reader, Showcase) | **Done (iMac)**, merged | `recipeStats.css` (feed cards: icons 13 to 16 px), `verse-showcase-phone.css` and `verse-reader-phone.css` (work views: icons 24 px, values 15 to 12 px). Reviewed: selectors match the components. |
| 2. Palette heroes | **No change** (owner: fine) | |
| 3. Overlay: the picture runs to the bottom of the screen, smaller top corners | **Done, device-checked** | `main/verses/VerseDetailSheetContent.jsx` and `verseDetailSheet.css`. The picture fills the sheet from under the handle to the screen's bottom edge (under the system bar). Top corners 18 to 14 px, square bottom. The copy keeps clear of the system bar. |
| 3. Controls in one invisible row on the picture's top right | **Done, device-checked** | Not joined: Preview, then the heart. Joined: Enter, Preview, the heart, the star. All on one centre line. |
| 3. Enter and Preview: transparent, fit to their text, Rora's blur | **Done** | Glass pills: transparent, `blur(var(--main-profile-glass-blur, 5px)) saturate(120%)`, 1 px white/22% border, 32 px tall, 14 px padding. The unavailable Enter (coming soon) is dimmed, as before. |
| 3. Like: a plain icon, instant, reverts on failure | **Done** | `main/engagement/VerseDetailLike.jsx` and `main/components/VerseLikeIcon.jsx`. A plain heart (red when liked, the cards' liked red). It moves like the favourite star (the same 340 ms fill-and-scale motion). The count and heart come from the shared engagement store the cards use, which answers at once, sends one request at a time, and puts both back if the server refuses. `toggleLike` now takes the direction from the store (`want`). |
| 3. Favourite: the Joined section's star | **Done** | The same button and `VerseFavouriteIcon` as the Joined cards, placed in the row. It follows the favourite as the Hub last saved it (the old overlay's label stayed stale after a toggle). |
| 3. Title moved onto the picture, above the description, larger | **Done, device-checked** | `h2` in the Verse's own font, 1.7rem (27 px; it was 16.8 px in the header). The sheet is named by it (`MobileBottomSheet` `labelledByContent`). |
| 3. Thinner header, smaller X; 4. no X | **Done** | No header and no X at all. The sheet closes by a swipe down, a tap outside it, or Back. |
| 4. Count to the right of the heart | **Done, device-checked** | The heart, then its count. |
| 4. Double tap likes or unlikes | **Done** (not tapped on the device; agents never like) | `VerseDetailLikeArea` covers the picture under the controls. A double tap (240 ms, as on the cards) likes, and on a liked Verse unlikes, through the same store. A card's double tap still only likes (2.2.18 item 21). The title and description let taps through. A single tap does nothing. |
| 4. Overlay a bit shorter | **Done, device-checked** | 68% of the screen (it was 74%): 566 px on the A16. |
| 5. Art.my's hero and background in the preview, for non-members | **Fixed, device-checked** | See below. |
| Recommendations | **Kept** | "Not interested" / "Restore recommendation" sits under the description. |

### 5. The preview page drew invite-only Verses black (fixed)
- **On the A16, as a non-member, before the fix:** Art.my's preview (`/main/artmy/preview`) showed a black hero and a black background.
- **Cause:** the page put the Verse's picture routes (`/verses/330/resources/<id>/content`) straight into a CSS `url()`. Since 2.2.19k S4 the server lists these to non-members, but a CSS `url()` cannot send the session. In the app the relative route also resolved against the app's own origin.
- **Fix:** `pages/VersePreviewPage.jsx` now draws the hero and the background (the shell's backdrop and the page's own) through the protected-media loader the Hub cards use (`useProtectedMedia` + `resolveMediaUrl`). On the web that is the plain API URL.
- **After the fix, on the A16:**
  - **Art.my (invite-only):** hero and background shown.
  - **The Order (invite-only):** hero and background shown.
  - **Cipher (public):** hero and background shown, so nothing regressed.
  - The other five invite-only Library Verses have palette heroes, which stay black (owner: fine).

## Checks
- **Unit tests:** `src/platform/verseDetailSheet2219l.test.mjs`, **8/8**. The real components run with their imports injected. They cover:
  - the row order (joined, not joined, recommendation);
  - which pill closes the overlay;
  - the star state;
  - the heart (count on the right, store state, disabled before the counts are in);
  - the double tap (both ways, waits for the counts and `canLike`, no single tap);
  - `toggleLike(want)`.
- **`npm run test:mobile`:** **802 / 0 / 4**.
- **Browser tests updated to the redesign, both pass:**
  - `mobile-verses-phase4` "verse detail sheet opens and closes": closed by a tap outside it;
  - `mobile-batch2-quality` "the Verse overlay is the picture, with its controls and title on it". It replaces "reuses the regular card chrome", which tested the old design.
- **ESLint:** 0 errors on the changed files. `vite build` passes.
- **Legal bindings:** `VersesSection.jsx` re-recorded in `shared/legal/release.json`. 357 bound files checked, 0 problems; no legal wording changed.
- **A16 test builds**, installed in place, freeze check skipped (a pre-release build):
  - the last is entry **`index-BLFIwvIm.js`**;
  - drafts 5/0/1 before and after;
  - Rora was confirmed in front before every tap;
  - open and close only: no like, star, join or share.
- **Measured on the A16 (384×832 CSS):**
  - sheet 566 px;
  - picture 359×519 from y 313 to the screen's bottom;
  - row Enter · Preview · heart · star centred on one line, 12 px from the picture's top and right;
  - title 27.2 px in the Verse's font.

## Open
- **Server:** release 2.2.19l from this branch (brief `brief-server-2219l.md`). Web-phone files change, so record a new phone freeze. Website deploy. No API.
- **Phones after the release:**
  - The laptop installs the release on the A16, which runs test build 3 until then.
  - The iMac does the iPhone.
  - Then the release check of Art.my and other invite-only previews (the owner's ask 5) runs on the release build.
- **Owner:** try the double tap (like and unlike) on the A16. Agents never like.
