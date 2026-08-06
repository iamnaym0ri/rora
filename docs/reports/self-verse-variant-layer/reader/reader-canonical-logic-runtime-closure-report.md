# Reader Canonical Logic and Runtime Closure Report

Execution key: `reader_canonical_logic_runtime_closure`  
Brief: `docs/parking3.md`  
Date: 2026-08-04  
Scope: logical alignment only; no presentation redesign or Design Studio work

## 1. Executive verdict

**GREEN.**

Reader canonical logic and runtime closure is complete. Shared self-Verse visaibility is now enforced before projection; Reader feature/edit/archive/restore are owner-authorized, atomic, stale-safe, retry-safe, and audited; feature changes only `metadata.reader.featured` plus the legitimate revision/audit coordinates; active and archived work content, visibility, root metadata, media, tags, and unknown safe Reader siblings are preserved. Work and Resource pagination, setup truth, archive identity, command dispatch, URL state, dirty drafts, and the recipe-owned Runtime Model are bounded and truthful.

Reader presentation polish and Design Studio integration remain deliberately untouched for the next bounded phases.

## 2. Baseline, dirty ownership, and final ownership

| Coordinate | Value |
|---|---|
| Branch | `main` |
| Starting HEAD | `3c426b5b57fe6b33d020a5f1eb0220dfa955a3f6` (`3c426b5b binded verses`) |
| Owner-owned tracked dirty path at start | `docs/parking3.md`; read as the brief and not edited by this pass |
| Owner/predecessor untracked paths at start | Existing `docs/reports/self-verse-variant-layer/reader/reader-recipe-deep-recon-and-studio-readiness-report.md`, its `reader-deep-recon-evidence/**`, and `rora-frontend/tests/visual/reader-deep-recon*.spec.ts`; preserved and not edited |
| Pass-owned report | This file |
| Production writes | None |
| Commit, push, deploy | None |

All production/backend/frontend/test paths listed in section 14 are owned by this closure pass. The dirty brief and predecessor recon artifacts are explicitly excluded from this pass's diff ownership.

## 3. Mandatory sources read

Before editing, the pass read and traced:

- `AGENTS.md` and the full `docs/parking3.md` brief;
- `docs/variant-layer-docs/variantContext.md`, `docs/blueprint.md`, and `docs/variant-layer/DECISIONS.md`;
- the latest Reader deep-recon report and evidence index;
- Reader phase 0–5 reports and the earlier editorial Reader system map;
- applicable Variant Layer and Design Studio R0–R5 reports, especially Config Core ownership, binding, action/runtime, and production-registry decisions;
- all Reader backend metadata, create/update, list/item, share, recipe-instance, compiler/catalog, command, frontend component, adapter, fixture, and test paths;
- the shared self-Verse content substrate and all four current consumers;
- Resource Core model/service/permission/moderation/storage/client paths;
- Config Core controller, allowlist, structured owner mutation adapter, and legacy compatibility writer;
- existing action/command registry conventions and Channel Hub's atomic SQL precedent.

No implementation edit began until the integration and mutable-property ledgers below were established.

## 4. Pre-edit integration map and complete read/write graph

### 4.1 Canonical data owners

| Concern | Canonical owner |
|---|---|
| Reader work row/body/media/tags/visibility | Existing `rora_posts` row |
| Reader work semantics | `rora_posts.metadata.reader`, normalized by `readerMetadata.js` |
| Archive title/description | Existing compiled/config state through Config Core |
| Curator identity | Exact Verse owner's active Verse subaccount profile |
| References | Existing `verse_resources`/Resource Core |
| Recipe identity | Active `verse_recipe_instances` plus exact compiled Reader manifest |
| Publication authority | Exact Verse owner user id, resolved server-side |
| Resource management authority | Resource Core; deliberately separate from publication authority |

No Reader table, author table, topic table, alternate profile store, or new visibility vocabulary was introduced.

### 4.2 Pre-edit writers

1. `POST /verses/aesthetic/posts/create` → `createAestheticPost` → generic `rora_posts` create RPC. Reader metadata normalization and Resource attachment validation already existed, but publication authority was too broad.
2. `POST /verses/aesthetic/posts/update` → `updateAestheticPost` → broad `update_verse_post`. Reader feature used this path, so omitted body fields could be erased and omitted visibility could become public.
3. Setup-task completion endpoint accepted client task keys.
4. Config Core/legacy admin config owned builder/config mutation.
5. Resource Core independently owned Resource create/update/archive/delete/link/access.

