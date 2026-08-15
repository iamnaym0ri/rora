# Channel Hub — Two Alternative Layouts — Implementation-Grade Blueprint

**Commission:** `channel_hub_two_alternative_layouts_design_commission`
**Recipe:** `chat_community.channel_hub/1`
**Canonical presentation (unchanged):** Channel Hub Switchboard — public key `channel_hub_switchboard_v2`
**Design date:** 2026-08-14
**Design verdict:** two complete alternatives delivered
**Implementation authority (unchanged by this document):** `NARROW_PRESENTATION_CONTRACT_EXTENSION_REQUIRED`

Deliverables in this project:

| File | What it is |
| --- | --- |
| `Channel Hub Layout A - Stage Forward Rail.html` | Standalone interactive design specification for Alternative A (7 targets × 33 state boards × dark/light × reduced motion × annotations) |
| `Channel Hub Layout B - Community Map.html` | Same for Alternative B |
| `alt/ch.css` | Shared semantic token + primitive layer consumed by both (no layout in it) |
| `alt/ch-data.jsx` | Shared fixture data, state registry, and the **shared** message stream / composer / context / profile / status primitives |
| `alt/ch-harness.jsx` | Shared specification harness (identical for both, so they compare 1:1) |
| `alt/a.css` + `alt/ch-a.jsx`, `alt/b.css` + `alt/ch-b.jsx` | The only per-alternative code: one layout root each |

The file split is itself the handoff claim: **everything that is not the layout root is shared.**

---

## 1. Naming honesty and source authority

### 1.1 Names

“Stage-forward rail” and “Community map with summoned stage” are the commission’s working names and are retained. Proposed user-facing names for Design Studio are in §14. Proposed semantic identifiers (`channel_hub.layout.stage_forward_rail.v1`, `channel_hub.layout.community_map.v1`) are **proposals only**. No frozen contract supports them today; nothing in this document asserts otherwise.

### 1.2 What was read

Authority order applied: owner commission → executable repository → recon measurements → supplied screenshots → design judgement.

- The full commission and the full canonical layout recon report (through EOF), including the geometry, computed-visual and capture ledgers described in its §18.
- The 16 owner-supplied captures of the current polished recipe, including the light Design-Studio appearance.
- Live read-only source from `iamnaym0ri/rora@main`:
  - `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardShell.jsx`
  - `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboardViewModel.js`
  - `rora-frontend/src/blocks/features/channel-hub/runtime/presentationSelection.js`

No production file, contract, fixture, test, or configuration was modified. Nothing was committed.

### 1.3 Findings from the live read that this design is bound to

These are the load-bearing facts taken from source rather than from the report, and they changed the design:

1. **Presentation selection is already a fail-closed allowlist.** `selectChannelHubPresentation` accepts exactly one public value (`channel_hub_switchboard_v2`) and otherwise returns family `unavailable` with a typed diagnostic (`canonical_presentation_loading` / `canonical_presentation_unavailable` / `canonical_public_value_missing` / `canonical_public_value_invalid`). A future layout coordinate belongs **inside that same decision**, with new diagnostics in the same shape (e.g. `canonical_layout_value_invalid`). State board 12b renders that surface for both alternatives.
2. **The shell already owns exactly the state a layout root may own.** `SwitchboardShell` holds only `view` (floor/channel), `selectedChannelId`, `openContext`, and `closingContext`, publishing `data-phone-view`, `data-context`, `data-context-phase`, `data-network` for tests. Both alternative roots are specified to own the same four things and publish the same attributes — nothing more.
3. **Context close is a two-phase transition with a hard focus rule.** `CONTEXT_EXIT_MS = 240`; the pane keeps rendering while it animates out, and focus returns to the trigger **only after the surface is really gone** (a modal pane makes the mast inert; returning focus mid-exit lands on `<body>`). Both alternatives inherit this rule verbatim, including B’s map-column swap.
4. **Leaving to the Floor drops context; switching channels re-scopes it.** Both alternatives implement exactly this (A’s Floor spine/dock-bar button and B’s “← The Floor” clear context; channel→channel keeps the surface open).
5. **The wall is paginated and the stage identity is independent of it** (`wall.nextCursor`, `stageIdentity`, `findChannel` returns null when the open channel is off-page). Therefore neither alternative may derive stage identity from its navigator, and both must show a “load more” affordance. Both do (dense-list boards).
6. **Design Studio paint arrives as a bounded `{"--chdz-*": value}` map applied to the root element’s `style`, with `data-design-bound="true"`.** The shell branches on nothing in it. Both alternative roots take the same map on their own root and consume it only through tokens; this is why the light board works without a single new visual property.
7. **Vocabulary is fixed and was wrong in the first draft of this design.** Channel kinds are `announcement | media | contribution | notes | talk`; access is `readable | locked`; posting is `read_only | disabled`; presence is `active | recent | offline`; network state is the eight-value `NETWORK_STATE`; typed HTTP copy comes from `HTTP_ERROR_PRESENTATION`; control truth is `real | permission_hidden | honestly_unavailable | deferred | retry | error`. Both artifacts were corrected to this vocabulary — including the rule that a `permission_hidden` control is **absent**, never disabled-looking, and that counts render through `formatCount` (`1240 → 1.2k`).

