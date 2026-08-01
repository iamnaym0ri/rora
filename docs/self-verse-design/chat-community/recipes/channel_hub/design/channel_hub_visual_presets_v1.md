# Channel Hub — Switchboard visual presets v1

**Status:** **OFFICIAL v1 — owner-approved** (DS-RP closure, 2026-07-27). Frozen
preset identities; **not** production-activated.
**Recipe:** `chat_community.channel_hub` · canonical presentation **Switchboard**
**Encoded against:** synthetic contract `synthetic_switchboard_recipe` (Shape Contract schema **1.1.0**)
**Phase:** DS-RP · **Activation:** none — dormant, no live Studio, no Apply path

---

## 1. What this document is

Ten coherent, accessible, visually distinct Channel Hub design presets, plus one
separate **canonical base reference**, expressed as machine-readable recipe-owned
named presets.

### Owner decisions of record (DS-RP closure, 2026-07-27)

1. All **29** visual-only Switchboard properties in this ledger are approved as
   the initial `OWNER_APPROVED_MUTABLE` **v1** set. The approval covers
   presentation only: it grants no mutability over structure, layout, responsive
   recomposition, visibility, behaviour, permissions, privacy, membership,
   moderation, data projection, or authority.
2. `profileCardSurface` and `profileCardRadius` are approved as visual-only
   mutable properties. Profile content, fields, viewer scope, placement,
   dimensions, privacy, roles, membership, editability, and renderer ownership
   remain fixed by the recipe.
3. The ten presets below are accepted as the official Channel Hub preset family
   **v1**.
4. Cormorant Garamond is accepted as Midnight's expressive channel-title face.
   `FONT_REGISTRY_GAP` is retained as non-blocking future polish.
5. Bounded solid **and gradient** background editing is approved as a Design
   Studio capability.

Approving mutable coordinates does **not** freeze the canonical Switchboard
base; the owner may keep polishing base values until the real Channel Hub Shape
Contract is frozen.

Two things this document is still deliberately **not**:

1. **Not production activation.** "Official v1" means owner-approved preset
   identities and definitions. There is no live Apply path, Command entry,
   Creator entry, route, or Config Core writer.
2. **Not a registration.** The presets are encoded against a synthetic
   switchboard-shaped contract, never against the real, unfinished
   `chat_community.channel_hub` Shape Contract, which stays unfrozen.

Selecting a preset is a coordinated *starting point*. It expands into ordinary
validated `set` operations on independently declared properties, after which
every property remains individually editable and individually resettable.

---

## 2. Mutability readiness ledger

Classification legend: `OWNER_APPROVED_MUTABLE` · `OWNER_CANDIDATE_MUTABLE` ·
`FIXED_NOT_MUTABLE` · `NOT_YET_DECIDED`.

### 2.1 Summary

| Classification | Count | Consequence for presets |
|---|---|---|
| `OWNER_APPROVED_MUTABLE` | **29** | Approved v1 set — all formal preset entries. |
| `OWNER_CANDIDATE_MUTABLE` | 0 | — |
| `FIXED_NOT_MUTABLE` | 12 groups | Never offered; structural, behavioural, or privacy-owned. |
| `NOT_YET_DECIDED` | 0 | — |

**Reconciled count.** The closure brief anticipated "31 approved visual
properties, subject to the final reconciled ledger count". The true total is
**29**. The earlier DS-RP summary table double-counted: it reported 29
`OWNER_CANDIDATE_MUTABLE` *plus* 2 `NOT_YET_DECIDED`, while the 29-row table
below already contained the two profile rows. 27 previously-candidate + 2
profile = **29** declared visual coordinates. This is a correction to DS-RP's
own earlier reporting, not a reduction in scope: every property the owner
approved is approved.

### 2.2 Approved visual-only properties (29)

All are declared on the synthetic contract with a DS-R1 value schema, a DS-R2
control key, and permitted scopes. `V` = Verse, `S` = surface, `R` = room group,
`C` = channel entity.