### 4.3 Pre-edit readers and consumers

The shared `fetchSelfVerseFeedPool` fed four downstream consumers in `verseService.js`: the ordinary self-Verse feed, Showcase, Collection Atlas, and Discovery Loop. Those consumers could rank, count, page, enrich, or attach Resources before a single authoritative `rora_posts.visibility` boundary. Direct work/feed item/watch/interaction paths used account privacy but not the exact self-Verse post visibility row. Reader itself also relied on the generic feed list/item surface. Share had a public-only check but no Reader archive lifecycle check.

Frontend Reader orchestration was concentrated in a large presentation component, while commands used a global `rora:reader-action` DOM event. URL state, dirty drafts, async generation, pagination, setup, and mutation results had no single owner.

### 4.4 Post-edit graph

```text
shared self-Verse RPC rows
  -> exact active Verse/member/subaccount resolution
  -> authoritative rora_posts batch lookup
  -> shared visibility + Reader lifecycle policy
  -> feed / Showcase / Collection Atlas / Discovery Loop consumers

Reader GET /runtime|works|works/:id
  -> exact active Reader recipe + active membership
  -> shared item policy or pre-filtered bounded SQL
  -> safe Reader projection + stable curator/config identity

Reader create
  -> exact active Reader + exact Verse owner
  -> exact create-key validation + metadata normalizer
  -> all Resource references verified or request rejected
  -> existing post create substrate

Reader edit|feature|archive|restore
  -> authenticated typed route + rate limit
  -> exact Reader/owner/work/Verse checks
  -> CAS + idempotency + row lock in mutate_reader_work_v1
  -> same-transaction work update + verse_audit_events insert

command intent
  -> verseNav semantic dispatch
  -> exact recipe + Verse + Runtime Model generation registry
  -> one useReaderRuntime action
```

## 5. Shared visibility policy and covered paths

`selfVerseVisibilityPolicy.js` is the one pure policy owner. It maps the existing vocabularies without adding an enum:

| Stored value | Canonical meaning | Read rule |
|---|---|---|
| `public` | public | visible after an authorized self-Verse entry; public share is allowed |
| `followers`, `members` | members | active Verse member only |
| `private`, `owner_only` | owner-only | exact Verse owner or exact post author only |
| unknown/malformed | invalid | fail closed |

Reader rows with `metadata.reader.archivedAt` fail closed everywhere except the explicit owner-only archived lifecycle projection.

Policy application:

- `fetchSelfVerseFeedPool` filters authoritative rows before all shared consumers rank, count, cursor, enrich, or hydrate Resources;
- `fetchAuthorizedSelfVersePost` is the common item/deep-open boundary;
- Reader direct item projection calls the common item boundary;
- generic direct post/private-access resolution calls the common item boundary, returning the same 404 for missing, cross-Verse, or denied rows;
- Reader work listing applies an equivalent SQL visibility prefilter before page boundaries, then the pure policy as the final guard;
- Reader share rejects archived and non-public work as not found, without disclosing existence;
- archived rows never enter the normal shared feed pool, count, cursor, or Resource projection.

The shared change was regression-tested against Showcase, Collection Atlas, Discovery Loop, Resource Core, and their command/frontend adapters.

## 6. Publication authority matrix

| Actor/state | Read | Create/edit/feature/archive/restore | Resource management |
|---|---|---|---|
| Exact active Reader/Verse owner | Per visibility, including explicit archived view | Allowed | Per Resource Core |
| Ordinary active member | Public/member work; private only if exact author | Denied | Only if Resource Core separately grants it |
| Moderator/co-host | Per visibility | Denied; moderation role is not publication authority | Per Resource Core |
| Resource manager | Per visibility | Denied; Resource authority is not publication authority | Per Resource Core |
| Foreign Verse owner | None through exact coordinate | Denied/not found | None through this Verse coordinate |
| Inactive/removed/non-member/spoofed browser role | Fail closed | Fail closed | Fail closed through Resource Core |

The browser never supplies the actor user id, role, ownership, or capability to Reader routes. The server resolves all four from authenticated identity, exact Verse, active membership, active recipe instance, and compiled manifest.

## 7. Feature preservation proof

The prior feature action used the broad update path. It is now rejected by the generic Reader update guard and routed through `POST /:id/reader/works/:workId/feature`.