### 1.4 Discrepancies recorded, not silently absorbed

| # | Discrepancy | Handling here |
| --- | --- | --- |
| D-1 | Recon reports the active Shape Contract index pointing at a nonexistent path. | Documentation drift only; not re-pointed by this design pass. |
| D-2 | Recon reports the `zoom_200` fixture labelled “phone-equivalent” while executable CSS puts 640 CSS px in the ribbon/overlay band. | Both artifacts expose **640 @200%** as its own target with its own band and never as the `<620` phone topology. |
| D-3 | Recon reports the offline fixture proving status only, with no cached wall rows. | Both alternatives specify and render *offline **with** cached rows* (board 10) as the real requirement. |
| D-4 | Recon lists “ember accent” and font roles as canonical, but Design Studio can repaint them. | Neither alternative hard-codes ember; every accent resolves from a token. Proven by the light board. |
| D-5 | Recon’s component census predates nothing here, but the paginated-wall constraint (§1.3.5) is not called out in it. | Added to both designs as an explicit navigation rule. |

---

## 2. Canonical baseline, in one page

One presentation, one arrangement: a full-width 124px identity mast above a 332px Floor wall of multi-line channel cards and a stage; context docks as a third column only at ≥1300; the wall becomes a 49px ribbon below 1000; below 620 the Floor and the selected channel are sequential views of one semantic state and context becomes an 82%-capped bottom sheet. Seven certified targets, 12 semantic regions, 28 production components, 13 style authorities, 24 certified state classes, zero horizontal overflow, no serious/critical axe findings in scan scope.

What that baseline gets right and both alternatives keep: one semantic navigation model; controllers/transports separated from presentation; context that is inline-complementary *or* modal with exact focus restoration; one profile portal with server-derived capability; typed loading/stale/offline/denial/unavailable/tombstone/conflict surfaces; explicit token, focus, coarse-pointer and reduced-motion behaviour.

What it constrains and both alternatives change: the arrangement is owned by one shell; identity consumes a full-width band; navigation is one wide card wall; context can only appear to the right of the stage.

---

## 3. Shared capability and component inventory

Both alternatives consume the identical set. “Shared” below means literally the same module in the artifacts, and the same production component after implementation.

| Capability | Shared implementation | Classification for both layouts |
| --- | --- | --- |
| Runtime, controllers, adapters, transports | `SwitchboardRuntime` + wall/context/send/profile controllers | `REUSE_UNCHANGED` — mounted **above** the layout branch |
| Semantic navigation, URL/history | `semanticNavigation.js` | `REUSE_UNCHANGED` |
| Presentation selection / fail-closed | `presentationSelection.js` + `ChannelHubPresentationUnavailable` | `CONTRACT_EXTENSION_REQUIRED` (layout value validated in the same decision) |
| Room grouping, channel nodes, unread/access | `SwitchboardWall`, `SwitchboardRoomGroup`, `SwitchboardChannelNode` | `REUSE_UNCHANGED` semantics; `NEW_LAYOUT_CSS` for node geometry |
| Compact channel switching | `SwitchboardChannelRibbon` | `RESPONSIVE_ADAPTER` — reused as A’s summoned drawer list and B’s channel strip |
| Message history | `SwitchboardMessageList` | `REUSE_UNCHANGED`, one scroller |
| Composer + attachments/GIF/retry | `SwitchboardComposerFrame`, `SwitchboardControl` | `REUSE_UNCHANGED` |
| Context shell + People/Material/Reference | `SwitchboardContextPane` + 3 views + `SwitchboardContextStates` | `REUSE_WITH_PLACEMENT_ADAPTER` |
| Status / skeleton / typed states | `SwitchboardStatus`, `SwitchboardSkeleton`, `switchboardBits` | `REUSE_UNCHANGED` |
| Domain identity | `SwitchboardDomainMast` | `REUSE_WITH_PLACEMENT_ADAPTER` (placement + scale variant only) |
| Stage composition | `SwitchboardStage` | `REUSE_WITH_PLACEMENT_ADAPTER` |
| Profile view / edit | `ChannelHubProfileHost` → overlay → editor + part families | `GLOBAL_PRIMITIVE`, one portal |
| Command launcher | `selfVerseCommandLauncher`, injected Verse-wide **above** the layout root | `GLOBAL_PRIMITIVE` — **neither alternative hosts an entry point for it**; layout work only, no new access logic |
| Design Studio entry | `designStudioRuntimeHost` | `GLOBAL_PRIMITIVE` |
| Layout root | — | `NEW_LAYOUT_ORCHESTRATION` + `NEW_LAYOUT_CSS`, one per alternative |
| Second controller / composer / message list / profile host / context controller / permission check | — | `FORBIDDEN_DUPLICATION` |

Nothing in either alternative needs a component that does not exist. No component was judged un-reusable.

---

## 4. Alternative A — Stage-forward rail

### 4.1 Thesis

The conversation is the primary spatial anchor. **There is no full-width identity mast.** Identity, Floor and the whole navigation model live on a two-part left edge — a 56px domain spine plus a 248px single-line navigator — so the stage runs edge-to-edge from the top of the window to the composer. Orientation is carried by a 34px breadcrumb strip that belongs to the stage, not to the window.

