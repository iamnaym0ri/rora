# Channel Hub canonical layout recon

**Recon date:** 2026-08-14

**Recipe:** `chat_community.channel_hub/1`

**Canonical presentation:** Switchboard

**Primary verdict:** **YELLOW / LAYOUT_FOUNDATION_GAP**

**Layout-selection authority:** **NARROW_PRESENTATION_CONTRACT_EXTENSION_REQUIRED**

**Scope:** read-only product and implementation recon; no production source, data, contract, binding, migration, or runtime behavior changed.

## 1. Executive verdict

The current Channel Hub is a coherent, testable product baseline. Its one production arrangement—the Switchboard presentation—has been traced from recipe selection through semantic navigation, controllers, component composition, CSS, responsive modes, overlays, profile editing, and Variant Layer authority. The canonical runtime and its existing semantic components are suitable inputs for designing two alternative layouts.

The result is yellow, not green, because there is no sanctioned durable layout selection for Channel Hub today. Config Core carries a `layoutProfile` compatibility field, but the resolver intentionally treats it as reserved and uncertified; Design Studio does not expose it as a Channel Hub layout control; runtime projection does not turn it into a renderer choice; and the renderer has only the Switchboard arrangement. Both registered frozen Channel Hub visual Shape Contracts declare layout topology, responsive topology, spacing, and density immutable. The v2 successor widens selected font choices and corrects the verse-title contrast classification; it does not add layout authority. A later implementation therefore needs a narrow, versioned presentation-contract extension through the existing Variant Layer authority. It must not invent a local query parameter, local-storage key, role-derived mode, or client-only registry as durable truth.

| Decision | Result | Evidence basis |
|---|---|---|
| Can Claude Design proceed? | Yes | The canonical behavior, seven responsive targets, state surfaces, reusable components, and invariants are all captured. |
| Can implementation begin by adding a client branch now? | No | No certified layout identifier reaches the renderer. |
| Is the baseline itself unstable? | No | 32 focused frontend contract files, 248 visual/profile browser cases, three backend contract suites, and the production build passed. |
| Is there competing durable layout authority? | No | Legacy configuration is translated into canonical compatibility data; it is not an active second owner. |
| Required later integration | Versioned Shape Contract successor plus Variant Layer persistence/projection and a fail-closed renderer registry | Both registered frozen contracts make topology immutable and Config Core's current layout field is reserved compatibility data. |

## 2. Baseline and worktree ownership

| Item | Recon baseline |
|---|---|
| Repository | `/home/iamnaym0ri/projects/rora` |
| Branch | `main` |
| HEAD | `feb320d83a9515a81ef74ba8e8b208d3f657ffed` |
| Initial worktree | `main...origin/main`; pre-existing modification only at `docs/parking3.md` |
| Owner-provided input | `docs/parking3.md`; read but not edited |
| Overlap check | No pre-existing edits in Channel Hub presentation, runtime, profile, CSS, contracts, tests, or report target |
| Recon writes | This report and the compact evidence folder named in section 18 only |
| Production/database access | None; no database request, mutation, migration, credential use, deployment, or production browser session |
| Git/external actions | No commit, push, pull request, release, or deployment |

The report preserves the user's unrelated `docs/parking3.md` change. Browser work used repository harness fixtures with one stable identity, channel set, selected target, unread counts, permissions, messages, and context state across viewport comparisons.

## 3. Sources read and authority order

The recon applied the repository's current authority order: executable source and active contracts first, current decisions and architecture documents second, historical reports as corroboration only, and archives only to understand retired behavior.

### Governing and architecture sources

- `AGENTS.md`
- `docs/parking3.md`
- `docs/variant-layer-docs/variantContext.md`
- `docs/blueprint.md`
- `docs/variant-layer/DECISIONS.md`
- `docs/RECIPE_ERA_ARCHIVE.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/channel_hub_recipe_core_spec.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_shape_contract_v1.md`
- the active Channel Hub API and database contract documents beside the core spec
- the Channel Hub reference index and local testing runbook

### Current implementation sources

- entry and selection: `rora-frontend/src/verseNav.jsx`, `rora-frontend/src/Verse.jsx`, `rora-frontend/src/blocks/features/channel-hub/runtime/presentationSelection.js`
- runtime semantics: `SwitchboardRuntime.jsx`, `semanticNavigation.js`, `stageAdapter.js`, wall/context/send controllers and transports under `rora-frontend/src/blocks/features/channel-hub/runtime/`
- Switchboard presentation: every production module and all nine stylesheets under `rora-frontend/src/blocks/features/channel-hub/switchboard/`
- profile: `ChannelHubProfileHost.jsx`, `ChannelHubProfileOverlay.jsx`, `ProfileEditor.jsx`, profile contracts/controllers/transports/parts, `profile.css`, and `profileEdit.css`
- global surfaces: `rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx`, `rora-frontend/src/selfVerseCommandLauncher.css`, and the Design Studio runtime host/entry path
- compatibility boundary: `rora-frontend/src/verse-channel-hub.css` and the neutral Channel Hub variables applied by `Verse.jsx`
- presentation authority: frontend and backend Channel Hub Shape Contracts, token projection, presentation selection, Config Core schema/resolver/legacy translator/mutation command, and associated contract tests

### Corroborating reports

- Channel Hub production security closure/live certification
- legacy Design Studio profile investigation
- live integration correction closure
- Design Studio fleet binding
- Reader fleet default and Channel Hub avatar work
- DS R5 Channel Hub real Shape Contract freeze

Those reports preserve historical certification status; this read-only recon does not upgrade any historical live-security or fleet-deployment verdict.

### Audit mismatch: active document pointer

The Channel Hub reference/archive index points to `docs/self-verse-design/chat-community/channel_hub_shape_contract_v1.md`, which does not exist. The active document is nested at `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_shape_contract_v1.md`. Executable frontend/backend Shape Contracts and the nested document agree, so this is documentation pointer drift rather than an authority blocker.

## 4. Canonical identity and render path