The disposable-Postgres fixture began with:

- body: `body-original`;
- visibility: `private`;
- media: `[{"url":"media"}]`;
- tags: `["tag"]`;
- root sibling: `metadata.rootSibling.keep=true`;
- Reader siblings: title, excerpt, topic, topicKey, publishedAt, Resource ids, cover id, source label, and `futureSibling.keep=true`;
- feature: `false`.

After feature, only `metadata.reader.featured` became `true`. Body, visibility, media, tags, root sibling, every listed Reader sibling, and the unknown future-safe sibling compared byte/structure-equal. `updated_at` changed as the legitimate CAS revision and exactly one `verse_audit_events` row was inserted. Replay with the same idempotency key and fingerprint returned the accepted receipt without changing `updated_at` or creating a second audit event. A changed payload with the same key was rejected.

## 8. Edit, archive, restore, concurrency, and retry behavior

- Edit accepts only `body`, `visibility`, and allowlisted Reader fields. Omitted body/visibility/Reader fields are loaded from the current row and preserved. Root metadata, media, hashtags, lifecycle timestamps, and unknown safe Reader siblings are never rebuilt from a partial client document.
- Create rejects unknown Reader keys, rejects client-owned `archivedAt`, and rejects the entire request when any attached/cover Resource is cross-Verse, missing, non-active, or not moderation-clean.
- Archive is soft: it sets server-owned `metadata.reader.archivedAt`, clears feature, hides the row from normal reads/share, and keeps the row recoverable.
- Restore removes `archivedAt`, leaves feature false, and revalidates title, visibility, active clean same-Verse Resources, exact owner, exact Reader recipe, and current CAS revision.
- Every typed mutation uses `SELECT ... FOR UPDATE`, exact work/Verse/recipe/owner checks, an expected `updated_at`, a UUID idempotency key, and a server fingerprint.
- Two concurrent writes against one revision yield exactly one accepted result and one stale result.
- Audit insert occurs in the same transaction. The proof installed a rejecting audit trigger and verified the work mutation rolled back.
- Stale/conflict/dependency/authority failures preserve the controlled local draft. Retry reuses the semantic idempotency key until success.

## 9. Pagination and count semantics

Reader work paging is bounded to 6–48 rows, default 24, ordered by `updated_at DESC, id DESC`, with a cursor bound to exact Verse, viewer, and lifecycle. Active and owner-only archived collections both expose load-more actions. Malformed visibility is filtered before it can consume a page slot or influence the next cursor.

Resource Core's pre-existing list contract now activates bounded keyset pagination using `created_at DESC, id DESC`. Its cursor is bound to Verse, viewer, search, type, visibility, status, scope, and archive filter. The frontend can append subsequent Resource pages without duplicates.

Counts deliberately say `loaded`: work, topic, featured, and reference summaries never imply an all-database total. Responses add `meta.countKind = "loaded"`. The browser proof loads a second work page and a second Resource page successfully.

## 10. Setup truth and command disposition

Setup completion is derived on every render from current canonical state:

- description exists in the current archive config;
- at least one active work has a topic;
- at least one active work exists;
- at least one active moderation-clean Resource exists;
- at least one active work is featured;
- share completes only after clipboard write succeeds in the current session.

The unsupported author-bio task was removed from the checklist and all Reader starters. Unknown setup task keys are rejected by the server endpoint.

Command disposition:

- removed `reader:manage-topics` and `reader:feature-work` because they had no honest standalone flow;
- retained new work, open/add references, edit archive identity, setup, share, design, stats, and report only where they dispatch a real runtime or existing platform action;
- publication commands remain owner-scoped; add-reference remains subject to Resource Core rather than publication roles;
- renamed the visible edit command to “Edit archive identity” and limited its copy to the title/description it actually edits.

## 11. Archive identity and author/bio decision

Archive title and description are stable Config Core-backed properties. Owner edits use the structured Config Core mutation adapter when enabled and the existing legacy admin-config compatibility writer otherwise; unrelated builder/config state is preserved.

Curator identity is projected from the exact Verse owner's active subaccount, never inferred from the latest work. There is no Reader-specific author/bio writer and no fake bio task. Author/profile expansion is deferred until a real canonical owner is explicitly designed; this pass does not store identity in presentation/Studio state.

## 12. Runtime Model and action-registry topology

`useReaderRuntime` is the single Reader orchestration owner:

- server projection, active/archived work pages, Resource pages, and dependency freshness;
- semantic capabilities and setup derivation;
- section/topic/work presentation state;
- controlled create/edit draft, dirty baseline, offline/failure/conflict preservation;
- mutation pending/result state and retry coordinates;
- create/edit/feature/archive/restore/share/identity actions;
- URL/history synchronization and stale-request suppression.

`readerArchiveBlock.jsx`, `ReaderComposer.jsx`, and `ReaderView.jsx` are presentation components over that model.

`recipeRuntimeActionRegistry.js` registers handlers by exact `(recipe, Verse, generation)`. A newer generation replaces an older one, stale cleanup cannot remove the current registration, and dispatch ids are consumed exactly once within a bounded set. `verseNav.jsx` dispatches semantic Reader intent directly to this registry. No active `rora:reader-action` event remains. Changing Verse creates a new generation and aborts/suppresses the prior request generation.

## 13. URL-state contract

Canonical query coordinates are:

- `section=archive|references|about|archived`;
- `topic=<bounded slug>`;
- `work=<positive work id>`.

The parser supports legacy `focusPostId` only as a one-way migration input. URL writes preserve unrelated query keys. Work open/close, section, and topic changes use browser history; `popstate` restores state. Invalid syntax resets safely. A valid but missing, cross-Verse, archived-for-nonowner, or visibility-denied work is fetched through the server item boundary, yields no existence detail, clears the work coordinate, and cannot paint stale content. Dirty-draft navigation requires explicit discard.

## 14. Files changed by this pass

### Security/data/runtime owners

| File | Ownership classification |
|---|---|
| `backend-logic/verseArch/shared/selfVerseVisibilityPolicy.js` | New pure shared visibility/lifecycle policy |
| `backend-logic/verseArch/shared/verseContentSubstrate.js` | Shared list/item enforcement boundary |
| `backend-logic/verseArch/recipes/readerMetadata.js` | Reader lifecycle-safe metadata projection/preservation |
| `backend-logic/verseArch/recipes/readerRuntimeService.js` | New Reader authority, projection, paging, typed mutation service |
| `backend-logic/verseArch/recipes/readerRoutes.js` | New authenticated/rate-limited Reader routes |
| `backend-logic/verseArch/verseController.js` | Mount Reader routes before broad catch-alls |
| `backend-logic/verseArch/verseService.js` | Owner-only create, typed-update fence, direct-read boundary, setup key guard |
| `backend-logic/shareArch/shareService.js` | Reader archive/non-public share fail-closed behavior |
| `backend-logic/scripts/sql/2026-08-04_reader_work_mutation_authority.sql` | New critical atomic mutation function definition; not applied |

### Pagination/dependency owners

| File | Ownership classification |
|---|---|
| `backend-logic/verseArch/resources/verseResourcePagination.js` | New bound Resource cursor helpers |
| `backend-logic/verseArch/resources/verseResourceModel.js` | Deterministic bounded keyset query support |
| `backend-logic/verseArch/resources/verseResourceService.js` | Page+1, cursor validation, additive loaded-count metadata |
| `rora-frontend/src/api/verseResourcesCore.js` | Optional limit/cursor/request-signal forwarding |

### Compiler/commands/frontend runtime

| File | Ownership classification |
|---|---|
| `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` | Remove unsupported author-bio tasks |
| `rora-frontend/src/commands/recipeRuntimeActionRegistry.js` | New generation-scoped action owner |
| `rora-frontend/src/commands/providers/readerCommands.js` | Honest supported command set/copy |
| `rora-frontend/src/verseNav.jsx` | Direct registry dispatch; global Reader event removed |
| `rora-frontend/src/blocks/features/reader/readerRuntimeModel.js` | New pure URL/draft/paging/request/setup model helpers |
| `rora-frontend/src/blocks/features/reader/useReaderRuntime.js` | New single Reader Runtime Model hook |
| `rora-frontend/src/blocks/features/readerArchiveBlock.jsx` | Presentation wired to Runtime Model |
| `rora-frontend/src/blocks/features/reader/ReaderComposer.jsx` | Controlled presentation-only editor |
| `rora-frontend/src/blocks/features/reader/ReaderView.jsx` | Reachable edit/archive/restore controls |
| `rora-frontend/src/blocks/features/reader/readerWork.js` | Body/lifecycle projection support |

### Proof/compatibility files

