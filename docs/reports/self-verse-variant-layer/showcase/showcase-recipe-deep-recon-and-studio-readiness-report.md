# Showcase Gallery / Showcase Wall deep recon and Design Studio readiness

**Execution:** forensic recon only  
**Date:** 2026-08-07  
**Repository:** `/home/iamnaym0ri/projects/rora`  
**Git baseline:** `5bc6ef1b4caf5bcc91bd9ee9a7c723d627d00acf` (`bug fixes and complete reader verse binding + seal`)  
**Product implementation changes:** none  
**Live mutation / feed / upload calls:** none  
**Durable artifacts:** this report and the sanitized evidence summaries in `showcase-deep-recon-evidence/`

The pre-existing modification to `docs/parking3.md` belongs to the user and was not changed by this recon.

## 1. Executive verdict — RED

**RED — material authority, privacy, and data-integrity failures make visual polish and a Shape Contract premature.**

This is not a judgment on the composition. The gallery-spine concept, wall/works/detail/materials composition, compiler identity, metadata projection, same-Verse Resource validation, Resource Core shelf, seven Command actions, and much of the responsive shell are real and worth protecting. The RED grade comes from executable behavior:

1. Feature/unfeature silently sends no visibility. The shared update service therefore defaults an existing Members or Private work to `public`.
2. Showcase has no recipe-specific publication authority. Any active Verse member can create a Showcase work, set `featured`, and attach guessed active same-Verse Resource IDs. The server protects neither owner-only publication nor featured state.
3. The server does not require Showcase metadata in a Showcase Verse. Generic posts can enter the wall and are rendered as fallback “works”; a generic update can replace and erase the Showcase metadata object.
4. Main work media does not use Resource Core. It is uploaded to the world-readable `rora-media` bucket and projected as a permanent public URL even when the post is Members or Private.
5. “Feature one work” has no singleton invariant. Production currently contains four works and all four are featured; the UI simply picks one by sorting.
6. Work updates are author-owned generic RPC updates, while the frontend exposes management controls to cohost/mod/resource managers. The result is the inverse of a reliable manager model: an ordinary member can publish/edit their own work, while a non-author manager can see controls but cannot reliably edit the owner’s work.

The minimum responsible sequence is therefore logical closure first, then owner-directed product/UX closure, then the final mutable ledger and Design Studio contract/certification. No Showcase Shape Contract should be frozen from the current behavior.

### Readiness summary

| Domain | Grade | Why |
|---|---:|---|
| Recipe/catalog/compiler identity | GREEN | One exact recipe emits one full-bleed `showcaseWall` renderer. |
| Work metadata shape/projection | YELLOW | Useful typed sub-object and safe ID-only projection, but invalid input is often silently coerced/dropped. |
| Work publication/edit authority | RED | Membership is mistaken for publication authority; no target-Verse fence before generic author update. |
| Work visibility/media privacy | RED | feature toggle can publicize a post; main media bytes are always public. |
| Featured semantics | RED | No singleton, manager, transaction, or concurrency invariant. |
| Sets/Series | YELLOW | Honest as a derived text facet, not as a Set lifecycle/product. Claims exceed implementation. |
| Studio Materials | GREEN/YELLOW | Resource Core lifecycle and access are sound; UI hides load errors and unavailable attachments. |
| Sharing/public visitor story | RED | links are copied, but feed/detail routes require authentication and an active Verse subaccount. |
| Setup | YELLOW | Five data predicates exist; two acknowledgement tasks can complete falsely. |
| Desktop composition | GREEN/YELLOW | Strong baseline with some state/composition defects. |
| Tablet/phone/accessibility | RED/YELLOW | unnamed tablet navigation, retained scroll position, missing phone About route, 320 overflow, and modal/form semantics. |
| Performance/media delivery | RED/YELLOW | two initial browser requests, but the feed request is a heavy mutating social-feed path and images use originals. |
| Design Studio readiness | NOT ELIGIBLE | No contract, registry entry, binding, preview/control/preset catalog, or stable authority semantics yet. |

## 2. Exact recipe identity and source topology

### 2.1 Canonical identity

| Coordinate | Current value |
|---|---|
| Archetype key | `gallery_showcase` |
| Recipe key | `showcase_wall` |
| Display/user-facing name | `Showcase Wall` |
| Recipe version | `1` |
| Catalog version on real instances | `2` |
| Shell kind | `showcaseWall` |
| Default surface | `feed`, labeled `The Wall` |
| Mode | only `wall` |
| Default variant | `artist_portfolio` |
| Other variants | `studio_lookbook`, `exhibition_wall` |
| Default starter | `starter_portfolio_wall`; the live instances use `starter_studio_lookbook` |
| Navigation model | `gallery-spine` |
| Region policy | `one_region`, center role `showcase` |
| Work primitive | generic Verse post plus `metadata.showcase` |
| Work Feed V2 posture | `image_dominant` / `masonry` / `gallery`, sorted `latest` |
| Materials primitive | Resource Core `verse.library` (`scope_type=verse`, null `scope_id`) |

Primary catalog authority is `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:1414-1661`. Product-facing catalog copy is in `builderPresentationCatalog.cjs:621-676`. The compiler emits exactly one `showcaseWall` block at `compiler.cjs:748-790`.

### 2.2 Runtime topology

```text
Creator builder config
  -> diversity catalog recipe/variant/starter
  -> template compiler
  -> compiled payload: one showcaseWall block
  -> blockPayload registry
  -> ShowcaseWallBlock (full bleed)
       -> GET /verses/feed?limit=48&contentFamily=image_dominant&sort=latest
       -> GET /verses/:id/resources?scope_type=verse
       -> local Wall / Works / Sets / Materials / About state
       -> local Work View / Composer state

Work create/edit/feature
  -> generic multipart aesthetic post routes
  -> shared verseService generic post path
  -> rora_posts media + metadata.showcase

Studio Material
  -> Resource Core routes/services
  -> verse_resources + Resource links/storage authority
  -> fresh access resolution when opened
```

Frontend owners:

- Renderer registration: `rora-frontend/src/blocks/blockPayload.js:54,155`.
- Full-bleed routing: `rora-frontend/src/Verse.jsx:60-82`.
- Product surface: `rora-frontend/src/blocks/features/showcaseWallBlock.jsx`.
- Composer: `.../showcase/ShowcaseComposer.jsx`.
- Work detail: `.../showcase/ShowcaseWorkView.jsx`.
- Materials shelf: `.../showcase/ShowcaseMaterialsShelf.jsx`.
- Adapter/view model: `.../showcase/showcaseWork.js` and `showcaseMedia.js`.
- Styling: `rora-frontend/src/verse-showcase.css`.
- Command provider: `rora-frontend/src/commands/providers/showcaseCommands.js`.

Backend owners:

- Routes: `backend-logic/verseArch/verseController.js:338-365`.
- Generic feed/post service: `backend-logic/verseArch/verseService.js`.
- Showcase metadata contract: `backend-logic/verseArch/recipes/showcaseMetadata.js`.
- Generic post RPC/model boundary: `backend-logic/verseArch/verseModel.js` plus live `create_verse_post`, `get_verse_post`, and `update_verse_post` functions.
- Materials: `backend-logic/verseArch/resources/*`.
- Setup persistence: `verse_setup_tasks`, `verseService.completeVerseSetupTaskHandler`.

### 2.3 Recipe-instance and production truth

The identity shape is `verse_recipe_instances(id UUID, verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, recipe_version, catalog_version, status, design_profile, runtime_flags, ...)` with a partial unique rule of one `status='active'` instance per Verse.

Safe production SELECTs found two matching rows:

| Verse | Verse lifecycle | Instance UUID | Instance lifecycle | Variant / mode / starter | Design Studio |
|---:|---|---|---|---|---|
| 195 (`caser`) | active, `invite_only` | `0984a339-2338-45eb-9137-491fa9f6aecb` | active | `studio_lookbook` / `wall` / `starter_studio_lookbook` | `runtime_flags.designStudio` absent; no binding |
| 208 | archived, legacy config | `282b2d61-43d0-40e9-9a88-8aa530e5b3ef` | **still active** | `studio_lookbook` / `wall` / `starter_studio_lookbook` | no binding |

Verse 208 is an archived certification artifact and must not be treated as an enterable runtime binding. Its active recipe-instance status is stale lifecycle residue.

### 2.4 Shape Contract, registry, and binding state

Showcase has:

- no Shape Contract source;
- no frozen contract version/hash;
- no production registry descriptor;
- no preview loader or recipe renderer registration;
- no control catalog or preset catalog;
- no Verse binding or seal;
- no default binding policy entry.

The production registry recognizes Channel Hub v1/v2 and Reader v1/v2 only. The default binding policy likewise contains only Channel Hub and Reader. This is correct for the current stage; the gap is readiness, not a broken registration.

### 2.5 Sources and evidence method

Architecture authority read for this recon included:

- root `AGENTS.md` and this execution brief;
- `docs/variant-layer-docs/variantContext.md`;
- `docs/blueprint.md`;
- `docs/variant-layer/DECISIONS.md`;
- current Config Core, Resource Core, recipe-instance, Command, Creator/compiler, registry, binding, and presentation sources;
- the Resource support recon/current-state reports;
- all Showcase Phase 0–6 reports, compiler report, live proof source, browser specs, and tracked screenshots;
- the completed Reader recon as a report-structure and modern Variant-Layer reference, not as Showcase product precedent.