```text
verseNav
  -> Verse
    -> select Channel Hub presentation
      -> SwitchboardRuntime                    [logic/controller authority]
        -> SwitchboardShell                    [canonical arrangement]
          -> SwitchboardDomainMast
          -> SwitchboardWall
             -> SwitchboardRoomGroup
                -> SwitchboardChannelNode
          -> SwitchboardChannelRibbon          [compact adapter]
          -> SwitchboardStage
             -> stage mast
             -> SwitchboardMessageList
             -> SwitchboardComposerFrame
          -> SwitchboardContextPane
             -> People | Material | Reference
          -> SwitchboardStatus / Skeleton / typed states
    -> ChannelHubProfileHost                    [single overlay owner]
       -> portal: ChannelHubProfileOverlay
          -> ProfileEditor when authorized

global app surface
  -> selfVerseCommandLauncher
     -> DesignStudioRuntimeHost on authorized command
```

The navigation path owns the semantic state: Floor/home or a selected channel. `SwitchboardRuntime` owns controller identity, adapters, data flow, composer reliability, context loading, and semantic URL/history behavior. `SwitchboardShell` owns the current visual ordering and placement. CSS, not a second navigation model, transforms that one semantic state through desktop, compact, tablet, phone, modal, and docked presentations.

The profile host is mounted once above the presentation and portals one overlay. The global command launcher and Design Studio host are app-level primitives, not children that a new Channel Hub layout may clone or relocate as local duplicates.

### Exact 28-component census

| # | Component/module | Ownership |
|---:|---|---|
| 1 | `Verse.jsx` Channel Hub host branch | recipe host / outer compatibility boundary |
| 2 | `ChannelHubPresentationUnavailable.jsx` | fail-closed presentation state |
| 3 | `SwitchboardRuntime.jsx` | runtime/controller composition |
| 4 | `SwitchboardShell.jsx` | canonical layout root |
| 5 | `SwitchboardDomainMast.jsx` | domain identity mast |
| 6 | `SwitchboardWall.jsx` | Floor navigation wall |
| 7 | `SwitchboardRoomGroup.jsx` | room grouping/collapse |
| 8 | `SwitchboardChannelNode.jsx` | channel card/navigation target |
| 9 | `SwitchboardChannelRibbon.jsx` | compact channel navigation adapter |
| 10 | `SwitchboardStage.jsx` | Floor/selected stage composition |
| 11 | `SwitchboardMessageList.jsx` | history scroller and message rows |
| 12 | `SwitchboardComposerFrame.jsx` | composer/actions presentation |
| 13 | `SwitchboardContextPane.jsx` | context launcher/island/modal/sheet |
| 14 | `SwitchboardPeopleView.jsx` | People pane |
| 15 | `SwitchboardMaterialView.jsx` | Material pane |
| 16 | `SwitchboardReferenceView.jsx` | Reference pane |
| 17 | `SwitchboardContextStates.jsx` | context loading/empty/error family |
| 18 | `SwitchboardStatus.jsx` | status/recovery presentation |
| 19 | `SwitchboardSkeleton.jsx` | loading geometry |
| 20 | `SwitchboardControl.jsx` | shared control primitive |
| 21 | `switchboardBits.jsx` | shared icon/text/presentation bits family |
| 22 | `ChannelHubProfileHost.jsx` | single profile controller/portal host |
| 23 | `ChannelHubProfileOverlay.jsx` | profile dialog/view composition |
| 24 | `ProfileEditor.jsx` | profile edit composition |
| 25 | `profileParts.jsx` | profile view leaf family |
| 26 | `profileEditParts.jsx` | profile editor leaf family |
| 27 | `selfVerseCommandLauncher.jsx` | global launcher primitive |
| 28 | `designStudioRuntimeHost.jsx` | authorized Design Studio runtime boundary |

## 5. Region and responsibility map

The baseline is decomposed into 12 semantic regions and 28 meaningful production presentation components. Small icon/text helpers in `switchboardBits.jsx` are counted as one shared component family rather than inflating the component count.

| # | Semantic region | Main component owner | CSS owner | Data/behavior owner | Layout significance |
|---:|---|---|---|---|---|
| 1 | Verse shell/frame | `SwitchboardShell` | `switchboard.tokens.css`, `switchboard.shell.css` | presentation adapter | Canonical root, grid, containment, visual mode |
| 2 | Domain identity mast | `SwitchboardDomainMast` | `switchboard.mast.css` | verse/domain view model | Identity, breadcrumb, presence, invite, global offsets |
| 3 | Floor navigation wall | `SwitchboardWall` | `switchboard.wall.css` | wall summary controller | Desktop navigation and roving focus scope |
| 4 | Rooms and channel nodes | `SwitchboardRoomGroup`, `SwitchboardChannelNode` | wall/states/design CSS | wall view model, semantic navigation | Group collapse, selection, unread, access state |
| 5 | Compact channel ribbon | `SwitchboardChannelRibbon` | shell/responsive CSS | same semantic navigation model | Responsive adapter; never a second source of channel state |
| 6 | Floor/home surface | `SwitchboardStage` empty selection branch | stage/states CSS | semantic navigation | Stable recipe home state; must remain reachable |
| 7 | Selected conversation stage | `SwitchboardStage` | `switchboard.stage.css` | stage adapter | Stage mast, topic and conversation container |
| 8 | Message history | `SwitchboardMessageList` | stage/states/design CSS | stage adapter | Scroll owner, rows, tombstones, empty/error states |
| 9 | Composer and actions | `SwitchboardComposerFrame`, `SwitchboardControl` | stage/design CSS | reliable composer and attachment controllers | IME/send rules, draft identity, retry/action affordances |
| 10 | Context launch/island | `SwitchboardContextPane` | `switchboard.context.css`, responsive CSS | context controller/presentation adapter | Tabs plus dock/modal/sheet semantics, inert and focus trap |
| 11 | Profile view/edit overlay | profile host/overlay/editor and part families | `profile.css`, `profileEdit.css` | profile controller/transport/server permissions | One portal/dialog, read/edit/save/conflict authority |
| 12 | Global command/design boundary | command launcher + Design Studio host | `selfVerseCommandLauncher.css` | command registry and authorized descriptor | Fixed global primitive; not recipe-owned layout content |

## 6. Component ownership and reuse classification