Why this is not the canonical Switchboard: the canonical arrangement spends its top band and 332px of width on identity and multi-line cards; A spends 304px of edge on *everything* navigational and gives the rest to history. Density inverts: canonical nodes are ~315×164px cards; A’s nodes are 32px rows.

### 4.2 Region hierarchy

```
A root  [NEW_LAYOUT_ORCHESTRATION · one active root · owns view/selectedChannelId/openContext/closingContext only]
├── R1  Domain spine 56                                  NEW_LAYOUT_ORCHESTRATION
│     crest · Floor · (Channels, when the rail is summoned) · Unread · Jump · Self
├── R3  Navigator rail 248 / 220                         NEW_LAYOUT_CSS
│   ├── R2  Domain identity block                        REUSE_WITH_PLACEMENT_ADAPTER (Cormorant 23px, 2-line clamp)
│   ├── Jump-to-channel field (channel filter, not the Verse command panel)  REUSE_UNCHANGED
│   ├── R4  Room groups → channel rows                   REUSE_UNCHANGED semantics · NEW_LAYOUT_CSS
│   │        glyph · name · access tag · unread(formatCount) | presence
│   ├── “↓ Load more channels”                           REUSE_UNCHANGED (wall.nextCursor)
│   └── R12 Self entry (profile)                         GLOBAL_PRIMITIVE
├── R7  Stage column
│   ├── R1b Orientation strip 34                         NEW_LAYOUT_ORCHESTRATION
│   │        verse › room › #channel  ·  context tabs (People/Material/Reference)
│   ├── R6  Floor surface (when view=floor)              REUSE_UNCHANGED wall model
│   │        display identity · status · “Needs you” digest · quiet channels · here-now · rooms
│   ├── R7b Stage mast                                   REUSE_WITH_PLACEMENT_ADAPTER
│   ├── R8  Message scroller (ONE)                       REUSE_UNCHANGED
│   └── R9  Composer                                     REUSE_UNCHANGED
├── R10 Context: dock 336 | modal 336 | phone sheet      REUSE_WITH_PLACEMENT_ADAPTER
├── R5  Summoned navigator: 288 left drawer | phone sheet RESPONSIVE_ADAPTER
├── R5b Phone dock bar 56 (Floor · Channels · Context · You)  NEW_LAYOUT_ORCHESTRATION
└── R11 Profile portal (one)                             GLOBAL_PRIMITIVE
```

### 4.3 Per-target geometry (CSS px, measured in the artifact)

| Target | Band | Spine | Navigator | Stage column | Context | Message measure | Composer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1440×900 | W1 | 56 | 248 rail | 1136 → 800 with dock | dock 336, non-modal | 820 max (756 with dock) | 820 max, 22px gutters |
| 1280×820 | W2 | 56 | 248 rail | 976 | modal panel 336, inset top 44 / right 14 / bottom 14 | 820 | 820 |
| 1024×768 | W3 | 56 | 220 rail | 748 | modal panel 336 | 704 (18px gutters) | 704 |
| 768×1024 | W4 | 56 | summoned 288 drawer (modal) | 712 | modal panel 336 | full width, 16px gutters | full width |
| 640×800 @200% | W5 | 56 | summoned 288 drawer (modal) | 584 | modal panel 336 | full width, 16px gutters | full width |
| 390×844 | W6 | — | summoned sheet ≤82% | 390 full-bleed | sheet ≤82% | full width, 14px gutters | 12px gutters |
| 320×568 | W7 | — | summoned sheet ≤82% | 320 full-bleed | sheet ≤82% | full width, 14px gutters | 12px gutters; send hint hidden, `aria-label` retained |

Fixed vertical geometry: orientation strip 34; stage mast 58–66 (wraps at W6/W7); phone dock bar 56 with 44px minimum targets; context sheet capped at 82% of shell height (canonical parity).

### 4.4 Responsive transformation rules

| Boundary | Transformation |
| --- | --- |
| ≥1360 (W1) | Context becomes the third region — an adjacent, non-modal workbench (`role=complementary`), 336 wide. Stage narrows; **no re-request, no remount.** |
| 1200–1359 (W2) | Context is a modal panel inset in the stage: scrim, focus trap, outside `inert`. The rail stays. |
| 980–1199 (W3) | Rail 248 → 220; gutters 22 → 18. Nothing is dropped. |
| 700–979 (W4) | Rail leaves the flow and becomes a summoned 288 drawer from the left, modal. The spine remains, so Floor/Unread/Jump/Command/Self stay one tap away. Stage is primary. |
| 620–699 (W5) | Identical composition to W4 at a smaller measure. **This is the 200%-zoom band, not the phone band.** |
| <620 (W6) | Spine and rail both leave; the stage is full-bleed and a 56px dock bar (Floor · Channels · Context · You) takes over. The navigator becomes a bottom sheet; context becomes a bottom sheet. The conversation stays mounted underneath. |
| ≤360 (W7) | Dock-bar labels become icon-only with accessible names retained; the stage mast wraps to two lines; composer hint text is hidden (the behaviour is unchanged). |
| coarse pointer | 44px interactive floor across spine, rows, tabs, dock bar. |
| reduced motion | Drawer/sheet/skeleton animation collapses to effectively immediate. |

A’s phone model is deliberately *not* canonical: canonical phones sequence Floor↔channel through a top ribbon; A keeps the conversation resident and summons everything else.