Evidence priority was current executable source and tests, then safe runtime aggregates, then historical prose. Production inspection used SELECT-only Supabase reads. No API feed was called because the current GET writes impressions and may write feature backfills. No private Material body, signed URL, exact Resource title, storage path, or personal profile value was recorded. Mutation behavior was established from source, live function definitions, existing tests, and disposable mocked browser probes; it was not exercised against production.

## 3. Promise-to-reality matrix

| Capability promised | Source of claim | Current handler/source | Server authority | Durable owner | Frontend surface | Test/evidence | Verdict |
|---|---|---|---|---|---|---|---|
| Dedicated gallery wall, not generic feed chrome | catalog product promise; compiler | compiled `showcaseWall`; `ShowcaseWallBlock` | entry/auth only | compiled payload + posts | Wall | compiler contract + browser | **WORKING_AS_DESIGNED** |
| Image-first work creation | catalog, composer, setup | generic create route + `ShowcaseComposer` | any active member; not owner-only | public media object + `rora_posts` | New Work | helper/source/browser only | **AUTHORITY_SECURITY_DEFECT** despite working happy path |
| Work title/statement/medium/year/series/credits | catalog + composer | `metadata.showcase` normalizer/projection | same weak create/edit boundary | `rora_posts.metadata.showcase` | composer/detail/cards | 106 metadata assertions | **WORKING/PARTIAL** |
| Advanced client/location/dimensions/process/order fields | composer | same metadata contract | same weak boundary | `metadata.showcase` | progressive disclosure/detail | metadata + adapter tests | **WORKING_AS_DESIGNED** |
| Metadata-only edit preserves image | phase reports + composer copy | resends prior `mediaMeta`; merge branch | author-only generic RPC | post media JSON | Edit Work | source/helper/live historical happy path | **WORKING_AS_DESIGNED** for the UI path |
| Omitted Showcase update preserves metadata | phase 1 report/comment | only true when `meta.showcase` exists; otherwise generic metadata replacement branch | author-only | post metadata | direct API | source contradiction | **AUDIT_MISMATCH / LOGIC_DEFECT** |
| “Feature one work” | setup/catalog/preview | boolean per post; `pickFeatured` sorts and picks first | any member can set on own create/update; UI manager gate only | each post JSON | hero/detail/composer | production has 4/4 featured | **AUTHORITY_SECURITY_DEFECT / OWNER_DECISION_REQUIRED** |
| Series labels group works | catalog | free-text `showcase.series`; exact-string facets | work writer | post JSON | Sets strip/page | adapter tests | **WORKING_AS_DESIGNED** as labels |
| Sets are rooms/collections/boards | nav, Command wording, capability `boards` | no Set entity, CRUD, order, detail, URL, share, or archive | none | none | derived Sets filters | source | **UNIMPLEMENTED_CLAIM** |
| Studio Materials shelf | catalog/screens | Resource Core list/open flows | Resource Core membership/visibility/manager authority | `verse_resources` + storage | Wall preview/Materials/detail | 128 + 27 + 23 Resource tests; live aggregate | **WORKING_AS_DESIGNED** with UI gaps |
| Files/PDFs/images/links/text notes | materials copy/filters | Resource Core types and fresh access | Resource Core | Resource Core | shelf filters | resource contracts | **WORKING_AS_DESIGNED** |
| Attach Materials to Works | composer/history | Resource IDs in `metadata.showcase` | validates active/clean/same-Verse, not actor access | post JSON references Resource rows | composer/detail | metadata tests | **PARTIAL**; relation is metadata only |
| Private Materials stay protected | materials copy | list filtering + fresh `/access` | Resource Core | private/public bucket by Resource visibility | shelf/detail | private/moderation contracts | **WORKING_AS_DESIGNED** |
| Private/member Work is protected | composer visibility choices | post visibility filters metadata, but main image is public storage | generic feed/RPC | post row + public object | work surfaces | source/live bucket aggregate | **AUTHORITY_SECURITY_DEFECT** |
| Public visitors can view the wall | Command/share copy; older reports | feed/item routes require auth and `ensureSubaccount` | active membership/subaccount | none | visitor-mode mock | mocked only | **UNIMPLEMENTED_CLAIM / AUDIT_MISMATCH** |
| Share Wall copies an accessible visitor link | action/setup | copies current origin+pathname | no accessibility/preflight authority | clipboard only | Wall/About/Command | source/browser mocked | **PARTIAL / UNIMPLEMENTED_CLAIM** |
| Share Work deep link | history/Work View | emits existing public-post share intent with `focusPostId` | public-post share gate; runtime still auth/member | share payload, no Showcase URL state | Work View/hero | mocked deep-link test | **PARTIAL** |
| Direct reload preserves Work View | “deep link” claim | consumes then deletes `focusPostId`; local view state only | feed item access | none | Work View | source/browser | **LOGIC_DEFECT** for durable navigation |
| Artist/About reflects owner profile | About copy | artist derives from featured/first work author; bio is wall statement | feed projection | post author + compiled UI | spine/About | source | **UNIMPLEMENTED_CLAIM** |
| Wall statement is editable in Command design/settings | About/setup copy | wall subtitle from compiled builder `tagline/description`; no Showcase statement writer | generic Config path has stale `showcase` allowlist | compiled config | About/setup | source/live flags | **STALE_LEGACY_PATH** |
| Palette/design controls work | catalog/Command copy | CSS pins nearly all values; accent alone inherits `--rora-accent` | legacy builder/config, not DS | CSS + compiled theme | all | CSS archaeology | **UNIMPLEMENTED_CLAIM / DS GAP** |
| Seven bounded Command actions | historical reports | provider and wall event switch match exactly | role filtering only; eventual operations keep their own authority | none/local navigation | Command Panel | 45 contract assertions + browser | **WORKING_AS_DESIGNED**, legacy event bridge |
| Five data-backed + two acknowledgement setup tasks | historical reports | five local predicates; two immediate persisted acknowledgements | setup endpoint owner-only | `verse_setup_tasks` | setup strip | source/live rows | **PARTIAL**; two false-positive paths |
| Showcase-specific starter materials | pack registry | opt-in official owner-only text pack in `verse.library` | owner/cohost/mod import | Resource Core + import provenance | general resource pack flow, not wall setup | 56 pack assertions | **WORKING_AS_DESIGNED**, not Creator auto-seeding |
| Showcase is MVP complete/GREEN | phase 5/6 reports | current source/runtime | contradicted by above | n/a | n/a | recon | **AUDIT_MISMATCH** |

## 4. Complete capability map

### 4.1 Wall

Working:

- full-bleed one-region recipe surface with fixed gallery spine and caption strip;
- compiled Verse name as wall title and tagline/description as statement;
- featured hero chosen deterministically from sorted works;
- wall work/series/material counts;
- setup strip for management-capable viewers;
- Materials preview and compact artist strip;
- truthful empty and feed-error states with retry;
- Share Wall copies a URL or displays it if clipboard fails.

Partial/broken:

- “Now Showing” is derived from active or first featured work, not durable exhibit state;
- multiple featured works are silently collapsed to one hero;
- work count is only the first 48 visible feed rows;
- identity can be determined by a member-authored featured work;
- wall statement has no in-recipe writer;
- resource-list failure is converted into an empty shelf;
- setup dismissal is local component state and returns on reload.

### 4.2 Works

Implemented operations: create, list, detail, edit own post, change visibility in composer, attach/detach Resource IDs, add/remove a series string, set display order, feature/unfeature, share a public work.

Absent: delete, archive, restore, draft lifecycle, history, optimistic concurrency, idempotency key, transactional upload rollback, rendition management, load-more/pagination UI, manager edit of another author’s work.

The supported metadata fields are exactly:

`kind`, `title`, `statement`, `medium`, `year`, `series`, `credits`, `featured`, `displayOrder`, `publishedAt`, `resourceIds`, `coverResourceId`, `client`, `location`, `dimensions`, and `processNote`.

Bounds are 200 title, 1,200 statement/process note, 120 medium/series/client/location/dimensions, 20 year, 500 credits, and 50 Resource IDs. React text rendering prevents stored markup from executing in the audited surfaces. Unknown keys are stripped, long values truncated, invalid dates/orders coerced, and bad Resources dropped; those silent transformations are safe structurally but can produce misleading “saved” outcomes.

### 4.3 Sets / Series

The canonical stored term is **Series**: a free-text string on each Work. The product-facing **Sets** surface is a derived grouping of non-empty Series strings.

It has:

- exact-string grouping;
- derived counts;
- a slug-like local filter key;
- a horizontal set strip and filtered works view.

It does not have:

- a Set/Series entity or identifier;
- create/edit/delete/archive of a container;
- set description/cover/owner;
- work ordering within a set beyond global work ordering;
- set ordering;
- empty sets;
- set detail URLs, reloadable navigation, or sharing;
- permissions independent of editing a Work.

Therefore “Series labels group works into a Set” is a reasonable presentation shorthand. “Sets are rooms,” `boards` capability, and richer collection semantics are not implemented.

### 4.4 Featured

`featured` is a boolean on every Work. Current sorting orders featured works before unfeatured, then uses display order/date. The Wall chooses the first sorted featured row. The database allows zero, one, or many. There is no replacement transaction and no concurrency protection.

Production proves “many”: all four current works are featured. The intended invariant cannot be inferred safely. Owner decision is required between:

- exactly zero-or-one featured work, atomically replaced;
- a featured collection where the hero uses the first ordered member;
- no featured state and a purely ordered lead work.

