# Shared Command Panel — phone presentation for Reader (and the shared model)

Base `ce477fc6`. Paths under `rora-frontend/src/` unless stated (`BE` = `backend-logic/`). The full per-control trace (≈ 90 controls, with file:line for every read/write path) was produced in this investigation and is summarised here; spot-checked items are marked ✓.

## 1. What a phone gets today

- **Entry:** the floating launcher (`blocks/features/selfVerseCommandLauncher.jsx`), labelled "Command" for operators and "Verse menu" for members/visitors (`commands/verseAuthority.js:877-885`); ⌘/Ctrl+K on keyboards; a fresh creation lands on Setup (`verseNav.jsx:1104-1136`).
- **Presentation:** an overlay, never a route: `overlayOverride` written with a router `replace` (`verseNav.jsx:3579-3596, 1601-1617`); `.v-overlay-root` sibling of `.verse-surface` (`Verse.jsx:695-726`). Below 600px it becomes an inset "plate" (`verse.css:18361-18379`). The panel CSS lives in `verse-channel-hub.css` (imported globally).
- **Structure:** header (glyph · "Search or run…" · Exit Verse · ×), a horizontal strip of up to **11 section tabs** for a Reader owner (Verse Home, Insights, Verse Logs, Resources, Recipe Controls, Analytics, Members, Moderation, Design, Setup, Diagnostics), content, and a keyboard legend footer (`commandPanelBlock.jsx:1131-1137`). Board `evidence/annotated/A5-command-panel-phone.png`: about 2.6 tabs visible, the third clipped.
- **Phone defects that block a usable page (presentation-enabling):**
  - P-1 operators get the search input **autofocused** on open (`commandPanelBlock.jsx:521-529`) → keyboard on open (HYP on device).
  - P-2 **one Back closes everything** — the overlay is one dismiss layer (`Verse.jsx:509`); no in-panel back step; unsaved forms are lost without a guard (Design Studio, roles draft, resource editor).
  - P-3 **keyboard-aware rules never match**: `verse-channel-hub.css:6311-6326` targets `.verse-surface[data-region-policy="four_region_chat"] .v-command-panel`, but the overlay is not inside `.verse-surface` ✓; the plate rule drops the generic `--mobile-keyboard-inset` padding (`verse.css:18361-18379`).
  - P-4 desktop affordances on touch: keyboard legend, `@member`/`#channel` placeholder (both namespaces empty for Reader), monospace operator copy, raw group labels ("moderation", "design").
  - P-5 the tab strip clips with no affordance; sections are not remembered between opens; the default is always Verse Home.
  - P-6 "Exit Verse" is a header button with no confirmation and drops unsaved forms (`commandPanelBlock.jsx:888-897`; `verseNav.jsx:2319-2333`).
  - P-7 the launcher draws above Reader dialogs and stays clickable (z 220).

## 2. Proposed phone model

**A dedicated page with its own subordinate pages.** On phones the panel opens as a full-screen layer inside the Verse frame with an internal page stack; every page registers a dismiss layer, so hardware Back / Escape / bar Back pop one page at a time; the root page's Back returns to the Verse at the place it was opened. Tablet/desktop keep today's overlay with left navigation (same data, different shell).

Implementation choice: keep the existing overlay host and URL contract (no new route in `verseNav.jsx`), render a phone shell inside `commandPanelBlock.jsx` when `.rora-verse-runtime.is-phone`, and reuse every section component as a page body. This keeps the change in Verse-lane territory (`blocks/features/**`, `commands/**`) except two shared touch points listed in the worker brief.

### Operator index ("Manage")

1. **Status card:** Verse name, "Reader · {layout label}", visibility and join policy (read-only; not editable in the panel today), "you are the owner/moderator".
2. **Finish setting up · 5 of 6** (only while incomplete) → the Reader's own setup checklist (single source of truth; see ledger L-1).
3. **Archive:** Identity (archive identity · curator profile) · Works (publish, archived works) · References (resource library, starter packs).
4. **Look:** Appearance (Design Studio when bound; otherwise an honest "Design Studio isn't enabled for this Verse" page) · Image in Rora search (the search/Library card image — the one design slot that has a consumer) · Layout (**locked**: "{layout} — chosen when the Verse was created").
5. **People & safety:** Members & roles · Reports & moderation (moderation add-on; report queue — see ledger L-6).
6. **Activity:** Activity (Verse Home gauges + Insights + Analytics on one page with one window picker) · Health (Diagnostics) · Owner log (Verse Logs).
7. **Leave & lifecycle:** Exit to Rora · Archive this Verse… (owner; consequential page with consequences; restore remains in Main).
8. A **"Search settings and actions"** row (the existing command search, not autofocused) — justified by ~35 operator controls, but secondary.

Each row: icon + plain label + one-line description + current value summary + chevron. Mods see the rows their capabilities allow; disabled rows explain why ("Owner only").

### Member/visitor index ("Verse menu")

You & this Verse (profile, about, your access) · Your resources · People · Share this Verse · **Report this Verse** (opens the report form directly — ledger L-2) · Leave this Verse… · Exit to Rora.

### Page patterns

