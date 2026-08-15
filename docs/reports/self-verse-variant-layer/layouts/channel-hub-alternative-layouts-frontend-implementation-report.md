# Channel Hub — Alternative Layouts — Frontend Implementation Report

**Execution key:** `channel_hub_alternative_layouts_frontend_implementation`
**Executor:** Claude Code (Opus 5)
**Date:** 2026-08-14
**Recipe:** `chat_community.channel_hub/1`
**Canonical presentation (unchanged):** `channel_hub_switchboard_v2`

---

## 1. Executive verdict

**SCOPED_GREEN / CREATOR_V2_INTEGRATION_DEFERRED**

Both approved alternative layouts are implemented as production-quality frontend
presentations of the existing recipe, sharing the canonical Channel Hub's exact
runtime, controllers, transports, wall pager, message scroller, composer,
context controller, profile system and permission truth:

| Semantic id | Name | Root |
| --- | --- | --- |
| `channel_hub.layout.switchboard.v1` | Switchboard | `SwitchboardLayoutRoot` (canonical, unchanged) |
| `channel_hub.layout.stage_forward_rail.v1` | Stage rail | `StageRailLayoutRoot` (new) |
| `channel_hub.layout.community_map.v1` | Community map | `CommunityMapLayoutRoot` (new) |

Production continues to resolve the canonical Switchboard, pinned explicitly by
the one production caller. No backend, database, Shape Contract, Config Core,
Design Studio-selection, Creator, binding, migration or deployment change was
made, and none was needed.

The verdict is SCOPED_GREEN rather than GREEN for exactly one reason, which the
brief itself scopes out: persistent, authoritative layout selection belongs to
Creator V2 and is deliberately not implemented. The frontend seam it will use is
built, documented and tested (§14). Everything the brief lists under its §11
Verification floor passes; the open items in §16 are follow-ups, not gaps in the
two layouts.

Headline numbers: **84/84** alternative-layout certification tests (including 32
axe scans with zero serious/critical findings), **33/33** Channel Hub contract
files, **64/64** canonical Switchboard `r3a`/`r6a`/`r6b` tests, a clean
production build, and a bundle proven free of every fixture marker.

---

## 2. Branch, HEAD and dirty-worktree ownership

- Branch: `main`
- HEAD at start and end: `feb320d8` (no commit was created)
- Nothing was committed, pushed, deployed, migrated or applied.

The worktree was already dirty on arrival. Ownership was classified before any
edit and preserved:

| Path | Owner | Action |
| --- | --- | --- |
| `docs/instructions.md`, `docs/parking.html`, `docs/parking2.html`, `docs/parking3.md` | **owner** (the supplied artifacts) | untouched |
| `docs/reports/self-verse-variant-layer/layouts/` | owner (recon report) | added this report only |
| everything under `rora-frontend/src/blocks/features/channel-hub/**` | this execution | edited / created |
| `rora-frontend/src/Verse.jsx`, `rora-frontend/src/selfVerseCommandLauncher.css` | this execution | additive edits only |

### 2.1 One worktree incident, disclosed

While attempting to measure a lint baseline, a `git stash push` with a bad
pathspec created no stash, and the following `git stash pop` therefore applied a
**pre-existing owner stash** (`stash@{0}` — "local settings noise (claude
harness)"). It conflicted and was aborted, leaving `.claude/settings.local.json`
in an unmerged state with the stashed version on disk.

Repair and current state:

- the owner's stash entry is **intact** (`git stash list` still shows it — it was
  never dropped);
- the unmerged index entry was cleared with `git reset -- .claude/settings.local.json`;
- no source file, no doc and no other tracked path was touched by the pop.

The one unrecovered effect: `.claude/settings.local.json` on disk is now the
stashed revision rather than whatever the Claude Code harness had written earlier
in the session. The two revisions differ only by three Bash permission
allow-entries (`git rev-list *`, `git fetch *`, `git ls-tree *`). Re-granting
those permissions restores it.

This violated the brief's "do not stash" rule. No further git state operations
were performed after the repair.

---

## 3. Artifacts and repository authority read

**Supplied artifacts** (read in full):

- `docs/instructions.md` — the two-alternative design blueprint.
- `docs/parking.html` — Layout A standalone interactive specification. It is a
  self-extracting bundle; its embedded manifest was decompressed and its real
  sources recovered (`ch.css`, `ch-data.jsx`, `ch-harness.jsx`, `ch-a.jsx`, the
  composed stylesheet, the page template) and read as the design authority.
