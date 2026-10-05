# Phase 8B Main closure — public recipe metadata

Status: **LOCAL_COMPLETE_DEPENDENCY_PENDING**. Implemented and rehearsed on the October 5 current-schema disposable clone. No production writes, environment changes, deployment, push, frontend changes or device actions. Lead integration, production migration/deployment and live acceptance remain.

Worktree: `/home/iamnaym0ri/projects/rora-p8b-main-metadata`; starting commit `dd9b2c04` (the existing helper checkout survived the restart). Scope is parking.md S2.B. Security source and prior edit-gate/moderator reports were read before editing. Existing policy, classification and hold rules were reused; there is no new keyword list.

## Inventory and implementation

The four recipe metadata normalizers and their canonical writers were traced, including their immutable fields, partial-merge behavior, generic-writer exclusions, share projections and typed read models.

| Persisted namespace | Public author text screened |
|---|---|
| `reader` | title, excerpt, topic, sourceLabel |
| `collectionAtlas` | title, note, sectionLabel, tags, sourceLabel, sourceUrl, credit |
| `discoveryLoop` | title, caption, promptLabel, dropLabel, tags, moodTags, interestTags, sourceLabel, sourceUrl, credit |
| `showcase` | title, statement, medium, year, series, credits, client, location, dimensions, processNote |
| Root post metadata | vibeTags: freeform tags rendered by the shipped Aesthetics post focus |

These are explicit persisted-field allowlists, including public source URLs which can be displayed as link labels. Trusted recipe/layout identifiers, topic/prompt/drop keys, Resource ids, timestamps, curatorial flags, source/configuration code, and unknown future metadata are not treated as prose. No recursive metadata scan was added. Verse/recipe configuration identity is a separate writer domain; this repair concerns post metadata and the equivalent freeform post tags.

- Generic Reader/Atlas/Discovery creates screen normalized metadata before insert. Atlas and Discovery edits screen the merged metadata, including label/tag-only changes. An omitted recipe namespace now preserves its accepted stored object.
- Typed Reader edits screen the merged body and metadata. Typed Showcase create previously had no publication gate at all; create and edit now use the same existing gate. Generic Showcase/Reader mutation exclusions and typed immutable-field authority stay intact.
- Refused content is not written. Held content carries the existing `metadata.moderationGate`; insert/update triggers materialize the hold atomically. An approved edit never releases an existing hold. Pure unchanged-content operations retain the existing gate.
- The gate's source digest and the Python worker include the ordered public prose. A successful image scan cannot release a verdict bound to older metadata. Posts with no such prose retain the previous digest exactly. No existing row is backfilled or relabelled as screened.

## Read leakage closed

Holding the metadata alone was insufficient: typed Reader list/saved/profile-saved previews and Showcase list/detail/media paths previously applied audience visibility without the shared publication disposition. They now call the existing moderation read filter before projecting recipe prose. Removed/quarantined metadata cannot survive as a title or preview shell. Authors retain the existing held management text view; mutations/deletion still use owner authority so an author can repair or delete held/removed content. Showcase held bytes remain denied to the author as well.

Typed work projections carry the existing `_moderation` annotation when available. Pagination advances using the consumed raw page even if every row on it is withheld. The Showcase whole-wall SQL summary excludes non-visible/pending posts before computing counts, Featured id and Series facets. Peer review found that only the Main POST share branch used `accessiblePostReference`; the Verse POST branch read raw recipe metadata. This branch now applies the same shared anonymous post authority before preview generation, and builds the payload from that authority's current row. Both public JSON and crawler OG use this resolver. The initial report overgeneralized the Main guard; this sentence records the corrected finding. This change does not substitute display filtering for byte authorization.

## Database change and a discovered schema mismatch

`backend-logic/scripts/sql/TRACK_B_2026-10-05_recipe_publication.sql` adds an optional server-generated `moderationGate` to `mutate_showcase_work_v1`'s edit patch. It validates object/null and commits it in the same metadata UPDATE as the prose. Existing feature, CAS, retry fingerprint, Resource validation and grants remain in force. It also adds the summary moderation predicate described above.

The full production-schema rehearsal uncovered a prior Showcase failure hidden by its slim proof fixture: real `rora_posts.updated_at` is **timestamp without time zone**, while the RPC returns **timestamptz**. Stale/invalid branches returned the uncast stored timestamp, raising PostgreSQL 42804 instead of the semantic conflict. The touched RPC now explicitly casts those return values. The earlier standalone Showcase proof created a timestamptz fixture column and could not detect this mismatch.

The migration edits known function fragments and preserves the deployed CRLF function-body convention. A missing/unexpected fragment aborts. It changes no table, row data, RLS or grant. The paired `.rollback.sql` restores both original function definitions byte for byte. Production application belongs to the lead; the repo's apply rule is satisfied here by the authorized clone rehearsal, not a claim that production was changed.

## Verification

