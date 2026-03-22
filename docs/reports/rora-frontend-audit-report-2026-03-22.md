# Rora Frontend Audit Report

## Executive Summary
This was a deep analysis-only audit of the Rora frontend. No application code was changed.

The frontend has real product depth, especially across Rora Main, the Aesthetic Verse, and the tracker-driven messaging/profile surfaces. The strongest parts are the CSRF-aware request layer, the shared packet/renderer contracts in Main, the breadth of the Aesthetic Verse feature set, and a generally careful approach to event-listener cleanup in interactive UI code.

The biggest problems are architectural, not cosmetic. The main shell and core verse router are both overloaded; the tablet overview system still runs a five-range height model instead of a simpler scoped approach; and the verse engine is not actually modular because adding or changing a verse still requires edits in multiple central files. There is also a hard correctness issue in `verseNav.jsx`: hooks are declared after an early return path, which matches the current lint failure and should be treated as a release blocker.

Security-wise, no critical client-side exploit stood out in this pass. CSRF protection is present, raw HTML rendering was not found, and production dependency audit output was clean. The main security concerns are weaker trust-boundary handling around redirect/navigation targets, excessive production console logging, and a dev dependency tree that still carries high-severity advisories.

## Domain 1 — Rora Main

### Strengths
- `rora-frontend/src/axios.jsx:3-116` sets `withCredentials`, configures XSRF cookie/header names, lazily fetches a CSRF token, and retries once on `403 csrf_invalid`.
- `rora-frontend/src/main/inbox/useMainInbox.js:44-275` is a good example of optimistic UI plus rollback. Read/dismiss/action flows update UI immediately and reconcile on failure.
- `rora-frontend/src/main/utils/useSwipeNavigation.js:3-160` is more robust than average. It handles touch, pointer capture, pointer cancel, wheel accumulation, horizontal dominance, and a cooldown for trackpads.
- `rora-frontend/src/main/contracts/contentPacket.js:1-88`, `rora-frontend/src/main/contracts/rendererRegistry.js:33-171`, and `rora-frontend/src/main/contracts/statePanelRegistry.js:11-62` provide a useful shared vocabulary between Main and the verse layer.

### Issues Found
- Severity: high  
  File: `rora-frontend/src/main/sections/OverviewSection.jsx:1553-1580`, `rora-frontend/src/main/main.css:15133-15338`  
  Problem: the overview tablet system is not operating as a narrow "2-range portrait-only" implementation. JS still computes ranges `1-5`, and CSS still ships R1, R2, R3, R3b, R4, and R5 media blocks. This is an audit mismatch and a real maintenance risk because layout behavior is spread across multiple active breakpoint families.  
  Recommended fix: collapse tablet logic into one source of truth. Move range definitions into shared constants, delete dead/legacy media blocks, and align JS and CSS to the same scoped model.

- Severity: medium  
  File: `rora-frontend/src/main/MainShell.jsx:159-209`, `rora-frontend/src/main/MainShell.jsx:217-257`, `rora-frontend/src/main/MainShell.jsx:735-817`  
  Problem: `MainShell.jsx` is a god component. It owns chrome layout, search, inbox, verse settings, heartbeat, quick access, background transitions, and section coordination in one place. At 1,579 lines, it is already hard to reason about and expensive to extend safely.  
  Recommended fix: split by responsibility. Extract shell chrome, search orchestration, verse quick-access/settings state, and background transition management into separate hooks/components.

- Severity: medium  
  File: `rora-frontend/src/main/MainContent.jsx:17-25`  
  Problem: only the active section is rendered. That hard-unmounts every inactive section, which guarantees state loss, polling teardown/restart, scroll reset, and refetch churn whenever users switch tabs.  
  Recommended fix: decide explicitly which sections should preserve state. Either keep key sections mounted behind visibility toggles, or persist/replay section state and scroll positions when remounting.

- Severity: medium  
  File: `rora-frontend/src/main/messages/MessagesSection.jsx:37-161`, `rora-frontend/src/main/messages/MessagesSection.jsx:280-298`, `rora-frontend/src/main/messages/lib/messageNormalize.js:4-129`, `rora-frontend/src/main/messages/hooks/useMainDmThread.js:12-318`, `rora-frontend/src/main/messages/hooks/useLookIntoThread.js:6-205`  
  Problem: the Main messages surface contains duplicated abstractions. `MessagesSection.jsx` redefines normalization and composer-draft helpers that also exist in `messageNormalize.js`, while `useMainDmThread` and `useLookIntoThread` exist as extracted hooks but are not actually used anywhere. This is a drift risk, not just a style issue.  
  Recommended fix: choose one architecture. Either compose the hook layer from `MessagesSection`, or delete the unused extraction path and keep one canonical implementation.

