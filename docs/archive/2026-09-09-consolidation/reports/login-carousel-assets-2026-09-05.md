# Login carousel screenshots and headline — September 5, 2026

## Implemented

Replaced the five login carousel images with the user's screenshots from `docs/brand images/carouselAsssets` (the existing folder spelling). Originals are unchanged; SHA-256 comparisons confirm the served PNG copies are byte-for-byte identical.

| Carousel section | Original screenshot | Served asset |
| --- | --- | --- |
| Verses | Screenshot 2026-09-05 190407.png | `/images/login/verses.png` |
| Feed | Screenshot 2026-09-05 190348.png | `/images/login/feed.png` |
| Messages | Screenshot 2026-09-05 190135.png | `/images/login/messages.png` |
| Overview | Screenshot 2026-09-05 190423.png | `/images/login/overview.png` |
| Profile | Screenshot 2026-09-05 190448.png | `/images/login/profile.png` |

The carousel frame now uses a 2:1 aspect ratio to match these wider screenshots. Each image declares its actual source dimensions and remains contained without cropping. Existing autoplay, manual navigation, accessibility, and responsive layout behavior are retained. Image descriptions were updated where needed to describe the new screenshots.

The two-line headline is solid white and reads **“Discover or create a Verse for your niche!”** The shorter mobile login introduction uses the same punctuation. Galaxy and carousel-control colors are unchanged.

## Verification

- Targeted ESLint passed for the two edited components.
- Production build passed, including command-panel contract checks and the private-data-plane bundle assertion. The existing large-chunk warning remains.
- All five images in the production build also match their source screenshots by SHA-256.
- The login browser suite passed 19 checks initially; the autoplay resume check timed out during the parallel run, then passed when rerun on its own. Checks cover loading all five previews, desktop/tablet/phone fit, navigation, reduced motion, autoplay, and accessibility. No carousel timing logic changed.
- Seven Linux desktop login screenshot baselines were refreshed successfully.
- Visual review confirms the white headline, exclamation mark, new screenshots, and complete images within the wider frame.

Screenshots: [desktop](assets/login-carousel-assets-2026-09-05/login-desktop.png), [tablet preview](assets/login-carousel-assets-2026-09-05/login-tablet-preview.png), [phone preview](assets/login-carousel-assets-2026-09-05/login-phone-preview.png).

Logs: `/tmp/rora-carousel-assets-build.log`, `/tmp/rora-carousel-assets-tests.log`, `/tmp/rora-carousel-autoplay-recheck.log`, `/tmp/rora-carousel-assets-snapshots.log`.

No backend, database, policy, or signup logic changes were made. This change is implemented locally and has not been deployed.
