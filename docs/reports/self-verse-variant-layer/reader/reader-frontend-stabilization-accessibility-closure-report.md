# Reader Frontend Stabilization and Accessibility Closure Report

Execution key: `reader_frontend_stabilization_accessibility_closure`
Brief: `docs/parking3.md`
Predecessor: Reader Canonical Logic and Runtime Closure — GREEN
Date: 2026-08-05
Scope: Reader frontend/runtime presentation stabilization only

## 1. Executive verdict

**GREEN.**

Reader's canonical lifecycle is fully usable from the browser and truthfully
represented. Loading never impersonates empty; a scoped dependency failure never
erases the archive; pending operations state themselves in words and cannot be
submitted twice; conflict, offline, and rejection preserve the dirty draft. URL
state, pagination, commands, setup truth, and curator identity are correct.
Paper reading mode is complete, Reference labels neither collide nor escape,
every Reader overlay is a real dialog with contained and restored focus, and
Reader-owned serious/critical accessibility violations are zero across fifteen
scanned surfaces — in fact zero violations of *any* severity. The Ink Archive
identity is unchanged.

Two defects found during this pass were outside Reader's own files and are
reported in §6 rather than worked around: the Verse shell erased every recipe's
query string on mount, and Reader's history entries were being absorbed by the
Verse Back-seal. Both were repaired in `verseNav.jsx` as bounded, general
corrections that preserve D-035 (the seal still holds, proven by test).

## 2. Baseline and final worktree ownership

| Coordinate | Value |
|---|---|
| Branch | `main` |
| HEAD at start and finish | `3c426b5b57fe6b33d020a5f1eb0220dfa955a3f6` (`3c426b5b binded verses`) |
| Owner-owned dirty path | `docs/parking3.md` — read as the brief, not edited |
| Predecessor-owned paths preserved untouched | `reader-recipe-deep-recon-and-studio-readiness-report.md`, `reader-deep-recon-evidence/**`, `reader-canonical-logic-runtime-closure-report.md`, `reader-deep-recon*.spec.ts`, all backend paths from the logic closure, `readerRuntimeModel.js` / `useReaderRuntime.js` / `recipeRuntimeActionRegistry.js` (extended, not replaced) |
| Production DB reads/writes | None |
| SQL applied | None. `2026-08-04_reader_work_mutation_authority.sql` remains unapplied |
| Commit / push / deploy | None |
| Reset, clean, stash, checkout, rebase, amend, broad staging | None |

One temporary isolation experiment copied `src/verseNav.jsx` to the session
scratchpad, reverted this pass's edits in place to test a baseline, then
restored the file byte-for-byte (§9.4). No git operation was involved.

## 3. Mandatory sources read

`AGENTS.md`; `docs/variant-layer-docs/variantContext.md`; `docs/blueprint.md`;
`docs/variant-layer/DECISIONS.md` (D-035 in full — it governs the launcher
collision fix); the Reader deep-recon report and its evidence index
(`measurements.json`, `measurements-b.json`, `frames.json`); the Reader canonical
logic and runtime closure report in full; all Reader frontend source, CSS,
runtime, command provider, and tests; `layout.jsx`, `Verse.jsx`,
`selfVerseCommandLauncher.jsx` + `.css`, and the relevant spans of
`verseNav.jsx`; the frontend-facing shape of `readerRoutes.js` /
`readerRuntimeService.js` error codes, treated as frozen.

Every finding was re-verified against current source before any edit. Three
recon findings were already closed by the logic pass and were verified rather
than reimplemented; one (F-23) was found still live in the presentation layer.

## 4. Current Reader frontend topology

```
verseNav.jsx  (Verse shell: route, intent dispatch, Back-seal, launcher mount)
  └── Verse.jsx → StackLayout (one_region; renders NO landmark of its own)
        └── readerArchiveBlock.jsx        presentation only, owns the <main>
              ├── useReaderRuntime.js     the recipe Runtime Model
              │     └── readerRuntimeModel.js   pure URL / draft / paging /
              │           request-generation / setup / error-copy / history helpers
              ├── ReaderDialog.jsx        NEW — the one overlay contract
              ├── ReaderComposer.jsx      controlled editor, no draft ownership
              ├── ReaderView.jsx          one work, Ink and Paper
              └── ReaderReferenceShelf.jsx  shelf + rail preview
        └── recipeRuntimeActionRegistry.js  (recipe, Verse, generation)-scoped
```

