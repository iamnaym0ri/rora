# Rora landing redesign — September 5, 2026

## Delivery and scope

Implemented a replacement landing in `rora-landing`, the existing standalone React/Vite application. Local review is **http://localhost:4177/**. Run `npm run dev -- --strictPort` from `/home/iamnaym0ri/projects/rora/rora-landing` to restart it. Dependencies are already installed; no environment variables or signed-in session are required.

This change is local. It does not deploy the landing or change the authenticated product, API contracts, auth, database, or backend. The substantial pre-existing dirty auth/legal/birthday work in `rora-frontend` and `backend-logic`, the user's parking documents, and other agents' reports were preserved. The 20 refreshed product screenshots from the preceding task remain in `docs/brand images/`; no login or signup image was added to that set.

## Direction: your people, your place

The chosen composition begins with an oversized editorial proposition overlapping a drifting collage of actual Rora screens and photography already present in Rora. Warm paper then opens into three distinct places. A photographic diary, **Soft Focus**, supplies a recognizable object for the creation, appearance, member, and Main demonstrations. The page closes with the optional Aesthetic beta destination and a short invitation.

Three directions were considered:

1. A cinematic creator portrait takeover: strong human presence, but too dependent on photography to explain Rora itself.
2. The selected product collage and enterable places: imagery establishes the appeal; recognizable interfaces and a persistent example reveal the product through actions.
3. A pinned, six-chapter tutorial: strong explanatory control, but too much compulsory instruction and scroll work for this brief.

The final page uses ordinary scrolling and direct anchors. Its primary narrative, headings, and main actions total approximately 230 words; example interface text and collapsed answers are separate. Black, pink, warm paper, burgundy, and pale lavender create different scene rhythms. Space Grotesk carries the large social proposition; Cormorant gives writing and expression their own voice; Pacifico preserves the recognizable Rora wordmark language. The small star is a code-native interpretation of the existing identity, not a new raster logo.

The previous landing and Fable export were both run and captured. Fable's seven conventional sections, repeated framing, selectors, and step progression did not create a sufficiently different composition. Its packaged DCLogic viewer and embedded asset runtime were not carried into the app. The replacement uses native React components and browser capabilities, with no new runtime dependency.

## Context and reference review

Read in full: `docs/parking2.md`, `docs/parking3.md`, `docs/reports/product-context/rora-full-platform-truth-packet.md`, and `docs/reports/product-context/rora-design-context-digest.md`. Inspected all 20 current screenshots visually, with full-resolution review of the product surfaces selected for the page. Unpacked and inspected the actual `docs/parking.html` export's manifest/templates and rendered the export in Chromium.

No separate authoritative global “Design System” file was located. The established language was checked against `rora-frontend/src/index.css`, Main styles, Aesthetic phone styles, the existing wordmark asset, current Reader/Showcase layouts, and actual preset definitions. `docs/designSpecs.html` describes the Room Network/Channel Hub redesign, not a global brand system; it was not treated as one.

The reference work included actual browser behavior:

- **Patreon:** observed the playing hero video change between time-separated captures, then scrolled into its next image-led scene. The relevant lesson was persistent human presence and changing scale. Rora uses lightweight drifting product objects and photo compositions instead of a large decorative video. [Patreon](https://www.patreon.com/)
- **Apple Mac mini:** opened the live page and selected the Creativity chapter. The large visual proof and concise controls informed the opening scale and focused gallery inspection. [Mac mini](https://www.apple.com/mac-mini/)
- **Stripe:** opened a Billing product specimen into its detailed scene, including pricing, usage, and invoice artifacts. This informed the explicit relationship between a contribution, its Verse, and Main, rather than an abstract platform diagram. [Stripe](https://stripe.com/)
- **Current Rora:** rendered the live landing and compared it with the initial local baseline. Both used the previous conventional composition. [Rora landing](https://landing.rorasocial.com/)

Supporting official pages were read for context, rather than claimed as fully exercised journeys: [iPhone 17 Pro](https://www.apple.com/iphone-17-pro/), [Apple Vision Pro](https://www.apple.com/apple-vision-pro/), [Patreon creation](https://www.patreon.com/product/create), [Patreon community](https://www.patreon.com/product/online-community), [Stripe Payments](https://stripe.com/payments), [Stripe Connect India](https://stripe.com/in/connect), and [Linear](https://linear.app/). These supplied mechanisms and pacing ideas, not Rora capability claims.

The explicit motion control, reduced-motion behavior, and offscreen pause were informed by [W3C pause/stop/hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) and [animation from interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html). Local measurements are distinguished from field Core Web Vitals, which require real-user evidence. [Core Web Vitals](https://web.dev/articles/vitals)

## Scene and interaction map

| Scene | Visitor action | Visible consequence |
| --- | --- | --- |
| Opening | Inspect one of four drifting pieces | A real Rora product screen opens at a larger size; a full-size image link is available. |
| Come on in | Enter After Hours, Side Notes, or Soft Focus | A Room Network, readable archive, or visual wall opens; each has its own layout and meaningful actions. |
| After Hours | Choose a room; introduce yourself | Conversation changes by room. A canned member hello is added only to the local example. |
| Side Notes | Open a story; return to the archive | Authored writing becomes readable, then the archive returns. |
| Soft Focus | Filter a series; inspect a photograph | Actual works determine series membership. Inspection shows the work, medium, year, and statement. |
| An idea, then a place | Set example access/cover, then prepare the fixed description | The example assembles into a **zero-work wall**. No completed artwork or series is generated. |
| First contribution | Add Blue hour; optionally add two more studies | Work and its series appear through an explicit owner action. |
| Make it feel like you | Choose three arrangements and three compatible finishes | The same Showcase Wall and works visibly reflow into an indexed wall, horizontal exhibition walk, or compact catalogue. |
| Member view | Preview the arriving invited member | The identity changes and owner publishing/appearance controls become unavailable. |
| One way home | Follow a photo, story, or conversation | Photography and writing keep distinct presentations in Main Feed; the Room Network connects through Main Messages. Entering the object returns to its example place. |
| Contextual identity | Choose Main, Soft Focus, or After Hours | The same person's profile changes with context, without an anonymity claim. |
| Aesthetic beta | Switch Feed, Explore, Profile; enter Rora | Actual mobile captures change. The live CTA hands off through login to the beta Aesthetic Verse. |
| Closing | Expand a relevant question or get started | Detail remains optional; account creation is a real public handoff. |

The hero and three-place opening were implemented and rendered **before** the remaining story. Early captures exposed mobile headline clipping, a wrapping section heading, and a gallery class collision; those were corrected before continuing. Subsequent full-page and interaction captures exposed the Main item's positioning collision and a native-dialog backwards-tab edge case. These were fixed and covered by behavior checks.

## Product truth and source checks

The local HEAD and live health response both matched checkpoint `4fc7df4341654c78a2b336ce7a2770b28d92acd3` during this work. This does not make the user's uncommitted auth changes deployed. Current production public pages were separately checked in Chromium.

| Distinction | Implemented behavior | Evidence |
| --- | --- | --- |
| Three creatable kinds | Room Network, Reader, Showcase Wall only | Full truth packet; current creation flow and recipe contracts |
| Kind persists | Soft Focus remains a Showcase Wall through all appearance changes | Actual layout/preset catalogs; `experienceContent.js` and `MakeSpace.jsx` |
| Compatible choices | Three real Showcase layouts and Ink Monochrome, Paper Archive, Lilac Exhibition; no universal preset selector | `showcaseLayoutCatalog.js`, Showcase preset definitions; digest's 10/6/8 distribution |
| Human supplies identity and access | Fixed prepared name/address/description; selected access and optional image are explicit | `rora-frontend/src/pages/VerseGenerateFlow.jsx`; the demo is labeled prepared, not arbitrary live generation |
| Authorship boundary | Structure and framing first, zero works and zero work-derived series, then explicit contribution | Current generation behavior and Showcase data model in truth packet |
| Access default | The demo starts invite-only, matching the current local form state; copy does not call this an immutable platform default | `VerseGenerateFlow.jsx:111` initializes `privacy` to `invite_only` |
| Access meaning | Public, unlisted, and invite-only are separate choices; invited member wording follows invite-only | Current creation labels and access contracts |
| Main's actual scope | A native Main post accompanies appropriate joined-Verse content; Room Network is a message/Verse entry | `backend-logic/roraArch/contracts/joinedVerseFeed.js` |
| Contextual personas | One person, three contextual presentations; no unlinkability promise | Digest/truth packet and Main/Aesthetic profile captures |
| Aesthetic is special | Labeled Rora-made beta; seeded image library, boards, profile; not a fourth create choice | Current Aesthetic screens and platform truth packet |
| Authentication | Registration/login preserve `next=/main/verses`; Aesthetic uses its own next path | `authNext.js`, Login/Register/RegisterComplete, plus live public page checks |
| Starting creation | An account leads into Verses; the user then chooses Create | `VersesSection.jsx` mounts `VerseGenerateFlow`; no unsupported automatic-create URL |
| Legal links | `/terms` and `/privacy` render actual legal headings | Live browser verification, HTTP 200 |

The demos are faithful, simplified marketing interpretations, not embedded authenticated product components. Paper Archive uses the locally available Cormorant family in place of its full production Newsreader/Spectral/Cormorant font stack. Preset colors and the boundaries of each layout are grounded in the catalog; the page does not promise pixel-identical previews. Example people, essays, and work titles are fictional and labeled; no adoption counts, testimonials, generated social activity claims, pricing guarantees, native-app promises, or retired product recipes are used.

The three places optionally reveal a real captured Verse, so the visitor can see actual product UI as well as interact with the local interpretation. All examples remain in React state and make no product API calls. No account was created and no live content was posted during verification.

## Asset provenance and loading

[Asset map](assets/landing-redesign-2026-09-05/asset-map.json) records every prepared derivative's original path, crop, dimensions, and byte count, including two prepared derivatives excluded from shipping. The original 20 PNGs are unchanged by this redesign.

**17 shipped WebP images total 1,228,880 bytes.** Four local WOFF2 fonts total 131,468 bytes. The full-resolution screenshot source set is about 30 MB and is not copied into the public bundle. Above-the-fold images are eager, with high priority on the central portrait; other imagery is lazy-loaded. Wrappers reserve media geometry. A failed image retains an accessible descriptive fallback and the surrounding action. Fonts use `font-display: swap`, one primary font preload, and included OFL licenses. No external font or stock-image API request is needed at runtime.

| Original screenshots | Use |
| --- | --- |
| 01 Main Feed | Hero crop, actual Main inspection |
| 02 Main Overview | Optional contextual profile / entry inspection |
| 06 Aesthetic Feed | Hero portrait crops, example photographs, beta backdrop and actual inspection |
| 07 Aesthetic Explore | Beta backdrop and desktop inspection |
| 10 Mobile Post Focus | Third example photograph / optional cover |
| 11 Quiet Machines Reader | Hero crop and actual Reader inspection |
| 12 Publisher Reader | Real product comparison from Side Notes |
| 13 Showcase Wall | Real product comparison from Soft Focus |
| 14 Room Network | Real product comparison from After Hours |
| 15 Design Studio | Actual owner appearance-editor inspection |
| 18–20 Mobile Feed / Explore / Profile | Beta phone switcher and hero profile |

Photography was cropped from Rora's existing seeded Pexels material, not generated to impersonate a product screen. Crops preserve a traceable source. The work-detail view and footer identify the image source; these images are not attributed as work actually authored by the fictional people.

## Implementation boundaries

- `src/App.jsx`: page composition and real-screen inspection.
- `src/components/experience/Opening.jsx`, `Places.jsx`, `MakeSpace.jsx`, `Connected.jsx`, `Aesthetic.jsx`, `Closing.jsx`: modular scenes and local examples.
- `Primitives.jsx`: native dialog lifecycle, focus restoration and tab wrap, SVG identity details, resilient images.
- `usePageMotion.js`: session pause, OS preference, IntersectionObserver scene activity, document visibility, and bounded scroll sampling through requestAnimationFrame.
- `experienceContent.js`: example content and centralized destinations.
- `src/index.css`: standalone landing styles, touch layouts, animation states, and reduced-motion treatment.
- `index.html`: accurate metadata, font preload, theme color, and useful no-JavaScript entry links.
- `tests/visual/landing.spec.ts`: meaningful interaction, geometry, accessibility behavior, and failure checks.

Removed the obsolete unused landing components and content module so outdated waitlist/sales claims cannot accidentally return through an old import. Preserved the existing Rora logo asset and favicon. The repository already tracks `rora-landing/dist`; its generated build was refreshed to match the source. No runtime package was added. Formatting used a temporary Prettier installation outside the repository; package manifests and lockfiles were not changed for it.

## Verification and evidence

- **Production build:** `npm run build` passed. The output is 242.03 kB JavaScript (74.42 kB gzip), 73.93 kB CSS (15.38 kB gzip), plus local media and fonts. There is no separate package lint/typecheck command.
- **Behavior suite:** `npm run test:visual` — **11 passed**, covering public destinations, local-only contributions, all three Verse activities, keyboard entry/exit and focus, zero-work generation, series derivation, identity/content preservation across layouts, member restrictions, Main at 375/768/1440 px, pause persistence, offscreen rest, reduced motion, image failure, and responsive beta views. After the final Main geometry adjustment, the affected opening/Main subset was repeated: **4 passed**.
- **Accessibility audit:** axe WCAG 2 A/AA and 2.1 AA checks found **zero violations in six inspected states**: default desktop, gallery, Room Network, Reader, Paper Archive owner studio, and mobile. This automated check does not constitute complete accessibility certification. [Audit data](assets/landing-redesign-2026-09-05/accessibility-final.json)
- **Built-app browser review:** used the production bundle through Vite preview on port 4180; no page exceptions or HTTP errors. Full-page passes at 360, 390, 768, 1440, and 1920 px found no horizontal document overflow, clipped headings, or failed loaded images. Intermediate 540 and 1024 px and Main's full three-kind interaction at 375 px are also covered by the suite. [Browser evidence](assets/landing-redesign-2026-09-05/final-browser-verification.json)
- **Motion review:** time-separated hero captures have different computed transforms. The 35.24-second, 1440 × 1000 WebM recording contains real setup progression, gallery reflow, contextual view changes, and intermediate/arrived Main states. Playback and sampled frames at 2, 10, 20, and 30 seconds were checked. [Recording verification](assets/landing-redesign-2026-09-05/recording-verification.json) Main's destination is measured from its actual slot using ResizeObserver, so wrapped labels and font changes remain visible. A modal opened from the creation scene stays active while the surrounding scene pauses.
- **Public destinations:** production registration, both login next paths, Terms, and Privacy returned HTTP 200 with the expected rendered UI/headings. Login and signup links preserve each next path. No authentication form was submitted. [Live verification](assets/landing-redesign-2026-09-05/live-navigation-verification.json)
- **Original image integrity:** all 20 source PNGs match the preceding capture manifest's SHA-256 hashes. [Integrity check](assets/landing-redesign-2026-09-05/brand-image-integrity.json)
- **Diff hygiene:** `git diff --check -- rora-landing` passed. No unrelated working files were edited.

Local LCP, layout-shift, long-task, navigation, and resource observations are retained in the browser evidence file. They come from an unthrottled headless Chromium session against localhost, while local verification work was running. They are useful diagnostics, not production field Core Web Vitals or a speed guarantee.

| Review artifact | Link |
| --- | --- |
| Complete desktop composition | [Desktop](assets/landing-redesign-2026-09-05/final-desktop-full.jpg) |
| Complete phone composition | [Phone](assets/landing-redesign-2026-09-05/final-mobile-full.jpg) |
| Intermediate composition | [Tablet](assets/landing-redesign-2026-09-05/final-tablet-full.jpg) |
| Opening at full scale | [Hero](assets/landing-redesign-2026-09-05/final-opening-desktop.png) |
| Enter a visual wall | [Gallery](assets/landing-redesign-2026-09-05/final-gallery-desktop.png) |
| Writing and conversation | [Reader](assets/landing-redesign-2026-09-05/final-reader-desktop.png), [Room Network](assets/landing-redesign-2026-09-05/final-room-desktop.png) |
| Creation boundary | [Empty wall](assets/landing-redesign-2026-09-05/final-creation-empty.png), [Explicit first work](assets/landing-redesign-2026-09-05/final-creation-first-work.png) |
| Appearance changes | [Exhibition](assets/landing-redesign-2026-09-05/final-studio-promenade.png), [Catalogue](assets/landing-redesign-2026-09-05/final-studio-cabinet.png) |
| Connection to Main | [Photo](assets/landing-redesign-2026-09-05/final-main-photo.png), [Story](assets/landing-redesign-2026-09-05/final-main-story.png), [Messages](assets/landing-redesign-2026-09-05/final-main-messages.png) |
| Mobile interactions | [Empty wall](assets/landing-redesign-2026-09-05/final-empty-mobile.png), [Exhibition](assets/landing-redesign-2026-09-05/final-exhibition-mobile.png), [Main](assets/landing-redesign-2026-09-05/final-main-mobile.png) |
| Optional beta destination | [Aesthetic](assets/landing-redesign-2026-09-05/final-aesthetic-desktop.png) |
| Interaction recording | [Play WebM recording](assets/landing-redesign-2026-09-05/landing-interactions.webm) |
| Before comparison | [Original landing](assets/landing-redesign-2026-09-05/baseline-desktop.jpg), [Fable export](assets/landing-redesign-2026-09-05/fable-desktop.jpg) |
| Early opening proof | [Prototype opening](assets/landing-redesign-2026-09-05/prototype-opening.png), [First transition](assets/landing-redesign-2026-09-05/prototype-places.png) |

The preview remains running at **http://localhost:4177/**. Restart from `/home/iamnaym0ri/projects/rora/rora-landing` with `npm run dev -- --strictPort`. The separate built preview used for verification is available at **http://localhost:4180/**.

## Status and remaining limits

- **Implemented:** replacement composition, complete local demonstrations, live account handoffs, actual product evidence, mobile layouts, motion controls, image fallbacks, keyboard interactions, metadata and documentation.
- **Corrected audit mismatches:** Main is broader than only joined content; its Room Networks use Messages/Verse entry. Auth destinations now preserve supported next paths. The invite-only default was verified instead of inherited as an unsupported assertion.
- **Intentional scope limits:** prepared generation, local example publishing, contextual profile switching, and simplified preset/layout presentations. No arbitrary AI request or authenticated operation is simulated as a live result.
- **Deferred by the delivery brief:** deployment and changes to backend/auth/product. Full user research, real-device Safari/Firefox testing, authenticated end-to-end signup, and production field performance are outside this local delivery. They are not claimed as verified.
