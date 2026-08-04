# Global Design Studio production-refinement visual/UX + logic recon

Date: 2026-08-02

Execution key: `global_design_studio_production_refinement_visual_ux_logic_recon`

Repository revision: `9ba86246ee5c6268e1ccfb835d26352107c189ee`

Production canary context: Verse 151 (`chatc`), owner-confirmed launch; no live write or authenticated recon request made

## Executive verdict

**VISUAL_RECON_COMPLETE**

**LOGIC_YELLOW**

The Studio is a valid full-screen, contract-driven editing product whose current visual composition is not production-ready. Exact current-source captures did **not** reproduce document-wide horizontal overflow or a single unwrapped preset row: every required viewport had `documentElement.scrollWidth === clientWidth`, and the current grid wrapped to two, three, or four rows. Those owner-supplied symptoms are an audit mismatch with this revision, not facts to preserve. The current revision nevertheless has two release-blocking responsive failures:

- At 768×1024 in Presets, the Studio root grows to 1,140 px while remaining `overflow:hidden`; the action bar starts at y=1,092 and cannot be reached.
- At 320×568 while editing Channel cards, the preview consumes 434 px, the inspector collapses to 7 px, its scroll body is placed at y=671 with only 16 px height, and the root's hidden scroll height becomes 687 px. Property editing is not meaningfully reachable. Entering Presets at this width separately grows the hidden root to 941 px and moves the action bar to y=896.

The independent logical review found one P1 current-rule rollback defect. Dry-run correctly re-resolves every surface after a cross-surface change, but rollback re-resolves only surfaces present in stored deltas. A historical `verse_shell.compactBackground` value was accepted by the rollback validator even though resolving the same document for Stage rejects the frozen 4.5:1 `stage.channelTitleColor` relationship. The durable database mutation remains atomic and there is no privacy exposure, but a rollback can commit presentation intent that is invalid under the current frozen semantic rules. Per the recon stop condition, review and close L-001 before visual implementation begins. Claude Design exploration can proceed, but it must not encode that behavior as truth.

Two additional P2 logic/interaction gaps are bounded: the preview picker hides 3 of 7 declared frames and 13 of 20 declared states; and target-authority request failure is swallowed without an explicit unavailable state. The latter is latent for the present Channel Hub contract because all eight surfaces are Verse-scoped.

Status accounting:

- **Fixed:** none; implementation was forbidden.
- **Partially fixed:** none by this execution. Existing source already rejects the old screenshot's document-wide horizontal/single-row assumptions, but severe vertical/reflow failures remain.
- **Deferred:** all V-### redesign/implementation work and all L-### closure work.
- **Audit mismatches:** supplied horizontal-overflow/single-row symptoms versus current grid; brief wording of “six paint-capable coordinates” versus four paint properties in the current frozen 14-coordinate production contract; known `TESTING` canary state was not independently re-read because doing so required a live owner session not available to this execution.

## Safety, ownership, and worktree

The starting branch was `main`; `HEAD` and `origin/main` were both `9ba86246ee5c6268e1ccfb835d26352107c189ee` (`design studio fixes.`). The pre-existing worktree change was `M docs/parking3.md`; it is user-owned and was neither edited nor reverted.

This execution added only this report and the new recon evidence directory. It did not edit product code, CSS, tests, the accepted blueprint, frozen contract/catalog, migration, configuration, or historical evidence. It did not perform a production request or SQL statement, Design Studio dry-run/Apply/rollback, profile or Resource mutation, binding transition, commit, push, PR, deployment, restart, or environment change. The PostgreSQL proofs used non-persistent embedded clusters under `/tmp`, localhost-only, and shut them down.

The production build rewrote ignored `rora-frontend/dist` output as part of verification; it created no tracked product diff.

## Sources read and conflict handling

The review followed the required conflict order: current owner direction; executable source/current safe browser behavior; exact contract and authority; accepted functional DS-R3 semantics; reports; stale visual prose.

Primary sources:

- `AGENTS.md` through EOF and `docs/parking3.md` through EOF.
- Git branch, revision, status, relevant diffs, and current production build output.
- Accepted DS-R3 standalone blueprint: `docs/parking.html`, used for functional obligations only because current owner direction rejects its geometry as refinement authority.
- `variant-layer-global-design-studio-ds-r3-implementation-report.md` and accepted DS-R3 evidence.
- `variant-layer-global-design-studio-ds-r4-authority-persistence-apply-report.md`.
- `variant-layer-design-studio-ds-rp-channel-hub-ten-preset-report.md`.
- `ds-r5-channel-hub-real-shape-contract-freeze-report.md` and DS-R5 closure evidence.
- `channel-hub-live-design-studio-profile-legacy-investigation-2026-08-02.md`.
- `channel-hub-live-integration-correction-closure-2026-08-02.md`; its closure was `CODE_GREEN / LIVE_CANARY_PENDING`, and current owner direction supplies the later successful-launch fact.
- Frozen frontend/backend Channel Hub Shape Contract, registry catalog, target/Resource authorities, Design Studio service, rollback validator, Config Core rollback path, runtime projection, shell/Command launch, every production Studio component/registry/loader/style/state owner, owning tests, browser harness, and production bundle isolation.

Conflict resolutions:

1. **Old visual authority:** DS-R3's semantics remain useful; its panel geometry does not constrain Claude Design.
2. **Supplied screenshot prompts:** exact current captures reject document-level horizontal overflow, clipped close, and a one-row gallery. They confirm poor hierarchy, tiny type, weak region distinction, excessive canvas void, and a gallery that competes for height.
3. **Paint count:** the historical synthetic DS-RP contract had six paint-capable coordinates. The current frozen production contract has four: `hubBackground`, `floorBackground`, `cardBackground`, and `stageBackground`. Claude must use the current 14-coordinate truth.
4. **Live versus fixture:** no authenticated owner session was available or requested. Current production contract materialization in the safe harness plus the production-shaped Channel Hub browser seam was sufficient to certify source behavior. The report labels the unreproduced live screenshot facts as audit mismatches rather than inventing deployed geometry.

## Current production topology and state ownership

The real launch path is: server-issued descriptor → Command runtime provider → exact numeric/binding launch gate → full-screen overlay payload → lazy runtime host → one Bootstrap per generation → sealed contract/catalog revalidation → materialization → generic overlay. Closing emits `CLOSE_OVERLAY` and returns focus to `[data-role="verse-command-launcher"]` on the next animation frame.