| Surface | Property | Canonical value | Value kind | Control key | Scopes | A11y dependency |
|---|---|---|---|---|---|---|
| verse_shell | `shellBackground` | solid `#0A0B0E` | **paint** | `paint.surface.v1` | V,S | focus-ring backdrop |
| verse_shell | `shellSunkenSurface` | `#08090C` | color/hex6 | `color.solid.v1` | V,S | disabled text bed |
| domain_mast | `mastSurface` | **linear 180°** `#101319`→`#0B0D12` | **paint** | `paint.surface.v1` | V,S | identity contrast target (whole-field bound) |
| domain_mast | `mastIdentityFontFamily` | `spaceGrotesk` | fontFamily | `typography.family.v1` | V,S | identity legibility |
| domain_mast | `mastIdentityColor` | `#EAEDF3` | color/hex6 | `color.solid.v1` | V,S | ≥4.5:1 vs `mastSurface` |
| floor | `floorSurface` | solid `#0C0D12` | **paint** | `paint.surface.v1` | V,S | heading + title bed |
| floor | `floorHairline` | `#20242E` | color/hex6 | `color.solid.v1` | V,S | structural separation |
| floor | `roomHeadingColor` | `#A3ABBA` | color/hex6 | `color.solid.v1` | V,S | ≥4.5:1 vs `floorSurface` |
| channel_node | `nodeBackground` | `#0C0D12` | color/hex6 | `color.solid.v1` | V,S,R,C | title + topic bed |
| channel_node | `nodeBorderColor` | `#20242E` | color/hex6 | `color.solid.v1` | V,S,R,C | card edge |
| channel_node | `nodeElevation` | `flat` | shadow | `shadow.preset.v1` | V,S | must not outrank focus ring |
| channel_node | `nodeRadius` | `11` | length/px 0–20 | `radius.range.v1` | V,S,R,C | touch target unchanged |
| channel_node | `nodeSelectedSurface` | **linear 180°** `#15130F`→`#121216` | **paint** | `paint.surface.v1` | V,S,R,C | selected-state legibility |
| channel_node | `nodeSelectedEdge` | `#7A4433` | color/hex6 | `color.solid.v1` | V,S,R,C | ≥3:1 selection signal |
| channel_node | `titleFontFamily` | `spaceGrotesk` | fontFamily | `typography.family.v1` | V,S,R,C | channel-name scanning |
| channel_node | `titleWeight` | `600` | fontWeight | `typography.weight.v1` | V,S,R,C | scanning weight |
| channel_node | `titleSize` | `13.5` | length/px 13–17 | `length.range.v1` | V,S,R,C | ≥13px floor |
| channel_node | `titleColor` | `#EAEDF3` | color/hex6 | `color.solid.v1` | V,S,R,C | ≥4.5:1 vs `nodeBackground` |
| channel_node | `topicColor` | `#9298AB` | color/hex6 | `color.solid.v1` | V,S,R,C | ≥4.5:1 vs `nodeBackground` |
| channel_node | `unreadAccent` | `#F07A4B` | color/hex6 | `color.solid.v1` | V,S | ≥4.5:1 vs `floorSurface` (cross-surface) |
| stage | `stageSurface` | solid `#0E1014` | **paint** | `paint.surface.v1` | V,S | message bed |
| stage | `stageMastSurface` | **linear 180°** `#101319`→`#0E1014` | **paint** | `paint.surface.v1` | V,S | channel title bed |
| stage | `messageBodyColor` | `#A3ABBA` | color/hex6 | `color.solid.v1` | V,S | ≥4.5:1 vs `stageSurface` |
| stage | `messageAuthorColor` | `#EAEDF3` | color/hex6 | `color.solid.v1` | V,S | ≥4.5:1 vs `stageSurface` |
| composer | `composerSurface` | `#13161C` | color/hex6 | `color.solid.v1` | V,S | typed-text bed |
| composer | `composerRadius` | `11` | length/px 0–16 | `radius.range.v1` | V,S | — |
| context_pane | `contextSurface` | `#13161C` | color/hex6 | `color.solid.v1` | V,S | context text bed |
| profile_card | `profileCardSurface` | `#13161C` | color/hex6 | `color.solid.v1` | V,S | approved; ≥4.5:1 vs profile text |
| profile_card | `profileCardRadius` | `11` | length/px 0–24 | `radius.range.v1` | V,S | approved |