---

## 5. Alternative B — Community map with summoned stage

### 5.1 Thesis

The community is the primary spatial anchor. The Floor is a **ground plane** — room terraces of channel cards carrying topic, access, unread, presence and an activity profile — and it keeps the large Cormorant domain display as part of its content, not as window chrome. Opening a channel **summons** the stage as an inset focus card above that ground. On wide screens the map never leaves; below 980 the card covers the ground with a visible 10px seam; on phones it pushes as a full view. Returning is always one control (“← The Floor”), and the return is what closes context.

Why this is not the canonical Switchboard: canonical Floor is a permanent 332px wall column *beside* a stage; B’s Floor is a full-window composition that the stage is invited into. Canonical context appears to the right of the stage; B’s context takes the **map column on the left**, so the stage width never changes when context opens.

### 5.2 Region hierarchy

```
B root  [NEW_LAYOUT_ORCHESTRATION · one active root · same four pieces of state as A]
├── R1  Ground plane (map) — the scroller for view=floor      NEW_LAYOUT_ORCHESTRATION
│   ├── R2  Domain header (scrolls with the map)              REUSE_WITH_PLACEMENT_ADAPTER
│   │        Cormorant clamp(40px,3.6vw,54px) · topic · here-now · Invite · Self
│   ├── R13 Status region (loading skeleton / stale / offline / error)  REUSE_UNCHANGED
│   └── R4  Room terraces: signage column 184 + card grid     REUSE_UNCHANGED semantics · NEW_LAYOUT_CSS
│            card = glyph · name · access · unread · 2-line topic · presence beads · last · activity profile
│            “↓ Load more channels · wall is paginated”       REUSE_UNCHANGED (wall.nextCursor)
├── R3  Map column 352 / 320 (view=stage, W1–W2)              NEW_LAYOUT_CSS
│        “← The Floor” · verse label · Self · room tabs · mini cards for the active room
├── R3b Room towers 92 (W3) → room-map dialog                 NEW_LAYOUT_CSS + RESPONSIVE_ADAPTER
├── R7  Summoned stage card                                   REUSE_WITH_PLACEMENT_ADAPTER
│   ├── R5  Channel strip (W4–W7): ← Floor · channel chips · Self   RESPONSIVE_ADAPTER
│   ├── R7b Stage mast + context tabs                         REUSE_WITH_PLACEMENT_ADAPTER
│   ├── R13 Status row                                        REUSE_UNCHANGED
│   ├── R8  Message scroller (ONE)                            REUSE_UNCHANGED
│   └── R9  Composer                                          REUSE_UNCHANGED
├── R10 Context: workbench 352 replacing the map column (W1–W2) | modal 420 (W3–W5) | sheet (W6–W7)
└── R11 Profile portal (one)                                  GLOBAL_PRIMITIVE
```

### 5.3 Per-target geometry (CSS px, measured in the artifact)

| Target | Band | Map / towers | Stage card | Context | Message measure |
| --- | --- | --- | --- | --- | --- |
| 1440×900 | W1 | column 352, inset 12, gap 12 | 1052 × (900−24), radius 14, elevated | workbench 352 **replacing** the column — stage width unchanged | 780 max, 20px gutters |
| 1280×820 | W2 | column 320 | 924 × (820−24) | workbench 320, same swap | 780 |
| 1024×768 | W3 | towers 92 (Floor + one per room, unread badge) | 900 × (768−20) | modal 420 × 78% | 780 |
| 768×1024 | W4 | ground behind, 10px seam visible | 768 × (1024−10), top corners 14 | modal 420 | full width, 20px gutters |
| 640×800 @200% | W5 | ground behind, 10px seam | 640 × (800−10) | modal 420 | full width |
| 390×844 | W6 | Floor is the default view; stage pushes | 390 × 844, no radius | sheet ≤82% | full width, 14px gutters |
| 320×568 | W7 | Floor default; stage pushes | 320 × 568 | sheet ≤82% | full width; strip chips compress, hint hidden |

Card grid: `repeat(auto-fill, minmax(258px, 1fr))` at W1–W2, `minmax(236px,1fr)` at W3, single column at W6–W7. Terrace signage becomes an inline header row below 980.

### 5.4 Responsive transformation rules

| Boundary | Transformation |
| --- | --- |
| ≥1200 (W1–W2) | Map column + summoned card coexist. Room tabs let you browse another room’s cards **without leaving the open conversation**. Context swaps with the map column; the stage never resizes, so the message measure and scroll position are stable. |
| 980–1199 (W3) | The map compresses to 92px room towers; a tower opens that room’s cards as a modal room-map dialog. Context becomes a 420 modal over the card. |
| 700–979 (W4) | The card is summoned over the ground with a 10px seam; a channel strip appears inside the card for one-tap switching plus “← Floor”. Ground scroll position is preserved behind. |
| 620–699 (W5) | Same as W4 at a smaller measure. **Zoom band, not phone band.** |
| <620 (W6) | Floor-first: the map is the default surface; opening a channel pushes the stage full-frame with the strip retained. Context is a bottom sheet. |
| ≤360 (W7) | Domain display steps to 29px; terrace headers stack; strip chips compress; icon-only controls keep accessible names. |
| coarse pointer | 44px floor on cards, chips, tabs, towers. |
| reduced motion | The summon becomes an immediate swap; no slide, no fade, no scale. |

