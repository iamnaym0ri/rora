# Reader alternative layouts — deep recon report

Recon date: 2026-08-14 (America/Los_Angeles)  
Recipe under review: `editorial_journal.reader/1`  
Canonical implementation under review: current `readerArchive` renderer at HEAD `daf31f4449266eb7ed5cc3948881d5cf2eb48f9a`

## 1. Executive verdict

**RED / READER_LOGIC_NOT_STABLE**

The Reader is otherwise coherent, fully renderable, and unusually well certified: its single runtime, navigation, authority, Resource Core flow, long-form reading, responsive behavior, accessibility, and exact 12-coordinate Design Studio successor are all traceable. The blocking exception is discussion enablement. `mergeReaderMetadata` accepts and persists `discussionEnabled`, but `projectReaderMetadata` omits it; all real list/item/discussion service paths then interpret the missing value as false or return `READER_DISCUSSION_NOT_FOUND`. The browser participation fixture injects the missing field, so its passing discussion UI proves presentation behavior but not production reachability (`backend-logic/verseArch/recipes/readerMetadata.js:50,169-170,313-329`; `backend-logic/verseArch/recipes/readerRuntimeService.js:827,948,1152`; [discussion proof](./reader-alternative-layouts-recon-evidence/discussion-projection-proof.json)).

That is a current logic/contract contradiction on a frozen semantic surface, not a polish issue. Designing alternatives now would ask Claude Design to place and prioritize a capability that the real server projection cannot expose. The next authorized step is the narrow blocker closure in §24, then rerun the named floors; only after that should the Claude Design handoff in §21 begin.

## 2. Baseline, HEAD, dirty-worktree ownership, and authorization statement

| Coordinate | Recon baseline |
|---|---|
| Branch | `main` |
| HEAD | `daf31f4449266eb7ed5cc3948881d5cf2eb48f9a` |
| Pre-existing dirty path | `M docs/parking3.md` — user-owned execution brief; not changed by this recon |
| Authorized writes | This report and `docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-recon-evidence/` only |
| Production mutation | None |
| Live/database mutation | None |

The baseline and final write boundary are recorded in [baseline.txt](./reader-alternative-layouts-recon-evidence/baseline.txt). Browser fixtures used synthetic typed Reader responses; the `.env`-loaded Design Studio certification initialized the shared Supabase client but its suite asserted zero-write dry-run/validation behavior and performed no live mutation (`backend-logic/tests/readerDesignStudioCertification.mjs`; [backend output](./reader-alternative-layouts-recon-evidence/backend-contract-tests.txt)).

## 3. Sources read and authority order

The conflict order used was: executable production source and exact frozen contract; active contract/browser tests; current closure reports and variant decisions; current browser measurements; historical/vault prose; screenshots as state evidence only. This follows `docs/parking3.md:145-157`.

### Exact instruction, architecture, and report sources read

- `AGENTS.md`; `docs/parking3.md`; `docs/variant-layer-docs/variantContext.md`; `docs/blueprint.md`; `docs/variant-layer/DECISIONS.md`.
- `Rora Vault/03 Primitives/Recipe Blueprint.md`; `Rora Vault/04 Global Primitives/Global Primitives Overview.md`; `Rora Vault/03 Verse System/Self-Verse/Recipe Library/Recipe Library Overview.md`.
- `docs/reports/self-verse-variant-layer/reader/reader-canonical-logic-runtime-closure-report.md`; `reader-design-studio-reconciliation-integration-certification-report.md`; `reader-final-polish-studio-contract-freeze-report.md`.
- `docs/reports/reader-work-file-upload-2026-08-07.md`; `reader-subaccount-profile-avatar-display-name-2026-08-07.md`; `reader-topic-rail-ui-fix-2026-08-07.md`; `reader-fleet-default-and-channel-hub-chat-avatar-2026-08-07.md`.
- `docs/reports/self-verse-variant-layer/layouts/channel-hub-canonical-layout-recon-2026-08-14.md`; `channel-hub-alternative-layouts-frontend-implementation-report.md`; `channel-hub-creator-layout-selection-real-verse-activation-report.md`.
- `docs/reports/self-verse-variant-layer/channel-hub/channel-hub-design-studio-fleet-binding-report.md`; `docs/reports/self-verse-variant-layer/design-studio/ds-r5-channel-hub-real-shape-contract-freeze-report.md`; `variant-layer-global-design-studio-ds-r4-authority-persistence-apply-report.md`; `backend-packaging-design-studio-binding-operator-report.md`.

### Exact production frontend sources read

- Entry/shell: `rora-frontend/src/Verse.jsx`; `src/blocks/blockPayload.js`; `src/verse.css`; `src/verse-reader.css`; `src/selfVerseCommandLauncher.css`; `src/blocks/features/selfVerseCommandLauncher.jsx`.
- Canonical Reader: `src/blocks/features/readerArchiveBlock.jsx`; `reader/useReaderRuntime.js`; `reader/readerRuntimeModel.js`; `reader/readerWork.js`; `reader/ReaderView.jsx`; `reader/ReaderComposer.jsx`; `reader/ReaderReferenceShelf.jsx`; `reader/ReaderDialog.jsx`; `reader/readerPresentationTokens.js`.
- Compatibility path: `src/blocks/features/verseReaderBlock.jsx`.
- Reader Design Studio browser artifacts: `src/designStudio/core/recipes/reader/readerShapeContract.mjs`; `readerShapeContractV2.mjs`; `readerPresetCatalog.mjs`; `readerPresetCatalogV2.mjs`; `readerTokenProjection.mjs`; `readerTokenProjectionV2.mjs`; `src/designStudio/core/registryCatalog.mjs`; `src/designStudio/registries/controlRegistry.js`; `previewRegistry.js`; `src/designStudio/runtime/DesignStudioRuntime.jsx`; `src/blocks/features/designStudioRuntimeHost.jsx`; `src/main/utils/designStudioApplyConvergence.mjs`.
- Channel Hub/Creator precedent: `src/blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js`; `channelHubLayoutRegistry.js`; `ChannelHubPresentationHost.jsx`; `src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx`; `src/pages/VerseCreatorFlow.jsx`; `src/selfVerseCommandLauncher.css`.

### Exact backend sources read

- `backend-logic/verseArch/templateCompiler/compiler.cjs`; `backend-logic/verseArch/recipes/readerRoutes.js`; `readerRuntimeService.js`; `readerMetadata.js`; `backend-logic/verseArch/verseService.js`.
- `backend-logic/verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs`; `readerShapeContractV2.mjs`; `readerPresetCatalog.mjs`; `readerPresetCatalogV2.mjs`; `readerTokenProjection.mjs`; `readerTokenProjectionV2.mjs`.
- `backend-logic/verseArch/designStudio/productionContractRegistry.js`; `designStudioDefaultBindingPolicy.js`; `backend-logic/verseArch/channelHub/layoutSelection.js`.

### Exact test and fixture sources read/run

- Browser: `rora-frontend/tests/visual/reader-stabilization.fixture.ts`; `reader-stabilization.spec.ts`; `reader-closeout.spec.ts`; `reader-participation.spec.ts`; `reader-work-file-upload.spec.ts`; `reader-responsive-a11y.spec.ts`; `reader-design-studio-certification.spec.ts`; `reader-final-polish.spec.ts`; `reader-work-header.spec.ts`.
- Stale audit comparison: `reader-deep-recon.spec.ts`; `reader-deep-recon-b.spec.ts`.
- Backend/static: `backend-logic/tests/readerMetadataContract.mjs`; `readerCanonicalRuntimeContract.mjs`; `readerParticipationContract.mjs`; `readerCatalogCompilerContract.mjs`; `readerWorkAdapterContract.mjs`; `readerShapeContract.mjs`; `readerShapeContractV2.mjs`; `readerDesignStudioCertification.mjs`; `designStudioDefaultBindingPolicy.mjs`; `designStudioApplyConvergence.mjs`.

### Pointer drift and authority corrections

The brief’s historical paths `docs/variant-layer/CONTEXT.md`, `docs/variant-layer/BLUEPRINT.md`, `variant-layer/recipes/editorial_journal.reader.md`, and the Vault-linked `docs/self-verse-design/tooling/RECIPE_BLUEPRINT_EXPECTATIONS.md` do not exist. The active general authorities are `docs/variant-layer-docs/variantContext.md`, `docs/blueprint.md`, current `docs/variant-layer/DECISIONS.md`, executable Reader modules, frozen contract modules, and current closure reports. The Vault Recipe Library overview also says only Channel Hub is active, contradicted by the executable Reader compiler/registry/runtime (`backend-logic/verseArch/templateCompiler/compiler.cjs:115,712-738`; `rora-frontend/src/blocks/blockPayload.js:151-152`). These are `DOCUMENTATION_DRIFT`, P3, not runtime authority.

## 4. Recipe identity, lifecycle, and active render path

The exact recipe identity is archetype `editorial_journal`, recipe `reader`, version `1`. The compiler recognizes that pair, emits one `readerArchive` feature, and selects `one_region` (`backend-logic/verseArch/templateCompiler/compiler.cjs:115,269,712-738,996-1006`). `blockPayload.js` maps `readerArchive` to `ReaderArchiveBlock`; `Verse.jsx` treats it as a self-Verse full-bleed block and injects the singular shell-owned Command launcher outside the recipe root (`rora-frontend/src/blocks/blockPayload.js:50-51,151-152`; `rora-frontend/src/Verse.jsx:65-69,488,531,585`).

