# Showcase alternative layouts — deep production recon

Execution key: `showcase_alternative_layouts_deep_recon_v1`  
Date: 2026-08-16  
Recipe: `gallery_showcase.showcase_wall/1`  
Branch: `main`  
Baseline HEAD: `4b5fd41cbabd3bfeb22efb56bf6bacdb04c17231`  
Evidence: [showcase-alternative-layouts-recon-evidence](./showcase-alternative-layouts-recon-evidence/README.md)

## 1. Verdict

**RECON_COMPLETE — CLEAR_FOR_CLAUDE_DESIGN**

The current Showcase is logically safe to design around. One server-owned
recipe runtime, one Work/Resource/discussion authority, one shell-owned Command
launcher, one frozen 13-coordinate appearance envelope, and one generic future
layout-selection seam are all identifiable and separable. No
`BLOCKS_LAYOUT_DESIGN` finding remains.

Design may begin for exactly two structurally distinct alternatives. The later
implementation must first preserve one runtime above layout resolution and
should close the bounded focus/dialog/capability defects in §18; none changes
the semantic inputs Claude Design needs.

This pass changed no production frontend/backend source, contract, Creator,
registry, runtime flag, database, or live Verse. It added only this report and
the recon-only durable evidence/probe directory.

## 2. Baseline, worktree, and authority

At entry the branch was `main`, HEAD was
`4b5fd41cbabd3bfeb22efb56bf6bacdb04c17231`, and the only dirty path was the
owner's modified `docs/parking3.md`. It was preserved. This report/evidence
directory is the only new work owned by this execution.

Authority order used:

1. server writers, persistence, privacy, Resource Core, comments, and active
   recipe-instance rules;
2. current executable Showcase source and measured render;
3. frozen Shape Contract/token projection;
4. accepted reports;
5. historical prose and screenshots.

No shared database or production API was queried. The browser used a real
compiled manifest and production components with deterministic route fixtures.

## 3. Sources consumed

### Governing sources

- `AGENTS.md`
- `docs/parking3.md`
- `docs/variant-layer-docs/variantContext.md`
- `docs/blueprint.md`
- `docs/variant-layer/DECISIONS.md`, especially D-035
- current repository status, imports, styles, tests, and build configuration

### Showcase reports and current corrections

- `docs/reports/self-verse-variant-layer/showcase/showcase-logical-authority-closure-report.md`
- `docs/reports/self-verse-variant-layer/showcase/showcase-design-studio-integration-freeze-report.md`
- `docs/reports/showcase-design-studio-command-authority-fix-2026-08-13.md`
- `docs/reports/showcase-design-studio-default-binding-activation-2026-08-13.md`

There is no separate current Showcase “polish report” or “frontend
stabilization report” under the expected report hierarchy. The authoritative
polish record is the current R1–R4/Phase 5/6 browser source plus the integration
freeze report's regression ledger. This is an audit-pointer mismatch, not a
missing product implementation.

### Layout-family precedent

- `docs/reports/self-verse-variant-layer/layouts/channel-hub-canonical-layout-recon-2026-08-14.md`
- `docs/reports/self-verse-variant-layer/layouts/channel-hub-alternative-layouts-frontend-implementation-report.md`
- `docs/reports/self-verse-variant-layer/layouts/channel-hub-creator-layout-selection-real-verse-activation-report.md`
- `docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-deep-recon-report.md`
- `docs/reports/self-verse-variant-layer/layouts/reader-discussion-projection-blocker-closure-report.md`
- `docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-production-implementation-report.md`
- the associated Channel Hub/Reader catalogues, registries, roots, host,
  creation validators, recipe-state projection, Creator selectors, and tests

### Production frontend read

- shell/mount: `rora-frontend/src/Verse.jsx`, `verseNav.jsx`,
  `pages/ShowcasePublicPage.jsx`, `selfVerseCommandLauncher.css`
- host: `rora-frontend/src/blocks/features/showcaseWallBlock.jsx`
- runtime/model: `showcase/useShowcaseRuntime.js`,
  `showcase/showcaseRuntimeModel.js`, `showcase/showcaseWork.js`,
  `showcase/showcaseImage.js`, `showcase/showcasePresentationTokens.js`
- presentation units: `ShowcaseWorkPlate.jsx`, `ShowcaseWorkView.jsx`,
  `ShowcaseComposer.jsx`, `ShowcaseMaterialsShelf.jsx`, `ShowcaseAbout.jsx`,
  `ShowcaseDiscussion.jsx`, `showcaseMedia.js`
- all Showcase selectors/rules in `rora-frontend/src/verse-showcase.css` and
  relevant shell/launcher CSS
- `rora-frontend/src/pages/VerseCreatorFlow.jsx` and the current Channel
  Hub/Reader layout catalogues/registries

### Server and shared authorities read

- `backend-logic/verseArch/recipes/showcaseRuntimeService.js`
- `backend-logic/verseArch/recipes/showcaseRoutes.js`
- `backend-logic/verseArch/recipes/showcaseMetadata.js`
- Resource Core service/model and managed-image access paths reached by those
  files
- shared comments, moderation filtering, subaccount/profile projection, share,
  setup-task, view-count, recipe-instance, and recipe-state paths reached by
  Showcase
- `backend-logic/verseArch/recipeLayoutSelection.js`
- `backend-logic/verseArch/channelHub/layoutSelection.js`
- `backend-logic/verseArch/reader/layoutSelection.js`
- the create/migrate/project call sites in `verseService.js`

### Frozen Design Studio source read

- backend and byte-mirrored frontend Showcase `showcaseShapeContract.mjs`,
  `showcasePresetCatalog.mjs`, and `showcaseTokenProjection.mjs`
- production registry/default binding, command authority, control loaders,
  preview loaders, all 15 Showcase preview wrappers and composition preview
- Showcase contract, ingestion, default-binding, command, and browser
  certification tests

### Executable tests and fixture source read/run

- `showcase-polish.fixture.ts`
- Showcase owner polish R1–R4, Phase 5/6, and Design Studio certification specs
- the recon probe and its structured ledger in the evidence directory
- focused server/Design Studio/layout-seam tests listed in §21

## 4. Product and identity truth

### Product statement

