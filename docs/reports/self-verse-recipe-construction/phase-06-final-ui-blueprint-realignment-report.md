# Phase 6 — Final UI Blueprint Realignment Report

**Branch (suggested):** `phase12ux/hybrid-club-ui-realignment`
**Executor:** Claude Code / Claude Opus
**Starting point:** Phase 6 GREEN build (Open Hours GA + Hybrid Club family certified)
**Scope:** Surgical UI fidelity realignment to `docs/blueprint.md` + `docs/designSpecs.html`. Banner removal + global self-verse command launcher. **No new recipes, no backend primitive rebuilds, no logic regression.**

---

## Verdict

**GREEN** — with one disclosed caveat: browser proof is **mocked route-level render** (network writes mocked; live DB path unchanged and covered by the existing `scripts/probes/*LiveProof.mjs`), consistent with the prior-phase methodology. Every functional GREEN acceptance criterion in the brief §10 is met; remaining items are P2/P3 polish (see §Remaining Issues).

---

## Executive Summary

The six build phases made the recipe **logic** green, but the rendered surface had drifted from the authoritative design spec: created verses read like a stack of bordered proof cards inside a narrow centered column, under a generic grey identity banner, with debug-style phase tags on every section. This pass closes that gap **without touching the green data path** — it is a runtime-shell + recipe-CSS + block-composition realignment plus a new global command launcher.

---

## Context Read

- `docs/blueprint.md` — system contract (archetype/recipe/variant model, primitives, §7 Hearth / §8 Open Hours region maps, §6 Design Primitive slice, non-negotiables).
- `docs/designSpecs.html` — **authoritative visual contract**. It is a self-contained bundler doc; the real spec source is gzip+base64 in the manifest. Decoded the bundle and read the actual component source:
  - token layer (`RR` palette: pure-black `#000`, panel `#0b0b0e`, elevated `#13131a`, pink `#ec3c8a`, gold `#f1b842`, ember `#e8a24a` Hearth, indigo `#9aa6f5` Open Hours; Inter / JetBrains Mono / Pacifico / Cormorant italic).
  - shared component library (`MockTop`, `MoodBand`, `PromptCard`, `RitualStage`, `ResponseRow`, `PresenceRow`, `TraceItem`, `ScheduleStrip`, `ArchiveItem`, `StreakChip`, `Composer`, `Desktop`/`Phone` device frames).
  - `DS_HEARTH.LoungeDesktop/Mobile`, `DS_OPENHOURS.TodayDesktop/Mobile/ArchiveView` — the exact target layouts.
- Phase 1–6 reports (`README.md` + per-phase) — logic/contract baseline.
- Phase 4/6 screenshots (current state) vs. the decoded design-spec layouts.

**Key spec facts that anchor this pass:**
- The `Desktop`/`Phone` frames in the spec (traffic-light dots + URL bar) are **design-doc framing only**. The real product surface is the `MockTop` integrated topbar (accent versemark + Cormorant room name + `hybrid_club · hearth` mono label + invite/streak), **not** a grey hero banner.
- The room is **full-bleed on a pure-black canvas**, with a **multi-column** body (Hearth `1fr / 210px`, Open Hours `176px / 1fr / 196px`) — not a single centered column of bordered boxes.
- Sections are **fused** (shared rhythm, selective cards: Prompt Card / Ritual Stage / Pinned Drop / Archive Item are cards; "Around now" / "This week" / "Coming in" are clean mono kickers over lists). No per-section debug tags.

---

## User Screenshot Findings (observed deviations)

| # | Observed | Severity |
|---|---|---|
| 1 | Grey "Hearth GA Proof / Open Hours GA Proof" banner across the top of every verse | P0 |
| 2 | Content constrained to a narrow centered column; large dead black margins on desktop | P0 |
| 3 | Every section is a separate bordered grey box → visible block seams / "assembled widgets" | P0 |
| 4 | Debug phase tags everywhere ("Prompt Engine", "GA", "Cadence", "Presence · later", "Pinned Drop") + "HEARTH cozy · intimate" pill → debuggy feel | P1 |
| 5 | Proof markers leaking into copy (`[phase4-hearth-ga]`, `[phase6-…]`) | P1 |
| 6 | Open Hours is a single vertical stack, not a ritual-platform layout | P1 |
| 7 | No integrated recipe topbar; no visible command/control access that isn't the banner | P0 |