```text
compiled editorial_journal.reader/1
  -> one_region + one readerArchive feature
  -> blockPayload ReaderArchiveBlock
  -> Verse full-bleed self-Verse surface
  -> ReaderArchiveBlock (one useReaderRuntime mount)
       -> server-resolved 12-value presentation envelope
       -> exactly one canonical body branch
  + Verse-owned singular SelfVerseCommandLauncher
```

The backend entry is authenticated and member-gated. `resolveReaderRuntimeAuthority` concurrently loads the Verse, membership, and exact active recipe instance, requires an active membership with an active Verse subaccount, and derives owner authority only from `verse.owner_user_id`; inactive/nonmember requests fail closed rather than becoming public Reader visitors (`backend-logic/verseArch/recipes/readerRuntimeService.js:276-317`). The current visual `visitor` fixture is therefore a test convenience, not evidence of a supported unauthenticated/public runtime.

Two identities are intentionally separate. The official Verse title comes from canonical Verse identity/compiled payload and leads the top mast. The archive display name and description come from `reader.displayName`/tagline and are edited by Reader without renaming the Verse. Curator identity comes from the owner’s active Verse subaccount profile, never from either title (`rora-frontend/src/blocks/features/readerArchiveBlock.jsx:199-215`; `reader/useReaderRuntime.js:802-839`; `backend-logic/verseArch/recipes/readerRuntimeService.js:565-580`).

Lifecycle coverage is active works, owner-only archived works, restore-to-active unfeatured, and visibility-gated public/member/private reading. The server lists active or archived only, orders active pages through featured then regular phases, and allows archived projection only to the owner (`backend-logic/verseArch/recipes/readerRuntimeService.js:972-1047`; `rora-frontend/tests/visual/reader-stabilization.spec.ts:306-328`).

## 5. Complete route/state/surface topology

### Topology

```text
Reader shell (official title + sections + owner actions + global launcher gutter)
└─ sole scroll owner: .rd-scroll
   └─ sole main landmark: #rd-main
      ├─ Archive
      │  ├─ archive identity / setup (owner, incomplete only)
      │  ├─ curator card + notes
      │  ├─ featured works
      │  └─ Works heading + topic rail + work index
      ├─ Saved
      ├─ References / Resource Core shelf
      ├─ Curator
      ├─ Archived (owner only)
      ├─ Composer (create/edit replaces destination body)
      └─ Open Work (replaces destination body)
         ├─ reading toolbar + Ink/Paper + Focus
         ├─ title/deck/byline/presence
         ├─ one semantic paged body
         ├─ attached references/source
         └─ discussion (enabled, non-archived only; currently server-blocked)

Fixed local overlays: ReaderDialog for identity, curator, member profile,
text note, discard, and confirmation. Focus is its own fixed modal reading state.
```

The branch owner is `renderBody`: composer first, then active Work, then fatal dependency failure, then the selected destination (`rora-frontend/src/blocks/features/readerArchiveBlock.jsx:782-827`). Chrome, offline status, one `.rd-scroll`, one `<main id="rd-main">`, notices, dialogs, and toasts are mounted once around that branch (`readerArchiveBlock.jsx:840-1144`).

### Semantic route/state table

| Coordinate | Accepted values | Persistence and behavior | Owner |
|---|---|---|---|
| Route | `/verse/:slug/feed` | Compiled Reader entry; no layout-specific route | `Verse.jsx`, compiler |
| `section` | `archive`, `saved`, `references`, `curator`, `archived` | URL/deep-link durable; legacy `about` rewrites to `curator`; invalid syntax falls back safely | `readerRuntimeModel.js:4-9,110-139` |
| `topic` | `all` or bounded slug | URL/deep-link durable; filters archive works and closes an open work | `readerRuntimeModel.js:111-137`; `useReaderRuntime.js:415-417` |
| `work` | positive numeric id | URL/deep-link durable; missing/denied/cross-Verse is one unavailable result and coordinate removal | `readerRuntimeModel.js:114-139`; `useReaderRuntime.js:296-310` |
| legacy `focusPostId` | positive numeric id input only | Imported into `work`, then deleted from canonical URL | `readerRuntimeModel.js:114,139` |
| history seal | `history.state.__readerSemanticV1` | Reader back/forward is handled below the outer Verse Back-seal | `readerRuntimeModel.js:150-167`; `reader-stabilization.spec.ts:330-372` |
| compose/draft | local state + module `Map` per Verse | Not URL durable; dirty state survives controlled internal transitions and blocks unload/back/section/work changes | `useReaderRuntime.js:30,325-440`; `reader-stabilization.spec.ts:440-471` |
| Paper/Ink, Focus, profile/dialogs, discussion text | local presentation state | Intentionally not deep-link durable | `readerArchiveBlock.jsx:165-178`; `ReaderView.jsx:73-107` |

The semantic destinations survive refresh/back-forward; ephemeral editor and modal states do not. That division is invariant across layouts.

## 6. Exact component census and reuse classification

Each row has one primary classification from the brief. “Move” means the layout may change placement, not ownership or behavior.

| Component/module | Current responsibility | Primary class | Alternative-layout treatment |
|---|---|---|---|
| `Verse.jsx` | Full-bleed shell, one self-Verse launcher, route-level context | `CANONICAL_INVARIANT` | Keep outside all Reader roots. |
| `SelfVerseCommandLauncher` + CSS | Global Command entry, drag/collapse persistence, fixed z=220 | `REUSABLE_PRESENTATION_PRIMITIVE` | Reuse one instance; each root reserves a non-colliding gutter only (`selfVerseCommandLauncher.jsx:29,59,114-178`; `selfVerseCommandLauncher.css:8-31`). |
| `ReaderArchiveBlock` | Current monolithic host, model destructure, presentation tokens, all canonical placement and overlays | `LAYOUT_OWNED` | Later split into host plus canonical root; do not duplicate the hook (`readerArchiveBlock.jsx:151-185`). |
| `renderChrome` | Official title, destination controls, owner New work/Share, Profile | `LAYOUT_OWNED` | Placement/composition may change; action identities and reachability remain. |
| `renderSetup` | Six canonical-state-derived owner tasks | `REUSABLE_PRESENTATION_PRIMITIVE` | May move/collapse; never invent tasks or keep dead tasks (`readerArchiveBlock.jsx:268-328`; `readerRuntimeModel.js:179-197`). |
| `renderAuthor` / `renderStats` | Curator summary, notes relation, stats, share/edit actions | `REUSABLE_PRESENTATION_PRIMITIVE` | Reuse content/action primitive; layout controls prominence and placement (`readerArchiveBlock.jsx:329-380`). |
| `renderFeatured` | Protected featured presentation using work title voice | `LAYOUT_OWNED` | Alternative geometry may materially change; it cannot gain mutable DS coordinates (`readerArchiveBlock.jsx:558-590`). |
| `renderTopicRail` | Topic facets, All compartment, selection | `REUSABLE_PRESENTATION_PRIMITIVE` | Can become rail/top/contextual index while retaining all facets and keyboard access (`readerArchiveBlock.jsx:526-557`). |
| work rows/index | Work metadata, preview, save/share/edit/feature/archive controls, discussion preview | `REUSABLE_PRESENTATION_PRIMITIVE` | Reuse work semantic item/actions; root decides catalogue geometry (`readerArchiveBlock.jsx:381-525`). |
| destination renderers (`renderHome`, Saved, References, Curator, Archived) | Current section order and secondary pages | `LAYOUT_OWNED` | Destinations may become rooms/sheets/rails, but remain reachable (`readerArchiveBlock.jsx:591-773`). |
| `ReaderView` | One semantic work body, measured paging, Ink/Paper, Focus, resources, presence/discussion | `REUSABLE_PRESENTATION_PRIMITIVE` | Share unchanged component or extract its controller once; never fork paging/focus logic (`ReaderView.jsx:73-581`). |
| `ReaderComposer` | Create/edit fields, fixed discussion choice, work-file validation/body fill | `REUSABLE_PRESENTATION_PRIMITIVE` | Reuse exactly; layout may choose stage/sheet placement (`ReaderComposer.jsx:7-13,71-114,122-260`). |
| `ReaderReferenceShelf` | Resource filters, rows, scoped states, management affordance | `REUSABLE_PRESENTATION_PRIMITIVE` | Reuse; placement can be primary or secondary (`ReaderReferenceShelf.jsx:17-72,99-232`). |
| `ReaderDialog` | Modal/alertdialog semantics, inert background, focus trap/restore | `REUSABLE_PRESENTATION_PRIMITIVE` | Mandatory shared overlay primitive (`ReaderDialog.jsx:33-175`). |
| `WorksSkeleton`, `ScopedFailure`, `ReaderAvatarEditor` | Loading, scoped retry, managed avatar field | `REUSABLE_PRESENTATION_PRIMITIVE` | Reuse across roots rather than reimplement (`readerArchiveBlock.jsx:89-149`). |
| `useReaderRuntime` | Transport, authority-derived capabilities, lifecycle, drafts, mutations, Resource/profile/discussion/presence | `REUSABLE_SHARED_RUNTIME` | Exactly one mount above root selection (`useReaderRuntime.js:76-1355`). |
| `readerRuntimeModel.js` | URL/history, request generation, dependency state, draft/setup/share helpers | `REUSABLE_SHARED_RUNTIME` | Import once and keep byte-identical semantics (`readerRuntimeModel.js:79-258`). |
| `readerWork.js` | Safe normalized work shape, sorting/facets/reading metrics | `REUSABLE_SHARED_RUNTIME` | Same adapter input to every root (`readerWork.js:83-223`). |
| `readerPresentationTokens.js` | Frozen surface map to allowlisted CSS variables | `DESIGN_STUDIO_TOKEN` | Apply the same style envelope outside root selection (`readerPresentationTokens.js:40-130`). |
| `verse-reader.css` | Canonical geometry plus shared Reader visual/state primitives | `LAYOUT_OWNED` | Later separate shared primitives/tokens from canonical-only rules; do not let alternatives accidentally inherit canonical placement (`verse-reader.css:59-1772`). |
| `VerseReaderBlock` | Generic post overlay compatibility path, separate feed/resource fetches | `OUT_OF_SCOPE` | Never use as an alternative Reader root; it is not `editorial_journal.reader` authority (`blockPayload.js:110,152`; `verseReaderBlock.jsx:57-207`). |

