# Channel Hub — Real Shape Contract v1 (design ledger)

*Status:* frozen, source-registered, **not activated on any Verse**.
*Decision:* D-037 · *Phase:* Design Studio DS-R5.
*Supersedes as production authority:* the DS-RP 29-property experimental ledger (D-034), which
remains frozen proof history.

## Contract identity

| field | value |
|---|---|
| archetype | `chat_community` |
| recipe | `channel_hub` |
| recipe version | `1` |
| contract schema | `1.3.0` (responsive-applicability successor) |
| presentation capability | `1.1.0` |
| recipe renderer | `channelHub.recipeRenderer.v1` |
| base token set | `channelHub.switchboard.base.v2` |
| status | `frozen` · `testOnly: false` · canonical-eligible · new-instance-eligible |
| canonical hash | `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c` |
| superseded provisional hash | `sha256:1c9854ec…dd623` — never committed, deployed or stamped; replaced by the DS-R5 closure when the profile payload descriptor was completed |

Source: `shared/designStudio/recipes/channelHub/channelHubShapeContract.mjs`.
Registered once in `backend-logic/verseArch/designStudio/productionContractRegistry.js`.

## Surfaces

| surface | renderer | preview | mutable | notes |
|---|---|---|---|---|
| `verse_shell` | `channelHub.renderer.verse_shell.v1` | `channelHub.preview.verse_shell.v1` | 3 | outer Hub, compact shared bed, interface face |
| `domain_mast` | `…domain_mast.v1` | `…domain_mast.v1` | 2 | Verse identity title |
| `floor` | `…floor.v1` | `…floor.v1` | 1 | desktop Floor bed, not the cards on it |
| `channel_node` | `…channel_node.v1` | `…channel_node.v1` | 4 | resting card bed + card title |
| `stage` | `…stage.v1` | `…stage.v1` | 3 | channel bed + channel title |
| `composer` | `…composer.v1` | `…composer.v1` | **0** | declared fixed-text / contrast consumer |
| `context_pane` | `…context_pane.v1` | `…context_pane.v1` | 1 | one value → control island **and** pane |
| `profile_overlay` | `…profile_overlay.v1` | `…profile_overlay.v1` | **0** | recipe-owned; member state is not Config Core |

Whole-composition preview: `channelHub.compositionPreview.v1`.
Reading order: the surface order above (declared as `presentation.surfaceOrder`).

## The fourteen coordinates

Every coordinate is **Verse scope only**, `creation: recipe_default_only`,
`postCreation: available`, `reset: delete_delta`, `baseRequired: true`.

| # | coordinate | control | bounds | applies | base | current token |
|---|---|---|---|---|---|---|
| W-01 | `verse_shell.hubBackground` | `paint.surface.v1` | solid / 2-stop linear / 2-stop radial, `#RRGGBB` | wide | `#0C0C0D` | `--sbw-bg` (`--sbw-runtime-bg`) |
| W-02 | `floor.floorBackground` | `paint.surface.v1` | as above | wide | `#0E0E0F` | `--sbw-wall` on `.sbw-wall` |
| W-03 | `stage.stageBackground` | `paint.surface.v1` | as above | wide | `#101011` | `--sbw-stage` on `.sbw-stage` |
| W-04 | `channel_node.cardBackground` | `paint.surface.v1` | as above | wide | `#0E0E0F` | `.sbw-node` bed |
| W-05 | `channel_node.cardTitleFontFamily` | `typography.family.v1` | 9 display faces | wide | `spaceGrotesk` | `.sbw-node-name` |
| W-06 | `channel_node.cardTitleSize` | `length.range.v1` | 13–17px, step 0.5 | wide | `15` | `.sbw-node-name` |
| W-07 | `channel_node.cardTitleColor` | `color.solid.v1` | `#RRGGBB`, ≥4.5:1 on W-04 | wide | `#EAEDF3` | `--sbw-text` |
| A-01 | `verse_shell.interfaceFontFamily` | `typography.family.v1` | 6 UI faces | all | `ibmPlexSans` | `--sbw-font-ui` |
| A-02 | `stage.channelTitleFontFamily` | `typography.family.v1` | 9 display faces | all | `spaceGrotesk` | `.sbw-stage-mast-name` |
| A-03 | `stage.channelTitleColor` | `color.solid.v1` | ≥4.5:1 on W-03 (wide) and C-01 (compact) | all | `#EAEDF3` | `--sbw-text` |
| A-04 | `context_pane.islandBackground` | `color.solid.v1` | `#RRGGBB`, no gradient | all | `#151516` | `--sbw-panel` + `.sbw-ctxisland` |
| A-05 | `domain_mast.verseTitleFontFamily` | `typography.family.v1` | 9 display faces | all | `cormorantGaramond` | `--sbw-font-domain` |
| A-06 | `domain_mast.verseTitleColor` | `color.solid.v1` | ≥4.5:1 on W-01 (wide) and C-01 (compact) | all | `#EAEDF3` | `--sbw-text` |
| C-01 | `verse_shell.compactBackground` | `color.solid.v1` | `#RRGGBB`, no gradient | compact | `#0C0C0D` | outer + channel bed ≤1279.98px |

