# Rora Phase 5 UI/Admin/Theme Report

Generated: 2026-04-05
Scope: inspection only, no implementation

## 1. Executive Summary

Phase 5 should be built as two deliberately different but related surfaces.

- The verse creator should stay inside Rora's public shell language: dark, atmospheric, rounded, glassy, visually curated, and authoring-oriented. The strongest existing structural precedent is the Main composer overlay in `rora-frontend/src/main/composer/MainComposerOverlay.jsx:41-405` with its dedicated step header/footer in `rora-frontend/src/main/composer/components/ComposerProgressHeader.jsx:4-43` and `rora-frontend/src/main/composer/components/ComposerFooterNav.jsx:1-54`.
- The owner control panel should not be built as "settings". It should inherit the operational density of the privilege portal, but it should be mounted with the verse overlay system so the verse remains visible underneath. The strongest structural precedent is the verse `overlayOverride` system in `rora-frontend/src/Verse.jsx:173-225` plus concrete overlay launches in `rora-frontend/src/verseNav.jsx:2364-2473`.
- The safest structural reuse is:
  - public shell chrome, buttons, cards, and modal language from `rora-frontend/src/main/MainShell.jsx:1094-1665` and `rora-frontend/src/main/main.css:192-660`, `:2136-2159`, `:2375-2390`, `:11161-11318`
  - staged creator mechanics from the Main composer
  - keep-verse-visible overlay mechanics from the verse overlay system
  - admin/control density, typography, separators, and rail/table conventions from the privilege portal CSS in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1-260`
- Biggest risks:
  - putting `/join/:token` behind `Protect` and losing public preview
  - trying to force owner controls into the small existing `main-verse-settings-drawer` from `rora-frontend/src/main/MainShell.jsx:1454-1629`
  - copying the privilege portal shell wholesale and making the owner panel feel like staff moderation instead of personal stewardship
  - bolting "My Verses" onto the current joined-only Verse Hub without a clear owned/joined distinction

## 2. Public UI Language

The current public/user-facing Rora language is already encoded in the Main shell.

- Token layer: `rora-frontend/src/main/main.css:3-25` defines the public shell palette and spacing primitives: `--main-bg`, `--main-panel`, `--main-panel-glass`, `--main-border`, `--main-text`, `--main-muted`, plus layout constants for messages and overview.
- Typography: the shell imports `Sora`, `Space Grotesk`, `Pacifico`, `Montserrat`, `IBM Plex Mono`, `DM Serif Display`, and `Edu AU VIC WA NT Pre` in `rora-frontend/src/main/main.css:1`. The base shell uses `Sora`/`Space Grotesk` in `rora-frontend/src/main/main.css:59-74`. Script/display accents are used sparingly:
  - brand wordmark uses `Pacifico` in `rora-frontend/src/main/main.css:493-501`
  - aesthetic-native labels use `Edu AU VIC WA NT Pre` in `rora-frontend/src/main/main.css:46-55`
  - profile display names use `Edu AU VIC WA NT Pre` in `rora-frontend/src/main/main.css:8313-8320`
  - message DM title uses a cursive accent in `rora-frontend/src/main/main.css:4391-4394`
- Chrome: the public shell is a floating fixed chrome rather than a hard app frame. `rora-frontend/src/main/main.css:192-206` makes the top chrome fixed and transparent, while `:424-443` gives the left/right chrome pods rounded `25px` corners, thin borders, dark translucent fills, and blur.
- Search/create conventions:
  - the top-level create action is a pill button from `rora-frontend/src/main/MainShell.jsx:1107-1116` styled in `rora-frontend/src/main/main.css:475-491`
  - the search bar is embedded into the left chrome and styled as a translucent rounded field in `rora-frontend/src/main/main.css:538-576`
  - the inbox button is a compact rounded rectangle in `rora-frontend/src/main/main.css:503-521`
- Navigation conventions:
  - bottom dock is a centered floating pill in `rora-frontend/src/main/main.css:578-655`
  - dock buttons are circular glass-like buttons with understated active emphasis rather than tab bars in `rora-frontend/src/main/main.css:603-654`
  - quick access expands from a collapsed pill into chips/dropdowns in `rora-frontend/src/main/main.css:208-327`
- Panel/card language:
  - generic interactive buttons use a dark solid fill with thin light borders in `rora-frontend/src/main/main.css:2121-2131`
  - overlay/search/settings cards share the same gradient dark shell from `rora-frontend/src/main/main.css:2147-2159`
  - section headers use restrained typography and muted subcopy in `rora-frontend/src/main/main.css:2093-2096`
- Layout language by section:
  - Messages uses dense multi-pane cards with softened corners and dark backgrounds in `rora-frontend/src/main/main.css:4335-4415`
  - Verse Hub hero uses large immersive media cards with overlaid copy/actions in `rora-frontend/src/main/main.css:6346-6460`
  - Profile uses blur-backed content panels and pill owner actions in `rora-frontend/src/main/main.css:8141-8335`
- Inference: the public shell is curated rather than utilitarian because the code repeatedly combines blur, rounded pills, gradient dark surfaces, and a small number of expressive accent fonts instead of relying on a single neutral sans-serif and rectangular panels.

## 3. Admin / Control Language

The privilege portal is a distinct style system, and it already reads like an operational control plane.

- Mounting model:
  - hidden under `/p/:token` in `backend-logic/routes.js:66-95`
  - bundle entry document at `backend-logic/priv-portal-dist/index.html:9-13`
  - API surface protected by CSRF and privilege session middleware in `backend-logic/moderationArch/privilege/privilegeRouter.js:53-132`
- Route structure:
  - bundle-only evidence in `backend-logic/priv-portal-dist/assets/index-CEdPfUHd.js:1` shows routes for `/dashboard`, `/queue`, `/queue/item/:subjectType/:subjectId`, `/reports`, `/appeals`, `/appeals/:appealId`, `/users`, `/users/:userId`, `/bug-reports`, `/bug-reports/:reportId`, `/feedback`, `/feedback/:feedbackId`, `/performance`, `/transparency`, `/audit`, `/accounts`, `/policy`, `/emergency`, and `/settings`
  - backend API families line up with that IA in `backend-logic/moderationArch/privilege/privilegeRouter.js:306-2133`
- Visual system:
  - root tokens establish a black/near-black control palette in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
  - the portal uses Aptos/Segoe UI as the main body font and monospace for IDs, table headers, and metadata in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
  - rail/app shell comes from `.portal-shell`, `.portal-sidebar`, `.portal-main` in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
  - left navigation is grouped, uppercase, and separator-driven via `.portal-nav`, `.portal-nav__group`, `.portal-nav__link` in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
  - headers and utility bars are compact flex rows via `.panel-header`, `.toolbar`, `.panel-summary` in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
  - table/list language is dense and authoritative via `.table-shell`, `.data-table`, `.detail-layout`, `.detail-panel`, `.entity-grid`, `.list-card` in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
  - buttons are sharp and operational, mostly `2px` or square-ish corners, uppercase labels, and binary severity states in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
- Inference: the portal's authoritative feel comes from three repeated signals in the CSS: near-zero corner softness, heavy use of separators instead of floating cards, and monospace/uppercase metadata treatment. That is materially different from Main's rounded glass style.
- What should be borrowed for verse owner controls:
  - left-rail/section-switch thinking
  - dense metadata blocks
  - thin separators
  - list/table shells
  - inline action bars
  - monochrome control typography with selective status colors
- What should not be borrowed directly:
  - platform emergency controls from `backend-logic/moderationArch/privilege/privilegeRouter.js:1236-1287`
  - audit-wide, appeals-wide, and account-ban workflows from `backend-logic/moderationArch/privilege/privilegeRouter.js:799-1028`, `:1299-1709`
  - step-up authentication panels from `backend-logic/moderationArch/privilege/privilegeRouter.js:161-218`
  - batch moderation bars and destructive moderation semantics implied by portal classes like `.batch-bar`, `.inline-confirm--destructive`, and `.button--danger` in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`