Stable future host inputs should be grouped, not hundreds of ad hoc props: `{server, semantic, presentation, actions}` from the existing runtime model, plus `{paperMode,setPaperMode}`, resolved design style, and refs/focus helpers. The state object identities and action meanings must stay stable; the root alone changes.

## 7. Runtime/controller/data ownership graph

```text
Verse shell authority
  ├─ compiled payload / official Verse identity
  ├─ recipeState.presentation (exact frozen binding only)
  └─ global command intent/launcher

one useReaderRuntime
  ├─ typed Reader transport -> runtime / works / archived / saved / profiles
  ├─ Resource Core client -> list, upload, fresh access grants
  ├─ URL/history controller -> section/topic/work
  ├─ draft/request controllers -> dirty guard, abort, generation, idempotency
  └─ supplementary controllers -> presence, discussion, 30s signal refresh

normalized shared model
  -> exactly one resolved Reader layout root
       -> shared ReaderView / Composer / Shelf / Dialog primitives
```

| Data or state | Durable authority | Reader owner/adapter | Layout freedom |
|---|---|---|---|
| Official Verse name | canonical Verse/compiled payload | shell/runtime `identity.verseTitle` | May move but must remain leading official identity |
| Archive display name/description | Reader config + tagline | `runtime.identity.title/description`; owner config mutation | May change prominence, never merge with official name |
| Curator/member profiles, notes, favourites | `verse_sub_accounts.profiledata` under exact Verse membership | Reader profile/curator service projections | Cards/pages/dialogs may move; field ownership fixed |
| Works | `rora_posts` + `metadata.reader` | metadata validation/projector + `readerWork.js` | Items/stage/index may recompose; data semantics fixed |
| Saved works | `saved_content` type `reader_work` | typed saved routes | Can be shelf/tab/sheet; must omit inaccessible/archived |
| References/files | `verse_resources` through Resource Core | Resource client, safe ids/fresh grants | Shelf placement may change; no raw URL authority |
| Presence | `verse_chat_presence` TTL/work key | Reader supplementary extras/heartbeat | Copy/placement may move; one heartbeat owner |
| Discussion | `rora_comments` + `create_reader_comment_v1` + preview RPC | typed Reader discussion adapter | Placement may move only after blocker closure; nesting/moderation fixed |
| Appearance | exact Design Studio binding and resolved surfaces | server projection -> `readerPresentationStyle` | Same 12-coordinate envelope for all roots |
| Future layout selection | recommended existing instance `runtime_flags` JSONB namespace | future recipe-aware selection resolver | Independent from appearance; not implemented |
| Section/topic/work | browser URL/history | `readerRuntimeModel.js` | Controls can move; semantic deep links fixed |
| Compose/Focus/Paper/dialog drafts | local React/module state | current host/shared primitives | Disposition may change; lifecycle/focus meaning fixed |

The request coordinator aborts a prior generation and rejects late results (`readerRuntimeModel.js:88-107`); draft state uses a Verse-keyed `Map`, fingerprinted resource ordering, beforeunload, and guarded history transitions (`useReaderRuntime.js:30,325-440`; `readerRuntimeModel.js:218-237`). These controllers must never move inside per-layout subtrees where switching/re-rendering could reset or duplicate them.

## 8. Writer and viewer-authority matrices

### Viewer matrix

| Viewer | Enter Reader | Read active works | Private/archived | Save/presence/discussion | Profile behavior | Evidence |
|---|---|---|---|---|---|---|
| Owner (`verse.owner_user_id`) | Yes, with active membership/subaccount | Public/member/private | Archived via owner destination | Yes where discussion enabled | Curator editor is the one owner identity path; mast Profile is muted | `readerRuntimeService.js:276-317,767-831`; `reader-participation.spec.ts:43-54` |
| Active ordinary member | Yes | Public + member; private only for exact author where common visibility permits | No archived | Save/presence/comment; typed profile self-edit | Own member profile/edit and bounded saved works | `readerRuntimeService.js:417-487,989-1047`; `reader-participation.spec.ts:12-41` |
| Moderator/resource manager label | Only as an active member | Same visibility rules | No publication authority from role label | Resource capabilities remain Resource Core-owned | No implicit work publication rights | owner derivation at `readerRuntimeService.js:309`; capabilities `767-831` |
| Inactive member/nonmember/unauthenticated | No | No | No | No | No Reader projection | `readerRuntimeService.js:286-305`; `readerRoutes.js:52-238` |

There is no production “public visitor” Reader route despite the Verse privacy label. Any future alternative must not add a public shell based on the browser fixture’s `visitor` mode.

### Writer matrix

| Capability | Owner | Member | Durable path and invariant |
|---|---:|---:|---|
| Create/edit/feature/archive/restore work | Yes | No | Generic create then typed fetch; typed edit/feature/archive/restore with CAS/idempotency (`useReaderRuntime.js:454-621`; `readerRoutes.js:232-238`) |
| Edit archive display identity/notes | Yes | No | Config mutation + owner notes endpoint; never official Verse rename (`useReaderRuntime.js:802-839`) |
| Edit curator profile/favourites | Yes | No | Owner subaccount + owner-only endpoints (`useReaderRuntime.js:869-1001`; `readerRoutes.js:189-229`) |
| Edit own member profile | No duplicate owner path | Yes | Exact active subaccount; managed avatar only (`readerRuntimeService.js:492-528`; `readerRoutes.js:142-176`) |
| Manage references | Resource Core capability | Resource Core capability if granted | Never inferred from Reader owner label (`useReaderRuntime.js:64-66,204-218`) |
| Save/unsave | Yes | Yes | Self-bound `saved_content` coordinate (`readerRuntimeService.js:1056-1082`) |
| Presence | Yes | Yes | Empty-body POST; actor from auth/membership, 6/min (`readerRoutes.js:105-109`) |
| Comment/reply | Yes | Yes | Actor from auth/subaccount; fixed two-level presentation; 20/min (`readerRoutes.js:112-130`; `readerRuntimeService.js:1158-1218`) |
| Share archive | Yes | Yes | Web Share/clipboard, no mutation (`useReaderRuntime.js:739-756`) |
| Share work | Public work only | Public work only | Singular `SHARE_POST`; hidden for archived/non-public (`useReaderRuntime.js:759-768`; `readerArchiveBlock.jsx:790-813`) |

## 9. Request/query/performance ledger

The detailed count table is [request-ledger.md](./reader-alternative-layouts-recon-evidence/request-ledger.md). The important design constraints are:

- Initial entry is three client calls in parallel—runtime, active works `limit=24`, and Resource Core `limit=24`—plus one archived list only after owner authority resolves (`useReaderRuntime.js:233-310`). A missing direct-linked work adds one typed item GET.
- Saved is loaded on section entry (`useReaderRuntime.js:1002-1014`); References reuses the initial Resource page; profile is one request; direct public link/text references need no access call, while file/image/PDF gets one fresh Resource Core grant (`useReaderRuntime.js:770-790`).
- Presence posts immediately and every 25 seconds while an eligible work is open; active supplementary signals refresh every 30 seconds (`useReaderRuntime.js:1226-1265`). Per-layout mounts would multiply both timers and are forbidden.
- Server work extras are batched: one saved query, one presence query, one preview RPC, one blocked-identity set, and two batch profile reads, not one call per row (`readerRuntimeService.js:863-958`). Active pages are featured-first then regular and capped at 48 (`readerRuntimeService.js:972-1047`).
- Discussion roots default to 10/max 20 and replies max 100; files are max 12 MB; work body 250,000 characters; references max 50 (`readerRuntimeService.js:1158-1188`; `ReaderComposer.jsx:7-12,81-114`; `readerMetadata.js:29-34`).
- Rate limits per minute: reads 120, save 60, presence 6, comment 20, profile/notes/favourites/curator 10, work edit 20, feature 30, archive/restore 12 (`readerRoutes.js:52-238`).

No per-row N+1 or unbounded Reader reflow was found. The production build’s existing large main/vendor chunks are a platform-level optimization concern, not evidence that alternative layouts may duplicate runtime code ([frontend build](./reader-alternative-layouts-recon-evidence/frontend-build.txt)).

## 10. CSS, token, typography, spacing, motion, and geometry inventory

`rora-frontend/src/verse-reader.css` is the only canonical Reader stylesheet. Global shell/launcher effects come from `Verse.jsx`, `verse.css`, and `selfVerseCommandLauncher.css`. `.verse-surface:has(.rd)` suppresses outer overflow; `.rd` is a bounded flex column; `.rd-scroll` is the sole normal Reader scroller; `.rd-page` is the content canvas (`verse-reader.css:44-59,192-210,395-422`).

