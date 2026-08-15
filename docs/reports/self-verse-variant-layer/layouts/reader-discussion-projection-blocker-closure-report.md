# Reader discussion projection blocker closure

Date: 2026-08-15

Execution key: `reader_discussion_projection_blocker_closure`

Recipe: `editorial_journal.reader` version `1`

## Executive verdict

**GREEN / READER_LOGIC_STABLE_FOR_LAYOUT_DESIGN**

The R-01 design blocker is closed. `discussionEnabled` now survives the existing viewer-safe Reader metadata projection only when the durable value is the literal boolean `true`. Explicit `false`, absence, and malformed historical values project as `false`; unknown metadata remains excluded. The shared list/item projection and the production discussion service consequently agree without treating the boolean as an authorization token.

No route, response envelope, service signature, writer, database object, migration, role, permission, visibility rule, lifecycle rule, or Design Studio artifact changed. The existing deep recon is now sufficient input for the separate Claude Design phase; no additional Reader recon pass is required.

## Baseline and dirty-worktree ownership

- Branch: `main`.
- Baseline HEAD: `daf31f4449266eb7ed5cc3948881d5cf2eb48f9a`.
- Pre-existing owner-authored dirty files: `docs/parking3.md` and `docs/parkingLot.md`; neither was edited by this closure.
- Pre-existing recon outputs: `docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-deep-recon-report.md` and `reader-alternative-layouts-recon-evidence/`; neither was rewritten.
- Closure source/deliverable writes visible to Git: the three code/test files listed below and this report.
- The required browser specs also regenerated 26 ignored files under their established `rora-frontend/test-results/recipe-era/self-verse-variant-layer/reader/` closeout, responsive, and Studio evidence directories: 24 screenshots were regenerated and two suite ledgers used their existing append contract. These are test outputs, not production or committed deliverables; no trace was retained.

## Pre-fix reproduction and root cause

The diagnosis still matched current HEAD before editing:

1. `normalizeReaderMetadata` accepts the publication-time choice and writes a normalized value on creation (`backend-logic/verseArch/recipes/readerMetadata.js:127-170`).
2. Updates preserve the stored literal `true` and do not accept an edit-time toggle (`readerMetadata.js:166-170`).
3. `projectReaderMetadata` returned its safe allowlist without `discussionEnabled` (`readerMetadata.js:313-329` before this patch).
4. `projectReaderWork`, archive extras, and `requireDiscussionWork` all consume the safe projection (`backend-logic/verseArch/recipes/readerRuntimeService.js:813-833,944-958,1150-1155`). Missing therefore became disabled, and the discussion service returned `READER_DISCUSSION_NOT_FOUND`.
5. The frontend already consumes only a literal projected `true` (`rora-frontend/src/blocks/features/reader/readerWork.js:46-53,83-143`; `useReaderRuntime.js:1192-1231`; `ReaderView.jsx:521-578`). Browser fixtures could exercise that UI by supplying the field directly, but did not repair production reachability.

Fresh pre-fix output from raw writer normalization through the shared work projector was:

```json
{
  "rawDiscussionEnabled": true,
  "projectedHasKey": false,
  "projectedValue": null,
  "itemDiscussionEnabled": null,
  "itemDiscussionSurfaceEnabled": false
}
```

The first import attempt was made without loading the backend environment and stopped at the established `SUPABASE_URL` guard. Loading `backend-logic/.env` allowed the read-only deterministic proof to run; this was setup isolation, not a product failure and caused no database request or mutation.

No schema or frozen-contract contradiction was found at Checkpoint A, so the narrow closure was authorized to continue.

## Implemented safe-projection semantics

The only production change is the following allowlisted field in `projectReaderMetadata`:

```js
discussionEnabled: reader.discussionEnabled === true,
```

This has deliberate fail-closed semantics:

- durable boolean `true` projects as `true`;
- durable boolean `false` projects as `false`;
- absent, `null`, strings such as `"true"`/`"1"`, number `1`, arrays, and objects project as `false`;
- no adjacent Reader metadata key was added;
- no raw truthiness coercion is used at the viewer boundary;
- moderation state, internal identifiers, storage coordinates, and unknown metadata remain excluded.

Historical works without the field remain discussion-disabled. The value remains an immutable publication choice in Reader v1; it does not grant visibility, membership, commenting, reply, moderation, or deletion authority.

## Files changed