## 4. Detailed Area Reports

### Area 1 — Main Shell / Public UI Frame

- Evidence:
  - route shell is just `App -> MainShell` in `rora-frontend/src/App.jsx:1-5`
  - protected Main routes live under `/main/*` and `/profile/*` in `rora-frontend/src/main.jsx:41-52`
  - section routing is thin and forwards to section components in `rora-frontend/src/main/MainContent.jsx:15-58`
  - shell-wide shared state sits in `rora-frontend/src/main/MainContext.jsx:35-237`
  - top chrome, create, inbox, quick access, gear drawer, and composer overlay all live in `rora-frontend/src/main/MainShell.jsx:1094-1665`
  - top chrome, search, create, dock, section headers, search overlay, verse settings drawer, messages layout, Verse Hub hero, and profile panels are styled in `rora-frontend/src/main/main.css:192-660`, `:2093-2168`, `:2375-2390`, `:4335-4415`, `:5925-5947`, `:6346-6460`, `:8141-8335`
- What creates the shared public-shell feeling:
  - floating fixed chrome rather than a boxed app frame
  - thin white borders over black/translucent surfaces
  - large-radius pills/capsules for navigation and primary actions
  - blur-backed search, quick access, and settings surfaces
  - expressive secondary typography used only for brand/mood points
  - section-specific immersive visuals inside a stable shell