### Base appearance and typography

| Role | Current literal/fallback | Ownership |
|---|---|---|
| Background/panels | `#0a0908`, `#100e0c`, `#16130f`, `#1e1a14` | DS can move sanctioned base/surface roles; derived roles remain projection-owned (`verse-reader.css:97-103`) |
| Text | `#f1ece0`; dim alpha `.62`; faint alpha `.55` | Derived/readability roles, not extra coordinates (`verse-reader.css:109-115`) |
| Focus | `#efdcae` on near-black | Accessibility invariant, not a Reader DS coordinate (`verse-reader.css:114-115,221-232`) |
| Accent | `var(--rora-accent, #c2a35e)` | Global accent inheritance; not one of the 12 Reader coordinates (`verse-reader.css:160-169`) |
| Interface | Inter fallback; DS-reviewed interface family | `reader_shell.interfaceFontFamily` (`verse-reader.css:188`) |
| Metadata/labels | JetBrains Mono | Canonical voice; DS interface family does not rewrite protected content semantics (`verse-reader.css:171`) |
| Long-form body | Spectral/Georgia | Reading voice (`verse-reader.css:172`) |
| Display/identity | Cormorant Garamond/Georgia | Archive, curator, and work roles consume their separate sanctioned family coordinates (`verse-reader.css:173`) |
| Notes | Courgette + Delius Swash Caps | Canonical note-board expression (`verse-reader.css:183-184`) |

The official title ramp is `clamp(28px, calc(4.09vw - 13.9px), 46px)`. The archive display name multiplies the same ramp by a bounded default `.86`, so it cannot outrank the official title; Design Studio permits `.55–1` only (`verse-reader.css:139-158,317-323,437-442`; successor ledger).

### Spacing and geometry

- Desktop mast: three tracks, 104 px measured height, title/nav/actions centered on one axis, and 72 px right-side launcher reserve. At `<=900px` it becomes title/actions plus a horizontally available nav row (`verse-reader.css:291-310,1641-1657`; [measurements](./reader-alternative-layouts-recon-evidence/closeout/measurements.ndjson)).
- Desktop archive canvas: 95% width with 34 px top/96 px bottom padding; reading sheet: max 880 px with a 680 px/68ch body and 54 px canonical page gap (`verse-reader.css:118-128,406-422`; [computed summary](./reader-alternative-layouts-recon-evidence/computed-style-region-summary.md)).
- Archive order is measured as curator/notes, Featured, Works heading/topic rail, then rows at all six physical widths. Curator/notes is approximately `7fr/3fr` until it stacks; Featured becomes one column at 1024 (`reader-closeout.spec.ts:478-540`; `verse-reader.css:1616-1637`).
- Long-form paging is horizontal but programmatic: body overflow is hidden, one page stride is measured by `ResizeObserver`, and vertical archive scroll remains the normal scroll model outside Focus (`ReaderView.jsx:167-227,238-298`; `verse-reader.css:1495-1514`).
- Normal fixed layers: launcher z=220; local Focus z=1200. Focus demotes the mast, freezes archive scroll, hides related/source/discussion, and owns a sticky exit toolbar (`selfVerseCommandLauncher.css:8-31`; `verse-reader.css:1520-1580`).

### Motion

Canonical motion is short hover/press/filter/page behavior. Under `prefers-reduced-motion`, skip/navigation/featured/link transitions, skeleton/spinner animation, filter-row arrival, and smooth page settling are removed rather than merely shortened (`verse-reader.css:253,378-380,741,985,1230,1315,1606-1613`). The active reduced-motion measurement found no running Reader animation (`responsive-a11y/measurements.ndjson`, `kind: reduced-motion`).

### Computed representative values

The required computed 1440/768/390 values, along with all seven frames, are in [computed-style-region-summary.md](./reader-alternative-layouts-recon-evidence/computed-style-region-summary.md). At 1440/768/390 the official title is 44.996/28/22 px; archive title 38.697/24.08/18.92 px; document body is 680/618.5/320 px; body type is 19/19/17.5 px. These are current canonical measurements, not requirements for alternative geometry except the hierarchy, readability, reflow, and sanctioned token relationships.

## 11. Responsive comparison at seven targets

| Target | Current canonical composition | Interaction/reflow result | Ownership classification | Evidence |
|---|---|---|---|---|
| 1440 | 104 px three-track mast; 95% archive canvas; curator/notes split; Featured above full Works index; 880 px sheet | One `.rd-scroll`; 734 px page stride; launcher clears mast | `LAYOUT_OWNED` desktop composition | `closeout/archive-1440.png`, `work-page-1440.png` |
| 1280 | Same topology; title clamp falls to 38.452 px; page is 1,216 px wide | No horizontal overflow/collision; full destinations render | `LAYOUT_OWNED` | `closeout/archive-1280.png`, `states/archive-owner-1280.png` |
| 1024 | Mast remains one row; Featured collapses to one column; Reader sheet remains 880/680 | Touch/coarse rules can activate; Focus owns viewport | `RESPONSIVE_OWNED_DIFFERENCE` | `closeout/archive-1024.png`, `focus-1024.png` |
| 768 | Mast becomes two rows at the 900 px boundary; curator/notes, work header, toolbar/byline stack; sheet body about 62ch | Nav remains keyboard-scrollable; no collision; 44 px coarse controls | `RESPONSIVE_OWNED_DIFFERENCE` | `closeout/archive-768.png`, responsive ledger |
| 390 | Phone insets; official title 22 px; archive title 18.92 px; stacked curator/notes/Featured; sheet 358/320 px | Page stride 354 px; touch boxes pass and Focus exit is reachable, but official title/actions overlap by 47 px and 5/6 coarse-pointer nav labels overflow their 44 px pills (6/6 in fine-pointer capture) | `RESPONSIVE_OWNED_DIFFERENCE` plus P2 `VISUAL_DEFECT` | `closeout/archive-390.png`; `states/archive-owner-coarse-390.png`; phone nav ledgers |
| 320 | Official title 20 px and may wrap; canonical baseline mast measured 162 px; worst valid long identity expands to 294 px without clipping | Sheet 296/258 px and document does not overflow, but all six fine-pointer mast labels overflow compressed button boxes | `RESPONSIVE_OWNED_DIFFERENCE` plus P2 `VISUAL_DEFECT` | `closeout/archive-320.png`; responsive `phone-320` record; `phone-nav-geometry.json` |
| 200% zoom | Certified as the 640 CSS-pixel reflow equivalent of 1280; phone/tablet rules recompose rather than root `zoom` scaling | Archive and Work `scrollWidth == clientWidth == 640`; focus ring remains authored | `RESPONSIVE_OWNED_DIFFERENCE` | `closeout/zoom-200-archive.png`, `zoom-200-work.png`, responsive ledger |

Breakpoint source: Featured changes at 1024; the mast recomposes at 900; phone geometry at 680; smallest title wrapping at 380; touch floors at `<=1024` with coarse/no-hover input (`verse-reader.css:1616-1771`). Alternative blueprints may choose different breakpoints, but must specify all seven outcomes rather than treating compact screens as collapsed desktop.

The closeout sweep measured no **document** overflow, clipped rings, collapsed empty state, or launcher collision at the six physical widths, and the responsive suite repeated those checks at all seven targets (`reader-closeout.spec.ts:1067-1127`; `reader-responsive-a11y.spec.ts:412-472`). Those checks do not inspect each button’s text scroll width; the added content-box ledger proves the compact mast-label defect.

## 12. State/content-extreme matrix

The dependency state machine distinguishes `loading`, `refreshing`, `failed`, `stale`, `stale-empty`, `ready`, and `empty`; loading is never mislabeled as empty, and failed refresh over known content remains stale (`readerRuntimeModel.js:79-86`). Every future root needs an explicit placement for each state.