- `docs/parking2.html` — Layout B, same treatment (`ch-b.jsx` + its stylesheet).
- `docs/parking3.md` — this implementation brief.

Nothing from those bundles reached production: no bundler runtime, no embedded
font payload, no fixture data, no state harness, no annotation system and no
stylesheet was copied. The layouts were rebuilt on repository components,
repository tokens and repository fixtures.

**Repository authority read:** `AGENTS.md`; the whole
`src/blocks/features/channel-hub/**` tree (runtime, switchboard, profile,
contracts, harnesses); `src/Verse.jsx`; `src/selfVerseCommandLauncher.css`;
`src/verseNav.jsx` (profile host mount); the Design Studio Channel Hub preset
catalogue and token projection; `vite.config.js` and the harness HTML pages
(build-input boundary); the existing Playwright suites for the Switchboard,
profile and Design Studio.

---

## 4. Phase 1 — runtime / state / component map

### 4.1 What the canonical runtime already owned (and still owns)

`SwitchboardRuntime` remains the single live orchestration container: wall
summary controller + transport, semantic navigation/history, the reliable-send
composer controller, attachment access, the one Context Systems controller, the
Resource Core deliberate-open client, read acknowledgements, and the Design
Studio `--chdz-*` projection. **None of it moved, and none of it is duplicated.**

The profile system also stays exactly where it was: `ChannelHubProfileHost` is
mounted once by `verseNav.jsx`, above every layout, and is reached by the typed
`OPEN_PROFILE` intent. The Command launcher likewise stays globally injected by
`Verse.jsx`; **no layout renders, wraps or re-hosts it.**

### 4.2 What moved, and why

`SwitchboardShell` privately owned four pieces of presentation-session state
(`view`, `selectedChannelId`, `openContext`, `closingContext`) plus the two-phase
context exit and its focus-return rule. Left there, every alternative root would
have needed its own copy — and a layout switch would have reset the Hub.

The smallest possible extraction was made:

| New module | What it owns |
| --- | --- |
| `presentation/useChannelHubPresentationSession.js` | the four state pieces, `CONTEXT_EXIT_MS = 240`, the two-phase exit, focus return to the exact trigger, and the owner-driven selection sync + focus recovery (recovery selectors are now supplied by the mounted layout instead of hard-coded to `.sbw-*`) |
| `presentation/channelHubPresentationModel.js` | the pure derivations formerly inline in the shell: stage identity (wall page → independent `stageIdentity`), context availability, and the loading / banner / full-panel decision |
| `presentation/useChannelWallModel.js` | the ONE wall + selection model: readable filtering, ordering, roving focus custody, per-room collapse, the selection intent, `nextCursor` |
| `presentation/ChannelHubPresentationHost.jsx` | mounts the session + model above the layout branch and renders exactly one registry-selected root |

`SwitchboardShell` keeps its public prop contract byte-for-byte and is now a thin
binding onto that host pinned to the canonical layout, so every existing
harness, spec and import continues to work unchanged.

### 4.3 File classification

**REUSE_UNCHANGED** — `SwitchboardMessageList`, `SwitchboardComposerFrame`,
`SwitchboardStatus`, `SwitchboardControl`, `SwitchboardPeopleView`,
`SwitchboardMaterialView`, `SwitchboardReferenceView`,
`SwitchboardContextStates`, `switchboardBits`, `switchboardViewModel` (one added
pure helper, no behaviour change), `SwitchboardRoomGroup`,
`SwitchboardDomainMast`, `SwitchboardSkeleton`, `SwitchboardChannelRibbon`, all
runtime controllers/transports, the whole `profile/` tree, `contracts/`.

**REUSE_WITH_PRESENTATION_ADAPTER**
- `SwitchboardContextPane.jsx` — added a **semantic `placement`** prop
  (`docked | modal | sheet`) and an `isolationRoot` selector. When placement is
  supplied it is authoritative for role / `aria-modal` / trapping / inertness and
  the computed-position observer is skipped entirely. With no placement — the
  canonical arrangement — behaviour is identical to before.
- `focusContainment.js` — `collectModalBackgroundElements` / `isolateModalBackground`
  now take a root selector and walk root→surface, which reproduces the canonical
  result exactly (`[mast, stage]`, in that order) while working for any layout.
  A surface's own scrim (`[data-modal-scrim]`) is excluded so dismiss still works.