**Font capability sets** (installed families only; nothing is downloaded or self-hosted):

* UI / body role (A-01): `archivo`, `ibmPlexMono`, `ibmPlexSans`, `inter`, `montserrat`, `spaceGrotesk`
* display / identity role (W-05, A-02, A-05): the six above plus `cormorantGaramond`, `newsreader`, `spectral`

## Responsive applicability

`presentation.responsiveApplicability` (`authorityKey: channelHub.presentationClass.v1`):

| class | frames | rule |
|---|---|---|
| `wide_desktop` | `desktop_1440`, `desktop_1280` | shell inline size ≥ 1280px |
| `compact` | `tablet_1024`, `tablet_768`, `phone_390`, `phone_320`, `zoom_200` | shell inline size ≤ 1279.98px |

The rule is expressed **once**, as a container query in
`rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.design.css`. It is the
boundary `switchboard.responsive.css` already owns (chosen so both canonical desktop captures stay
byte-identical), so nothing new was invented; 200% zoom halves the effective CSS px width and
therefore adopts `compact` by that same single rule. JavaScript never picks a class.

Class-specific contrast pairs (what a single `accessibility.contrastAgainst` cannot express):

| class | foreground | background | floor |
|---|---|---|---|
| `compact` | `domain_mast.verseTitleColor` | `verse_shell.compactBackground` | 4.5:1 |
| `compact` | `stage.channelTitleColor` | `verse_shell.compactBackground` | 4.5:1 |

If C-01 is reset, compact presentation returns to the contract's compact base — never to a value
derived from a wide coordinate.

## Inheritance and reset

recipe base → Verse override → local unsaved draft. Reset is deletion (`delete_delta`), which
reveals the frozen base. While a preset is active, resetting a granular edit returns it to the
**preset's** value; the canonical base is reached through the base reference row, which is never
itself an applicable preset.

## Fixed and prohibited (not mutable in v1)

Layout, region order, widths/heights, breakpoint recomposition, Floor/ribbon/phone navigation
architecture; context docking/overlay/sheet behaviour; radii, borders, hairline widths, shadows and
elevation; spacing, density, message measure, avatar size, composer geometry; focus-ring
construction; motion duration and easing; message-body font, message content, attachments,
authorship, timestamps, visibility, unread/selection logic; permissions, roles, membership,
moderation, posting/read policy, content projection; profile content, member actions, media, music,
display name, biography, avatar, banner; and any arbitrary CSS, custom or remote font, URL, image,
filter, animation, selector or code.

The legacy Channel Hub design overlay's palette/layout/density/rail/navigation controls are **not**
part of this contract and were not carried forward.

Two roles are documented narrowings recorded as findings rather than silent omissions:

* **`.sbw-msg-author`** keeps the fixed identity face. A-01's prose lists "authors", but A-01 has one
  base value while the author currently renders in Space Grotesk and all other supporting UI renders
  in IBM Plex Sans; honouring both would break base parity. Author names are an identity role.
* **Neutral chrome** (text tiers, hairlines, panel/elevated/sunken, accent) stays recipe-fixed and is
  *derived* from an approved background by one reviewed rule, and only when that background is
  actually overridden. Without it the owner's own light presets would render near-white text on
  near-white paint. It changes no geometry, spacing, motion or message typography.

## Base normalizations (documented rendering tolerance)

| coordinate | accepted production value | contract base | delta |
|---|---|---|---|
| A-04 | control island `linear-gradient(180deg,#181818,#131313)`, pane `#151516` | one solid `#151516` | ≤1/255 from the island's mid-tone |
| W-04 selected / hover bed | `linear-gradient(180deg,#151515,#121212)` / `#151516` | derived `#151516 → #121213` / `#151516` | 1/255 on blue only |
| C-01 | compact stage `#101011`, outer `#0C0C0D` | one solid `#0C0C0D` | 4/255 on the compact stage |