| State/content family | Current presentation and behavior | Future requirement | Evidence/source |
|---|---|---|---|
| Initial loading | Chrome + live polite status + skeleton/known independent regions | Preserve identity and honest dependency state; no fake empty archive | `states/archive-loading-1440.png`; `readerArchiveBlock.jsx:840-868` |
| Refreshing/stale | Known content stays readable; retry/status is scoped | Do not replace the whole Reader when one dependency refreshes/fails | `readerRuntimeModel.js:79-86`; `ReaderReferenceShelf.jsx:72-98` |
| Empty works | Curator/setup/reference context remains; clear empty copy | Preserve owner next actions and member truth | `states/archive-empty-1440.png`; `reader-final-polish.spec.ts:621-630` |
| Scoped works failure | Mast/other known regions survive; retry is local | Keep failure attached to its region | `states/archive-works-failure-1440.png`; `ScopedFailure`, `readerArchiveBlock.jsx:133-149` |
| Fatal runtime failure | Reader shell remains but body reports unreachable authority | Do not fabricate content or reveal denied existence | `states/archive-runtime-failure-1440.png`; `readerArchiveBlock.jsx:814-823` |
| Offline | Loaded content readable; mutations disabled; draft retained | Preserve the singular offline status and mutation guard | `readerArchiveBlock.jsx:840-849`; `useReaderRuntime.js:454-456` |
| Owner setup | Six derived tasks, collapsible on compact screens, dismissible | May move/collapse but remains state-derived and owner-only | `readerRuntimeModel.js:179-197`; closeout setup records |
| Featured absent/one/many | Protected hierarchy above index; no extra request to feature | Alternative may emphasize differently; all featured works and lifecycle actions remain | `reader-final-polish.spec.ts:446-490`; `reader-closeout.spec.ts:478-540` |
| Topic extremes | Long 12-chip rail, All fixed, every chip keyboard reachable | Alternative index can change form, never hide a topic | closeout `topic-rail*` records/screenshots |
| Notes empty/short/long/max 7 | Board grows without overflow; phone and desktop measured | Alternative may demote to secondary surface but must expose all seven | `closeout/notes-populated-*.png`; noteboard records |
| Short/multi-page/book/hostile token | One semantic body; 1/3/9 pages; hostile token does not widen | Preserve exact content, pagination truth, wrap safety | closeout `canvas-content` records; `work-long-page-*.png` |
| Work open | Replaces body, keeps mast and Back to archive; title, deck, metadata, presence, sheet, resources/source/discussion | May become stage/route-like room but keeps URL work coordinate and return semantics | `states/work-discussion-member-1280.png`; `ReaderView.jsx:356-581` |
| Ink/Paper | Same work semantics and controls, different reading appearance | Both remain available if current capability is preserved | `reader-responsive-a11y.spec.ts` axe/contrast records |
| Focus | Fixed modal reading layer; hides secondary material; restores exact trigger | Preserve modal meaning, exit, one body, and no background interaction | `closeout/focus-*.png`; `ReaderView.jsx:304-358` |
| Composer create/edit | Dirty draft, visibility, fixed discussion choice, refs/work file, pending/offline/error copy | Reuse one composer/controller; no layout-local draft | `states/composer-create-owner-*.png`; `ReaderComposer.jsx:122-260` |
| File upload | PDF/text/markdown/csv/json/jpeg/png/webp/gif, max 12 MB; text can fill empty Body; upload id retained across save retry | Preserve Resource-first save and non-duplicating retry | `ReaderComposer.jsx:7-13,71-114`; `reader-work-file-upload.spec.ts:8-44` |
| Saved/References/Curator/Archived | Separate current destinations with their own empty/failure/permission behavior | Can become deliberate secondary surfaces, never disappear | `states/saved-owner-1280.png`, `references-*`, `curator-*`, `archived-*` |
| Profile/dialog/confirmation/text note | Shared modal semantics and bounded content | Reuse `ReaderDialog`; no improvised scrims | `states/profile-member-1280.png`; `ReaderDialog.jsx:33-175` |
| Discussion disabled/archived | Surface absent; archived Work is read-only | Preserve fixed enablement and lifecycle after server defect is fixed | `reader-participation.spec.ts:56-84`; `ReaderView.jsx:522-579` |

## 13. Accessibility and interaction journeys

The active evidence contains 15 axe targets—owner/member/phone archive, loading, empty, failure, Ink/Paper reading, composer, references, curator, archived, confirm dialog, text-note dialog, and 200%—with zero serious or critical violations (`responsive-a11y/measurements.ndjson`, `kind: axe`). This is a floor, not permission to change semantics.

### Semantic and focus invariants

- Reader owns exactly one `<main id="rd-main">` because the `one_region` shell supplies none, and the skip link moves focus there (`readerArchiveBlock.jsx:840-868`; `reader-stabilization.spec.ts:542-552`). The measured archive has one main, a labeled `Reader sections` nav, semantic heading order, and no clickable divs/unnamed controls.
- `ReaderDialog` captures the exact trigger before inerting siblings, sets `role=dialog` or `alertdialog` plus `aria-modal=true`, traps Tab/Shift+Tab, closes on safe Escape/backdrop, removes inert first, and restores trigger or falls back to main (`ReaderDialog.jsx:46-151`).
- Focus mode sets the article itself to modal dialog, inerts siblings, focuses its close control, freezes background scroll, and restores the Focus trigger on exit (`ReaderView.jsx:304-358`; closeout focus records).
- Work paging responds to Previous/Next, Arrow Left/Right, Page Up/Down only while the Reader is engaged; wheel turns one page with cooldown and lets the end pass through; horizontal swipe requires a dominant displacement greater than the threshold (`ReaderView.jsx:238-324`; closeout page records).
- The whole archive journey, topic filter, Work open/close, mast controls, and dirty-draft confirmations pass keyboard-only paths (`reader-stabilization.spec.ts:553-592`; `reader-final-polish.spec.ts:509-536`).

### Contrast, touch, reflow, and motion

Ink and Paper sampled roles meet their computed 4.5:1 normal/3:1 large-text thresholds; 58 Ink focus targets had no unauthored or clipped ring. Real coarse-pointer contexts found no required control box below 44 px at 390, 768, or Reader View 390. However, five coarse mast labels overflow inside those boxes at 390, so touch target size does not certify legibility. The 200% target has no horizontal document overflow, and reduced-motion reports no active Reader animation ([computed summary](./reader-alternative-layouts-recon-evidence/computed-style-region-summary.md); `reader-responsive-a11y.spec.ts:554-610`).

One accessibility risk is outside the canonical route: `VerseReaderBlock` uses a raw `.rd-note-scrim` without the shared `ReaderDialog` focus contract (`verseReaderBlock.jsx:207-216`). Alternatives must not reuse that compatibility overlay. It is recorded as a P2 `ACCESSIBILITY_DEFECT` in §19, but it does not invalidate canonical Reader layout semantics.

## 14. Frozen Reader Shape Contract and 12-coordinate reconciliation

### Exact identities

| Contract | Status | Schema / capability | Hash | Meaning |
|---|---|---|---|---|
| Frozen predecessor | Registered, immutable | prior Reader family, 11 coordinates | `sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9` | Historical exact resolution only (`readerShapeContract.mjs:504-527`) |
| Active successor/default for new eligible Reader instances | Frozen | `1.3.0` / `1.1.0` | `sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25` | Exact current appearance envelope (`readerShapeContractV2.mjs:96-102`; `designStudioDefaultBindingPolicy.js:7-30`) |

Both are registered; registry lookup is exact on full identity/hash and never rewrites an older binding (`productionContractRegistry.js:1-93`; `readerShapeContractV2.mjs` test). The successor ledger is retained in [shape-contract-ledger.json](./reader-alternative-layouts-recon-evidence/shape-contract-ledger.json).

### Eight surfaces and twelve owner coordinates

| Surface | Mutable coordinates | Protected meaning |
|---|---|---|
| `reader_shell` | `readerBackground`, `interfaceFontFamily` | shell/runtime/authority unchanged |
| `top_mast` | `mastBackground`, `verseTitleColor` | official Verse identity and commands unchanged |
| `archive_identity` | `displayNameFontFamily`, `displayNameColor`, `displayNameScale` (`.55–1`, step `.01`) | archive content/official-name separation unchanged |
| `topic_rail` | `railBackground` | topic set/filter semantics unchanged |
| `curator_card` | `cardBackground` (solid or two-stop linear only), `curatorNameFontFamily` | curator profile content/actions unchanged |
| `featured_work` | none | preview-only hierarchy; inherits the Works title voice |
| `works` | `workTitleFontFamily` | work content/order/visibility/actions unchanged |
| `discussion` | `discussionBackground` | enablement/content/moderation/nesting/pagination immutable |

The predecessor declares seven surfaces/11 coordinates; the successor adds only `discussion.discussionBackground` and the eighth surface, leaving discussion availability and semantics protected (`backend-logic/verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs:175-181,210-377`; `readerShapeContractV2.mjs:32-96`). Every coordinate has `all_frames` applicability, meaning all three eventual layouts and all seven certified frames consume the same value; it does not freeze their geometry (`readerShapeContract.mjs:77,155-156`).

This reconciliation is complete. No new coordinate is needed or permitted for structural layout selection.

## 15. Control, preview, preset, token-projection, and Apply convergence certification

Controls are generic and allowlisted: `typography.family.v1`, `color.solid.v1`, `number.range.v1`, and `paint.surface.v1`. Contract/control compatibility rejects wrong value kinds, unreviewed fonts, CSS strings, radial/image/URL paint, forbidden scope, out-of-bound scale, and unknown coordinates (`readerShapeContract.mjs:210-377`; `readerDesignStudioCertification.mjs`). Direct contrast binds Verse title to mast and archive title to Reader background; derived roles are computed and tested across gradients/presets.

The six exact frozen presets are:

1. Ivory Dossier — `reader.preset.ivoryDossier.v1`
2. Scholarly Slate — `reader.preset.scholarlySlate.v1`
3. Independent Press — `reader.preset.independentPress.v1`
4. Field Notes — `reader.preset.fieldNotes.v1`
5. High Legibility — `reader.preset.highLegibility.v1`
6. Ember Study — `reader.preset.emberStudy.v1`

Each accounts for all 12 coordinates through explicit set or inheritance, expands atomically at Verse scope, and passes dry-run/contrast (`rora-frontend/src/designStudio/core/recipes/reader/readerPresetCatalog.mjs:230-374`; `readerPresetCatalogV2.mjs:41-115`; `readerShapeContractV2.mjs` tests).

There are eight literal lazy surface preview loaders plus one whole-composition preview. `featured_work` has a preview despite having zero mutable fields. The generic preview registry rejects unknown keys or unavailable/mismatched loaders (`rora-frontend/src/designStudio/registries/previewRegistry.js:1-63`; `reader-design-studio-certification.spec.ts:16-36,69-255`). Representative Studio compositions are in `reader-alternative-layouts-recon-evidence/design-studio/`.