- Reusable now:
  - `main-circle-btn`, `main-top-create-btn`, `main-inline-btn` button family from `rora-frontend/src/main/main.css:475-531`, `:2121-2134`
  - section header treatment from `rora-frontend/src/main/main.css:2093-2096`
  - generic Main modal shell from `rora-frontend/src/main/components/MainSurfaceModal.jsx:3-42` and `rora-frontend/src/main/main.css:11161-11318`
  - floating action-pill patterns repeated in tablet actions across Overview, Verses, Messages in `rora-frontend/src/main/sections/OverviewSection.jsx:2758-2818`, `rora-frontend/src/main/sections/VersesSection.jsx:1299-1355`, `rora-frontend/src/main/messages/MessagesSection.jsx:2732-2766`
- Reusable with contained refactor:
  - Main composer scaffolding for a new creator flow from `rora-frontend/src/main/composer/MainComposerOverlay.jsx:41-405`
  - quick access chip/dropdown patterns from `rora-frontend/src/main/MainShell.jsx:1144-1287` and `rora-frontend/src/main/main.css:208-327`
  - verse settings drawer patterns from `rora-frontend/src/main/MainShell.jsx:1454-1629` and `rora-frontend/src/main/main.css:2375-2390`, but only as interaction DNA, not as the full owner panel
- Not reusable / should not be copied directly:
  - the current `main-verse-settings-drawer` is too small and too preference-oriented for owner administration; it is a joined-verse utility drawer, not a control room
  - the shell is not decomposed into many reusable frame components; much of it is monolithic JSX + CSS in `MainShell.jsx` and `main.css`, so reuse should target classes and patterns, not assume a deep component library
- Implication:
  - Phase 5 should reuse Main's visual primitives and overlay rhythm, but any new creator/admin surfaces should be deliberately namespaced instead of extending the already overfull `MainShell.jsx` inline structure too far

### Area 2 — Existing Admin / Moderation Portal