| File | Ownership classification |
|---|---|
| `backend-logic/tests/readerCanonicalRuntimeContract.mjs` | New pure/static canonical contract |
| `backend-logic/tests/readerWorkMutationPgProof.mjs` | New disposable-Postgres proof |
| `backend-logic/tests/readerMetadataContract.mjs` | Lifecycle preservation assertions |
| `backend-logic/tests/readerCatalogCompilerContract.mjs` | Updated setup/registry assertions |
| `backend-logic/tests/collectionAtlasCommandsContract.mjs` | Shared command-dispatch compatibility assertion |
| `rora-frontend/src/commands/__tests__/verseResources.contract.mjs` | Resource cursor request assertions |
| `rora-frontend/tests/visual/reader-phase5.spec.ts` | Canonical endpoint and workflow browser proof |
| `docs/reports/self-verse-variant-layer/reader/reader-canonical-logic-runtime-closure-report.md` | Required closure report |

## 15. Migration verdict and SQL evidence

**Verdict: durable function-only migration warranted, production application forbidden in this pass.** The atomic publication authority is security/data-integrity critical, so the SQL definition is retained in the repository despite the normal preference for direct small migrations.

The SQL adds/replaces only `public.mutate_reader_work_v1`; it adds no table, column, index, trigger, enum, Reader content store, or visibility vocabulary. It pins `search_path`, runs as `SECURITY DEFINER`, revokes public/anon/authenticated execute, and grants execute only to `service_role`. Exact work lookup uses the existing `rora_posts` primary-key index.

It was applied twice only to an isolated temporary PostgreSQL 18.4 cluster. Grant inspection proved `service_role=true`, `anon=false`, `authenticated=false`, `public=false`. `EXPLAIN (FORMAT JSON)` contained `rora_posts_pkey`.

**No migration or SQL was applied to production, staging, or any shared database.**

## 16. Verification ledger

### Reader-specific

| Proof | Result |
|---|---:|
| Canonical runtime contract | 16/16 |
| Reader metadata contract | 61/61 |
| Reader work adapter | 26/26 |
| Reader catalog/compiler | 67/67 |
| Disposable-Postgres mutation proof | 13/13 |
| Headless browser workflows | 6/6 scenarios |

The browser scenarios cover owner archive/composer/references; member phone authority; owner create/edit/feature/archive/restore; URL history and dirty-draft guard; second-page work and Resource loading; and non-owner public projection.

### Shared regression surface

| Area | Passing evidence |
|---|---:|
| Showcase shared consumer suites | 259 assertions |
| Collection Atlas shared consumer suites | 399 assertions |
| Discovery Loop substantive suites | 619 assertions |
| Discovery wiring static suite | 20/21 assertions; one pre-existing audit mismatch in section 20 |
| Resource Core backend/moderation/private-storage/frontend | 211 assertions |
| Other command/registry/Resource-pack/transition suites | 210 assertions |
| Config Core/Variant resolver/provider suites | 96 assertions |
| Channel Hub security/runtime/context/dock/profile suites | 75 assertions |

Across the recorded contract runs, 2,072 assertions passed, plus 6 browser scenarios. `backend-logic npm run check:syntax` passed. Targeted frontend ESLint passed with zero errors and two pre-existing `verseNav.jsx` exhaustive-deps warnings. The Vite production build passed after transforming 2,319 modules; its only output warning was the existing large-chunk advisory. `git diff --check` passed.

## 17. Security/adversarial matrix

| Attempt | Result/proof |
|---|---|
| Member or moderator publication mutation | Forbidden |
| Resource manager gains publication through Resource authority | Forbidden by separate authority owners |
| Foreign owner/inactive actor | Not accepted |
| Browser spoofs actor/role/capability | Ignored; routes use authenticated server identity only |
| Cross-Verse/missing/wrong-recipe work id | Uniform not-found outcome |
| Unknown visibility | Fails closed before page/cursor projection |
| Private/member row opened through direct item path | Common visibility boundary decides before enrichment |
| Archived row opened/shared through normal path | Not found |
| Unknown or server-owned Reader create/edit field | Rejected |
| Cross-Verse/removed/flagged Resource dependency | Create/restore rejected; draft/archived state preserved |
| Stale revision | 409/stale result; no mutation or audit |
| Replayed idempotency key, same payload | Accepted receipt replayed; no second update/audit |
| Replayed idempotency key, different payload | Rejected as mismatch |
| Two concurrent mutations | One accepted, one stale |
| Audit insert failure | Entire mutation rolled back |
| Stale async response after Verse change | Request aborted where supported and generation result suppressed |
| Duplicate command dispatch/remount cleanup | Exact generation registry executes dispatch id once |

