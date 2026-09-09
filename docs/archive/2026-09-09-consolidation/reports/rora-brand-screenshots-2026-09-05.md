# Rora brand screenshot refresh — 2026-09-05

Replaced all 20 previous images in `docs/brand images/` with 20 freshly captured PNGs from the deployed Rora app. Login and account creation are excluded. The folder contains exactly the requested images; the guide, contact sheet, and verification manifest live under `docs/reports/`.

[View the contact sheet](assets/rora-brand-screenshots-2026-09-05/contact-sheet.jpg) · [Capture and verification manifest](assets/rora-brand-screenshots-2026-09-05/manifest.json)

## Capture quality and source

- **15 desktop images:** 1600 × 1000 browser viewport, exported at **3200 × 2000**.
- **5 mobile images:** 430 × 932 browser viewport, exported at **860 × 1864**.
- Lossless PNG, native 2× browser rendering, sRGB; approximately **30.2 MiB** total.
- Captured from `https://rorasocial.com` using the existing configured account and real production content. No mocked API responses or fabricated activity were introduced. Design Studio naturally displays its built-in preview specimen; that specimen is part of the actual production editor.
- Waited for fonts and visible images, moved the pointer away, and disabled animations during capture. Added a temporary Noto Color Emoji fallback to the browser environment so sparkle and heart characters render correctly. Application styles were not edited.
- Screenshots retain the real UI, including intentional overlays, current counts, and naturally sparse sections. The Publisher's optional setup checklist was closed through its UI to reveal the archive; this only changes component state.

## Image guide for the landing-page design agent

Main establishes the black background, white script wordmark, magenta star, thin borders, translucent surfaces, and rounded dock. Aesthetics adds expressive script headings, visual collections, muted coral and cream controls, and lavender tracker panels. Member backgrounds and Verse themes are customizable; their imagery and colors should not all be treated as fixed global branding.

The Reader, Showcase, and community examples show different products within the same platform. Start with **01, 03, 06, 09, 11, 12, 13, 15, 18, and 20** for a quick visual briefing.

| Image | Surface | What it conveys |
| --- | --- | --- |
| 01-main-feed-desktop.png | Main → Feed | Main wordmark, black shell, magenta accents, feed cards, Friends Corner, dock |
| 02-main-overview-desktop.png | Main → Overview | Identity hub, connected Verse slots, membership detail panel |
| 03-main-verse-hub-desktop.png | Main → Verse Hub | Large Verse artwork, personal background, navigation and discovery layout |
| 04-verse-library-desktop.png | Verse Hub → Browse Library | Horizontal Verse shelves and distinct Verse categories |
| 05-main-profile-desktop.png | Main profile | Personalized background, profile identity, activity and content surfaces |
| 06-aesthetics-feed-desktop.png | Aesthetics → Feed | Three-column layout, image-led feed, discovery rail and tracker |
| 07-aesthetics-explore-desktop.png | Aesthetics → Explore control | Theme cards, style discovery, typography and media treatment |
| 08-aesthetic-tracker-desktop.png | Aesthetics → Open Tracker | Lavender panel, taste information, translucent overlay and backdrop blur |
| 09-aesthetics-profile-desktop.png | Aesthetics → Profile → Expand | Boards, profile customization, large post viewer and hot-pink imagery |
| 10-aesthetics-post-focus-mobile.png | Aesthetics → Open a feed post | Full-screen media, author, actions and tags |
| 11-reader-quiet-machines-desktop.png | Quiet Machines → Archive | Dark blue-gray archive, gold accents, reading typography and side rails |
| 12-reader-publisher-desktop.png | Publisher → Archive | White-and-gold Reader presentation, curator card and works list |
| 13-showcase-wall-desktop.png | caser → Wall | Large featured work, oversized title and gallery navigation rail |
| 14-community-room-network-desktop.png | Another Lay → The Floor | Community channel groups, restrained cards and serif identity |
| 15-design-studio-desktop.png | Publisher → Design Studio | Visual customization controls, preset swatches and built-in preview |
| 16-verse-command-panel-desktop.png | Publisher → Command Panel | Search, owner navigation, Verse overview and management controls |
| 17-main-feed-mobile.png | Main → Feed | Mobile wordmark, magenta star and compact dock |
| 18-aesthetics-feed-mobile.png | Aesthetics → Feed | Two-column image grid, cream compose button and coral navigation |
| 19-aesthetics-explore-mobile.png | Aesthetics → Explore tab | Search, discovery tiles and complete mobile navigation |
| 20-aesthetics-profile-mobile.png | Aesthetics → You | Banner, avatar, script display name, profile controls and media grid |

## Verification and disposition

**Completed:** removed the 20 old images, including both auth screenshots, and installed exactly 20 new, visually reviewed images. All 20 files have distinct SHA-256 hashes and differ from every previous image. PNG chunk CRCs and compressed image data decoded successfully. Dimensions match the expected desktop/mobile export sizes. Installed file hashes match the reviewed captures. Browser measurements reported zero visibly broken images and zero document-level horizontal overflow for every selected frame.

**Partially completed:** none. **Deferred:** no requested screenshot work remains. No application changes or database migrations were required, so build/lint/regression tests were unnecessary for this asset-only update.

**Capture mismatches resolved:** direct desktop Aesthetics `/explore` and `/profile` URLs did not produce the intended views; the final captures use the actual Explore and expanded-profile controls. Mobile Explore was recaptured through its tab to retain the complete navigation. Sparse filtered feeds and unsuccessful captures were rejected. The animated Verse launcher required a click that did not wait for its movement to stop. These were capture adjustments, not product fixes.

The screenshots are visual references to the current product. Empty shelves, zero counts, and the editor's specimen content should not be interpreted as evidence of adoption. No messages or posts were submitted, and no Verse design changes were applied. Authentication material stayed in a restricted temporary file and was deleted after capture; it is not present in the image folder or report assets.
