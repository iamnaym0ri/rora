# Reader Deep Recon — Evidence Index

**Generated:** 2026-08-04
**Execution key:** `reader_recipe_full_system_recon_and_studio_readiness`
**Data source:** **FIXTURE ONLY.** Every frame renders the real Reader runtime
(`readerArchiveBlock.jsx` + `reader/ReaderView.jsx` + `reader/ReaderComposer.jsx` +
`reader/ReaderReferenceShelf.jsx`) against a mocked API with deterministic synthetic
content. No production, member or account data appears in any frame.

**Generators (recon harnesses, additive test-only files, no production code touched):**
- `rora-frontend/tests/visual/reader-deep-recon.spec.ts` — frames + measurements
- `rora-frontend/tests/visual/reader-deep-recon-b.spec.ts` — targeted structural probes

**Machine-readable results:**
- `measurements.json` — contrast, touch targets, overflow, axe, keyboard journey, semantics, setup truthfulness, projections
- `measurements-b.json` — label truncation, reference-row structure, network shape, paper-mode token audit
- `frames.json` — the same table as below, machine-readable

**Viewport key**

| id | CSS viewport | meaning |
|---|---|---|
| `1440` | 1440×950 | desktop |
| `1280` | 1280×860 | desktop |
| `1024` | 1024×800 | tablet landscape |
| `768` | 768×1024 | tablet portrait |
| `390` | 390×844 | phone |
| `320` | 320×720 | small phone |
| `zoom_200` | 720×475 @ `zoom: 2` | 200% zoom equivalent of a 1440 desktop |

> **Instrumentation note on `zoom_200`:** the frames are correct and show clean
> reflow with no horizontal scrollbar. The `overflow` probe reports
> `scrollWidth 1440 > clientWidth 720` for these two frames only; that is an
> artifact of measuring `document.documentElement.scrollWidth` while CSS `zoom`
> is applied (scrollWidth is reported in unzoomed CSS pixels). Visual
> confirmation: `archive-owner-zoom_200.png`, `reading-zoom_200.png`.

## Frames