Component line counts: block 600, runtime 813, model 207, dialog 175, shelf 232,
view 189, composer 133, stylesheet 751.

## 5. Recon finding disposition, F-09 → F-27

### 5.1 Verified as already closed by the logic pass — not reimplemented

| # | Finding | Verification |
|---|---|---|
| F-11 | Resource authority promoted to work authority | `capabilities.canManageWorks` comes only from `runtime.capabilities`; `canManageReferences` only from Resource Core's `viewer.viewerCanManage`. Proven by a test that grants a member full Resource management and asserts they still receive no New work / Feature / Archive / Archived / setup surface, while "Add reference" *is* offered. |
| F-25 | Composer draft protection | The Runtime Model is the single draft owner. Six escape routes proven guarded (§8.3). No second draft owner was created. |

### 5.2 Found still live in the presentation layer, fixed here

| # | Finding | What was wrong on current source | Fix |
|---|---|---|---|
| F-23 | Curator degrades to archive name | `curator = runtime?.identity?.curator \|\| { displayName: archiveTitle }` — the *frontend fallback* still substituted the archive's own name whenever the server projected no curator. | Falls back to the stable role label `Curator`. Test asserts both the projected name and, with `curator: null`, that the archive title is never used. |

### 5.3 Fixed by this pass

| # | Finding | Repair |
|---|---|---|
| F-09 | Paper mode half-styled | Paper is now a full re-declaration of the same `--rd-*` token layer rather than a pile of per-selector overrides, so the segmented control, ghost buttons, section kickers, reference cards, icon beds, visibility badges, state text and focus ring all follow. 16 Paper roles measured, minimum 4.94:1, zero fails; zero dark-mode fragments. |
| F-10 | Rail labels escape the rail | `.t`/`.d`/`.ty` were inline spans, so `overflow`/`text-overflow` were inert. One wrapping policy makes them blocks with an intentional 2-line clamp; the button carries the complete label as its accessible name. Zero rail escapes at all six viewports. |
| F-12 | False empty state during loading | Six distinct dependency states are derived (`loading / empty / ready / stale / stale-empty / failed`) instead of inferred from emptiness. Skeletons in the works index and rail; counts render `—` and the masthead reads "Counting works…" until the projection they summarise arrives; setup stays hidden until its canonical state exists. |
| F-13 | Feed error blanks the archive | `Promise.allSettled` replaces `Promise.all`; runtime / works / resources fail independently with their own message and their own retry. Only a failure that leaves the archive with **no** identity **and** no content replaces the surface. Also fixed a live hazard the logic pass introduced: mutation, share and load-more failures all wrote to the same fatal `error` channel, so a failed Feature toggle would have blanked the whole archive. Those now raise a scoped notice. |
| F-14 | Reference title/description on one line | Same wrapping policy; title and description hold distinct block roles with predictable wrapping. Measured at 1440 / 768 / 390: never on the same line, description always below the title, neither overflows its container. |
| F-15 | Text-note overlay is not a dialog | New `ReaderDialog` primitive owns all four overlays: role, accessible name from its heading, initial focus inside, focus containment, Escape, background inert to AT and pointer, and focus restored to the exact trigger (with the main landmark as the fallback when the trigger was legitimately removed). |
| F-16 | Serious/critical axe violations | `.rd-topics` is a labelled `role="group"` of `aria-pressed` toggles (it filters one list; there is no tabpanel, so tab semantics would have been a lie). The work row is no longer `div[role=button]` wrapping real buttons — it is an `<article>` whose title is the one control that opens it. **Zero rules disabled, zero Reader subtrees excluded.** |
| F-17 | Twelve text selectors fail AA | One token: `--rd-faint` `rgba(…,0.36)` → `0.55`, plus the selected-chip count colour. 18 dark-bed roles measured, minimum 5.41:1, zero fails. Hierarchy is preserved — the ladder is still three steps, not flattened to white. |
| F-18 | No authored focus treatment | One recipe-owned `:focus-visible` role: 2px `--rd-focus` ring plus a soft halo, pulled inside on clipping beds, with a Paper-specific ring colour. 50 controls audited: zero unauthored, zero clipped. Survives 200% zoom. |
| F-19 | Setup dominates the phone screen | Progressive disclosure: header + progress + next step always visible, full checklist behind "Show steps". Measured height at 390 is under 200px (was ~430px); all six tasks remain present and reachable. |
| F-20 | Launcher collides with the chrome | D-035 §4 — Reader reserves the launcher's gutter instead of re-creating the control. `padding-right: 72px` (68px on phones) on `.rd-chrome`. Measured at all six viewports: the last chrome control's right edge is exactly 8px clear of the launcher's left edge; zero collisions with any Reader control. The recon reported this only at 390 — it was in fact also live at 1440, 1280, 1024 and 768, where the puck sat on the share button. |
| F-21 | Reading measure ~78ch | One `--rd-measure: 68ch` token applied to the reading body and abstract only; the archive index keeps its own width. Measured 68ch / 680px at both 1440 and 1280. |
| F-22 | Archive name clips at 768 | The two-row chrome now begins at the same 880px width where the rail already collapses, so the name gets a full row. Measured with the compiler-maximum 38-character name: not clipped at any of the six viewports. |
| F-24 | No main landmark / skip path | The `one_region` stack renders no landmark, and `/verse/:slug/*` is not inside Main's shell, so Reader owns exactly one `<main id="rd-main">`. A skip link precedes the chrome and moves focus programmatically. Verified: exactly one main in the whole rendered document. |
| F-26 | 44px touch-target misses | One coarse-pointer rule (`(pointer: coarse)`, with `(hover: none)` as the fallback signal), scoped to ≤1024px, written with real specificity because the per-control rules it must beat are more specific than a `:where()` list. Zero misses at 390, 768, and in the reading view. Fine-pointer desktop density is untouched. |
| F-27 | No pressed/pending feedback | Create, save, feature, archive, restore, load-more (works / archived / references), retry and identity-save all express pending as a **word** plus `aria-busy` plus a disabled control. Success and failure are announced through a `role="status"` notice whose text says "Done:" or "Not applied:" — never colour alone. Duplicate submission is fenced by an in-flight ref, because React state updates are asynchronous and the previous `pending[...]` check could be raced. |