| Region | Owner and selectors | Purpose / input → output | Current geometry, visibility, and focus | Current defects / redesign boundary |
|---|---|---|---|---|
| Command launch and return | `commands/providers/runtimeCommands.js`, `channelHubDesignAuthority.js`, `verseNav.jsx`, `designStudioRuntimeHost.jsx` | Exact owner descriptor + numeric Verse + exact binding → one `OPEN_DESIGN_STUDIO` overlay; close → Command launcher focus | Full-screen shell is `100vw × 100dvh`; browser seam proved one Bootstrap and exact return | **Locked:** authority, exact coordinate, full-screen intent, focus return. **Free:** launch affordance styling and transition |
| Overlay host | `Verse.jsx` `.v-overlay-root`, `.v-overlay-panel--design-studio` | Overlay state → modal dialog containing lazy Studio | Dialog/host occupies viewport; panel padding/border/radius removed; overflow hidden | Existing shell semantics stay; chrome and internal composition may be replaced |
| Production runtime | `runtime/DesignStudioRuntime.jsx` | descriptor, Bootstrap, catalog, target pages → contract/materialized model/persistence adapter | Loading/error notice replaces shell until exact Bootstrap parses; target pages load on surface demand | Target failure is silent (L-003). Runtime and authority boundary are locked; notice composition is free |
| Root and header | `DesignStudioOverlay.jsx`, `StudioHeader.jsx`; `.st`, `.st-head`, `.st-close` | Verse/recipe/draft/issues/history → identity, status, undo, redo, compare, close | 50 px desktop/46 px phone; close is 30×30 and remains in viewport at all targets | Dense 7.5–13.5 px labels and sub-44 actions. Semantics locked; organization and visual language disposable |
| Design map | `ContractDrawer.jsx`; `.st-drawer`, `.st-dscroll`, `.st-item` | materialized ordered surfaces, counts, issues → section navigation | 236 px desktop; 118 px tablet/collapsed; off-canvas at zoom; full-width list on phone; roving arrow-key navigation | Dense scan, 26 px tablet rows; closed zoom drawer remains tabbable. Surface order/count truth locked; drawer/rail pattern free |
| Preset browser | `PresetBrowser.jsx`; `.st-preswrap`, `.st-presrow`, `.st-pcard` | canonical base + ten contract presets → atomic local preset selection | Auto-fill grid, min card 148 px (132/120 phone); content-height region; each mini preview is 74 px | V-001, V-004, V-005, V-008. Preset semantics/provenance locked; gallery form, placement, paging, disclosure free |
| Frame/state navigation | `PreviewCanvas.jsx`; `.st-ptools`, `.st-seg` | preview definition + selected frame/state → view-model-only preview selection | Wrapped segmented controls above canvas; 18–20 px high buttons | Only 4/7 frames and 7/20 states materialize (V-007/L-002); chip density crowds phone/zoom. Semantic values locked; navigation pattern free |
| Preview isolation | `PreviewCanvas.jsx`, `RegistryPreviewBoundary.jsx`, literal production preview loaders; `.st-canvas`, `.st-bench`, `.st-spec` | exact binding + sanitized view model + literal preview key → deterministic specimen | Canvas is remaining flex area; bench clips overflow; `BenchFit` shrinks only, floor 0.45; compare renders base/draft pair | Preview scale bears little relation to canvas; can collapse to 35 px at zoom. Fixture-only/mutation-free boundary locked; size/placement free |
| Inspector and target | `Inspector.jsx`, `RegistryControlBoundary.jsx`; `.st-insp`, `.st-ihead`, `.st-ibody`, `.st-grp`, `.st-prop` | section, targets, resolved provenance, controls → validated set/delete operations | Desktop fixed initial 308 px with 220–460 resize; horizontal groups above 900 px, stacked below; body owns scroll and is a tab stop | At 320 it collapses to 7 px. Zero-property surfaces yield no useful editor explanation. Contract compatibility/provenance locked; panel/sheet/tabs/accordion form free |
| Control families | `controls/*`, literal control loaders | schema/view model → bounded operation or zero operation | Production Channel Hub actively uses solid color, paint surface, typography family, and length range; registry has 15 production-safe definitions | Many 14–24 px inputs and 21 px swatches. Value bounds, keyboard twins, exact operation semantics locked; visuals/grouping free |
| Action and status | `DraftActionBar.jsx`; `.st-bar`, `.st-barbtn` | dirty/issues/online/persistence state → discard, review, recovery, Apply confirmation | 48 px desktop / 45 px phone footer, flex-none at workspace end | V-001 makes it unreachable at 768 Presets and 320 Presets. Actions and truthful state locked; placement/sticky treatment free |
| Dialogs | `DraftActionBar.jsx`; `.st-scrim`, `.st-dlg` | dirty-close or dry-run review → keep/discard or confirm Apply | Centered 380 px, capped to viewport; traps focus; Escape returns | Behavior passes; type/touch scale remains dense. Confirmation and exact recovery semantics locked; presentation free |
| Responsive shells | `DesignStudioOverlay.jsx`, `designStudio.responsive.css` | width class → desktop, tablet, zoom, phone composition | JS breaks at 599/768/1024; CSS additionally at 340/900/1040 | Breakpoint ownership is split and several allocations fail. Capabilities must remain; breakpoint and composition strategy may be replaced |

The overlay owns section, local draft/history/future, frame, preview state, compare, dialogs, phone stage, drawer/collapse, inspector height, persistence state, online state, and one idempotency key. The runtime owns Bootstrap generation, contract/catalog/registries, demanded target pages, target request cancellation, and the persistence adapter. Server code remains sole authority for eligibility, targets, Resources, dry-run, Apply, CAS/idempotency, rollback, and runtime projection.

## Viewport geometry and overflow

All measurements use application viewport coordinates, not browser chrome. “Document H” is `clientWidth/scrollWidth`; “root Ht” is `clientHeight/scrollHeight`. The action result refers to the Studio footer's Apply/review position, even when disabled in a clean fixture.

| Viewport / state | Document H; root Ht | Key measured regions | First owning failure / action reachability |
|---|---|---|---|
| 1920×1080 Presets | 1920/1920; 1080/1080 | drawer 236; canvas 1684×614; composition specimen 488×406; preset region 1684×368, two rows; bar y=1032 | No root overflow. Large canvas void and 368 px gallery compete; action reachable |
| 1920×1080 Channel cards | 1920/1920; 1080/1080 | canvas 1684×665; specimen only 185×265; inspector 308, scroll body 257/388 | No root overflow; preview hierarchy poor; action reachable |
| 1440×900 Presets | 1440/1440; 900/900 | canvas 1204×434; transformed composition 366×304; gallery 368, two rows | No root overflow; preview and gallery nearly equal vertical weight; action reachable |
| 1440×900 Channel cards | 1440/1440; 900/900 | canvas 1204×485; specimen 185×265; inspector 308 | No root overflow; action reachable |
| 1280×800 Presets | 1280/1280; 800/800 | canvas 1044×334; transformed composition 244×203; gallery 368, two rows | No root overflow; gallery is taller than canvas; action reachable |
| 1280×800 Channel cards | 1280/1280; 800/800 | canvas 1044×385; specimen 172×247; inspector 308 | No root overflow; action reachable |
| 1024×768 Presets | 1024/1024; 768/768 | canvas only 788×133; composition natural 486×404 is clipped/scaled into a shallow bench; gallery 788×537, three rows | No root overflow, but intrinsic preset height starves the primary preview; action reachable |
| 1024×768 Channel cards | 1024/1024; 768/768 | canvas 788×353; specimen 150×215; inspector 308 | No root overflow; action reachable |
| 768×1024 Presets | 768/768; **1024/1140** | 118 rail; canvas 650×390 (`min-height:40%`); gallery 650×652, four rows; bar y=1092–1140 | **Blocker:** `.st--tablet .st-canvas` minimum + content-sized preset region + flex-none footer exceed hidden root; action unreachable |
| 768×1024 Channel cards | 768/768; 1024/1024 | canvas 650×609; inspector 308; body 216/562 | Fits root; inspector scroll is dense but action reachable |
| 390×844 section list | 390/390; 844/844 | phone two-stage list; 14 sub-44 targets; footer y=799 | Fits; action reachable |
| 390×844 Channel cards | 390/390; 844/844 | canvas 390×434; specimen 181×260; inspector 283, body 160/600 | Fits, but nested editor scroll and tiny controls; action reachable |
| 390×844 entered Presets | 390/390; 844/844 | preset grid y=761, height 990 inside a **53 px** scroll viewport; bar y=799 | Technically reachable, perceptually near-collapsed gallery; action reachable |
| 320×568 section list | 320/320; 568/568 | phone list; footer y=523 | Fits list stage; action reachable |
| 320×568 Channel cards | 320/320; **568/687** | canvas 320×434; inspector **7 px**; inspector body y=671, height **16/626**; footer y=523 | **Blocker:** fixed/natural phone canvas and wrapped toolbar consume the workspace; editor content is clipped behind footer/root |
| 320×568 entered Presets | 320/320; **568/941** | grid y=882, height 1045 inside 28 px viewport; bar y=896–941 | **Blocker:** action is outside the viewport and root cannot scroll |
| 200% equivalent: CSS 720×450 | 720/720; 450/450 | canvas **35/152**; specimen 185×265 outside clipped bench; inspector 308; footer 48 | Preview effectively disappears. Closed drawer items at x=-228 remain in tab order; action reachable |
| 1440×900 reduced motion | 1440/1440; 900/900 | geometry equals ordinary 1440 Presets | Reduced-motion CSS removes transitions/animations; action reachable |

The geometry ledger's raw “overflow owner” lists include intentionally clipped miniature preview descendants. The release verdict is based on the first causal owner and task reachability, not raw descendant counts. No required viewport has document-wide horizontal overflow. The close control remains inside the viewport at every target, but its 30×30 target is undersized.

## Responsive behavior