- Severity: medium  
  File: `rora-frontend/src/main/sections/FeedSection.jsx:1460-1468`  
  Problem: the post-overlay scroll sync effect depends on `postOverlayIndex` and `postOverlayState`, but only lists `overlayMediaCount` and `postOverlayState?.postKey`. This matches the current lint warning and can desync overlay position when media index changes without a key change.  
  Recommended fix: include the real state dependencies or derive the bounded index outside the effect and depend on that stable value.

- Severity: low  
  File: `rora-frontend/src/main/sections/OverviewSection.jsx:1602-1640`  
  Problem: the polling cleanup currently mutates `pollingRef.current` directly inside cleanup and is already flagged by lint as a possible stale-ref cleanup pattern. It is probably functionally fine today, but it is easy to regress.  
  Recommended fix: capture the timer ref value inside the effect and clean up the captured timer instead of reaching through the ref during teardown.

- Severity: low  
  File: `rora-frontend/src/blocks/features/discoverRooms.jsx:1-9`, `rora-frontend/src/verse.css:4560-4579`  
  Problem: `DiscoverRoomsBlock` now renders only an `AestheticTrackerCard`, but the stylesheet still ships a much larger `.v-discoverRooms` UI contract. That strongly suggests dead CSS and a drifted implementation.  
  Recommended fix: either restore the original room-discovery UI or delete the unused CSS contract.

### Gaps
- `rora-frontend/src/main/MainContext.jsx:25-89` and several section files still use `console.*` directly even though repo guidance says to prefer existing logger utilities.
- `rora-frontend/src/main/main.css` is 14,059 lines. The overview/tablet area is especially hard to audit because positioning logic is duplicated in CSS and JS instead of parameterized through shared constants or CSS variables.
- `rora-frontend/src/main/messages/MessagesSection.jsx:940-966` polls both list and active thread state on timers. It is reasonable in isolation, but when combined with section remounting it increases churn.

### Recommendations
- Make the tablet overview system a single owned subsystem with shared constants and fewer ranges.
- Split `MainShell.jsx`, `ProfileSection.jsx`, and `MessagesSection.jsx` before adding more shell behavior.
- Decide which Main sections should preserve state across tab switches and implement that intentionally.
- Eliminate duplicate message helpers/hooks so Main messaging has one source of truth.
- Replace production `console.*` calls with the repo’s preferred logging path or gate them behind explicit development flags.

## Domain 2 — Verse System

### Strengths
- `rora-frontend/src/blocks/blockPayload.js:1-112` gives the block system a clear registry shape.
- `rora-frontend/src/blocks/blockShell.jsx:1-30` keeps basic shell chrome simple and composable.
- The Aesthetic Verse is materially built out: tracker card, tracker overlay, profile, expanded profile, boards, post focus, discovery, tablet viewers, comments, saves, and user overlays are all live surfaces backed by API calls.
- Backend notes in `backend-logic/verseArch/AESTHETIC_TRACKER_IMPLEMENTATION_NOTES.md` indicate the tracker is a live backend-driven V2 system with core/lately layers, recency decay, recommendation sections, and timezone-aware refresh behavior. The frontend appears to consume those results rather than mock them.

### Issues Found
- Severity: high  
  File: `rora-frontend/src/verseNav.jsx:386-415`  
  Problem: `verseRouteUnauthorized` triggers an early return at line 392, but multiple hooks (`useMemo`, `useState`, `useEffect`) are declared after that return path at lines 394 onward. This matches the current `react-hooks/rules-of-hooks` lint failure and is a correctness bug, not just a style warning.  
  Recommended fix: move all hooks above the return boundary, or split the guarded route shell from the initialized verse component.

- Severity: high  
  File: `rora-frontend/src/blocks/blockPayload.js:1-112`, `rora-frontend/src/verseNav.jsx:971-1332`, `rora-frontend/src/main/contracts/statePanelRegistry.js:11-39`, `rora-frontend/src/main/contracts/verseMetadata.js:10-50`, `rora-frontend/src/main/utils/verseAvailability.js:1-12`, `rora-frontend/src/main/contracts/rendererRegistry.js:69-127`  
  Problem: the verse engine is not truly modular. Adding or evolving a verse still requires touching the block registry, central intent switch logic, verse metadata, panel registry, availability gating, and often renderer families. The current architecture is registry-assisted, not plug-in driven.  
  Recommended fix: move verse definitions into declarative per-verse modules that own routes, intent handlers, block maps, availability, and Main renderer overrides.

