# Variant Layer Phase 4A-R6A — Channel Hub Switchboard Integrated Experience, Accessibility, Responsive & Final Craft Report

**doc_key:** `variant_layer_phase_04a_r6a_switchboard_integrated_experience_report`
**Date:** 2026-07-23
**Repository:** `/home/iamnaym0ri/projects/rora`
**Baseline branch:** `main`
**Baseline commit:** `29a940c695ee466640317282e194dcf522d47e15`
**Executor:** Claude Code Opus 4.8, one context window
**Predecessor:** R0–R5 GREEN; owner accepted the R5B natural-scale screenshots (Switchboard direction locked)
**Successor:** R6B (Codex) final technical certification; then R7 secondary live-channel dock
**Implementation boundary:** Frontend presentation + focus/a11y/responsive craft, deterministic proof, and natural-scale evidence only.
**Production boundary:** Local implementation and proof only. **No commit, push, deploy, migration application, bucket/config change, feature-flag change, authenticated production session, or production mutation.**

---

## 1. Executive verdict

**R6A GREEN — integrated experience, accessibility, responsive behavior, and final visual craft are ready for R6B technical certification.**

The mounted Switchboard was certified as **one interconnected environment** — Mast, Wall/Floor, Stage, composer, People/Material/Reference context, universal Command, and Exit behaving together across keyboard, focus, accessibility, responsive recomposition, long content, degraded states, and system transitions. The two carried R5B follow-ups are closed:

- **Modal focus containment is implemented and browser-proven.** The one context surface now self-detects its modality from its resolved layout and, while modal (overlay/sheet), contains Tab (forward wraps last→first, reverse wraps first→last), keeps focus off `<body>`, and restores the exact trigger on Escape/Close. While docked (≥1300px, non-modal `complementary`) it is **never** trapped.
- **The bounded profile display-name hint mismatch is normalized** at the narrow intent-owner boundary (both `displayName` + `display_name` emitted from one authoritative source; `subaccount_id` preserved as the authority identity).

The integrated **axe** pass (real `@axe-core/playwright`) is **zero serious / zero critical** across Floor, Stage, People, Material, Reference, phone modal sheet, setup, and a degraded state — after fixing **8 real serious color-contrast defects** and **1 minor role defect** that DOM/contract tests could not see. No R0–R5 authority, data, lifecycle, or ownership boundary was reopened; the R4 composer and R5 context behavior are intact; the R7 dock stays inert with a documented insertion seam.

**Evidence labels used:** `SOURCE_VERIFIED`, `CONTRACT_VERIFIED`, `COMPONENT_VERIFIED`, `INTERACTION_VERIFIED`, `FOCUS_VERIFIED`, `KEYBOARD_VERIFIED`, `AXE_VERIFIED`, `ACCESSIBILITY_TREE_VERIFIED`, `RESPONSIVE_VERIFIED`, `VISUAL_VERIFIED`, `BUILD_VERIFIED`, `INHERITED_GREEN`, `R6B_REVIEW_REQUIRED`. (No `SCREEN_READER_SMOKE` — see §12.)

**Do not begin R6B. Do not implement R7. No commit/push/deploy.**

---

## 2. Owner acceptance & predecessor status

- R0 architecture/security GREEN · R1 contracts GREEN · R2 wall summary GREEN · R3 Switchboard GREEN · R4 reliable send + private attachments GREEN · R5A context authority GREEN · **R5B context presentation GREEN, and the owner accepted the R5B screenshots.** The Switchboard direction is therefore **locked**; R6A is a final-craft pass, not a redesign.
- R5B left exactly two bounded follow-ups (its §26): P2 phone/tablet modal focus **containment** (deferred trap) and P3 display-name hint-key difference. Both are closed here (§6).

---

## 3. Baseline, branch & dirty-worktree classification