| Mode | Current rule | Current behavior | Verdict |
|---|---|---|---|
| Desktop ≥1024 | 236 px rail; flex canvas; 308 px resizable inspector; horizontal groups | Stable containment at 1280–1920, but natural-scale surface specimens remain tiny and Presets can dominate height by 1024 | Functional, visually weak |
| Tablet 768–1023 | 118 px labelled rail; canvas `min-height:40%`; groups stack below 900 | Surface edit fits at 768; Presets exceeds viewport by 116 px and loses actions | Fails task completion in Presets |
| Zoom 600–767 | Drawer transformed off-canvas; inspector stacks; no phone staging | At CSS 720×450, fixed inspector/footer reduce canvas to 35 px; hidden drawer is still keyboard reachable | Fails preview and focus reflow |
| Phone ≤599 | Two-stage list/edit; canvas `flex:none; min-height:238px` (210 ≤340); inspector flexes; controls wrap | 390 barely supports surface edits; 320 preserves preview/footer by collapsing editor and Presets/action below the viewport | Fails 320 task completion; squeezed rather than fully recomposed |

Scroll ownership is fragmented: drawer scroll, preset-region scroll, inspector-body scroll, and the root's hidden overflow coexist. The primary rule for the redesign should be one intentional task scroll owner per responsive composition, with any secondary preview/control scroll explicitly bounded and keyboard reachable.

## Complete state and journey catalog

| Journey/state | Evidence and outcome | Classification |
|---|---|---|
| Open from Command / close | Production-shaped browser test launched numeric Verse 151, made one Bootstrap, suppressed legacy design, and restored Command focus | Product capability locked; visual shell free |
| Recipe default + ten official presets | Base, Basalt, Ember Court, Foundry, Kiosk, Meridian, Midnight, Porcelain, Signal, Terrace, Vellum all selected with truthful local-preview status; no persistence calls | Logic green; browsing UX V-001/V-004/V-008 |
| Every surface | Presets plus ordered surfaces: Verse shell 3, Verse identity 2, Floor 1, Channel cards 4, Stage 3, Composer 0, Context islands 1, Member profile 0; all registered previews loaded without page error | Logic green; zero-property IA V-009 |
| Frames | Registry declares desktop 1280/1440, tablet 768/1024, phone 320/390, zoom 200. Direct requests all render; UI exposes only desktop 1440, tablet 768, phone 390, phone 320 | Mixed V-007/L-002 |
| States | Registry declares 20. Direct requests all pass the envelope; UI exposes only default, selected, unread, dense, private, empty, posting-disabled. Thirteen have no selectable button | Mixed V-007/L-002 |
| Active control families | Production Channel Hub uses solid color, paint surface, typography family, and length range. Local fixtures and contracts also exercised all 15 registered families, bounded values, resets, unsupported controls, and unavailable Resource | Logic green; density/touch V-005 |
| Draft provenance | Clean, custom, preset, preset-modified, inherited/base, per-property reset, section reset, invalid and contrast-blocked states retain truthful labels; invalid input emits zero operation | Logic green |
| Undo/redo/compare | Keyboard and button boundaries pass; preset is one history entry; slider gestures coalesce; compare reads base and draft side by side | Logic green; toolbar hierarchy open to redesign |
| Paint | Solid/linear/radial, 2–5 stops, keyboard and numeric twins, focal point, 360→0, 361 invalid, analytic interior contrast, indeterminate alpha all pass owning suites | Logic green; editor visual form free |
| Targets | Pages/cursors are demanded per surface, bounded, stale-response suppressed, and server validated. Current frozen contract uses Verse targets only | Server logic green; explicit failure UI L-003 |
| Resource | Production authority uses stable same-Verse IDs, visibility/clean checks, batch resolution, and never returns/stores URLs. Current contract has no Resource property; synthetic unavailable state remains calm and zero-operation | Logic green for authority; future UI must preserve available/unavailable states |
| Dry-run/Apply | Fixture/mock browser covers review, focus trap, explicit confirmation, pending, accepted/replayed, revision conflict, rate limit, offline, and preserved draft. Backend proves repeated authority, zero-write dry-run, atomic Apply, CAS/idempotency | Logic green |
| Dependency/general failure | Source maps dependency, stale binding, invalid target/Resource, idempotency mismatch, offline, and error to preserved-draft messages; missing preview/control/loader degrade locally | Logic green except target read silence L-003 |
| Rollback | Contract/target/Resource gates exist and Config Core commit is atomic; independent cross-surface probe fails current-rule completeness | **Logic P1, L-001** |

Canonical novice path is currently 1) open; 2) Presets is selected by default; 3) select a preset or surface; 4) choose frame/state; 5) choose target where applicable; 6) edit; 7) inspect local provenance/issues; 8) review; 9) confirm Apply. The steps are logically reversible, but their spatial relationship breaks at tablet/phone and first-open emphasis makes Presets look like the product rather than one starting strategy.

## Visual-system and token inventory

| Role | Current source truth | Assessment |
|---|---|---|
| Chrome surfaces | `--st-shell #08090c`, panel `#0b0c10`, panel-2 `#0d0f14`, bench `#0b0d12`, header/footer `#0a0b0f`, input/card literals `#101218/#12141b/#171b24/#1b2029` | Restrained dark family, but many near-duplicate literals are not role tokens and region boundaries become indistinct |
| Lines/text | line alpha .10, soft .055; text `#eaedf3`; dim/mute/faint alpha .78/.64/.54 | Comments document 4.5:1 floor; axe finds no contrast violation. Hierarchy depends on very small size/uppercase more than robust scale |
| Semantic accents | ember `#f07a4b` selection/dirty/primary/focus; rose `#e0616e` invalid; gold `#dcab5e` warning/fixture; iris `#9aa0ec` preset/recipe; green `#84d6a4` success | States are not color-only, but ember carries too many roles and chrome competes with user preview color |
| Typography | IBM Plex Sans body; Space Grotesk display; IBM Plex Mono metadata; 6.5–15 px chrome, mostly 7–9 px mono uppercase; 12.5 px root/1.45 | Minimum measured 6.5 px Presets and 7 px editor. Letter spacing .08–.20em amplifies density; below a durable UI reading scale |
| Radius | Repeated 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, and pill 99 px | Too many adjacent radii for the simple hierarchy; mostly hardcoded |
| Spacing | Dense 2–18 px local gaps/padding; preview bench 26 px; dialog 18–20 px; inspector groups 8–12 px | No explicit spacing scale; duplicated literals and dense metadata weaken rhythm |
| Elevation | Preview 0 18 50 / .5; zoom drawer 14 0 40 / .55; dialog 0 24 70 / .7 | Clear modal layers, but preview shadow gives tiny specimens disproportionate emphasis |
| Focus | 2 px ember outline, 1 px offset, 6 px radius | Visible when in bounds; full-width focusables clip the outline and hidden/clipped content remains focusable |
| Motion | Zoom drawer transform 140 ms `ease`; global reduced-motion rule disables all transitions/animations | Small and restrained; reduced motion is correct. Later design may establish a coherent token set |
| Breakpoints | JS 599/768/1024; CSS 340/900/1040; tablet min-height 40%; phone min-height 238/210 | Split responsibility creates non-obvious allocation failures; should become a coherent responsive contract |
| Layering | preview tags z=2; zoom drawer z=15; scrim/dialog z=20/21; host modal outside Studio | Sufficient, no observed z-index collision |
| Preview separation | Dotted bench, border/shadow, fixture/authorized label, scope chip; recipe preview tokens stay inside preview modules | Semantic separation is strong; scale and surrounding chrome hierarchy are weak |

The Studio has scoped tokens and does not leak CSS. It also contains many hardcoded near-token colors, sizes, radii, borders, and spacing values. The later design may replace all styling, but should retain obvious preview-versus-chrome separation and non-color text/state cues. The current Channel Hub can be used only as a quality reference for restraint, hierarchy, and finish—not copied as the Studio layout.

## Ranked visual/UX problem ledger

### V-001 — blocker — responsive / overflow