| file | viewport | surface | state | viewer | source |
|---|---|---|---|---|---|
| `archive-owner-320.png` | 320 | archive/home | healthy populated | owner | fixture |
| `archive-owner-390.png` | 390 | archive/home | healthy populated | owner | fixture |
| `archive-owner-768.png` | 768 | archive/home | healthy populated | owner | fixture |
| `archive-owner-1024.png` | 1024 | archive/home | healthy populated | owner | fixture |
| `archive-owner-1280.png` | 1280 | archive/home | healthy populated | owner | fixture |
| `archive-owner-1440.png` | 1440 | archive/home | healthy populated | owner | fixture |
| `archive-owner-zoom_200.png` | zoom_200 | archive/home | healthy populated | owner | fixture |
| `reading-320.png` | 320 | reading/work view | with attached references | owner | fixture |
| `reading-390.png` | 390 | reading/work view | with attached references | owner | fixture |
| `reading-768.png` | 768 | reading/work view | with attached references | owner | fixture |
| `reading-1024.png` | 1024 | reading/work view | with attached references | owner | fixture |
| `reading-1280.png` | 1280 | reading/work view | with attached references | owner | fixture |
| `reading-1440.png` | 1440 | reading/work view | with attached references | owner | fixture |
| `reading-zoom_200.png` | zoom_200 | reading/work view | with attached references | owner | fixture |
| `reading-paper-1440.png` | 1440 | reading/work view (Paper) | paper mode | owner | fixture |
| `reading-paper-390.png` | 390 | reading/work view (Paper) | paper mode | owner | fixture |
| `references-1440.png` | 1440 | References | 5 resources, all types | owner | fixture |
| `about-1440.png` | 1440 | About/author | owner | owner | fixture |
| `references-768.png` | 768 | References | 5 resources, all types | owner | fixture |
| `about-768.png` | 768 | About/author | owner | owner | fixture |
| `references-390.png` | 390 | References | 5 resources, all types | owner | fixture |
| `about-390.png` | 390 | About/author | owner | owner | fixture |
| `references-empty-1440.png` | 1440 | References | no references | owner | fixture |
| `references-filter-empty-1440.png` | 1440 | References | zero-result filter | owner | fixture |
| `composer-empty-1440.png` | 1440 | new work/editor | empty, publish disabled | owner | fixture |
| `composer-invalid-1440.png` | 1440 | new work/editor | blank title (validation) | owner | fixture |
| `composer-empty-768.png` | 768 | new work/editor | empty, publish disabled | owner | fixture |
| `composer-empty-390.png` | 390 | new work/editor | empty, publish disabled | owner | fixture |
| `empty-owner-1440.png` | 1440 | archive/home | first-use empty archive | owner | fixture |
| `empty-owner-768.png` | 768 | archive/home | first-use empty archive | owner | fixture |
| `empty-owner-390.png` | 390 | archive/home | first-use empty archive | owner | fixture |
| `empty-visitor-1440.png` | 1440 | archive/home | empty archive | public visitor | fixture |
| `single-work-1440.png` | 1440 | archive/home | one work | owner | fixture |
| `dense-1440.png` | 1440 | archive/home | 40-work dense archive | owner | fixture |
| `dense-390.png` | 390 | archive/home | 40-work dense archive | owner | fixture |
| `long-content-1440.png` | 1440 | archive/home | max-length archive name + description + long work title | owner | fixture |
| `long-content-768.png` | 768 | archive/home | max-length archive name + description + long work title | owner | fixture |
| `long-content-390.png` | 390 | archive/home | max-length archive name + description + long work title | owner | fixture |
| `long-content-320.png` | 320 | archive/home | max-length archive name + description + long work title | owner | fixture |
| `setup-0of7-1440.png` | 1440 | setup/readiness | 0 of 7 complete, empty archive | owner | fixture |
| `setup-stale-1440.png` | 1440 | setup/readiness | populated archive, checklist still 0/7 | owner | fixture |
| `setup-partial-1440.png` | 1440 | setup/readiness | 1 of 7 complete | owner | fixture |
| `error-feed-1440.png` | 1440 | archive/home | recoverable feed error (503) | owner | fixture |
| `loading-1440.png` | 1440 | archive/home | loading works + references | owner | fixture |
| `resource-denied-1440.png` | 1440 | References | resource access denied (403) | owner | fixture |
| `note-overlay-1440.png` | 1440 | text-note overlay | open | owner | fixture |
| `note-overlay-after-escape-1440.png` | 1440 | text-note overlay | after Escape keypress (still open) | owner | fixture |
| `keyboard-focus-1440.png` | 1440 | archive/home | keyboard focus (22 tabs) | owner | fixture |
| `reduced-motion-1440.png` | 1440 | archive/home | prefers-reduced-motion: reduce | owner | fixture |
| `archive-member-1440.png` | 1440 | archive/home | public projection | member | fixture |
| `archive-visitor-1440.png` | 1440 | archive/home | public projection | visitor | fixture |

## Surfaces NOT captured, and why

| surface | reason |
|---|---|
| work edit / manage state | **Unreachable in the runtime.** `ReaderComposer` supports `mode="edit"`, but `openCompose()` is only ever called with `null`, so `composeSeed` is never populated. See report §11. |
| featured presentation (dedicated) | Featured is a section inside archive/home; captured in `archive-owner-*.png` and `dense-*.png`. |
| resource selection / inspection | Reader routes resource *creation* to the Command Panel Resources section (outside the Reader block). Inspection is the text-note overlay + `getResourceAccess` open, both captured. |
| sharing sheet | Reader emits `SHARE_POST` / clipboard copy; the sheet is Verse-global, not Reader-owned. |
| owner Command entry | The global `SelfVerseCommandLauncher` is visible in every frame (top-right `>_` disc). Its own panel is Verse-global, not Reader-owned. |
| offline / stale | Reader implements no offline or stale-data path (no cache, no service worker). Absent by design. |
| tombstone / removed work | Removed posts are filtered server-side by moderation before the archive sees them; Reader renders no tombstone. Absent by design. |
| pending mutation | The only optimistic mutation is the ☆ feature toggle, which has no visible pending state (it flips instantly and rolls back on error). Recorded as a finding rather than a frame. |