Branch `main`, HEAD `29a940c6…`. The tree is materially dirty with accepted, largely uncommitted R3–R5 implementation plus user-owned docs. R6A used **path- and hunk-level ownership**; nothing was reset, cleaned, stashed, rebased, amended, force-changed, or checkout-discarded, and no shared file was replaced wholesale.

| Class | Paths |
|---|---|
| **R6A-created (production)** | `switchboard/focusContainment.js` |
| **R6A-created (test/evidence)** | `switchboard/__tests__/focusContainment.contract.mjs`, `tests/visual/switchboard-r6a.spec.ts`, `…/phase-04a-channel-hub-r6a-evidence/**` (12 catalog PNGs + 6 focus/responsive PNGs + `axe-report.json`), this report |
| **R6A narrow modification** (pre-existing **untracked** R3/R4/R5 files) | `switchboard/SwitchboardContextPane.jsx` (modality self-detect + Tab trap + `<div>` role), `switchboard/switchboard.tokens.css` (two text tokens → AA contrast), `runtime/context/contextControlAdapter.js` (display-name normalization) |
| **R6A test-harness extension** | `switchboard/__harness__/ContextHarnessApp.jsx` (optional `?modal=1/0` deterministic override; default = self-detect) |
| **R6A test tooling** (tracked) | `rora-frontend/package.json` + `rora-frontend/package-lock.json` — add **`@axe-core/playwright@^4.12.1`** (+ `axe-core@4.12.1`) as a **devDependency only**; the lockfile delta is confined to those two packages and their transitive deps |
| **Pre-existing R3/R4/R5 + user-owned (preserved, NOT R6A)** | every other dirty path, including all `backend-logic/**` changes and user docs |

**R6A changed ZERO backend source, schema, migration, route, Config Core, Resource Core, profile/Command ownership, or legacy lane.** `SOURCE_VERIFIED`.

---

## 4. Sources read & conflict order

Read and reconciled, in order: `AGENTS.md`; this R6A brief (`docs/parking3.md`); the R5B presentation report; the R5A context authority report; the live production Switchboard source (`switchboard/**`, `runtime/**`, incl. `SwitchboardRuntime.jsx`, `SwitchboardShell.jsx`, `SwitchboardStage.jsx`, `SwitchboardContextPane.jsx`, the three views, `switchboardViewModel.js`, every `switchboard.*.css`); the existing owners (`verseNav.jsx` `OPEN_CHANNEL_HUB_ACCOUNT`/`OPEN_PINNED_PANEL`/`OPEN_COMMAND_PANEL`, `channelHubAccount/` sheet + `helpers.js` `readChannelHubProfile`, `api/verseResourcesCore.js`); the context controller/contract/adapters; the wall roving-tabindex source; both harnesses + all `tests/visual/*.spec.ts`; `playwright.config.ts`; `vite.config.js`; `package.json`.

**Conflict order applied:** this brief & owner decisions → blueprint/decisions → locked R0–R5 contracts → current verified source/tests → accepted reports → older prose. **One source-vs-report clarification found and resolved:** R5B recorded the display-name hint as a live P3 mismatch, but the receiving `readChannelHubProfile` already reads `member.display_name || member.displayName || member.name` — so the hint already resolved; R6A normalized the **emit** side anyway for shape-consistency (§6.2). No authority/schema/ownership conflict arose; no stop condition triggered.

---

## 5. Pre-edit whole-experience map (§8 of the brief)

