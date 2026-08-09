# Showcase Gallery — logical alignment and authority closure

**Execution:** implementation + certification
**Date:** 2026-08-08
**Repository:** `/home/iamnaym0ri/projects/rora`
**Git baseline:** `5bc6ef1b4caf5bcc91bd9ee9a7c723d627d00acf` (`bug fixes and complete reader verse binding + seal`)
**Predecessor:** `showcase-recipe-deep-recon-and-studio-readiness-report.md` (RED) and its `showcase-deep-recon-evidence/`
**Migration applied to production:** none
**Live data mutated:** none
**Commit / push / deploy:** none
**Design Studio registration or binding:** none

---

## 16.1 Executive verdict

**LOGICAL_GREEN / READY_FOR_OWNER_POLISH**

Showcase now has one truthful recipe-specific publication and read boundary. Ordinary membership no longer implies publication authority; the generic post writer can no longer create, edit, or erase a Work; Featured is an atomic zero-or-one invariant proven under real database concurrency; new Work media is Resource Core owned and never persists a public URL; historical protected media fails closed with an authored, unapplied backfill path; the wall reads its own model with whole-Verse counts and no feed side effects; wall and artist identity have one canonical owner each; a genuinely anonymous public wall exists for public content only; and setup completion reflects canonical state.

Known remaining debt is **presentation and accessibility**, listed in §16.15. It is real and it is not security or data integrity.

| Domain | Before | After |
|---|---|---|
| Work publication/edit authority | RED | GREEN — owner-only, rederived server-side |
| Work visibility / media privacy | RED | GREEN — Resource-owned; legacy protected media fails closed |
| Featured semantics | RED | GREEN — atomic zero-or-one, concurrency-proven |
| Recipe identity of a Work | RED | GREEN — required predicate, one reachable writer |
| Read model | RED/YELLOW | GREEN — dedicated, paginated, side-effect free |
| Sharing / public visitor | RED | GREEN — real anonymous public boundary; honest claims |
| Wall / artist identity | RED | GREEN — one canonical owner each |
| Setup truth | YELLOW | GREEN — data-backed; share bound to a real link event |
| Sets / Series honesty | YELLOW | GREEN — represented as a Work facet everywhere |
| Desktop/tablet/phone presentation, a11y | RED/YELLOW | **YELLOW — deferred to the owner polish pass** |
| Design Studio | NOT ELIGIBLE | NOT ELIGIBLE by design; unregistered and unbound |

---

## 16.2 Baseline and ownership

`HEAD` was `5bc6ef1b` throughout; no commit was created.

**Pre-existing dirty worktree at start:**

| Path | Classification | Handling |
|---|---|---|
| `docs/parking3.md` (modified) | Owner's execution brief | Not touched |
| `docs/reports/self-verse-variant-layer/showcase/` (untracked) | Predecessor recon report + evidence | Not modified; this report was added beside it |

No collision occurred between the owner's dirty files and the code this execution changed.

**Files added**

| Path | Purpose |
|---|---|
| `backend-logic/verseArch/recipes/showcaseRuntimeService.js` | Canonical Showcase authority, read model, mutations, media, identity, public projection |
| `backend-logic/verseArch/recipes/showcaseRoutes.js` | Typed Showcase routes + the anonymous public boundary |
| `backend-logic/verseArch/resources/imageIntrinsics.js` | Dependency-free intrinsic image sizing at intake |
| `backend-logic/scripts/sql/2026-08-08_showcase_work_mutation_authority.sql` | `mutate_showcase_work_v1`, `showcase_wall_summary_v1` (**unapplied**) |
| `backend-logic/scripts/showcaseLegacyMediaBackfill.mjs` | Dry-run-by-default operator backfill (**never executed**) |
| `backend-logic/tests/showcaseCanonicalRuntimeContract.mjs` | Closure contract (36 assertions) |
| `backend-logic/tests/showcaseWorkMutationPgProof.mjs` | Real-PostgreSQL authority/concurrency proof (26 assertions) |
| `rora-frontend/src/blocks/features/showcase/showcaseRuntimeModel.js` | Pure URL/history/view-model |
| `rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js` | The single client-side data owner |
| `rora-frontend/src/blocks/features/showcase/showcaseImage.js` | Image-descriptor resolution |
| `rora-frontend/src/pages/ShowcasePublicPage.jsx` | Public wall route host |

**Files modified**

`verseService.js`, `verseController.js`, `verseResourceService.js`, `verseResourceModel.js`, `compiler.cjs`, `diversityCatalog.cjs`, `builderPresentationCatalog.cjs`, `showcaseWallBlock.jsx`, `ShowcaseComposer.jsx`, `ShowcaseWorkView.jsx`, `showcaseCommands.js`, `verseNav.jsx`, `main.jsx`, `verse-showcase.css`, and five test files (§16.12).

**Authorization statement.** Everything above is authored source, disposable-fixture proof, and documentation. No migration was applied to a shared database, no production row or storage object was read-modified-written, no Showcase Verse was bound or registered in Design Studio, and nothing was committed, pushed, or deployed.