### 4.5 Studio Materials

A Studio Material is a normal same-Verse Resource Core object shown with recipe-specific labels. Supported visible categories are:

- files/PDFs/images;
- external links;
- text notes.

They are not duplicated into Showcase storage. A material may be reused across Works by repeating its Resource ID. Resource Core owns creation, manager authority, visibility, storage bucket choice, signed access, archive/removal, moderation, audit, pack import, and cleanup. Showcase owns only the relationship IDs and presentation.

### 4.6 About / Artist

Current meaning:

- artist name/avatar = featured Work author if meaningful, otherwise first Work author, otherwise wall title;
- About “bio” = wall statement, not subaccount bio;
- no profile links, profile overlay, profile editor, or owner-specific identity query;
- no global-account fields are read directly by Showcase.

The feed author projection can contain `displayName`, `username`, and `pfp`. Production profile data has keys including `name`, `displayName`, `username`, `bio`, `pfp`, and `banner`, but Showcase does not read the owner profile directly. This is a boundary mismatch, not a request to import Channel Hub’s profile product.

### 4.7 Sharing

- **Share Wall:** copies the current Verse route without capability token, invitation, access check, or public landing semantics.
- **Share Work:** allowed by the Showcase UI only for a post whose visibility string is `public`; delegates to the platform share intent.
- **Set share:** absent.
- **Material share:** absent; opening a Material re-resolves access through Resource Core.
- **Deep link:** `focusPostId` may open Work View on first entry, but the block removes the parameter with `replaceState`; all section/work/composer state is otherwise local.

### 4.8 Setup

| Task | Completion source | Truthfulness | Persistence |
|---|---|---|---|
| Add a wall statement | click navigates to About and immediately acknowledges | false-positive; no statement edit required | owner-only `verse_setup_tasks` |
| Publish first work | `works.length >= 1` | partial; a generic fallback post counts | derived then persisted |
| Add work details | title plus one detail field | good for a real Work | derived then persisted |
| Feature one work | any visible `featured` work | does not enforce “one” | derived then persisted |
| Add a material | any visible Resource | type/content neutral but real | derived then persisted |
| Create a series | any non-empty Series facet | real as label, not container | derived then persisted |
| Share the wall | click calls clipboard and immediately acknowledges | false-positive if copy/access fails | owner-only `verse_setup_tasks` |

The completion endpoint is correctly owner-gated, validates the task key against the compiled manifest, upserts idempotently, and writes an audit event. The false positives originate in frontend predicates/actions, not the setup persistence authority.

### 4.9 Creator

Creator selects archetype, recipe, variant, starter, name/tagline/description, and legacy design defaults. Compiler output truthfully establishes the wall shape and labels. It does **not** create Works, Sets, or Materials. Suggested object lists are copy/data hints only.

An official `showcase-wall-starter-kit@1.0.0` exists. It is an opt-in, Showcase-specific, owner-only text template pack for wall statement, bio, credits, press/licensing/process/exhibit notes. It writes normal local Resource Core rows. It is not automatically imported by the Showcase starter, and the Wall does not distinguish pack resources from any other Verse-library resource.

### 4.10 Command

The historical seven commands still exist and match the wall event handler exactly:

| Command | Handler/effect | Role declaration | Current verdict |
|---|---|---|---|
| `showcase:new-work` | `new-work` -> local Composer | owner | wired; server create is weaker than declaration |
| `showcase:open-works` | local Works section | everyone | wired |
| `showcase:open-sets` | local Sets section | everyone | wired to derived Series facets |
| `showcase:open-materials` | local Materials section | everyone | wired |
| `showcase:add-material` | opens Command Resources create flow | mod | wired; Resource Core remains authority |
| `showcase:share-wall` | copies wall route | everyone | wired but accessibility promise is partial |
| `showcase:view-setup` | restores setup strip | owner | wired |

The bridge is a `window` event (`rora:showcase-action`), so it is legacy transport rather than a Runtime Model. It should eventually become recipe runtime actions, but it is not itself a current blocker.

## 5. Data and writer graph

### 5.1 Durable domains

| Domain | Current owner |
|---|---|
| Recipe identity/config | `verses.builder_config`, compiled payload/manifest, `verse_recipe_instances` |
| Works/media metadata | generic `rora_posts` row plus JSON media and `metadata.showcase` |
| Main work bytes | public Supabase `rora-media` object; no Resource row |
| Series | string inside each Work’s `metadata.showcase` |
| Featured | boolean inside each Work’s `metadata.showcase` |
| Material | Resource Core `verse_resources`, storage, links, moderation, audit |
| Work–Material relation | Resource IDs array inside Work JSON |
| Setup | `verse_setup_tasks` |
| Artist identity | Work author projection plus compiled wall text; no Showcase profile state |
| Presentation | mostly hardcoded CSS plus one inherited accent |

### 5.2 Reachable writers and race posture

| Writer | Route/caller | Authority | Transaction/idempotency | Competing-writer/race posture |
|---|---|---|---|---|
| Work create | `POST /verses/aesthetic/posts/create`, Composer/direct client | auth + active subaccount only | upload(s), then RPC insert; no shared transaction or idempotency | duplicate submits create duplicate public objects/posts; upload may orphan if validation/insert fails |
| Work edit/media replace | `POST /verses/aesthetic/posts/update` | generic RPC author fence | upload(s), whole-row update; no CAS | last writer wins; old/new media cleanup absent |
| Feature toggle | same update route | frontend `canManage`; server author fence only | optimistic local state, then whole-row update | can publicize work; many featured; concurrent toggles/order lost |
| Generic post update | same route without `meta.showcase` | author fence | whole metadata replacement | can remove Showcase metadata despite source comment |
| Series/add/remove/reorder | Work edit | same as work edit | no entity transaction/CAS | exact-string duplicates/case drift; global order races |
| Resource attachment | Work create/edit | any permitted post author; same-Verse active/clean validation | IDs embedded in same post write | invalid IDs silently drop; no relational FK/tombstone |
| Material create/edit/archive/restore/access | Resource Core routes/Command | Resource Core manager/access policy | Resource Core lifecycle/audit/storage rules | correct authority; Showcase refresh depends on event/refetch |
| Official pack import | Resource pack routes | owner/cohost/mod | import ledger, duplicate gate, compensation | bounded and provenance-stamped |
| Setup task | `POST /verses/:id/setupTasks/:key/done` | owner-only | idempotent upsert + audit | predicates can be wrong before a correct write |
| Wall title/tagline | Creator/generic config writers | Config Core/builder authority | config revision rules where used | compiler reads generic `name/tagline/description`; stale `builder_config.showcase` allowlist is not consumed by wall compiler |
| Profile fields | platform profile writers | profile/subaccount authority | outside Showcase | Showcase does not read owner profile directly |
| Feed “read” side effects | `GET /verses/feed` | active viewer | feature backfill writes + async impressions | a page view is not read-only; repeated opens generate writes |

No Work create/edit/feature mutation writes an explicit Showcase audit event. The generic embedding job is enqueued after create, but it is unrelated to Showcase integrity.

### 5.3 Critical writer facts

- Files upload before Showcase context/metadata validation and before the post RPC (`verseService.js:12507-12510`; update at `12822-12824`).
- Uploaded media uses `getPublicUrl` from `rora-media` (`shared/mediaUpload.js:5-27`).
- Create defaults missing visibility to public (`verseService.js:12719`).
- Update also defaults missing visibility to public (`verseService.js:13024`).
- Feature toggle sends `showcase.featured` and media but omits visibility (`showcaseWallBlock.jsx:417-430`).
- Showcase create logic only runs if `rawShowcaseCreate` exists (`verseService.js:12585-12600`). There is no `SHOWCASE_METADATA_REQUIRED` equivalent.
- Update reads an existing post by user/post ID but never proves it belongs to the requested Showcase Verse (`verseService.js:12866-12897`). The live RPC is author-fenced but not Verse-fenced.
- The live `create_verse_post` RPC is a security-definer insert without recipe-role checks; `update_verse_post` matches post ID plus author user ID and accepts no Verse target for its predicate.

## 6. Authority and privacy matrix

“Delegated manager” below means cohost/mod/admin-like roles the frontend or Resource Core recognizes. Showcase itself defines no canonical publication role.

| Capability | Verse owner | Delegated manager | Ordinary active member | Unauthenticated / inactive | Foreign Verse actor |
|---|---|---|---|---|---|
| Enter/feed/detail | yes | yes if active | yes if active | **no**; routes require auth/subaccount | no target membership/subaccount |
| Read Public Work metadata | yes | yes | yes | no anonymous route | no |
| Read Members Work metadata | yes | expected yes through active-member feed RPC | expected yes | no | no |
| Read Private Work metadata | author/visibility-aware RPC | not generally unless author/authorized | own author row only | no | no |
| Read main image bytes after URL known | **yes, public URL** | **yes** | **yes** | **yes** | **yes** |
| Create Work | yes | **yes** | **yes — defect** | no | no without target membership |
| Set `featured` during own create | yes | **yes** | **yes — defect** | no | no |
| Edit own Work | yes | yes | **yes — likely unintended** | no | source-proven foreign target context gap for same author |
| Edit another author’s Work | no via author RPC unless same user | frontend may show controls, RPC denies | no | no | no |
| Feature another author’s Work | owner only if author | frontend may show control, RPC denies | no UI | no | no |
| Attach same-Verse active clean Resource ID | yes | yes | **yes on own Work, even if Resource not list-visible** | no | foreign Resource IDs dropped |
| Open attached Resource | Resource Core policy | Resource Core policy | visibility policy | no | no/existence-hidden |
| Create/manage Material | Resource Core manager | permitted Resource manager roles | no unless separately capable | no | no |
| Share Wall URL | UI available | UI available | UI available | cannot open wall unauthenticated | link does not grant access |
| Share Work | UI only if `public` | same | same | recipient still needs route access | link does not grant membership |
| Complete setup | yes | no server-side | no | no | no |

