# Reader direction for B6 Stage 1

20 October 2026 Central / 21 October UTC. Requirements B6-1.02, 1.04–1.10, 1.16, 1.24. Design checkpoint, not an implementation or physical acceptance report. Read the latest [physical Unit A report](unit-a-phone-report.md) first.

Latest update: [current paired findings and iPhone journeys](unit-a-phone-report.md). Prior automation and mail-prompt blockers are resolved. **Owner V15:** Stage 1 must match or exceed Main's UI/UX quality across home, work, discussion, Command Panel, creator, sheets and errors. Visible clipping, jumps, flashes, cramped layouts, engineering copy or desktop forms are review failures now. Stage 2 deepens the experience; it does not excuse these defects. Equal craft does not mean equal styling: V13 and V14 remain in force.

Open the [comparison board](boards/reader-direction.html). It includes all three homes, reading and Command Panel comparisons. Portable home boards: [Ink](boards/reader-ink-comparison.png), [Room](boards/reader-room-comparison.png), [Broadsheet](boards/reader-broad-comparison.png). Images are historical isolated runtime/prototype evidence (I), not screenshots of the current phones. Every prototype uses synthetic content, a 390×844 frame and simulated 47/34 safe areas; settings and outcomes are partly placeholders.

## Direction and the owner's one review

Keep Reader's editorial identity and each Verse's supported configuration. The three homes should differ in what the reader does first: browse an archive, choose a topic room, or begin the lead work. Shared behavior means reliable Back, focus, scroll and safe-area handling, not identical homes or colors.

The coordinator can present these boards with the [Aesthetic principles and same-layout/two-Verse board](boards/verse-principles.html) and current phone findings as one visual checkpoint. Android’s Aesthetic study is still due. The meaningful identity trade-off is **Broadsheet's compact persistent official Verse title versus a large repeated masthead before the lead**. Recommend the compact native-font title: orientation stays visible and the work retains first-screen priority. The older Broadsheet proposal omits that title and must be corrected. Ask the owner to accept or adjust the three compositions and this title treatment together. O remains pending. This does not reopen the settled continuous-reading, optional Focus, root-exit, all-layouts or Command-Panel-page decisions.

## Per-layout composition

| Registered layout and current root | Phone direction | Acceptance target |
|---|---|---|
| `reader.layout.ink_archive.v1` → `ReaderInkArchiveRoot` | Official Verse title → archive display name → small curator attribution → Featured and Works. Useful section navigation; compact rows and topic filters. Put large curator information on its destination. | A useful work is visible on arrival in the representative fixture. Opening deep in the collection starts at the work title; Back restores the live originating row. |
| `reader.layout.reading_room.v1` → `ReaderReadingRoomRoot` | Index as the home, topic rooms and a work on the desk. Topic selection opens a shelf. Retain the room's navigation furniture and distinguish it from archive filters. | Index → topic shelf → work → Back restores the shelf and its position. The bottom dock has safe-area clearance and does not compete with a work action bar. |
| `reader.layout.broadsheet.v1` → `ReaderBroadsheetRoot` | Compact persistent official title; the lead and Begin reading dominate. Short “Also in this edition” rows and a dense catalogue follow. Index is available from the bar. | Lead and useful secondary work fit promptly. One contextual Back, not simultaneous generic Back and Back to edition controls. Catalogue return preserves place. |

These are the actual fixed roots in `reader/presentation/readerLayoutRegistry.js`. Layout remains creation-time locked. An absent selection resolves to Ink Archive; unknown selections remain unavailable. Do not infer Channel Hub or Showcase designs from this table.

## Shared journey

- Root: visible Rora exit returning to the stored Main origin, official identity in its native font and a named Menu control in a reserved bar slot. At depth, Back names or clearly indicates the previous destination. Preserve the existing Main-origin deep-link exception while replacing the root seal.
- Lists, reading and modal tasks each have an intentional scroll owner. Preserve the current `.rd-scroll` containment; the source already prevents the shell's competing DOM scrollers. Save position by account, Verse, layout and route entry, restore only to a live measurable element, and stop restoring when the user takes over.
- A work is a continuous phone reading column. Title, actual author and opening prose lead. Preserve the distinction between official title, archive title, curator, work author, member persona and Main profile. Never use a decorative identity font as body font by accidental inheritance.
- Actions stay compact and reachable: Save, Share, Discuss, Focus and More are capabilities, not a mandatory fixed five-column bar. At larger text sizes allow wrapping or move secondary actions into More while keeping the primary task and targets visible. Use the current paper airplane for Share and upward arrow for Send; the old prototype's share glyph is obsolete.
- Focus is optional paging fitted to the available viewport after bars, safe areas and text scaling. Restore a stable reading anchor when leaving Focus. A screenshot of simulated paging does not prove this calculation.
- The Command Panel is a phone page with nested task pages and a real Back stack. Owner and member menus follow live capabilities. Search is secondary and does not focus automatically. Dirty forms guard navigation. The existing owner-only Main comments setting must survive with its permission check.
- Forms show confirmed, partial, held, failed and recovered outcomes truthfully. Do not copy the prototype's “Saved” simulation into operation handling. Use existing Rora confirmation/failure helpers for action outcomes; keep automatic refresh quiet and localized read failures useful.
- Reader-internal hero/background controls remain hidden where misleading. Retain stored assets and their Main consumers, with **Appearance in Rora** as the accurately named editing destination. Do not change Main's card or Overview presentation.