`readerPresentationTokens.js` selects the successor projection when the discussion surface exists and emits only its fixed `--rdz-*` allowlist; malformed or unbound presentation yields no half-paint (`readerPresentationTokens.js:40-130`; `readerTokenProjectionV2.mjs:17-38`). The comment describing an “eleven-coordinate map” is stale documentation; executable successor behavior is 12.

Apply convergence is one-shot and recipe-agnostic. Only `accepted` or `replayed` closes Studio and calls `window.location.reload()` once, preserving the exact current deep URL. Dry-run, rejection, conflict, stale revision, offline/network failure, or invalid input keeps the draft and does not signal success (`main/utils/designStudioApplyConvergence.mjs:17-38`; `blocks/features/designStudioRuntimeHost.jsx:28-45`; `designStudioApplyConvergence.mjs` 7/7). Design Studio must remain an appearance editor, never the layout selector.

## 16. Layout invariants

| Invariant that all three layouts must preserve | Class | Evidence/authority |
|---|---|---|
| Exact `editorial_journal.reader/1` identity, one active recipe instance, one `readerArchive` renderer | `CANONICAL_INVARIANT` | compiler `115,712-738`; `blockPayload.js:151-152` |
| One `useReaderRuntime` mount and one normalized server/semantic/presentation/action model | `REUSABLE_SHARED_RUNTIME` | `readerArchiveBlock.jsx:151-178` |
| One runtime owner for requests, 25s presence, 30s refresh, drafts, abort generations, mutations | `REUSABLE_SHARED_RUNTIME` | `useReaderRuntime.js`; `readerRuntimeModel.js:88-107` |
| Official Verse, archive, curator, and member identities remain separate authorities | `CANONICAL_INVARIANT` | `readerArchiveBlock.jsx:199-215`; service profile loaders |
| Owner comes only from `verse.owner_user_id`; entry requires active membership/subaccount | `CANONICAL_INVARIANT` | `readerRuntimeService.js:276-317` |
| Visibility/lifecycle/archived omission and denied-is-missing behavior | `CANONICAL_INVARIANT` | `readerRuntimeService.js:972-1047`; stabilization URL/privacy tests |
| URL `section/topic/work`, semantic history, direct entry, reload, Back-seal, dirty-draft guard | `CANONICAL_INVARIANT` | `readerRuntimeModel.js:110-167`; `reader-stabilization.spec.ts:330-471` |
| Same sanctioned destinations and actions; lower-priority regions may move but never vanish | `CANONICAL_INVARIANT` | `readerArchiveBlock.jsx:231-827` |
| Same Resource Core ids, upload/access flow, no raw storage URL reconstruction | `REUSABLE_SHARED_RUNTIME` | `useReaderRuntime.js:464-505,770-790` |
| Same create/edit/feature/archive/restore/save/profile/comment authority and rate limits | `REUSABLE_SHARED_RUNTIME` | `readerRoutes.js:52-238` |
| One semantic body, paging truth, Ink/Paper, Focus modal semantics and exact restoration | `REUSABLE_PRESENTATION_PRIMITIVE` | `ReaderView.jsx:73-581`; closeout tests |
| `ReaderDialog` for local overlays; one main landmark, skip path, named controls, visible focus | `REUSABLE_PRESENTATION_PRIMITIVE` | `ReaderDialog.jsx`; responsive/a11y ledger |
| One shell-owned Command launcher; no recipe root duplicates or persists authority | `CANONICAL_INVARIANT` | `Verse.jsx:488,531,585`; launcher source |
| Same exact frozen successor, 8 surfaces, 12 coordinates, 6 presets, `all_frames` envelope | `DESIGN_STUDIO_TOKEN` | successor contracts/ledger |
| Structural layout selection remains independent of Design Studio appearance | `CREATOR_SELECTION_SEAM` | Channel Hub precedent; contract forbids layout attempts |
| Every dependency/empty/error/offline/permission state remains truthful and reachable | `CANONICAL_INVARIANT` | `readerDependencyState`; state captures |
| Discussion meaning remains fixed after its projection blocker is closed | `CANONICAL_INVARIANT` | successor protected semantic keys; discussion routes |

## 17. Current canonical layout-owned assumptions

These are current arrangement choices, not recipe meaning. Claude Design may challenge them while preserving §16.

| Canonical assumption | Class | What an alternative may reinterpret |
|---|---|---|
| Three-track top mast, then a two-row mast below 900 | `LAYOUT_OWNED` | Side rail, editorial header, contextual controls, or another deliberate hierarchy |
| Archive/Saved/References/Curator/Archived/Profile as top buttons | `LAYOUT_OWNED` | Rail, tabs, room index, sheets, or secondary navigation with equal reachability |
| Archive order: identity → setup → curator/notes → Featured → Works/topics | `LAYOUT_OWNED` | Work-first or curator-first sequencing; first viewport emphasis |
| Curator and notes share a 7/3 band | `LAYOUT_OWNED` | Persistent curator rail, separate room, secondary sheet, or inline editorial context |
| Featured is a one/two-column canvas above a dense row index | `LAYOUT_OWNED` | Publication stage, carousel-like editorial set without hiding works, or denser catalogue emphasis |
| Topic index is a 44 px horizontal rail below Works heading | `LAYOUT_OWNED` | Persistent vertical index, contextual filters, or compact destination control |
| Open Work replaces the section body under persistent mast | `LAYOUT_OWNED` | Dedicated stage, overlay-like route room, or split reading context while preserving `work` URL/history |
| Focus is full-viewport and hides secondary material | `LAYOUT_OWNED` | Visual treatment may differ; its modal isolation/exit semantics may not |
| References/Curator/Saved/Archived are full body destinations | `LAYOUT_OWNED` | Deliberate sheets/drawers/side rooms are allowed if state and deep navigation stay clear |
| Desktop archive uses a 95% canvas and 880 px reading sheet | `LAYOUT_OWNED` | Alternative geometry, provided readable measure and all seven reflow targets are specified |
| Breakpoints 1024/900/680/380 | `RESPONSIVE_OWNED_DIFFERENCE` | Each alternative may set its own content-driven boundaries and must certify seven targets |
| Phone stacks nearly every archive region | `RESPONSIVE_OWNED_DIFFERENCE` | Purposeful mobile ordering, sheets, or context switching—not silent feature removal |

## 18. Channel Hub precedent and future Reader Creator-selection seam

Channel Hub proves the intended architecture but is recipe-specific, not a generic facility to reuse verbatim. Its catalog has three semantic IDs: canonical `channel_hub.layout.switchboard.v1`, `channel_hub.layout.stage_forward_rail.v1`, and `channel_hub.layout.community_map.v1` (`channelHubLayoutCatalog.js:20-49`). A static registry resolves absent to canonical, unknown present values to a typed unavailable surface, and mounts exactly one root with the same model/actions (`channelHubLayoutRegistry.js:1-15,110-120`; `ChannelHubPresentationHost.jsx:8-17,68-117`).

The server validates selection only for `chat_community.channel_hub/1`, persists `runtime_flags.channelHub.layoutId` in the existing instance JSONB, rejects layouts for non-Channel-Hub recipes, defaults an absent eligible value to canonical, and projects stored corruption as a bounded unrecognized sentinel—not a silent canonical repair (`backend-logic/verseArch/channelHub/layoutSelection.js:17-23,120-174,183-239`). The brief’s claim that unknown stored values fail to canonical is therefore documentation drift; current executable behavior is fail-closed unavailable.

Creator currently imports the Channel Hub catalog directly, shows the selector and review row only for `channel_hub`, defaults canonical, and includes `builder_config.recipeLayout` only when the chosen ID is registered (`VerseCreatorFlow.jsx:524-560,1078-1126,1406-1409,1532-1546`). `verseService` validates before creation, merges the flag into the atomic instance birth, projects `recipeState.layoutKey`, and `SwitchboardRuntime` passes that server value to the presentation host (`verseService.js:15681-15718,16121-16126`; `SwitchboardRuntime.jsx:528-537`).

### Recommended Reader seam (not shipped identifiers)

| Coordinate | Recommendation for the later implementation |
|---|---|
| Canonical semantic ID | `reader.layout.ink_archive.v1` as a **recommendation only**, describing the existing canonical treatment. Claude Design names the two alternatives. |
| Durable field | Existing `verse_recipe_instances.runtime_flags.reader.layoutId`; no new table/column/migration. |
| Server projection | Reuse generic `recipeState.layoutKey` because only one active recipe instance owns the Verse presentation. |
| Frontend catalog | Add recipe-aware catalog dispatch; do not merge Channel Hub and Reader IDs or roots. |
| Reader registry | Static allowlist near `blocks/features/reader/presentation/`; absent value resolves to current canonical root. |
| Unknown requested value | Reject at create boundary. |
| Unknown/corrupt stored value | Follow current fail-closed precedent: typed unavailable surface, never arbitrary import and never silent repair. |
| Retired ID | Explicit compatibility alias or migration to a named replacement; otherwise typed unavailable. |
| Non-Reader fields | Creator omits Reader selector/value; backend rejects supplied Reader layout for another recipe. |
| Root host | Resolve ID above presentation; mount one root; pass the same stable model/actions and same presentation envelope. |

The later narrow generalization should be recipe-aware catalog/validator dispatch, not a universal root ID namespace. It must prove create → response → `recipeState` → reload → runtime; client/server catalog parity; non-Reader omission/rejection; absent canonical; unknown rejection/corruption unavailable; one runtime mount/request count; and identical 12-token consumption. Structural layout remains a Creator/instance choice, never a Design Studio coordinate.

## 19. Defect/risk ledger