- Severity: medium  
  File: `rora-frontend/src/verseNav.jsx:668-843`, `rora-frontend/src/verseNav.jsx:971-2558`  
  Problem: `verseNav.jsx` is the large verse file that should be split first. At 2,474 lines it mixes bootstrap, route-state normalization, query-string bridging, tablet-specific state synthesis, overlay factories, and intent handling for aesthetics, anime, tech, car, messaging, and settings.  
  Recommended fix: split into at least five modules: verse bootstrap/guards, tablet adapter, route-state/query bridge, overlay factory helpers, and domain intent reducers (`aesthetics`, `anime`, `tech`, `shared`).

- Severity: medium  
  File: `rora-frontend/src/main/contracts/rendererRegistry.js:69-127`  
  Problem: renderer specialization is incomplete. Custom packet renderers and summary/recommendation/hero families exist for `aesthetics` and partly for `tech`, but `anime` and `car` still fall back to generic renderers. Main therefore presents uneven verse fidelity.  
  Recommended fix: either implement renderer families per active verse or explicitly downgrade the expectation and remove per-verse panel promises until those families exist.

- Severity: medium  
  File: `rora-frontend/src/main/utils/verseAvailability.js:1-12`, `rora-frontend/src/main/contracts/verseMetadata.js:21-49`  
  Problem: `anime`, `car`, and `tech` are still hardcoded as coming soon even though the codebase already contains their block files and panel definitions. That is internally consistent for release gating, but it also hides how incomplete those surfaces really are and lets scaffolding accumulate behind a binary flag.  
  Recommended fix: replace the single hardcoded set with explicit readiness metadata per verse and make routing/UI decisions from that readiness object.

- Severity: medium  
  File: `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx:1-2920`, `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:1-2118`, `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx:1-1531`  
  Problem: the Aesthetic Verse is feature-rich, but its core surfaces are also monoliths. The frontend has effectively concentrated the product’s differentiation inside three very large components.  
  Recommended fix: split by subdomain: board management, profile identity/follow state, comments/saves, tracker storytelling, and tablet-only presentation layers.

- Severity: low  
  File: `rora-frontend/src/main/contracts/contentPacket.js:1-88`, `rora-frontend/src/blocks/features/feedBlock.jsx:106-173`  
  Problem: packet contracts exist, but individual verse blocks still normalize backend payloads ad hoc. That reduces consistency and makes it harder to reason about cross-verse rendering guarantees.  
  Recommended fix: push more normalization to shared adapters so blocks consume stable shapes instead of inline field fallbacks.

### Completeness Map
- `aesthetics`  
  Status: substantially implemented  
  Evidence: `aestheticTrackerCard.jsx`, `aestheticTrackerOverlay.jsx`, `AestheticProfile.jsx`, `AestheticProfileExpandedBlock.jsx`, `postFocusBlock.jsx`, `aestheticFeedBlock.jsx`, `aestheticDiscovery.jsx`, `aestheticTablet*` files, `userDisplayOverlayBlock.jsx`, `boardCreation.jsx`, `postCuration.jsx`  
  What is done: profile surfaces, boards, post focus, comments, save-to-board flow, tracker widget/overlay, tablet-specific viewers, explore/feed retuning, messaging integration, settings toggles, people/recommendation/tracker storytelling.  
  What is stubbed or limited: no direct CLIP/OpenCLIP client integration was found in frontend code; the frontend consumes backend-generated tracker/similarity outputs. `postFocusBlock.jsx:76-79` even rewrites technical terms like embeddings/vectors into user-facing language.  
  Taste decay status: implemented backend-side, not frontend-side. `backend-logic/verseArch/AESTHETIC_TRACKER_IMPLEMENTATION_NOTES.md` explicitly documents recency decay and dual-layer tracker logic.

- `anime`  
  Status: partial scaffold  
  Evidence: `animeTasteProfileBlock.jsx:1-60`, `animeSeriesHubBlock.jsx:1-37`, `animeArtBlock.jsx:1-40`, `wachlistBlock.jsx:1-55`  
  What is done: taste submission intent, watchlist fetch/update API calls, minimal series/art shells.  
  What is stubbed or missing: no rich feed, no deep series surface, no substantial renderer family, no strong tablet/profile-specific treatment, no comparable product depth to aesthetics.