| Pattern | Rule |
| --- | --- |
| Header | Back (to the previous panel page) + page title; no search, no legend. |
| Forms | Explicit **Save bar** at the bottom: unsaved → saving → saved, or failed with Retry and the server's message; Back/Exit with unsaved changes asks first. |
| Immediate toggles | Pending → confirmed from the server; on failure revert and say why. Never show success before the write is confirmed. |
| Hand-offs | Rows that open the Reader's own editors (new work, identity, curator, setup) close the panel and land in the Reader page; the Reader page's Back returns to the Verse, not into a half-closed panel. |
| Locked settings | Shown with a "Set at creation" tag and a sentence explaining why; never as a disabled control that looks broken. |
| Consequential | Archive Verse, role changes, ban, remove resource: own confirmation page/sheet that names the consequence; separated from everyday controls. |
| Keyboard | Pages consume `--mobile-keyboard-inset`; no autofocus on open. |
| Safe areas | Header and Save bar padded by `env(safe-area-inset-*)`. |

Prototype: `prototype/index.html` → switch to **Owner** → tap the Manage control → Appearance → pick an accent → Save → Back ×2.

## 3. Control mapping (Reader)

| Today (section › control) | Roles | Save model today | Phone location | Disposition |
| --- | --- | --- | --- | --- |
| Header › Search or run | operators | run on Enter | Manage › "Search settings and actions" | keep, de-emphasise, no autofocus |
| Header › Exit Verse | all | immediate, no confirm | Manage/Verse menu › Leave › Exit to Rora; bar "‹ Rora" at root | move; guard dirty forms |
| Verse Home › gauges + Refresh | operators (server ANALYTICS_VIEW) | read | Activity | merge; hide channel-only metrics for Reader (L-11) |
| Verse Home › Quick Access | operators | run | removed (index is the shortcut list) | drop |
| You & this Verse › cards | member/visitor | read | Verse menu › You & this Verse | keep; description source mismatch (L-15) |
| You & this Verse › Report this Verse | member | broken route ✓ | Verse menu › Report this Verse | **fix routing in slice (presentation-enabling)** (L-2) |
| You & this Verse › Leave this Verse | member | confirm → immediate | Verse menu › Leave… | keep |
| Insights › window, cards; Analytics › window, totals | owner; owner+mod | read | Activity (one page, one window picker) | merge; explain gauges vs history |
| Analytics/Moderation › add-ons Attach/Pause/Resume/Detach | view owner+mod; manage owner | confirm → immediate | Activity › Insights add-on; Reports & moderation › Automated review | keep; outcome message hidden by reload (L-14) |
| Verse Logs › list | owner | read | Activity › Owner log | keep; heading overstates scope (L-13) |
| Resources › search/filters/refresh/list/detail | viewers; manage owner+mod | — | Archive › References (list page → detail page) | keep; detail as its own page (phones) |
| Resources › create link/text/file | owner+mod | explicit | References › Add (page with Save bar) | keep; say "on the Reference Shelf"; held uploads (L-9) |
| Resources › edit/archive/remove/attach/detach | owner+mod | explicit / confirm | References › item page | keep; shelf refresh (L-9) |
| Resources › starter packs | owner+mod | explicit | References › Starter packs | keep; cross-recipe kits (L-9) |
| Recipe Controls › Archive Verse | owner | confirm → immediate | Leave & lifecycle › Archive this Verse… | move; state resets, no restore here (L-12) |
| Recipe Controls › Publish a new work | owner | hand-off | Archive › Works › New work | keep (hand-off) |
| Recipe Controls › Edit archive identity / Edit curator profile | owner | hand-off → explicit save in Reader | Archive › Identity | keep (hand-off); non-atomic writes (L-16) |
| Members › roster, search, refresh, preview | insiders | read | People › Members & roles | keep; detail as its own page |
| Members › Roles editor | owner | explicit save of set | Members & roles › Roles | keep; CSS missing, id edit = delete+create (L-8) |
| Members › member actions (timeout/kick/ban/unban/role) | owner; mods partial | confirm → explicit | Member page › Actions | keep; custom role fails ✓ (L-8) |
| Members › owner note, history, Report member | owner; insiders | explicit / read / sheet | Member page | keep; history window (L-8) |
| Members › + Invite | owner | **does nothing on Reader** | hidden for Reader | hide (L-8) |
| Moderation › Report this archive (form) | operators | explicit | hidden for owners; members use Verse menu | move (an owner reporting their own archive is not a task) |
| Design › hero/background images | owner | explicit → review | hidden for Reader | hide: never drawn by Reader (L-10) |
| Design › search image | owner | explicit → review | Look › Image in Rora search | keep; position-only change has no save path (L-10) |
| Design › Open Design Studio / Studio | owner (bound) | draft → review → apply | Look › Appearance | keep; Back must hit its dirty guard (P-2) |
| Design › Customize design (legacy) / Reset | owner | explicit / immediate | hidden for Reader | hide: mostly no-ops for Reader, can claim "saved locally" (L-10) |
| Setup › checklist, Pins, Invites | operators | read | "Finish setting up" → Reader checklist; Pins/Invites hidden for Reader | replace (L-1) |
| Diagnostics › window, disclosures, commands run | owner+mod | read | Activity › Health | keep |
| Search-only rows: Open Reference Shelf / Curator page / Share this archive / Add a reference / Open analytics / View Verse info / help | operators | hand-off | surfaced as index rows (References, Identity, Share in Verse menu) | surface; "Add a reference" closes instead of opening (L-3) |
| Not in the panel: Verse name, Verse description, visibility, join policy, layout, variant/starter, Design Studio binding | — | creation-time / Main | status card (read-only) + Layout row (locked) | show as facts, not controls |