### 2.3 Fixed, not mutable

Never offered by any preset, and structurally refused by the contract
(`immutableInvariants` + per-surface `protectedSemanticKeys`):

wall width · stage measure · breakpoint composition · dock behaviour and
availability · channel/room order · channel visibility · membership and roles ·
posting capability · moderation state · unread and presence *logic* (only their
colour is approved-mutable) · profile fields, privacy, and badges · focus-ring
*semantics* · tombstone truth · responsive recomposition.

---

## 3. The canonical base reference

The base is **not** a preset and must never be applied as a user override. It is
the recipe layer every preset resolves against, transcribed from
`switchboard.tokens.css` and the Switchboard component CSS.

**DS-RP closure:** the three production **gradients** (`mastSurface`,
`stageMastSurface`, `nodeSelectedSurface`) are no longer flat approximations.
They are recorded as structured paint values that reproduce the real canonical
appearance, participate in base resolution and Shape Contract hashing, and
serialize to CSS only through repository-owned code:

| Coordinate | Structured value | Projected CSS |
|---|---|---|
| `domain_mast.mastSurface` | linear 180°, stops `#101319`@0 → `#0B0D12`@1 | `linear-gradient(180deg, #101319 0%, #0B0D12 100%)` |
| `stage.stageMastSurface` | linear 180°, stops `#101319`@0 → `#0E1014`@1 | `linear-gradient(180deg, #101319 0%, #0E1014 100%)` |
| `channel_node.nodeSelectedSurface` | linear 180°, stops `#15130F`@0 → `#121216`@1 | `linear-gradient(180deg, #15130F 0%, #121216 100%)` |

**Honest finding on the base.** The canonical selected-node edge
(`--sbw-ember-dim #7A4433`) reaches only **2.50:1** against the Floor and
**2.39:1** against the selected card — below the 3:1 non-text minimum. Selection
is *not* colour-alone in production (a 3px `#F07A4B` bar at 5.9:1 and a
background shift also carry it), so this is a weak-edge observation rather than a
conformance failure. Every one of the ten presets raises this edge above 3:1.

---

## 4. The ten presets

All ten are `kind: verse_theme`, `version 1.0.0`, `status: draft`,
`compatibility.introducedIn: 1.1.0`, compatible with all eight declared surfaces
and with the `verse` and `surface` scopes.

### 4.1 Midnight — `switchboard.preset.midnight.v1`

> A near-black room where the Floor is the only thing that glows.

- **Thesis.** Owner-directed. Shell approaches pitch black (`#050507`, 20.4:1
  against white), the Floor is a *distinguishably* lighter black (`#0B0B10`), and
  channel cards are charcoal (`#16161C`) so the wall reads as a stack of objects
  rather than a flat void. Primary text is pure white; secondary text is
  restrained but clears AA.
- **Typography.** Cormorant Garamond for channel titles and Verse identity — the
  expressive, cursive-adjacent direction the owner asked for, using an
  already-loaded family. Because Cormorant has a small x-height, the title
  measure is raised to **16px** so channel-name scanning is not harmed. Body,
  message, and signage text stay in the canonical highly readable families.
- **Colour hierarchy.** shell → Floor → card is a rising black staircase; the
  stage is darker than the Floor so the reading plane recedes and the wall leads.
- **Edge/radius/elevation.** 12px radius, `lifted` elevation, `#2E2E39` hairline:
  cards float rather than sit in slots.
- **States.** Selection is a moonlight blue-grey edge `#9FB3D9` (8.5:1 on the
  card) plus a lifted charcoal surface. Unread uses the same restrained
  blue-grey, never a saturated hue — the interface stays calm and nocturnal.
- **Accessibility.** All 22 certified pairs pass. Accent saturation is capped
  (max−min channel < 80) so "calm, premium, nocturnal" is measurable, not
  claimed.
- **Gap.** `FONT_REGISTRY_GAP` — see §7.

### 4.2 Foundry — `switchboard.preset.foundry.v1`

> Warm industrial dark with square corners and no shadows.