## 6. Defects found outside Reader, and how they were handled

Both were reproduced first, traced to the shell rather than to Reader's use of
the contract, and fixed there as general corrections. Neither touches backend
authority.

### 6.1 The Verse shell erased every recipe's URL state on mount

*Reproduced:* entering `/verse/<slug>/feed?section=archive&topic=essays&work=9002&keep=me`
landed on `/verse/<slug>/feed` with an empty search string, so Reader's direct
entry, refresh, and deep links could not restore anything.

*Cause:* seven `navigate(".", { replace: true, state, relative: "path" })` calls
(plus one `navigate(location.pathname, …)`). React Router resolves `"."` to the
pathname alone, so each state-only replace dropped the query. This affects any
recipe that owns URL state, not just Reader.

*Repair:* one `replaceRouteLocationState(nextState)` helper that replaces at the
current pathname **and search and hash**. All eight call sites use it. Their
dependency arrays were updated so the repo-wide lint warning count is unchanged
(2 pre-existing warnings in this file, both untouched).

### 6.2 The Verse Back-seal absorbed Reader's own history

*Reproduced:* Back restored Reader state only incidentally, and Forward was
destroyed — `history.state` after a Back was `{__verseGuard: true}`.

*Cause:* a self-Verse seals the browser Back button by parking a guard entry and
re-parking it on every unstamped `popstate`. Channel Hub already has the
sanctioned exemption for real in-Verse history (`HUB_HISTORY_STATE_KEY`);
Reader's section/topic/work entries had no such stamp, so every Reader Back was
absorbed and the forward stack truncated.

*Repair:* Reader stamps its own entries (`READER_HISTORY_STATE_KEY`) on the same
contract, and claims the entry it is standing on before its first push so a Back
lands on a Reader entry rather than on the guard. `verseNav` passes stamped
Reader entries through, exactly as it does Hub entries.

**The seal is not weakened.** A dedicated test presses Back six times from deep
inside Reader and asserts the viewer is still inside the Verse on the Reader
surface. This is D-035-conformant: the recipe gets no private exit, only
ownership of its own in-Verse history.