A Showcase Verse is an owner-curated exhibition wall. A Work is a typed
`rora_posts` row whose `metadata.showcase.kind` is exactly `work`; its canonical
fields are title, Story/statement, medium, year, Series label, credits,
visibility, order hint, publication time, optional client/location/dimensions/
process note, Resource attachments, and one Resource-owned main image.

A Series is not an entity. It is a bounded string facet repeated on Works and
aggregated server-side into whole-Verse counts. There is no Series row, writer,
archive state, owner, or create/edit/delete route. “Create a series” means give
two or more Works the same Series name.

Studio Materials are Verse-scoped Resource Core rows: text, link, PDF, file, or
image. Resource Core owns storage, visibility, status, moderation, and fresh
access grants. Showcase only places safe metadata and asks Resource Core to open
the selected item.

### Identity domains

| Domain | Canonical owner | Current mapping |
|---|---|---|
| Official Verse identity | Verse/compiled payload | `identity.verseTitle`; shell and official name |
| Wall/display identity | Config Core `builder_config.showcase` compiled feature | `identity.title`/wall h1; falls back to official name |
| Artist identity | Verse owner's Verse-scoped subaccount | safe display name, optional avatar descriptor, bio <=400, up to five http(s) links |
| Ordinary member identity | each member's Verse subaccount | discussion author/reply identity only |
| Work authorship/credits | owner-only Work writer plus Work `credits` field | projected Work `artist` is the canonical wall Artist; explicit credits remain Work content |

The owner-only writer means projecting the wall Artist on every Work is a
deliberate curated-wall model, not row-author inference. Designs must not merge
official name, wall title, Artist profile, member identities, or Work credits.

### Authority matrix

| Capability | Owner/Artist | Active member | Anonymous public | Current truth |
|---|---:|---:|---:|---|
| View public Work | yes | yes | public Verse only | public route requires no session |
| View members Work | yes | yes | no | legacy `followers` and `members` normalize to member scope |
| View private Work | yes | no | no | hidden/missing/foreign share one 404 posture |
| Publish/edit/feature Work | yes | no | no | exact owner rederived server-side |
| Archive/restore/delete Work | no UI/route | no | no | capability does not exist |
| Create/edit/delete Series entity | no | no | no | Series is a Work facet |
| Add/manage Verse Materials | yes via Resource/Command path | no | no shelf | access remains Resource-owned |
| Attach visible Materials to a Work | yes in composer | no | no | maximum 50 ids; server revalidates |
| Read/post/reply discussion | yes | yes when Work-readable | no discussion projection | shared comment authority rechecks access |
| Moderate discussion from Showcase | no control/route | no | no | shared read filtering applies; no recipe-local moderation UI |
| Save/bookmark a Work | no | no | no | not a Showcase capability |
| Share wall/Work link | yes | yes | local copy action | sharing never grants access |
| Edit wall identity/profile | owner via existing Command/profile owners | no | no | not layout-owned |

Unavailable management controls are absent, not disabled. Public removes
Materials navigation and all discussion/management UI. Member removes owner
setup, create, edit, feature, and Resource-management controls while retaining
read/share/comment behavior.

## 5. Surface and semantic route topology

```text
Verse shell (one_region/full bleed)
  ├─ ShowcaseWallBlock
  │   ├─ Home Rail: Wall / Works / Series / Studio Materials / Artist
  │   ├─ Wall: identity → Featured → 2-row Works reel → Series reel
  │   ├─ Works: optional Series chips → Works reel
  │   ├─ Series: rack → selected Series detail → filtered Works reel
  │   ├─ Studio Materials: filters → Resource rows
  │   ├─ Artist/About: profile, biography, wall statement, aggregates
  │   ├─ Work detail: media + Story/plaque + attachments + discussion
  │   └─ create/edit Composer
  └─ SelfVerseCommandLauncher (shell sibling, exactly one)
```

Canonical URL coordinates:

- `sw=wall|works|series|materials|about`; Wall omits `sw`;
- `series=<slugified-key>`; absent/`all` omits it;
- `work=<positive integer>`;
- historical `section=sets`, `set`, and `focusPostId` are read once and
  canonicalized away;
- history entries carry `__showcaseSemanticV1`, preserving shell Back behavior.

There is no material URL coordinate, profile/member overlay coordinate, edit
coordinate, archived coordinate, or modal coordinate. Composer, setup expansion,
filters, toasts, note dialog, and draft fields are local presentation state.
Opening a Series changes to `sw=series&series=<key>`. Switching to Works does
not clear the Series coordinate, so Works remains filtered and shows the active
chip. Browser Back and reload retain semantic coordinates.

The true desktop Wall is not a conventional “two cards per row” grid. It is a
horizontal, two-row reel with two columns visible and column-sized snap
progression. Phone keeps two rows but shows one column at a time. Brief prose
calling it simply “two-per-row tiles” is stale shorthand.

## 6. Runtime, ownership, and extraction topology

```text
Verse/verseNav shell
  ├─ resolve slug, enter Verse, recipeState, Verse settings
  ├─ resolve Design Studio presentation + future recipeState.layoutKey
  └─ mount ShowcaseWallBlock and shell Command launcher

ShowcaseWallBlock (current monolith)
  ├─ useShowcaseRuntime({ verseId | publicSlug })
  │   ├─ URL/history/controller state
  │   ├─ runtime + Work pages + active Work + discussion
  │   ├─ mutation actions and local drafts
  │   └─ normalization through showcaseRuntimeModel
  ├─ Resource Core list/access client (currently host-local)
  ├─ presentation-token selection/application
  ├─ focus-return selectors, setup, toast, note dialog
  └─ canonical placement/render functions

Server
  ├─ resolve exact active recipe + active membership/subaccount
  ├─ list/project viewer-scoped Works and whole-wall summary
  ├─ owner-only typed Work/media mutation boundary
  ├─ Resource Core for images/attachments
  ├─ shared comments/moderation/subaccount identities
  └─ Design Studio runtime presentation
```

### What the future thin host must own once

The host above `resolveShowcaseLayout` must own exactly one instance of:

- `useShowcaseRuntime`, URL/history, active Work, discussion, viewed-id set,
  pagination, mutation actions, and normalized Work/Series shapes;
- Resource Core list, change event listener, fresh-access function, loading and
  scoped error;
- resolved Design Studio style and `data-design-bound` marker;
- Composer state/draft/idempotency, setup state, toast, note/dialog state;
- return-focus registry and the one scroll-transition contract;
- shell-owned Command intent bridge and launcher reserve metadata.