- **Viewport/state:** 768×1024 Presets; 320×568 after entering Presets.
- **Exact reproduction:** open the current Channel Hub harness at the viewport, enter Presets on phone, and inspect root/action bounds.
- **Symptom:** the action bar is outside the visible, non-scrollable Studio. At 768 it starts at y=1,092; at 320 it starts at y=896.
- **Measurement:** root 1024/1140 at 768; root 568/941 at 320; 320 preset viewport is only 28 px high around a 1,045 px grid.
- **First owning selector/component:** `PresetBrowser` → `.st-preswrap/.st-presrow`, combined with `.st--tablet .st-canvas`, `.st-work`, `.st-bar`, and root `.st`.
- **Causal chain:** content-sized auto-fill grid + tablet canvas `min-height:40%` or phone preview allocation + flex-none footer → workspace natural height exceeds root → root `overflow:hidden` hides the footer rather than establishing a usable scroll owner.
- **Affected journey:** preset-first edit, review/Apply, discard/exit.
- **Task impact:** user cannot complete or safely abandon the task at required viewports.
- **Locked semantic:** all ten presets plus canonical base, provenance, local draft, and always-reachable review/Apply/exit.
- **Design freedom:** replace the gallery, location, progressive disclosure, pagination, sheet, tabs, or preview relationship; choose a different scroll owner.
- **Implementation boundary:** `PresetBrowser.jsx`, overlay responsive composition, action-bar placement, `designStudio.css`, `designStudio.responsive.css`; not contract/preset logic.
- **Evidence:** geometry records `viewport-768x1024-presets-default`; phone journey records/screenshots; `viewport-768x1024-presets-default.png`, `journey-phone-presets-320x568.png`.

### V-002 — blocker — responsive / navigation

- **Viewport/state:** 320×568, any multi-property surface; measured on Channel cards.
- **Exact reproduction:** open Channel cards in phone edit stage at 320×568.
- **Symptom:** the preview and footer render, but the compatible editor collapses to a sliver; controls tab through visually clipped content.
- **Measurement:** canvas 434 px; inspector 7 px with 170 px intrinsic scroll height; inspector body y=671, 16/626 px; root 568/687. At 390, the same inspector has 283 px and a usable 160 px body.
- **First owning selector/component:** phone composition in `DesignStudioOverlay.jsx`; `.st--phone .st-canvas`, `.st-insp`, `.st-ibody`, `.st-bar`.
- **Causal chain:** canvas is `flex:none` with 210 px minimum, but its wrapped 91 px toolbar + natural bench/tag content expands it to 434 px → footer reserves 45 px → flex inspector receives ~7 px → overflowing header/body are painted outside the hidden root.
- **Affected journey:** every granular edit, reset, validation recovery, paint/font/size control, review comprehension.
- **Task impact:** surface editing is not possible at the smallest required phone.
- **Locked semantic:** phone access to every compatible control, preview context, target/provenance, validation, and action semantics.
- **Design freedom:** replace the two-stage composition, use explicit preview/editor modes, sheets, tabs, collapsible preview, or another mobile task model.
- **Implementation boundary:** overlay phone branch and responsive CSS; control logic stays intact.
- **Evidence:** `viewport-320x568-surface-channel-node.png` and exact geometry/focus ledger record.

### V-003 — major — accessibility / responsive

- **Viewport/state:** 200% equivalent, physical 1440×900 / CSS 720×450, Channel cards.
- **Exact reproduction:** use CSS viewport 720×450 or 200% zoom at representative desktop.
- **Symptom:** preview is effectively absent and keyboard focus enters the closed design-map drawer.
- **Measurement:** canvas 35 px high with 152 px scroll height; 185×265 specimen is clipped; nine closed-drawer items have x=-228 to -9 and `focusRingClippedByViewport:true`.
- **First owning selector/component:** `.st-canvas`, fixed 308 px inspector, 48 px bar, `.st--zoom .st-drawer { transform:translateX(-100%) }`.
- **Causal chain:** header + fixed inspector/divider/footer consume 415 of 450 px → canvas gets 35 px; transformed drawer remains mounted, enabled, and tabbable.
- **Affected journey:** preview comprehension, keyboard surface navigation, zoom reflow.
- **Task impact:** low-vision keyboard user loses both meaningful preview and predictable focus order.
- **Locked semantic:** every feature remains available at 200%; drawer order and focus containment/return.
- **Design freedom:** fully recompose zoom layout and navigation; hide/inert unexposed regions.
- **Implementation boundary:** overlay responsive branch, drawer visibility/focus state, CSS allocation.
- **Evidence:** zoom screenshot, geometry/focus ledger, source at `designStudio.responsive.css` zoom rules.

### V-004 — major — hierarchy / density

- **Viewport/state:** desktop and tablet Presets/surface edit.
- **Exact reproduction:** compare 1920 Channel cards, 1440 Presets, 1280 Presets, and 1024 Presets.
- **Symptom:** a very large bench surrounds a small natural specimen, while the bottom gallery/inspector claims equal or greater weight. At 1024 the gallery starves the preview instead.
- **Measurement:** 1920 Channel cards canvas 1684×665 versus specimen 185×265; 1440 Presets canvas 434 versus gallery 368; 1280 gallery 368 versus canvas 334; 1024 canvas 133 versus gallery 537.
- **First owning selector/component:** `PreviewCanvas` `BenchFit`; `.st-canvas/.st-bench`; `PresetBrowser` content-height grid; fixed inspector strategy.
- **Causal chain:** natural-scale/shrink-only specimens do not use available desktop space; preset/inspector intrinsic or fixed height is subtracted from one flex canvas; no task-priority allocation exists.
- **Affected journey:** first-open orientation, preset comparison, granular edit, compare.
- **Task impact:** users cannot tell whether the primary task is previewing, browsing themes, or editing controls; spatial connection shifts radically by width.
- **Locked semantic:** accurate non-upscaled preview values, compare/base truth, presets and controls.
- **Design freedom:** change preview scale policy, region placement, contextual disclosure, and desktop/tablet composition without misrepresenting frame dimensions.
- **Implementation boundary:** preview shell/bench sizing and responsive layout, not recipe preview semantics.
- **Evidence:** all matrix screenshots and geometry ledger.

### V-005 — major — density / accessibility / visual-system

- **Viewport/state:** all; strongest in Presets and phone/zoom editor.
- **Exact reproduction:** inspect computed font sizes and target bounds.
- **Symptom:** labels require close reading, uppercase/mono metadata dominates, and many interactions are far below a reliable touch size.
- **Measurement:** minimum rendered type 6.5 px in Presets and 7 px in editor; 26 sub-44 targets on desktop Presets; 57 in desktop editor; 47–48 in phone editor. Close is 30×30, swatches 21×21, many font rows 14–21 px high.
- **First owning selector/component:** pervasive `designStudio.css` literals, especially `.st-seg`, `.st-item` metadata, `.st-src`, `.st-pcard .tag/.a11y`, `.st-close`, control primitives.
- **Causal chain:** a prototype-density scale uses tiny mono type and narrow padding to show simultaneous regions; no minimum interactive-size token exists.
- **Affected journey:** navigation, state/frame switching, presets, every control, close, validation scan.
- **Task impact:** low scanability, motor/accessibility burden, and visual quality below the current Rora bar.
- **Locked semantic:** labels, counts, provenance, state, validation, non-color cues.
- **Design freedom:** replace type, icon, spacing, radius, and density system; progressively disclose metadata.
- **Implementation boundary:** Studio chrome/control/preset CSS and component markup; no authority changes.
- **Evidence:** geometry ledger `minimumTextPx` and `touchTargetsBelow44`; source token inventory.

### V-006 — major — accessibility / navigation

- **Viewport/state:** editor at all widths, most severe at 320 and zoom.
- **Exact reproduction:** keyboard-tab through full editor and run axe.
- **Symptom:** full-width focus outlines clip at viewport edges; at 320 focus moves through controls painted into a 16 px editor slice; automated semantics report no main landmark and editor content outside landmarks.
- **Measurement:** 320 inspector body and many descendants report clipped focus; zoom divider/inspector focus rings clip; axe consistently reports `landmark-one-main`, plus `region` on edit states. No serious/critical axe violations.
- **First owning selector/component:** global `.st :focus-visible` offset + full-width focusable `.st-div/.st-ibody`; responsive visibility/allocation; root semantics.
- **Causal chain:** outline extends beyond elements flush to root; hidden/clipped regions remain interactive; dialog shell lacks a `main` landmark around the task content.
- **Affected journey:** all keyboard editing and screen-reader region navigation.
- **Task impact:** focus location becomes invisible or ambiguous despite correct containment.
- **Locked semantic:** focus trap, opening focus, keyboard controls, exact close return, screen-reader naming.
- **Design freedom:** restructure landmarks, focus surfaces, inset rings, and keyboard order.
- **Implementation boundary:** shell semantics, responsive visibility, focus CSS; keep control keyboard contracts.
- **Evidence:** focus arrays and axe records in geometry ledger; 66 browser tests prove containment but not visible allocation.

### V-007 — major — navigation / feedback (mixed with L-002)