*Bonus correction found while investigating:* `applyUrl` copied `history.state`
verbatim, duplicating the router's `idx`/`key` bookkeeping across entries.
Pushed entries now take the next index and a fresh key.

## 7. Every file changed and why

### Reader presentation and runtime (pass-owned)

| File | Change |
|---|---|
| `blocks/features/readerArchiveBlock.jsx` | Dependency-state rendering, skeletons, scoped failures with retry, offline band, result notice, non-nested work rows, `aria-pressed` topic group, main landmark + skip link, compact phone setup, truthful counts, curator fallback, pending-in-words on every lifecycle control, all four overlays through `ReaderDialog`, archived section heading |
| `blocks/features/reader/useReaderRuntime.js` | `allSettled` load with per-dependency errors and `loaded` flags, derived dependency states, scoped `retryWorks` / `retryResources` / `retryAll`, transient `notice` channel separated from the fatal error channel, in-flight duplicate fence, offline mutation guard, 403 → capability re-derivation, human error copy, history stamping |
| `blocks/features/reader/readerRuntimeModel.js` | `readerErrorMessage` + safe-message filter, `readerDependencyState`, `READER_HISTORY_STATE_KEY`, `nextHistoryState`, `isReaderHistoryState` (all pure) |
| `blocks/features/reader/ReaderDialog.jsx` | **New.** The one overlay contract: role, name, initial focus, containment, Escape, inert background, exact focus restoration |
| `blocks/features/reader/ReaderView.jsx` | `aria-pressed` reading-mode toggle, archived tag, pending-in-words on archive/restore, decorative icons hidden, resource rows carry complete accessible names |
| `blocks/features/reader/ReaderComposer.jsx` | Real `<label for>` associations, `aria-describedby` to offline/error messages, `role="alert"` on validation, `fieldset`/`legend` for the attach picker, `aria-pressed` visibility control, pending-in-words |
| `blocks/features/reader/ReaderReferenceShelf.jsx` | Dependency-state props replace the boolean `loading`, rail skeleton, scoped shelf failure + retry, filter group instead of a tablist without tabpanels, complete accessible names |
| `verse-reader.css` | Text-ladder token repair, focus role, skip link, screen-reader utility, wrapping policy, work-row restructure, state surfaces and skeletons, setup disclosure, Paper token layer, reading-measure token, launcher gutter, chrome wrap at 880, coarse-pointer touch floor |

### Verse shell (bounded corrections, §6)

| File | Change |
|---|---|
| `verseNav.jsx` | `replaceRouteLocationState` helper preserving search/hash on state-only replaces; Reader semantic-history pass-through beside the existing Hub one |

### Tests and evidence (pass-owned)

| File | Purpose |
|---|---|
| `tests/visual/reader-stabilization.fixture.ts` | **New.** Shared fixture harness: role-aware canonical-endpoint mocks, held/failed/empty dependencies, delayed mutations, long identity and long Resource labels, contrast helpers |
| `tests/visual/reader-stabilization.spec.ts` | **New.** 40 tests — state honesty, pending/duplicate safety, lifecycle and authority, URL state, dirty-draft routes, overlay semantics, keyboard journeys, commands, setup truth |
| `tests/visual/reader-responsive-a11y.spec.ts` | **New.** 36 tests — 15 axe surfaces, semantics, contrast, focus, responsive matrix, touch floor, reduced motion; writes machine-readable evidence |
| `tests/visual/reader-phase5.spec.ts` | Selector updates only, for the deliberate DOM change (§9.3) |

### What intentionally did not change

Backend authority, visibility policy, mutation coordinates, Config Core
ownership, lifecycle semantics, Resource authority, the recipe's accent and
identity tokens, the responsive architecture, the route ownership, the command
inventory, and the Runtime Model boundaries.

## 8. Functional certification

### 8.1 Dependency state matrix — all proven in the browser