- `tech`  
  Status: partial scaffold  
  Evidence: `techInterestProfilerBlock.jsx:1-33`, `techLevelGateBlock.jsx:1-31`, `techLongFormFeedBlock.jsx:1-15`, `techLiveDiscussionBlock.jsx:1-15`, `techProjectPanelBlock.jsx:1-33`, `techPanelBlock.jsx:1-25`  
  What is done: interest/level intents, a feed wrapper, a chat wrapper, small project/panel shells.  
  What is stubbed or missing: most files are tiny wrappers or intent emitters; there is little verse-specific data modeling or advanced UI beyond shared feed/chat primitives.

- `car`  
  Status: mostly stubbed  
  Evidence: `carDiscovery.jsx:1-106`, `carSpotLight.jsx:1-40`  
  What is done: static discovery cards and spotlight CTA.  
  What is stubbed or missing: no real backend fetch path in these blocks, mostly seed data, no advanced interaction model, no deep renderer or profile ecosystem.

- Shared verse infrastructure  
  Status: mixed  
  Evidence: `chatBlock.jsx`, `dmThreadBlock.jsx`, `navBarBlock.jsx`, `settingsBlock.jsx`, `activityBlock.jsx`, `feedBlock.jsx`  
  What is done: shared blocks are robust enough to power multiple verses.  
  What is missing: the central router and intent layer still bind those blocks together manually, so reuse does not equal modularity.

### Gaps
- `rora-frontend/src/main/contracts/statePanelRegistry.js:19-38` promises panels for anime/tech/car that the verse-specific frontend implementations do not yet match in richness.
- `rora-frontend/src/blocks/features/tech/*.jsx` and `rora-frontend/src/blocks/features/car/*.jsx` are much closer to concept placeholders than beta-ready verticals.
- The `_postponed_avatar3d` tree is present in the frontend but not wired into the active block registry, which suggests parked experimentation still living in the main codebase.

### Recommendations
- Fix the `verseNav.jsx` hook-order violation before any external beta.
- Convert verse configuration from scattered globals to per-verse modules.
- Split `verseNav.jsx` first, then the three large Aesthetic components.
- Define a readiness model per verse so "coming soon" is backed by explicit capability flags instead of one hardcoded set.
- Treat anime/tech/car as scaffolded verticals in planning; do not assume they are close to Aesthetic Verse completeness.

## Domain 3 — Attack Vectors

### Vulnerabilities Found
- Severity: medium  
  File: `rora-frontend/src/main/profileActivity/hooks/useConnectorActivity.js:193-209`  
  Problem: the Spotify connection flow takes `authUrl` from the backend and immediately calls `window.location.assign(authUrl)`. That may be acceptable in a trusted backend path, but the frontend performs no allowlist or origin validation at the handoff point.  
  Recommended fix: validate connector redirect targets with the same safe-navigation policy used elsewhere, or only allow known connector origins from configuration.

- Severity: low  
  File: `rora-frontend/src/main/sections/ProfileSection.jsx:2457-2464`, `rora-frontend/src/main/sections/OverviewSection.jsx:1950-1955`, `rora-frontend/src/main/profileActivity/ProfileActivityBar.jsx:97-101`  
  Problem: several internal verse navigations still use `window.location.assign(...)` directly instead of router navigation or a centralized safe-navigation helper. These are internal paths today, so this is more of a trust-boundary/consistency weakness than an exploit, but it fragments navigation policy.  
  Recommended fix: route internal navigation through router helpers or `getSafeNavigationTarget` plus `toClientPath`.

- Severity: low  
  File: `rora-frontend/src/Auth.jsx:62-67`, `rora-frontend/src/Auth.jsx:91-99`, `rora-frontend/src/Auth.jsx:112-122`, `rora-frontend/src/main/MainContext.jsx:25-39`, `rora-frontend/src/main/MainContext.jsx:77-88`, `rora-frontend/src/main/sections/ProfileSection.jsx:2088-2094`, `rora-frontend/src/main/sections/ProfileSection.jsx:2843-2849`, `rora-frontend/src/main/sections/FeedSection.jsx:1651-1657`, `rora-frontend/src/verseNav.jsx:971-2558`  
  Problem: production-facing console logging is widespread across auth, profile deep-linking, verse intents, and other flows. This increases the chance of leaking user IDs, routing state, or moderation/debug data in browser logs and directly violates repo guidance.  
  Recommended fix: replace `console.*` with the approved logger utility or guard diagnostics behind development flags.