### 6.1 Authority defects

**A. Publication has no server role policy.** `ensureSubaccount` proves only that a membership-aware subaccount exists. In contrast, Reader immediately resolves owner publication authority. Showcase has no analogous check.

**B. Management capability is borrowed from Materials.** `canManage = managerByRole || viewerCanManage`, where `viewerCanManage` is returned by a Resource list. The same boolean exposes Work edit/feature/composer/setup controls even though Work RPC authority is author-based and setup is owner-only.

**C. Foreign target Work fence is missing.** A request in Showcase Verse A can name the same user’s post ID from Verse B. The service fetches/updates by user and post, not by target Verse. This was not exploited against production; it is a source- and live-function-proven missing predicate.

**D. Resource attachment validation protects topology, not actor visibility.** This prevents cross-Verse and removed/moderated attachments and never returns signed URLs, which is good. It does not stop an ordinary Work author from attaching a guessed owner-only Resource ID. The Resource remains protected on open, but the association/count may reveal that an ID is valid.

### 6.2 Adversarial input posture

| Probe class | Current behavior |
|---|---|
| Unknown Showcase keys | silently stripped |
| Overlong text | silently truncated |
| Markup/script text | stored as text and React-escaped in audited surfaces |
| Invalid number/date | coerced to null/fallback |
| Foreign/missing/archived/moderated Resource | silently dropped; no URL projected |
| Resource visibility above actor | may attach by ID; open still denied by Resource Core |
| Direct mutation without owner role | succeeds for an active member’s own Work |
| Arbitrary media type | backend multipart layer permits image/video types; recipe does not enforce exactly one still image |
| Duplicate request | no idempotency; duplicate media/post possible |
| Stale request | no revision/CAS; last whole-row write wins |

No live adversarial writes were attempted. Production has only one active owner membership on the active Showcase Verse, so a live member exploit would also have required unauthorized state creation.

## 7. Resource lifecycle map

### 7.1 Main Work media — parallel public path

```text
browser file
  -> multipart memory upload (up to route limits)
  -> uploadToBucket(rora-media, verse/<type>/posts/<user>)
  -> permanent public URL + storagePath
  -> post.media JSON
  -> feed/detail direct URL
  -> original image in hero/cards/detail
```

Properties:

- not a Resource Core Resource;
- no Resource visibility or signed-access policy;
- no rendition/thumbnail identity;
- no delete/archive/restore lifecycle;
- no cleanup on failed post validation/write;
- no cleanup on replace;
- update accepts client-supplied existing URL objects;
- post visibility protects the row, not the byte URL.

The create route allows up to ten middleware files; the shared upload configuration permits types including GIF/MP4/WEBM and multiple files. The composer chooses one `image/*`, but direct clients can bypass that intent. Copy says PNG/JPG/WEBP while the browser accepts all image MIME types.

### 7.2 Studio Materials — Resource Core path

```text
Resource manager / official pack
  -> Resource Core schema + authority
  -> verse_resources row scoped to Verse library
  -> public or private storage according to Resource visibility/type
  -> visibility-filtered list projection
  -> Work stores only Resource IDs
  -> user opens Material
  -> Resource Core rechecks viewer and returns fresh public/signed access
  -> archive/remove/moderation hides it
```

Properties:

- same-Verse active/clean attachment validation;
- private files use protected storage and fresh signed access;
- member/owner-only Resources are filtered or existence-hidden;
- text/link/file/image/PDF types are supported;
- pack imports are local copies with provenance and compensation;
- a Resource can be reused across many Works.

Showcase-specific UI gaps:

- failed list request becomes `[]`, indistinguishable from an empty shelf;
- archived/removed/denied attached IDs disappear with no “unavailable material” tombstone;
- relation integrity is JSON-based, so deletion leaves stale IDs;
- link/text presentation has no Work-level availability explanation.

### 7.3 Safe production resource evidence

Active Verse 195 has four active, moderation-clean Materials: one file and three text resources; two are members-only and two owner-only. No private body, title, URL, storage key, or signed access value was read or recorded. All four Works use public-bucket main media. This proves Resource Core is doing its job for Materials while main Work media bypasses it.

## 8. Frontend architecture and UX audit

### 8.1 View/state architecture

`ShowcaseWallBlock` owns local state for `view` (`wall|work|compose`), `section` (`wall|works|sets|materials|about`), active Work, series filter, setup dismissal, toast, and text-note overlay. Network state is local component state. Command uses a window-event bridge. There is no recipe Runtime Model, route model, shared cache, abort/stale-response owner, or mutation invalidation layer beyond explicit refetch.

Consequences:

- browser Back does not navigate Work -> prior section or Composer -> prior view;
- refresh loses Works/Materials/About section and active Work;
- a shared `focusPostId` is consumed then removed;
- `onComposerSaved` refetches the whole Work list and then fetches the new item again;
- Command/material events can refetch Resources, but other work writers have no centralized invalidation;
- errors are split: Works has retry, Resources silently empties, deep-link failure silently falls back.

### 8.2 Surface audit

| Surface | Working | Defect/gap |
|---|---|---|
| Wall | strong mast/hero/grid/material/artist composition; empty/error states | multiple-feature ambiguity; artist source; false visitor/share promise; retained scroll |
| Works | framed grid, metadata plaques, visibility owner tags | 48 cap/no pagination; generic posts accepted as Works; originals only |
| Sets | useful Series grouping/filter | no entity/lifecycle/detail/share; terminology overclaim |
| Work Detail | image, metadata, attachments, edit/feature/share | incorrect manager affordance; local/deleted URL state; opens at retained scroll offset |
| Materials | filters, empty/loading, add/open | errors swallowed; tab semantics incomplete; unavailable attachment invisible |
| About | wall/artist summary and stats | profile claim false; design/settings claim stale |
| New/Edit Work | progressive disclosure, media preservation, validation copy | unlabeled fields, inaccessible file input, no draft preservation/idempotency, weak server authority |
| Text note | readable overlay | not a dialog; no focus trap, Escape, focus restoration, or accessible name relationship |
| Setup | compact, persistent completion | two false acknowledgements; dismissal not persistent; data predicates inherit Work/Featured defects |

### 8.3 Scroll and navigation defect

The route’s actual vertical scroller is `.sw-scroll` (`verse-showcase.css:121`). `openWork` resets `window.scrollTo`, not that element (`showcaseWallBlock.jsx:339-344`), and Composer does not reset either scroller. Browser evidence shows Work View and Composer opening midway down on tablet and phone after the Wall has been scrolled:

- `docs/recipes/showcase-wall/reports/phase6_screenshots/workview-long-phone-390.png`;
- `.../workview-long-tablet-port-820.png`;
- `.../composer-phone-390.png`.

The screenshots visibly omit their own top/title/primary fields because the old inner `scrollTop` was retained. The historical suite checked presence and horizontal overflow, not initial viewport position.

### 8.4 Responsive matrix

| Width/state | Result |
|---|---|
| 1440 desktop | stable full spine; browser suite pass |
| 1280 desktop | stable; browser suite pass |
| 1024 tablet landscape | icon spine breakpoint not yet active until 980; suite pass |
| 820 historical tablet | icon spine; layout generally stable, but New Work footer visibly clips and nav loses names |
| 768 recon tablet | overflow/collapse probe passed |
| 720×450 200%-zoom equivalent | overflow/collapse probe passed; semantic/name issues remain |
| 430/390/360 phone | bottom tabs and no document overflow in existing suite |
| 320 recon phone | **failed** element overflow scan: a horizontal Set card reached x=340 and a counter x=324 in a 320px viewport |

The 320 Set rail is deliberately horizontally scrollable, so document width remains bounded, but the brief’s element-clipping probe still identifies content outside the viewport. It needs an owner/UX decision on whether partial next-card peeking is intentional at the narrow floor; the counter escaping the edge is not useful.

Additional responsive findings:

- At `<=980px`, `.lab` and counts are `display:none`; the icon buttons have no `aria-label`.
- The 74px tablet spine contains a full text “New work” button, producing visible clipping.
- At phone width the bottom navigation contains Wall, Works, Sets, and Materials only. About is omitted with no equivalent route, so artist/About information is not navigationally reachable.
- Phone grid remains two columns at 320px, tightening plaques and controls.
- Work detail/composer use one column on phone, but retained inner scroll defeats the intended reading order.

### 8.5 Loading, denial, and content stress

Existing browser fixtures cover empty owner/visitor, one/many works, public/member/private rows, long Work title/statement/credits, no Materials, populated Materials, feed failure, Work detail, Composer, and owner/member/mock-visitor surfaces. Important missing executable states are denied/removed Material tombstones, failed Composer upload after selection, duplicate/stale submits, true unauthenticated entry, inactive membership, foreign Verse IDs, and multiple-feature concurrency.

### 8.6 Evidence boards and limits