| State | Behaviour proven |
|---|---|
| initial loading | Skeletons in works index and rail; identity present; no empty-state text anywhere; counts show `—`; setup hidden |
| loaded empty | Empty state only after a successful empty projection; counts show 0; no failure surface |
| loaded content | Normal archive |
| stale known content | Known content retained with a calm "Showing the works loaded earlier" band and its own refresh |
| works failure | Masthead, curator, rail, chrome and other sections survive; scoped error + retry inside the works index; no fatal surface |
| Resource failure | Works intact; rail and shelf fail independently with their own retry |
| scoped retry | Recovers the failed dependency alone, without discarding what other dependencies delivered |
| mutation pending | Triggering control shows a word, `aria-busy`, and is disabled; row is `aria-busy` |
| mutation rejected | Archive fully preserved; plain-language notice; local content untouched |
| stale conflict | Explicit conflict copy; draft preserved |
| offline | Known content readable; offline band; mutations refused with a stated reason; draft preserved |
| authority lost | 403 re-derives capabilities from the server; nothing is optimistically applied |
| terminal failure | Only when there is no identity **and** no content |

No diagnostic code, internal function name, CAS/idempotency term, policy
internal, stack trace or SQL error reaches the reader — asserted by scanning the
rendered surface for a leak list after inducing a 503.

### 8.2 Work lifecycle

Create, open, edit from a truthful control, edit loading canonical values and
preserving untouched ones, save-pending with duplicate suppression (proven: two
clicks → exactly one request), feature/unfeature without changing visibility or
body, archive behind confirmation, archived owner view, restore returning the
work unfeatured, stale/conflict preserving the draft, dependency failure
preserving the draft, and a non-owner never receiving mutation controls merely
because they can manage Resources — all proven in the browser.

### 8.3 Dirty-draft protection

Six escape routes each raise the guard, and "Keep draft" restores the exact
2000-character-class draft: section change, cancel, Escape, browser-back to the
previous topic, browser-back to an open work, and command-triggered navigation.
An explicit discard is required before navigation proceeds.

*Honest note:* topic chips and work rows are not on screen while the composer is
open — the composer owns the body. The real routes to those states are history
and commands, which is what is tested, rather than clicking controls that do not
exist in that state.

### 8.4 URL state

Direct entry, refresh, back, and forward restore section/topic/work. Unrelated
query keys survive Reader-owned writes. Invalid syntax falls back safely. A
denied, private, cross-Verse or missing work produces one indistinguishable
outcome — proven by asserting the private-work notice is byte-identical to the
missing-work notice — clears the coordinate, and paints nothing about it.
Restoration never shows the previously opened work.

### 8.5 Pagination

Two pages of active works and two pages of References load and append with no
duplicates and no stale append; the exhausted cursor removes the control rather
than lying about it; each Load more states its own pending. Archived works
expose their own paging control.

### 8.6 Setup, identity, commands

Setup appears only to the proper viewer, reflects canonical state without any
click, contains no author-bio task, and each task reaches a real flow. Curator
identity is stable with no works and never degrades. Every visible Reader
command maps to a registry action that reports `handled` — asserted by auditing
the provider's whole command list against the live registry. One dispatch id is
consumed exactly once; a replay reports `replayed`; an unknown action and a
wrong Verse are both unhandled; the retired `rora:reader-action` event does
nothing.

## 9. Verification totals

### 9.1 Browser

| Suite | Result |
|---|---|
| `reader-stabilization.spec.ts` | **40 / 40 passed** |
| `reader-responsive-a11y.spec.ts` | **36 / 36 passed** |
| `reader-phase5.spec.ts` (predecessor lifecycle proof) | **6 / 6 passed** |
| Combined run | **82 passed**, 10.4 min |

### 9.2 Accessibility

| Surface | serious | critical | any severity |
|---|---:|---:|---|
| archive owner 1440, archive member 1440, archive owner 390, loading, empty, works-failure, reader view Ink, reader view Paper, composer edit, references, about, archived, confirm dialog, text-note dialog, 200% zoom (640) | **0** | **0** | **none** |

Fifteen surfaces. No rule disabled, no Reader subtree excluded. The one
remaining moderate finding at the time of the first full run (`heading-order` on
the archived view) was fixed by giving that list its own section heading; the
final run reports zero violations of any severity.

Semantics: exactly one `main` in the document, id `rd-main`, inside the Reader
surface; nine headings with zero level skips; zero clickable non-interactive
containers; zero unnamed interactive controls; labelled nav, rail, topic group
and stats group; state carried by `aria-pressed` and by words, not colour.

### 9.3 Measurements