| Component/family | Classification | Reuse in both future layouts | Required implementation seam |
|---|---|---|---|
| `SwitchboardRuntime` | `LOGIC_AUTHORITY` | Reuse unchanged | Supply one resolved layout identity to presentation only; do not fork controllers |
| presentation selection / semantic navigation | `LOGIC_AUTHORITY` | Reuse unchanged | No layout-specific URL or local state authority |
| wall/context/send/profile controllers and transports | `LOGIC_AUTHORITY` | Reuse unchanged | Preserve one controller and request ledger per semantic scope |
| `SwitchboardShell` | `CANONICAL_LAYOUT_OWNED` | Do not use as the only future root | Extract/introduce a registered layout root while retaining orchestration inputs |
| `SwitchboardDomainMast` | `REUSABLE_WITH_PLACEMENT_API` | Reuse content and behavior | Thin placement/variant API may be needed; preserve identity and controls |
| `SwitchboardWall` | `REUSABLE_UNCHANGED` | Reuse unchanged | Place as region/slot or inside a thin layout wrapper |
| `SwitchboardRoomGroup` | `REUSABLE_UNCHANGED` | Reuse unchanged | Preserve collapse and roving-focus registration |
| `SwitchboardChannelNode` | `REUSABLE_UNCHANGED` | Reuse unchanged | Preserve selection/access/unread semantics |
| `SwitchboardChannelRibbon` | `RESPONSIVE_ADAPTER` | Reuse where the design needs compact switching | Keep it bound to the same channel model; do not duplicate it permanently |
| `SwitchboardStage` | `REUSABLE_WITH_PLACEMENT_API` | Reuse stage content | A wrapper/slot can change placement; avoid embedding layout identity in data adapter |
| `SwitchboardMessageList` | `REUSABLE_UNCHANGED` | Reuse unchanged | Maintain one scroll container and stable message keys |
| `SwitchboardComposerFrame` | `REUSABLE_UNCHANGED` | Reuse unchanged | Preserve controller identity and keyboard/IME contract across recomposition |
| `SwitchboardContextPane` | `REUSABLE_WITH_PLACEMENT_API` + `RESPONSIVE_ADAPTER` | Reuse body and controller | Preserve computed-position mode detection, trap/inert, dismissal, and focus return if placement changes |
| People/Material/Reference views | `REUSABLE_UNCHANGED` | Reuse unchanged | Slot into the one context surface |
| Status/Skeleton/typed state components | `REUSABLE_UNCHANGED` | Reuse unchanged | Every layout needs the same coverage and announcement semantics |
| profile host/overlay/editor | `GLOBAL_PRIMITIVE` relative to layout | Reuse unchanged | Keep one host/portal; layout may expose triggers but not clone overlay state |
| command launcher | `GLOBAL_PRIMITIVE` | Reuse unchanged | Resolve hard-coded Channel Hub offsets as a narrow geometry seam if new roots move the mast |
| Design Studio host | `GLOBAL_PRIMITIVE` | Reuse unchanged | Keep command/authorization entry and one Apply/reload lifecycle |

No future layout needs duplicated domain logic, a new message data model, a second composer, or a second profile/context transport. The likely presentation work is one registered layout root, two arrangement implementations, shared slots, targeted placement APIs for mast/stage/context, and layout-specific responsive CSS.

## 7. CSS ownership map

There are 13 style authorities in the live visual path. Thirteen stylesheet files participate, while `Verse.jsx` is a co-owner of the final outer compatibility authority rather than a separate fourteenth design system.

| Authority | Owns | Must not be mistaken for |
|---|---|---|
| `switchboard.tokens.css` | Channel Hub palette, type, dimensions, radii, motion, focus and shadows | A layout registry |
| `switchboard.shell.css` | Root frame, primary grid, ribbon and shell containment | Semantic navigation authority |
| `switchboard.mast.css` | Domain identity composition and mast controls | A reusable global header |
| `switchboard.wall.css` | Wall, room and channel-card geometry | Channel selection state itself |
| `switchboard.stage.css` | Stage mast, message scroller, composer geometry | Message/controller ownership |
| `switchboard.context.css` | Context launcher, island, tabs, dock/modal visual surface | Context request lifecycle |
| `switchboard.states.css` | Loading, empty, offline, denial, unavailable and related state presentation | Backend error semantics |
| `switchboard.responsive.css` | Container-query transforms and modality placement | A durable layout selector |
| `switchboard.design.css` | Final visual polish and component-specific overrides | Contract-token authority |
| `profile.css` | Profile dialog/view surface | Channel Hub shell layout |
| `profileEdit.css` | Editor, preview/inspector/accordion and mobile save bar | Edit/save authority |
| `selfVerseCommandLauncher.css` | Fixed global launcher, drag/collapse surface, recipe offsets | Recipe-local control island |
| `Verse.jsx` outer variables + `verse-channel-hub.css` compatibility layer | Outer sizing/reset/token defaults; retired legacy selectors remain in the latter | Current Switchboard arrangement |

`verse-channel-hub.css` still supplies broad outer defaults such as box sizing, button font inheritance, and surface variables. Its older layout selectors are not the current Switchboard component tree and must not be copied into a new root. A future layout should explicitly isolate its root and consume the certified token projection, leaving retired legacy ancestry inert.

## 8. Visual identity ledger

### Tokens and color roles

| Role | Canonical value |
|---|---|
| app/shell background | `#0c0c0d` |
| wall surface | `#0e0e0f` |
| stage surface | `#101011` |
| panel surface | `#151516` |
| elevated surface | `#1a1a1c` |
| sunken surface | `#080809` |
| strong/default/soft line | `#333336` / `#252527` / `#1c1c1e` |
| outer frame | `rgba(255,255,255,.12)` |
| primary/secondary/muted text | `#eaedf3` / `#a3abba` / `#878ea1` with `#9298ab` support |
| ember accent | `#f07a4b` |
| ember dim/wash | `#7a4433` / `rgba(240,122,75,.12)` |
| live/gold/rose/iris/danger | `#84d6a4` / `#dcab5e` / `#d0708a` / `#9aa0ec` / `#e0616e` |
| radius scale | `5px`, `8px`, `11px`, `14px`, pill `999px` |
| touch floor | `44px` on coarse pointers and touch-target paths |
| transition | `150ms` and `200ms`, shared eased curve |
| reduced motion | effectively immediate (`.001ms`) under `prefers-reduced-motion` |
| focus ring | `0 0 0 2px` background plus `0 0 0 4px` ember |

The dark neutral shell, ember identity, high-contrast light text, restrained semantic accents, squared-small radii, and three-font hierarchy are product identity, not an accident of the current grid. Alternative layouts may redistribute space and emphasis but should not silently become a different visual system.