| Question | Finding |
|---|---|
| Owns the complete Switchboard mount | `SwitchboardRuntime` (one owner); renders one `SwitchboardShell` |
| Owns each request/subscription/timer | wall: `useWallSummary`; composer: `useReliableComposer`; attachments: `useAttachmentAccess`; context: one `useChannelHubContextSystems` controller; online/offline + popstate listeners in the runtime; wall roving state + collapse in the wall; **no poller** |
| Surfaces simultaneously visible per breakpoint | ≥1300: Wall + Stage + **docked** context column. 1000–1299: Wall + Stage + context **overlay**. 620–999: live ribbon + Stage + context **sheet**. <620: sequential Floor/Stage + context **bottom sheet** |
| Modal vs non-modal per breakpoint | ≥1300 docked = **non-modal** (`position:relative`); <1300 overlay/sheet = **modal** (`position:absolute/fixed`) |
| Owns focus on entry/open/switch/close/Exit | shell drives open/close + trigger restoration (`returnFocusRef`); pane owns in-surface focus (close-on-open, concern-switch, modal Tab trap, stray-focus recovery); wall owns roving focus |
| Owns live regions / status wording | stage pending `role=status aria-live=polite`; context state copy in `contextPresentationAdapter.js`; status banner/panel in `SwitchboardStatus` |
| Selected-channel-change while composer/pending/attachment/context open | runtime re-binds scope; composer is target-scoped by the controller; shell closes context + controller clears on scope change (no stale cross-scope content) |
| Which CSS/container-query owner decides composition | `switchboard.responsive.css` `@container sbw` on `.sbw-shell` inline-size (not viewport) |
| Where long content/localization could break | node topic/preview, people names, material titles/filenames, reference excerpts, status text — all clamped; re-stressed at 320 (§10) |
| Current a11y tooling | none present → added test-only `@axe-core/playwright` (§7) |
| R7 insertion seam | Stage-adjacent grid slot between `stage` and `context` areas (§16) |

**System classifications:** `SwitchboardRuntime`/`Shell`/controllers = **REUSE_UNCHANGED**; `SwitchboardContextPane` = **REUSE_WITH_BOUNDED_FIX** (modality + trap); `switchboard.tokens.css` = **PRESENTATION_POLISH** (contrast); `contextControlAdapter.js` = **REUSE_WITH_BOUNDED_FIX** (hint); harness = **TEST_ONLY_EXTENSION**; backend + performance internals = **DEFER_TO_R6B**; secondary dock = **DEFER_TO_R7**.

---

## 6. Bundled R5B follow-up closure

### 6.1 Modal focus containment — CLOSED `FOCUS_VERIFIED` `KEYBOARD_VERIFIED`

**Root gap found:** the pane's `role`/`aria-modal` were driven by a `mode` prop the production shell never set (defaulted to `"pane"`), so the surface was **always** `role="complementary"` even when the responsive layer rendered it as an overlay/sheet — focus modality never matched visual modality, and there was no Tab trap.

**Fix (new `focusContainment.js` + `SwitchboardContextPane.jsx`):**
- The pane **self-detects modality** from its own computed `position` (`absolute`/`fixed` ⟺ overlay/sheet ⟺ **modal**; `relative`/`static` ⟺ docked ⟺ **non-modal**), read in a layout effect and re-evaluated by a `ResizeObserver` on the pane + its `.sbw-shell` container. This binds focus modality to the *actual* visual modality the container queries produced — **no duplicated breakpoint constant, no shell/runtime change.**
- While modal: `role="dialog"`, `aria-modal="true"`, and a **Tab trap** — forward Tab on the last focusable wraps to the first, reverse Shift+Tab on the first wraps to the last, interior moves are left to the browser, and focus stranded on `<body>` (e.g. a removed row) is pulled back to the boundary. A render-time guard also returns focus to the always-present Close control if it ever falls to `<body>`.
- The trap is a **keyboard Tab trap only** — it never hijacks pointer focus, so a non-modal docked pane is never trapped and other overlays (Command) are never fought. It reuses the one sanctioned surface owner; **no new overlay manager or UI framework.**
- Opening any concern focuses a predictable target (Close); switching concerns re-lands focus in the same surface owner; Escape and Close both restore the exact initiating trigger (shell-owned).
- The pane root became a `<div role=…>` (was `<aside>`) so the docked `complementary` landmark and the modal `dialog` role are both clean (resolves the axe `aria-allowed-role` minor).