## Palette, configuration and accessibility reconciliation

V13 supersedes the deep report's old Main-black default. The source already defines warm Ink `--rd-bg: var(--rdz-bg, #0a0908)`, elevated surfaces and Paper reading colors. Carry the recipe/configured palette through bars, sheets and command pages. Do not copy Main's `#000` into the Verse frame. This is a behavioral frame, not a global theme.

The historical prototype has a useful warm palette; its fixed example palette is not authority to erase supported bound colors. Keep legacy/unbound, V1 and V2 combinations and role/revision rules. The historical statement that every Reader has twelve editable coordinates is overbroad: V1 and V2 differ; the server's current matrix is the implementation dependency. Do not expose the prototype's invented common selector set across versions.

Targets should remain at least 44×44 pt on iPhone with spacing. Compact content rows do not justify tiny buttons. Keep visible labels for primary navigation, meaningful icon names, readable focus states, reduced-motion paths and correct reading order. A phone-safe nominal font size is not large-text proof. Native settings will not be changed during this task; use a documented isolated scale fixture if needed and distinguish it from real system text-size testing.

## Skill-use record

| Guidance read | Pinned version | Decision informed | Outcome/evidence |
|---|---|---|---|
| `rora-iphone` skill and device README | Local skill read 2026-10-21; WDA 16.15.0 | Native input is required for touch/keyboard proof; stop at device authorization failure | `unit-a-phone-report.md`: native input and read-only measurements separated; OS prompt stopped and resumed after owner dismissal |
| Impeccable SKILL, adapt, adapt.native, ios, mode-read, clarify and craft-floor references | 4.6.0 / `08d5b470495d242ca0470f4aeae1956c3a074f83` | Recompose around the primary reading task; separate navigation from actions; label consequence/outcome clearly | Three layout boards plus V16 same-layout/configuration boards; I/C direction grounded in current P2 findings |
| Vercel Web Interface Guidelines `command.md` | `434b7f91364665f2f733b310ec54809bf8f37937` | Visible labels, focus not obscured, safe-area treatment, restrained autofocus and reduced motion | Current safe-area, focus-pan and menu failures; repaired-device acceptance pending |

The kit's `02-SKILLS-AND-SOURCES.md` prescribes direct-context text use and no vendor installers/hooks. No launcher, download, detector, engine or new dependency was run. Generic native typography/framework preferences do not override Rora's existing React/Capacitor architecture, editorial fonts, V13 or V14. No new native dependency or unmeasured native fix is proposed.


## V16/V17 reconciliation after the current phone round

Use Aesthetic's **ownership of the whole journey**, task-specific navigation, clear exit and consistent hierarchy as principles. Do not reuse its assets, label set, sparkles, near-black palette or social dock. The [principles board](boards/verse-principles.html) maps each principle to archive-first Ink, index/shelf-first Reading Room and lead/edition-first Broadsheet. The iPhone study covers Main → Aesthetic Feed → Explore → Main; Android study and measured motion remain open.

The board's two synthetic Ink Archive Verses use current Ivory Dossier and Scholarly Slate V2 tokens, not invented themes. They differ across home, work, command pages, discussion and failure states. Their archive-name sizes preserve the contracted relationship to the official name. Body text stays readable; V2 discussion background is not offered as a V1 coordinate. Drawings do not prove Design Studio saves or operation behavior. Existing unbound/V1/V2 and content/identity authorities stay intact.

Current physical evidence changes implementation priorities: consume already-delivered native insets; remove the member menu's generic black desktop presentation; stop iPhone outer pan (37px menu search, 388px discussion); start work at its title; restore collection and Main list positions. Focus's launcher was inert in this current sample, so the earlier broad interaction-interception claim is not confirmed; its visible overlap remains a composition issue. Review ReaderDialog separately.

Reader remains works/text/archive/discussion. Channel Hub remains channels/conversations; Showcase remains galleries/media. No new system or capability is proposed. D1–D3/D5/D6/D8–D10 have current evidence or direction; D4 has three Reader compositions only, D7 has source constraints only. Every client-slice and final candidate must be scored against all D1–D10 on both phones, including two configured instances of the same layout, full command operations and supported Studio versions. No baseline defect shown here is a delivered fix.