- **Viewport/state:** every production preview.
- **Exact reproduction:** compare registry declarations with toolbar buttons; directly request hidden frame/state URLs.
- **Symptom:** the product claims declaration-driven navigation but silently removes valid options. Directly requested hidden values render, yet no selected button exists.
- **Measurement:** 4 of 7 frames visible; 7 of 20 states visible; hidden frames are desktop 1280, tablet 1024, zoom 200; thirteen hidden states include loading, error, offline, focus, stale, unsupported, and profile states.
- **First owning selector/component:** `PreviewCanvas.jsx` `FRAME_PRIORITY/pickFrames` and `STATE_PRIORITY/pickStates`.
- **Causal chain:** curated priority arrays replace the declared envelope whenever any preferred value exists.
- **Affected journey:** responsive inspection and system/state preview coverage.
- **Task impact:** users and designers cannot inspect declared behavior; visible controls are not authoritative.
- **Locked semantic:** exact preview registry envelope and draft-neutral frame/state selection.
- **Design freedom:** replace chips with menus, tabs, grouped states, contextual choices, or progressive disclosure—but all authoritative choices must remain reachable or the registry must be honestly narrowed.
- **Implementation boundary:** logical navigation model plus later toolbar design; Claude must not solve the parity defect by visually ignoring hidden states.
- **Evidence:** `contract-registry-parity.json`, `state-journey-ledger.json`, `logical-probes.json`.

### V-008 — moderate — hierarchy / feedback

- **Viewport/state:** Presets at desktop/tablet/phone.
- **Exact reproduction:** inspect 11 cards and their 74 px mini-composition thumbnails.
- **Symptom:** every theme is represented by a dense miniature of the whole composition, while selection, accessibility, title, and description compete inside small cards. Differences are hard to scan without selecting each preset.
- **Measurement:** cards are 148 px minimum desktop (132/120 phone); thumbnail is 74 px; card tags/a11y text are 6.5 px; all 11 cards occupy 2–4 rows and 340–624 px in matrix states.
- **First owning selector/component:** `PresetBrowser.jsx`, `Thumbnail` composition boundary, `.st-pcard`.
- **Causal chain:** one fixed miniature format tries to communicate a whole theme plus metadata at all widths, producing high card count and weak comparative legibility.
- **Affected journey:** novice/preset-first selection and returning from a granular edit.
- **Task impact:** themes overpower first-open layout but remain hard to compare.
- **Locked semantic:** base is not an eleventh preset, ten names/order/descriptions, atomic selection, accessibility result, selected/modified provenance.
- **Design freedom:** entirely replace the browsing/preview comparison pattern.
- **Implementation boundary:** PresetBrowser presentation and preview thumbnail composition only.
- **Evidence:** preset journey screenshots, Presets matrix screenshots, state ledger.

### V-009 — moderate — hierarchy / navigation

- **Viewport/state:** first open and zero-property surfaces.
- **Exact reproduction:** open production contract with default Presets, then select Composer or Member profile.
- **Symptom:** Presets receives the dominant initial gallery without explaining the surface→property→draft→Apply model; zero-property surfaces still occupy navigation but provide little explanation of their preview-only role.
- **Measurement:** initial navigation exposes Presets + 8 surfaces and counts; Composer/Profile are `0`; visible state/frame chips and gallery appear before any compatible property control.
- **First owning selector/component:** overlay `startSection`, `ContractDrawer`, `PresetBrowser`, empty `Inspector` path.
- **Causal chain:** capability truth is presented simultaneously, but no progressive first-task hierarchy or preview-only surface treatment explains what to do next.
- **Affected journey:** novice first edit, granular-first edit, Composer/Profile exploration.
- **Task impact:** weak starting orientation and unclear boundary between editable design and preview-only contract surfaces.
- **Locked semantic:** all declared surfaces remain truthful; zero means no mutability, not unavailable preview; Presets remains optional capability.
- **Design freedom:** onboarding cues, default emphasis, section grouping, preview-only explanation, and progressive disclosure.
- **Implementation boundary:** shell IA/copy/presentation; do not invent properties or hide contract truth.
- **Evidence:** surface ledger, all-surface screenshots, first-open matrix.

## Accessibility and input verdict

Positive obligations already proven: the overlay is named as a modal dialog; opening focus lands in the current design map; the design map is one tab stop with arrow traversal; focus is contained; dirty-close and Apply-review dialogs trap focus; Escape/keep-editing paths return correctly; sliders and paint stops have keyboard/numeric equivalents; unsupported controls/previews are explained; error states use text and not color alone; reduced motion disables animation; close returns to the Command launcher exactly.

Non-green observations: action and editor reachability fail at required breakpoints; the closed zoom drawer is tabbable; many touch targets are 14–30 px; minimum text is 6.5–7 px; full-width outlines clip; one or two moderate landmark violations occur per capture; nested drawer/preset/inspector scroll regions create ambiguous touch/keyboard ownership. Automated scanning found no serious/critical axe rule violation, but this does not override the geometry failures.

## Claude Design handoff block

### Product intent

Design Studio is Rora's global owner-only, full-screen visual editing environment. It is not a generic CSS editor, a small modal, a live page builder, a content editor, or a client-authoritative settings screen. The frozen recipe Shape Contract determines exactly what exists; the user works in a reversible local preview and only the server may review and persist semantic changes.

### Current functional map

The design must accommodate: exact Command launch/return; loading/unavailable shell; ordered surface map and property counts; canonical recipe base; ten official presets; preset-modified/custom/inherited/applied provenance; surface and target selection; deterministic isolated preview; compare base versus draft; seven authoritative responsive frames; twenty currently declared preview states pending logic reconciliation; solid color, linear/radial paint/stops/angle/focal point, font family, length, and future registry-owned controls; reset/section reset; undo/redo; validation and contrast; Resource/target available/unavailable; dirty close; dry-run review; explicit Apply confirmation; pending, accepted, replayed, conflict, stale binding, rate limit, offline, dependency, target/Resource rejection, generic error, unsupported control/preview, and loader retry.

### Canonical user journeys

1. **Novice first edit:** open → understand this is local/contract-limited → choose a surface/property → see impact/scope and preview → make one reversible edit → review → confirm Apply.
2. **Preset-first:** open Presets → compare canonical base and ten themes → select one atomically → optionally inspect/modify a property → understand preset-modified provenance → review/Apply.
3. **Granular edit:** select surface → target if declared → compatible property/control → edit/reset → preserve preview connection and context while navigating.
4. **Compare:** from any dirty state, compare exact base/applied reference with draft without changing semantic values; return without losing place.
5. **Invalid recovery:** invalid/contrast/indeterminate input blocks review, identifies the property and reason, preserves draft, supports reset/correction.
6. **Apply review:** dry-run is explicit and zero-write → bounded affected surfaces/properties/targets → confirmation → pending → accepted or idempotent replay.
7. **Conflict recovery:** stale revision/binding, rate limit, dependency, target/Resource loss, or offline preserves the local preview and offers the exact safe next step.

### State matrix

- **Responsive:** desktop 1440/1280, tablet 1024/768, phone 390/320, 200% zoom/reflow, reduced motion.
- **Preview:** seven declared frames; default, selected, unread, dense, private, empty, posting-disabled plus thirteen declared system/profile states pending L-002 closure; compare on/off; ready, unsupported, loader failure/retry.
- **Draft:** clean, custom, preset, preset-modified, inherited/base, local set, local delete/reset, section reset, valid, invalid, contrast failure, indeterminate, undo/redo boundaries.
- **Authority/system:** Bootstrap loading/unavailable/incompatible; target loading/available/empty/unavailable; Resource available/unavailable; online/offline; dry-run idle/pending/ready/blocked; Apply pending/accepted/replayed/conflict/rate-limited/dependency/error; dirty-discard dialog.
- **Surface:** 3/2/1/4/3/0/1/0 mutable properties in frozen order; Composer and Member profile are preview-only contract surfaces.

### Viewport evidence

- 1920: surface specimen 185×265 inside 1684×665 canvas; excessive void.
- 1440: Presets canvas 434 px and gallery 368 px; competing primary regions.
- 1280: gallery 368 px exceeds 334 px canvas.
- 1024: gallery grows to 537 px while canvas collapses to 133 px.
- 768: Presets root reaches 1,140 px; footer at y=1,092 is unreachable.
- 390: editor is usable only through a 160/600 px nested inspector scroll; Presets gets a 53 px viewport.
- 320: editor collapses to 7 px/16 px body; Presets pushes footer to y=896 and hidden root to 941 px.
- 200%/720×450: canvas is 35 px and closed drawer controls remain tabbable.
- Reduced motion: current transition removal works and must remain.