---

## 6. State and viewer board index

Both artifacts carry the identical 33-board registry (`alt/ch-data.jsx`), covering the commission’s 24-row floor. Each board renders in the live composition at any of the seven targets and in either appearance — no board is a static picture.

| Board | Covers commission row | A expression | B expression |
| --- | --- | --- | --- |
| 01 Floor / home | 1 | Floor surface inside the stage canvas; rail persists | Ground plane, full window |
| 02 Selected channel | 2 | rail + stage | map column + summoned card |
| 03 Selected + unread elsewhere | 3 | unread badges on rows + spine unread | unread on cards, room tabs, strip |
| 04 Dense / long list | 4 | 4th room, 12 rows, own scroll region + load-more | 4th terrace + load-more, stage untouched |
| 05 Restricted / posting-off | 5 | typed lock row replaces composer | same, inside the card |
| 06 Empty channel | 6 | typed empty in the scroller, composer live | same |
| 07 Tombstone | 7 | stable dashed rows in place | same |
| 08 Loading skeleton | 8 | spine + rail retained, stage skeleton | header retained, terraces skeleton |
| 09 Stale known content | 9 | status above the measure | status inside the card |
| 10 Offline **with cached rows** | 10 | banner + cached history + kept draft | same (fixes D-3) |
| 11 Recoverable error (503 copy) | 11 | retry in the owning region | same |
| 12 Typed denial (403 copy) | 12 | addressable channel, no content | card keeps its place on the map |
| 12b Presentation unavailable | 12 | fail-closed root surface | identical surface |
| 13–18 Context People/Material/Reference × content/loading/empty/error | 13,14,15 | dock/modal/sheet | workbench/modal/sheet |
| 19 Context as adjacent workbench | 16 | 336 dock right of stage | 352 workbench left, replacing map |
| 20 Context as modal | 17 | inset panel + scrim | 420 dialog + scrim |
| 21 Context as phone sheet | 18 | 82% sheet | 82% sheet |
| 22 Self/owner profile | 19 | one portal | same portal |
| 23 Other member | 20 | descriptor-driven actions | same |
| 24 Edit clean | 21 | preview + inspector | same |
| 25 Edit dirty | 21 | per-field + action-bar dirty marks | same |
| 26 Save pending | 22 | save blocked, editor readable | same |
| 27 Save failure | 22 | draft kept + retry | same |
| 28 Save conflict | 22 | review/reload reconciliation | same |
| 29 Authority loss | 23 | read-only degrade + copy-draft | same |
| 30–33 Composer pending / retry / offline / read-only | 24 | in the stage composer | in the card composer |

Boards 22–29 render the **same component** in both files. That is the proof of “one profile host”.

---

## 7. Keyboard, focus, scroll, touch, motion

Identical for both alternatives unless stated.

**Keyboard and order.** Source order equals a sensible reading order at every target: A = spine → navigator identity → jump → rooms/channels → command/self → orientation → mast → history → composer → context. B = domain header → utilities → terraces (room by room) → (when summoned) strip → mast → history → composer → context. Visual reordering never reorders the DOM. Room groups are `aria-expanded` buttons; channel lists use roving `tabIndex` with Arrow/Home/End inside the navigation scope and one tab stop for the whole group. B’s room tabs are a `tablist`; B’s cards are ordinary buttons in a grid (Arrow keys move within a terrace, Tab leaves it).

**Focus return.** Every summoned surface stores its trigger and returns focus to it **after the exit transition completes** (240ms parity with `CONTEXT_EXIT_MS`; immediate under reduced motion). If the trigger is gone (e.g. an owner refresh invalidated the channel), focus recovers to the first visible navigation control inside the layout root — A: spine Floor button; B: “← The Floor”, else the Floor header.

**Modality.** `inert` + focus trap + scrim only when the surface is modal: A’s summoned navigator, A’s context at W2–W5, A’s phone sheets, B’s room-map dialog, B’s context at W3–W7, and the profile portal in both. Never modal: A’s W1 context dock and B’s W1–W2 context workbench (`role=complementary`, no scrim, no inert). Placement is passed to the pane **semantically** — no adapter may infer modality from computed `position` (see §13, P-3).

**Escape ladder.** profile editor (dirty → confirm) → profile view → context sheet/modal → room-map dialog / summoned navigator → nothing. Escape never navigates away from a channel and never discards a draft.

**Scroll.** Exactly one message scroller per layout root (`tabIndex=0`, labelled). A’s Floor digest, A’s navigator, B’s ground, and B’s map column are separate scroll regions that never contain the message list. B’s ground keeps its scroll position while the stage is summoned and restores on return. No nested competing message scrollers; no page-level scroll on the root.

**Touch.** 44px floor on coarse pointers for spine buttons, channel rows, cards, chips, tabs, towers, dock bar, sheet handles. A’s 32px rows expand to 44 on coarse pointers; that is why the rail is 248 rather than narrower.

**Motion.** Two transitions only: surface entry/exit (`200ms`, shared eased curve) and hover/state (`150ms`). Under `prefers-reduced-motion` both collapse to `.001ms`: A’s drawer and B’s summon become immediate swaps, skeleton shimmer becomes a flat fill. Nothing conveys meaning through motion alone.