Then it should pass a stable grouped contract such as
`{server, semantic, presentation, actions, uiState}` plus reusable primitives to
one static root. A root must not call `useShowcaseRuntime`, Axios, Resource Core,
comments, Config Core, or profile services.

This separation is safe: presentation currently contains Resource fetching and
some authority-derived UI decisions, but both have clean existing service/hook
boundaries. No presentation-only computation is required by the server writer.

## 7. Request, query, timer, and refresh ledger

Measured raw requests come from the development StrictMode harness; source
distinguishes production semantic ownership. The full shell ledger on initial
member/owner entry has these endpoint identities:

1. slug resolve (observed twice from current shell entry paths);
2. Verse enter;
3. recipeState;
4. Verse settings;
5. Showcase runtime;
6. first Works page (`limit=24`);
7. Verse Resource list.

StrictMode replays the settings/runtime/works/resources effects in development.
The Showcase-only historical “2 requests” claim counts only runtime + works and
excludes shell and Resource ownership; it is not a whole-page request count.
Public entry is one Showcase `/wall` request and no Resource/discussion/shell
membership fetch.

| Operation | Client requests | Timer/polling | Refresh/invalidation |
|---|---|---|---|
| Initial Wall | auth: runtime + works + resources, plus shell calls above; public: one wall call | no product interval | Resource list listens for `rora:resource-changed` |
| Works destination | none unless changing/applying Series | none | same loaded page |
| Series rack | none | none | facets from runtime summary |
| Series detail/filter | one filtered Works GET | none | replaces page/cursor for Series |
| Studio Materials | none after initial list | none | manual retry or Resource event |
| Artist/About | none | none | identity already projected |
| Open loaded Work | one view POST + one discussion GET; public neither | none | view once per Work per component session |
| Open unloaded deep link | item GET, then view/discussion as eligible | none | late item result guarded by cancellation flag |
| Create/edit Work | optional media stage; mutation; full runtime+works refresh | no interval | create/edit locally updates then refreshes; saved Work opens |
| Feature | one mutation | none | local Work/summary update; stale conflict triggers full refresh |
| Archive/restore | N/A | N/A | no route/capability |
| Comment/reply | POST then one complete discussion GET | none | draft clears only after accept |
| Moderate | N/A in Showcase | none | shared filtering on reads only |
| Share Work | one POST for auth; zero for public | one 2600ms toast timeout after UI call | no refresh |
| Share wall | one POST for auth; zero for public | same toast timeout | current host calls full runtime+works refresh |
| Design Studio Apply | generic dry-run + one CAS Apply | no poll | overlay closes, focus restoration uses rAF, `location.reload()` once |

Browser timer instrumentation found only Vite's 30-second development socket
interval and a zero-delay style update. Showcase production source owns no
polling/presence/refresh interval. Local transient time exists for the toast
(2600 ms), Creator slug validation (400 ms, outside runtime), CSS motion, and
`requestAnimationFrame` focus/reload handoff.

### Server-side duplication and scale

- `getShowcaseRuntimeProjection` internally loads Artist, exact summary, a
  six-Work page, setup rows, and presentation; for owners it also probes up to
  100 Resources for setup truth.
- The client simultaneously requests the 24-Work page and Resource list, and
  shell recipeState separately resolves presentation. The runtime's Work page
  is not used as the client list. This is bounded duplication, not N+1.
- Work pages batch Artist and image descriptors. Discussions batch authors,
  memberships, blocks, and moderation. Images are granted only when their
  browser request passes the Work visibility gate.
- Global catalogue ordering is `featured → newest`; `displayOrder` sorts only
  the loaded page. A partially loaded multi-page wall cannot globally honor the
  owner's order hint.

## 8. Race, cache, draft, and failure ownership

- Main `load()` has no AbortController or generation check. A Verse target
  change can allow an old runtime/works response to win. Active-Work loading and
  discussion have late-result guards; initial runtime does not.
- No durable client cache exists. Known content does not have an explicit
  refreshing/stale state, and no online/offline listener changes Showcase UI.
- Composer draft and staged media are component-local. Retry keeps the same
  upload/create idempotency coordinate and draft; cancelling/unmounting discards
  staged media. There is no dirty-draft confirmation or durable draft restore.
- Resource link rows open their safe projected http(s) URL. Text rows open the
  local note dialog. File/PDF/image requests one fresh Resource access grant and
  then opens that URL.
- Works failure replaces the stage with a retry surface. Materials failure is
  scoped to Materials. There is no independently scoped Series or Artist
  failure because both are in the runtime projection.

## 9. Component and primitive reuse ledger