### Top visual root causes

1. No single bounded task-scroll and height-allocation model across canvas, preset/editor region, and action bar.
2. Phone and zoom preserve fixed/natural preview allocation rather than recomposing around the editing task.
3. Natural-scale preview and content-sized preset/inspector regions create opposite hierarchy failures at large and small widths.
4. Prototype-scale typography, targets, chips, and metadata create simultaneous density and accessibility debt.
5. Capability navigation is simultaneous rather than progressively disclosing the current surface/property/draft task.
6. Preview frame/state navigation is visually dense and logically incomplete.

### Information-architecture failures

Users cannot reliably tell whether Presets, preview, or controls is primary; where compatible controls will appear from the first screen; why Composer/Profile have zero properties; how surface→target→property→draft→review relates spatially; or how to inspect the full declared frame/state envelope. At 320 and 768, this becomes literal inability to reach the task or its commit controls.

### Accessibility obligations

Preserve exact opening/return focus, containment, Escape hierarchy, keyboard operations, numeric twins, screen-reader labels/descriptions/errors, non-color states, and reduced motion. Establish meaningful landmarks; minimum readable type and touch targets; visible/inset focus rings; inert/unmounted closed regions; complete 200% reflow; one intentional scroll owner; no hidden Apply/close; no keyboard access to clipped controls.

### Non-negotiable semantics

Contract-driven surface/property/scope/control/preview/preset availability; exact frozen binding; local reversible draft; canonical base versus preset versus granular provenance; fixture-only deterministic previews; literal loaders; no arbitrary CSS/URL/path; no actor inference; target/Resource server authority; zero-write dry-run; repeated Apply authority, CAS/idempotency, atomic Config Core mutation; truthful validation and recovery.

### Creative freedom envelope

Claude may completely replace panel geometry, rail/drawer/navigation pattern, preview scale/placement, preset browsing, control placement, toolbar grouping, compare/undo/redo placement, status/validation presentation, desktop/tablet/phone composition, breakpoints, scroll model, progressive disclosure, typography, color roles, spacing, radii, icons, motion, elevation, sheets, tabs, accordions, split panes, or contextual modes. Today's layout is not the visual authority.

### Forbidden design shortcuts

No fixed giant canvas; no desktop composition merely squeezed onto tablet/phone; no hidden/unreachable Apply or close; no omission of contract-declared capabilities to make layout easier; no arbitrary CSS selectors/URLs; no live/private preview content; no weakened validation/authority; no conflation of canonical base with an eleventh preset; no design encoding of the broken rollback behavior; no claim that only the currently visible 4 frames/7 states are authoritative before L-002 closes.

### Required standalone artifact

Produce a polished interactive standalone HTML design covering all exact viewports and the complete state matrix, with deterministic synthetic content. It should demonstrate actual navigation, editing, responsive recomposition, dialogs, validation/recovery, compare, preset-first and granular-first journeys—not a single static hero screen.

### Required realignment blueprint

Provide component mapping from current owners to the new composition; explicit height/width/scroll rules per breakpoint; visual tokens; every draft/system/preview/authority state; keyboard and screen-reader behavior; focus entry/order/return; touch/zoom/reduced-motion rules; preset/control/preview interaction model; implementation ownership; and a certification/evidence plan.

### Implementation grouping

Use three major passes maximum: (1) shell/responsive IA/containment and scroll ownership; (2) preview/preset/control/state interaction and visual system; (3) accessibility, complete state/viewport certification, bundle isolation, and final polish. Logic closure L-001–L-003 is a separate Sol run and should land or be reviewed before pass 1 implementation.

### Open design questions

1. Should Presets remain first-open emphasis, become a deliberate starting choice, or become contextual to an initial “choose how to begin” moment?
2. On desktop, should preview and controls remain simultaneous, or should the current task be able to promote either while preserving context?
3. What progressive navigation best exposes a seven-frame/twenty-state envelope without a wall of chips?
4. How should preview-only zero-property surfaces stay discoverable and honest without suggesting that controls are missing?

## Contract, registry, control, and preview parity

Frontend and backend copies of the Channel Hub contract module, registry catalog, and Shape Contract schema are byte-identical. The sealed identity is exact: `chat_community / channel_hub / 1`, contract schema `1.3.0`, capability `1.1.0`, status `frozen`, hash `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`.

| Frozen surface | Declared mutable coordinates | Backend recognized | Frontend materialized | Preview / renderer | Controls | Runtime projection |
|---|---|---|---|---|---|---|
| `verse_shell` | `compactBackground` color compact; `hubBackground` paint wide; `interfaceFontFamily` font compact+wide | Yes, exact Verse scope | Yes, 3 | exact surface preview/renderer + composition | solid, paint, font | All 3 semantic tokens, class separated |
| `domain_mast` | `verseTitleColor`, `verseTitleFontFamily`, both compact+wide | Yes | Yes, 2 | exact | solid, font | Both projected; contrast dependency known |
| `floor` | `floorBackground` paint wide | Yes | Yes, 1 | exact | paint | Projected wide only |
| `channel_node` | `cardBackground` paint, `cardTitleColor`, `cardTitleFontFamily`, `cardTitleSize`, all wide | Yes | Yes, 4 | exact | paint, solid, font, length | All projected wide; size bounded |
| `stage` | `stageBackground` paint wide; `channelTitleColor`, `channelTitleFontFamily` compact+wide | Yes | Yes, 3 | exact | paint, solid, font | All projected; compact cross-surface contrast pair |
| `composer` | none | Yes | Yes, 0 | exact preview/renderer | none by contract | Bound renderer surface, no mutable token |
| `context_pane` | `islandBackground` color compact+wide | Yes | Yes, 1 | exact | solid | Projects to both approved islands |
| `profile_overlay` | none | Yes; production-safe 18-field payload vocabulary, viewers `member/self` | Yes, 0, recipe-owned | exact preview/renderer | none by contract | Profile content remains read-model state, not Config Core |

Cross-cutting parity:

- Surface order is exact: Verse shell, domain mast, floor, channel node, stage, composer, context pane, profile overlay.
- Fourteen mutable coordinates and two responsive classes are complete; every coordinate is Verse-scoped in the current contract. There are no current group/entity/property targets to invent.
- All ten preset descriptors expand into ordinary exact Verse operations. The preset catalog and contract coordinate universe match; missing/inherited entries are explicit.
- Production catalog has 15 control definitions, nine preview definitions (eight surfaces + composition), nine renderer definitions, and one profile payload definition. Literal loaders are exact and production bundle output contains each lazy preview/control chunk.
- Preview transport contract forbids network, storage, clock, randomness, timers, and mutation authority. Recipe preview modules import deterministic fixtures and no client/transport. The harness page itself loads declared Google Fonts; that external font fetch is chrome/evidence infrastructure, not preview content or private transport. It makes pixel evidence dependent on font availability and should be removed or locally stabilized in final certification.
- Resource capability exists in the registry and server authority but is unused by this frozen contract. Synthetic fixture coverage is therefore the correct way to inspect it without inventing production coordinates.
- Browser projection emits bounded semantic values only; Channel Hub owns the final token-to-CSS projection. No selector, stylesheet, URL, path, actor, client, or mutation handle enters the contract or operation document.
- Parity exception: all nine preview definitions declare seven frames and twenty states, while the production picker exposes only four and seven (L-002). The contract/catalog bytes still match; the interactive materialization does not.

The full coordinate and vocabulary artifact is `contract-registry-parity.json` in the evidence directory.

## Draft, preset, and operation results

**Green:** the overlay is keyed by exact Verse and Bootstrap config revision; generation change aborts requests and remounts draft state. A draft never persists in storage or crosses Verse/binding/revision. Set/delete operations canonicalize through the contract. Invalid kind, bound, unit, scope, target, or value emits zero operation. Reset deletes at the selected scope and reveals inherited/base value. Section reset affects only that section. Presets are contract-owned, atomic, deterministic, single-history-entry expansions; switching removes shared stale coordinates; granular edits after presets become preset-modified; reset reveals the preset rather than recipe base where appropriate. Undo/redo is ordered and bounded; gesture coalescing prevents history flooding. Compare resolves current base and draft without changing operations.