| Surface | Existing executable viewport evidence | Recon conclusion |
|---|---|---|
| Wall | 1440, 1280, 1024, 820, 768, 720×450 zoom equivalent, 430, 390, 360, 320 | broad; 320 element-overflow failure |
| Works | desktop navigation/grid interaction; Wall frames at all matrix widths | no dedicated Works screenshot at every width |
| Sets/Series | local navigation and Set rail in Wall fixture | no Set entity or full Set detail state exists to capture |
| Work Detail | 1440, 820, 390 long-content screenshots | retained-scroll defect visible at 820/390 |
| Studio Materials | 1440, 820, 390; empty desktop | populated/empty covered; denied/removal/outage presentation missing |
| About | source/manual desktop composition and owner screenshot anchor | no dedicated automated tablet/phone board; phone route absent |
| New Work | 1440, 820, 390 | retained-scroll and form-a11y defects; no 320 dedicated board |
| Edit Work | same component/source and metadata-preservation contracts | no separate browser state for failed edit/replacement/concurrency |

| State | Evidence status | Result |
|---|---|---|
| Empty gallery / first use | browser owner + mock visitor | working presentation; visitor authority mock is not real |
| One / many Works | adapter/browser fixtures | working within 48-row cap |
| Featured / unfeatured | helper/browser | rendering works; authority/invariant unproven |
| Public / Members / Private | mocked browser + source/live aggregates | metadata filtering path exists; main byte privacy fails |
| No Series / populated Series | adapter/browser | working as derived facets |
| No Materials / populated Materials | browser + Resource contracts | working; load error conflates with empty |
| Missing/denied/removed Material | Resource contracts only | server safe; Showcase UI state absent |
| Loading / feed failure | browser | working for Works; Resource error absent |
| Permission denial | Resource contracts | no Showcase Work HTTP denial suite |
| Long content | browser screenshots | wraps, but scroll/composition defect remains |
| Duplicate/stale/concurrent mutation | source analysis only | unsafe/unimplemented |

## 9. Accessibility result

**Result: FAIL for current certification.** This is independent of the authority RED grade.

### 9.1 Automated Axe evidence

A disposable Axe 4.12.1 probe scanned the real compiled Showcase runtime with mocked data at Wall desktop, Composer desktop, Work Detail desktop, and Wall tablet 820. The probe itself passed and was removed after capture. Detected violation classes:

1. `button-name` (**critical**) — all five tablet spine navigation buttons have no discernible name because their label spans are `display:none`.
2. `nested-interactive` (**serious**) — `.sw-feat` is a focusable `role=button` containing actual Open/Share/Edit buttons.
3. `color-contrast` (**serious**) — multiple 7.5–10px spine/caption labels render at approximately 2.77:1 against the dark surfaces, below 4.5:1.

Axe did not detect the missing visible-form-label relationship because placeholders/text adjacency can evade some automated heuristics; manual semantic inspection does.

### 9.2 Keyboard journey evidence

A disposable Playwright keyboard probe used Enter/arrow/Escape without mouse clicks against the same real renderer fixture:

| Journey | Result |
|---|---|
| Spine Works -> Works | Enter works |
| Work card -> Work Detail | Enter works |
| Back to Wall | Enter works; focus falls to `body` instead of restoring |
| New Work -> Composer | Enter works; Title receives initial focus |
| Composer file picker | zero visible/focusable file inputs |
| Cancel Composer | works; focus falls to `body` instead of restoring |
| Material filter ArrowRight | does not move to the next `tab` |
| Text Material -> note overlay | Enter opens it |
| Escape note overlay | does not close it |

The temporary probe was removed after capture. This proves several native-button paths work while also proving the focus, file-picker, tabs, and dialog failures.

### 9.3 Manual semantic findings

- Composer field captions are `<div class="cl">`, not associated `<label>` elements. Inputs/textareas have no `id`/`htmlFor` or `aria-label`.
- Required Title/Image fields do not expose `required`, `aria-required`, `aria-invalid`, or error `aria-describedby`.
- Errors are not `role=alert` or live regions.
- File inputs are `display:none` inside visual labels, preventing a reliable keyboard file-picker target.
- Visibility buttons expose a generic group but not pressed/selected state.
- Featured hero nests focusable controls in a focusable composite; key activation and child clicks compete.
- Materials filters use `tablist/tab` but have no `tabpanel`, `aria-controls`, roving tab index, or arrow-key behavior.
- Text note scrim has no `role=dialog`, `aria-modal`, accessible label, focus containment, Escape close, or focus restoration.
- Wall/Works/Set/Material/About/Work/Composer switches do not move focus or announce the new view.
- Opening Work/Composer resets the wrong scroller and can leave keyboard/screen-reader users at unrelated visual content.
- Phone has no About navigation.
- Several micro-labels are extremely small even apart from contrast.
- Images use the Work title as alt text, which is a reasonable baseline, but empty/missing images expose only a visual icon with no equivalent explanation.

Reduced-motion CSS exists for skeleton/spinner animation, but transition reduction is incomplete. The 720×450 zoom-equivalent overflow scan passed, not the semantic checks.

## 10. Performance and request ledger

### 10.1 Initial/open/action request counts

| User event | Showcase-originated requests | Notes |
|---|---:|---|
| Initial Wall mount | 2 | Work feed + Resource list in parallel; shell/entry requests are outside the block |
| Switch Wall/Works/Sets/About/Materials | 0 | local state/filter only |
| Open Work already in first 48 | 0 | local object |
| Cold `focusPostId` not in list | +1 | `/verses/feed/item` |
| Open text/link Material | 0 | text body/local URL after list projection |
| Open file/PDF/image Material | +1 | fresh Resource `/access`, then browser file request |
| Create/edit/feature Work | 1 mutation | create/edit then full refetch; saved create may add item fetch |
| After successful create/edit | +1 or +2 | whole feed refetch, then detail fetch for returned ID |
| Add Material | Command/resources flow | followed by resource-changed list refetch |

There is no per-card Material access N+1 on Wall mount. Resource IDs are joined locally against one Resource list. That is worth protecting.

### 10.2 Feed request cost

The single Work request is not a cheap Showcase query. `/verses/feed` is the legacy personalized social-feed engine:

- manifest and behavior resolution;
- active subaccount and membership lookup;
- self-Verse post pool and followed-user query;
- author privacy/subaccount/settings queries;
- moderation filtering;
- candidate pool up to **2,600** for `latest`;
- feature, taste, social, and impression inputs;
- optional feed feature backfill writes;
- async impression inserts on every GET;
- final recipe metadata/visibility enrichment query.

The block asks for 48 and has no load-more. A Wall with more than 48 visible Works silently truncates counts, Sets, featured candidates, and Works. `Cache-Control: no-store` prevents browser reuse. This is a product correctness and performance problem, not merely an optimization opportunity.

No live feed request was made during recon because this GET writes impressions and can backfill features.

### 10.3 Media delivery

- Hero image is eager and uses the original public URL.
- cards are `loading="lazy"` but still request originals;
- Work Detail reuses the original;
- no `srcset`, `sizes`, stable width/height, rendition identity, or thumbnail service;
- upload route permits files up to shared route limits, so a 48-card Wall can expose a very large byte/memory budget;
- absent intrinsic dimensions can cause layout shift before CSS aspect containers settle.

Safe production aggregates found four Work media references in the public bucket, currently collapsing to one distinct storage path. That small live sample does not mitigate the unbounded original-media design.

### 10.4 Build size evidence

`npm run build` passed with Vite’s chunk warning. Notable output:

- main CSS: 1,455.94 kB (218.28 kB gzip);
- vendor JS: 982.56 kB (271.42 kB gzip);
- main JS: 2,707.45 kB (701.99 kB gzip);
- Design Studio runtime chunk: approximately 200 kB.

These are application-level bundles, not all attributable to Showcase, so they are recorded as context rather than a Showcase-only defect.

## 11. Test ledger

All pre-existing test assertions remained unchanged.

| Command/suite | Result | What it proves / does not prove |
|---|---:|---|
| `node tests/showcaseMetadataContract.mjs` | 106/106 pass | normalizer/merge/projection/resource-ID helper; not HTTP authority |
| `node tests/showcaseBackendWiringContract.mjs` | 8/8 pass | source strings/wiring; its “omission preserves” assertion does not execute generic update branch |
| `node tests/showcaseCatalogCompilerContract.mjs` | 63/63 pass | identity, catalog, compiler output |
| `node tests/showcaseWorkAdapterContract.mjs` | 37/37 pass | adapter/sort/facets, including generic fallback |
| `node tests/showcaseCommandsContract.mjs` | 45/45 pass | exactly seven provider/handler actions |
| `node tests/resourcePacksContract.mjs` | 56/56 pass | compatible Showcase pack/Resource import definitions |
| `node tests/verseResourcesContract.mjs` | 128/128 pass | shared Resource Core schema/authority/lifecycle |
| `node tests/verseResourcePrivateStorageContract.mjs` | 27/27 pass | private storage/fail-closed access |
| `node tests/verseResourceModerationContract.mjs` | 23/23 pass | moderation/existence hiding/removal filtering |
| `npm run build` | pass | production build; chunk-size warning only |
| Phase 5 + Phase 6 Playwright specs | 29/29 pass in 4.2m | real renderer/compiler against mocked APIs; not live auth/server authority |
| Disposable Axe recon probe | 1/1 harness pass | found three violation classes; not a certification pass |
| Disposable keyboard journey probe | 1/1 harness pass | native nav/card/open paths pass; focus restoration, file picker, tab arrows, and Escape fail |
| Disposable 768 / zoom-equivalent / 320 viewport probe | 2 pass, 1 fail | 768 and 720×450 clean; 320 Set/counter overflow failure |
| Safe production SELECTs | pass | fleet/aggregate/runtime facts only; no feed or mutations |