## 18. Request/query bounds and N+1 analysis

- Shared feed visibility performs one exact Verse/membership resolution plus bounded post-id batches of 400, not a query per card.
- Reader runtime open performs parallel runtime, active-work, and Resource requests; only owners receive one additional archived-work request. Direct work fetch is one bounded item request.
- Reader work lists use page+1 with max 48 and deterministic keyset ordering; no enrichment query per work. Curator is loaded once per page.
- Resource lists use page+1 with the existing max 100 and deterministic keyset ordering.
- Resource attachment validation is one bounded batch lookup (maximum 50 Reader ids), never one query per reference.
- Action registration has no polling. Resource dependency freshness uses the already-owned `rora:resource-changed` signal and a bounded refresh.
- Counts are computed only from authorized loaded projections; unauthorized rows do not alter counts, ranking, cursors, or Resource hydration.

## 19. Build and production isolation

Backend syntax, targeted lint, frontend production build, disposable database proof, and headless browser proof are green. No live credentials were intentionally used for a database request, no production database statement was issued, and the SQL migration was not applied outside the disposable cluster. No deployed bundle, server, recipe instance, live Reader work, Resource, setup row, config, or audit row was changed.

## 20. Fixed, partially fixed, deferred, and audit-mismatch ledger

### Fixed

- shared list/item visibility ordering and fail-closed lifecycle;
- destructive/broad feature mutation;
- broad publication roles and client-derived authority;
- missing edit/archive/restore workflows;
- silent invalid Resource attachment on create;
- unstable archive/curator identity;
- cosmetic setup and unsupported author-bio task;
- no-op Reader commands;
- first-page-only work/Resource/archived reachability;
- monolithic orchestration, global Reader action event, and missing URL/draft/generation ownership;
- Reader share of archived/non-public work.

### Partially fixed

None of the privacy, mutation, authority, lifecycle, pagination, command, or Runtime Model exit criteria remains partially fixed.

### Deliberately deferred

- bounded Reader UI/UX polish;
- Reader Shape Contract, mutable-property ledger/freeze, preview/control/preset family, Design Studio registry activation, and Verse binding;
- persistent cross-session draft storage;
- hard delete;
- a future canonical author/bio editing product, if separately designed;
- unrelated recon observations such as archived instance drift and dead compiler setup-feature code.

### Audit mismatch

One pre-existing Discovery Loop static wiring assertion expects a source token named `resolveVerseRoleForUser(...)`, while the unchanged implementation uses `_userCanReadVerse`. That suite recorded 20/21. The failing block predates this pass and is unrelated to the shared visibility behavior; all substantive Discovery suites passed. It was not “fixed” by renaming unrelated backend code.

The owner-modified `docs/parking3.md` and predecessor recon/evidence/spec paths remain dirty/untracked by ownership, not as implementation failures.

## 21. Exact handoff to Reader polish

The next authorized phase is a small Reader UI/UX polish pass only. It may refine copy, hierarchy, spacing, accessibility, loading/error presentation, and responsive details against the now-stable Runtime Model and typed server contracts. It must not reopen publication authority, visibility policy, mutation coordinates, canonical config ownership, lifecycle semantics, or Resource authority.

After polish is accepted, a separate owner-authorized phase may inventory Reader mutability, construct and review the actual Reader Shape Contract, build Reader previews/controls/presets, certify Design Studio ingestion, and bind eligible Reader Verses.

## 22. Explicit non-actions

This pass did **not** create or freeze a Reader Shape Contract, add a preset family, add Reader preview/control catalogs, register or bind Reader with Design Studio, redesign the Reader presentation, introduce a Reader content table, add a visibility enum, hard-delete work, apply a production migration, mutate production data, deploy, commit, or push.

**Final statement:** Reader canonical logic and runtime closure is GREEN: shared visibility is enforced before projection; feature/edit/archive/restore are atomic, authorized, stale-safe, and retry-safe; work content and visibility are preserved; pagination, setup, identity, commands, URL state, and the recipe Runtime Model are truthful and complete. Reader presentation polish and Design Studio integration remain deliberately untouched for the next bounded phases.