- `SwitchboardWall.jsx` — now consumes `useChannelWallModel`; markup unchanged.
- `SwitchboardStage.jsx` — the pending-send banner was extracted verbatim to
  `SwitchboardSendPending.jsx` so all three layouts render the same delivery
  truth; DOM unchanged.
- `SwitchboardChannelNode.jsx` — accessible-name composition moved to the shared
  pure `channelNodeAccessibleName`; output unchanged.

**NEW_LAYOUT_PRESENTATION** — everything under `presentation/` (host, registry,
session, wall model, bands, launcher geometry, shared layout parts/chrome/
primitives/tokens, and the two layout roots + stylesheets).

**FIXTURE_ONLY** — `presentation/__harness__/**`,
`channel-hub-layouts-harness.html`, `tests/visual/channel-hub-alt-layouts*.spec.ts`.

**FORBIDDEN_BACKEND_OR_AUTHORITY_CHANGE** — none required, none made.

---

## 5. The frontend registry and production default

`presentation/channelHubLayoutRegistry.js` is a fixed allowlist of three entries,
each a **static import**. There is no dynamic import, no constructed module
specifier, no path built from a value.

```
resolveChannelHubLayout(id)
  null | ""        -> canonical Switchboard
  a registered id  -> that entry
  anything else    -> { entry: null, diagnostic: "canonical_layout_value_invalid" }
```

`ChannelHubPresentationHost` refuses an unknown id **before** selecting a root and
renders the existing `ChannelHubPresentationUnavailable` surface — the same typed
component and the same diagnostic shape the canonical presentation decision
already uses. Fail-closed is proven in a browser: with an unregistered id, zero
roots of any kind are in the DOM.

The session hook is mounted **before** the registry branch, so an invalid id can
never change hook order or drop shared state.

**Production authority:** `SwitchboardRuntime` passes
`layoutId={CHANNEL_HUB_CANONICAL_LAYOUT}` and names no alternative. Nothing reads
a query parameter, storage, cookie, role or viewport to choose a layout.

---

## 6. Component reuse versus new presentation code

Both alternatives render the **same** message list, composer, attachment chips,
context pane and its three views, status rows, control descriptors and typed
states as the canonical Switchboard. What is new in each is orchestration and
geometry only.

| Concern | Shared implementation | Per-layout |
| --- | --- | --- |
| Wall / selection / roving focus | `useChannelWallModel` | node density (`row` / `card` / `mini` / `chip`) |
| Session state + context lifecycle | `useChannelHubPresentationSession` | which surface, declared semantically |
| Message history | `SwitchboardMessageList` (one scroller) | scroller geometry + measure |
| Composing | `SwitchboardComposerFrame` (one composer) | anchoring |
| Context | `SwitchboardContextPane` (one controller) | `placement` + container |
| Status / typed states | `SwitchboardStatus`, shared typed empties | placement |
| Profile | the one global portal, opened by typed intent | — |
| Command launcher | globally injected | reserved gutter only |

Shared new parts: `channelHubLayoutParts.jsx` (one node at four densities, the
mark-read control, the paginated-wall affordance, typed empties),
`channelHubLayoutChrome.jsx` (identity placement adapter, context triggers),
`useModalSurface.js` (one modal discipline), `channelHubLayoutTokens.css`
(Design Studio bridge), `channelHubLayoutPrimitives.css`.

---

## 7. Stage rail (`channel_hub.layout.stage_forward_rail.v1`)

Conversation-primary. No full-width mast: a 56px domain spine plus a 248px
single-line navigator carry identity and the whole Floor model, and a 34px
orientation strip belongs to the stage.

| Target | Composition |
| --- | --- |
| 1440 | spine 56 · rail 248 · dominant stage · context **docked** 336, non-modal `complementary` |
| 1280 | same hierarchy; context is a modal panel inset in the stage |
| 1024 | rail 248→220, gutters 22→18; modal context; nothing dropped |
| 768 | rail leaves the flow and becomes a summoned 288 modal drawer; spine stays |
| 640 @200% | identical **tablet** architecture at a smaller measure — spine present, no dock bar |
| 390 | full-bleed stage, 56px dock bar (Floor · Channels · Context · You), navigation and context as sheets |
| 320 | same phone model, icon-first, accessible names retained |