Expected warning/error logs inside Resource Core contract tests exercised mocked failure branches and did not represent suite failures.

### Missing test floor

There is no Showcase HTTP/service authority suite for:

- owner versus active member create;
- manager versus non-author edit/feature;
- visibility preservation during feature;
- foreign Verse post ID;
- true anonymous/inactive entry;
- duplicate/stale mutation;
- multiple-feature replacement/concurrency;
- upload rollback/orphan cleanup;
- main image privacy;
- denied/removed attached Resource UI;
- keyboard/focus journeys.

Historical live proof does not fill those gaps: it directly used service-role RPCs around one real user and public fake media, not authenticated multipart HTTP for owner/member/visitor classes.

## 12. Finding ledger

| ID | Class | Severity | Surface | Evidence | Owner/source | User impact | Closure dependency |
|---|---|---:|---|---|---|---|---|
| SW-R01 | AUTHORITY_SECURITY_DEFECT / DATA_PERSISTENCE_DEFECT | **BLOCKER** | Feature | toggle omits visibility; update defaults `public` | block 417-430; service 13016-13045 | featuring a private/member Work publishes its row | typed mutation must preserve server value |
| SW-R02 | AUTHORITY_SECURITY_DEFECT | **BLOCKER** | Create/Featured | any active member reaches create and controls featured | service 12504,12579-12742; live RPC | unauthorized publication/curation | owner decides publisher roles; server policy |
| SW-R03 | AUTHORITY_SECURITY_DEFECT / LOGIC_DEFECT | **HIGH** | Work identity | Showcase guard only runs when metadata supplied; generic fallback renders | service 12585-12587; adapter contract | non-Works contaminate gallery; metadata can be erased | require recipe metadata/context |
| SW-R04 | AUTHORITY_SECURITY_DEFECT | **HIGH** | Edit | post target fetched/updated by author+ID without target Verse predicate | service 12866-12897; live RPC | same author can target a foreign Verse post | atomic target-verse fence |
| SW-R05 | AUTHORITY_SECURITY_DEFECT / UI_UX_DEFECT | **HIGH** | Manager controls | Resource management boolean exposes Work management; RPC is author-only | block 182-205; live RPC | controls fail for managers; members retain write ability | canonical capability map |
| SW-R06 | AUTHORITY_SECURITY_DEFECT | **BLOCKER** | Work media | public `rora-media` URL regardless of Work visibility | upload helper; production aggregate | private/member image leaks when URL known | owner media policy + Resource authority/backfill |
| SW-R07 | DATA_PERSISTENCE_DEFECT | **HIGH** | Upload/create/edit | upload precedes validation/write; no cleanup/replacement lifecycle | service 5232-5263,12507+,12822+ | orphaned public bytes; duplicates | transactional/compensating media design |
| SW-R08 | LOGIC_DEFECT | **MEDIUM** | Media type | server accepts multiple/video formats, client copy promises still image | controller 359-362; upload helper | malformed/non-gallery Work media | typed file/count/MIME validation |
| SW-R09 | OWNER_DECISION_REQUIRED / LOGIC_DEFECT | **HIGH** | Featured | boolean many; production 4 of 4; copy says one | catalog/setup + live aggregate | arbitrary hero, unsafe concurrency | owner selects zero/one/many semantics |
| SW-R10 | UNIMPLEMENTED_CLAIM | **HIGH** | Sets | only free-text facets; capability says boards/rooms | adapter/catalog/Command | owner expects lifecycle that does not exist | terminology/scope decision |
| SW-R11 | UNIMPLEMENTED_CLAIM / AUDIT_MISMATCH | **HIGH** | Visitor/share | routes require auth/subaccount; visitor tests are authenticated mocks | controller 338-342; tests | copied link does not grant visitor access | public/invite-only product decision |
| SW-R12 | LOGIC_DEFECT / UI_UX_DEFECT | **MEDIUM** | Deep link/history | local state; `focusPostId` deleted | block 525-548 | reload/back/share state is not durable | URL state decision |
| SW-R13 | UNIMPLEMENTED_CLAIM | **HIGH** | Artist/About | derives from Work author; copy says profile | block 285-290, About copy | wrong artist identity if member Work leads | owner identity boundary |
| SW-R14 | STALE_LEGACY_PATH / DS GAP | **HIGH** | Wall statement/design | About claims Command settings; CSS pins values; stale config allowlist | block 805; CSS 42-59; config registry 90-123 | task/action sends owner to no truthful editor | identity writer decision before DS |
| SW-R15 | LOGIC_DEFECT | **MEDIUM** | Setup | statement/share acknowledge on click, not outcome | block 453-479 | false completion persists | real predicate/action result |
| SW-R16 | UI_UX_DEFECT / RESPONSIVE_DEFECT | **HIGH** | Work/Composer | resets window, not `.sw-scroll`; screenshots open mid-view | block 339-355; CSS 121; screenshots | primary content/actions hidden on open | correct scroll/focus ownership |
| SW-R17 | ACCESSIBILITY_DEFECT | **HIGH** | Tablet nav | five icon-only buttons have no names | Axe `button-name`; CSS 415-424 | screen-reader users cannot navigate | aria labels/semantic nav |
| SW-R18 | ACCESSIBILITY_DEFECT | **HIGH** | Featured hero | focusable role button contains buttons | Axe `nested-interactive`; block 124-149 | ambiguous focus/activation | composition semantics |
| SW-R19 | ACCESSIBILITY_DEFECT | **HIGH** | Composer/modal/tabs | labels, errors, file input, dialog, focus, tabs incomplete | source/manual audit | keyboard/screen-reader journeys fail | bounded a11y pass |
| SW-R20 | ACCESSIBILITY_DEFECT | **MEDIUM** | Spine/caption | 2.77:1 microcopy/status contrast | Axe `color-contrast` | unreadable small metadata | token/readability pass |
| SW-R21 | RESPONSIVE_DEFECT | **MEDIUM** | Tablet spine | full text New Work clips in 74px rail | regenerated/historical 820 screenshot | unclear/broken primary action | responsive composition |
| SW-R22 | RESPONSIVE_DEFECT / UNIMPLEMENTED_CLAIM | **HIGH** | Phone About | bottom tabs omit About | block 611-624 | About/artist details unreachable by nav | owner decides phone destination |
| SW-R23 | RESPONSIVE_DEFECT | **MEDIUM** | 320 Sets | Set card to x340 and counter to x324 | disposable viewport probe | narrow-screen clipping/peek ambiguity | narrow-floor rule |
| SW-R24 | PERFORMANCE_DEFECT / LOGIC_DEFECT | **HIGH** | Work list | heavy mutating generic feed; cap 48; no pagination | block 225-244; service 10107-10705 | slow/wasteful; incomplete counts/sets/hero | recipe read model/query |
| SW-R25 | PERFORMANCE_DEFECT | **HIGH** | Images | originals, no renditions/srcset/dimensions | WorkArt/Hero/Detail | large bandwidth/memory/layout shift | canonical media authority/renditions |
| SW-R26 | UI_UX_DEFECT | **MEDIUM** | Materials | list error swallowed; stale IDs invisible | block 249-259,550-555 | denial/outage looks empty; context disappears | explicit Resource states |
| SW-R27 | DATA_PERSISTENCE_DEFECT | **MEDIUM** | Validation | truncation/coercion/Resource drops are silent | metadata normalizer | UI reports save with lost/changed input | typed reject/result contract |
| SW-R28 | STALE_LEGACY_PATH | **MEDIUM** | Builder config | top-level `showcase` mutation allowlist not consumed by compiled wall | mutation registry; compiler 754-770 | duplicate apparent authority/no-op writes | retire/translate decision |
| SW-R29 | STALE_LEGACY_PATH | **LOW** | Archived fleet | Verse archived while recipe instance stays active | production SELECT | registry/audits may misclassify live fleet | lifecycle cleanup, no runtime binding |
| SW-R30 | DESIGN_STUDIO_READINESS_GAP | **HIGH** | Variant Layer | no contract/registry/binding/previews/controls/presets | registry/default policy + live flags | not bindable or sealable | logical/product closure first |
| SW-R31 | AUDIT_MISMATCH | **HIGH** | Historical certification | service-role/public happy path + authenticated API mocks called role/privacy proof | phase 5/6 artifacts | false confidence in security/public access | replace with real authority tests |

## 13. Old-report audit mismatches