| File | Reason |
|---|---|
| `backend-logic/verseArch/recipes/readerMetadata.js` | Restore one sanctioned, strictly normalized boolean to the viewer-safe projection. |
| `backend-logic/tests/readerMetadataContract.mjs` | Update the safe-key allowlist and prove create/default/immutable-update behavior, strict read normalization, and unknown-key exclusion. |
| `backend-logic/tests/readerDiscussionProjectionContract.test.mjs` | Add raw persisted metadata → safe projection → shared work projection → real `listReaderDiscussion` service regression coverage, including adversarial denial and query-count checks. |
| This report | Record the closure and certification gate. |

There were no frontend source changes. `readerRuntimeService.js` required no consumer adjustment: all consumers already checked `=== true` and became correct when the safe projection was restored.

## Raw metadata to HTTP/presentation proof

```text
rora_posts.metadata.reader.discussionEnabled
  → normalizeReaderMetadata / immutable merge
  → projectReaderMetadata (strict viewer-safe boolean)
  → projectReaderWork
      ├─ listReaderWorks
      └─ getReaderWorkProjection
  → GET /verses/:id/reader/works and /works/:workId
  → frontend normalizeWork (literal true only)
  → useReaderRuntime active-work effect
  → GET /verses/:id/reader/works/:workId/discussion
  → listReaderDiscussion
      → resolve Reader/member authority
      → fetchAuthorizedSelfVersePost
      → reject disabled after authorization, or load bounded discussion
  → ReaderView discussion surface
```

The route delegates remain unchanged at `backend-logic/verseArch/recipes/readerRoutes.js:61-86,112-131`. List and item reads both call the same `projectReaderWork` at `readerRuntimeService.js:961-966,989-1052`. The frontend transport remains unchanged at `useReaderRuntime.js:199-202,1192-1231`.

The post-fix deterministic projection output is:

```json
{
  "rawDiscussionEnabled": true,
  "projectedHasKey": true,
  "projectedValue": true,
  "itemDiscussionEnabled": true,
  "itemDiscussionSurfaceEnabled": true
}
```

The new service test begins with `normalizeReaderMetadata(... discussionEnabled: true)`, constructs the persisted row shape, proves both safe and work projections, and invokes the production `listReaderDiscussion` export. The valid empty discussion resolves as `{ threads: [], nextCursor: null }`. Removing the new projection line makes both the metadata contract and this service test fail.

## Authority, privacy, and adversarial matrix

| Durable/work state | Safe projection | Production service result | Proof |
|---|---:|---|---|
| Explicit `true`, active work, authorized active member | `true` | Existing discussion service is reachable; valid empty result succeeds | New service regression, enabled case |
| Explicit `false` | `false` | `READER_DISCUSSION_NOT_FOUND` 404; no comment query | New service regression matrix |
| Field absent | `false` | Same typed 404; no comment query | Metadata contract plus service matrix |
| Malformed string, number, object, array, or null | `false` | Same typed 404; no comment query | Metadata strict matrix plus service matrix |
| Archived work | Boolean never becomes authority | Existing content substrate denies before discussion metadata; `READER_WORK_NOT_FOUND` 404 | Service denial-path matrix plus canonical runtime lifecycle test |
| Private work without viewer access | No protected projection | Existing indistinguishable `READER_WORK_NOT_FOUND` 404 | Service denial-path matrix plus canonical visibility tests |
| Cross-Verse target | Not read for the requesting Verse | Existing indistinguishable `READER_WORK_NOT_FOUND` 404 | Service denial-path matrix plus PostgreSQL participation proof |
| Unknown sibling metadata | Dropped | Cannot reach response | Updated safe-key assertion |

The service still resolves the Reader recipe, active membership, Verse-scoped subaccount, authorized post, lifecycle, and visibility before checking enablement. Comment creation still passes through the existing service-role RPC and moderation/identity owners. Neither browser data nor the projected boolean can bypass those checks.

## Request and query-count comparison

The production diff adds a pure object property and no I/O:

- Archive/list extras remain one `saved_content` batch, one presence batch, and one `reader_discussion_previews_v1` RPC for the page. The existing participation contract proves there is no per-work preview query.
- Item/list projection performs no new query.
- Opening an enabled discussion uses the already-existing discussion request and bounded service queries; it is now reachable rather than incorrectly rejected.
- The deterministic valid-empty service harness records one authorization-substrate call and, inside the service boundary, one modeled actor-subaccount read, one work-row read, and one root-comments read. There is no reply/profile read for an empty result.
- Disabled, absent, and malformed cases record the actor and work reads only, then return the existing typed 404 without loading comments.
- Archived, unauthorized, and cross-Verse cases stop at the authorization substrate before the work metadata row or comments are loaded.

No duplicate archive fetch, per-work N+1, per-comment N+1, timer, cache, or responsive remount was introduced.

## Frozen Reader and Design Studio integrity