### Typography from computed browser evidence

| Use | Family | Computed sample |
|---|---|---|
| domain title | Cormorant Garamond | `48.64px`, weight 500, line-height 1, `-1.216px` tracking at desktop |
| wall title | Cormorant Garamond | `22px/33px`, weight 500 |
| room signage | IBM Plex Mono | `10.5px`, weight 600, uppercase, `1.26px` tracking |
| channel title | Space Grotesk | `15px`, weight 600 |
| channel topic | IBM Plex Sans | `11.5px`, weight 400 |
| stage title | Space Grotesk | `18px`, weight 600 |
| message author | Space Grotesk | `13px`, weight 600 |
| message body | IBM Plex Sans | `13.5px/20.925px`, weight 400 |
| metadata | IBM Plex Mono | `9.5px` |
| composer | IBM Plex Sans | `13.5px` |
| context controls | IBM Plex Sans | `11.5px`, weight 500 |

Identity font is Space Grotesk, domain/display font is Cormorant Garamond, body/UI font is IBM Plex Sans, and technical metadata uses IBM Plex Mono. The domain title scales with `clamp(40px, 3.2vw, 50px)`.

## 9. Geometry matrix

All rows use the same canonical harness scene. Widths are CSS pixels; the 200% row uses the repository's 640-CSS-pixel equivalent target. Measurements are recorded in `geometry-ledger.json`.

| Target | Mast | Main topology | Wall/ribbon | Stage | Context open | Horizontal overflow |
|---|---:|---|---:|---:|---|---:|
| 1440 large desktop | 124 | `332 / 1108 / 0` closed; context adds docked 304 track | wall 332 | 1108 closed | 304-wide dock | 0 |
| 1280 desktop | 124 | `332 / 948` | wall 332 | 948 | 304 × 708 floating/modal presentation below dock threshold | 0 |
| 1024 tablet landscape | 124 | `332 / 692` | wall 332 | 692 | 304 × 648 floating/modal | 0 |
| 768 tablet portrait | 124 | one stage column below a 49 ribbon | ribbon 49 | 727 | 420 × 748 overlay | 0 |
| 390 phone | 161.63 | sequential single column | ribbon 49 | 569.38 | 362 × 507.06 bottom sheet | 0 |
| 320 small phone | 157.25 | sequential single column | ribbon 49 | 513.75 | 292 × 461.45 bottom sheet | 0 |
| 200% equivalent / 640 CSS px | 157.25 | compact ribbon + stage | ribbon 49 | 613.75 | 420 × 634.75 overlay | 0 |

Additional stable measurements: mast desktop target 124px, desktop wall 332px, context dock 304px, control-island nominal width 365px, stage measure token 780px, desktop channel node approximately `315 × 164px`, first fixture message approximately `54.42px` high, and composer approximately `100.25px` high. The context sheet is capped at 82% of the shell height on phone.

## 10. Responsive transformation model

The current presentation uses container queries rooted in the Channel Hub shell. Viewport width is evidence input; the shell's computed width is the implementation authority.

| Range/condition | Semantic transformation |
|---|---|
| `>=1300px` | Context becomes a third docked column and is a complementary region. The primary wall remains 332px and the stage consumes remaining space. |
| `1280–1299.98px` | Wide visual typography is active at exact 1280, but context remains an overlay because docking starts at 1300. |
| `<1279.98px` | Compact visual coordinates reduce identity scale/hide redundant mast breadcrumb; this does not change navigation semantics. |
| `1000–1299.98px` | Wall + stage remain; context is modal/floating with scrim and focus containment. |
| `768–999.98px` | Wall is removed from flow and the same channel model appears as a live ribbon; stage is primary. At `768–899px`, presence/invite copy compresses. |
| `620–767.98px` | Stacked mast plus ribbon/stage; context remains overlay rather than the phone sheet. |
| `<620px` | Sequential phone presentation: Floor and selected channel are alternate views of the same semantic navigation state; context becomes a bottom sheet; Floor keeps status/recovery visibility. |
| `<=360px` | Supporting control labels become icon-only while accessible names remain. |
| coarse pointer | Interactive target floor becomes 44px. |
| reduced motion | Transitions collapse to effectively immediate behavior. |

The `zoom_200` fixture is labeled “phone-equivalent” in fixture metadata, but executable CSS, geometry, screenshots, and tests consistently place its 640px equivalent in the ribbon/overlay band, not the `<620px` sequential phone band. This is an audit/documentation mismatch, not a browser failure.

No responsive mode may create a second selection model, re-request data merely because a panel moved, or replace semantic content with a visual-only facsimile.

## 11. Interaction, focus, scroll, and overlay map

| Surface | Input/behavior | Focus and dismissal contract | Layout constraint |
|---|---|---|---|
| channel wall | click; Arrow keys; Home/End; room collapse | roving `tabIndex`; selected channel remains semantic | Moving the wall must preserve registration order and selected target |
| Floor/channel navigation | wall/ribbon/phone controls | URL/history reflects semantic target; device resume is convenience only | Layout cannot create its own current-channel state |
| message list | native scrolling; focusable history region | `tabIndex=0`; stable row/tombstone identity | Keep one scroll owner; avoid nested competing message scrollers |
| composer | Enter sends; Shift+Enter newline; IME composition is guarded; attachment/GIF/retry actions | focus remains in reliable composer flow; errors are actionable | Do not remount on breakpoint/layout placement; controller owns scoped draft/send identity |
| context launcher | open, switch People/Material/Reference, close | exact trigger focus is restored; Escape closes current context layer | One controller and one request per pane scope |
| context dock | inline complementary surface | no page inerting or modal trap | Placement must communicate docked mode to the adapter |
| context overlay/sheet | dialog/sheet with scrim | trap focus, inert outside content, Escape and explicit close, restore exact trigger | Current adapter infers modality from computed `position` with `ResizeObserver`; a new layout must preserve or replace this with a narrow semantic placement API |
| profile view | trigger from identity/member surface | one dialog portal; Escape ladder and exact restoration | Never mount a profile overlay per layout region |
| profile editor | authorized edit, preview/inspector or stacked accordions | dirty/pending/failure/conflict/authority-loss paths retain keyboard access | Server-derived permissions/actions remain authoritative |
| command launcher | global fixed, draggable, collapsible | device persistence only; emits global open command | CSS offsets are coupled to current mast geometry and need deliberate adaptation |
| Design Studio | authorized command opens lazy host; Apply | one Apply closes and reloads through current flow | A future layout control belongs here only after contract/projection authority exists |