| Older claim | Current evidence | Reconciliation |
|---|---|---|
| Showcase was MVP-complete/GREEN | blockers SW-R01/R02/R06 and production multi-feature state | historical status is superseded |
| Owner/member/visitor permissions were proven live | live script used service-role RPC and one user; browser “visitor” calls `mockAuthenticatedApi` and returns a fabricated null subaccount | role proof was not an authenticated server proof |
| Anonymous visitor can browse public Wall | both feed and feed-item routes require auth and an active subaccount | never executable in current routes |
| No private content leaks | Materials do not leak, but main Work image bytes are public and feature can publicize post visibility | claim conflated Resource IDs with all media |
| Feature replacement works safely | historical script toggled an already-public post and explicitly passed public visibility | it did not test member/private preservation or singleton replacement |
| Omitted Showcase metadata on update preserves it | code comment/report say so; generic fallback branch rebuilds metadata without Showcase | source comment is stronger than executable branch |
| Exactly one featured Work leads | data model permits many; production has four | UI picks first, does not enforce one |
| Setup tasks are honest | statement completes by opening About; share completes before clipboard/access result | two acknowledgement claims are false positives |
| Wall statement/palette can be edited in Command | no Showcase statement/design command; compiled UI uses generic name/tagline and CSS is pinned | stale legacy copy/path |
| Artist details reflect profile | artist comes from featured/first Work author and statement | never fully implemented |
| Sets/rooms/boards are supported | only Series text facets exist | capability/copy overstates labels |
| No responsive clipping | suite did not check initial inner scroll; 820 footer visibly clips; 320 recon fails element overflow | prior horizontal-document check was too narrow |
| Accessibility passed | no Showcase Axe suite; recon finds critical unnamed buttons and serious violations | prior score was not certification evidence |
| Metadata is validated | shape is normalized, but many invalid/oversized values are silently altered | “validated” must not imply typed rejection |
| Work image is safely handled with Resource support | only attachments use Resource Core; main image is legacy public media | two lifecycles were conflated |

## 14. Protect these

- Exact recipe identity and one-region/full-bleed compiler branch.
- Distinct gallery-spine composition rather than social feed chrome.
- `metadata.showcase` as a bounded recipe-owned sub-object on existing post state, unless closure selects a dedicated mutation projection.
- Safe top-level projection of scalars and Resource IDs only—never signed Material URLs.
- Same-Verse active/moderation-clean Resource attachment check.
- Resource Core as the sole owner of Studio Material types, visibility, storage, access, archive/restore, moderation, audit, and pack import.
- One batched Resource list and fresh file access only on open; no per-card signed URL N+1.
- Metadata-only edit’s preservation of existing media on the supported Composer path.
- Progressive disclosure in the Composer.
- Work cards/detail, Materials filters, empty Wall, and feed-error/retry states.
- Exactly seven bounded Command actions; do not invent unrelated recipe commands.
- Setup endpoint’s owner gate, manifest task-key validation, idempotent upsert, and audit.
- Opt-in official Showcase starter kit as local Resource Core content, not parallel seed storage.
- CSS scoping under `.sw` and one inherited accent until the final contract replaces literals deliberately.
- Recipe distinction: do not import Channel Hub social/profile features or Reader publishing machinery merely for symmetry.

## 15. Fix before polish

1. Define and implement canonical server publication/management roles for Work create/edit/feature, including target Verse and target recipe fences.
2. Replace generic feature/update behavior with a typed mutation that preserves visibility server-side, validates ownership/capability, and applies the chosen featured invariant atomically.
3. Require Showcase metadata for Work creation inside an active Showcase Verse and prevent generic updates from erasing it.
4. Resolve main Work media authority. If Members/Private Works remain supported, bytes must use protected Resource/media authority with a migration/backfill strategy. If all Works are intentionally public, remove misleading private/member choices and enforce public-only server-side.
5. Add idempotency/duplicate protection and upload compensation/cleanup proportional to the chosen media design.
6. Add executable service/HTTP tests for owner/member/manager/anonymous/inactive/foreign actors before calling the authority fixed.
7. Make Work list/read recipe-specific and complete: no impression/backfill writes, explicit pagination, accurate counts/facets, and no generic fallback rows.
8. Correct setup predicates only after Work/Featured/Statement/Share semantics are canonical.

The scroller, phone About, accessible names, and form/dialog semantics are high-value but should follow the authority/media decisions so the UI is not polished around false capabilities.

## 16. Owner decisions required

1. **Who may publish?** Owner only, owner+delegated curator, or all members? “Active member” cannot remain an accidental answer.
2. **Who may edit whose Work?** Author-owned portfolio, Verse-curated wall, or explicit grants?
3. **What is Featured?** Zero-or-one lead Work, ordered featured collection, or first-by-order without a boolean?
4. **Are Works allowed to be Public/Members/Private?** If yes, main media needs protected delivery. If no, make Showcase a public-work product and remove false choices.
5. **Is an unauthenticated public Wall part of MVP?** If no, replace “visitor/public/share” copy with invitation/member truth. If yes, define public entry and direct-link behavior.
6. **Are Sets just Series facets?** Recommended minimum is to call both “Series” or both “Sets” and explicitly keep them label-derived. A real Set entity is a separate product commitment.
7. **What owns the wall statement?** Generic Verse tagline/description, a Showcase-specific identity object, or an owner profile field?
8. **Whose artist identity is shown?** Verse owner/studio identity, lead Work author, or per-Work authors? Production is currently single-author, but server permits member authors.
9. **How deep is About?** Compact owner/studio card only, or a route to an existing profile surface? No new social profile is implied.
10. **Should Work detail/section state be URL-addressable?** Needed for reliable Back/reload/share semantics.
11. **Is partial next-Set peeking intentional at 320px?** If retained, counter/control placement still needs containment.
12. **Are official starter Materials opt-in only?** Current pack content is recipe-specific and reasonable; automatic Creator import would be a new birth-time decision and should not be inferred.
13. **Should the stale builder `showcase` config surface be retired or translated?** Do not keep an unused apparent statement authority alongside Design Studio.

## 17. Polish later

After logical closure and owner decisions:

- correct `.sw-scroll` reset, focus placement, and focus restoration;
- make section/Work navigation coherent with Back and reload;
- add tablet button names and fix clipped New Work treatment;
- restore phone access to About;
- fix Composer labels, required/error semantics, file input, visibility state, and draft-preserving error UX;
- split Featured hero’s parent click target from its child action buttons;
- implement real tabs or use ordinary filter buttons;
- make text note a proper dialog;
- raise contrast and reconsider 7.5–10px microcopy;
- expose Resource load/denied/removed states and retry;
- decide and correct 320 Set overflow;
- tune whitespace, Work detail proportions, and long-content composition;
- add stable image aspect/intrinsic dimensions and rendition-aware responsive sources;
- add a complete keyboard/Axe/touch/zoom certification matrix.

## 18. Design Studio readiness appendix

This is an inventory, not a mutable ledger and not permission to expose a value.

### 18.1 Current presentation coordinate inventory

| Coordinate family | Current source | Readiness class | Notes |
|---|---|---|---|
| Global background/canvas | hardcoded `--bg`, `--wall`, CSS literals | POSSIBLE_MUTABLE_CANDIDATE | must preserve dark-gallery readability or explicitly allow light preset |
| Spine/panel/elevated surfaces | hardcoded local tokens | POSSIBLE_MUTABLE_CANDIDATE | surface roles are semantically useful |
| Text/dim/faint/line colors | hardcoded local tokens | POSSIBLE_MUTABLE_CANDIDATE | contrast bounds required |
| Red-dot accent | `--rora-accent` fallback | POSSIBLE_MUTABLE_CANDIDATE | only current live inherited design coordinate |
| Sage/slate/warn/danger/brass statuses | hardcoded semantic literals | FIXED_STRUCTURAL or bounded semantic candidate | never arbitrary without state contrast terms |
| Display/body/mono/UI families | hardcoded Space Grotesk/Spectral/JetBrains Mono/Inter | POSSIBLE_MUTABLE_CANDIDATE | catalog typography selection is mostly ignored today |
| Mast type scale/spacing | literals/clamp | POSSIBLE_MUTABLE_CANDIDATE | responsive bounds needed |
| Gallery spine width/nav model | CSS 214px -> 74px -> bottom tabs | RESPONSIVE_STRUCTURAL_RULE | navigation destinations/identity fixed; width may be bounded later |
| Picture rail/hanging motif | CSS literals/pseudo-elements | POSSIBLE_MUTABLE_CANDIDATE | recipe-defining motif, likely preset-level not free control |
| Featured hero min-height/scrim/type | literals | POSSIBLE_MUTABLE_CANDIDATE | must preserve action/readability and media semantics |
| Work grid columns/gaps/masonry offsets | CSS | RESPONSIVE_STRUCTURAL_RULE | structure fixed by viewport; bounded density/gap candidates |
| Work frame/matte/border/shadow/radius | CSS literals | POSSIBLE_MUTABLE_CANDIDATE | strong preset coordinate family |
| Work image 4:5 card ratio | CSS | UNRESOLVED_OWNER_DECISION | affects art cropping; not automatically mutable |
| Work Detail grid/frame/sidebar | CSS | RESPONSIVE_STRUCTURAL_RULE | product structure, not content control |
| Sets rail/card treatment | CSS | POSSIBLE_MUTABLE_CANDIDATE | Set semantics must close first |
| Material row/icon treatments | CSS + semantic type colors | POSSIBLE_MUTABLE_CANDIDATE | type/visibility semantics remain fixed |
| Artist/About card | CSS plus product-derived identity | PRODUCT_LOGIC + possible presentation | identity source must close before preview |
| Buttons/chips/borders | shared-looking but hardcoded `.sw-*` | POSSIBLE_MUTABLE_CANDIDATE | needs interaction-state contract |
| Caption strip | hardcoded fixed structure | POSSIBLE_MUTABLE_CANDIDATE | content/Now Showing logic fixed separately |
| Composer/modal | hardcoded recipe CSS | FIXED_STRUCTURAL initially | authoring UI should not be casually themed before a11y closure |
| Wall name/statement/Work content/Materials | compiled/product data | CONTENT | never Design Studio presentation values |
| Work visibility/Featured/permissions | server product state | PRODUCT_LOGIC | explicitly excluded from design controls |
| Breakpoints and phone destination changes | CSS media queries | RESPONSIVE_STRUCTURAL_RULE | require contract terms and preview frames |
| catalog `designDefaults` and `allowedDesignControls` | server catalog | LEGACY_PRESENTATION_STATE | mostly no-op against pinned CSS |
| top-level `builder_config.showcase` writer | Config Core allowlist | LEGACY_PRESENTATION_STATE | apparent owner state not consumed by renderer |