All relevant source paths are absent from the scoped diff, and the active suites re-derived the frozen artifacts:

- predecessor hash unchanged: `sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9`;
- active successor hash unchanged: `sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25`;
- successor remains schema `1.3.0`, capability `1.1.0`, 8 surfaces, 12 coordinates, and 6 presets;
- production registry exact resolution, Reader default-binding policy, Apply convergence, previews, controls, token projection, and predecessor compatibility all pass;
- the browser Studio exposes the same 12 coordinates at desktop, tablet, phone, and 200% zoom;
- a read-only production select on 2026-08-15 found 3 active Reader v1 instances (Verses 183, 189, and 190), all 3 still `sealed` on the exact successor hash.

No binding or fleet lifecycle operation was invoked. The fleet check was read-only.

## Verification commands and results

| Verification | Result |
|---|---|
| `node --check` on the production module and both changed/new tests | 3/3 passed |
| `node backend-logic/tests/readerMetadataContract.mjs` | 74/74 passed |
| `npx vitest run tests/readerDiscussionProjectionContract.test.mjs --reporter=verbose` | 1 file, 9/9 tests passed |
| Explicit ten-file Node contract floor with backend `.env` | 16/16 Node-runner tests; 297 embedded assertions passed |
| `node tests/readerParticipationPgProof.mjs` | 15/15 passed against disposable embedded PostgreSQL |
| Playwright participation + closeout/Work/Focus + responsive/a11y + Reader Studio, four workers | 146/146 passed in 23.1 minutes |
| `npm run build -- --outDir <temporary-directory>` | Passed; Vite 6.4.3, 2,380 modules, 20.93 seconds |
| Read-only production Reader fleet audit | 3/3 active instances exactly sealed on the certified successor |
| Tracked and new-file diff whitespace checks | Passed |

The ten-file Node floor comprised `designStudioApplyConvergence`, `designStudioDefaultBindingPolicy`, `readerCanonicalRuntimeContract`, `readerCatalogCompilerContract`, `readerDesignStudioCertification`, `readerMetadataContract`, `readerParticipationContract`, both Reader Shape Contract suites, and `readerWorkAdapterContract`.

The production build retained the existing main/vendor chunk-size warnings documented as recon R-10. They are unchanged and do not affect this closure. No frontend lint was run because no frontend file changed; syntax checks covered every changed backend JS/MJS file.

## Fixed, partially proven, deferred, and unchanged findings

### Fixed

- **R-01 (`LOGIC_DEFECT`, P1):** the safe projection omission is fixed, strict normalization is enforced, and enabled discussion reaches the real service boundary from raw persisted metadata.
- The old safe-key assertion no longer codifies the omission; two independent tests now regress if the field is dropped.

### Partially proven

- Browser participation remains deterministic fixture presentation proof. Production projection/service reachability is now covered independently by the new service regression; no live production comment was created because live mutation was forbidden and unnecessary.
- The unchanged HTTP wrapper is proven by its route/service contract and browser transport floor, while the new test terminates at the actual service export rather than sending an external production HTTP request.

### Deferred

- Claude Design and both alternative layout specifications are the next separate execution.
- Alternative-layout implementation, Creator selection/persistence, and the later Opus phase remain unauthorized here.

### Unchanged recon findings

- R-02 compound archive/curator writer convergence remains a P2 non-design blocker.
- R-03 compatibility-reader scrim accessibility remains separate from the canonical Reader root.
- R-04 stale historical recon harness and R-05 fixture visitor gap remain test follow-ups.
- R-06 through R-08 documentation drift remain recorded and were not bundled into this patch.
- R-09 historical concurrency/harness isolation remains a pre-existing nonblocker; this closure browser run passed without retry.
- R-10 existing platform chunk warnings remain out of scope.
- R-11 compact mast title/action and label overlap remains the documented P2 visual defect and must inform both designs; it is not a logic-readiness blocker.

## Isolation and final stop statement

The scoped diff contains no layout, Creator, CSS, Shape Contract, preset, preview, control, token, registry, binding, fleet, migration, or database work. No endpoint, table, column, role, permission, service signature, or request/response envelope changed. No live data was mutated.

No migration was created or applied. No binding, seal, unbind, rotation, suspension, deployment, commit, or push occurred. Temporary Playwright and build directories were inspected and removed after successful runs.

**GREEN / READER_LOGIC_STABLE_FOR_LAYOUT_DESIGN**

The exact next separate execution is Claude Design consuming the existing deep recon, its evidence directory, the current repository, and this green closure. Stop here; do not begin design, Creator work, or alternative-layout implementation automatically.