| Unit | Classification | Contract/state/action notes | Later rule |
|---|---|---|---|
| `ShowcaseWallBlock` | `ALTERNATIVE_ROOT_MAY_RECOMPOSE` host, currently monolithic | mounts runtime, Resources, DS, focus, overlays, all canonical placement | split thin host from canonical root; do not duplicate hook |
| `useShowcaseRuntime` | `RUNTIME_SHARED_UNCHANGED` + `FORBIDDEN_TO_DUPLICATE` | normalized server state, URL, pagination, Work/media/share/discussion actions | mount once above registry |
| `showcaseRuntimeModel` | `RUNTIME_SHARED_UNCHANGED` | canonical URL and Work/facet/draft mapping | reuse byte-for-byte |
| rail/navigation renderers | `CANONICAL_PLACEMENT_ONLY` | inline buttons emit `goSection`; preview data already loaded | extract semantic nav entries; alternatives may render standing/summoned forms once |
| Featured renderer | `REUSE_WITH_PLACEMENT_WRAPPER` | one resolved featured Work, open/share/edit actions | may change scale/placement; never invent lead |
| `ShowcaseWorkPlate` | `SEMANTIC_PRIMITIVE_REUSABLE` | one normalized Work, visibility tag, frame/media/title/Story excerpt | reuse or wrap; no data fetch |
| 2x2 Works/Series reels | `CANONICAL_PLACEMENT_ONLY` | inline order/snap implementation | alternatives may replace geometry while consuming same lists/facets |
| Series rack/detail | `ALTERNATIVE_ROOT_MAY_RECOMPOSE` | facet and filtered Works only | never imply entity CRUD |
| `ShowcaseMaterialsShelf`/rows | `SEMANTIC_PRIMITIVE_REUSABLE` | local filter only; emits open/add | host retains Resource resolution |
| `ShowcaseAbout` | `REUSE_WITH_PLACEMENT_WRAPPER` | Artist, wall identity, facts, share | profile content singular; placement may change |
| `ShowcaseWorkView` | `REUSE_WITH_PLACEMENT_WRAPPER` | media, Story, facts, attachments, action slots, discussion | preserve one Work h1 and exact URL/return target |
| `ShowcaseComposer` | `RUNTIME_SHARED_UNCHANGED` + `FORBIDDEN_TO_DUPLICATE` | local draft/file/staged media, validation, idempotency, create/edit | one instance; layout supplies a destination/container only |
| Resource picker/uploader | `SEMANTIC_PRIMITIVE_REUSABLE` inside Composer | one main image file + visible Resource checkboxes | do not build a layout-local uploader |
| `ShowcaseDiscussion` | `SEMANTIC_PRIMITIVE_REUSABLE` | shared threads/replies, local text/reply state, no authority lookup | one per active Work; server caps should drive write affordance |
| setup bubble/task rail | `REUSE_WITH_PLACEMENT_WRAPPER` | owner-only server-derived tasks; expansion/dismissal local | may move/collapse; task actions stay host-owned |
| caption/Now showing rail | `CANONICAL_PLACEMENT_ONLY` | active/featured Work + bounded counts | alternatives may relocate same status data |
| toast/note scrim | `CANONICAL_PLACEMENT_ONLY` | host-local transient UI | replace note with one shared accessible dialog contract |
| image/work formatting helpers | `SEMANTIC_PRIMITIVE_REUSABLE` | safe descriptor only; no URL invention | reuse unchanged |
| loading/empty/failure blocks | `REUSE_WITH_PLACEMENT_WRAPPER` | currently inline and inconsistent | extract scoped semantic primitives |
| Command launcher | `SHELL_OWNED` + `FORBIDDEN_TO_DUPLICATE` | fixed global control plane, z=220 | reserve space; never render another Command/Exit |
| historical `sets`, `set`, `focusPostId` | `LEGACY_COMPATIBILITY_ONLY` | inbound parser only | never emit from a new root |

The note dialog is not a reusable accessible primitive as shipped. There is no
Showcase member/profile overlay. Clicking a comment author does not open one.

## 10. CSS, typography, motion, and layer inventory

### Core visual tokens

| Role | Canonical value |
|---|---|
| shell/wall/panel/elevated | `#0B0B0D` / `#0D0D10` / `#111115` / `#17171C` |
| primary text | `#ECEBE6` |
| UI/nav/display/gallery/story/mono | Inter / IBM Plex Sans / Space Grotesk / Cormorant Garamond / Newsreader-Spectral / JetBrains Mono |
| rail width | `clamp(240px, 18.5vw, 320px)`; compact fixed 76 px |
| outer gutter | `clamp(18px, 3vw, 60px)`; vertical `clamp(26px,2.2vw,42px)` |
| canvas cap | 1720 px |
| radius family | primary 16 px, inner 14 px, pills/circles 999 px/50% |
| Work art | desktop `16/10`; phone `4/5`; Work detail follows intrinsic orientation |
| motion | 180 ms recipe transition; short 140 ms controls; `sw-enter`; setup bob 3.6 s |
| focus | 2 px recipe focus ring with 2–3 px offset |
| intended tap floor | `--sw-tap:44px`, but not universally applied |

The text ladder uses high-contrast primary, derived dim/faint, warm steel/slate,
and red dot/status roles. Shadows are deep gallery elevation, including
`0 20px 44px -22px rgba(0,0,0,.8)` on plates. Hairlines use low-alpha white.

Reduced motion removes stage entry, setup/confetti/spinner animations and the
listed control transitions. The measurement confirmed `animation-name:none`
and `transition-duration:0s` for sampled stage/nav elements.

### Scroll and z ownership

- `.sw` is `100dvh`; `.sw-scroll` is the only ordinary vertical recipe scroller.
- Works/Series reels and Material filter rows may own bounded horizontal scroll.
- Work Story can own a bounded internal prose scroll.
- rail and caption z=5; phone tabbar z=7; setup z=24; toast z=30; note z=40;
  shell launcher z=220; Command overlay is above it.
- The launcher is 48 px at top/right 74/16 (44 px at compact shell rules). New
  roots need an explicit top-right reserve rather than relying on title width.

## 11. Seven-target measured responsive blueprint

All targets had `document.scrollWidth == clientWidth`, no detected `.sw`
escape, and no serious/critical Axe violation across the measured destinations.
The owner-empty Wall produced one unique moderate `heading-order` issue at both
sampled desktop and phone widths: its Wall `h1` is followed directly by the
empty-state `h3` because the populated section `h2` headings are absent.

| Target | Navigation | Stage/gutter | Featured | Work plate/reel | Fixed/status |
|---|---|---|---|---|---|
| 1440x900 | full 266 px rail; nav cards 241x106, Artist 241x163 | 1174 px; 43.2 px sides | 1087x576 | 532x332; 2 visible columns x 2 rows, 24 gap | 48 px caption; no tabbar |
| 1280x800 | full 240 px rail; cards 215x89 | 1040 px; 38.4 px sides | 963x512 | 470x294; same reel | 48 px caption |
| 1024x768 | full 240 px rail (break has not fired) | 784 px; 30.72 px sides | 723x480 | 349x218; same reel | 48 px caption |
| 768x1024 | compact 76 px icon rail; targets 48–50 | 692 px; 23.04 px sides | 646x480 | 311x194; 2 visible columns | 48 px caption |
| 390x844 | rail absent; five 76x44 bottom targets | 390 px; 16 px sides; usable stage 783 high | 358x440 | 358x448; one visible column, 16 gap | 61 px bottom bar; caption hidden |
| 320x720 | rail absent; five 62x55 bottom targets | 320 px; 16 px sides; usable stage 648 high | 288x440 | 288x360; one visible column | 72 px bottom bar; caption hidden |
| 200% of 1440 | 720x450 CSS viewport; compact 76 px rail | 644 px; 21.6 px sides | 601x480 | 288x180; two visible columns | 48 px caption |

Topology breakpoints:

- above 980 px: full titled rail with metadata, integrated Artist identity, and
  Wall Tools island;