## 4. Command Panel logic ledger (final phase — not fixed in the Reader slice unless marked)

| ID | Defect | Evidence | Scope |
| --- | --- | --- | --- |
| L-1 | Setup is non-functional for Reader: tasks carry intents with **no frontend handler** ✓ (`OPEN_READER_*` 0 hits in FE), never show Done (`setup_progress` is Channel-Hub-only), disagree with the Reader's own checklist | `blocks/features/commandPanelOperationalSections.jsx:116-138`; BE `templateCompiler/diversityCatalog.cjs:2403-2410`; BE `verseService.js:21113-21121` | shared + Reader data; Showcase has the same gap |
| L-2 | Member "Report this Verse" routes to a Moderation section members cannot see and reports "The requested control is ready." ✓ | `commandPanelBlock.jsx:664-672`; `commands/commandPanelContract.js:34-38` | shared; **fixed in the Command Panel presentation slice** (the new Verse menu must not dead-end) |
| L-3 | "Add a reference" run from the panel most likely just closes it (HYP, two traces) | `reader/useReaderRuntime.js:793-797`; `commandPanelBlock.jsx:191-192, 593-603` | Reader + shared |
| L-4 | Keyboard handling (P-3) | above | **presentation-enabling, in slice** |
| L-5 | Back/dirty guards (P-2) | above | **presentation-enabling, in slice** |
| L-6 | Reader has a report form but no report queue anywhere in its panel | BE `diversityCatalog.cjs:1734-1737` (Channel Hub only) | product/contract |
| L-7 | `@member`/`#channel` advertised but empty for Reader | `commandPanelBlock.jsx:862-887` | shared copy |
| L-8 | Members: "+ Invite" no-op on Reader; custom role assignment always 400 ✓ (schema `z.enum(["member","mod"])`); roles editor unstyled; id edit strips holders; history limited to last 100 Verse events | BE `schemas/channelHubMemberModerationSchema.js:28`; `commandPanelMembersSection.jsx` | shared |
| L-9 | Resources: held uploads reported as "Resource created." and missing from list; attach/detach/pack import don't refresh the Reader shelf; list stops at 50; visibility change doesn't move stored bytes; library-only packs import other recipes' kits | BE `resources/verseResourceService.js:1306-1320, 474`; `commandPanelResourcesSection.jsx:419-428, 507-545` | shared + Reader event |
| L-10 | Design: hero/background never drawn by Reader; position-only change has no save path; legacy sheet mostly no-ops for Reader and can claim a local save; Reset unconfirmed | `commandPanelDesignSection.jsx:220-228`; `actionSheetBlock.jsx:1205-1206` | shared |
| L-11 | Telemetry: Channel-only metrics shown as 0 for Reader; Works/Topics over-count; Reader publishing never recorded as a publication write | BE `operationalTelemetry/operationalMetricSources.js:19-33, 361-369`; `operationalTelemetryObserver.js:139-141` | server |
| L-12 | Archive Verse state resets on remount; no Restore in panel | `commandPanelAudienceSections.jsx:330-351` | shared |
| L-13 | Owner log heading overstates scope (owner.* only) | `commandPanelInsightsSection.jsx:362` | copy |
| L-14 | Add-on outcome message hidden by the reload | `commandPanelServices.jsx:288-295` | shared |
| L-15 | Member "About" description reads `builder_config.description` while Reader edits `tagline` | `commandPanelAudienceSections.jsx:61-66`; `useReaderRuntime.js:878-884` | contract |
| L-16 | Archive identity save issues two non-atomic writes | `useReaderRuntime.js:874-900` | Reader + server |
| L-17 | Launcher and panel resolve the actor from different user ids | `selfVerseCommandLauncher.jsx:81-84`; `commandPanelBlock.jsx:211-221` | shared (uncertain) |

No test covers the Reader panel at phone width; the phone panel tests use the Channel Hub fixture (`tests/visual/self-verse-command-launcher.spec.ts`).

## 5. Validation against Channel Hub and Showcase

The index-of-groups model holds for both: Channel Hub fills People & safety (invites, access requests, review queue, restricted channels) and Activity (channel breakdowns) and keeps its legacy design rows retired once bound; Showcase has no Moderation/Analytics (`moderation:false`, `stats:false`) so those groups collapse, and its publishing hand-off uses a window-event bridge instead of a registry. The shell, page stack, Save bar, locked-setting and hand-off patterns are recipe-neutral; only the row list is recipe data (already declared in BE `diversityCatalog.cjs` and `commands/providers/*`).
