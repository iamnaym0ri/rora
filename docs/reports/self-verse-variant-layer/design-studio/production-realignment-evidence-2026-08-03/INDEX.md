# Design Studio DS-R3 — visual evidence

Natural-scale captures of the dormant, fixture-only Design Studio overlay.
Every frame is the real component tree on `designStudioHarness.html`, which is
not a Vite build input. No production route, live Verse, account, Resource or
network call is involved anywhere in this catalogue.

Reproduce any frame with:

```
cd rora-frontend && npm run dev
# then open the URL in the Scene column
```

| # | File | Scene | Viewport | Contract | Surface | Target | Draft state | Notes |
| - | ---- | ----- | -------- | -------- | ------- | ------ | ----------- | ----- |
| 1 | `01-desktop-presets.png` | Preset browser — ten frozen presets plus the canonical base reference<br>`/designStudioHarness.html?` | 1440×900 | switchboard | Presets | — | Recipe default | — |
| 2 | `02-desktop-canonical-base.png` | Canonical base selected — reference, explicitly not an eleventh preset<br>`/designStudioHarness.html?` | 1440×900 | switchboard | Presets | — | Recipe default | Driven interactively before capture. |
| 3 | `03-desktop-channel-cards-solid.png` | Channel cards — solid paint edited at the surface layer<br>`/designStudioHarness.html?section=channel_node` | 1440×900 | switchboard | Channel cards | All channel cards on this surface | Custom · local preview | Driven interactively before capture. |
| 4 | `04-desktop-linear-paint.png` | Linear gradient editor — stop rail, numeric twins, angle dial<br>`/designStudioHarness.html?section=floor` | 1440×900 | switchboard | Floor | All floor in this Verse | Custom · local preview | Driven interactively before capture. |
| 5 | `05-desktop-radial-paint.png` | Radial gradient editor — shape, focal grid and exact percentages<br>`/designStudioHarness.html?section=floor` | 1440×900 | switchboard | Floor | All floor in this Verse | Custom · local preview | Driven interactively before capture. |
| 6 | `06-desktop-typography.png` | Typography — approved font registry with live specimens<br>`/designStudioHarness.html?section=domain_mast&preset=switchboard.preset.vellum.v1` | 1440×900 | switchboard | Domain mast | All domain mast in this Verse | Vellum · local preview | — |
| 7 | `07-desktop-inheritance-reset.png` | Inheritance — an entity value over a preset, with Reset available<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.midnight.v1&target=entity%3Achannel_node%3Achannel%3Achannel-lounge` | 1440×900 | switchboard | Channel cards | This channel · lounge | Midnight · modified | Driven interactively before capture. |
| 8 | `08-desktop-target-selector.png` | Target selector — four contract-derived scopes, broadest first<br>`/designStudioHarness.html?section=channel_node` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Recipe default | — |
| 9 | `09-desktop-preset-selected.png` | Preset selected — rows read PRESET · MIDNIGHT<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.midnight.v1` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Midnight · local preview | — |
| 10 | `10-desktop-preset-modified.png` | Preset modified — only the deviating row reads EDITED · PREVIEW<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.midnight.v1` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Midnight · modified | Driven interactively before capture. |
| 11 | `11-desktop-compare.png` | Compare — recipe base beside the local draft, same specimen<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.terrace.v1&compare=1` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Terrace · local preview | — |
| 12 | `12-desktop-invalid-value.png` | Invalid value — refused at the field, no operation emitted<br>`/designStudioHarness.html?section=channel_node` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Recipe default | Driven interactively before capture. |
| 13 | `13-desktop-contrast-failure.png` | Whole-field contrast failure — a ramp whose endpoints both pass<br>`/designStudioHarness.html?section=floor` | 1440×900 | switchboard | Floor | All floor in this Verse | Custom · 1 check failing | Driven interactively before capture. |
| 14 | `14-desktop-unknown-control.png` | Unknown control key — one row degrades, its neighbours keep editing<br>`/designStudioHarness.html?section=channel_node&fault=unknownControl` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Recipe default | This Studio build's registry lacks shadow.preset.v1; the contract stays valid. |
| 15 | `15-desktop-unsupported-preview.png` | Unsupported preview — calm explanation, controls unaffected<br>`/designStudioHarness.html?section=verse_shell&fault=missingPreview` | 1440×900 | switchboard | Verse | All verse in this Verse | Recipe default | — |
| 16 | `16-desktop-preview-loader-failure.png` | Preview loader unavailable — retry offered, shell intact<br>`/designStudioHarness.html?section=channel_node&fault=loaderFailure` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Recipe default | — |
| 17 | `17-desktop-resource-unavailable.png` | Resource image — honestly unavailable, no imitation picker<br>`/designStudioHarness.html?contract=resource` | 1440×900 | resource proof | Note card | Entire Verse | Recipe default | — |
| 18 | `18-desktop-minimal-recipe.png` | Minimal recipe — one surface, four properties, no Presets row<br>`/designStudioHarness.html?contract=minimal` | 1440×900 | minimal | Note card | Entire Verse | Recipe default | — |
| 19 | `19-desktop-dirty-close-dialog.png` | Dirty close — the discard dialog states what is actually true<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.signal.v1` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Signal · local preview | Driven interactively before capture. |
| 20 | `20-desktop-keyboard-focus.png` | Keyboard focus — the ember focus ring on the design map<br>`/designStudioHarness.html?section=channel_node` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Recipe default | Driven interactively before capture. |
| 21 | `21-desktop-1280.png` | Desktop 1280 — same composition, tighter inspector columns<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.foundry.v1` | 1280×860 | switchboard | Channel cards | All channel cards in this Verse | Foundry · local preview | — |
| 22 | `22-tablet-1024.png` | Tablet 1024 — split plate: stage beside a full-height inspector<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.meridian.v1` | 1024×820 | switchboard | Channel cards | All channel cards in this Verse | Meridian · local preview | — |
| 23 | `23-tablet-768-rail.png` | Tablet 768 — stack plate: fitted stage over a scrolling inspector<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.foundry.v1` | 768×900 | switchboard | Channel cards | All channel cards in this Verse | Foundry · local preview | — |
| 24 | `24-phone-390-sections.png` | Phone 390 — the design map as a modal sheet, with dirty dots<br>`/designStudioHarness.html?preset=switchboard.preset.terrace.v1&task=preview` | 390×780 | switchboard | Design map | — | Terrace · local preview | Driven interactively before capture. |
| 25 | `25-phone-390-inspector.png` | Phone 390 — the Edit task owns the pane, preview one tap away<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.terrace.v1&task=edit` | 390×780 | switchboard | Channel cards | All channel cards in this Verse | Terrace · local preview | — |
| 26 | `26-phone-390-gradient.png` | Phone 390 gradient editor — 28px rail, 22px handles, full capability<br>`/designStudioHarness.html?section=floor&preset=switchboard.preset.emberCourt.v1&task=edit` | 390×780 | switchboard | Floor | All floor in this Verse | Ember Court · modified | Driven interactively before capture. |
| 27 | `27-phone-320.png` | Phone 320 — narrowest supported width, no horizontal overflow<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.kiosk.v1&task=edit` | 320×720 | switchboard | Channel cards | All channel cards in this Verse | Kiosk · local preview | — |
| 28 | `28-zoom-200.png` | 200% zoom equivalent — map behind a menu, nothing horizontal<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.basalt.v1` | 720×880 | switchboard | Channel cards | All channel cards in this Verse | Basalt · local preview | — |
| 29 | `29-zoom-200-menu-open.png` | 200% zoom — the design map overlay open<br>`/designStudioHarness.html?section=channel_node` | 720×880 | switchboard | Channel cards | All channel cards in this Verse | Recipe default | Driven interactively before capture. |
| 30 | `30-desktop-light-preset.png` | Light preset on neutral chrome — the bench never tints the specimen<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.porcelain.v1` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Porcelain · local preview | — |
| 31 | `31-desktop-profile-card.png` | Recipe-owned profile surface — only declared values are editable<br>`/designStudioHarness.html?section=profile_card&preset=switchboard.preset.emberCourt.v1` | 1440×900 | switchboard | Profile card | All profile card in this Verse | Ember Court · local preview | — |
| 32 | `32-desktop-preview-states.png` | Declared preview states — unread selected from the preview envelope<br>`/designStudioHarness.html?section=channel_node&state=unread&preset=switchboard.preset.signal.v1` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Signal · local preview | — |
| 33 | `33-desktop-reduced-motion.png` | Reduced motion — transitions stripped, layout identical<br>`/designStudioHarness.html?section=channel_node&preset=switchboard.preset.midnight.v1` | 1440×900 | switchboard | Channel cards | All channel cards in this Verse | Midnight · local preview | Captured with prefers-reduced-motion: reduce. |

## Known limitations

- Every contract here is synthetic and `testOnly`. The real Channel Hub Shape
  Contract is deliberately not registered, so the switchboard proof contract
  mirrors its twenty-nine mutable coordinates under a synthetic identity.
- Scope targets are one synthetic room and one synthetic channel supplied by
  the fixture target authority. The DS-R4 server target path is certified
  separately and no real recipe adapter is active.
- `APPLY TO VERSE · AUTHORITY REQUIRED` is inert in this isolated fixture;
  authenticated DS-R4 review/Apply states are certified in their own harness mode.