Warm neutral browns (`#14120F` shell), 2px radius, `flat` elevation, strong
`#453B2F` hairlines, Archivo 700 titles, ember `#E8763F` selection. Hierarchy is
**border-led**: nothing floats, everything is a machined slot. Title measure
stays canonical because a 700 grotesque already carries the emphasis.

### 4.3 Porcelain — `switchboard.preset.porcelain.v1`

> Cool daylight: white cards, ink text, one deep teal.

The first light theme. Near-white layered surfaces (`#F2F2EF` shell, `#FBFBF9`
Floor, `#FFFFFF` cards), ink `#14161A` text, `hairline` elevation, 10px radius,
deep teal `#0F6E6B` selection and `#0B5D5A` unread. Inter at canonical weight and
size — the most legible pairing on white needs no adjustment.

### 4.4 Terrace — `switchboard.preset.terrace.v1`

> Warm clay and sand, unhurried, with a serif voice.

Warm light (`#EFE7DB` shell, `#F7F2EA` Floor, `#FDFAF5` cards), brown-ink
`#2A2118` text, Spectral 500 titles, 14px radius, burnt-sienna `#A8471F`
selection. Deliberately human rather than editorial. Title measure inherited —
Spectral already reads a half-step larger than a grotesque.

### 4.5 Signal — `switchboard.preset.signal.v1`

> A cool technical console built for dense rooms.

Cool dark blue-greys (`#080D12` shell, `#0D141B` Floor, `#121C25` cards), IBM
Plex Mono 500 channel titles, 4px radius, `flat` cards, strong `#2A3A47`
hairlines, cyan `#35C2D6` selection. The technical character belongs to the
Floor: Verse identity inherits the canonical identity face, and monospace stays
at the canonical measure so long channel names do not lose characters.

### 4.6 Vellum — `switchboard.preset.vellum.v1`

> Paper-warm and reading-first: the stage is the brightest plane.

Warm light (`#EFE9DB` shell, `#F4EFE4` Floor) with the **stage** at `#FFFDF8` —
the only preset that makes the reading plane the brightest surface. Newsreader
titles at 14.5px, 6px radius, ink-blue `#2E4E8F` selection. Weight inherited: the
editorial voice comes from size and face, not from bolding.

### 4.7 Basalt — `switchboard.preset.basalt.v1`

> Soft cool stone where depth comes from lift, not colour.

Low-saturation cool mid-dark (`#101216` shell, `#171A20` Floor, `#1E222A` cards),
Montserrat 600, the family's largest radius (**16px**), `lifted` elevation, and a
desaturated slate `#9AA7BF` accent. Separation is achieved by elevation and
geometry rather than colour contrast. Title measure inherited so density is
unchanged.

### 4.8 Ember Court — `switchboard.preset.emberCourt.v1`

> Deep warm brown-black lit by gold.

Warmest dark in the family (`#0B0806` shell, `#14100C` Floor, `#1D1712` cards),
gold `#D6A84E` selection and `#DDB05A` unread, 8px radius, `hairline` elevation,
titles at 700/14px. **Both** font families are inherited on purpose: this preset
proves a preset can feel completely different through material and light without
touching typography at all.

### 4.9 Meridian — `switchboard.preset.meridian.v1`

> A dim slate middle ground for people who find black crushing and white glaring.

The family's only mid-luminance system (`#1B2027` shell at 16.4:1 — dim, not
dark), IBM Plex Sans 600, 10px radius, `lifted` cards, mint `#7FD1B9` accent, and
the largest resting card/Floor separation of any dark preset. Composer radius is
intentionally a step softer (12px) than the cards.

### 4.10 Kiosk — `switchboard.preset.kiosk.v1`

> Utilitarian maximum legibility for shared screens and low-vision readers.

Neutral greys with **zero** radius, heavy `#5A5A5A` borders, `flat` elevation,
Inter **700 at 15px**, pure-white titles, and amber `#FFB020` for both selection
and unread. Every structural axis is pushed to the legible extreme; nothing is
carried by subtlety.

---

## 5. Complete value / inheritance / exclusion map