- 600–980 px: 76 px icon rail; labels/previews disappear; Artist becomes avatar;
  action island icons remain;
- below 600 px: rail and caption disappear; five bottom tabs replace them;
  New work/Share move to Wall compact actions;
- Work detail becomes one column at <=860 px;
- Composer becomes one column below the phone band;
- Featured is 480–680-ish on larger canvases and fixed 440 px minimum on phone;
- the two-row horizontal collection model survives all bands.

At 390, Wall action buttons are 34 px high, feature/edit/share controls measure
31 px, and Reply 24 px. Composer radio pills are 27 px and Advanced details 25
px. The named 44 px token is not a universal coarse-pointer floor. Alternative
specs must author 44x44 minimum operable boxes without expanding semantics.

## 12. State, destination, authority, and content-extreme matrix

| State/family | Shipped behavior | Design requirement |
|---|---|---|
| Initial loading | identity/chrome plus generic loading copy; no fake Works | place an honest region-level status |
| Refresh over content | no named refreshing/stale state | do not invent server freshness claims |
| Offline | no dedicated branch; known content remains unchanged | alternative may show host-derived online status only if host owns it for all roots |
| Fatal runtime/Works failure | stage-level “Could not load this wall” + retry | keep shell/escape available |
| Materials failure | scoped error + retry on Materials | keep other destinations intact |
| Series/Artist scoped failure | not independently representable | do not design fake retry APIs |
| Empty owner wall | identity, setup/empty copy, owner New work | retain truthful first action |
| Empty member/public | no owner setup/create promise | retain read-only empty truth |
| Featured absent | owner “choose a work”; nonowner “No featured work” | preserve zero-or-one server truth |
| Multiple featured input | server invariant is zero-or-one; fixture may test overflow defensively | never design multi-lead authoring |
| Dense Works | cursor pages of 24; horizontal reel; Load more | alternatives may use a true catalogue but must retain cursor/action |
| No/many Series | empty guidance or whole-summary facets | Series remains facet; all labels/counts reachable |
| No/dense Materials | scoped empty/filter rows, Resource visibility tags | public has no shelf; grants still on open |
| Long title/story/details | titles wrap/clamp; card Story excerpt; Work Story complete in bounded panel | no truncation of durable detail view |
| portrait/landscape/square/missing media | descriptor orientation; calm tombstone when unavailable | never derive or expose raw URL |
| Discussion empty/populated/replies | one Work-bound block; reply focuses composer | preserve thread/reply and draft |
| Discussion failure | draft retained; alert copy; existing thread state bounded | keep failure scoped |
| Moderated/removed media | image descriptor becomes unavailable | calm non-disclosing state |
| Moderated comments | shared service filters before projection | no layout-local filtering or tombstone invention |
| Upload pending/failure/retry | Composer busy/error; draft and idempotency retained | reuse one Composer |
| Edit stale conflict | typed `SHOWCASE_STALE_WRITE`; draft remains | preserve message and refetch path |
| Archived/restoration | unsupported | do not design it |
| Saved/bookmarked | unsupported | do not design it |
| Series create/edit page | unsupported | Series name stays in Work composer |
| Profile overlay | unsupported | Artist/About page is the profile surface |
| Denied/foreign/missing Work | indistinguishable unavailable/404 surface | do not reveal existence |
| Setup partial/complete/dismissed | owner-only; completion server-derived; expansion/dismissal local; fully complete absent | may move, not duplicate; dismissal currently session-local |

Evidence includes long Work title/Story, no Story, portrait/landscape/square and
unavailable media, private/member/public visibility, owner/member/public,
empty, setup, note dialog, discussion populated/failure, create/edit Composer,
loading, fatal and Materials failures, and the absence of a dedicated offline
surface. No production-only archived/moderation action state exists to render.

## 13. Navigation, focus, keyboard, and interaction truth

- Spine/tab navigation exposes `aria-current=page`; Series/Works reels are
  keyboard-focusable horizontal groups and every card remains a real button.
- Tab sequence starts with the five rail destinations, two Wall Tools, Featured,
  its actions, Works reel/cards, Series reel/cards, then the shell launcher.
- Clicking a destination leaves focus on the invoking nav button. There is no
  explicit page-heading/main focus handoff.
- Opening a Work from keyboard leaves focus on `body`; explicit Back restores
  the exact Work plate. Browser Back restores semantic history but is not
  explicitly focus-restored by the recipe.
- Composer create auto-focuses Title. Cancel restores only when an invoker
  selector was supplied; several command/setup paths call `openCompose(null)`
  without one.
- Setup Escape closes and returns to its bubble.
- Text note declares `role=dialog aria-modal=true` but initial focus remains on
  the Resource trigger, Tab reaches background controls, Escape does nothing,
  and Close does not restore the trigger. This is a reproducible accessibility
  defect.
- No interactive element nests another in current canonical tests. Hover is
  polish only; core opens/actions are click/keyboard reachable.
- Focus rings are explicit, but several compact controls are below 44 px.

The R2 test titled “navigation moves focus to the new page” only asserts Work
Back focus, not destination focus. Its name/prose overstates coverage.

## 14. Frozen Design Studio appearance contract

Verified exact identity:

- archetype/recipe/version: `gallery_showcase/showcase_wall/1`;
- schema/capability: `1.3.0` / `1.1.0`;
- status: frozen;
- active hash:
  `sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936`;
- presentation class: `all_frames`, covering all seven target frames;
- default binding: future active, non-predefined, non-synthetic v1 instances,
  lifecycle `testing`; exact older bindings remain exact;
- only `color.solid.v1` (`#RRGGBB`) and
  `typography.family.v1` controls are needed.

### Exact mutable ledger