---

## 8. Tokens, type, radius, shadow, theme robustness

Both alternatives consume the same token layer and add **no new mutable visual property**. Surfaces: app/shell, wall, stage, panel, elevated, sunken. Lines: strong/default/soft + outer frame. Text: primary/secondary/muted/support. Accent: ember + dim + wash + line, resolved from tokens (never a literal). Semantic roles: live/gold/rose/iris/danger, each paired with a text or shape token — never colour alone. Radii 5/8/11/14/pill. Transitions 150/200ms with the shared curve. Focus ring: `0 0 0 2px` shell + `0 0 0 4px` ember, with clearance at every edge (A’s spine buttons are inset 9px from the border for exactly this reason).

Type roles are unchanged: Cormorant Garamond for the domain display (A: 23px in the rail; B: `clamp(40px,3.6vw,54px)` in the map header — the same role at two scales, which is the honest expression of the two theses), Space Grotesk for channel/stage/author identity, IBM Plex Sans for body and composer, IBM Plex Mono for signage, counts, coordinates and state labels.

**Theme robustness.** Each artifact ships a `DARK` / `LIGHT` switch that repaints via the token layer only — the same mechanism as the `--chdz-*` projection map, applied to the layout root. The light board reproduces the owner-supplied cream appearance class, including the contrast-corrected accent for text-on-light. Both alternatives were reviewed in both appearances at every target; nothing in either layout depends on a specific polarity, and no gradient, shadow or hairline is defined outside the tokens. Two notes for review, not fixes made here:

- the profile banner is the only decorative fill in the system and is defined per appearance; it should become a projected surface token rather than a layout literal;
- B’s activity profile uses `--lineS` and the accent for its bars, so it inherits paint correctly, but a future contract may want an explicit “activity” role instead of borrowing the line token.

---

## 9. Component reuse and semantic placement mapping

| Region | A placement | B placement | Classification | Narrowest seam required |
| --- | --- | --- | --- | --- |
| Domain mast | rail-mounted identity block, 23px display, 2-line clamp | map header, 40–54px display, scrolls with the ground | `REUSE_WITH_PLACEMENT_ADAPTER` | a `placement` prop (`edge` \| `banner`) + a scale variant; identity content, presence and Invite unchanged |
| Wall | compact rows in a persistent rail; summoned drawer below 980 | cards in terraces; mini cards in the map column; strip chips when summoned | `REUSE_UNCHANGED` semantics, `NEW_LAYOUT_CSS` node geometry | node presentation variant (`row` \| `card` \| `chip`); selection, unread, access, roving focus and `nextCursor` untouched |
| Room group | collapsible header + rows | terrace signage / room tab / tower | `REUSE_UNCHANGED` | grouping variant only |
| Ribbon | drawer list + phone sheet list | channel strip | `RESPONSIVE_ADAPTER` | none — same channel model, no second state |
| Stage | fills the column, no card | inset elevated card | `REUSE_WITH_PLACEMENT_ADAPTER` | a `frame` prop (`flush` \| `card`); no change to the stage adapter |
| Message list | one scroller, 820 measure | one scroller, 780 measure | `REUSE_UNCHANGED` | measure token only |
| Composer | anchored to the column bottom | anchored inside the card | `REUSE_UNCHANGED` | none; controller identity must survive both |
| Context pane | dock right / modal / sheet | workbench left (replacing the map) / modal / sheet | `REUSE_WITH_PLACEMENT_ADAPTER` | **semantic** `placement` prop (`docked` \| `modal` \| `sheet`) replacing computed-position inference |
| Status / skeleton / typed states | stage-scoped | card-scoped (and ground-scoped on the Floor) | `REUSE_UNCHANGED` | none |
| Profile host | one portal | one portal | `GLOBAL_PRIMITIVE` | none |
| Command launcher | not rendered by the layout (globally injected) | not rendered by the layout (globally injected) | `GLOBAL_PRIMITIVE` | root-published geometry variables so the injected launcher never collides with either chrome (§13 P-4) |
| Design Studio host | unchanged entry | unchanged entry | `GLOBAL_PRIMITIVE` | none |
| Layout root | new | new | `NEW_LAYOUT_ORCHESTRATION` + `NEW_LAYOUT_CSS` | isolated root selectors; no legacy `verse-channel-hub.css` layout ancestry |

---

## 10. Side-by-side distinction matrix