`_inherit_` = deliberately inherits the canonical base value. `**grad**` marks a
structured gradient paint; every other background value is a solid paint.

| Coordinate | base | midnight | foundry | porcelain | terrace | signal | vellum | basalt | emberCourt | meridian | kiosk |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `channel_node.nodeBackground` | #0C0D12 | #16161C | #221E19 | #FFFFFF | #FDFAF5 | #121C25 | #FFFDF8 | #1E222A | #1D1712 | #2B323C | #242424 |
| `channel_node.nodeBorderColor` | #20242E | #2E2E39 | #453B2F | #E2E2DB | #E4D6C2 | #2A3A47 | #E0D8C6 | #333944 | #3D3123 | #414A56 | #5A5A5A |
| `channel_node.nodeElevation` | flat | lifted | flat | hairline | hairline | flat | hairline | lifted | hairline | lifted | flat |
| `channel_node.nodeRadius` | 11 | 12 | 2 | 10 | 14 | 4 | 6 | 16 | 8 | 10 | 0 |
| `channel_node.nodeSelectedEdge` | #7A4433 | #9FB3D9 | #E8763F | #0F6E6B | #A8471F | #35C2D6 | #2E4E8F | #9AA7BF | #D6A84E | #7FD1B9 | #FFB020 |
| `channel_node.nodeSelectedSurface` | **grad** 180deg, #15130F 0%, #121216 100% | #23232C | #2E2820 | #E8F0EF | #F0DFCE | #102A31 | #E4E8F2 | #2A303A | #2A2015 | #33414A | #3A2E10 |
| `channel_node.titleColor` | #EAEDF3 | #FFFFFF | #F7F2EA | #14161A | #2A2118 | #E6F1F5 | #221F1A | #EDF0F5 | #F6EDDE | #F0F4F8 | #FFFFFF |
| `channel_node.titleFontFamily` | spaceGrotesk | cormorantGaramond | archivo | inter | spectral | ibmPlexMono | newsreader | montserrat | _inherit_ | ibmPlexSans | inter |
| `channel_node.titleSize` | 13.5 | 16 | _inherit_ | _inherit_ | _inherit_ | _inherit_ | 14.5 | _inherit_ | 14 | _inherit_ | 15 |
| `channel_node.titleWeight` | 600 | 600 | 700 | _inherit_ | 500 | 500 | _inherit_ | 600 | 700 | 600 | 700 |
| `channel_node.topicColor` | #9298AB | #A0A5B6 | #AEA495 | #5C6067 | #6B5A46 | #93A6B4 | #615B4E | #A0A8B7 | #B3A489 | #A7B3C1 | #C4C4C4 |
| `channel_node.unreadAccent` | #F07A4B | #9FB3D9 | #F2915F | #0B5D5A | #9C3F19 | #3FC9DC | #2A4780 | #9AA7BF | #DDB05A | #7FD1B9 | #FFB020 |
| `composer.composerRadius` | 11 | 12 | 2 | 10 | 14 | 4 | 6 | 16 | 8 | 12 | 0 |
| `composer.composerSurface` | #13161C | #141419 | #221E19 | #F4F4F0 | #F3EADD | #121C25 | #F6F1E7 | #1E222A | #1D1712 | #2B323C | #242424 |
| `context_pane.contextSurface` | #13161C | #111116 | #1E1A16 | #F7F7F4 | #F5EDE2 | #0E171F | #F4EFE4 | #1A1E25 | #171209 | #252C35 | #1F1F1F |
| `domain_mast.mastIdentityColor` | #EAEDF3 | #FFFFFF | #F5EFE7 | #14161A | #2A2118 | #E6F1F5 | #221F1A | #EDF0F5 | #F6EDDE | #F0F4F8 | #FFFFFF |
| `domain_mast.mastIdentityFontFamily` | spaceGrotesk | cormorantGaramond | archivo | inter | spectral | _inherit_ | newsreader | montserrat | _inherit_ | ibmPlexSans | inter |
| `domain_mast.mastSurface` | **grad** 180deg, #101319 0%, #0B0D12 100% | #0A0A0E | #1B1814 | #FFFFFF | #F7F2EA | #0C131A | #F8F4EB | #171A20 | **grad** 180deg, #1A140E 0%, #14100C 100% | #222831 | #1A1A1A |
| `floor.floorHairline` | #20242E | #22222C | #3E362C | #DCDCD5 | #DBCDB8 | #24323E | #DCD3BF | #2E333C | #372C1F | #3B434F | #4D4D4D |
| `floor.floorSurface` | #0C0D12 | #0B0B10 | #1A1713 | #FBFBF9 | #F7F2EA | #0D141B | #F4EFE4 | #171A20 | #14100C | #222831 | #141414 |
| `floor.roomHeadingColor` | #A3ABBA | #A7ACBD | #B9AE9E | #5C6067 | #6B5A46 | #93A6B4 | #615B4E | #A5ADBC | #BCAC91 | #AAB6C4 | #C9C9C9 |
| `profile_card.profileCardRadius` | 11 | 12 | 2 | 10 | 14 | 4 | 6 | 16 | 8 | 10 | 0 |
| `profile_card.profileCardSurface` | #13161C | #16161C | #221E19 | #FFFFFF | #FDFAF5 | #121C25 | #FFFDF8 | #1E222A | #1D1712 | #2B323C | #242424 |
| `stage.messageAuthorColor` | #EAEDF3 | #FFFFFF | #F7F2EA | #14161A | #2A2118 | #E6F1F5 | #221F1A | #EDF0F5 | #F6EDDE | #F0F4F8 | #FFFFFF |
| `stage.messageBodyColor` | #A3ABBA | #C3C8D6 | #C6BCAE | #33373D | #453729 | #B4C4D0 | #3B372F | #BEC5D2 | #CBBCA1 | #C3CCD8 | #DCDCDC |
| `stage.stageMastSurface` | **grad** 180deg, #101319 0%, #0E1014 100% | #0D0D12 | #1E1A16 | #F7F7F4 | #F3EADD | #0E171F | #F6F1E7 | #1A1E25 | #171209 | #252C35 | #1F1F1F |
| `stage.stageSurface` | #0E1014 | #08080C | #151310 | #FFFFFF | #FDFAF5 | #0A1116 | #FFFDF8 | #13161B | #0F0C09 | #1E242B | #141414 |
| `verse_shell.shellBackground` | #0A0B0E | #050507 | #14120F | #F2F2EF | #EFE7DB | #080D12 | #EFE9DB | #101216 | #0B0806 | #1B2027 | #0C0C0C |
| `verse_shell.shellSunkenSurface` | #08090C | #020203 | #0D0C0A | #E6E6E1 | #E2D8C8 | #05080B | #E3DBC9 | #0B0D10 | #070504 | #151A20 | #000000 |