| Surface.coordinate | Kind/control | Mandatory CSS token | Placement and contrast |
|---|---|---|---|
| `showcase_shell.interfaceFontFamily` | font / typography | `--swz-interface-font` | general UI; moved value also emits nav alias |
| `home_rail.railBackground` | hex6 / solid color | `--swz-rail-bg` | standing rail; moved value derives rail/compact ladder |
| `home_rail.railTitleFontFamily` | font | `--swz-rail-title-font` | “Home Rail” only |
| `rail_sections.sectionBackground` | hex6 | `--swz-section-bg` | destination cards; moved value derives selected/compact/Artist roles |
| `rail_sections.sectionTitleFontFamily` | font | `--swz-section-title-font` | destination names; moved value emits compact alias |
| `rail_sections.sectionTitleColor` | hex6 | `--swz-section-title-color` | >=4.5:1 against section background |
| `wall_canvas.wallBackground` | hex6 | `--swz-wall-bg` | all destination canvas; moved value derives wall ladder |
| `verse_identity.verseTitleFontFamily` | font | `--swz-verse-title-font` | official Wall identity role |
| `verse_identity.verseTitleColor` | hex6 | `--swz-verse-title-color` | >=4.5:1 against wall |
| `works_heading.worksTitleFontFamily` | font | `--swz-works-title-font` | Works collection; moved value emits destination alias |
| `works_heading.worksTitleColor` | hex6 | `--swz-works-title-color` | >=4.5:1 against wall; moved alias for destination |
| `featuring_heading.featuringTitleFontFamily` | font | `--swz-featuring-title-font` | Featuring only |
| `featuring_heading.featuringTitleColor` | hex6 | `--swz-featuring-title-color` | >=4.5:1 against wall |

Approved font vocabulary: Archivo, Cormorant Garamond, IBM Plex Sans, Inter,
Montserrat, Newsreader, Space Grotesk, Spectral; the UI coordinate uses the
sans-oriented five-key subset.

The eight frozen presets are Nocturne Gallery, White Cube, Vermilion Salon,
Cobalt Room, Paper Archive, Moss Atelier, Ink Monochrome, and Lilac Exhibition.
Every preset explicitly sets all 13 coordinates. Evidence captures canonical
base plus all eight at desktop and phone and a representative arbitrary
hex/font custom draft.

### Protected/derived behavior

The other eight surfaces—Work plate, Work detail/Story, Series, Artist, Studio
Materials, Composer, Work discussion, and composition—have zero mutable
coordinates. Media pixels, spacing, layout, motion, focus, story/mono roles,
Resources, comments, identity content, and lifecycle are protected.

Derived text ladders repair toward black/white with 4.5:1 normal and 7:1
primary ink floors. Polarity changes at luminance 0.18. Gradient input is not
allowed. Unbound returns `null` and no marker/tokens. Bound-clean emits the 13
mandatory tokens; derived aliases emit only when their governing base moved.
Malformed or unsafe partial projection is dropped atomically.

All 15 surface previews and one composition preview have literal static
loaders. The state registry lists default, selected, featured, populated,
empty, longTitle, owner, member, public, loading, stale, offline, error, denied,
discussionEmpty, and discussionPopulated. The generic specimen materially
varies far fewer states; this is preview-coverage drift, not runtime state
authority.

The frozen structure calls `series` an entity with a parent/child relationship,
while production implements a Work facet. Treat that entry as declarative
grouping compatibility, never as evidence of Series CRUD. Changing the frozen
hash is outside this phase.

## 15. Locked architecture versus layout freedom

### Locked across all three roots

- one `gallery_showcase.showcase_wall/1` recipe and one runtime instance;
- the exact URL/history coordinates and legacy inbound aliases;
- viewer visibility, owner-only publication, shared comment authority, 404
  posture, rate limits, idempotency, CAS, and zero-or-one Featured invariant;
- normalized Work, Series-facet, Resource, Artist, and Comment shapes;
- all writer/service endpoints, Resource grants, image descriptors, validation
  limits, share semantics, setup truth, and view recording;
- one Composer/draft and one active Work discussion;
- all 15 frozen DS surfaces, same 13 mutable coordinates/preset meaning and
  automatic Apply reload;
- one shell launcher and a reachable exit/control plane;
- one main semantic content region, clear scroll ownership, URL truth, focus
  containment/restoration, reduced motion, reflow, and 44 px touch floor.

### Free to recompose

- standing rail versus compact/summoned navigation, with every destination
  present and Artist identity still reachable;
- Featured dominance versus catalogue dominance, using the same featured Work;
- Works as reel, grid, list, or catalogue, while preserving order/cursor/action
  semantics;
- Series as horizontal rack, index, filter rail, or secondary room, still a
  facet;
- Artist/About and Materials preview placement, provided full destinations and
  Resource grants remain;
- setup placement/collapse and status/now-showing placement;
- card aspect and metadata hierarchy without cropping or hiding durable Work
  truth;
- Work-detail media/Story proportions and transition, while preserving one
  `work` coordinate, one detail instance, exact Back target, and discussion;
- different breakpoint/navigation models at all seven targets;
- visibility of lower-priority surfaces through labeled sheet/tab/drawer/room,
  never silent removal.

## 16. Alternative-layout design pressure

Current pressure points:

- The full rail consumes 240 px even at 1024, leaving a 723 px canvas; the
  compact transformation does not begin until <=980.
- Featured, Works, and Series repeat art horizontally; the first viewport is
  highly exhibition-forward but catalogue orientation and Materials discovery
  are weak.
- The Artist is strong in rail/About but absent as persistent context while a
  Work is open.
- Work aspect ratios vary dramatically, while the canonical reel enforces one
  plate rhythm and phone turns each record into a tall stop.
- Materials and discussion are semantically valuable but sit far below art.
- The standing caption is useful context on desktop but disappears entirely on
  phone.
- Onboarding floats over the stage and increases top padding; alternative roots
  can integrate it more deliberately.
- Long Story, dense metadata, attachments, and discussion make Work detail much
  taller than its initial media/plaque composition.

Highest-value extractions: semantic nav model; Work collection primitive
separate from reel; Featured wrapper; Series index wrapper; shared destination
header; Artist context card; setup/status placement; accessible dialog; and a
stable Work-detail shell around the existing view/controller.

## 17. Four candidate layout theses for Claude Design

These are opportunity prompts, not selected designs or proposed identifiers.

### Thesis A — exhibition promenade

- first viewport: one cinematic Featured work with a narrow exhibition index;
- navigation: slim persistent rail on wide screens, summoned labeled sheet on
  compact screens;
- Featured/Works: Featured is the stage; Works becomes a continuous promenade
  or strip below/alongside it;
- Artist: compact signed curatorial context persists beside the stage;
- Work detail: stage replacement that retains nearby next/previous catalogue
  context and exact Back semantics;
- compact model: one art promise, bottom/sheet destination switcher, no squeezed
  desktop rail.