- Severity: low  
  File: `rora-frontend/src/main/utils/oauthIntent.js:31-43`, `rora-frontend/src/main/sections/ProfileSection.jsx:902-1015`, `rora-frontend/src/blocks/features/navBarBlock.jsx:73-90`, `rora-frontend/src/blocks/features/overlays/postCuration.jsx:199-288`  
  Problem: the frontend stores non-secret but user-behavior state in browser storage: OAuth intent traces, profile-like hints, tablet search history, and post drafts. None of this looked like credential material, but it does increase client-state surface area.  
  Recommended fix: keep TTLs explicit, prune aggressively, and document what storage keys are considered acceptable.

- Severity: medium  
  File: `rora-frontend/package.json:24-34`  
  Problem: `npm audit --json` reported 8 total advisories including 3 high-severity dev dependency issues (`flatted`, `minimatch`, `rollup`) and a moderate `vite` advisory. `npm audit --omit=dev --json` was clean, so the risk is primarily to the development/tooling chain rather than shipped runtime code.  
  Recommended fix: bump the Vite/tooling stack and regenerate the lockfile, then rerun audit until the high-severity dev advisories are cleared.

### Strengths
- `rora-frontend/src/axios.jsx:3-116` provides meaningful CSRF protection and session-timeout handling.
- `rora-frontend/src/main/utils/safeNavigation.js:1-59` blocks `javascript:`, `data:`, `vbscript:`, and `file:` schemes and supports origin allowlists.
- No `dangerouslySetInnerHTML` usage was found in the frontend sweep.
- `rora-frontend/src/main/lib/supabaseClient.js:16-20` uses the anon key with `persistSession:false` and `autoRefreshToken:false`, which is the right direction for client-side realtime setup.
- Route protection exists at the UI layer via `rora-frontend/src/pages/Components/protect.jsx:6-34`, and auth state is validated against `/rora/main/me` in `rora-frontend/src/Auth.jsx:69-128`.

### Recommendations
- Centralize all redirect/navigation trust decisions, especially third-party connector flows.
- Remove or gate production console logging.
- Keep storage usage limited to UX state; avoid creeping into anything token- or account-sensitive.
- Upgrade dev tooling dependencies and keep prod/runtime audit output clean.

## Overall Frontend Health Score
6.4/10

Justification: there is substantial real product work here, especially in Rora Main and the Aesthetic Verse, and the frontend is not a toy. But the architecture is carrying too much concentrated complexity in a few files, the verse engine is still centrally hardwired, the overview tablet system is misaligned with the intended simplification, and the current hook-order lint failure in `verseNav.jsx` is a real blocker.

## Beta Readiness Assessment
Must fix before outside beta:
- `rora-frontend/src/verseNav.jsx:386-415` hook-order violation.
- Overview tablet breakpoint cleanup if tablet users are in beta scope.
- Clear policy on navigation trust and production logging.
- Bundle/performance attention, especially because the current build emits a very large single JS chunk.

Can wait if beta scope is explicitly narrow:
- Full verse modularization.
- Deep cleanup of dead CSS and parked experimental code.
- Bringing anime/tech/car up to parity with aesthetics.

If the outside beta is effectively "Rora Main + Aesthetic Verse", that scope is plausible once the correctness blocker and tablet inconsistency are addressed. If the beta is supposed to represent all verses equally, the product is not ready.

## Implementation Status Ledger
Fixed:
- None. This was an analysis-only pass.

Partially fixed:
- None. No application code was changed.

Deferred:
- All recommendations in this report remain deferred pending implementation work.

Audit mismatch:
- The brief asked whether the current overview tablet approach is "2-range portrait-only"; the active code is still a 5-range-plus-transitional system in both JS and CSS.
- Repo guidance says to prefer existing logger utilities instead of `console.*`; the frontend currently uses `console.*` broadly.
- `DiscoverRoomsBlock` is now a tracker-card wrapper, but `verse.css` still contains a much larger legacy room-discovery stylesheet.
- The Main messages area has extracted hooks/helpers (`useMainDmThread`, `useLookIntoThread`, `messageNormalize`) that are not the active source of truth, while `MessagesSection.jsx` duplicates much of that logic inline.

## Verification
- `npm run lint` in `rora-frontend` failed. Most important result: `verseNav.jsx` currently violates the Rules of Hooks, and there are additional dependency/cleanup warnings in `FeedSection.jsx`, `OverviewSection.jsx`, and other files.
- `npm run build` in `rora-frontend` succeeded, but emitted a chunk-size warning. Observed output during audit: JS bundle about `2,068.87 kB` minified (`558.41 kB` gzip) and CSS bundle about `558.91 kB`.
- `npm audit --omit=dev --json` returned zero production vulnerabilities.
- `npm audit --json` reported 8 total advisories, including 3 high-severity issues in dev tooling dependencies.