Profile layering is above recipe context (`z-index` 240 versus context's 20/40); the global command launcher is 220; the GIF modal is 1200. These are intentional cross-surface ordering relationships.

## 12. Content, state, and viewer matrix

The 24 certified state classes below are the design coverage floor. “Certified” here means the class has executable contract/browser coverage in the current harness family, not that every backend outcome was exercised against production.

| # | State class | Canonical presentation requirement | Authority |
|---:|---|---|---|
| 1 | Floor/home | identity, rooms/channels and status remain reachable | semantic navigation + wall model |
| 2 | selected channel | stage mast, history and allowed composer | semantic navigation + stage adapter |
| 3 | selected + unread | selection wins without erasing unread meaning | wall summary projection |
| 4 | unread channel | visible count/indicator and accessible label | wall summary projection |
| 5 | dense/long channel list | navigation scrolls without squeezing stage | wall CSS + stable channel keys |
| 6 | collapsed room | channels hidden locally; room remains operable | room component state |
| 7 | long titles/topics | wrap/truncate without horizontal escape | presentation CSS |
| 8 | restricted/read-only channel | entry/composer affordances match server capability | stage/wall capability projection |
| 9 | empty channel/history | typed empty message, stage remains oriented | stage adapter + state component |
| 10 | message tombstone | stable row replacement, not silent disappearance | message projection |
| 11 | loading/skeleton | shell identity and useful geometry retained | runtime state + skeleton |
| 12 | stale known content | retain known content with explicit stale status | controller/status projection |
| 13 | offline | explicit offline/recovery status; no false freshness | transport/controller status |
| 14 | recoverable failure | clear retry/action without shell loss | typed error/status component |
| 15 | typed denial | reason-appropriate denial, no privileged leak | server error/capability projection |
| 16 | unavailable presentation | fail-closed unavailable surface | presentation selection |
| 17 | context closed | launcher remains operable | context presentation state |
| 18 | context loading/empty/error/content | one context shell covers all typed pane states | context controller + views |
| 19 | owner self-profile view | owner fields/actions projected; no viewer impersonation | profile server contract |
| 20 | other-member profile | viewer-scoped visibility/actions only | profile server contract |
| 21 | profile edit authorized | editable fields/actions derived from response | profile controller/server action set |
| 22 | profile edit dirty/pending | save lifecycle is explicit and protected | profile draft/controller |
| 23 | profile save failure/conflict | local work and retry/reconciliation path remain visible | profile controller/fingerprint contract |
| 24 | profile authority lost | edit closes or degrades safely; server wins | profile authorization response |

### Viewer and permission invariants

- Owner, member, non-member, moderator, restricted, and read-only experiences are projections of server capability and visibility, not layout modes.
- A layout must not infer authorization from the presence of a button, a client role string, or a hidden region.
- Profile reads are target- and viewer-scoped. Profile actions and editable fields come from the server response.
- Context Material/Reference visibility and message attachment access remain capability-gated.
- Floor/home and recovery states must remain reachable on every viewport and in both alternative layouts.

## 13. Data and authority map

| Concern | Durable/semantic authority | Presentation responsibility | Forbidden competing owner |
|---|---|---|---|
| recipe identity | canonical recipe/binding and Config Core resolution | select supported presentation | client URL guess or legacy overlay |
| current Floor/channel | semantic navigation and URL/history | render wall/ribbon/phone view | per-layout selected-channel state |
| resume convenience | device local storage | suggest last useful target | treating it as durable selection truth |
| wall data | one wall summary controller/transport | render rooms/nodes/status | request per node or per breakpoint |
| messages/composer | stage adapter + reliable send/attachment controllers | rows, composer and typed send states | remounting controller when geometry changes |
| context | one context controller, lazy per pane scope | dock/modal/sheet placement | duplicate request because context moves |
| profiles | one host/controller/transport, server action set | portal view/edit presentation | profile instance per region/layout |
| layout identity | currently absent as a certified Channel Hub coordinate | future registered renderer branch only | query, local storage, role, viewport, `builder_config`, or unvalidated string |
| Shape Contract | versioned frontend/backend registry and hash | consume projected visual/presentation values | raw client token/layout mutation |
| Apply/invalidation | Config Core CAS/idempotency/history and existing reload path | close Design Studio and re-render resolved config | ad-hoc reload or parallel overlay persistence |

The existing context/controller architecture satisfies the key performance boundary: one controller identity is retained while the context surface changes physical placement. The same rule must govern future layout switching. No request should be made per render or breakpoint; a move must not create duplicate profile/context reads, message/member N+1 traffic, duplicate projection, or remount-induced fetches.

## 14. Layout-selection authority verdict

**Classification: `NARROW_PRESENTATION_CONTRACT_EXTENSION_REQUIRED`.**

| Required question | Proven answer |
|---|---|
| Does Channel Hub have a durable, sanctioned layout identifier? | No. `layoutProfile` exists in the generic canonical shape but is explicitly reserved compatibility data and `certified:false`. |
| What owns/validates the current value? | Config Core schema/resolver/translator carries the compatibility value; it does not certify an allowed Channel Hub layout registry. |
| Frozen Shape Contract or legacy only? | Neither registered frozen contract has a mutable layout coordinate; both mark topology/responsive/spacing/density immutable. Legacy translation stamps a canonical compatibility value. |
| Does Config Core persist it through CAS/idempotency/history/rollback? | The generic canonical object can carry it through those mechanisms, but owner patch is forbidden and there is no sanctioned layout mutation command/control. Persistence plumbing exists; product authority does not. |
| Does Design Studio have a control and preview? | No layout selector. Existing Channel Hub controls/previews concern the frozen visual coordinates and composition preview of one arrangement. |
| Does runtime projection expose it semantically? | No certified layout field is projected to the Channel Hub renderer. |
| Does renderer branch on it? | No. Production renders one Switchboard arrangement. Responsive CSS changes placement, not recipe layout identity. |
| Canonical default | The legacy compatibility stamp is `<recipe>.canonical`; the only executable arrangement is Switchboard. Neither is an approved two-layout registry value. |
| Unknown/removed/future values | The later registry must fail closed to a certified canonical default or typed unavailable state according to contract version; it must never pass an arbitrary string into a class/import path. |
| Can it change live after Apply today? | No layout control exists. The existing Config Core invalidation/reload path is suitable for a future certified coordinate and should be reused. |
| Can a legacy overlay or `builder_config` compete? | Not in the active authority path. Legacy input is translation material, not a second durable writer. Guard that invariant. |
| Would two layouts require a Shape Contract successor? | Yes. Both existing contracts freeze topology, so a further versioned successor is required, with frontend/backend registry parity and projection tests. |

### Narrow later implementation shape

This is a recon conclusion, not an implementation change:

1. Define a versioned Channel Hub Shape Contract successor with a small enumerated layout coordinate and canonical fallback.
2. Mirror the allowed registry and hash in frontend/backend authorities.
3. Add a Config Core mutation descriptor/control that uses existing CAS, idempotency, history, rollback, authorization, and invalidation.
4. Project the resolved semantic layout ID once to the recipe presentation.
5. Select one of exactly two registered layout roots plus canonical fallback; reject unknown values before renderer import/class selection.
6. Keep `SwitchboardRuntime` and all controller identities above the branch, so switching layout rearranges shared semantic slots without duplicating logic or requests.

## 15. Canonical strengths, defects/drift, and pressure points

### Strengths

- One semantic navigation model serves desktop wall, tablet ribbon, and phone sequential views.
- Controller and transport boundaries are separated from Switchboard presentation modules.
- Context already supports inline complementary and modal dialog semantics with focus restoration.
- Profile view/edit is a single global portal with server-derived capabilities.
- Typed loading, empty, stale/offline, denial, unavailable, tombstone, and save-conflict surfaces exist.
- Token, type, focus, coarse-pointer, reduced-motion, and responsive behavior are explicit and executable.
- Current suites prove no horizontal overflow and no serious/critical axe findings across the certified compact targets.

### Defects or drift found; not fixed in this read-only pass

| Finding | Classification | Impact |
|---|---|---|
| active reference index points to a nonexistent Shape Contract path | Audit mismatch | Reader friction; executable authority is still reconcilable |
| `zoom_200` fixture calls 640 CSS px “phone-equivalent,” while runtime uses ribbon/overlay until below 620 | Audit mismatch | Handoff could assume the wrong zoom topology if it trusts label over source |
| offline fixture description implies retained known rows, but the captured fixture has no cached wall rows | Audit mismatch | Screenshot proves offline status, not the full stale-known-content case |
| retired legacy layout selectors remain in `verse-channel-hub.css` alongside outer compatibility defaults | Deferred cleanup/pressure point | New roots need explicit isolation to avoid accidental ancestry coupling |
| command launcher offsets encode current mast/launcher geometry | Narrow implementation pressure point | Alternative mast geometry can collide unless offsets become layout-aware through a sanctioned seam |
| context modality is coupled to computed `position` observed by `ResizeObserver` | Narrow implementation pressure point | A new placement must preserve exact modal/docked behavior or expose semantic placement directly |
| both registered Channel Hub Shape Contracts make topology immutable and no layout registry exists | Layout foundation gap | Blocks implementation, not design |

No baseline-breaking rendering or accessibility defect was found in the exercised conditions. This recon did not attempt to repair documentation or legacy CSS because the task is read-only.

## 16. Safe design axes and candidate territories

### Safe differentiation axes

- arrangement and relative placement of mast, navigation, stage, composer, and context;
- stage emphasis versus community/Floor emphasis;
- persistent rail versus summoned drawer/ribbon, while retaining one navigation model;
- context as adjacent workbench, overlay, or sheet when modality semantics remain correct;
- density, grouping, whitespace, dividers, and region framing within certified accessibility/type/token bounds;
- responsive recomposition unique to each layout, with all capabilities retained;
- visual hierarchy of identity, channel orientation, unread state, and activity;
- layout-specific root classes/data attributes selected only from a certified registry.

### Invalid differentiation

- removing Floor/home, context tabs, profile/edit, attachments/actions, status/recovery, or command access;
- changing permissions, message semantics, API/service signatures, server action sets, or viewer scoping;
- creating a second selected-channel state, separate message list/controller, duplicate composer, or per-layout profile/context host;
- using viewport, role, URL query, local storage, feature-flag string, or legacy `builder_config` as durable layout identity;
- silently changing the frozen visual Shape Contract values while claiming only arrangement changed;
- losing keyboard order, exact focus return, inert behavior, reduced motion, coarse touch targets, or typed state surfaces;
- treating desktop Switchboard ancestry selectors as recipe semantics.

### Candidate territories considered

1. **Stage-forward rail:** a restrained domain rail and compact channel navigator give the conversation the largest continuous canvas; context appears as an adjacent workbench on wide screens and a modal/sheet below it. Primary risk is keeping Floor/status visible and avoiding a rail that becomes an undersized clone of the wall.
2. **Community map with summoned stage:** Floor and room/channel relationships are the dominant home composition, with a selected conversation entering as a deliberate focused surface. Primary risk is preserving fast channel switching and ensuring the conversation never feels like a disposable overlay.
3. **Split-focus studio:** navigation/activity and conversation share a balanced workspace, with People/Material/Reference as a first-class contextual workbench. Primary risk is excessive simultaneous chrome at 1024–1280 and maintaining one accessible modal fallback.
4. **Conversation stack:** identity, current channel, history, composer, and a compact channel switcher form a vertically legible sequence, while community/context surfaces are summoned. Primary risk is making Floor and multi-room orientation too latent.

### Exactly two recommended design directions

Claude Design should develop **Stage-forward rail** and **Community map with summoned stage**. They create genuinely distinct arrangements—conversation-primary versus community-primary—without requiring different product capabilities or data behavior. The other two territories are useful pressure tests, not requested output.

## 17. Implementation risk ledger

| Risk | Severity | Later mitigation/proof |
|---|---|---|
| client-only layout authority bypasses Config Core | Critical | versioned contract, backend/frontend registry parity, mutation authorization, fail-closed tests |
| an existing frozen hash is mutated in place | Critical | create another successor; preserve v1 `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`, v2 `sha256:a6862aa5cf1f0f684f1bd6b70e288190a4421bbe9c487b2e4445d44e44a56ac1`, and exact-binding compatibility |
| controller duplication across layout root | High | place runtime/controllers above branch; mount only one active layout root |
| remount causes context/profile/message refetch | High | stable controller identities and request-ledger tests during live layout Apply/reload |
| modal/docked context loses trap, inert, or focus return | High | semantic placement adapter plus the current context browser matrix at every new target |
| message/composer gains competing scroll owners | High | one history scroller, stable stage measure, composer keyboard/IME suites |
| launcher collides with changed mast geometry | Medium | replace hard-coded Switchboard offsets with certified root geometry variables/adapter |
| legacy Channel Hub CSS leaks into new root | Medium | isolated layout-root selectors; retain only intentional outer reset/token inputs |
| responsive design drops Floor or context capability | High | seven-target parity matrix for each layout and explicit capability inventory |
| unknown layout imports/classes are accepted | Critical | allowlisted registry, canonical fallback/typed unavailable behavior, adversarial contract cases |
| 200% layout is assumed to be 390px phone | Medium | certify 640-CSS-pixel equivalent separately and test actual `<620` phone band |
| design treats owner UI as authorization | High | server action/field projection remains unchanged; owner/member/adversarial profile suites |

## 18. Canonical screenshot and evidence index

Evidence folder: `docs/reports/self-verse-variant-layer/layouts/channel-hub-canonical-layout-recon-evidence-2026-08-14/`

### Twelve required anchors

| Anchor | File | What it proves |
|---:|---|---|
| 1 | `01-desktop-default-overview-1440.png` | desktop Floor overview, mast, wall, status and canonical shell |
| 2 | `02-desktop-active-conversation-composer-1440.png` | selected stage, history, actions and focused composer |
| 3 | `03-desktop-context-people-docked-1440.png` | People context as the wide docked complementary region |
| 4 | `05-tablet-landscape-selected-1024.png` | wall + selected stage at compact desktop/tablet landscape |
| 5 | `07-tablet-context-overlay-768.png` | tablet modal context, scrim and constrained overlay |
| 6 | `08-phone-floor-390.png` | sequential phone Floor/home state |
| 7 | `09-phone-active-channel-390.png` | same phone semantic state after channel selection |
| 8 | `10-phone-context-sheet-390.png` | phone bottom sheet context presentation |
| 9 | `12-owner-self-profile-view-1440.png` | owner self-profile dialog/view projection |
| 10 | `13-profile-edit-inspector-1440.png` | desktop profile editor split preview/inspector |
| 11 | `15-loading-skeleton-1440.png` | canonical loading geometry and status surface |
| 12 | `16-offline-known-content-1440.png` | typed offline status/failure presentation; fixture does not prove cached rows |

### Supporting captures

| File | Additional proof |
|---|---|
| `04-compact-desktop-selected-1280.png` | exact 1280 wide-visual/non-docked-context boundary condition |
| `06-tablet-portrait-ribbon-selected-768.png` | ribbon replaces wall while selection and stage persist |
| `11-small-phone-active-channel-320.png` | small-phone label compression and no overflow |
| `14-profile-edit-stacked-390.png` | phone editor stack and mobile action bar |
| `17-zoom-200-equivalent-channel-640.png` | 200% equivalent uses ribbon/stage rather than sequential phone |

### Ledgers and capture reproducibility

- `capture-index.json`: viewport/mode/scene/index metadata for all 17 captures.
- `geometry-ledger.json`: measured shell, mast, grid, wall/ribbon, stage, composer, context and overflow geometry for seven conditions.
- `computed-visual-ledger.json`: computed fonts, sizes, colors, radii, shadows, motion and focus/token samples.
- `capture-recon-evidence.mjs`: fixture-only read/capture script used to reproduce compact evidence; it is not imported by production.

## 19. Tests, probes, and exact results

| Verification | Exact result |
|---|---|
| every focused Channel Hub frontend `.mjs` contract file in runtime, Switchboard, send/context, profile and related command/design boundaries | **32 files passed; 0 failures** |
| `npx playwright test tests/visual/switchboard-responsive-parity.spec.ts` | **138 passed; 0 failed; 8.4 minutes** |
| `npx playwright test tests/visual/channel-hub-profile-p1.spec.ts tests/visual/channel-hub-profile-p2.spec.ts` | **110 passed; 0 failed; 3.0 minutes** |
| responsive axe checks at 1024, 768, 390, and 320 with context closed/open | **0 serious or critical findings** (within the responsive parity suite) |
| all seven horizontal-overflow probes | **0 CSS-pixel overflow** |
| backend `channelHubPresentationSelectionContract.mjs` | **8 passed; 0 failed** |
| backend `designStudioR5ChannelHubContract.mjs` | **38 passed; 0 failed** |
| backend `variantLayerResolverTranslatorContract.mjs` | **31 passed; 0 failed** |
| `npm run build` in `rora-frontend` | **passed; 2,364 modules transformed; 18.79s** |
| recon artifact validation | **3 JSON files parsed; capture script syntax passed; all 17 indexed PNGs exist and identify as readable PNG images; 0 missing artifacts** |
| final worktree/whitespace check | Recon text artifacts have **0 trailing-whitespace findings**. Repository-wide `git diff --check` reports only the pre-existing owner change at `docs/parking3.md:1196` (“new blank line at EOF”); that file was intentionally preserved. |

The build emitted the repository's existing advisory that some generated chunks exceed 500 kB. This recon changed no production bundle input, so it is recorded as an existing build characteristic rather than a recon regression. Backend verification was limited to local contract imports/execution; no database command or production request was issued.

## 20. Disposition

| Classification | Items |
|---|---|
| Fixed | None. Read-only scope prohibited product/documentation cleanup. |
| Partially fixed | None. No product edits were attempted. |
| Deferred | versioned layout coordinate and registry; layout root seam; context placement API if needed; launcher geometry adaptation; explicit new-root CSS isolation |
| Audit mismatch | stale Shape Contract document pointer; inaccurate 200%-fixture “phone-equivalent” label; offline capture fixture description exceeds what its cached content proves |
| Not a blocker | current Switchboard rendering, controller separation, responsive baseline, profile/context semantics, tests and accessibility floor |

## 21. Claude Design Intake

### Product intent

Channel Hub is a live community conversation product. People need to orient in a domain, move among rooms/channels, see unread and access state, enter a reliable conversation, send messages and attachments, open People/Material/Reference context, inspect profiles, edit their own profile when authorized, and recover from loading/offline/denial states. Two layouts may tell different spatial stories, but neither may become a reduced feature edition.

### Identity and current baseline

- Exact recipe: `chat_community.channel_hub/1`.
- Current canonical presentation: Switchboard.
- Current arrangement: identity mast over desktop wall + stage, with a docked context column only at `>=1300px`; wall becomes a ribbon below 1000; phone below 620 uses sequential Floor/channel views and a context bottom sheet.
- Primary recon verdict: `YELLOW / LAYOUT_FOUNDATION_GAP`.
- Layout authority verdict: `NARROW_PRESENTATION_CONTRACT_EXTENSION_REQUIRED`.

### Capabilities both layouts must retain

- Floor/home; domain identity; room grouping; channel selection; unread/access state; dense and long content.
- Selected stage; stage mast/topic; scrollable messages; tombstones; empty/history states.
- Reliable composer; Enter/Shift+Enter/IME semantics; attachment, GIF, retry and read-only/denial behavior.
- People, Material and Reference through one context controller with correct dock/modal/sheet focus behavior.
- Owner and other-member profile views; authorized edit; dirty/pending/failure/conflict/authority-loss behavior.
- Loading, stale, offline, recoverable error, typed denial and unavailable states.
- Global command launcher and authorized Design Studio entry.

### Reusable inventory

Reuse unchanged: wall, room group, channel node, message list, composer, People/Material/Reference, status/skeleton/typed states, runtime controllers/adapters/transports, profile host/overlay/editor, command launcher and Design Studio host. Reuse through a thin placement seam: mast, stage, context pane. Replace only the canonical layout root/orchestration and its responsive arrangement CSS.

### Visual/token identity

Retain the dark neutral surface stack, ember `#f07a4b`, light/secondary text hierarchy, Space Grotesk + Cormorant Garamond + IBM Plex Sans/Mono roles, small/squared radii, explicit semantic status accents, two-layer ember focus ring, reduced-motion behavior and 44px touch floor. Geometry may change; the identity system should remain recognizable.

### Responsive and accessibility floor

Design every layout at 1440, 1280, 1024, 768, 390, 320, and 200%/640-CSS-pixel equivalent. Preserve keyboard order, roving channel navigation, one message scroller, exact focus return, Escape ladder, inert/trap only in modal context, accessible icon-only labels, coarse touch targets, reduced motion, no horizontal overflow, and zero serious/critical axe findings in the current scan scope.

### State/viewer floor

Use the 24-row matrix in section 12. At minimum, boards must visibly cover Floor, selected/unread, dense/long, empty/tombstone, loading, stale/offline, recoverable error, typed denial, context loading/empty/error/content, owner versus other-member profile, edit dirty/pending/failure/conflict, restricted/read-only, and authority loss.

### Safe axes and known pressure points

Safe: community-versus-conversation emphasis, region placement, rail/wall/drawer/ribbon treatment, context workbench placement, density/hierarchy, layout-root framing, and responsive recomposition. Pressure points: current shell owns ordering; context modality observes computed placement; launcher offsets assume current mast geometry; legacy outer CSS must be isolated; the v1 Shape Contract freezes topology; no certified layout registry exists.

### Required repository inspection paths

- `rora-frontend/src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx`
- `rora-frontend/src/blocks/features/channel-hub/runtime/semanticNavigation.js`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardShell.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/`
- `rora-frontend/src/blocks/features/channel-hub/profile/`
- `rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx`
- `rora-frontend/src/selfVerseCommandLauncher.css`
- `rora-frontend/src/designStudio/core/recipes/channelHub/` (inspect both registered contracts; neither contains layout selection)
- `backend-logic/verseArch/designStudio/core/recipes/channelHub/`
- `backend-logic/verseArch/channelHub/presentationSelection.js`
- `docs/self-verse-design/chat-community/recipes/channel_hub/channel_hub_recipe_core_spec.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_shape_contract_v1.md`
- this report's evidence folder and `capture-index.json`

### Canonical captures

Use the 17 files indexed in section 18. The 12 required anchors prove overview, active composer, docked context, tablet selection, tablet overlay, phone Floor/channel/sheet, owner profile, profile edit, loading and offline. The five supporting captures prove exact 1280, ribbon-at-768, 320 compression, stacked mobile edit and 200%/640 behavior.

### Requested design deliverables

Produce one combined blueprint for exactly two genuinely distinct arrangements:

1. **Stage-forward rail**—conversation-primary.
2. **Community map with summoned stage**—community-primary.

For each, provide complete desktop/tablet/phone designs, all capability/state/viewer boards, and one standalone interactive HTML design specification per layout (or one combined standalone artifact with unambiguous switching and complete state boards). Include component reuse/placement annotations, responsive transition rules, focus/overlay notes, and a handoff note that layout selection requires a versioned Shape Contract/Variant Layer extension before implementation.

### Invariants for exactly two alternative layouts

- Same recipe, API/service signatures, semantic navigation, controller identities, viewer authority and data model.
- Same complete capability and 24-state floor; no feature disappears.
- One active layout root, one wall model, one stage/message scroller, one composer, one context controller, one profile host and one command launcher.
- No durable layout choice outside the certified Config Core/Shape Contract path.
- Unknown/removed layout values fail closed; no arbitrary dynamic import/class value.
- Responsive movement does not request, refetch, duplicate, remount, or change authorization.
- Accessibility, focus, touch, motion and overflow floors remain at least as strong as the canonical baseline.

## 22. Final stop statement

CHANNEL HUB CANONICAL LAYOUT RECON YELLOW / LAYOUT_FOUNDATION_GAP. The current chat_community.channel_hub/1 presentation has been decomposed across 7 target conditions into 12 semantic regions, 28 components, 13 style authorities and 24 certified state classes. Its reusable capabilities, canonical-only orchestration, responsive transformations, token system, interaction/focus behavior and authority boundaries are fully mapped. Layout selection is classified as NARROW_PRESENTATION_CONTRACT_EXTENSION_REQUIRED. The Claude Design intake contains 17 canonical captures, the complete component/reuse and geometry ledgers, safe differentiation axes and explicit invariants for exactly two alternative layouts. No production source, data, contract, binding or runtime behavior changed; no commit, push or deployment occurred.