### Thesis B — catalogue cabinet

- first viewport: identity, filters/facets, dense Works catalogue, and one
  restrained lead record;
- navigation: persistent catalogue index with Works/Series/Materials as strong
  peers;
- Featured/Works: Featured is a marked catalogue record or bounded lead band,
  not the whole canvas;
- Artist: provenance/header card anchors the catalogue;
- Work detail: split inspection record—media and structured Story/plaque—with
  discussion below;
- compact model: filter sheet + one-column records with stable status and large
  targets.

### Thesis C — studio visit

- first viewport: Artist, wall statement, current Featured work, and a visible
  Studio Materials signal;
- navigation: context-led top/side index that reads like rooms in a studio;
- Featured/Works: Featured is evidence of practice; Works and Series follow as
  bodies of work rather than one reel;
- Artist: persistent primary context, while official/wall identity remains
  distinct;
- Work detail: media opens into a studio record with Story, process, materials,
  then discussion;
- compact model: stacked visit itinerary with a summoned destination sheet.

### Thesis D — series salon

- first viewport: Series bodies and a current Featured work share hierarchy;
- navigation: Series-forward spatial/rack index plus universal destinations;
- Featured/Works: Works are encountered through Series clusters with an honest
  All Works route; ungrouped Works remain visible;
- Artist: salon host card remains reachable/persistent but does not replace
  Verse identity;
- Work detail: opens from its Series context and returns to the exact invoking
  Work/Series position;
- compact model: series cards become a vertical index; active Series and
  destination controls remain explicit.

Blur-test requirement: canonical is “standing home rail + central Featured +
two-row reels”; each alternative must differ from that and from the other on
first-viewport hierarchy, navigation topology, browse/detail transition, and
compact model—not only colors, radii, or card size.

## 18. Findings and resolution ledger

| ID | Classification | Severity | Source owner | Finding | Resolution phase |
|---|---|---:|---|---|---|
| SLR-01 | `BLOCKS_IMPLEMENTATION_LATER` | P1 | Showcase frontend host | runtime, Resources, overlays, permissions, and canonical placement are still in one 1154-line host | extract one thin host before adding roots; prove canonical parity |
| SLR-02 | `BLOCKS_IMPLEMENTATION_LATER` | P1 a11y | Showcase host/dialog | text-note modal lacks initial focus, trap, Escape, and restoration | replace with shared accessible dialog during host extraction |
| SLR-03 | `BLOCKS_IMPLEMENTATION_LATER` | P1 a11y | Showcase navigation | Work open leaves focus on body; destination change leaves focus on nav; browser Back focus is not recovered | implement one layout-aware focus-recovery contract |
| SLR-04 | `BLOCKS_IMPLEMENTATION_LATER` | P1 authority UX | host + discussion projection | host derives `canDiscuss` from non-public + subaccount instead of the returned discussion capability | carry server `canComment/canReply` through state; server already prevents escalation |
| SLR-05 | `BLOCKS_IMPLEMENTATION_LATER` | P1 correctness | public share hook | public Work share copies `origin + pathname`, dropping `?work=` | preserve canonical URL/search for public Work share |
| SLR-06 | `BLOCKS_IMPLEMENTATION_LATER` | P2 race | runtime hook | initial load lacks abort/generation guard; late target response can win | add request generation/AbortController above roots |
| SLR-07 | `SAFE_TO_DESIGN_AROUND` | P2 performance | server runtime + shell | duplicate runtime Work/Resource/presentation reads are bounded but unnecessary | consolidate after parity; never multiply per root |
| SLR-08 | `SAFE_TO_DESIGN_AROUND` | P2 | Work query/order | `displayOrder` is page-local while server pagination is newest-first | design honest ordering; global order needs separate durable product work |
| SLR-09 | `SAFE_TO_DESIGN_AROUND` | P2 | runtime state model | no explicit refreshing/stale/offline states; Artist/Series cannot fail independently | do not invent state authority; a future shared host may add truthful online state |
| SLR-10 | `CANONICAL_POLISH_ONLY` | P2 a11y | Showcase CSS | multiple actionable controls are below 44 px despite `--sw-tap` | every new root must meet floor; canonical can be corrected in implementation |
| SLR-11 | `CANONICAL_POLISH_ONLY` | P2 | setup UI | dismissal is session-local; fully complete hides | placement may change, persistence is separate product behavior |
| SLR-12 | `STALE_TEST_OR_DOC` | P2 | historical reports/tests | “2 initial requests” excludes shell/Resources; R2 focus title overstates assertion; “two-per-row” hides the reel topology | use this ledger/current source; rebase prose later |
| SLR-13 | `STALE_TEST_OR_DOC` | P2 | Shape Contract structure | frozen contract calls Series an entity while runtime has only a Work facet | Claude/Opus must follow runtime truth; consider successor only under separate authority |
| SLR-14 | `STALE_TEST_OR_DOC` | P2 | DS preview catalogue | many advertised states produce no materially distinct specimen | expand preview evidence in later DS work without changing current hash |
| SLR-15 | `DEFERRED_PRODUCT_DECISION` | P2 | Showcase authority | no delegated curator exists; owner-only is exact current fallback | do not add in layouts; decide in participation/capability work |
| SLR-16 | `DEFERRED_PRODUCT_DECISION` | P2 | Resource/image platform | no resized rendition pipeline; protected legacy media may tombstone | preserve descriptor gate; decide when Resource Core supports renditions |
| SLR-17 | `DEFERRED_PRODUCT_DECISION` | P2 | Showcase lifecycle | archive/restore/delete, save, Series CRUD, comment moderation controls do not exist | exclude from layouts unless separately authorized product work adds them |
| SLR-18 | `SAFE_TO_DESIGN_AROUND` | P3 | semantic URL model | Series key persists when moving between Series and Works | make active filter visible; do not silently clear without product decision |
| SLR-19 | `CANONICAL_POLISH_ONLY` | P3 | host/launcher geometry | long wall identity relies on width/position rather than an explicit launcher gutter | specify reserve at every breakpoint |
| SLR-20 | `CANONICAL_POLISH_ONLY` | P2 a11y | empty Wall semantics | owner-empty Wall skips from `h1` to empty-state `h3`; Axe reports moderate `heading-order` at desktop and phone samples | preserve a logical heading level in every new root; correct canonical during implementation |