- Evidence:
  - hidden mount + tokenized base path in `backend-logic/routes.js:66-95`
  - CSRF/login/session gate in `backend-logic/moderationArch/privilege/privilegeRouter.js:53-159`
  - portal API families in `backend-logic/moderationArch/privilege/privilegeRouter.js:306-2133`
  - portal route tree only exists in built bundle form at `backend-logic/priv-portal-dist/assets/index-CEdPfUHd.js:1`
  - visual system is readable in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1-260`
- Reusable now:
  - control-surface language: uppercase labels, monospace IDs, thin separators, dense metadata grids, status badges, inline action bars
  - IA pattern: left rail + main work area + detail rail
  - table/list shells for any owner member/invite roster UI
- Reusable with contained refactor:
  - a personal owner panel can borrow the portal's structural grammar without borrowing its exact portal shell
  - CSS token translation can be done by introducing a local owner-control namespace that uses Main's black/glass materials but portal-like separators and density
- Not reusable / should not be copied directly:
  - portal-wide shell layout, because it is a hidden privileged staff application mounted outside the public app
  - destructive emergency controls, batch moderation controls, and audit-detail semantics
- Implication:
  - the owner panel should feel closer to a compact, personal command center than to a public settings modal, but it still needs Main/Verse visual continuity

### Area 3 — Theme and Styling System

- Evidence:
  - Main tokens and fonts are centralized in `rora-frontend/src/main/main.css:1-25`
  - Main shell base style is in `rora-frontend/src/main/main.css:59-90`
  - portal tokens are separate in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
  - auth flow styles live in `rora-frontend/src/App.css:415-700`
- Assessment:
  - Rora does have coherent style systems, but they are CSS-bundle driven rather than theme-provider driven
  - there are already two distinct style systems in code:
    - Main/public shell in `rora-frontend/src/main/main.css`
    - privilege portal in `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css`
  - there is not a shared JS theme object tying them together
- Most important public conventions to preserve:
  - `--main-bg`, `--main-panel`, `--main-panel-glass`, `--main-border`, `--main-text`, `--main-muted` in `rora-frontend/src/main/main.css:3-25`
  - large-radius glass chrome in `rora-frontend/src/main/main.css:424-443`
  - modal/card gradient dark surfaces in `rora-frontend/src/main/main.css:2147-2159`, `:11240-11318`
  - restrained expressive fonts rather than all-purpose novelty typography
- Most important admin conventions to preserve:
  - portal black background + low-radius edges + separators + uppercase labels + monospace metadata from `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`
- Where new styles should live:
  - verse creator styles should live with Main shell styles, either as a new namespaced block in `rora-frontend/src/main/main.css` or in a nearby dedicated Main CSS module if that pattern already exists for the chosen component
  - owner panel styles should live with verse/owner surface styles, not inside App/auth styling and not by editing privilege portal CSS directly
- Inference:
  - because Main and portal are already separate style bundles, Phase 5 should preserve the separation and build a deliberate bridge rather than trying to unify both into one generic token set first

### Area 4 — Verse Hub Integration

- Evidence:
  - `VersesSection` state is joined/recommended/directory/buckets/hidden/settings-context oriented in `rora-frontend/src/main/sections/VersesSection.jsx:137-174`
  - hub loading comes from `/rora/main/verses/hub`, `/rora/main/verses/browse`, `/rora/main/verses/browse-stats` in `rora-frontend/src/main/sections/VersesSection.jsx:176-288`
  - backend hub contract returns `joined`, `recommended`, `directory`, `buckets`, `subaccounts`, `settingsContext`, `signals` in `backend-logic/roraArch/services/verseHubService.js:525-542`
  - current render headline says "`<user>`'s joined verses" in `rora-frontend/src/main/sections/VersesSection.jsx:1132-1138`
  - current hero is a joined/browse carousel with enter/join/favourite flows in `rora-frontend/src/main/sections/VersesSection.jsx:1154-1279`
  - current tablet action pill only opens Main content creation, verse settings, main settings in `rora-frontend/src/main/sections/VersesSection.jsx:1299-1355`
  - backend "my verses" endpoint already returns `owned`, `joined`, and placeholder `invited: []` in `backend-logic/verseArch/verseService.js:10923-10937`, backed by `backend-logic/verseArch/verseModel.js:2765-2829`
- Current structure:
  - Verse Hub is currently optimized around joined/preferred verses plus recommendations and browse mode
  - it is not currently owner-aware in the UI, even though backend owner data exists
- Reusable now:
  - hero-card pattern for surfacing one active verse
  - side recommendation column and tablet action pill
  - existing browse-vs-joined mode split
- Reusable with contained refactor:
  - adding an owned bucket alongside joined is structurally feasible because the section already handles multiple derived collections and priority sorting
  - the cleanest addition is not to overload the joined hero title/subtitle; instead add a distinct owned layer or "My Verses" grouping that can contain `owned`, `joined`, and later `invited`
- Not reusable / should not be copied directly:
  - the current top-level create button in Main only opens the content composer from `rora-frontend/src/main/MainShell.jsx:1107-1116`; that is not a verse-creation entry
  - `joined` copy and hero expectations should not be reused as-is for owner-created verse management
- Recommendation:
  - "My Verses" should live inside Verse Hub, not as a brand-new main route
  - use the backend `/verses/mine` payload as the owner-aware source and adapt it into a dedicated owned/joined/invited grouping inside `VersesSection`
  - add a deliberate "Create Verse" entry in the verses context, likely near the `Browse Library` control when `activeSection === "verses"` or as a first-class action in the tablet actions pill

### Area 5 — `/join/:token` Route Integration

- Evidence:
  - frontend route tree currently has no `/join/:token` route in `rora-frontend/src/main.jsx:28-52`
  - all verse routes are protected in `rora-frontend/src/main.jsx:40`
  - `Protect` redirects unauthenticated users only to `/login?session=true|expired` and has no generic continuation payload in `rora-frontend/src/pages/Components/protect.jsx:13-31`
  - backend already exposes public preview `GET /verses/join/:token` and protected accept `POST /verses/join/:token` in `backend-logic/verseArch/verseController.js:39-45`
  - preview returns verse name, slug, owner display name, member count, and `hero_ui` in `backend-logic/verseArch/verseService.js:11068-11115`
  - accept is idempotent and returns verse routes + subaccount in `backend-logic/verseArch/verseService.js:11123-11200`
  - invite URLs are already generated as `${FRONTEND_URL}/join/${token}` in `backend-logic/verseArch/verseService.js:11052-11060`
  - existing token-driven continuation patterns are signup-specific only in `rora-frontend/src/pages/RegisterComplete.jsx:87-153`, `:173-192`
- Reusable now:
  - public preview-before-auth is already supported server-side
  - signup/login screens already know how to display "continue" actions for OAuth/signup tokens in `rora-frontend/src/pages/Login.jsx:79-135`, `:349-385`
  - draft persistence in `Register` / `RegisterComplete` shows the codebase already tolerates session/local-storage-backed continuation state
- Reusable with contained refactor:
  - add a public frontend route `/join/:token` outside `Protect`
  - the route component should load preview via `GET /verses/join/:token`
  - if signed in, the CTA can immediately POST accept and then navigate into the returned verse
  - if signed out, the CTA should store a pending join intent in session/local storage and redirect to login/register; after auth, return to `/join/:token` and resume
- Not reusable / should not be copied directly:
  - do not place `/join/:token` under the protected Main shell tree; that would kill the public preview and force a generic login redirect
  - do not rely on `Protect` for post-auth continuation; it only preserves expired-session messaging and OAuth tripwire state
- Recommendation:
  - make `/join/:token` a public standalone route in `main.jsx`
  - use a dedicated invite-acceptance component, not `VerseNav`
  - keep the page in the public Rora language, then hand off to the protected verse after accept succeeds

### Area 6 — Existing Creation / Wizard / Multi-Step Patterns

- Evidence:
  - Main composer is a real multi-step overlay in `rora-frontend/src/main/composer/MainComposerOverlay.jsx:41-405`
  - its step contract is explicit in `rora-frontend/src/main/composer/lib/composerContracts.js:1-25`
  - progress header/footer are reusable at `rora-frontend/src/main/composer/components/ComposerProgressHeader.jsx:4-43` and `rora-frontend/src/main/composer/components/ComposerFooterNav.jsx:1-54`
  - composer visual language is defined in `rora-frontend/src/main/main.css:678-1909`
  - board creation exists as a verse overlay form in `rora-frontend/src/blocks/features/overlays/boardCreation.jsx:24-320` styled in `rora-frontend/src/verse.css:9431-9771`
  - register is a full-page 3-step flow in `rora-frontend/src/pages/Register.jsx:141-910` styled in `rora-frontend/src/App.css:415-700`
  - generic Main modal forms exist in settings/support via `rora-frontend/src/main/settings/components/SettingsSupportSection.jsx:43-251` and `rora-frontend/src/main/support/MainSupportContext.jsx:296-355`
- Existing pattern assessment:
  - real wizard pattern exists: Main composer
  - full-page stepped pattern exists: Register
  - single-surface create/edit overlay exists: BoardCreationBlock
  - generic modal form pattern exists: MainSurfaceModal
- Reusable now:
  - `MainComposerOverlay` step rhythm and guarded close behavior
  - `MainSurfaceModal` for smaller subflows
  - `boardCreation` if a verse-local create/edit modal is needed later inside a verse
- Reusable with contained refactor:
  - the verse creator can reuse composer header/footer scaffolding while swapping in verse-specific steps and preview
- Not reusable / should not be copied directly:
  - register/auth shell styling is too onboarding-neutral and too close to authentication/product access language
  - BoardCreationBlock is a good in-verse overlay precedent, but it is too narrow and aesthetics-specific to become the Phase 5 creator directly
- Recommendation:
  - the verse creator should be a dedicated full-screen overlay or near-full-screen overlay inside Main, not a small modal and not a docked right rail
  - reason: it needs authored progression and likely visual preview, and the Main composer already proves that Rora supports an immersive staged overlay without abandoning the public shell language

### Area 7 — Owner Panel / Admin Surface Candidates

- Evidence:
  - Main has a small joined-verse utility drawer in `rora-frontend/src/main/MainShell.jsx:1454-1629`
  - Verse can keep the underlying surface visible while overlays are open via `rora-frontend/src/Verse.jsx:173-225`
  - verse overlays already cover activity popovers, tracker panels, room rules, post curation, and board creation in `rora-frontend/src/verseNav.jsx:1229-1252`, `:1593-1623`, `:2238-2264`, `:2364-2473`
  - overlay block registry is already extensible in `rora-frontend/src/blocks/blockPayload.js:20-27`, `:78-85`
  - backend day-one owner capabilities already exist:
    - update admin config in `backend-logic/verseArch/verseService.js:10944-11009`
    - create invite in `backend-logic/verseArch/verseService.js:11012-11065`
    - get owned/joined verses in `backend-logic/verseArch/verseService.js:10923-10937`
- Best structural place:
  - inside the verse as a toggleable overlay/slide-over control layer
- Why:
  - the overlay system is already the only proven pattern where the verse stays visible while an operational surface is open
  - a separate route would weaken the "I am stewarding this place" feeling
  - the current Main gear drawer is too shallow and too global
- Minimum useful owner controls on day one:
  - verse identity snapshot: name, slug, visibility, member count
  - invite creation/listing/revocation entry point
  - config editing for privacy/name/slug-backed builder config
  - quick "view public invite screen" or "copy invite link" actions
  - possibly a roster/invite history list if Phase 5 scope allows
- Whether it should reuse `VerseSettingsBlock`:
  - no, not as the main surface
  - it can reuse some settings-edit semantics internally, but it should have its own owner-control surface because the product brief wants stewardship/power, not app settings
- Reusable now:
  - verse overlay mechanics
  - overlay block registration
  - popover/modal shell sizing patterns from `verseNav.jsx`
- Reusable with contained refactor:
  - a new owner-control overlay block that borrows portal rail/table language inside a verse overlay shell
- Not reusable / should not be copied directly:
  - `main-verse-settings-drawer`
  - privilege portal's full app shell

### Area 8 — Relationship to Rora Main / Overview

- Evidence:
  - Main routes are feed/messages/verses/overview with profile adjacent in `rora-frontend/src/main.jsx:41-50`
  - `MainContext` already centralizes transitions into Verse Hub via `openVerseHubFor` in `rora-frontend/src/main/MainContext.jsx:151-160`
  - Overview shares the same tablet action pill shape as other sections in `rora-frontend/src/main/sections/OverviewSection.jsx:2758-2818`
  - Verse Hub is already the dedicated place for verse discovery/join/browse in `rora-frontend/src/main/sections/VersesSection.jsx:1132-1355`
- Assessment:
  - owned verses belong conceptually inside Verse Hub first
  - Overview can later echo "you own X verses" or surface shortcuts, but it should not become the primary management hub
  - owner controls should generally be accessed from verse context, not from Main outside the verse, except for a light management shortcut that enters the verse and immediately opens the owner panel
- Recommendation:
  - day one: keep My Verses in Verse Hub only
  - later: allow Overview or Profile to deep-link into a specific owned verse, but not to replace the verse-context owner panel

### Area 9 — Design Language Extraction from Current UI

- Verse creator should feel like:
  - a high-focus authoring studio inside the public shell
  - dark and atmospheric, but still soft-edged and elegant
  - guided by progression and preview, not form grids
- Concrete implementation guidance for the creator:
  - use Main overlay proportions similar to `rora-frontend/src/main/main.css:678-702`
  - keep rounded corners around `16px-18px`, translucent/dark section cards, and thin borders like the composer and search/settings shells
  - retain public typography conventions: `Sora`/`Space Grotesk` for body, limited expressive display font for mood or the verse title preview
  - use step chips/progress rail like the composer rather than enterprise sidebars
  - if a live preview exists, it should feel like a verse card/hero, not a settings summary box
- Owner control panel should feel like:
  - a personal control room layered over the verse
  - sharper and denser than Main, but still inside Rora's black/glass materials
  - utility-forward with sections, status badges, member/invite rows, and action bars
- Concrete implementation guidance for the owner panel:
  - borrow portal-like left-rail or stacked-tabs organization
  - borrow thin separators, uppercase/micro-labels, monospace metadata, and dense list/table shells
  - keep the material palette closer to verse/Main black-glass than to the portal's fully flat black shell
  - keep corner radii tighter than Main pills, but not fully square across the entire surface
  - use strong destructive states sparingly and avoid moderation-red dominating the whole UI
- Inference:
  - the right hybrid is not "portal inside Main" and not "settings inside Verse"; it is "command center inside verse material"

### Area 10 — Component Reuse Opportunities

- Direct reuse candidates:
  - `rora-frontend/src/main/composer/MainComposerOverlay.jsx:41-405`
  - `rora-frontend/src/main/composer/components/ComposerProgressHeader.jsx:4-43`
  - `rora-frontend/src/main/composer/components/ComposerFooterNav.jsx:1-54`
  - `rora-frontend/src/main/components/MainSurfaceModal.jsx:3-42`
  - `rora-frontend/src/Verse.jsx:173-225`
  - `rora-frontend/src/blocks/blockPayload.js:59-117`
  - public shell button/card classes in `rora-frontend/src/main/main.css:475-531`, `:2121-2134`, `:2147-2159`
- Reuse with contained refactor:
  - tablet action-pill shells from Overview/Messages/Verses
  - quick-access/dropdown chips from Main shell
  - Verse Hub hero/list logic for showing owned verses as prominent cards
  - portal table/list density translated into a local owner-control namespace
- Looks similar but should not be reused directly:
  - auth `Register` flow styling from `rora-frontend/src/App.css:415-700`
  - privilege portal full shell
  - `BoardCreationBlock` styling as the direct owner/admin panel; it is too aesthetics-specific and too friendly/simple
  - `main-verse-settings-drawer` as the owner panel

### Area 11 — Risks / Integration Warnings

- Ways Phase 5 could break Verse Hub/Main shell:
  - replacing the current joined-verse hero model instead of layering owned/joined clearly
  - reusing the existing top create button for verse creation globally and confusing "Create content" with "Create verse"
  - bloating `MainShell.jsx` further without isolating a new creator route/component
- Ways the verse creator could drift off-theme:
  - borrowing auth/onboarding UI too literally
  - using enterprise form layouts instead of staged authoring + preview
  - losing Main's rounded glass/pill rhythm
- Ways the owner panel could feel too soft or too generic:
  - building it as another settings modal with the same button weight and copy tone as support/settings
  - avoiding denser structure, labels, and metadata because of fear of complexity
- Ways My Verses could confuse IA:
  - mixing owned and joined rows into one undifferentiated carousel
  - making invite state invisible even though backend contract already anticipates an `invited` concept via `backend-logic/verseArch/verseService.js:10932-10935`
  - letting owner actions exist outside verse context without a clear "manage this place" frame

## 5. Recommended Phase 5 Structure

- Verse creator surface recommendation:
  - a Main-level immersive overlay or near-full-screen flow, visually descended from `MainComposerOverlay`, but with verse-specific steps and a richer place-preview instead of a post-preview
- Owner control panel surface recommendation:
  - a verse overlay block opened inside the verse via the existing `overlayOverride` mechanism
  - give it a denser command-center layout inspired by the portal, not a general settings modal
- `/join/:token` integration recommendation:
  - add a public route outside `Protect`
  - load preview first
  - accept immediately if authenticated
  - if not authenticated, persist intent and return after auth
- My Verses hub integration recommendation:
  - keep it in Verse Hub
  - add explicit owned/joined/invited grouping using `/verses/mine` as the owner-aware data source or as an adapter feeding `VersesSection`

## 6. What Claude Should Preserve

- Non-negotiable design truths:
  - public Rora is rounded, atmospheric, blurred, elegant, and curated
  - admin/control surfaces are sharper, denser, and more operational
  - the owner panel must bridge those, not collapse them into one bland middle
- Non-negotiable behavioral truths:
  - `/join/:token` must be previewable before auth
  - the owner panel should preserve verse visibility/context while open
  - My Verses should be integrated into Verse Hub rather than becoming a disconnected new IA branch
- What absolutely must not be made generic/boring:
  - the creator must not feel like software settings
  - the owner panel must not feel like a generic preferences drawer
  - the Main shell should not lose its floating glass/pill identity

## 7. What To Send Back To Claude

- My Verses should live inside `VersesSection`, with explicit owned/joined/invited grouping. The backend owner payload already exists in `backend-logic/verseArch/verseService.js:10923-10937` and `backend-logic/verseArch/verseModel.js:2765-2829`, but the current frontend hub only consumes joined/recommended/directory data from `rora-frontend/src/main/sections/VersesSection.jsx:176-288`.
- `/join/:token` should be added as a new public frontend route in `rora-frontend/src/main.jsx`, because backend preview/accept endpoints already exist in `backend-logic/verseArch/verseController.js:39-45` and `backend-logic/verseArch/verseService.js:11068-11200`, while the current frontend has no join route and no generic post-auth continuation in `rora-frontend/src/pages/Components/protect.jsx:13-31`.
- Reusable UI primitives to lean on:
  - Main creator scaffolding from `rora-frontend/src/main/composer/MainComposerOverlay.jsx:41-405`
  - Main modal shell from `rora-frontend/src/main/components/MainSurfaceModal.jsx:3-42`
  - verse overlay system from `rora-frontend/src/Verse.jsx:173-225` and `rora-frontend/src/verseNav.jsx:2364-2473`
  - public shell buttons/cards from `rora-frontend/src/main/main.css:424-660`, `:2147-2159`, `:11240-11318`
- Admin/control-panel feel must preserve:
  - privilege-portal density, separators, uppercase labels, monospace metadata, and utility/action-bar clarity from `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1-260`
  - but not the full staff portal shell or emergency/moderation semantics
- Verse creator feel must preserve:
  - Main's public-shell atmosphere, rounded glass materials, and authored progression from `rora-frontend/src/main/main.css:3-25`, `:192-660`, `:678-1909`