| ID | Classification | Severity | Owning file/evidence | Design impact | Recommended disposition |
|---|---|---:|---|---|---|
| R-01 | `LOGIC_DEFECT` | **P1 — design blocker** | `backend-logic/verseArch/recipes/readerMetadata.js:50,169-170,313-329`; consumers `readerRuntimeService.js:827,948,1152`; [direct proof](./reader-alternative-layouts-recon-evidence/discussion-projection-proof.json) | Real projections always lose `discussionEnabled`; list/item surfaces say disabled and discussion route returns 404. Claude would design around fixture-only behavior on a frozen semantic surface. | Before design: add the safe boolean to projection, update the metadata key contract, add a raw-metadata → work projection → discussion route test, then rerun Reader metadata/participation/browser/DS floors. Preserve contracts except restoring the already-sanctioned field. |
| R-02 | `LOGIC_DEFECT` | P2 | `rora-frontend/src/blocks/features/reader/useReaderRuntime.js:802-839,950-1001` | Archive identity save concurrently writes config + notes; curator save concurrently writes profile + favourites. One promise may commit while the other fails, leaving the editor open with a general failure although durable state is partial. Layouts must not copy this orchestration. | Pre-existing non-design blocker. Later make compound intent convergent/transactional or report per-part success and reconcile from canonical reads. |
| R-03 | `ACCESSIBILITY_DEFECT` | P2 | `rora-frontend/src/blocks/features/verseReaderBlock.jsx:162-216` | Generic compatibility reader uses a raw text-note scrim instead of `ReaderDialog`; it has no canonical focus-trap/restore contract. Reusing it would regress alternatives. | Exclude from Reader layout registry. Fix separately if the compatibility path remains production-reachable. |
| R-04 | `TEST_GAP` | P2 | `rora-frontend/tests/visual/reader-deep-recon.spec.ts:214-220,443`; `reader-deep-recon-b.spec.ts:49-50,108`; [verification summary](./reader-alternative-layouts-recon-evidence/verification-summary.md) | Historical recon specs mock generic `/verses/feed`; current runtime uses typed `/reader/runtime` and `/reader/works`, so the old suite renders an empty shell and cannot certify Work geometry. | Retire or rebase those specs onto `reader-stabilization.fixture.ts`; keep active typed suites authoritative. |
| R-05 | `TEST_GAP` | P2 | `reader-stabilization.fixture.ts:176-230,286-317`; backend authority `readerRuntimeService.js:276-317` | Fixture `visitor` behavior bypasses production’s active-member gate and could mislead design into adding a public visitor state. | Add a browser/server boundary test that asserts nonmember entry denial; do not give Claude a public-reader requirement. |
| R-06 | `DOCUMENTATION_DRIFT` | P3 | `docs/parking3.md` known-fact prose versus `channelHubLayoutRegistry.js:9-15,110-120` and `layoutSelection.js:216-239` | “Unknown falls back to canonical” is not the shipped precedent; actual behavior is typed unavailable. Wrong handoff would hide corruption. | Use executable fail-closed precedent and correct prose in a later docs pass. |
| R-07 | `DOCUMENTATION_DRIFT` | P3 | `rora-frontend/src/blocks/features/reader/readerPresentationTokens.js` opening comment versus successor code `102-130` | Comment says complete 11-coordinate map although current successor emits 12. | Correct comment in a later source-doc pass; no contract change. |
| R-08 | `DOCUMENTATION_DRIFT` | P3 | Missing paths listed in §3; stale Vault Recipe Library overview | A future agent may open absent documents or conclude Reader is not active. | Repair redirects/index after blocker closure; executable modules remain authority. |
| R-09 | `PRE_EXISTING_NONBLOCKER` | P3 | Four-worker browser run 266/270, isolated rerun 4/4; one evidence worker SIGSEGV before page open followed by two isolated passes; [verification summary](./reader-alternative-layouts-recon-evidence/verification-summary.md) | Parallel Vite/navigation and browser-worker contention produced three timeouts, one transient drag result, and one pre-page harness crash; none reproduced in exact isolated checks. | Keep serial rerun evidence; reduce worker pressure for geometry certification. No product fix indicated. |
| R-10 | `OUT_OF_SCOPE` | P3 | [frontend build](./reader-alternative-layouts-recon-evidence/frontend-build.txt) | Existing main/vendor chunks exceed Vite’s 500 kB warning. This is broader bundle architecture, not a Reader layout-specific regression. | Track in platform performance work; ensure alternatives remain lazy/static and do not multiply bundles. |
| R-11 | `VISUAL_DEFECT` | P2 | `rora-frontend/src/verse-reader.css:1641-1657,1727-1771`; `closeout/archive-390.png`; `states/archive-owner-coarse-390.png`; `phone-nav-geometry.json`; `phone-nav-coarse-geometry.json` | The 390 title and actions boxes overlap by 47 px. Flex-shrunk mast pills also preserve document width/touch boxes but not labels: 6/6 fine-pointer labels overflow at 390/320 and 5/6 coarse labels overflow at 390, visibly merging adjacent navigation text. | Canonical-preservation work should recompose the title/actions row and give every label intrinsic room within the horizontal scroller (or choose another deliberate compact navigation), then add title/action and per-control content non-overlap assertions at 390/320. Both alternatives must avoid the same failure. |

R-11 is the one reproducible canonical visual defect found at the seven targets. No other canonical accessibility or Reader-specific performance defect was reproduced. That does not downgrade R-01: green visual tests cannot certify a field that their fixture supplies but production removes.

## 20. Two high-level design opportunity directions

### Independent opportunity axes

| Axis | End 1 | End 2 | Constraint |
|---|---|---|---|
| Entry emphasis | Archive-first orientation | Work-first immediacy | Same URL/runtime/work set |
| Identity emphasis | Curator-led trust/context | Publication-led editorial voice | Official/archive/curator identities stay distinct |
| Navigation | Persistent editorial rail | Top/contextual index | Every destination and topic remains reachable |
| Catalogue density | Featured canvas emphasis | Dense works catalogue | Featured and all works remain present |
| Secondary content | References/profile integrated | Deliberate sheets/secondary rooms | No capability removal |
| Continuity | Continuous archive scroll | Sectioned editorial rooms | One main/clear scroll owner per state |
| Reading transition | Stage replacement | Route-like overlay/split context | Same `work` deep link, Focus, return, draft semantics |

### Direction 1

- **Product tension solved:** breadth and orientation. It would help a reader understand whose archive this is, how it is organized, and where to continue without making Featured the only meaningful entry.
- **First viewport emphasis:** official/archive identity, curator trust/context, a persistent editorial index, and a compact recent/featured publication signal.
- **Likely region moves:** topic/destination navigation becomes persistent context; curator/notes becomes an owned context region; Featured and the Works index become parallel editorial destinations rather than one long linear stack; References/Saved/Profile can become deliberate secondary rooms.
- **Must remain singular:** one runtime/action model, launcher, URL/history, Work/Composer/Dialog primitives, Resource/presence/discussion controllers, and the 12-token envelope.
- **Tablet/phone concept:** persistent context collapses into a labeled section sheet or compact index; the first screen retains identity plus a clear publication continuation, not every desktop rail squeezed vertically.
- **Primary implementation pressure:** `ReaderArchiveBlock` currently owns every placement inline; its canonical render functions need extraction into primitives without moving the hook/controllers.
- **Why this is more than a skin:** it changes the navigation model, information hierarchy, first viewport, region persistence, and secondary-surface flow while keeping identical capabilities.

### Direction 2

- **Product tension solved:** immediacy and editorial importance. It would let the current or featured publication lead, with archive context available around the reading stage rather than before it.
- **First viewport emphasis:** an active/featured work stage, its author/topic/reading promise, and a clear path into the rest of the publication catalogue.
- **Likely region moves:** Featured becomes the principal stage; Works/topics become contextual browsing; curator/notes/references become supporting context; archive identity frames the stage rather than consuming the main canvas first.
- **Must remain singular:** the same runtime, normalized work objects, `work` URL coordinate, ReaderView paging/Focus, save/share/edit/archive actions, dialogs, Resource access, discussion, and DS tokens.
- **Tablet/phone concept:** phone starts with one publication promise and a compact switch into archive/context rooms; tablet may pair stage and contextual index without nesting independent uncontrolled scrollers.
- **Primary implementation pressure:** integrate `ReaderView` and the stage without duplicating its body, timers, presence/discussion fetch, or confusing stage selection with Focus modal state and Back history.
- **Why this is more than a skin:** it changes entry sequence, reading transition, emphasis, browse/return flow, and the relationship between publication and archive context.

These are prompts, not blueprints or names. Claude Design retains creative authority and must give both directions distinct user-facing names and semantic intent.

## 21. Claude Design handoff packet

**Gate:** do not begin this handoff until R-01 is closed and its production projection/browser floor passes. After closure, use the current repo plus this recon/evidence packet as authority.

Claude Design must return:

1. One corrected/verified Reader alternative-layout blueprint covering canonical plus two alternatives.
2. One standalone interactive HTML design spec for Alternative A.
3. One standalone interactive HTML design spec for Alternative B.
4. Exact 1440, 1280, 1024, 768, 390, 320, and 200%-zoom compositions for both.
5. State boards covering Archive, Saved, References, Curator, Archived, member Profile, create/edit Composer, open Work, Ink/Paper, Focus, discussion, loading, refreshing/stale, empty, scoped/fatal failure, offline, permission denial, dirty draft, long/short/book/hostile content, file upload, and confirmation/text-note overlays.
6. A component placement/reuse map tied to §6’s real components and classifications.
7. Navigation, URL/back, scroll ownership, paging, focus containment/restoration, transition, keyboard, pointer/touch, and reduced-motion behavior.
8. Long-content, empty/error/permission behavior and a clear statement of what moves versus what remains singular.
9. Exact consumption of the same eight-surface/12-coordinate Design Studio envelope in both alternatives, including Featured’s protected status and discussion’s protected semantics.
10. Implementation notes preserving one shared runtime and the future real recipe-aware Creator selection seam in §18.