There are no `BLOCKS_LAYOUT_DESIGN` findings. SLR-01 through SLR-06 are a
later implementation gate, not a design-information gap.

## 19. Creator and runtime selection handoff

Current shipped precedent is recipe-separated server authority composed through
one generic seam:

- create request field: `builder_config.recipeLayout` (frontend payload key
  `recipeLayout`);
- Channel Hub durable path:
  `verse_recipe_instances.runtime_flags.channelHub.layoutId`;
- Reader durable path: `runtime_flags.reader.layoutId`;
- atomic writer: existing `create_verse_with_recipe_instance` transaction;
- read projection: `recipeState.layoutKey` through
  `projectRecipeStateLayout(instance)`;
- absent stored value resolves to that recipe's canonical layout;
- present unknown value projects a bounded `*.layout.unrecognized`, and the
  static frontend registry renders typed unavailable;
- malformed, unknown, wrong-recipe, and cross-recipe selections are rejected;
- Design Studio default `runtime_flags.designStudio` is merged beside the
  layout namespace in the same creation call;
- registries use literal static root imports; production never builds a module
  path from stored data.

The Creator UI is not yet a fully generic layout component: it has separate
Channel Hub and Reader catalogue/state/selector/review branches. Showcase later
requires a third recipe catalogue dispatch, state and selector, plus one pure
server authority module added to the generic composer and the existing
create/migrate call sites. No schema/RPC migration is indicated.

Unconfirmed handoff metadata only:

- namespace: `runtime_flags.showcase.layoutId`;
- identifier shape: `showcase.layout.<slug>.v1`;
- canonical/alternative ids and user-facing names: Claude/owner decision;
- frontend diagnostic: a bounded Showcase-specific typed-unavailable code;
- absence: canonical; unknown: unavailable, never silent fallback.

Do not implement these identifiers in recon, Design Studio, or Creator until
the two layouts and canonical root contract are accepted.

## 20. Design handoff checklist

Claude Design can answer from this packet:

- what every region does and which current component/service owns it;
- the exact Work/Series/Material/Artist/Comment shapes and capabilities;
- the complete destination and URL graph;
- all seven responsive compositions and geometry;
- one-runtime extraction boundaries and forbidden duplicate owners;
- all frozen appearance coordinates and protected surfaces;
- current loading/empty/error/offline/denied and unsupported states;
- focus, keyboard, touch, launcher, scroll, and motion floors;
- which regions may move and what action contract travels with each;
- the later no-migration Creator/server seam.

Claude must return exactly two alternatives plus canonical as the third option,
all seven targets, state boards, component-placement maps, focus/scroll/history
rules, and exact consumption of the same 13-coordinate appearance envelope.

## 21. Evidence and verification

Durable entry point:
[evidence README](./showcase-alternative-layouts-recon-evidence/README.md).

Key artifacts:

- `generated/measurements.json` — structured geometry/request/timer/focus/a11y/
  authority/Studio ledger;
- `{1440,1280,1024,768,390,320,zoom-200}-{wall,works,series,materials,artist,series-detail,work-detail-populated-discussion,composer-create}-{viewport,fullpage}.png`;
- owner/member/public, empty, setup, loading, failure, dialog, offline-absence,
  long identity, edit Composer, and discussion state captures;
- `design-studio-{desktop-1440,phone-390}-*` base/eight-preset captures and
  representative custom appearance;
- recon source/config and retained Playwright traces.

Recon probe results:

- final discovery: 13 tests in one recon specification;
- final execution coverage: 13/13 passed across bounded serial/split
  invocations, including all seven owner targets, authority/public/empty,
  focus/dialog/timer/motion/request ownership, advertised-state inventory,
  Design Studio, additional supported/absent states, and initial/scoped/fatal
  failures;
- durable output: 154 PNG captures and one 78-record structured JSON ledger;
- every measured `.sw` destination: no document overflow, no detected escaping
  element, zero serious/critical Axe violations;
- owner-empty Wall: one unique moderate Axe `heading-order` finding, reproduced
  at desktop and phone widths and recorded as SLR-20;
- Studio desktop/phone preset scans: zero Axe violations in the harness root.

Focused repository verification:

- `showcaseCanonicalRuntimeContract.mjs`: 36/36 passed;
- `showcaseDiscussionContract.mjs`: 14/14 passed;
- `showcaseDesignStudioContract.mjs`: 11/11 passed;
- `showcaseDesignStudioIngestion.mjs`: 8/8 passed;
- `readerLayoutSelectionContract.mjs`: 35 passed, 0 failed;
- frontend `npm run build`: passed (`vite build`, 2,392 modules transformed);
- `git diff --check`: passed.

Harness deviations, both recon-only and fixed without weakening assertions:

1. opening a filtered Series then switching to Works correctly retained the
   Series coordinate, so the original probe looked for a Work outside that
   scope; it now opens a Work valid in both scopes;
2. phone Studio starts on its Preview tab even for the Presets section; the
   probe now explicitly alternates Presets/Preview while capturing each theme.
3. the initial-loading probe originally waited for network-idle, which by
   definition consumed the delayed state; its helper now waits only for the
   mounted Showcase root for that one assertion.

These exposed real semantic/responsive behavior and did not change product
source.

## 22. Migration, security, and authorization verdict

`NO_MIGRATION_REQUIRED` for recon or the later layout selector under the shipped
Channel Hub/Reader precedent. A future Showcase selection can use existing
`runtime_flags` JSONB and the existing atomic creation writer. This is a handoff
conclusion, not authorization to add it now.

Security/privacy impact: none. No writer, permission, visibility, media gate,
comment authority, rate limit, binding, or production data changed. The browser
fixtures contained invented art/profile/comment data and no real Resource URL,
signed URL, identity, or production id.

No migration or SQL ran; no live Verse was inspected/created/mutated; no
contract was changed/bound/sealed/rotated; no Config Core Apply targeted a real
Verse; no deploy, commit, push, reset, clean, stash, rebase, amend, or staging
operation occurred.

## 23. Final stop statement

**RECON_COMPLETE — CLEAR_FOR_CLAUDE_DESIGN**

The next authorized phase is Claude Design using this report, the current
repository, and the durable captures to produce two alternative-layout
blueprints and two standalone interactive HTML specifications. Do not begin
frontend implementation, Creator persistence, or Design Studio changes as part
of this recon.