All three are forced by the owner ledger's single-value and solid-only rules. Everything else
reproduces the accepted presentation exactly: the base projection emits an **empty** token map, so
the stylesheets' own literals stand unchanged.

## The ten real presets

Keys are `channelHub.preset.<name>.v1`, version `1.0.0`, status `frozen`, kind `verse_theme`, Verse
scope. They cannot collide with the frozen DS-RP `switchboard.preset.*` family.

| coordinate | __base__ | midnight | foundry | porcelain | terrace | signal | vellum | basalt | emberCourt | meridian | kiosk |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `verse_shell.hubBackground` | `#0C0C0D` | `#050507` | `#14120F` | `#F2F2EF` | `#EFE7DB` | `#080D12` | `#EFE9DB` | `#101216` | 2-stop `#1A140E → #0B0806` | `#1B2027` | `#0C0C0C` |
| `verse_shell.compactBackground` | `#0C0C0D` | `#050507` | `#14120F` | `#F2F2EF` | `#EFE7DB` | `#080D12` | `#EFE9DB` | `#101216` | `#0B0806` | `#1B2027` | `#0C0C0C` |
| `verse_shell.interfaceFontFamily` | `ibmPlexSans` | `inter` | `archivo` | `inter` | `inter` | `ibmPlexMono` | `ibmPlexSans` | `montserrat` | *inherit* | `ibmPlexSans` | `inter` |
| `domain_mast.verseTitleFontFamily` | `cormorantGaramond` | `cormorantGaramond` | `archivo` | `inter` | `spectral` | *inherit* | `newsreader` | `montserrat` | *inherit* | `ibmPlexSans` | `inter` |
| `domain_mast.verseTitleColor` | `#EAEDF3` | `#FFFFFF` | `#F7F2EA` | `#14161A` | `#2A2118` | `#E6F1F5` | `#221F1A` | `#EDF0F5` | `#F6EDDE` | `#F0F4F8` | `#FFFFFF` |
| `floor.floorBackground` | `#0E0E0F` | `#0B0B10` | `#1A1713` | `#FBFBF9` | `#F7F2EA` | `#0D141B` | `#F4EFE4` | `#171A20` | `#14100C` | `#222831` | `#141414` |
| `channel_node.cardBackground` | `#0E0E0F` | `#16161C` | `#221E19` | `#FFFFFF` | `#FDFAF5` | `#121C25` | `#FFFDF8` | `#1E222A` | `#1D1712` | `#2B323C` | `#242424` |
| `channel_node.cardTitleFontFamily` | `spaceGrotesk` | `cormorantGaramond` | `archivo` | `inter` | `spectral` | `ibmPlexMono` | `newsreader` | `montserrat` | *inherit* | `ibmPlexSans` | `inter` |
| `channel_node.cardTitleSize` | `15` | `16.5` | *inherit* | *inherit* | `15.5` | *inherit* | `16` | *inherit* | `15.5` | *inherit* | `17` |
| `channel_node.cardTitleColor` | `#EAEDF3` | `#FFFFFF` | `#F7F2EA` | `#14161A` | `#2A2118` | `#E6F1F5` | `#221F1A` | `#EDF0F5` | `#F6EDDE` | `#F0F4F8` | `#FFFFFF` |
| `stage.stageBackground` | `#101011` | `#08080C` | `#151310` | `#FFFFFF` | `#FDFAF5` | `#0A1116` | `#FFFDF8` | `#13161B` | `#0F0C09` | `#1E242B` | `#141414` |
| `stage.channelTitleFontFamily` | `spaceGrotesk` | `cormorantGaramond` | `archivo` | `inter` | `spectral` | `ibmPlexMono` | `newsreader` | `montserrat` | *inherit* | `ibmPlexSans` | `inter` |
| `stage.channelTitleColor` | `#EAEDF3` | `#FFFFFF` | `#F7F2EA` | `#14161A` | `#2A2118` | `#E6F1F5` | `#221F1A` | `#EDF0F5` | `#F6EDDE` | `#F0F4F8` | `#FFFFFF` |
| `context_pane.islandBackground` | `#151516` | `#111116` | `#1E1A16` | `#F4F4F0` | `#F5EDE2` | `#0E171F` | `#F6F1E7` | `#1A1E25` | `#171209` | `#252C35` | `#1F1F1F` |