### 18.2 Candidate surface catalog

A future contract would need truthful preview surfaces for at least:

1. `verse_shell` / wall plane;
2. gallery spine + phone tab bar;
3. mast/identity/statement;
4. setup/picture rail;
5. featured Work;
6. Works grid/frame/plaque;
7. Series/Sets rail;
8. Materials shelf and visibility/type states;
9. artist/About card;
10. Work Detail;
11. a whole-composition preview across desktop/tablet/phone.

Composer can remain a fixed structural authoring surface in the first contract unless the owner explicitly includes authoring chrome.

### 18.3 Infrastructure fit

Existing global control kinds can express likely Showcase coordinates without a new global control type:

- solid/surface/palette color controls;
- typography family and weight controls;
- spacing, length, and number ranges;
- radius and shadow presets;
- boolean toggles for strictly presentational motifs;
- enum/select/segmented controls for bounded frame or density choices.

Existing Channel Hub and Reader patterns can be reused architecturally:

- recipe-specific Shape Contract source plus v2 extension if later needed;
- production registry descriptor and renderer compatibility entry;
- lazy per-surface preview loaders;
- deterministic fixture factory and whole-composition preview;
- semantic resolver/runtime projection;
- preset catalogs with independent preset identity;
- dry-run/Apply/rollback/binding/seal lifecycle.

No new platform architecture or control kind appears necessary. Showcase will need new recipe-specific preview renderers/fixtures and preset families. Candidate preset directions—not commitments—could be Graphite Gallery, Slate Studio, and Midnight Exhibition. Variant (`artist_portfolio`, `studio_lookbook`, `exhibition_wall`) must not be conflated with a visual preset.

### 18.4 Contract exclusions and responsive terms

Fixed/product-owned coordinates should include:

- recipe/surface identity and navigation destinations;
- Work/Series/Material content and metadata;
- visibility, authority, featured semantics, setup truth, and Resource access;
- the fact that Work media and Materials have defined authority owners;
- structural breakpoint recomposition and minimum readable/touch/contrast constraints;
- error/loading/denied semantics;
- no social engagement chrome.

Responsive contract terms will be required for spine-to-tabbar recomposition, card column floors, Work Detail stacking, Set overflow, caption visibility, About reachability, and text/control contrast at zoom.

### 18.5 Activation blockers

Do not begin contract freeze/registration/binding until:

- publication/media/featured authority is canonical and tested;
- Series/Set terminology and public visitor behavior are decided;
- wall/artist identity writer is canonical;
- stale legacy design/showcase config state has a compatibility decision;
- the responsive/a11y surface is stable enough to describe truthfully;
- current hardcoded values have been reviewed into mutable versus fixed coordinates.

## 19. Minimum next execution plan

Three bounded executions are sufficient; six phases are unnecessary.

### Pass 1 — logical and authority closure

Owner decisions: publication roles, featured semantics, Work visibility/media policy, Series terminology, artist/wall identity, anonymous/public sharing.

Implementation:

- typed Showcase read and mutation boundary with target Verse/recipe/actor capability checks;
- visibility-preserving atomic feature behavior;
- required Showcase Work identity;
- media authority/cleanup/idempotency design and any production backfill;
- recipe-specific list/count/facet pagination without feed impressions/backfills;
- real service/HTTP adversarial and concurrency tests.

**Migration verdict:** a durable migration is likely. A critical/high-impact security RPC or relational constraint should be recorded in-repo under the repo rules, not applied as an undocumented small live SQL patch. If Members/Private Work media remains, moving existing public media into protected authority also needs an explicit resumable backfill/data migration. A new Set table is **not** required if Sets remain Series facets. No migration should be written before the owner resolves these product choices.

### Pass 2 — truthful product and owner polish

- reconcile terminology/copy/setup/share/profile claims;
- correct URL/back/scroll/focus state;
- close phone/tablet/320 composition;
- close forms/dialog/tabs/names/contrast and keyboard journeys;
- add Materials error/denied/tombstone states;
- add rendition-aware responsive media delivery;
- certify empty/loading/error/denied/role/content-stress matrices at required widths.

### Pass 3 — final mutable ledger and Design Studio certification

- owner reviews final presentation coordinates;
- write and freeze Showcase Shape Contract;
- add preview/control/preset/renderer registrations using existing architecture;
- certify deterministic previews, responsive constraints, Apply/rollback/runtime projection;
- bind and seal one active Showcase Verse;
- only after certification, consider default/fleet binding and clean archived-instance lifecycle residue.

### Required final answers

1. **What does Showcase actually do today?** It compiles a dedicated full-bleed gallery wall over generic Verse posts with `metadata.showcase`, derives Series facets and a featured hero, and displays Resource Core Verse-library Materials.
2. **Which capabilities work end-to-end?** Catalog/compiler/renderer, metadata shape/projection, UI create/edit happy path, metadata-only image preservation, Series facet browsing, Material list/access via Resource Core, seven Command actions, and setup persistence. Authority/privacy/public-share certification does not.
3. **What did older reports overclaim?** GREEN/MVP completion, live owner/member/anonymous proof, private-media safety, singleton Featured, honest acknowledgements, Command design editing, profile-backed artist identity, responsive/a11y completion, and omission-safe generic update.
4. **What is genuinely broken logically?** Publication authority, feature visibility preservation/invariant, main-media privacy/lifecycle, recipe/Verse target fencing, generic-post contamination, manager-author mismatch, read model completeness, and durable navigation.
5. **What is merely visually unfinished?** Whitespace/proportions, frame/detail tuning, microtype, tablet button treatment, narrow Set composition, and final preset direction—after the logical defects close.
6. **What is inaccessible or broken on tablet/phone?** Unnamed tablet nav, clipped tablet New Work, retained scroll in Work/Composer, missing phone About, 320 Set/counter overflow, nested hero actions, incomplete form/dialog/tab/focus semantics, and low contrast.
7. **What are Sets and Series?** One concept today: Series is a Work string; Sets is the UI grouping of equal Series strings. There is no Set entity.
8. **What is a Studio Material?** A normal same-Verse Resource Core file/PDF/image/link/text object. Resource Core owns it and enforces visibility/storage/access/moderation/lifecycle.
9. **Does all Work media use correct Resource authority?** No. attachments do; the main image uses public legacy media storage.
10. **Can private/member content leak?** Resource bodies/files are protected and projections expose IDs only. Main Work media bytes can leak by direct public URL, and feature toggle can change post visibility to public.
11. **What exactly does Featured mean?** A per-Work boolean. Zero/many are allowed; the first sorted featured Work becomes hero. It is not concurrency-safe and owner intent is unresolved.
12. **What do Share Wall / Share Work do?** Share Wall copies the current route. Share Work emits a public-post share intent/focus link. Neither grants access; runtime feed/detail still requires authentication/subaccount.
13. **Which seven historical commands remain?** New Work, Open Works, Open Sets, Open Materials, Add Material, Share Wall, View Setup; all have matching local handlers.
14. **Are setup tasks truthful?** Five use data predicates, though they inherit Work/Featured model defects. Wall statement and Share Wall acknowledge clicks rather than completed outcomes. Persistence itself is owner-gated and durable.
15. **What artist/profile model exists?** Showcase reads Work author projection and wall text, not the Verse owner profile. It has no Showcase profile overlay/editor.
16. **What is the current Command palette/design path?** Legacy/conflicting. Catalog and config advertise it; runtime CSS pins nearly everything and no Showcase identity/design command exists. Design Studio is not active.
17. **Are Creator defaults/starter Materials truthful?** Compiler defaults and variant labels are real. Suggested objects do not create data. The official Showcase pack is appropriate, opt-in Resource Core content; Creator does not auto-import it.
18. **What are major request costs?** Two Showcase requests on mount, but Work list invokes a heavy no-store social feed with up to 2,600 candidates, impression/backfill writes, and only 48 returned rows. File Materials resolve on demand. Images are original/public.
19. **What must close before visual polish?** Actor/target authority, media privacy/lifecycle, featured semantics, Showcase-only read/write identity, and real role/concurrency tests.
20. **Which values may later be mutable?** Surface/text/accent roles, typography, spacing/density, frame/matte/shadow/radius, hero treatment, grid gaps, material/card treatment, and bounded caption/spine presentation. Content, authority, visibility, navigation identity, and responsive safety are not design controls.
21. **Can existing Studio architecture ingest Showcase?** Yes. Existing contract schema, control kinds, previews, semantic resolver, presets, and binding lifecycle are sufficient; recipe-specific definitions are needed, not new global architecture.
22. **Is migration likely?** Yes for durable critical authority RPC/constraints and possibly protected media/backfill. Not for label-derived Series/Sets.
23. **What is the minimal sequence?** Logical/authority closure -> owner product/UX/a11y polish -> final mutable ledger and Shape Contract/Studio certification/bind/seal.

## Stop statement

Recon is complete. Product source, tests, database state, recipe contracts, Design Studio registry, and bindings were not modified. No closure implementation is included in this execution.