Paint logic is green: solid/linear/radial exact schemas; 2–5 strictly ordered stops; bounded angle/shape/focal point; 360 canonicalizes to 0 and 361 fails; analytic whole-field contrast catches between-stop failure and reports indeterminate alpha honestly. The current frozen production contract has four—not six—paint coordinates; all four render/project and all preset values pass current contrast rules.

Failure preservation is green: dry-run validation, contrast block, offline, rate limit, dependency, conflict, target/Resource rejection, stale binding, idempotency mismatch, and generic error leave the local preview intact. Accepted/replayed Apply updates revision and clears/rebases through the remounted generation.

## Target, Resource, Apply, rollback, runtime, and isolation results

### Targets and Resources

Backend target pages are contract/surface/Verse-bound, stable-ID and cursor-bounded; group/entity resolution is adapter-owned and requires active exact authority. Client reads are demanded per selected surface, abortable, and stale-generation suppressed. Server revalidates operation scopes and never infers actor authority from the client. L-003 is the only non-green client seam: a target read rejection is swallowed, so future non-Verse contracts would silently materialize without an explicit unavailable state.

Resource authority accepts only active, visible, clean, same-Verse stable IDs; validates batches; returns no URL; operations/config retain no URL/path. Duplicate IDs are batch-resolved. Current production contract has no Resource property, and the safe synthetic failure scene is explicit and zero-operation.

### Dry-run and Apply

Dry-run repeats exact binding/revision/owner/active-instance/membership/target/Resource/value/semantic checks, constructs a candidate document, resolves every targeted context and every contract surface, reports a bounded safe diff, and performs no write. Apply calls the same `prepare` path, refuses blocking diagnostics, compiles the real numeric Verse projection, and delegates one idempotent/CAS Config Core mutation owning config, history, event, and projection.

Disposable PostgreSQL proves zero rows on dry-run/rejected authority, one atomic Apply, exact replay without second event, mismatch/stale rollback, one winner under concurrency, Verse isolation, index-backed predicates, and non-service-role denial. Controller invalidation occurs only after a non-replayed commit. There is no partial write in the owning path.

### Rollback

Config Core correctly loads historical configured intent, checks owner/current CAS, performs current L0 and concern validation, derives fresh effective/config hashes and projection, then atomically writes a new forward revision or nothing. The Design Studio concern validator correctly re-checks active exact contract, active owner membership, target identity/binding, decoded exact presentation region, target scopes, and Resource descriptors.

It is not semantically complete: it derives its projection contexts only from `document.deltas.map(delta.scope)` and loops those contexts. The current contrast-pair resolver indexes class-specific pairs by **foreground surface**, so resolving a Verse shell background alone cannot discover a Stage foreground that becomes invalid. Dry-run already contains the correct all-surface candidate loop; rollback does not. This is L-001.

### Runtime and isolation

Eligibility is owner/active/exact binding only; `TESTING` and `SEALED` are live, suspended/unbound/ineligible are absent. Bootstrap is exact and abortable; synthetic/test contracts cannot enter production authority. One composition preview is discovered generically by registry compatibility. Applied runtime output is a complete, deterministic, allowlisted semantic map; unbound is `null`, bound-clean is non-empty, missing coordinates fail closed, responsive classes remain separated, fonts are reviewed stacks, and arbitrary CSS/URL is impossible.

Exact eligible Studio authority suppresses legacy Channel Hub design commands and stale legacy intents. Creator is isolated. Production build has one lazy Studio edge and excludes harness, synthetic identities, probe markers, fixture loaders, and test contracts. Backend/browser Design Studio core parity covers 22 modules and imports remain service-local; no root Docker topology was introduced.

## Ranked logical finding ledger

### L-001 — P1

- **Symptom:** a rollback target that changes only `verse_shell.compactBackground` can be accepted even when the resulting frozen Stage compact title/background pair fails current 4.5:1 semantic validation.
- **Externally meaningful behavior:** an owner can request Config Core rollback to historical Design Studio intent and receive a new committed revision that the current Stage projection rejects. Database commit is atomic, but presentation runtime can fail closed/inconsistently for the invalid surface.
- **First failing gate:** `makeDesignStudioRollbackValidator` builds `scopes` only from stored deltas and projects only the resolved contexts (`designStudioRollbackValidator.js` lines 71–83 and 109–119).
- **Source owner:** `backend-logic/verseArch/designStudio/designStudioRollbackValidator.js`; contrast semantics in `presentationResolver.mjs`; correct analogue in `designStudioService.js` all-surface candidate loop lines 457–477; Config Core caller in `configCoreService.js` lines 540–583.
- **Evidence:** isolated injected-model probe accepted a document with only `verse_shell.compactBackground=#EAEDF3`, reporting `validatedScopeCount:1`; direct current projection accepted Verse shell and rejected Stage. Source shows contrast pairs indexed by foreground surface (`presentationResolver.mjs` lines 466–495). Existing green test covers a same-surface/happy rollback, not this cross-surface counterexample.
- **Authority violated:** Config Core D-024 current-rule rollback and frozen Shape Contract class-specific cross-surface semantic validation.
- **Mutation risk:** **atomic but invalid durable write**; not a partial database write and not a privacy leak. Zero-write rejection is expected but not guaranteed for this counterexample.
- **Smallest fix:** after target/Resource validation, validate the final decoded historical document across every declared surface at the appropriate Verse context, mirroring dry-run's all-surface resolution and collecting blocking diagnostics before Config Core receives approval. Preserve exact target/Resource gates for narrower deltas.
- **Required tests:** exact compact-background/Stage-title counterexample rejects with zero Config Core RPC; Domain mast counterpart; passing base/all ten presets; group/entity context regression; Resource/target failure remains earlier and zero-write; atomic rollback PG proof remains green.
- **Design impact:** Claude must treat rollback as “revalidate all current semantics or reject,” not expose partial/surface-scoped rollback, and must not design around the broken acceptance.

### L-002 — P2

- **Symptom:** production registry declares seven frames and twenty states per preview, but `PreviewCanvas` offers only four frames and seven states. Direct hidden requests render while no selected control exists; several globally declared states are not meaningfully distinct for every surface renderer.
- **Externally meaningful behavior:** an owner cannot navigate the full advertised preview envelope and may believe failure/profile/zoom/large-tablet states do not exist.
- **First failing gate:** `pickFrames` and `pickStates` replace the declared arrays with priority intersections (`PreviewCanvas.jsx` lines 69–95), despite the component comment saying declaration drives reachability.
- **Source owner:** frontend preview catalog/navigation: `core/registryCatalog.mjs`, `PreviewCanvas.jsx`, and recipe preview primitives.
- **Evidence:** parity artifact shows hidden frames `desktop_1280`, `tablet_1024`, `zoom_200` and thirteen hidden states. State/frame journey directly requested all 27 values with zero page errors; hidden values had `selectedButton:null`.
- **Authority violated:** preview registry completeness/materialization; recon requirement that every registered frame/state remain inspectable.
- **Mutation risk:** zero-write; preview selection never changes draft semantics. No privacy risk.
- **Smallest fix:** establish one authoritative preview navigation model that preserves every definition-owned frame/state; either expose all or narrow per-preview catalog declarations to actually implemented semantic states. Do not maintain a silent generic priority subset.
- **Required tests:** for every production preview, materialized frame/state keys equal its definition; selecting each is keyboard reachable, reflects selected state, leaves draft bytes unchanged, and produces a meaningful supported or explicit unsupported specimen; no foreign key passes.
- **Design impact:** mixed visual/logic issue. Claude may invent a better grouped/progressive navigation pattern, but may not assume the current subset is product truth or hide states as a visual fix.

### L-003 — P2