Behaviour: Floor closes context; channel→channel keeps it open and re-scopes it;
context close preserves the 240ms two-phase exit with focus returning only after
it; rail pagination and stage identity are independent; drawer/sheet modality,
inertness, Escape and exact focus restoration are semantic and tested; one
composer and one message scroller stay mounted; phone sheets stay inside the Hub
shell.

The rail also carries a local channel filter over the already-loaded wall page.
It issues no request, changes no authority and cannot reveal a channel the
envelope did not contain — a locked placeholder stays a locked placeholder — and
the roving order narrows with it so the navigator never loses its tab stop.

---

## 8. Community map (`channel_hub.layout.community_map.v1`)

Community-primary. The Floor is a ground plane of room terraces; the Verse
display is content that scrolls with the map. Opening a channel summons the stage
as an inset focus card.

| Target | Composition |
| --- | --- |
| 1440 | map column 352 + summoned card; context **replaces** the column as a 352 workbench |
| 1280 | same, column 320 |
| 1024 | map compresses to 92px room towers; a tower opens that room's cards as a modal room-map dialog; context is a modal |
| 768 | card summoned over the ground with the approved 10px seam; channel strip inside the card |
| 640 @200% | same **tablet** composition, seam verified at exactly 10px |
| 390 | Floor-first; selection pushes the stage full-frame with the strip retained; context is a sheet |
| 320 | same, display steps down, chips compress, nothing clipped |

Its signature move is verified: when context opens at the widest bands, the
workbench takes the map column's place and **the stage card's width does not
change** — no measure jitter, no scroll jump.

The ground stays mounted behind the summoned card and keeps its scroll position,
but becomes `inert` + `aria-hidden` while covered, so exactly one navigator holds
roving focus at any moment and no channel is registered twice.

---

## 9. Canonical Switchboard stability

- `SwitchboardShell`'s public prop contract is unchanged; it now delegates to the
  host pinned to canonical.
- `SwitchboardLayoutRoot` renders the accepted DOM, classes and data attributes
  (`data-phone-view`, `data-context`, `data-context-phase`, `data-network`,
  `data-design-bound`) exactly as before.
- No canonical stylesheet was edited. `selfVerseCommandLauncher.css` gained only
  **additional** rules carrying one more attribute than the canonical ones, so
  the canonical anchor keeps its values and its specificity.
- Evidence: `switchboard-r3a` + `switchboard-r6a` + `switchboard-r6b` —
  **64/64 passed** after the extraction, including the R6A/R6B modality,
  isolation, remount-stress, overflow and axe suites.

---

## 10. Design Studio compatibility across all three roots

No Design Studio control, preview, contract term, coordinate or persistence was
added or changed, and no layout appears anywhere in Design Studio.

`channelHubLayoutTokens.css` resolves the **existing** bounded `--chdz-*` map
into the semantic vocabulary the alternatives are written in, and re-points the
`--sbw-*` tokens the shared components read at that same vocabulary. It uses the
same wide/compact boundary (1280) `switchboard.design.css` uses, and introduces
no new mutable value: every declaration falls back to the role's own accepted
literal, so an unbound Verse renders the alternatives exactly as designed.

Proven in a browser with the **same safe test projection** the DS-R5 closure run
uses (`resolveChannelHubPresentation` over the real preset catalogue), at both
the frozen contract base and a preset override, for all three roots: the
`--chdz-*` map lands on the root's own style, `data-design-bound="true"` is
stamped, and the value reaches paint on both the layout's own beds and the shared
message surface. Unbound stays unbound.

---

## 11. Request and runtime-identity ledger

Switching layouts in the harness:

- **zero** Channel Hub requests (asserted by request interception; the harness
  makes no network call at all);
- the host is not remounted, so the runtime, controllers and transports are not
  recreated and no subscription is duplicated;
- the selected channel, the Floor/stage view, the open context surface and the
  composer draft all survive the switch intact — verified by reading them from
  the canonical root, then from each alternative root after switching;
- exactly one message scroller, one message list and one composer are mounted in
  every root;
- no cache, no persistence layer and no per-layout query was introduced.

---

## 12. Evidence index and test results

All commands were run from `rora-frontend/`.