Browser-proven (§9, §11): phone People/Material/Reference wrap + never-escape; tablet 768 modal; **desktop docked NOT trapped**; concern switching; Escape + Close restoration; denial-while-open no-strand; channel-change-while-open closes without strand; presentation-fallback-while-open leaves no trapped focus.

### 6.2 Profile display-name hint normalization — CLOSED `CONTRACT_VERIFIED`

`mapContextIntentToOwner` now emits **both** the canonical `displayName` and legacy `display_name` hint keys from a single authoritative source (the People snapshot's `displayName`, trimmed), while **`subaccount_id` remains the sole authority identity** the account owner loads by. A blank/absent name emits **neither** key (no empty label). This changed no profile loading, serialization, privacy, or account ownership — only the hint shape at the narrow boundary. The receiving `readChannelHubProfile` already tolerated both shapes, so this is a robustness normalization, not a bug fix. Proven by `focusContainment.contract.mjs` (the normalization block): both keys agree, authority key preserved, no capability-inflating field, hostile label cannot become a control.

### 6.3 Setup cue placement — KEPT (accepted) `INTERACTION_VERIFIED`

The owner accepted the Floor placement and has not requested movement. The integrated audit found **no concrete discoverability/hierarchy failure**: the cue is owner-only, transient, and routes to the one universal Command Panel setup section (browser-re-verified: one `OPEN_COMMAND_PANEL{initialSection:"setup"}`, one Command launcher). It was **not** duplicated into the mast or Stage. One setup control, one Command owner — binding.

### 6.4 Evidence honesty

Distinguished throughout: tests **actually rerun in R6A** (all frontend contracts, full Switchboard Playwright floor, axe, lint, build, bundle isolation) vs **inherited GREEN** (backend/PostgreSQL suites — **not** rerun; R6A changed no backend source) vs unaffected. **No backend or PG suite is claimed as rerun.**

---

## 7. Accessibility tooling & exact evidence `AXE_VERIFIED`

No axe runner existed. Per the brief §10.1, a **test-only** dependency was added: **`@axe-core/playwright@^4.12.1`** (bundling `axe-core@4.12.1`), a `devDependency`, installed with the existing npm/`package-lock.json` (added 2 packages, no production dependency). It runs only inside `tests/visual/switchboard-r6a.spec.ts`; **it is never imported by production source and never enters the `vite build` bundle.** Removal = `npm remove @axe-core/playwright` (§28). Because a real axe engine ran, this report uses `AXE_VERIFIED` honestly.

**axe results — zero serious, zero critical** across all scanned surfaces (full machine report: `…-r6a-evidence/axe-report.json`, regenerated GREEN):

| Scene | Serious/Critical |
|---|---|
| Floor 1440 · Stage 1440 · People 1440 · Material 1440 · Reference 1440 · phone People sheet 390 · setup floor 1440 · permanent-denial state | **0 / 0** |

**Audit → Fix → Re-test (the a11y pass caught what DOM/contract tests could not):**
- **8 serious `color-contrast` defects** (26 distinct failing nodes) on dark surfaces — quiet mono signage, kickers, topics, previews, roles, presence, material/reference meta, tombstone, notice body — measured 2.18–4.14:1 against 4.5:1. Two design tokens were the cause. **Fixed** by nudging `--sbw-text-mute` `#6c7486 → #9298ab` (≥5.9:1 on the lightest surface `#181c24`) and `--sbw-text-faint` `#4b5262 → #878ea1` (≥5.2:1), preserving hue and the dim>mute>faint hierarchy. Re-scan: **0 serious**.
- **1 minor `aria-allowed-role`** (`role="dialog"` on `<aside>`) — **fixed** by making the pane root a `<div>` with an explicit `complementary`/`dialog` role. Re-scan: **0**.

---

## 8. Files changed & ownership

New production source is small and pure: `focusContainment.js` (75 lines — one DOM collector, one pure wrap resolver, one modality classifier). `SwitchboardContextPane.jsx` gained modality self-detection, the Tab trap, the stray-focus guard, and the `<div>` role. `switchboard.tokens.css` changed exactly two text tokens. `contextControlAdapter.js` changed one payload-shape line. `ContextHarnessApp.jsx` gained an optional test-only modal override. No backend, schema, route, or owner changed. Full ledger in §3.

---

## 9. Final mounted surface / controller / focus topology `SOURCE_VERIFIED`

```
Verse.jsx (selectChannelHubPresentation → SWITCHBOARD family only)
  -> SwitchboardRuntime                    ONE live owner
       -> useWallSummary                    ONE wall request + refresh owner
       -> useReliableComposer               ONE reliable composer controller
       -> useAttachmentAccess               deliberate-open only, no URL retained
       -> useChannelHubContextSystems       ONE context controller (lazy, no poller)
       -> resourceClient (Resource Core deliberate open)
       -> SwitchboardShell                  presentational; owns openContext + focus restoration
            -> SwitchboardDomainMast         ONE Command launcher · Exit
            -> SwitchboardWall / Floor        roving-tabindex nav
            -> SwitchboardStage               People/Material/Refer triggers (channel only) · Floor setup cue
            -> SwitchboardComposerFrame        R4 composer (unchanged)
            -> SwitchboardContextPane          ONE context surface — self-modal, dialog/complementary, Tab trap
       -> [R7 seam: Stage-adjacent dock slot — inert, not rendered]
```

Focus owners: **entry/channel-open/context-open/context-close/Exit** → shell (+ trigger restoration); **in-surface focus + modal Tab containment + stray-focus recovery** → pane; **wall roving focus** → wall. One live region per concern; no duplicated autofocus competition; context and Command overlays do not fight (element-scoped keydown, no document-level Escape hijack).

---

## 10. Responsive / zoom / constrained-height `RESPONSIVE_VERIFIED`

Container-query owned; no permanent right rail; `documentElement.scrollWidth - clientWidth ≤ 1` asserted at every case with context open:

| Case | Result |
|---|---|
| 1440 / 1280 / 1024 / 768 / 390 / 320 | ✓ no horizontal overflow; modality matches layout |
| 200% zoom (640px container) | ✓ recomposes to the phone-equivalent modal sheet; no overflow |
| Constrained height 390×480 | ✓ mast, composer, one Command launcher, and the modal Close all reachable; no overflow |
| Long-content stress 320 (long room/channel/topic/filename) | ✓ wraps/truncates; no overflow |

Evidence PNGs: `resp-zoom-200-modal`, `constrained-390x480-modal`, `longcontent-320-material`, plus the catalog (§15).

---

## 11. Complete interaction journeys `INTERACTION_VERIFIED` `FOCUS_VERIFIED` `KEYBOARD_VERIFIED`

- **First entry / Floor:** domain + Floor hierarchy clear; no context request before explicit open; setup cue owner-only; open a channel → Stage + composer primary; Command + (Exit owner) reachable.
- **Channel traversal:** moving channels closes context and clears controller state (no stale cross-scope content); focus not stranded.
- **Context multitasking:** open People → switch Material → switch Reference within one surface; concern switch keeps coherent focus; cached reopen within freshness (inherited R5B request-count proof) — no redundant request.
- **Modal focus containment:** phone People forward wrap + reverse wrap; phone Material + Reference full-ring containment; tablet 768 modal; **desktop docked NOT trapped**; Escape + Close restoration; denial / channel-change / presentation-fallback while open never strand focus.
- **Keyboard:** wall exposes exactly **one** roving `tabindex=0`; Arrow/Home/End move it; **Enter** on a node opens the Stage; composer **Shift+Enter** inserts a newline while a context surface stays mounted (composer untouched).
- **Owner setup:** cue → one Command Panel setup section; member sees nothing; one Command owner.
- **Degraded environment:** stale-with-data banner + one retry; permanent denial clears + no retry loop; rate-limit bounded; each honest and calm (inherited R5B state matrix, re-scanned by axe here).
- **Exit / fallback:** legacy presentation fallback reachable; the Switchboard unmounts cleanly with context open (no trapped focus, nothing thrown).

---

## 12. Screen-reader posture (honest scope)

Performed: **automated axe rule verification** (`AXE_VERIFIED`), **accessibility-tree / role-state inspection** (`ACCESSIBILITY_TREE_VERIFIED` — roles `dialog`/`complementary`, `aria-modal`, `aria-labelledby`, `aria-expanded`/`aria-pressed` on triggers, landmark `nav`/`main`, heading `h2` labels, accessible names on every control), and **keyboard proof** (`KEYBOARD_VERIFIED`). **No full assistive-technology matrix was run** — this report does **not** claim `SCREEN_READER_SMOKE`. A real NVDA/VoiceOver smoke pass is flagged for R6B / production acceptance (§18).

---

## 13. Visual craft audit `VISUAL_VERIFIED`

Natural-scale captures (§15) audited for alignment, spacing rhythm, density, typography hierarchy, truncation, icon/label consistency, active/selected + focus styling, empty/skeleton geometry, status/error hierarchy, presence grouping, unread emphasis, wall scanability, Stage readability, composer integration, context-pane relationship, Material↔Reference distinction, setup placement, mobile sheet proportions, overlay depth, scroll ownership, dark-surface contrast, and ember-accent restraint. The accepted R5B direction is intact — dark-neutral layered surfaces, restrained ember, Space Grotesk / IBM Plex identity, high density with strong hierarchy. **The one presentation change is the contrast bump (§7)** — a legibility correction within the accepted palette, not a restyle. No mast/Floor/Stage/composer/global-nav redesign.

---

## 14. Listener / timer / subscription continuity

R6A added listeners only in the pane, all disposed: the modality `ResizeObserver` (pane + shell) and a `window` resize handler are disconnected on close/unmount; the Tab trap is an element-scoped React `onKeyDown` (no global listener); the stray-focus guard is a render-time check (no listener). No new poller, transport, cache, store, overlay manager, or persisted state. The one wall/composer/attachment/context controller each remain singular. `R6B_REVIEW_REQUIRED` for the final quantitative listener/rerender accounting (§18).

---

## 15. Natural-scale evidence catalog

Path: `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r6a-evidence/`

| File | Frame |
|---|---|
| `01-floor-empty-first-entry-1440.png` | Floor, first entry |
| `02-stage-populated-1440.png` | Populated Stage |
| `03-people-docked-1440.png` · `04-material-docked-1440.png` · `05-reference-restricted-1440.png` | Docked context (People / Material / Reference w/ restricted tombstone) |
| `06-owner-setup-floor-1440.png` | Owner setup cue on the Floor |
| `07-people-stale.png` · `08-people-denied.png` | Degraded states (stale-with-data, permanent denial) |
| `09-phone-stage-composer-390.png` · `10-phone-people-modal-390.png` · `11-phone-reference-modal-390.png` | Phone Stage/composer + phone modal sheets |
| `12-focus-visible-wall-node-1440.png` | `:focus-visible` ring on a wall node |
| `focus-390-people-modal-trap.png` · `focus-1440-people-docked-nonmodal.png` | Modal trap vs docked non-modal |
| `resp-zoom-200-modal.png` · `constrained-390x480-modal.png` · `longcontent-320-material.png` | Zoom / constrained-height / long-content |
| `axe-report.json` | Full machine accessibility report (0 violations) |

---

## 16. R7 secondary-dock seam map (preserved, NOT implemented)

R7 will add one compact companion channel beside the primary Stage. R6A keeps it **absent/inert**. The sanctioned seam:

- **Insertion point:** a new grid area between `stage` and `context` in `.sbw-body` (`switchboard.shell.css` / `switchboard.responsive.css`). At ≥1300 the grid becomes `wall | stage | dock | context`; the dock is a narrow Stage-adjacent column, never replacing the Stage.
- **Layout/container-query owner:** the same `@container sbw` on `.sbw-shell` inline-size that owns every current band — R7 adds bands, it does not introduce a JS viewport check.
- **Data/authority:** the dock must **observe a second channel through the existing canonical chat authority + presence source** (the wall/stage controllers) — no new store, poller, transport, or presence source.
- **Composer:** the dock is **read-forward by default** — no second composer; posting stays the one reliable composer on the primary Stage.
- **Read/unread:** explicit, reusing the wall's unread semantics; never silent auto-read.
- **Coexistence:** allowed wide-desktop combos = Stage+dock, Stage+context, and Stage+dock+context only if width permits; **mobile/tablet must collapse or suspend the dock** (it must not compete with the single modal context sheet).
- **Invariants R7 must not violate:** one context surface + its modal focus containment; one Command owner; one Exit; the shell-owned trigger-focus restoration; `documentElement` overflow ≤ 1 at every band; no second controller/transport.

No speculative dock runtime code was added (no neutral slot was necessary to prevent later damage).

---

## 17. Tests & results

**R6A-authored / rerun:**
- `focusContainment.contract.mjs` — **13/13** (pure wrap resolver, modality classifier, display-name normalization).
- All Channel Hub frontend contracts — **26 files GREEN** (incl. the new one; `composerBundleIsolation` 27/27 accounts for the new production module import; `contextSystems` 8/8 and `switchboardContextMount` 23/23 confirm the display-name change is backward-compatible).
- `tests/visual/switchboard-r6a.spec.ts` — **26/26 GREEN**: modal focus containment (10), axe (1), keyboard journeys (3), responsive/zoom/constrained/long-content (9), evidence catalog (3).
- Full Switchboard Playwright floor (`switchboard-r3a` + `-r3b` + `-r4b` + `-r4b-evidence` + `-r5b` + `-r6a`) — **166/166 GREEN** (R3A 30 · R3B 31 · R4B 20 · R4B-evidence 34 · R5B 25 · R6A 26); R3/R4/R5 not regressed by the `<div>` role or contrast tokens.
- ESLint on all changed `channel-hub/**` files — **0 errors**. Production `vite build` — **GREEN**. Bundle/source isolation — **GREEN** (no axe/harness/fixture marker in `dist`).

**Inherited GREEN (NOT rerun — R6A changed no backend source):** all backend/PostgreSQL proofs (wall summary, reliable send, private attachment, R5A context contract 10/10 + PG `migrationRequired:false`), the universal Command provider/registry, and Resource Core backend suites — last GREEN in R2/R4/R5A. `INHERITED_GREEN`.

---

## 18. Findings by severity · residual risk · R6B handoff

- **P0/P1:** none.
- **P2:** none open (modal focus containment — the standing R5B P2 — is now implemented and browser-proven).
- **P3 (accepted / for R6B):** setup cue stays on the Floor (accepted by owner); a resumed-into-channel owner sees it only on visiting the Floor — bounded, no duplication added.
- **Residual risk / `R6B_REVIEW_REQUIRED`:** real assistive-technology smoke (NVDA/VoiceOver) not performed; quantitative performance / rerender / listener-leak accounting deferred to R6B; the modality `ResizeObserver` is a small presentation-layer subscription for R6B to confirm under stress; state races were deterministically simulated, not observed under real network.

**Exact R6B handoff:** final file ledger (§3); mounted topology (§9); active owners (§14); test commands — `node <each>.contract.mjs`, `npx playwright test tests/visual/switchboard-r6a.spec.ts` (+ full floor), `npm run build` + isolation contracts, `npx playwright test -g "automated accessibility"`; accessibility results + limitation (§7, §12); evidence paths (§15); harness entrypoints (`switchboard-context-harness.html?...&modal=1`, `switchboard-integration-harness.html`); unresolved findings (this §); performance observations (§14, none blocking); inherited-vs-rerun ledger (§17); R7 seam (§16); production prerequisites known-but-not-executed (apply R4 SQL, flags — **not** done here).

---

## 19. Experience-performance observations

No experience-level regression observed at natural + dense fixtures: no visible loading flash on context open (lazy, one skeleton), no duplicate skeletons, no scroll jump on concern switch, modal open/close is immediate, composer stays responsive with context open. No eager loading or speculative caching was added to fake speed. Quantitative certification → R6B.

---

## 20. Privacy / authority continuity `CONTRACT_VERIFIED`

Every R6A change preserved: no client authority inference (a display label still cannot become a capability — proven); `subaccount_id` remains the authority identity; no private profile field / email / avatar or storage URL / signed capability / bucket / token / restricted content / author leak in props, accessible names, `data-*`, or the new hint payload; no fixture/harness/axe marker in the bundle; no local/session storage; the `<div role=dialog>` exposes no hidden content through accessible names (the tombstone stays authorless). Contrast tokens are visual only.

---

## 21. Regression floor summary

| Suite | Result | Rerun? |
|---|---|---|
| Channel Hub frontend contracts (26 `.mjs`) | GREEN | rerun |
| `focusContainment.contract.mjs` | 13/13 | rerun (new) |
| Full Switchboard Playwright floor (R3A 30 · R3B 31 · R4B 20 · R4B-evidence 34 · R5B 25 · R6A 26) | 166/166 GREEN | rerun |
| axe (serious/critical) | 0 / 0 | rerun (new) |
| ESLint (changed files) | 0 errors | rerun |
| `vite build` + bundle isolation | GREEN | rerun |
| Backend / PostgreSQL proofs | GREEN | **inherited** (no backend change) |

---

## 22. Deviations & bounded fixes (Audit → Test → Fix → Re-test)

1. **Modal role/aria never activated in production** (mode prop unset) → pane self-detects modality from computed position; role/aria + Tab trap follow. Browser-proven.
2. **8 serious color-contrast defects on dark surfaces** → two text tokens bumped to AA (hue + hierarchy preserved). axe re-scan 0 serious.
3. **1 minor aria-allowed-role** (`aside`+`dialog`) → pane root `<div>` with explicit role. axe re-scan 0.
4. **Display-name hint shape inconsistency** → emit both keys from one source; contract-proven; authority key preserved.

All bounded presentation/test corrections; none touched authority, schema, or owners.

---

## 23. Rollback / removal posture

Fully reversible, no production impact:
- **Focus containment:** delete `focusContainment.js`; revert `SwitchboardContextPane.jsx` to the R5B `<aside role/mode>` version.
- **Display-name normalization:** revert the one payload block in `contextControlAdapter.js`.
- **Contrast tokens:** restore the two `--sbw-text-*` values in `switchboard.tokens.css`.
- **Harness/tests/evidence:** drop `switchboard-r6a.spec.ts`, `focusContainment.contract.mjs`, the `?modal` param in `ContextHarnessApp.jsx`, and `…-r6a-evidence/`.
- **Test tooling:** `npm remove @axe-core/playwright` (reverts `package.json` + `package-lock.json`).

No database, migration, bucket, flag, or production rollback exists. R3–R5 functionality and all user-owned dirty work are untouched.

---

## 24. No-commit / no-push / no-deploy / no-production statement

No commit, push, branch, tag, deploy, migration, DDL/DML, bucket/config provisioning, feature-flag change, authenticated production UI session, or any production mutation was performed. All proof was local against ephemeral dev servers, in-memory fixture transports, Playwright route mocks, and real `axe-core` in a headless browser. The working tree is left dirty with the exact ledger in §3.

---

## 25. R6A recommendation & stop statement

**R6A GREEN — integrated experience, accessibility, responsive behavior, and final visual craft are ready for R6B technical certification.** R6A does not close R6 by itself.

Stopping here for R6B. **Not beginning R6B. Not implementing R7. No commit, push, deploy, migration, provision, flag change, or production mutation.**