Evidence directory: `docs/reports/phase8b-main-closure-metadata-2026-10-05-evidence/`.

| Check | Result |
|---|---|
| `publicationGateEdits.test.mjs`, `recipePublicationRead.test.mjs`, `recipePublicationShare.test.mjs` | **79/79 PASS**. Real generic/typed handlers and gate; mocked storage/policy/database boundaries. Includes creates, every Showcase field, partial Reader/Atlas/Discovery edits, failed policy, hold feedback, typed read/media suppression, actual shared read-filter dispositions. |
| `recipePublication.contract.mjs` | **71 assertions PASS**. Every allowlisted recipe field create/edit, tag arrays, identifiers/code exclusion, required policy failure, real Python source-digest parity including Unicode, current scan release and stale metadata refusal. Python pure functions are extracted with AST; no provider/model startup. |
| `recipePublication.pgproof.mjs` | **10/10 PASS** against a fresh current-schema clone. Apply twice; exact rollback/reapply; service-role writer and runtime reads; atomic post/hold; public/member facet suppression; retry and stale CAS; invalid gate; feature preserves hold; approved edit leaves old hold; held create; writer grants unchanged. |
| Existing publication gate contract | PASS |
| Existing Reader / Showcase metadata contracts | **74/74, 106/106 PASS** |
| Existing Atlas / Discovery metadata contracts | **160/160, 241/241 PASS** |
| Existing Reader / Showcase canonical runtime contracts | **16/16, 36/36 PASS** |
| Existing Verse anonymous post read-rule suite | **15/15 PASS**, run together with the retry/preview tests |
| Syntax / whitespace | JS checks and `git diff --check` PASS |

The fresh database is `metadata_publication_proof`, cloned from the lead's October 5 restore. It contains synthetic fixture ids 997xx only; no live provider traffic. The proof writes a sanitized receipt with original/applied function hashes. Root owns clone/environment cleanup. The local dependency symlink reuses the existing backend toolchain and is not committed.

## Lead rollout and client receipt

1. Integrate this scoped commit with the moderator/privacy work. The moderator token must cover full metadata; that agent confirmed it does. Its older edit-gate proof needs metadata-aware digest expectations, and that agent owns those updates.
2. Reconcile legal implementation bindings centrally after integration, if their manifest covers these changed files.
3. Apply the rehearsed migration after backup/catalog checks, outside an active device window. The proof receipt records exact original/applied MD5s for both changed functions and unchanged edit-hold trigger.
4. Deploy API and embed worker together. During mixed versions, metadata-bearing media holds remain held on digest mismatch; they are not released unsafely. Pre-existing recipe media holds with the older digest require current re-screening or human review; no mass backfill is authorized by this repair.
5. Verify supported generic and typed paths with benign controlled fixtures and the current policy, then relay the new contract. Keep device/live checks open until those observations exist.

Client contract is additive: prohibited metadata returns existing **422 `content_refused`**. Successful held generic creates and Showcase creates/edits add **`review: {status: "in_review", reason: <existing hold reason>}`**; generic/Reader edits already use that contract. Typed Reader/Showcase work reads may include the existing `_moderation` object. Requests, recipe field semantics, Resource ids, cursor format and curatorial authority are unchanged. Read results/facets omit held content for other viewers. No frontend edit was made.

Rollback: revert this scoped code and use the paired SQL rollback. That restores pre-repair behavior, including the metadata policy gap and the pre-existing Showcase timestamp mismatch; it is a recovery procedure, not a claim that the previous behavior is acceptable. Retaining the migration while code rolls back preserves the summary filter and permits old patch shapes.

Not claimed: production applied/deployed, device UI acceptance, full Verse acceptance, source baseline M or final release C. No secrets or production fixtures were written into the report/evidence.

## Peer-review follow-up — retry feedback and Verse previews

A lost successful response could cause a Showcase create replay or Reader/Showcase edit replay to omit `review` because the gate now saw unchanged content. Replay feedback now reads the current moderation subject state. A still-pending work returns the same additive `in_review` response; after human clear it does not falsely report a hold merely because persisted gate metadata remains. Ordinary unchanged or approved typed mutations also preserve feedback about an existing hold. An unavailable authoritative state read fails the request rather than implying publication; the committed mutation remains safely replayable. There is no SQL change in this follow-up.

Six handler regressions cover all three replay paths before/after human clear; an additional helper regression covers unreadable state. Eighteen resolver tests cover four recipe previews, clean anonymous success, held/removed/quarantined denial at the shared authority boundary, failure without raw-preview fallback, and choosing the current authorized row over an older held snapshot. These are handler/resolver tests with the shared authority boundary mocked; the existing Verse read-rule suite covers its anonymous authority decisions. Latest combined receipt: `retry-preview-tests.log` (94/94: 79 handler/read/resolver tests plus 15 existing Verse authority tests). Initial 54-test logs are retained as earlier scoped evidence.