**One process note.** Mid-run I used `git stash push` / `git stash pop` to check whether a failing suite was pre-existing. The worktree round-tripped intact (verified file-by-file, and the owner's unrelated `stash@{0}` was untouched), but §15 forbids stash on a worktree carrying owner work, and I should have used a read-only comparison instead. Every subsequent pre-existing check used `git show HEAD:<path>` and source inspection.

---

## 16.3 Pre-edit integration map

| Concern | Current owner (before) | Post-closure owner | Reuse / extend / new | Migration? |
|---|---|---|---|---|
| Work read | `GET /verses/feed` personalized social feed | `showcaseRuntimeService.listShowcaseWorks` over `rora_posts` | New recipe boundary, reusing the existing durable table | Read-only SQL function |
| Work create | `POST /verses/aesthetic/posts/create` (any active member) | `POST /:id/showcase/works` (owner-only) | New route; reuses `verseModel.createVersePost` as the insert owner | No |
| Work edit | Generic author-fenced RPC | `PATCH /:id/showcase/works/:workId` → `mutate_showcase_work_v1` | New typed boundary | Yes (function) |
| Featured | Boolean set by generic update | `POST /:id/showcase/works/:workId/feature` → same RPC | New typed operation | Yes (function) |
| Main Work image | Public `rora-media` object + URL in `post.media` | Resource Core `verse_resources` under `gallery_showcase.work` | **Extend** the existing managed-image adapter | Backfill (authored, unapplied) |
| Attachments / Materials | Resource Core | Resource Core (unchanged) | Reuse | No |
| Visibility | `rora_posts.visibility`, defaulted to public by generic writers | Same column, owned by the typed boundary | Reuse | No |
| Series | `metadata.showcase.series` string | Same string; facets from the SQL aggregate | Reuse | Read-only function |
| Owner / artist identity | Author of the featured/first Work | Verse owner's Verse-scoped subaccount `profiledata` | Reuse the canonical subaccount authority | No |
| Wall statement / name | Compiled `name` / `tagline`; dormant `builder_config.showcase` | `builder_config` via Config Core → compiled `showcaseWall` feature | Reuse; the dormant allowlist entry is now genuinely consumed | No |
| Share / public projection | Client-side `origin + pathname` copy | `POST /:id/showcase/share` + `/verses/showcase/public/:slug/*` | New | No |
| Setup | Client predicates + two acknowledgements | `deriveShowcaseSetup` over canonical state; share persisted by the share route | Reuse `verse_setup_tasks` | No |
| Audit / invalidation | None for Work mutations | `verse_audit_events` rows written inside the mutation transaction | Reuse | Yes (function) |

No planned change duplicated an existing canonical owner. Two places where that rule redirected the design:

- **Managed image intake.** Rather than a Showcase-specific upload path, the Channel Hub/Reader profile-media lifecycle in `verseResourceService.js` was generalized into an authority-parameterized adapter. Profile media keeps byte-identical behaviour (same authority string, same slot vocabulary, same deterministic intake-id namespace); Showcase is a second registered authority on the same machinery.
- **Wall identity.** `builder_config.showcase` was already an allowlisted owner-command surface that nothing consumed. Instead of adding a Showcase identity table, the compiler now consumes it — which retires the competing writer by making it real.

---

## 16.4 Canonical post-closure topology

```text
PUBLIC WALL READ  (no session, no membership, no subaccount)
  GET /verses/showcase/public/:slug/wall            [optionalAuth]
    -> resolvePublicShowcaseContext(slug)
         verses.slug -> verses row -> active gallery_showcase.showcase_wall instance
         verse.visibility === "public"  else 404 (indistinguishable from missing)
    -> viewerScope = "public"
    -> showcase_wall_summary_v1(verseId, 'public')   counts / facets / lead
    -> rora_posts  WHERE verse_id AND metadata @> {showcase:{kind:"work"}}
                   AND visibility IN ('public')
    -> evaluateSelfVersePostVisibility per row (second gate)
    -> projectShowcaseWork  (public-safe; image descriptor only)

MEMBER / OWNER WALL READ
  GET /verses/:id/showcase/runtime + /works          [requireAuth]
    -> resolveShowcaseRuntimeAuthority
         verses row + active membership + active recipe instance + live subaccount
         isOwner = verses.owner_user_id === actor
    -> viewerScope = owner | member  -> visibility allowlist
    -> same aggregate + same predicate + same second gate

WORK CREATE
  POST /verses/:id/showcase/works                    [requireAuth]
    -> resolveShowcaseRuntimeAuthority({ requireOwner: true })
    -> replay probe: metadata.showcaseIntake.{key,actorUserId}   (row IS the record)
    -> validate staged image: same Verse, image, gallery_showcase.work, actor-owned
    -> resolve attachments: active + clean + same Verse, else TYPED REJECTION
    -> verseModel.createVersePost (born unfeatured)
    -> bind image  staged -> bound
    -> optional feature -> mutate_showcase_work_v1 (singleton)

WORK EDIT / FEATURE
  PATCH /verses/:id/showcase/works/:workId           [requireAuth]
  POST  /verses/:id/showcase/works/:workId/feature   [requireAuth]
    -> resolveShowcaseRuntimeAuthority({ requireOwner: true })
    -> mutate_showcase_work_v1(...)   SECURITY DEFINER, one transaction:
         verses FOR UPDATE (owner + not predefined)   <- serialization point
         active membership; active showcase_wall instance
         rora_posts FOR UPDATE (id AND verse_id)      <- shared lookup, no leak
         metadata.showcase.kind = 'work'              <- generic posts excluded
         idempotency replay -> CAS -> patch-shape check
         Resource revalidation (edit)
         demote every other featured Work             <- zero-or-one
         UPDATE + verse_audit_events INSERT           <- atomic

WORK MEDIA INTAKE / ACCESS
  POST   /verses/:id/showcase/media   [requireAuth, uploadResource.single]
    -> createProfileImageResource(authority: gallery_showcase.work, slot: main)
       private object, visibility members, bindingStatus staged,
       deterministic id from (verse,user,subaccount,key) -> retry replays
  DELETE /verses/:id/showcase/media/:resourceId   -> discard staged only
  GET    /verses/:id/showcase/works/:workId/image            [requireAuth]
  GET    /verses/showcase/public/:slug/works/:workId/image   [optionalAuth]
    -> fetch Work (Verse-fenced) -> evaluateSelfVersePostVisibility
    -> ONLY THEN resolveDelegatedImageAccess -> short-lived signed URL -> 302

SHARE / DEEP LINK
  POST /verses/:id/showcase/share -> { path, publiclyReadable, setupPersisted }
  URL coordinates: ?sw=<section>&series=<key>&work=<id>  (history stamped)

WALL / ARTIST IDENTITY
  builder_config.showcase.title  -> compiled ui.wallDisplayName -> wall name
  builder_config.tagline|description -> compiled ui.subtitle    -> wall statement
  verse_sub_accounts(owner).profiledata -> projectArtist        -> artist card

SETUP
  deriveShowcaseSetup(canonical statement, summary, works, resources, persisted)
  share-showcase persisted by POST /showcase/share after a real link is produced
```

---

## 16.5 Writer graph

**One reachable Showcase Work mutation authority.**

| Writer | Reachable for a Showcase Work? | Enforcement |
|---|---|---|
| `POST /:id/showcase/works` | **Yes — the only create** | `requireOwner: true` |
| `PATCH /:id/showcase/works/:workId` | **Yes — the only edit** | `requireOwner: true` + `mutate_showcase_work_v1` |
| `POST /:id/showcase/works/:workId/feature` | **Yes — the only feature** | `requireOwner: true` + `mutate_showcase_work_v1` |
| `POST /verses/aesthetic/posts/create` | **No** | Showcase Verse → 403 (non-owner) / 409 `SHOWCASE_TYPED_MUTATION_REQUIRED` |
| `POST /verses/aesthetic/posts/update` | **No** | Same gate |
| Generic `update_verse_post` RPC | **No** | Unreachable — the only caller is gated above |
| Config Core `PATCH /:id/admin/config` | Identity only | Writes wall name/statement, never a Work |

The generic writers can no longer *construct* Showcase metadata at all: `normalizeShowcaseMetadata`, `resolveShowcaseResourceIds` and `SHOWCASE_FEED_V2` are no longer imported by `verseService.js`. This is asserted mechanically (`showcaseBackendWiringContract`), so the bypass cannot silently return.

`meta.showcase` sent to a generic route **outside** a Showcase Verse is a typed 400 (`SHOWCASE_CONTEXT_REQUIRED`), so stray Showcase metadata cannot be persisted anywhere else either.

**Intentionally retained generic non-Showcase writers.** `createAestheticPost` / `updateAestheticPost` remain the writers for every non-Showcase Verse, unchanged. Reader, Collection Atlas and Discovery Loop branches are untouched.

---

## 16.6 Media lifecycle (§8, item by item)

**Current legacy shape.** `rora_posts.media = [{ url: "<permanent public rora-media URL>", storagePath, kind }]`, world-readable regardless of `visibility`. No Resource row, no lifecycle, no rendition identity.

**New canonical shape.** `metadata.showcase.coverResourceId = <uuid>` — a stable Resource identity and nothing else. No URL, path, bucket, key, or token is persisted on the Work. This deliberately reuses the field that already existed rather than inventing a descriptor vocabulary.

**How new uploads enter Resource Core.** `POST /:id/showcase/media` → `uploadResource.single("file")` (one file, 12 MB ceiling, Resource Core image MIME allowlist) → `createProfileImageResource({ authority: "gallery_showcase.work", slot: "main" })`. The Resource is Verse-scoped, `resource_type: image`, private storage, `bindingStatus: "staged"`. Intrinsic width/height are read from the uploaded header and stored in metadata.

**How Resource visibility aligns with Work visibility.** It deliberately does not mirror it. The bytes are **always private**; the **Work** is the read authority. This is what lets a Work move between Public and Private without ever moving bytes between buckets, and it means a Private Work is refused even to an active member while a Public Work resolves for an anonymous visitor.

**How a protected rendition is resolved.** The media gate loads the Work with the Verse predicate, runs `evaluateSelfVersePostVisibility`, and only on `canView` calls `resolveDelegatedImageAccess`, which re-checks Verse/authority/status/moderation and mints a short-lived signed URL, returned as a 302. Denial is the same 404 an absent Work produces.

**Moderation / removal.** A moderated or removed Resource fails `resolveDelegatedImageAccess` and is absent from `describeDelegatedImages`, so the Work projects `image.kind = "unavailable"` and the surface renders a calm tombstone. No reason is disclosed.

**Replacement / removal.** Choosing a new image in the Composer discards the previously staged upload and takes a fresh upload key. On save, `commitProfileImageResourceChange` binds the new Resource and archives the previous Showcase-authority image (`bindingStatus: "replaced"`).

**Staged / failed uploads.** A staged Resource is never authoritative Work state. Cancelling, or unmounting the Composer without saving, calls `DELETE /:id/showcase/media/:resourceId`, which soft-deletes only rows that are still `staged` and owned by the actor, removes the object, and records `cleanupStatus: complete | retry_required`. A concurrent save wins safely and the bound bytes survive.

**How retry avoids duplicate bytes.** The Resource id is a deterministic UUIDv5-shaped digest of `(authority, verseId, userId, subaccountId, uploadKey)`. A retried upload with the same key finds the existing row, verifies actor/slot/checksum, and replays. A key reused with different bytes is a typed 409.

**Historical public Work images — compatibility.** A legacy URL on a **public** Work still projects, as `image.kind = "legacy_public"`. Those bytes were already world-readable, so nothing new is disclosed.

**Historical Members/Private Works — fail closed.** A legacy URL on a Members or Private Work projects `image.kind = "unavailable", reason: "legacy_protected"`. The known public URL is **never** emitted — proven for all four non-public visibility spellings, including a serialized-payload scan for the URL substring. Visibility is never quietly widened to dodge the migration.

**Backfill procedure.** `node backend-logic/scripts/showcaseLegacyMediaBackfill.mjs --verse=<id>` (dry run) then `--apply`. One Verse per run, `--limit` bounded, `--only` targetable. Resumable (skips Works that already have `coverResourceId`), idempotent (deterministic Resource id per Work+source object), audited (`showcase.work.media_backfill`). Bytes are uploaded and the Resource durably accepted **before** the Work is repointed, and the repoint is conditional on `coverResourceId` still being null so a concurrent canonical save always wins.

**Rollback.** Clear `metadata.showcase.coverResourceId` on the affected Works. `rora_posts.media` and the legacy object are never modified or deleted, so the pre-backfill rendering is fully recoverable.

**Deleting old public objects.** Only after an independent check confirms that every Work referencing a given object resolves through the Resource gate and no other row references it. The script never deletes and prints that condition on every run.

---

## 16.7 Authority matrix

`[PG]` = proven against real PostgreSQL rows in `showcaseWorkMutationPgProof.mjs`. `[C]` = proven in `showcaseCanonicalRuntimeContract.mjs`. `[B]` = proven in the browser suites.

| Scenario | Required result | Actual | Evidence |
|---|---|---|---|
| Unauthenticated create/edit/feature | deny | 401 — every write route is `requireAuth` | [C] |
| Ordinary active member create/edit/feature | deny | `not_found` (no leak); state unchanged | [PG] |
| Moderator/cohost role create/edit/feature | deny | `not_found`; role is not publication authority | [PG] |
| Owner create/edit/feature | allow | accepted | [PG] |
| Explicitly delegated manager | allow only if a real canonical delegation exists | **None exists** → owner-only MVP fallback taken per §1.1 | §16.14 |
| Spoofed browser role/capability | ignore/deny | Body carries no role/authority field; asserted absent | [C] |
| Foreign Verse Work id | deny without leak | `not_found` — same code as missing | [PG] |
| Generic non-Showcase post in a Showcase Verse | absent from reads; unmutatable | Excluded by predicate; `not_found` on mutate; gains no recipe identity | [PG][C] |
| Showcase Work via generic overlapping writer | blocked | 409 `SHOWCASE_TYPED_MUTATION_REQUIRED` (403 first for non-owners) | [C] |
| Foreign Verse Resource id | deny | Verse-scoped lookup; `dependency_failure` | [PG] |
| Guessed same-Verse Resource not valid for actor/work | deny | Image must be actor-owned `gallery_showcase.work`; non-image cover → `dependency_failure` | [PG][C] |
| Removed / moderated Resource | fail closed | `dependency_failure` on write; `unavailable` on read | [PG][C] |
| Private Work as anonymous | absent/denied, no media leak | Excluded; gate 404s; URL never serialized | [C] |
| Members Work as anonymous | absent/denied, no media leak | Same | [C][B] |
| Public Work as anonymous | safe projection only | Public wall renders; no management affordance | [C][B] |
| Feature a Private/Members Work | visibility unchanged | Byte-preserved; `visibility` is not in the operation's vocabulary | [PG] |
| Two concurrent feature attempts | exactly zero-or-one; never two | Exactly one lead survived | [PG] |
| Stale edit | no silent overwrite | `stale_write` + current revision returned | [PG] |
| Identical save retry | one durable result | `replayed: true`; audit count unchanged | [PG] |
| Same key / different payload | reject | `idempotency_mismatch` | [PG] |
| Upload succeeds, work save fails | no duplicate Work; safe staged posture | Draft + staged Resource retained; retry reuses both | [C] |
| Failed transaction / audit | no partial mutation | ROLLBACK left no work state and no audit row | [PG] |
| Public share reload | resolves the same target | `?work=<id>` survives reload | [B] |
| Private share reload unauthorized | no content/media leak | 404 on work and on gate | [C] |

**Explicit limits of this evidence.** The PG proof exercises the real SQL authority against real rows; it does not exercise Express. The JavaScript authority layer is proven by pure-function contracts plus mechanical source assertions (route middleware, `requireOwner` on every write, no body-derived authority, no forbidden storage strings). No authenticated multipart HTTP was run against production, and this report does not claim it was.

---

## 16.8 Featured / concurrency proof

Database-backed, `showcaseWorkMutationPgProof.mjs`:

- feature first Work → accepted, `visibility` byte-preserved on a `private` row, unrelated sibling metadata preserved;
- feature a second Work → accepted, `demoted_ids` reports the previous lead, exactly one featured row remains;
- unfeature the lead → zero featured rows (a valid state);
- unfeature a non-lead → safe, still zero;
- **two concurrent promotions in two transactions → exactly one lead**, never two. The function takes `SELECT … FROM verses … FOR UPDATE` before touching any post, so the second transaction blocks until the first commits and then demotes it rather than co-existing with it;
- foreign / generic / wrong-recipe targets reject as `not_found`;
- replay is safe and produces exactly one audit row;
- a rolled-back transaction leaves neither work state nor audit state.

The client never determines the invariant: `resolveFeaturedWork` reads `summary.featuredWorkId`, and with no server-declared lead it renders **no hero at all** rather than promoting a substitute.

---

## 16.9 Public / private sharing proof

The public boundary is genuinely anonymous. `GET /verses/showcase/public/:slug/wall` uses `optionalAuth`; `resolvePublicShowcaseContext` reads no membership, creates no subaccount, and `ensureSubaccount` does not appear anywhere in the Showcase runtime. A Verse whose `visibility` is not exactly `public` — including a Verse with no value, which predates the column — returns the same 404 as a missing Verse.

The browser proof mounts `/showcase/:verseSlug` **without `mockAuthenticatedApi`**: no session is established at any point. It asserts the public wall renders, public works appear, the Members/Private work is absent, no `New work` control and no setup strip exist, the Materials shelf is absent, and that opening a work writes `?work=<id>` which survives a reload.

The previously-named "anonymous visitor" case in the Phase 5 suite ran through `mockAuthenticatedApi` with a fabricated null subaccount — one of the audit mismatches the recon flagged. It is renamed to **non-owner viewer**, which is what it always was, and the genuinely anonymous journey is the separate test above. No mocked visitor evidence in this report is described as anonymous production-style authority proof.

Share actions return the server's own answer about reachability: `publiclyReadable` is true only when the Verse is public *and*, for a work link, the work is public. A Members/Private work still gets a link, and the copy says the recipient will still need access. A share never grants access.

---

## 16.10 Read-model / performance proof

| Property | Result | Evidence |
|---|---|---|
| Wall GET performs no writes | No impression, feed-feature, taste, embedding or view writer is reachable; the only two RPCs the module may call are the closure functions | [C] |
| Aggregate is side-effect free | `showcase_wall_summary_v1` is `STABLE`; audit and post row counts unchanged across calls | [PG] |
| Pagination is deterministic | Stable `featured → created_at DESC, id DESC`; opaque cursor bound to Verse + viewer scope + series filter | [C] |
| Cursor cannot escalate scope | A cursor minted for `owner` is rejected by a `public` read | [C] |
| Microsecond timestamps survive | Cursor keeps the server text verbatim | [C] |
| Counts / facets not capped at 48 | 61 public works → `work_count: 61`, facets 30/30, lead still resolved | [PG] |
| Featured lookup bounded | Single indexed aggregate, `LIMIT 1` | [PG] |
| Author identity batched | One owner-subaccount read per page, not per card | source |
| Work media batched | One `describeDelegatedImages` call per page; no per-card DB or signed-URL round trip | source |
| Material access minted only on open | Unchanged Resource Core behaviour | preserved |
| Original images not blindly loaded | Intrinsic width/height are supplied for Resource-owned media; **true resized renditions remain deferred** (§16.14) | [C] |
| Query plan uses a suitable index | `EXPLAIN` shows `rora_posts_verse_created_idx` for Verse + ordering | [PG] |
| Public and authenticated caches do not mix | Authenticated: `private, no-store`. Public: `public, max-age=30`. Media gate: `private` in both scopes | source |

Initial mount is **2 requests** for a member/owner (runtime + works) and **1** for a public visitor, versus the previous heavy mutating feed call. No speculative index was added: the one asserted already exists in the fixture schema and matches the query shape.

---

## 16.11 Migration verdict

**NARROW_MIGRATION_REQUIRED + BACKFILL_REQUIRED**

| Artifact | Status |
|---|---|
| `backend-logic/scripts/sql/2026-08-08_showcase_work_mutation_authority.sql` | Authored, proven against disposable PostgreSQL, **NOT APPLIED** |
| `backend-logic/scripts/showcaseLegacyMediaBackfill.mjs` | Authored, guards verified, **NEVER EXECUTED** |

The SQL adds **no table, column, index, role vocabulary or visibility vocabulary** — two functions only. It was applied twice in the fixture to prove idempotence, `EXECUTE` is revoked from `PUBLIC`/`anon`/`authenticated` and granted to `service_role` only (asserted), and it ends with a PostgREST schema reload.

**Production application order**

1. Apply the SQL file. Until it exists, typed edit/feature return a 500 and the wall summary degrades to a page-scoped count that is explicitly labelled `countKind: "loaded"` — it never reports a page count as an exact one.
2. Deploy backend + frontend together. The frontend consumes only the new routes.
3. Optionally run the backfill per Verse: dry run, review, `--apply`.

**Rollback.** Drop the two functions (nothing references them from the database side) and redeploy the previous build. Rolling back the backfill is clearing `coverResourceId`; the legacy media is untouched.

---

## 16.12 Verification ledger

**Showcase**

| Suite | Result |
|---|---|
| `showcaseMetadataContract.mjs` | 106/106 |
| `showcaseWorkAdapterContract.mjs` | 37/37 |
| `showcaseCatalogCompilerContract.mjs` | 63/63 |
| `showcaseBackendWiringContract.mjs` | 11/11 (was 8; rewritten to the new rule) |
| `showcaseCommandsContract.mjs` | 48/48 (was 45) |
| `showcaseCanonicalRuntimeContract.mjs` | **36/36 (new)** |
| `showcaseWorkMutationPgProof.mjs` | **26/26 (new, real PostgreSQL)** |
| `showcase-phase5.spec.ts` | 5/5 (was 4; one added) |
| `showcase-phase6.spec.ts` | 25/25 |

**Resource Core, packs, storage, moderation**

| Suite | Result |
|---|---|
| `verseResourcesContract.mjs` | 128/128 |
| `verseResourcePrivateStorageContract.mjs` | 27/27 |
| `verseResourceModerationContract.mjs` | 23/23 |
| `verseResourcesEndToEndContract.mjs` | pass |
| `resourcePacksContract.mjs` | 56/56 |
| `resourcePackFileBackedContract.mjs` | 32/32 |

**Neighbouring recipes and membership/profile authority**

| Suite | Result |
|---|---|
| `readerCanonicalRuntimeContract.mjs` | 16/16 |
| `readerMetadataContract.mjs` | 61/61 |
| `readerWorkAdapterContract.mjs` | 26/26 |
| `readerCatalogCompilerContract.mjs` | 67/67 |
| `readerParticipationContract.mjs` | 14/14 |
| `readerShapeContract.mjs` / `V2` | 60 / 10 |
| `readerDesignStudioCertification.mjs` | 16/16 |
| `readerWorkMutationPgProof.mjs` | 13/13 |
| `collectionAtlasBackendWiringContract.mjs` | 17/17 (neighbour guard updated) |
| `channelHubProfile*` (5 suites) | all pass, incl. 41 adversarial matrix rows |
| Channel Hub / privilege / realtime Vitest suites (8 files) | 180/180 |

**Whole-repository sweep**

`backend-logic/tests/*.mjs` excluding PG proofs: **114 pass / 12 fail**, then 10 of those 12 resolved as environmental or pre-existing and 2 fixed:

| Failing file | Disposition |
|---|---|
| `collectionAtlasBackendWiringContract.mjs` | **Fixed** — neighbour guard updated to the new Showcase rule |
| `discoveryLoopBackendWiringContract.mjs` | **Partially fixed** — Showcase guard updated; its remaining failure (`resolveVerseRoleForUser`) is **pre-existing**: that symbol does not exist in `verseService.js` at `HEAD` either |
| 8 × `*.test.mjs` (Channel Hub, privilege, realtime) | **Environmental** — Vitest suites run under bare node in the sweep; **180/180 pass** under `npx vitest run` |
| `confidence.mjs` | **Pre-existing** — 2 checks want `backend-logic/migrations/`, which does not exist in this tree |
| `variantLayerOperationalHardeningContract.mjs` | **Pre-existing** — 3 `invalidationBroadcast` assertions; that file is unmodified by this run and the test references nothing this run touched |

**Build and lint**

| Command | Result |
|---|---|
| `vite build` | pass (pre-existing chunk-size warning only) |
| `eslint` on all changed/added Showcase, `verseNav.jsx`, `main.jsx` | 0 errors, 0 new warnings (2 pre-existing `verseNav` dep warnings remain) |
| `node --check` on the operator script | pass; refuses to run without `--verse` |

**Historical tests changed, with the rule transition documented in-file**

| Test | Old rule (superseded) | New rule |
|---|---|---|
| `showcaseBackendWiringContract` ×3 | The generic post path IS the Showcase Work writer | The generic path recognises a Showcase Verse and REFUSES; generic writers cannot build Showcase metadata at all (+3 stronger assertions) |
| `showcaseCommandsContract` ×1 | The block captures `focusPostId` at mount via a transient ref | The runtime owns durable URL state, still accepts `focusPostId`, never writes it back, and stamps history (+4 assertions) |
| `collectionAtlas` / `discoveryLoop` "showcase wiring intact" | `normalizeShowcaseMetadata` + `SHOWCASE_FEED_V2` present in `verseService` | `isShowcaseVerseContext` + `resolveShowcasePublicationAuthority` + `SHOWCASE_TYPED_MUTATION_REQUIRED` present |
| `showcase-phase5/6` fixtures | Feed-shaped works; owner controls from `viewer.viewerCanManage` | Runtime-shaped works; controls from server `capabilities`. **Acceptance assertions unchanged**; one test renamed for truthfulness; one anonymous test added |

No historical assertion was weakened. Every changed assertion is stricter than the one it replaced.

---

## 16.13 Recon finding disposition

| ID | Disposition | Note |
|---|---|---|
| SW-R01 | **fixed** | `visibility` is not in the feature operation's patch vocabulary; PG-proven byte-preserved on private and members rows |
| SW-R02 | **fixed** | Owner-only publication rederived server-side; member and moderator both denied [PG] |
| SW-R03 | **fixed** | `metadata @> {showcase:{kind:"work"}}` required for reads and mutations; generic posts excluded and unmutatable; generic writers cannot erase metadata |
| SW-R04 | **fixed** | Verse predicate shares the row lookup in both the service and the SQL; foreign id is indistinguishable from missing |
| SW-R05 | **fixed** | Server `capabilities`; `viewerCanManage` / `managerByRole` / `currentUserRole` removed from the surface (asserted absent) |
| SW-R06 | **fixed** | New media is Resource-owned and private; legacy protected media fails closed; backfill authored |
| SW-R07 | **fixed** | Staged-then-bound intake, deterministic retry identity, discard on abandon, conditional cleanup claim |
| SW-R08 | **fixed** | `uploadResource.single` — one file, 12 MB, Resource Core image MIME allowlist; composer copy matches |
| SW-R09 | **superseded by owner decision (§1.2), then fixed** | Zero-or-one, atomic, concurrency-proven |
| SW-R10 | **fixed** | Series is a Work facet everywhere: archetype `boards` capability retired, presentation capability list corrected, section renamed Series, Command label/keywords corrected (action key unchanged) |
| SW-R11 | **fixed** | Real anonymous public boundary + honest `publiclyReadable`; the mislabelled "visitor" test renamed |
| SW-R12 | **fixed** | `?sw=&series=&work=` URL state, stamped history, Back/reload proven in-browser |
| SW-R13 | **fixed** | Artist is the Verse owner's Verse-scoped subaccount projection; a member-authored Work cannot hijack it |
| SW-R14 | **fixed** | `builder_config.showcase.title` now genuinely consumed by the compiler; About copy corrected |
| SW-R15 | **fixed** | Statement is data-backed; share persists only after the server produces a link |
| SW-R16 | **partially fixed** | `.sw-scroll` is reset on every work/section/composer transition (navigation correctness). Focus placement and restoration remain polish |
| SW-R17 | **partially fixed** | `aria-label` + `aria-current` added to spine and tab-bar buttons. Full tablet nav semantics remain polish |
| SW-R18 | **deferred to owner polish** | The featured hero is still a focusable `role=button` containing buttons |
| SW-R19 | **partially fixed** | Composer fields have real `<label for>`, the file input is a labelled control, visibility is a `radiogroup`, errors are `role="alert"` + `aria-describedby`, the text note is a `dialog`. Focus trap, Escape and focus restoration remain polish |
| SW-R20 | **deferred to owner polish** | Microcopy contrast unchanged |
| SW-R21 | **deferred to owner polish** | Tablet "New work" treatment unchanged |
| SW-R22 | **fixed** | About is now in the phone tab bar (the nav list is shared between spine and tab bar) |
| SW-R23 | **deferred to owner polish** | 320 Set-rail overflow needs an owner decision on intentional peeking |
| SW-R24 | **fixed** | Dedicated read model, cursor pagination, load-more, exact whole-Verse counts/facets, no feed side effects |
| SW-R25 | **partially fixed** | Intrinsic width/height now travel with Resource-owned media and are applied to `<img>`. **True resized renditions are deferred** — Resource Core has no image-processing pipeline, and fabricating a rendition vocabulary without one would be a false claim. The gate is already rendition-keyed, so adding them later needs no contract change |
| SW-R26 | **fixed** | A failed Materials list is an explicit error state with retry, not an empty shelf; an unresolvable attachment is a typed rejection at write time and a tombstone at read time |
| SW-R27 | **partially fixed** | Attachment drops and unresolvable cover images are now typed rejections. Text truncation/coercion inside the bounded normalizer is unchanged (the caps are also enforced client-side, so a save cannot silently lose a field the user could still see) |
| SW-R28 | **fixed** | The `builder_config.showcase` allowlist entry is no longer an apparent authority — the renderer consumes it |
| SW-R29 | **still open (out of scope)** | Verse 208's stale active recipe instance is a production lifecycle cleanup; this pass mutated no production data |
| SW-R30 | **deliberately unchanged** | Showcase remains unregistered and unbound (§16.16) |
| SW-R31 | **fixed** | Replaced with real database-backed authority/concurrency proof plus a genuinely anonymous browser journey; the mislabelled visitor test is renamed |

No finding disappeared silently.

---

## 16.14 Residual risks

1. **The SQL is unapplied.** Until it is, typed edit/feature 500 and the wall summary degrades to `countKind: "loaded"`. The degradation is labelled, never disguised as an exact count.
2. **Legacy protected media is dark until backfilled.** Members/Private Works with legacy URLs render a tombstone. This is the intended fail-closed posture and it is user-visible.
3. **The backfill moves bytes.** It is dry-run-by-default, one Verse at a time, resumable and non-destructive, but it has never been executed. Run it per Verse with review.
4. **Staged Resource cleanup can need a retry.** If object deletion fails, the row carries `cleanupStatus: "retry_required"`. There is no sweeper; these are private, unreferenced, soft-deleted rows.
5. **Owner-only is a real product limit.** No delegated curator can publish today. A co-host on a multi-person studio wall is blocked until the delegation decision in §16.16.
6. **Public artist avatars are withheld.** Profile media is member-visibility, so an anonymous visitor sees the initial-letter fallback. Correct, but a visible difference from the members' view.
7. **`displayOrder` is a curatorial refinement, not the pagination key.** Ordering is `featured → newest`; `displayOrder` is applied to loaded works. Across a partially-loaded multi-page wall, curated order is not globally honoured. A JSON numeric cannot be ordered deterministically in this query layer; making it global would need a real column.
8. **Retiring `defaultFeatures.boards` changes compiled output.** Any `gallery_showcase` Verse loses the board route/policy on its next recompile. The Showcase renderer is full-bleed one-region and never exposed a board surface, so this removes an unreachable claim — but it is a manifest change, not only copy.
9. **`builder_config.showcase.title` becomes live.** A Verse carrying a dormant value will start rendering it as the wall display name. It falls back to the Verse name when unset, so a Verse without one renders exactly what it renders today.
10. **Pre-existing red suites remain red** (`variantLayerOperationalHardeningContract`, `confidence.mjs`, one `discoveryLoop` assertion). Untouched by this run and unrelated to Showcase.

---

## 16.15 Updated polish handoff

Safe to tackle next; none of it is blocked on further architecture:

1. Split the featured hero's parent click target from its child action buttons (SW-R18).
2. Focus placement on view change and focus restoration on Back (SW-R16 remainder).
3. Composer/dialog focus trap, Escape handling, focus restoration (SW-R19 remainder).
4. Real tabs, or plain filter buttons, for the Materials shelf.
5. Raise microcopy contrast above 4.5:1 and reconsider the 7.5–10 px spine/caption sizes (SW-R20).
6. Tablet spine: the "New work" treatment at the 74 px rail (SW-R21).
7. The 320 px Set-rail overflow and counter containment — needs the owner's call on intentional peeking (SW-R23).
8. Whitespace, Work Detail proportions, long-content composition.
9. Artist card, Work frame/matte, Studio Material styling, onboarding styling.
10. Setup-strip dismissal persistence (still local state).
11. A complete keyboard / Axe / touch / zoom certification matrix.
12. Optional: resized renditions once Resource Core grows an image pipeline — the gate is already rendition-keyed.

---

## 16.16 Future Design Studio handoff

Showcase is **still unregistered and unbound**. No Shape Contract, control catalog entry, preview renderer, preset family, registry descriptor, binding policy, or recipe-instance stamp was added, and the stale legacy design config was not reused as Studio state.

**Product and authority semantics the eventual mutable ledger and Shape Contract must treat as FIXED:**

| Semantic | Fixed truth |
|---|---|
| Publication authority | Verse owner only. Never a role label, a Resource-manager boolean, or Work authorship |
| Featured | Zero-or-one lead per Verse, server-enforced, atomic, visibility-preserving. Never a design value |
| Work identity | A post is a Work only with `metadata.showcase.kind === "work"` |
| Work visibility | `public` / `members` / `private`, owned by the typed mutation boundary |
| Main Work media | A Resource identity (`coverResourceId`). Never a URL. Resolved through a visibility-enforcing gate |
| Materials | Resource Core owns type, visibility, storage, access, archive, moderation, audit, pack import |
| Series | A bounded facet on each Work. There is no Set entity, lifecycle, ordering, or permission |
| Artist identity | The Verse owner's Verse-scoped subaccount projection |
| Wall name / statement | `builder_config` through Config Core → compiled `showcaseWall` feature. Content, never presentation |
| Read model | Recipe-owned, viewer-scoped, paginated, side-effect free; counts and facets describe the whole Verse |
| Navigation coordinates | `?sw=<section>&series=<key>&work=<id>`, history-stamped. Sections: wall, works, series, materials, about |
| Public boundary | Public Verse + public Works only; read-only; no subaccount required |
| Command actions | Exactly seven, keys unchanged (`open-sets` retains its key; only its label was corrected) |
| Setup | Seven manifest task keys; all data-backed except `share-showcase`, which is bound to a real link event |
| Error semantics | Hidden, foreign and missing are one indistinguishable 404 |

**No new global control kind, preview capability, or Config Core primitive is required** by this closure. The eventual contract can be built on the existing Channel Hub / Reader architecture. Two coordinates that must be resolved *before* a contract freeze, because they are product decisions and not presentation:

1. **Delegated curation.** Owner-only is the MVP fallback taken under §1.1 because no canonical server-owned Showcase-curation delegation primitive exists. If a delegated curator is wanted, that is a Command/role decision, and `capabilities` is already the surface it would flow through.
2. **The Work card's 4:5 crop.** Still an unresolved owner decision; it affects how art is cropped and is not automatically mutable.

---

## 17 Exit gate

| Condition | Met |
|---|---|
| Ordinary membership no longer implies publication authority | ✅ |
| Server-owned Showcase management authority is exact | ✅ |
| Create/edit/feature target exact Verse + recipe + Work identity | ✅ |
| Generic post path cannot contaminate or erase Showcase Work identity | ✅ |
| Main Work media is canonical Resource-owned for new writes | ✅ |
| Members/Private media cannot leak by public URL | ✅ |
| Historical protected Work media has a fail-closed + backfill path | ✅ |
| Failed/retried media/work saves do not duplicate or silently orphan data | ✅ |
| Featured is zero-or-one, atomic, concurrency-proven, visibility-preserving | ✅ |
| Dedicated Showcase reads have no social-feed write side effects | ✅ |
| More than 48 Works no longer corrupt recipe truth | ✅ |
| Series is honestly a Work facet, not a fake Set entity | ✅ |
| Wall/About artist identity comes from safe owner Verse identity | ✅ |
| Wall statement has one canonical owner/writer | ✅ |
| Public Wall/Work sharing is genuinely public only for public content | ✅ |
| Private/member content fails closed | ✅ |
| Setup reflects canonical state | ✅ |
| Real server-level role/foreign/stale/replay/concurrency tests pass | ✅ |
| Required SQL/backfill authored and disposable-proven, not applied live | ✅ |
| Resource Core, catalog/compiler, Command and unaffected regression floors green | ✅ |
| Showcase remains unbound/unregistered in Design Studio | ✅ |
| No deployment, commit, push, or production mutation | ✅ |

**SHOWCASE LOGICAL GREEN — READY FOR OWNER POLISH.**

The next execution is deliberately visual/product polish, not more hidden architecture work. Any remaining ugliness in Showcase is presentation debt, not a hidden security or data-integrity problem.