- **Symptom:** demanded target-authority rejection is caught with an empty handler and produces no per-surface loading/error/unavailable state.
- **Externally meaningful behavior:** a future group/entity-scoped production contract can appear to have no target choices, with no recovery explanation, even though the server continues to reject unauthorized operations.
- **First failing gate:** `DesignStudioRuntime.loadTargets` `.catch(() => {})` at line 164; `targetPages` contains only success pages and has no typed failure state.
- **Source owner:** `rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx`, runtime target authority/materialization boundary.
- **Evidence:** source inspection plus contract parity: current Channel Hub has eight Verse-only target scopes, so the defect is latent and not reproducible as a production Channel Hub task failure. Synthetic Resource/unavailable UI does not cover target request failure.
- **Authority violated:** explicit target-authority unavailable/zero-write product contract and honest materialization.
- **Mutation risk:** zero-write on client; server fails closed. Risk is misleading omission and impossible recovery, not unauthorized mutation.
- **Smallest fix:** track bounded per-surface target status (`idle/loading/ready/empty/unavailable`), preserve abort/stale suppression, and pass a typed authority state to materialization/inspector using existing calm failure language.
- **Required tests:** demand only on section selection; one request per generation/surface; abort/stale response ignored; 401/403/404/dependency mapped honestly; retry; draft preserved; no target operation emitted while unavailable; present Verse-only contract behavior unchanged.
- **Design impact:** Claude must reserve an explicit target loading/empty/unavailable/retry state for future contracts, but should not invent group/entity controls in the current Channel Hub screen.

## Design-versus-logic classification

| Issue | Visual/design responsibility | Logic responsibility |
|---|---|---|
| Unreachable footer and collapsed inspector | Owns new containment, scroll model, responsive task composition | None; existing operations/actions are correct when reachable |
| Preview size and hierarchy | Owns scale/placement/task priority while retaining frame truth | Preserve semantic view model; no arbitrary upscaling that misrepresents frame |
| Preset dominance/cards | Owns browsing and comparative presentation | Preset set/order/base/provenance/atomic expansion remain exact |
| Type/touch/focus/landmarks | Owns accessible visual/input system | Preserve existing keyboard/focus-state contracts |
| Frame/state subset | May replace navigation and progressive disclosure | Must close declaration/materialization parity and supported-state truth (L-002) |
| Target unavailable | Must design loading/empty/error/retry treatment | Must surface typed per-surface authority status without weakening server gates (L-003) |
| Rollback | Show current-rule review/rejection only if rollback UI is later in scope | Must validate complete combined semantics before any commit (L-001); Claude must not solve visually |
| Old horizontal screenshot | Do not preserve or design around a one-row/right-clipped geometry | No current-source logic defect; retain regression check for root/document containment |

## Second-run Sol closure seed

### Objective

Close L-001, L-002, and L-003 without redesigning the Studio, changing the frozen Channel Hub contract/hash, or widening authority. Return `LOGIC_GREEN` with exact counterexample coverage before visual implementation starts.

### Owned files

- `backend-logic/verseArch/designStudio/designStudioRollbackValidator.js`
- Owning rollback/R5 contract tests under `backend-logic/tests/`, preferably extending the current real-contract rollback seam plus disposable Config Core proof where necessary
- `rora-frontend/src/designStudio/PreviewCanvas.jsx` and/or a new pure preview-navigation model under `src/designStudio/core/`
- `rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx`
- `rora-frontend/src/designStudio/runtime/runtimeTargetAuthority.js`, materializer/Inspector only if required to represent typed target status
- Owning frontend contract and browser tests; recon evidence must not be overwritten

### Prohibited surfaces

- No frozen Shape Contract/catalog/hash change merely to make tests pass; any catalog narrowing requires explicit proof that the declaration itself is wrong and owner review.
- No Config Core schema/RPC/migration change, production SQL, production request, binding transition, canary mutation, or Resource write.
- No shell/CSS visual redesign, panel geometry work, Claude artifact work, unrelated Channel Hub/backend function, Creator change, auth/rate-limit weakening, or service-signature change.
- No accepting partial semantic rollback; no client-side substitute for server authority.

### Suggested verification

1. Add the exact L-001 cross-surface rollback counterexample and prove validator rejection before commit/RPC; add passing real base/presets and target/Resource ordering regressions.
2. Run R4 authority/Apply/PG and R5 ingestion/runtime/hash/closure/binding suites; keep Config Core atomic proofs green.
3. Add pure frame/state parity matrices for all nine production previews; prove selection never mutates the draft and unsupported truth is explicit.
4. Add target demand status/error/retry/stale-generation matrices, including zero operation while unavailable.
5. Run runtime handoff, client, registry, materialization/draft, browser authority, production build/isolation, service-boundary parity, and targeted lint.

### Exit conditions

- Rollback revalidates the final combined historical presentation under every current declared surface/class dependency and rejects the recorded counterexample with zero mutation.
- Every production preview definition and interactive navigation model have exact frame/state parity or an explicitly reviewed, per-preview narrowed declaration.
- Target authority failure is explicit, recoverable, stale-safe, draft-preserving, and zero-operation.
- Frozen contract bytes/hash, service signatures, Config Core atomicity, owner-only authority, bundle isolation, and all existing green suites remain unchanged.
- Report exact `LOGIC_GREEN`; do not claim visual green or implement the later blueprint.

## Later implementation-pass recommendation

Recommend **three** major passes after logic closure review and an accepted Claude blueprint:

1. **Shell and responsive information architecture:** implement the accepted full-screen composition, one deliberate scroll owner, bounded preview/editor/preset allocation, navigation, desktop/tablet/phone/zoom recomposition, and always-reachable actions. Certify V-001–V-004 first.
2. **Control, preset, preview, and state interaction system:** implement the accepted type/color/spacing/icon system, preset comparison, property/provenance hierarchy, complete frame/state navigation, compare/undo/redo, paint editor, validation, zero-property and authority states. Preserve registries/operations.
3. **Certification and finish:** full matrix geometry, action reachability, touch targets, landmarks/screen-reader semantics, visible focus, reduced motion, every system/draft/authority state, production bundle/isolation, visual evidence, and regression suite. No fourth polish phase.

Two passes would conflate structural reflow with the dense control/state system and make evidence-driven accessibility closure risky. Three matches actual ownership while staying inside the brief's maximum.

## Verification summary

Results:

- Frontend runtime/client/registry/draft/materialization/preset/Command contracts: **106 passed, 0 failed**.
- Backend paint/preset/R4/R5/binding/registry/isolation/service-boundary: **219 passed, 0 failed**.
- Disposable PostgreSQL Apply and binding-lifecycle proofs: **18 passed, 0 failed**.
- Browser DS-R3 + R4 Apply + production-shaped Channel Hub authority: **66 passed, 0 failed**.
- Production build: success, 2,307 modules transformed.
- Targeted ESLint: zero errors, 12 existing Fast Refresh warnings.
- Sixteen new exact matrix captures: zero page errors, zero serious/critical axe violations; documented moderate landmarks and manual geometry failures remain.

The accepted DS-R3 evidence generator was intentionally not run because it writes historical evidence. The new recon evidence directory is isolated. Full commands and exclusions are in `verification-results.md`.

Existing green tests are not proof of visual readiness and do not invalidate L-001: they assert horizontal containment, focus containment, and happy rollback, but not root height/action reachability, non-zero inspector allocation, hidden off-canvas focus, picker equality, or rollback all-surface equivalence. The new geometry and direct probes cover those missing seams.

## Evidence index

Evidence directory: `production-refinement-recon-evidence-2026-08-02/`

- `INDEX.md` — packet scope, safety, naming, and reading order.
- `geometry-overflow-accessibility-ledger.json` — 16 geometry/focus/axe records.
- `state-journey-ledger.json` — surface, preset, state, frame, phone, and failure journey results.
- `contract-registry-parity.json` — exact frozen/current parity and interactive envelope mismatch.
- `logical-probes.json` — rollback, preview envelope, and target failure-path probes.
- `verification-results.md` — exact commands/results/exclusions.
- `screenshots/` — 52 deterministic PNGs covering all target viewports and required representative journeys/states.

Representative visual keys:

- Root/action blockers: `viewport-768x1024-presets-default.png`, `viewport-320x568-surface-channel-node.png`, `journey-phone-presets-320x568.png`.
- Zoom/accessibility: `viewport-zoom200-physical1440x900-css720x450-surface-channel-node.png`.
- Large hierarchy: `viewport-1920x1080-presets-default.png`, `viewport-1920x1080-surface-channel-node.png`.
- Full surface catalog: `journey-surface-*.png`.
- Base/presets: `journey-preset-*.png`.
- Failures: `journey-failure-*.png`.

## Final safety statement

This was a read-only recon and certification exercise. No implementation, product code/CSS/test/blueprint/contract/migration/configuration change, production mutation, production SQL, dry-run, Apply, rollback, profile/Resource action, binding transition, commit, push, PR, deployment, restart, or environment setting change occurred. The only tracked additions are this detailed report and the new recon-only evidence packet; the user's pre-existing `docs/parking3.md` modification remains untouched.