Set / inherit / exclude counts per preset: midnight 29/0/0 · foundry 28/1/0 ·
porcelain 27/2/0 · terrace 28/1/0 · signal 27/2/0 · vellum 28/1/0 · basalt
28/1/0 · emberCourt 27/2/0 · meridian 28/1/0 · kiosk 29/0/0. Every preset
accounts for all **29** approved coordinates; the schema rejects any preset that
does not. With profile styling approved there is nothing left outside preset
authority, so the v1 family uses no exclusions — the mechanism remains in the
schema and is covered by tests.

---

## 6. Distinctiveness comparison matrix

Luminance = contrast of white against the shell (higher = darker).
Card lift = contrast of the resting card against the Floor.

| Preset | Luminance | Card lift | Temperature | Saturation | Typography | Radius | Elevation | Title weight | Accent strategy | Character |
|---|---|---|---|---|---|---|---|---|---|---|
| midnight | 20.4 (dark) | 1.09 | neutral-cool | very low | expressive serif | 12 | lifted | 600 | moonlight blue-grey, single | calm nocturnal |
| foundry | 18.7 (dark) | 1.08 | warm | medium | heavy grotesque | 2 | flat | 700 | ember, high energy | industrial |
| porcelain | 1.1 (light) | 1.04 | cool | low | neutral UI sans | 10 | hairline | 600 | deep teal | clinical daylight |
| terrace | 1.2 (light) | 1.07 | warm | medium | serif | 14 | hairline | 500 | burnt sienna | human, unhurried |
| signal | 19.5 (dark) | 1.08 | cool | medium-high | monospace | 4 | flat | 500 | cyan | technical console |
| vellum | 1.2 (light) | 1.13 | warm | low | editorial serif | 6 | hairline | 600 | ink blue | reading-first |
| basalt | 18.7 (dark) | 1.09 | cool | very low | geometric sans | 16 | lifted | 600 | desaturated slate | soft stone |
| emberCourt | 20.0 (dark) | 1.07 | warmest | medium | inherited | 8 | hairline | 700 | gold | regal warmth |
| meridian | 16.4 (dim) | 1.15 | cool | low | humanist sans | 10 | lifted | 600 | mint | airy middle ground |
| kiosk | 19.6 (dark) | 1.19 | neutral | high | neutral sans, large | 0 | flat | 700 | amber, maximal | utilitarian |