| Axis | Canonical Switchboard | A — Stage-forward rail | B — Community map |
| --- | --- | --- | --- |
| Primary spatial anchor | balanced wall + stage | **conversation** | **community** |
| Identity treatment | full-width 124px mast | no mast; 23px display inside the rail | 40–54px display inside the scrolling map |
| Floor placement | permanent 332px column | a destination **inside the stage canvas**, reachable from the spine/dock bar | the **ground plane** the whole layout sits on |
| Channel navigation | multi-line cards, ~315×164 | single-line 32px rows in a 248 rail; drawer below 980 | cards in room terraces; mini cards in a map column; chips in a strip |
| Stage entry | in-place swap in a fixed column | in-place swap, stage always resident | **summoned** above the ground; reversible with one control |
| Stage persistence | always present | always present, always largest | present until you return to the Floor |
| Context placement | right of stage; docks ≥1300 | right of stage; docks ≥1360 (336) | **left, replacing the map column** (352); stage width never changes |
| Composer anchoring | column bottom, 780 measure | column bottom, 820 measure, edge-to-edge gutters | inside the card, 780 measure, inset from the card edge |
| Desktop → tablet | wall → 49px ribbon | rail → summoned 288 drawer; spine stays | map → 92px towers → ground-behind + 10px seam |
| Tablet → phone | sequential Floor/channel via ribbon | conversation resident + 56px dock bar; everything else summoned | Floor-first; stage pushes full-frame with a strip |
| Focus/modal boundary | modal context below 1300 | modal navigator + modal context below 1360 | non-modal workbench swap; modal only below 980 |
| Empty / loading / offline geometry | mast + skeleton body | spine + rail retained; stage skeleton | header retained; terrace skeletons |
| Risk it deliberately absorbs | — | Floor latency: solved by the spine button, the digest surface and unread on the spine | stage triviality: solved by a full-chrome card, strip switching and a persistent map |

They share tokens, type, components and every capability. They share no layout thesis, no region arrangement, and no responsive sequence.

---

## 11. Long, dense, empty and error content rules

| Case | Rule (both alternatives) |
| --- | --- |
| Long channel name | A: single line, ellipsis, full name as accessible name and in the stage mast. B: card name ellipsis at one line; the stage mast wraps rather than truncates. Never horizontal overflow. |
| Long topic | A: not shown in rows; 2-line clamp in the Floor digest; wraps in the mast. B: 2-line clamp on cards with a fixed 34px min so the grid stays even; wraps in the mast. |
| Dense list (≥40 channels) | Navigation scrolls in its own region only. A’s rail and B’s terrace/map column each expose “load more” for `wall.nextCursor`. Stage measure and composer never compress. |
| Big counts | `formatCount`: 128, 1.2k, 999k+. Badge width is content-driven; rows and chips never reflow the layout. |
| Empty room | Room header remains with a typed “no channels here yet” row; the room stays operable. |
| Empty channel | Typed empty inside the scroller; composer stays live if posting is allowed. |
| Tombstone | Dashed row in place with time; never a silent removal and never invented content or author (`messageIsTombstone` has no author). |
| Locked channel | Rendered with a LOCK tag and remains addressable; opening yields the 403 surface with no content, member or material read. |
| `permission_hidden` control | **Absent**, not disabled. `honestly_unavailable` / `deferred` render as visibly inert reference, never clickable. |
| 503 / recoverable | One aggregate wall error — never a per-card failure state. |
| Stale / offline | Cached rows retained with an explicit status; drafts kept; sending disabled with a reason. |

---

## 12. Shared runtime invariants (design-side proof)

One active layout root; one semantic navigation model; one selected-channel state; one wall model; one stage and message scroller; one composer; one context controller; one profile host; one Design Studio host. The command launcher stays exactly where it already is — injected once per Self Verse above the layout root; **neither alternative renders, wraps, re-hosts or duplicates it**, and no alternative introduces new access logic of any kind.

How the artifacts demonstrate it: both layout files import the same `MsgStream`, `Composer`, `CtxBody`, `ProfileSurface`, `StatusRow` and `Unavailable`; neither defines a message row, composer, context body or profile surface of its own; neither stores a channel id outside the single harness-owned state object; no alternative renders two histories or two composers at any target; responsive movement in both is a re-parent of the same slot, never a second instance.

Explicitly designed against: per-breakpoint fetching, per-node requests, remount-on-placement-change, per-layout profile or context hosts, layout-local permission inference, and any durable layout choice held in the client.

---

## 13. Implementation pressure points and bounded seams

| # | Pressure point | Bounded seam | Proof required |
| --- | --- | --- | --- |
| P-1 | No certified layout coordinate exists; `layoutProfile` in Config Core is reserved, uncertified compatibility data. | Versioned Shape Contract successor with one enumerated coordinate + canonical fallback (§15). | frontend/backend registry + hash parity tests; adversarial unknown-value cases. |
| P-2 | Both registered Channel Hub Shape Contracts freeze layout/responsive topology, spacing and density. | Never mutate a frozen hash; add a successor and preserve v1 `sha256:5c820bd9…55c0c` and v2 `sha256:a6862aa5…6ac1` byte-for-byte. | contract freeze tests unchanged and still passing. |
| P-3 | Context modality is inferred from computed `position` via `ResizeObserver`. B **moves context to the other side** and swaps it with the map column, which that inference cannot express. | Add a semantic `placement` prop (`docked` \| `modal` \| `sheet`) supplied by the layout root; keep the observer only as a legacy fallback for the canonical arrangement. | the full context browser matrix at all seven targets × three placements, including trap/inert/Escape/focus-return. |
| P-4 | The globally injected command launcher positions itself with CSS offsets that encode the *canonical* mast/launcher geometry. A has **no mast**; B’s identity scrolls away and B’s stage is an inset card. Neither alternative adds its own launcher entry — the collision is purely geometric. | The layout root publishes geometry variables (e.g. `--chx-launcher-inset-*`) that the existing launcher stylesheet consumes, instead of hard-coded Switchboard offsets. No change to launcher behaviour, ownership or access logic. | launcher collision + reachability tests at all seven targets in all three layouts, launcher open and closed. |
| P-5 | Retired legacy layout selectors still live in `verse-channel-hub.css`. | Isolate both new roots; consume only the intentional outer reset/token inputs. | a selector-leak test asserting no legacy Switchboard layout selector matches inside a new root. |
| P-6 | Wall pagination + off-page open channel. | Both navigators expose “load more”; both stage masts read `stageIdentity`, never the navigator. | open a channel, page the wall past it, assert the mast and composer are unaffected. |
| P-7 | Context exit is two-phase (240ms) with focus return after exit. | Both alternatives reuse the same timing and rule, including B’s column swap. | focus-return tests during exit, with reduced motion on and off. |
| P-8 | Design Studio Apply must reconcile without a manual refresh. | Reuse the existing Config Core invalidation/reload path; a layout change is just another resolved value. | Apply → re-render with no duplicate profile/context reads and no message refetch. |
| P-9 | 640 CSS px at 200% is not the phone band. | Both artifacts certify W5 separately from W6/W7. | separate parity rows for 640 and for <620. |