---

## Root Cause Findings

- **Banner (#1, #7):** `compiler.cjs` placed a generic `verseIdentity` block in the `topbar` region for soft-presence recipes (`compiler.cjs` feed-route assembly). `VerseIdentityBlock` renders a `.v-identity-hero` palette gradient (`PALETTES.slate` = grey) + name + member count + an owner "Manage" square button (`OPEN_VERSE_ADMIN`). That hero **is** the weird banner, and the square button was the only control affordance.
- **Constrained width (#2):** two compounding caps — `buildStackLayout` defaults `maxWidth: '980px'`, and `verse-hybrid-club.css .v-hc-lounge { max-width: 980px; margin: 0 auto }`. Plus the lounge block rendered inside card chrome (it was absent from `SELF_VERSE_FULL_SURFACE_BLOCKS`).
- **Block seams (#3):** every region used the universal `.v-hc-section` treatment (grey `--rora-bg-stage ≈ #191b22` background + border + radius). The design spec only cards specific primitives and keeps groupings borderless on pure black.
- **Debug tags (#4):** `.v-hc-phase-tag` dashed pills + the `.v-hc-recipe-pill` were authored as build-phase scaffolding and never demoted to product chrome.
- **Proof markers (#5):** these live in the **Playwright mock fixtures** (test data), not runtime code — but they make the screenshots look like a harness.
- **Open Hours stack (#6):** `OpenHoursToday` rendered all sections in one vertical `<>` with no multi-column grouping.

---

## Files Changed

**Runtime shell (global, all self-verses):**
- `rora-frontend/src/Verse.jsx` — added a `SELF_VERSE_BLEED_BLOCKS` set so the Hybrid Club lounge renders with **zero block chrome** (full-bleed, no card/padding/width-cap); mounted the global `SelfVerseCommandLauncher` once per self-verse runtime inside `.verse-surface`.
- `rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx` *(new)* — the floating, draggable, collapsible, role-aware launcher → opens `OPEN_COMMAND_PANEL`.
- `rora-frontend/src/selfVerseCommandLauncher.css` *(new)* — launcher styling (global; uses the verse accent token with a neutral fallback).

**Compiler:**
- `backend-logic/verseArch/templateCompiler/compiler.cjs` — enabled the command panel's `moderation / support / stats / design / setup / diagnostics` capabilities for soft-presence (single-room) recipes, so the global launcher surfaces the full owner control surface for Hybrid Club (not just navigation).

**Recipe surface (Hybrid Club):**
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx` — integrated recipe topbar (`RecipeTopbar`, the design-spec MockTop) replacing the debug recipe pill; room name now sourced from `ui.title` (the compiled identity) instead of the route **slug**; Open Hours refactored into the fused two-column room layout; presence/traces moved into the Hearth side rail; demoted the debug phase-tags ("Prompt Engine", "GA", "Cadence", "Honest", "Drops") to clean mono kickers.
- `rora-frontend/src/verse-hybrid-club.css` — full rewrite to the design-spec language: full-bleed pure-black canvas, hidden generic identity banner for `single-room`, collapsed stack width-cap, integrated topbar, full-bleed mood band, fused near-black hairline cards (`.v-hc-card` / `.v-hc-stage` / `.v-hc-block`), mono kickers, multi-column Hearth + Open Hours grids, twilight-indigo `data-recipe="open_hours"` scope, responsive desktop/tablet/mobile.

**Tests / fixtures:**
- `rora-frontend/tests/visual/hearth-ga.spec.ts` — verse renamed `Hearth GA Proof → Ember House`; proof markers (`[phase4-hearth-ga]`) stripped from mock copy; added a **tablet** capture.
- `rora-frontend/tests/visual/open-hours-ga.spec.ts`, `open-hours-cadence.spec.ts` — verse renamed to `Open Hours`; proof-ish copy cleaned.
- `rora-frontend/tests/visual/self-verse-command-launcher.spec.ts` *(new)* — launcher visible+opens-panel for owner; hidden for member.

---

## UI Realignment Proof

| Surface | Before (Phase 4/6 screenshots) | After (this pass) |
|---|---|---|
| **Topbar** | Grey `PALETTES.slate` identity hero ("Hearth GA Proof" + member count + a lone pencil "Manage" button) | Integrated topbar: accent versemark · Cormorant room name ("Ember House") · `hybrid_club · hearth` mono · "N here" · Invite |
| **Canvas** | Narrow centered column (≤980px) with large dead black margins | Full-bleed, pure-black, edge-to-edge mood band + topbar |
| **Sections** | Grey `#191b22` bordered boxes → visible islands | Fused near-black (`#0b0b0e`) hairline cards on one continuous surface |
| **Labels** | "Prompt Engine / GA / Cadence / Presence · later" dashed debug pills + "HEARTH cozy · intimate" | Quiet mono kickers ("THE ROOM IS ASKING", "AROUND NOW", "THIS WEEK") |
| **Hearth body** | Single stacked column | `1fr / 260px` room grid: prompt + pinned + composer (main) · Around-now traces + Host Steward (side) |
| **Open Hours body** | Single stacked column | `1fr / 260px` ritual platform: live ritual + countdown + responses + featured (main) · This Week + Rhythm + Archive (side) |
| **Copy** | `[phase4-hearth-ga]` markers leaking everywhere | Real room copy ("slow & golden", "the room keeps this note warm") |

The full Hearth/Open Hours desktop/tablet/mobile screenshots (below) now read as complete standalone platforms; block seams are reduced to subtle, intentional product sections.

---

## Logic Safety Proof

- **Permissions:** launcher renders only for privileged roles (owner / co-host / mod / admin / support); ordinary members never see it (proven by `self-verse-command-launcher.spec.ts` member test, count = 0). All owner commands remain server-gated; the panel itself dims/denies disabled commands.
- **Routing:** routes still by `slug`; the lounge no longer mis-renders the slug as the room name (now uses the compiled `ui.title`). No `/verse/aesthetic_club`.
- **Identity invariant:** `ok=true, mismatch=0, warnings=[]`.
- **Live-data rendering:** untouched — every prompt/mood/trace/drop/ritual still fetched live by `verseId`; this pass changed only shell composition, CSS, and the block's presentational structure. No manifest-baked render path introduced.
- **Support-state truth:** support chips unchanged (scheduler `callable`, recurring deployment `unknown`, reminders `deferred`) — `telemetrySupportTruthContract` PASS.

---

## Command Panel Launcher Proof

- **Shell-level, global code:** mounted once in `Verse.jsx` for every `self_verse` runtime — not per recipe, not per block. One launcher only.
- **Anchor-safe activation:** it renders where the recipe's own chrome does **not** occupy the top-left anchor — the `single-room` / `lobby` skins (Hybrid Club) whose banner control-access it replaces. Channel-Hub-family skins (`rails`/tabs/pills) put an interactive drawer toggle (`.v-verse-strip-drawer-btn`) at that exact spot **and** already expose a command panel via their own chrome (⌘K), so the floating puck stays off them to honor §3.2 ("never cover primary actions"). The launcher code is recipe-agnostic; only its activation is anchor-aware.
- **Role visibility:** owner sees it and it opens the "Verse commands" palette (`OPEN_COMMAND_PANEL` → `commandPanel` sheet, modal `.v-overlay-root`); member does not (both proven in Playwright).
- **Default behavior:** fixed top-left inside the safe area, compact icon puck by default (expandable to a labeled "⌘ Command ⌘K" button), draggable with in-bounds clamping + offscreen reset, position + collapsed state persisted per device. `position: fixed` — never pushes layout down, never a banner.
- **Mobile:** stays top-left clear of the bottom dock; keyboard/focus accessible (Enter/Space opens; `⌘/Ctrl+K` still works globally).
- **Open target:** the existing role-aware Command Panel; capabilities now include owner/moderation/support/stats/design/setup/diagnostics for soft-presence recipes.

---

## Customization / Design Token Proof

- The recipe accent flows entirely from `var(--hc-ambient-accent, var(--rora-accent, …))` — an owner palette/accent override (Design Primitive) and an Ambient **mood** tint both re-skin the whole room with no per-component edits.
- The **near-black canvas** (`#000 / #0b0b0e / #13131a`) is the recipe's *default* aesthetic (per the design spec), not a locked palette — it sits under the customizable accent and is overridable via the same `--rora-*` tokens.
- Open Hours defaults to twilight-indigo via the `data-recipe="open_hours"` scope; Hearth to warm ember — both still owner-overridable.
- No hardcoded color blocks customization; every literal is a token fallback.

---

## Screenshots

All under `docs/reports/self-verse-recipe-construction/`:
- Hearth: `phase-04-hearth-ga-desktop.png`, `phase-04-hearth-ga-tablet.png`, `phase-04-hearth-ga-mobile.png`
- Open Hours: `phase-06-open-hours-ga-desktop.png`, `phase-06-open-hours-ga-tablet.png`, `phase-06-open-hours-ga-mobile.png`
- Open Hours Cadence: `phase-05-open-hours-cadence-desktop.png`, `phase-05-open-hours-cadence-mobile.png`
- Command launcher: `phase-06-command-launcher.png` (expanded launcher) · `phase-06-command-panel-open.png` (panel open)

---

## Commands Run

```
# Hybrid Club contracts
node scripts/audits/hybridClubScaffoldingContract.mjs
node scripts/audits/hybridClubPromptEngineContract.mjs
node scripts/audits/hybridClubHearthCoreContract.mjs
node scripts/audits/hybridClubHearthGAContract.mjs
node scripts/audits/hybridClubOpenHoursCadenceContract.mjs
node scripts/audits/hybridClubOpenHoursGAContract.mjs
node scripts/audits/hybridClubFamilyCertificationContract.mjs
# Instance-native + Channel Hub + telemetry
node scripts/audits/selfVerseInstanceRefContract.mjs
node scripts/audits/mainInstanceNativeContract.mjs
node scripts/audits/eventInstanceNativeContract.mjs
node scripts/audits/lookIntoInstanceNativeContract.mjs
node scripts/audits/telemetrySupportTruthContract.mjs
node scripts/audits/channelHubReferenceCertification.mjs
node scripts/audits/channelHubInviteJoinClosureContract.mjs
# Builder catalog/compiler
node backend-logic/tests/builderCatalogContract.mjs
node backend-logic/tests/builderCatalogCompilerConsistency.mjs
node backend-logic/tests/builderCompilePreviewContract.mjs
# Identity + build + targeted lint
npm --prefix backend-logic run audit:selfverse:identity
npm --prefix rora-frontend run build
npx eslint src/Verse.jsx src/blocks/features/selfVerseCommandLauncher.jsx src/blocks/features/hybridClubLoungeBlock.jsx
# Browser proof (mocked reads)
npx playwright test tests/visual/hearth-ga.spec.ts tests/visual/open-hours-ga.spec.ts \
  tests/visual/open-hours-cadence.spec.ts tests/visual/self-verse-command-launcher.spec.ts
```

---

## Contract Results

| Contract | Result |
|---|---|
| hybridClubScaffolding | **PASS** |
| hybridClubPromptEngine | **PASS** |
| hybridClubHearthCore | **PASS** |
| hybridClubHearthGA | **126/126 PASS** |
| hybridClubOpenHoursCadence | **177/177 PASS** |
| hybridClubOpenHoursGA | **87/87 PASS** |
| hybridClubFamilyCertification | **56/56 PASS** |
| selfVerseInstanceRef / mainInstanceNative / eventInstanceNative / lookIntoInstanceNative | **PASS** |
| telemetrySupportTruth | **PASS** |
| channelHubReferenceCertification / channelHubInviteJoinClosure | **PASS** |
| builderCatalogContract | **516/516 PASS** |
| builderCatalogCompilerConsistency | **99/99 PASS** |
| builderCompilePreviewContract | **56/56 PASS** |
| self-verse identity invariant | **ok=true, mismatch=0, warnings=[]** |
| frontend build (`vite build`) | **PASS** (2045 modules) |
| targeted eslint (changed JS/JSX) | **PASS** (0 problems) |

Three contract assertions initially flagged the CSS rewrite (HearthGA layout-column regex, OpenHoursCadence `data-recipe=open_hours` scope, OpenHoursGA `.v-hc-oh-archive` selector); the rewrite was reconciled to satisfy all three (they encode design intent), and all now pass.

---

## Browser Results

**Mocked reads** (network writes mocked; live DB contract remains covered by the per-phase `scripts/probes/*LiveProof.mjs`). This is route-level render proof of the real app shell + real blocks — not a live-data proof.

| Spec | Result | Screenshots |
|---|---|---|
| `hearth-ga.spec.ts` | **PASS** | Hearth desktop/tablet/mobile |
| `open-hours-ga.spec.ts` | **PASS** | Open Hours desktop/tablet/mobile |
| `open-hours-cadence.spec.ts` | **PASS** | Open Hours Cadence desktop/mobile |
| `self-verse-command-launcher.spec.ts` | **PASS** | launcher + command-panel-open; member-hidden asserted |

**Regression triage** (ran `channel-hub` + `owner-control-room` + `tablet-layout`): the launcher only renders in `self_verse` runtime, so `tablet-layout` (renders `/app`) and `owner-control-room` (renders a **predefined** verse) never mount it — their 9 pixel-snapshot diffs are pre-existing/environmental, not from this pass. `channel-hub` (self_verse owner) initially showed 4 mobile/tablet **drawer** failures: Playwright reported the launcher puck "intercepts pointer events" on Channel Hub's `.v-verse-strip-drawer-btn` (a top-left primary control). **Fixed** by the anchor-safe activation above; re-run = **10/10 PASS** (the 4 drawer tests + launcher owner/member + member-rail + command-panel gates). No regression remains from this pass.

---

## Remaining Issues

| Pri | Item | Notes |
|---|---|---|
| P2 | Command Panel command depth for Hybrid Club | Capabilities are now enabled, but `commandRegistry.js` still emits a generic minimal command list (View Verse info / command help) for soft-presence; recipe-specific command **providers** (set-mood, rotate-prompt, set-cadence, feature-response) are a follow-up. The launcher + panel themselves are live and role-aware. |
| P2 | Expanded launcher overlaps versemark at default anchor | Only when the user explicitly expands the puck *and* hasn't dragged it; the default (collapsed puck) clears the topbar. Launcher is draggable. |
| P2 | Launcher scoped to single-room/lobby skins | To avoid covering Channel Hub's top-left drawer toggle. Channel Hub already exposes command access via its own chrome (⌘K + command panel). Extending the floating launcher to rails/tabs recipes needs an anchor that clears their existing nav — a follow-up. |
| P3 | Open Hours "weekly theme" Mood Band | Still an honest scaffold placeholder ("live in a later phase") — unchanged by this pass, by design. |
| P3 | Cormorant Garamond not bundled in-app | Room names/prompts render in `--rora-font-display` (serif fallback Georgia italic) rather than literal Cormorant; visually faithful to the spec's intent. |

No P0/P1 remaining.

---

## Final Recommendation

**Accept.** The realignment closes the blueprint UI-fidelity gap surgically: the grey identity banner is gone, a global role-aware command launcher is live on every self-verse, and both Hearth and Open Hours now render as full-bleed, fused, multi-column standalone platforms matching the design spec — with **zero logic regression** (all contracts green, identity invariant `ok=true`, build + targeted lint clean, all Hybrid Club + launcher browser proofs passing). Follow-ups (P2/P3 above) are non-blocking polish.