| Measurement | Result |
|---|---|
| Dark-bed contrast | 18 roles measured, **minimum 5.41:1**, 0 fails (was 2.93–2.98:1 on twelve roles) |
| Paper contrast | 16 roles measured, **minimum 4.94:1**, 0 fails (was ~1.01:1 on two roles) |
| Paper dark-mode fragments | **0** |
| Focus | 50 controls: 0 unauthored, 0 clipped; Paper ring `rgb(74,60,20)` at 2px, distinct from the Ink ring; 2px preserved at 200% zoom |
| Reading measure | **68ch / 680px** at 1440 and 1280 (was ~78ch) |
| Touch targets | 0 misses at phone 390, tablet 768, and the reading view — with the harness asserting the coarse pointer is actually emulated |
| Reduced motion | Harness emulation asserted true; **0** animated Reader elements |
| Reference rows | 1440 / 768 / 390: never same-line, description always below title, no container overflow, complete accessible name retained |

Responsive matrix — document overflow, chrome geometry, launcher clearance:

| Viewport | scroll/client | chrome | last control right | launcher left | collisions | rail escapes | name clipped |
|---|---|---|---:|---:|---:|---:|---|
| 1440 | 1440/1440 | 40–99 | 1368 | 1376 | 0 | 0 | no |
| 1280 | 1280/1280 | 40–99 | 1208 | 1216 | 0 | 0 | no |
| 1024 | 1024/1024 | 40–99 | 952 | 960 | 0 | 0 | no |
| 768 | 768/768 | 40–148 | 696 | 704 | 0 | 0 | no |
| 390 | 390/390 | 40–181 | 183 | 334 | 0 | 0 | no |
| 320 | 320/320 | 40–260 | 183 | 264 | 0 | 0 | no |
| 200% zoom (640) | 640/640 | — | — | — | — | — | — |
| 200% zoom, reading view | 640/640 | — | — | — | — | — | — |

All measurements are computed geometry and computed colour, captured to
`reader-stabilization-evidence/measurements.ndjson`, not screenshot inspection.

### 9.4 Contracts, lint, build

| Check | Result |
|---|---|
| Reader canonical runtime contract | 16/16 |
| Reader metadata contract | 61/61 |
| Reader work adapter contract | 26/26 |
| Reader catalog/compiler contract | 67/67 |
| Collection Atlas / Showcase / Discovery Loop command contracts | 57/57, 45/45, 88/88 |
| Verse Resources R1 core-backend contract | 127/127 |
| Frontend command/Resource contracts (9 suites) | 153, 34, 31, 29, 29, 18, 15, 6, 5 — all passed |
| `backend-logic npm run check:syntax` | passed |
| ESLint on every Reader-owned path + `verseNav.jsx` | **0 errors**; `verseNav.jsx` holds its 2 pre-existing warnings, unchanged in count |
| Repo-wide ESLint | 25 errors, all pre-existing and in files this pass did not touch (`verseContext.js`, `vite.config.js`, and others) |
| Vite production build | passed, 20.9s; only the pre-existing large-chunk advisory |
| Bundle isolation | 14 fixture/harness/test tokens scanned across `dist/` — **0 files each**; Reader product code confirmed present |

**Unrelated baseline failures, isolated with before/after evidence:**
`self-verse-command-launcher.spec.ts` has 2 failing tests — "browser
back/outside-verse attempts should snap back to the verse" (lands on
`/main/feed`) and "Channel Hub launcher should sit in the upper-right control
zone" (top 74 rather than ≥104, i.e. the `four_region_chat` offset is not
applying). Both were reproduced **identically with this pass's `verseNav.jsx`
edits reverted in place**, so neither is caused by this work. Their assertions
were not weakened and the tests were not touched. They are handed forward.

## 10. Request, render, and regression observations

Reader still opens with three parallel requests plus one owner-only archived
request; `allSettled` changed the failure handling, not the request count or
shape. Scoped retry issues exactly one request for the failed dependency instead
of re-running all four. Dependency states are `useMemo`-derived from existing
state, so no render loop or extra pass was introduced. The work row went from
one interactive element to one title control plus its sibling actions, which is
more DOM nodes per row but removes the `role="button"` wrapper; at 24 rows per
page this is not measurable. No polling, no new timers beyond the existing toast
timer plus a 4.2s success-notice timer that clears itself.

Regression risk is concentrated in the two `verseNav.jsx` corrections, because
they are shell-wide. Both are narrow (a location object instead of `"."`, and one
extra pass-through key), both preserve the seal by test, and the Reader,
launcher, and verses suites were run against them.