---

## 14. Design Studio layout-choice handoff

Do not redesign Design Studio. When layout selection becomes certified, these three entries are what it should offer — a bounded presentation coordinate, listed apart from the mutable colour/font values.

| Field | Canonical | Alternative A | Alternative B |
| --- | --- | --- | --- |
| User-facing name | Switchboard | Stage rail | Community map |
| One-sentence purpose | The balanced default: community wall beside the conversation. | Puts the conversation first — navigation compresses to a slim rail so history and composing get the room. | Puts the community first — rooms and activity are the home view, and a conversation opens above it. |
| Proposed semantic id | `channel_hub.layout.switchboard.v1` | `channel_hub.layout.stage_forward_rail.v1` | `channel_hub.layout.community_map.v1` |
| Preview thumbnail / state | 1440, Floor + selected channel with context docked | 1440, selected channel with context docked (board 19) | 1440, Floor ground plane (board 01) |
| Second preview | 390 phone Floor | 390 conversation + dock bar | 390 Floor-first map |
| What changes visually | — | identity moves to the rail; no full-width mast; nodes become rows; phone gains a dock bar | Floor becomes the ground plane; stage becomes a summoned card; context swaps with the map |
| What explicitly does not change | — | permissions, message semantics, profile, context contents, statuses, API/service signatures, mutable colour/font values, accessibility floor | same |
| Fallback | is the fallback | unknown/removed → canonical | unknown/removed → canonical |

Selection is one enumerated coordinate. It is not a preset, not a colour, not a font, and it must not be bundled into the existing mutable visual values.

---

## 15. Later implementation and certification plan

1. **Contract successor.** New versioned Channel Hub Shape Contract (frontend + backend) adding one enumerated layout coordinate with the canonical Switchboard as fallback. Existing frozen hashes untouched; exact-binding compatibility preserved.
2. **Registry parity.** Mirror the allowlist and hash on both sides; a value absent from either side is invalid.
3. **Persistence.** Mutation descriptor/control through existing Config Core CAS, idempotency, history, rollback, authorization and invalidation. No owner patch, no client write, no local storage, no query parameter, no role or viewport inference.
4. **Projection.** Resolve once and project one semantic layout id to recipe presentation — alongside, not inside, the `--chdz-*` token map.
5. **Selection.** Extend `selectChannelHubPresentation` (or its successor) so the layout value is validated in the same fail-closed decision that already guards the presentation key, with typed diagnostics in the existing shape. Reject unknown values **before** any import or class selection. Board 12b is the required surface.
6. **Roots.** Exactly three registered roots; exactly one mounted. `SwitchboardRuntime` and every controller identity stay above the branch.
7. **Seams.** Land P-3 (semantic context placement), P-4 (launcher geometry variables), P-6 (paginated wall + independent stage identity), P-5 (root isolation) as separate, testable changes.
8. **Certification.** Per layout: the 32 focused frontend contract files; the responsive parity suite extended to 3 layouts × 7 targets (overflow probes + axe at 1024/768/390/320 with context closed and open); the profile P1/P2 suites; a request-ledger test proving no duplicate reads across layout switch, breakpoint change and Apply/reload; a focus-return test across the 240ms context exit; and the fail-closed adversarial cases.
9. **Rollout.** Canonical remains the default. A layout change is reconciled by the existing invalidation path immediately after an accepted Apply.

---

## 16. Out of scope and forbidden duplication

**Out of scope of this commission:** implementing either layout; changing message, profile, context, resource, moderation, membership or permission logic; adding capabilities; changing API/service signatures; registering, freezing, binding, sealing or deploying a Shape Contract; changing Design Studio mutable values or presets; redesigning Design Studio or the Command Panel; touching the canonical Switchboard; using production data; creating a third alternative.

**Forbidden duplication (both alternatives):** a second controller, adapter or transport; a second wall/selection model; a second message list or scroller; a second composer; a second context controller or request ledger; a second profile host or portal; a second command launcher or Design Studio host; a per-layout permission check; a layout-local durable layout value; a dynamic import or class name built from an unvalidated string; copying retired `verse-channel-hub.css` layout selectors into a new root.

**Nothing was changed in the repository by this design pass.** No commit, push, contract change, binding, migration, deployment or production data access occurred.