| Command | Result |
| --- | --- |
| `node <each of the 33 *.contract.mjs under src/blocks/features/channel-hub>` | **33/33 files pass** (32 pre-existing + 1 new) |
| `node …/presentation/__tests__/channelHubLayoutRegistry.contract.mjs` | **60 passed, 0 failed** |
| `npx playwright test tests/visual/channel-hub-alt-layouts.spec.ts` | **84 passed, 0 failed** (7.0m) |
| `npx playwright test tests/visual/switchboard-r3a.spec.ts tests/visual/switchboard-r6a.spec.ts tests/visual/switchboard-r6b.spec.ts` | **64 passed, 0 failed** (6.7m) |
| `npx playwright test tests/visual/switchboard-r3b.spec.ts tests/visual/switchboard-r4b.spec.ts tests/visual/switchboard-r5b.spec.ts tests/visual/switchboard-responsive-parity.spec.ts` | 210 passed, 6 failed — see §12.2 |
| `npx playwright test tests/visual/channel-hub-alt-layouts-evidence.spec.ts` | **189 passed, 0 failed** (9.7m) — 189 frames captured |
| `npm run build` | succeeds |
| `npx eslint src/blocks/features/channel-hub src/Verse.jsx` | 0 errors (4 `react-refresh/only-export-components` warnings, the same class already present across the repo) |

Screenshot evidence:
`rora-frontend/test-results/recipe-era/self-verse-variant-layer/layouts/alt-layout-evidence/`

### 12.1 Certification suite coverage (`channel-hub-alt-layouts.spec.ts`)

- registry: one root mounted per layout; unregistered id → typed unavailable, zero roots;
- layout switching: zero requests, state continuity, one scroller/composer per root;
- root isolation: no canonical layout selector resolves inside either alternative; no alternative selector reaches the canonical root; the shared conversation components DO cross, intentionally;
- Design Studio: base + preset projection on all three roots, plus unbound;
- context placement: declared placement drives `data-placement`, `data-modal`, `role`, `aria-modal` and background inertness at **all seven targets × both layouts**; Escape closes and returns focus to the exact trigger; Floor closes context, channel switch keeps it;
- responsive floors: no page-level horizontal overflow at seven targets with context closed **and** open; focus rings never clipped; 44px coarse-pointer floor at 768/390/320; 640 @200% follows tablet architecture in both layouts; no summoned surface makes the shell scrollable;
- keyboard/a11y: exactly one channel tab stop; summoned surfaces trap Tab and restore focus; **axe at 1024/768/390/320 × both layouts × context closed and open — zero serious, zero critical**.

### 12.2 Regression floor, and the six `switchboard-r4b` failures

`switchboard-r3a` / `-r6a` / `-r6b` are fully green (64/64) against the extracted
state owner — that suite is where the canonical modality, isolation, remount
stress, overflow and axe floors live.

The larger run (`-r3b`, `-r4b`, `-r5b`, `-responsive-parity`) ended 210 passed /
6 failed, all six inside `switchboard-r4b.spec.ts`. They were isolated precisely
rather than absorbed:

- A **pristine `git worktree` at HEAD** (`feb320d8`, none of this execution's
  changes) was created and `switchboard-r4b.spec.ts` was run inside it on its own
  port. Result: **15 passed, 5 failed** — exactly these five, on the untouched
  baseline:
  - `file select shows a chip and stages; remove clears; replace swaps`
  - `a locally-invalid file type surfaces an honest rejection`
  - `attachment-only send is allowed once staged`
  - `committed attachment Open calls the authorized route …`
  - `attachment Open 403 and 404 collapse to one indistinguishable failure`

  They are **PRE-EXISTING** and untouched by this work (all five hinge on
  `locator.setInputFiles` against the composer's hidden file input, which times
  out on this machine's Playwright/Chromium).
- The sixth, `disconnect after dispatch is ambiguous, not sent or failed`, is
  **NOT** reproducible: it passes on the working tree when run on its own
  (13.7s). It failed only in the batch where three Playwright processes shared
  one dev server — a contention flake in a deliberately timing-sensitive test.
- `switchboard-r4b.spec.ts` was then re-run **whole, alone, on the working tree**:
  **15 passed, 5 failed** — byte-for-byte the same five as the pristine baseline,
  with the sixth passing. Working tree and baseline agree exactly, so this suite
  shows **no regression** from this execution.

No assertion was weakened and no test was skipped to reach this result. The
throwaway baseline worktree was removed afterwards; it never shared state with
the owner's tree.

### 12.3 State catalog evidence

`channel-hub-alt-layouts-evidence.spec.ts` (189 frames) captures, for both
alternatives: the 18-state catalog at desktop/tablet/phone, four load-bearing
states at all seven targets, all three context surfaces, the summoned drawer,
the navigator sheet, the room-map dialog and the room-tab browse, plus canonical
before/after frames at 1440/768/390.

**Board 10 / discrepancy D-3.** The recon recorded that the shared offline
fixture proves the status only and carries no cached wall rows — which is exactly
the case that cannot show whether a layout keeps its community visible while
disconnected. A synthetic scene, `CHX-OFFLINE-WITH-CACHED-ROWS`, is composed
**inside the fixture-only harness** (a populated wall + stage with the offline
network state) so both alternatives can be reviewed in that state. No shared
fixture catalogue, no canonical contract and no envelope shape was changed, and
the scene never reaches the production bundle.

---

## 13. Production bundle isolation

`npm run build` output was searched directly:

| Marker | Result |
| --- | --- |
| `ChannelHubLayoutsHarnessApp`, `chxh-`, `layoutsHarness`, `chx-harness-root` | absent |
| `FIXTURE_ONLY`, `harnessScenes`, `buildHarnessScenes`, `__DS_R5_HARNESS_PRESENTATION__` | absent |
| `not_registered` (the fixture's invalid-id option) | absent |
| the three registered roots and their three semantic ids | present, as intended |

The harness page is not a Vite build input (the default single input is
`index.html`), it is referenced by nothing in `src/main.jsx`, and the contract
test asserts both.

---

## 14. Creator V2 future integration seam (NOT implemented)

The narrow frontend API Creator V2 will use:

```js
import ChannelHubPresentationHost from ".../channel-hub/presentation/ChannelHubPresentationHost.jsx";
import { CHANNEL_HUB_LAYOUT } from ".../channel-hub/presentation/channelHubLayoutRegistry.js";

<ChannelHubPresentationHost layoutId={<resolved semantic id>} {...existingProps} />
```

Contract for that future caller:

1. `layoutId` is a **semantic id string** from `CHANNEL_HUB_LAYOUT`, already
   resolved by an authority. The host validates it against the static allowlist
   and never trusts it as a path or a class name.
2. Absent → canonical. Unknown → the typed unavailable surface, never a silent
   fallback.
3. The registry entry also carries `label`, `purpose` and `launcherKey`, which
   are the only things a selection UI needs from the frontend.
4. `Verse.jsx` must stamp the entry's `launcherKey` as
   `data-channel-hub-layout` on `.verse-surface` so the global Command launcher
   anchors correctly (§15, P-4).

Not implemented here, by instruction: the authority itself, any persistence,
Config Core, binding policy, Design Studio selection, or a selection UI.

---

## 15. Blueprint pressure points

| # | Handling |
| --- | --- |
| P-1 | No Shape Contract was constructed or modified. Layout selection is a frontend prop only. |
| P-2 | No frozen hash touched; no contract registry edited. |
| P-3 | **Landed.** `SwitchboardContextPane` takes a semantic `placement`; both alternatives always supply it and read no computed style. The `ResizeObserver` inference is retained only as the canonical arrangement's bounded fallback. |
| P-4 | **Landed as a bounded seam, with one honest deviation from the blueprint's wording.** The blueprint proposed the layout root publish geometry variables the launcher stylesheet consumes. That is not achievable: the launcher is `position: fixed` and a **sibling** of the layout root, so it can never inherit a custom property the root publishes. Instead the layout's identity travels as one bounded attribute (`data-channel-hub-layout`) stamped on `.verse-surface`, the launcher stylesheet stays the single owner of puck geometry, and each layout reserves the slot in its own chrome via `--chx-launcher-gutter`. JS and CSS agree by contract. Launcher behaviour, ownership, eligibility and access logic are untouched, and production stamps the canonical key so no live Verse moves. |
| P-5 | **Landed.** Isolated roots (`.chx-rail`, `.chx-map`), no legacy layout ancestry, and a runtime leak test in both directions. |
| P-6 | **Landed.** Stage identity comes from the shared model (wall page → independent `stageIdentity`), never from a navigator; both navigators expose the paginated-wall affordance. |
| P-7 | **Landed.** One `CONTEXT_EXIT_MS = 240` owner for all three layouts, asserted by contract and exercised in the browser. |
| P-8 | Untouched: Design Studio Apply still reconciles through the existing Config Core invalidation path; the alternatives consume the resulting projection through the same `designStyle` prop. |
| P-9 | **Landed.** 640 @200% is certified separately and follows tablet architecture in both layouts, in JS (`bandForWidth(640) === B5`, `isPhoneBand === false`) and in CSS. |

---

## 16. Fixed / partially fixed / deferred / pre-existing

**Fixed during this execution** (defects found by the browser floors, in code
written here):

1. `.chx button` reset outranked the layouts' own width rules and overflowed the
   rail by 4px — the reset is now specificity-free (`:where()`), which still beats
   the Verse runtime's `button { width: fit-content }` leak.
2. The room-map and context dialogs were centred with `left: 50% + translateX(-50%)`,
   which left phantom scrollable overflow and shifted the whole composition
   sideways as soon as focus entered. Now centred with auto margins; a regression
   test asserts the shell is never scrollable while a surface is summoned.
3. `useModalSurface` restored focus before reverting inertness, so focus landed on
   `<body>`. One ordered effect now releases isolation first.
4. The layout roots did not set their own `box-sizing`, so padded full-width
   elements overflowed on a page without a global reset.
5. Sub-44px coarse-pointer targets (map chips, the mark-read control) and a
   clipped focus ring on the full-bleed message scroller.
6. A chip carried a second interactive control at a sub-floor size; it is now
   inert signage inside the chip, with the count still in the accessible name and
   mark-read still available at every other density.
7. `align-items: flex-end` on Community map's ground header inherited
   `flex-direction: column` from the shared identity base and right-aligned the
   whole Verse display.
8. A long channel name escaped Stage rail's Floor digest card; the overflow probe
   now runs the long-names scene as well as the dense one, at every band.
9. **A dead control.** Both alternatives originally rendered a self-profile
   button that emitted `OPEN_PROFILE` with no `subaccountId` — which the owner
   map correctly refuses, so the button did nothing. Opening a profile needs a
   real subaccount identity and a layout has no authority to resolve one, so the
   entry became a control DESCRIPTOR (`selfProfileControl`): production passes
   `null` and the entry is honestly **absent**; the harness supplies a fixture
   descriptor so the region stays reviewable and certified. This is the recipe's
   own `permission_hidden → absent, never disabled` rule applied to a control
   this execution had introduced.

**Deferred (out of scope, by instruction):** Creator V2 authority, persistence,
Shape Contract successor, Design Studio layout selection, binding/rollout.

**Follow-ups worth an owner decision (not blocking):**

- The blueprint's "Jump to channel ⌘K" is implemented as a plain filter field in
  the rail, not a keyboard-shortcut palette; no global shortcut was registered.
- Community map's "← The Floor" is two controls deep at the widest bands while the
  context workbench is open (back to the map, then the Floor). That is what the
  approved artifact specifies, but it is the one place the "always one control"
  claim in the blueprint's §5.1 does not hold literally.
- The summoned navigator / room-map surfaces unmount immediately on close rather
  than running a 240ms exit; focus return is therefore immediate. Correct, but it
  is a deliberate simplification of the blueprint's §7 wording.

**Pre-existing, untouched:** the repository's existing lint warnings and the 23
`no-undef` errors in config files; the recon report's D-1 Shape Contract index
drift.

---

## 17. Explicit no-change statement

No change was made to, and none was needed in:

- backend routes, handlers, services, models, tests or policies;
- database schema, migrations, grants, RLS, RPCs or production data;
- Shape Contracts, frozen hashes, contract registries or binding policy;
- Config Core persistence or presentation history;
- Design Studio controls, previews, Apply payloads, presets or persistence;
- Creator / Creator V2 selection UI or storage;
- Verse bindings, rotations, sealing or activation;
- message, profile, Resource Core, moderation, membership, permission or Command
  semantics.

No second Channel Hub runtime, controller, transport or cache exists. No
localStorage, sessionStorage, cookie or query-string layout authority was
introduced. No request-controlled dynamic import exists.

---

## 18. Authorization statement

No commit, no push, no deploy, no migration, no production data mutation and no
Verse binding operation was performed. HEAD is unchanged at `feb320d8`. All work
is present in the working tree for owner review.