## 11. Fixed, partially fixed, deferred, unrelated

**Fixed:** F-09, F-10, F-12, F-13, F-14, F-15, F-16, F-17, F-18, F-19, F-20,
F-21, F-22, F-23, F-24, F-26, F-27; the shell query-string erasure; the Verse
Back-seal absorbing Reader history; the router `idx`/`key` duplication; the
fatal-error channel that a failed mutation would have used to blank the archive.

**Verified already fixed:** F-11, F-25.

**Partially fixed:** none.

**Deferred by the brief, untouched:** F-08 (design controls are no-ops — Studio
integration); F-28 (concurrency on co-authored edits); OBS-01 archived-instance
drift; OBS-02 dead compiler `ownerSetupFeature`; OBS-03 hidden impression
writes; OBS-04 `getFeedItem` CLIP re-ranking; OBS-05 unused `intent` strings.

**Unrelated baseline failures:** the two `self-verse-command-launcher.spec.ts`
tests in §9.4.

## 12. Intentionally deferred subjective polish

Recorded for the owner's polish phase; each was reachable but is a taste call,
not a defect:

1. The 1440 masthead still leaves the right ~45% empty above the fold; the rail
   begins only at the topic row.
2. The curator strip presents the *archive* description as the curator's bio.
   Truthful only because no author bio exists; a real one needs a canonical
   owner, which is explicitly out of scope.
3. The reserved 72px launcher gutter is visible as asymmetry in the chrome at
   desktop. Correct per D-035 §4, but its exact width and whether the chrome
   should visually acknowledge the slot is a design decision.
4. Featured cards use a 3/2/1 column ladder; whether featured deserves more
   prominence than the works index is unresolved.
5. The Paper palette values are the minimum set that clears AA on ivory. An
   Ivory-Dossier palette chosen for beauty rather than compliance is available.
6. Skeleton proportions mirror the work row generically rather than the specific
   rhythm of the archive's own typography.
7. The empty-archive "What lives in a Reader" guide is preserved but was not
   revisited against the new state vocabulary.
8. Notice copy ("Done:" / "Not applied:") is deliberately plain and could carry
   more of the archive's editorial voice.

## 13. Explicit non-actions

This pass did **not**: change Reader backend authority; change the shared
visibility policy; apply the SQL migration or any migration; change the database
schema; read or write any production database; redesign Reader; introduce a new
aesthetic direction, navigation model, or component architecture; add Reader
features; add persistent cross-session drafts; add hard delete; build a Reader
mutable-property ledger; construct or freeze a Reader Shape Contract; add Design
Studio previews, controls, presets, registry entries, or bindings; change
Channel Hub; redesign the Command Panel; touch Creator; commit; push; deploy; or
activate anything in production.

## 14. Handoff to final Reader polish

The surface handed over is technically stable: the canonical lifecycle is fully
usable, every asynchronous dependency states itself truthfully, focus and
contrast and touch and dialogs and landmarks are certified, and the responsive
matrix is measured rather than assumed. The polish pass can work on top of it
freely, with three constraints worth carrying forward:

1. `--rd-faint`, `--rd-dim`, `--rd-focus` and `--rd-measure` are the compliance
   floor. Changing their values changes a certified result — re-run
   `reader-responsive-a11y.spec.ts` after any change to them.
2. The `.rd-chrome` end padding is the global Command launcher's reserved slot
   (D-035 §4). It tracks `selfVerseCommandLauncher.css`, not taste.
3. Paper mode is a token re-declaration, not a set of overrides. Add new
   primitives by consuming `--rd-*`, and Paper follows for free.

The two `verseNav.jsx` corrections and the two unrelated launcher-spec baseline
failures should be reviewed by the captain before the next phase is briefed.

**Final statement:** Reader frontend stabilization is GREEN. The canonical
Reader logic remains unchanged and is fully represented in the UI; lifecycle
actions, loading/error/offline/conflict states, pagination, URL navigation,
commands, and dirty drafts are truthful; responsive behavior, keyboard/focus
semantics, contrast, touch targets, dialogs, and automated accessibility
certification are green. The Ink Archive identity is preserved. Subjective
visual polish and all Reader Shape Contract / Design Studio work remain
deliberately deferred.