*inherit* means the preset deliberately keeps the recipe base. Every preset accounts for all
fourteen coordinates exactly once as set / inherit / exclude; none uses `exclude`.

### Contrast minima (analytic whole-field lower bound)

| preset | worst pair | ratio | polarity |
|---|---|---|---|
| `__base__` | derived `textFaint` on a bed | 5.57:1 | dark |
| `midnight` | derived `textFaint` | 5.50:1 | dark |
| `foundry` | derived `textFaint` | 5.06:1 | dark |
| `porcelain` | derived `textFaint` | 4.77:1 | light |
| `terrace` | derived `textFaint` | 4.64:1 | light |
| `signal` | derived `textFaint` | 5.26:1 | dark |
| `vellum` | derived `textFaint` | 4.55:1 | light |
| `basalt` | derived `textFaint` | 4.87:1 | dark |
| `emberCourt` | derived `textFaint` | 5.42:1 | dark |
| `meridian` | derived `textFaint` | 4.54:1 | dark |
| `kiosk` | derived `textFaint` | 4.74:1 | dark |

Every declared foreground/background pair, every derived text tier on every bed it renders on, and
every focus/unread accent (3:1 floor) clears its threshold for the base and all ten presets. The
canonical base has no exception. Gradients are judged across the whole interpolated field, not at
their declared stops; anything not provably opaque fails closed.

## Runtime and preview keys

| concern | key |
|---|---|
| recipe renderer | `channelHub.recipeRenderer.v1` |
| surface renderers | `channelHub.renderer.<surface>.v1` |
| surface previews | `channelHub.preview.<surface>.v1` |
| composition preview | `channelHub.compositionPreview.v1` |
| preview fixture | `fixture.channelHub.composition.v1` |
| profile payload | `channel_hub.member_profile@1.0.0` |
| token projection | `shared/designStudio/recipes/channelHub/channelHubTokenProjection.mjs` |
| runtime consumer | `…/channel-hub/runtime/channelHubPresentationTokens.js` |
| applicability CSS | `…/channel-hub/switchboard/switchboard.design.css` |

## Profile surface boundary

`channel_hub.member_profile` v1, overlay placement (`recipeOwned.profileOverlay`), size class
`standard`, responsive behaviour `channelHub.profileRecompose.v1`.
Viewer scopes `member` and `self` only — every profile route is authenticated, so there is no public
audience; owner / moderator / restricted / removed / unavailable stay server-derived relationship and
state coordinates.

The payload compatibility descriptor names the **complete** viewer-safe surface of the shipped
serializer, in its own shipped paths. `PROFILE_PAYLOAD_FIELDS` in
`verseArch/channelHub/profile/profileContract.js` is the single ledger; the contract, the registry
catalog entry and the safe vocabulary are all proven equal to it.

| family | required (every branch, tombstone included) | optional (omitted when absent) |
|---|---|---|
| identity | `identity.displayName` · `identity.avatarAvailability` · `identity.bannerAvailability` | `identity.publicIdentifier` · `identity.avatarDescriptor` · `identity.bannerDescriptor` |
| content | — | `content.bio` · `content.bioAvailability` · `content.music` · `content.musicAvailability` |
| membership | `membership.membershipState` | `membership.displayRole` · `membership.joinedAt` · `membership.presence` |
| appearance | `appearance.appearanceSource` | `appearance.profileBackgroundPaint` |
| freshness | `freshness.generatedAt` · `freshness.profileRevision` | — |

Seven required, eleven optional. Availability states are declared required and are distinct from the
raw descriptors, so "absent" is a complete state rather than a missing field.

`viewer.relationship`, `viewer.editableFields` and `viewer.availableActions` are deliberately **not**
declared: they carry authority, stay server-derived, and are refused outright by the safe profile
vocabulary — a contract that named one cannot be sealed. The envelope coordinates (`kind`,
`version`, `verseId`, `subaccountId`) are transport identity, not presentation fields.

`mutablePropertyKeys` is empty: the member canvas is subaccount appearance persisted by the
profile writer, never Config Core presentation state, and there is no Verse-resolved profile
treatment. Naming `appearance.profileBackgroundPaint` as a payload field does not make it Verse
presentation state — it appears exactly once in the canonical bytes, and no Config Core operation
can reach it.
