# Login carousel image and spacing refinement — 2026-09-05

## Fixed

- All five slides explicitly import the supplied screenshots from `rora-frontend/src/assets/login-carousel/`. Vite now emits a content-based filename for each production image, replacing the previous fixed `/images/login/*.png` URLs. Future screenshot changes also receive new production URLs automatically.
- Copied each original PNG unchanged from `docs/brand images/carouselAsssets/`. Removed the redundant public copies after confirming that no other frontend code referenced them.
- Moved the slide number, section title, and description above the image in `LoginShowcase.jsx`.
- Replaced the old 48–60px caption area with a compact top row and 10px bottom padding. The indicator controls now start 4px below the image container on desktop, tablet, and phone.
- Kept image proportions, full-image visibility, the white headline, carousel navigation, and viewport fitting intact.

## Image mapping and browser verification

The production preview was opened at `http://127.0.0.1:4174/login`. Each slide was selected, its image decoded, and the actual browser image response compared byte-for-byte with the corresponding original file.

| Section | Original screenshot | Production asset | Result |
| --- | --- | --- | --- |
| Verses | `Screenshot 2026-09-05 190407.png` | `verses-6fkRDvQJ.png` | Exact match |
| Feed | `Screenshot 2026-09-05 190348.png` | `feed-msBbOH2-.png` | Exact match |
| Messages | `Screenshot 2026-09-05 190135.png` | `messages-pOMm6UA2.png` | Exact match |
| Overview | `Screenshot 2026-09-05 190423.png` | `overview-BaVPC4ei.png` | Exact match |
| Profile | `Screenshot 2026-09-05 190448.png` | `profile-D4f79lfP.png` | Exact match |

Full SHA-256 values and measured layout results are saved in [verification.json](assets/login-carousel-refinement-2026-09-05/verification.json). These checks exited successfully with no page errors.

## Validation

- ESLint passed for `src/pages/auth/LoginShowcase.jsx`.
- `npm run build` passed, including the prebuild contract checks and the postbuild private-data-plane bundle assertion. Vite still reports the existing large JavaScript chunk warning.
- The existing login landing suite reported **20 passing tests**, covering eleven viewport sizes, continuous resizing, all five slides, keyboard navigation, autoplay, pause/resume, swipe, public links, WebGL fallback, and accessibility. The command wrapper subsequently returned exit 143 after the passing summary; this is recorded as a runner teardown caveat, not a clean process exit.
- Independent production browser checks exited 0: all five screenshot responses match their sources; metadata is above the image; the control-row gap is exactly 4px; no horizontal or vertical document overflow; controls remain above the footer. Checked all slides at 1920×950 and the responsive layout at 834×1194, 390×844, and 320×568.
- Refreshed all seven existing Linux desktop login screenshot baselines. The first run passed six and timed out at 1920×1080 inside the shared helper's `waitForLoadState("networkidle")`, before screenshot comparison. The isolated 1920×1080 rerun passed and exited 0 in 6.3 seconds without any code change.
- `git diff --check` passed.

Visual evidence: [desktop Messages](assets/login-carousel-refinement-2026-09-05/desktop-messages.png), [desktop Overview](assets/login-carousel-refinement-2026-09-05/desktop-overview.png), [tablet](assets/login-carousel-refinement-2026-09-05/preview-834.png), and [phone](assets/login-carousel-refinement-2026-09-05/preview-390.png). The evidence folder also contains all other desktop slides and the small-phone preview.

## Audit notes and scope

Before this refinement, all five local public image files already matched the supplied originals, but their URLs were unchanged. Cached older responses are a possible explanation for the reported mismatch; the user's browser cache was not inspected. Fresh bundled asset URLs remove reliance on those old paths, and the production browser response checks verify the replacement set directly.

No requested carousel changes are deferred or partially implemented. Deployment and investigation of the test runner's post-summary termination are outside this change.