Claude Design instructions:

- Visually render/inspect the canonical Reader when possible; use supplied screenshots for grounding, not as sole authority.
- Preserve canonical as the third option and create two structurally different alternatives—not two reskins.
- Do not add capabilities, backend fields, permissions, routes, states, or Design Studio coordinates.
- Do not remove or silently strand any current capability. A lower-priority capability may move to a labeled drawer, sheet, tab, popover, overlay, or secondary room.
- Do not turn Design Studio into a layout selector and do not copy Channel Hub layouts; only use its selection architecture as precedent.
- Name both layouts with clear user-facing names and semantic intent. The recommended canonical ID is not a name for either alternative.
- Design all seven targets deliberately; do not produce desktop-first leftovers.
- Explicitly identify one main landmark and one scroll owner per state, launcher clearance, Focus behavior, and how Work `section/topic/work` history returns.
- Treat owner/member authority, official/archive/curator identity, discussion semantics, Resource grants, drafts, and 12-token envelope as frozen inputs.

## 22. Implementation pressure points for the later Opus pass

The later implementation should be one continuous Opus execution with internal checkpoints, but only after the blocker closure and Claude Design deliverables are accepted.

1. **Host extraction without runtime duplication.** Move `useReaderRuntime`, design-style resolution, Paper state, global overlays, and shared refs above a static Reader layout registry. Extract the current inline canonical renderers into a canonical root with small reviewable diffs (`readerArchiveBlock.jsx:151-185,231-827`).
2. **Stable root contract.** Pass grouped `{server, semantic, presentation, actions}` plus shared primitives; do not invent parallel action buses, DOM events, or per-root normalization. Existing command registry dispatch is already singular (`reader-stabilization.spec.ts:593-647`).
3. **CSS isolation.** Split shared Reader tokens/state primitives from canonical geometry. Each root gets a scoped layout stylesheet and launcher-gutter geometry; shared Focus/Dialog/a11y rules remain common. Prevent alternative selectors from mutating canonical output.
4. **Exactly one root and fail-closed registry.** Absent resolves canonical; unknown present renders typed unavailable. Lazy loaders are static literals and never accept a module path from stored data.
5. **Creator/server generalization.** Add recipe-aware catalogs and exact Reader validator/flag projection while leaving Channel Hub behavior byte-stable. Non-Reader recipes omit and reject Reader layout fields. Persist only in existing JSONB through the atomic create path.
6. **End-to-end selection proof.** Create actual Reader Verses under all three choices; verify response, `recipeState.layoutKey`, reload, deep link, runtime root, one request/timer ledger, and same DS binding/tokens.
7. **State and authority parity.** Run every owner/member/destination/extreme board through all roots; verify no layout-specific server calls, role inference, raw Resource URL, visibility change, or lost dirty draft.
8. **Accessibility/responsive certification.** Repeat seven-target overflow/launcher/focus/touch/reduced-motion/axe floors and interaction journeys for all roots, including layout switching only at creation/reload—not live remounting of dirty runtime state.
9. **Blocker sequencing.** R-01 should be a narrow preceding closure, not hidden inside visual implementation. R-02/R-03 may be separately scheduled unless design exposes a dependent path.

Suggested internal checkpoints: blocker green → host/canonical parity → registry/unknown handling → Alternative A → Alternative B → Creator/server persistence → three-layout DS/state/a11y/request certification → report. No migration is expected.

## 23. Test/build/evidence index

| Verification | Outcome | Interpretation |
|---|---|---|
| Active browser floor: 8 Reader spec files | 270 total; 266 passed in four-worker run; exact 4 failures passed 4/4 isolated | All unique assertions pass when geometry/navigation tests are uncontended; concurrency failures are isolated, not concealed |
| Evidence-only primary state/geometry capture | 6 checks passed across the full and isolated coarse runs | Primary destinations, profile, composer, Work/discussion/Focus, loading/empty/scoped/fatal states retained; observational geometry exposes R-11 |
| Backend/static contract floor | 10 files; 284 embedded assertions passed after required `.env` rerun | Runtime, metadata’s current contract, catalog/compiler, participation, work adapter, both Shape Contracts, default binding, Apply, DS certification |
| Direct discussion projection proof | Reproduces omission/rejection | Current metadata test’s “safe keys” assertion codifies the omission instead of catching it (`readerMetadataContract.mjs:176-185`) |
| Frontend production build | Passed; 2,380 modules; 21.02s | Bundle compiles; existing large-chunk warnings retained |
| Historical deep-recon specs | 3 passed / 3 failed / 13 skipped before removal of transient traces | Stale generic feed mocks; classified R-04, not used as current authority |

Evidence entry point: [evidence-index.md](./reader-alternative-layouts-recon-evidence/evidence-index.md).

Key ledgers:

- [Baseline](./reader-alternative-layouts-recon-evidence/baseline.txt)
- [Verification summary](./reader-alternative-layouts-recon-evidence/verification-summary.md)
- [Request ledger](./reader-alternative-layouts-recon-evidence/request-ledger.md)
- [Computed style/region summary](./reader-alternative-layouts-recon-evidence/computed-style-region-summary.md)
- [Shape Contract ledger](./reader-alternative-layouts-recon-evidence/shape-contract-ledger.json)
- [Discussion projection proof](./reader-alternative-layouts-recon-evidence/discussion-projection-proof.json)
- Raw measurements: `closeout/measurements.ndjson` and `responsive-a11y/measurements.ndjson`
- Seven-target canonical captures: `closeout/archive-{1440,1280,1024,768,390,320}.png` and `closeout/zoom-200-archive.png`
- Primary destination/state captures: `states/`; Work/Focus/content extremes: `closeout/`; Studio frames: `design-studio/`

## 24. Fixed / partially proven / deferred / blocker classification

### Fixed

None. This was a read-only recon. No product defect, source, contract, or data was changed.

### Fully proven

- Recipe identity, compiler/block/shell entry, one-region/full-bleed behavior, one canonical runtime mount, and current destination topology.
- Active owner/member authority derivation, writer capabilities, visibility/lifecycle semantics, Resource Core boundary, URL/history/draft ownership, request/timer/batching behavior.
- Canonical typography/geometry/scroll layers and all seven responsive targets, including long identity, Work/Focus, 200% reflow, touch, reduced motion, focus, contrast, and axe floors.
- Frozen predecessor and exact active successor identity: 8 surfaces, 12 coordinates, 6 presets, all frames, literal previews, allowlisted token projection, default binding, and Apply convergence.
- Channel Hub’s actual layout-selection precedent and the narrow future Reader seam, including fail-closed unknown behavior and non-applicability to other recipes.

### Partially proven

- Discussion presentation, threading, preview, paging placement, and focus interaction pass with the typed fixture; production reachability is **not** proven and is contradicted by R-01.
- Browser `visitor` visuals exist in fixtures, but production nonmember entry is denied; no public Reader layout state is sanctioned.
- Compound archive/curator editors validate and render correctly in success/rejection tests, but cross-endpoint partial commit convergence is not proven (R-02).
- Document overflow, launcher collision, and touch-box floors are proven, but compact mast label containment fails and is explicitly recorded as R-11.
- The compatibility `VerseReaderBlock` still exists, but it is not the canonical recipe root and was not treated as alternative-layout material.

### Deferred

- Claude Design’s names, complete blueprints, and interactive HTML specifications.
- Reader layout catalog/registry, canonical root extraction, two alternative roots/styles, real Creator selector/review row, server validation/instance flag projection, retired-ID policy implementation, and three-layout certification.
- Separate cleanup of historical recon tests, stale docs/comments, compatibility scrim, compound editor convergence, and platform chunking.
- Canonical compact-mast label containment/non-overlap fix and a dedicated regression assertion (R-11).

### Blocker

R-01: `projectReaderMetadata` must safely project `discussionEnabled` and an end-to-end service test must prove that raw enabled metadata reaches list/item projection and the discussion route. Required closure verification: `readerMetadataContract`, canonical runtime, participation contract plus a projection-aware service test, Reader participation/closeout/responsive browser floors, successor Shape Contract, Design Studio certification, and production build.

### Audit mismatches

- Historical docs paths and Vault activation prose differ from current authority.
- Brief prose about unknown Channel Hub layout fallback differs from shipped typed-unavailable behavior.
- Token-projection comment says 11 while the active successor is 12.
- Metadata “safe keys” test passes while codifying the discussion omission; browser discussion tests pass only because fixtures provide a richer shape.

## 25. Final readiness verdict and exact stop statement

**RED / READER_LOGIC_NOT_STABLE**

No production source was modified. No backend or database logic was changed. No contract, hash, registry, preset, preview, or control was changed. No Creator selection was implemented. No migration, binding, seal, deploy, commit, push, or live mutation occurred. Only this report and the named evidence directory were written.

The exact next authorized step is the named R-01 discussion-projection blocker closure and its verification—not Claude Design or alternative-layout implementation. After that closure passes, the next step is Claude Design using §21; do not proceed automatically.