Automated distinctiveness gate: every pair of presets must differ on at least
**4 of 6** structural axes (luminance bucket, title family, radius, elevation,
weight, card surface). All 45 pairs pass; no two presets resolve to the same
presentation.

---

## 7. Known gaps

### 7.1 `FONT_REGISTRY_GAP`

The owner asked for "expressive or cursive-like" channel-title typography for
Midnight. The already-loaded registry contains script faces (Pacifico, Courgette,
Playwrite IS, Delius Swash Caps, Edu AU) but **none is safe for channel-name
scanning** at UI sizes: they have low x-heights, unstable rhythm at 13–16px, and
degrade badly under truncation.

- **Resolution used:** Cormorant Garamond — the closest *approved* expressive
  face, an elegant high-contrast serif that reads as calligraphic at 16px while
  staying scannable. The preset stays valid; nothing was installed.
- **Desired category (not installed, not requested):** a display *serif* or
  humanist italic with a large x-height and tight vertical rhythm designed for UI
  labels. Adding one is an owner decision and a separate change.

### 7.2 Profile-card treatment — CLOSED

Profile styling is now owner-approved as visual-only. Every preset sets both
approved profile coordinates: the card surface follows the preset's own channel
card, and the radius follows its radius language. Dark presets keep a coherent
dark card; Porcelain, Terrace, and Vellum get coherent light cards. A test
asserts the card tone matches its shell tone and that profile text still clears
4.5:1, so the earlier "dark blob on a light theme" mismatch cannot return.

No profile payload field, viewer scope, placement, dimension, privacy rule,
role, badge, editability, or renderer ownership changed. A test asserts preset
data contains none of those tokens and that only the two declared
`mutablePropertyKeys` are ever touched.

### 7.3 Production literals that block preset expression

Preset values reach the real Switchboard through `--sbw-*` custom properties.
These places still hardcode a literal and needed a preview binding layer; any
future live Apply path must tokenise them first:

1. `.sbw-mast` — `linear-gradient(180deg,#101319,#0b0d12)`
2. `.sbw-stage-mast` — `linear-gradient(180deg,#101319,var(--sbw-stage))`
3. `.sbw-node-selected` — `linear-gradient(180deg,#15130f,#121216)`
4. `.sbw-crest` — `radial-gradient(120% 120% at 30% 20%,#201a15,#14110d)`
5. `.sbw-node` resting background (`transparent`), border, and elevation
6. `.sbw-node-name` font family / size / weight
7. `.sbw-room-name`, `.sbw-msg-text`, `.sbw-msg-author` colours
8. `.sbw-composer-input` background and radius
9. `.sbw-context` surface

**Collision warning found by evidence:** elevation and the focus ring are both
painted with `box-shadow`. Binding elevation without re-asserting
`:focus-visible` silently erases the keyboard focus ring on every `flat` preset.
Any live implementation must keep the focus ring at higher precedence.

---

### 7.4 Background paint (solid / linear / radial)

The Studio's approved background-paint capability is a bounded discriminated
value family, added as DS-R1 value kind `paint` alongside — never replacing —
the plain `color` kind:

```js
{ mode: "solid",           color }
{ mode: "linear_gradient", angle, stops[] }
{ mode: "radial_gradient", shape, focalPoint: { x, y }, stops[] }
```

Bounds, all enforced by the schema and covered by tests: 2–5 stops; stop
positions finite, within 0…1, and **strictly increasing**; integer angle 0…360,
**canonicalized so `360` becomes `0`** (the same paint can never produce two
canonical values or two contract hashes); shape ∈ `circle` | `ellipse`; focal
point within 0…1; colours in the property's declared formats; exact keys
everywhere; deterministic, insertion-order independent, and deeply frozen.

Explicitly unsupported in v1: arbitrary CSS gradient strings, conic gradients,
URLs, images, remote values, custom functions, selectors, animation, executable
data, and unbounded stop lists.

**Six** coordinates accept paint: `shellBackground`, `mastSurface`,
`floorSurface`, `nodeSelectedSurface`, `stageSurface`, `stageMastSurface`. Every
other colour coordinate — text, topic, accent, borders, hairlines, focus, and
the small utility surfaces — stays a single `color`, so a gradient can never be
applied where it would harm legibility.

**Contrast against a paint covers the whole rendered field.** Judging a gradient
by its declared stops is unsound — a `#000000 → #FFFFFF` gradient clears 3:1 at
both endpoints against mid-grey text yet renders at **1:1** in between. The
single authority, `paintContrastLowerBound`, computes a guaranteed analytic
enclosure of luminance across **every interpolation segment** and fails the pair
if the foreground luminance can occur anywhere inside it. It may under-state
contrast, never over-state it. Any alpha returns `contrast_indeterminate` and
fails closed. Browser measurement supplements this proof; it is never the
authority.

Gradients are not used gratuitously. Nine presets keep solid paints so their
accepted character is preserved; **Ember Court** carries the family's single
gradient on the domain mast (`#1A140E` → `#14100C`, 180°), where warm light
falling across the mast is the point of the preset. The canonical base carries
the three real production gradients.

---

## 8. Accessibility certification

Every preset is asserted against **22 contrast pairs** (paint backgrounds judged
by the whole-field lower bound of §7.4) covering primary text,
secondary text, channel title on card / on Floor / when selected, topic text,
unread count on three beds, focus ring on shell, selection edge on two beds,
message body and author, stage mast, composer text and note, context text, and
disabled/sunken text. **220/220 pairs pass**, at 4.5:1 for text and 3:1 for
non-text indicators.

Additionally certified per preset: keyboard focus remains visible (measured in a
real browser after `Tab`), selected/unread/private/disabled/error remain
distinguishable without colour alone, reduced motion is honoured, no horizontal
overflow at 1440/1280/1024/768/390/320/200%-zoom, and the rendered colours and
font stacks in the browser match the projected tokens exactly.

---

## 9. Preset-to-operation template

A preset never persists anything. Selecting one produces a validated, atomic
local-draft batch:

```text
expandNamedPreset({ contract, presetKey, target, parseLocalDraft })
  -> { ok, presetKey, presetVersion, batchKey, operations[], affectedProperties[],
       inheritedProperties[], excludedProperties[], diagnostics[] }
```

Each operation is an ordinary DS-R1 local-draft operation:

```js
{ operation: "set", scope: { kind: "verse", surfaceKey: "channel_node" },
  propertyKey: "titleColor", value: "#FFFFFF" }
```

Midnight at Verse scope yields exactly **29** such operations across all 8
surfaces.
Inherited and excluded coordinates emit **nothing** — inheritance stays
inheritance and no fallback value is ever copied into a durable override. Reset
remains `{ operation: "delete", scope, propertyKey }`.

---

## 10. Evidence

`docs/reports/self-verse-variant-layer/design-studio/ds-rp-channel-hub-preset-evidence/`

Per row (canonical base + ten presets): `01-overview-1440`, `02-floor-specimen`,
`03-phone-390`, `04-states-focus`, `05-posting-disabled`, `06-error`. Plus a full
seven-viewport sweep for Midnight and Porcelain, context/loading/empty/stale
frames, and a reduced-motion frame. Identical synthetic content, target, and
viewport across every row, so all differences are styling.
