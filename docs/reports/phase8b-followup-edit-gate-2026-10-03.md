# Phase 8B follow-up — post edits go through the publication gate (2026-10-03)

**Executor:** a helper session for the Phase 8B lead, on the WSL host.
**Brief:** coordinator brief §5.1, "Post edits skip the publication gate", from the round 3 report §3.5.4 ("Post edits never run the publication gate (create does)").
**Worktree / branch:** `/home/iamnaym0ri/projects/rora-p8b-f-editgate`, `server/phase8b-f-edit-gate`, from `e5a0297c` (= production `1410cd82` + docs).
**Evidence:** [`phase8b-followup-edit-gate-2026-10-03-evidence/`](phase8b-followup-edit-gate-2026-10-03-evidence/).

Nothing was deployed, migrated, configured or pushed. No request went to `api.rorasocial.com` or `rorasocial.com`. Production was touched only by catalog reads (`pg_catalog` / `information_schema`, read-only transaction, rolled back). No production row was read.

Statuses: PASS / FAIL / NOT RUN / DEPENDENCY HOLD.

## 0. First page

**Outcome.** The finding is real and wider than stated. Every edit path that changes screened content skipped the gate, and the hold machinery deferred to whatever had been decided about the *old* content. The worst cases:
- An edit after a moderator's restore added media that was **never screened**. The worker skipped the post as already decided.
- A Verse edit of a post still held for its scan made the post **permanently unreleasable** by the worker.
- One create path also bypassed the gate: the legacy `/rora/upload`.

All of this is fixed with code plus one migration. It is proven on the real stack, against a production-schema clone, with PostgREST, the real handlers and the worker's own assessment code.

| Item | Status | Proof |
|---|---|---|
| Trace of every content mutation (§1) | PASS | Code and catalog scan: 3 SQL writers change post content; 4 HTTP paths reach them |
| Edits screened like creates (Verse update incl. Atlas/Discovery Loop; Reader typed edit) | PASS | Unit 16/16 (13 fail on `e5a0297c`); real stack 31/31 (19 fail on `e5a0297c`) |
| Changed content held atomically; replacement/added media screened before it is public | PASS | Real stack S1, S3, S4 |
| A person's approval of old content does not approve an edit | PASS | Real stack S6 (clear), S7 (restore) |
| Late automation cannot override a newer human decision (proven rules kept) | PASS | Real stack S9a–d; phase-8A pipeline proof 13/13 on both old and new code |
| Hidden content stays unavailable until its authorized release | PASS | Real stack S8a–e |
| Legacy `/rora/upload` gated | PASS | Unit 2/2 and real stack S11 (all fail on `e5a0297c`) |
| Migration rehearsal: apply ×2, rollback to production md5s, re-apply | PASS | `edit-gate-pgproof-fix.json` steps |
| Existing suites kept green | PASS | publication-hold 10/10, fence + Verse read rule 20/20, legal guard 2/2 and integrity OK, phase-8A 13/13 |
| Live check | NOT RUN (by design) | §6: the lead runs it, migration first |

**Owner decisions to know about:**
1. **Policy choice (conservative):** a text-only edit of an approved picture post is held until the whole post is re-screened (§4.4).
2. **Remaining risk:** the moderation portal's Clear/Restore does not check which revision the moderator saw (§8 R1).

**Pre-existing defect found, not fixed:** the Reader and Showcase work RPCs raise instead of answering on stale-write and other refusals (§2 F-2).

## 1. Trace: every mutation that changes what the gate screens

The gate (`backend-logic/moderationArch/moderation/publicationGate.js`) screens a post's **text** and its **attachment list**, before the write. Before this branch, its hold took effect only through an `AFTER INSERT` trigger (`scripts/sql/TRACK_B_2026-09-23_publication_gate.sql:122`), which ends in `ON CONFLICT ... DO NOTHING` (`:111`).

**Catalog scan.** On the clone, every function whose body updates `rora_posts`:
- Only three change content: `update_verse_post`, `mutate_reader_work_v1` and `mutate_showcase_work_v1`.
- The other nine maintain counters only (`adjust_post_counter`, `toggle_like`, `record_post_view`, …).

The only direct backend `UPDATE` of `rora_posts` is `save_count` (`verseModel.js:294`).

Line numbers below are on the fix branch unless marked otherwise.

| # | Path | Writer | Gate before | Now |
|---|---|---|---|---|
| C1 | `POST /rora/main/content/create` (`mainController.js:1315`) → `mainContentService.createContent` (`mainContentService.js:128`, gate `:204`) | direct insert | **gated** | unchanged |
| C2 | `POST /rora/upload`, legacy (`mainController.js:1332`) → `feedService.post` (`feedService.js:60`) → `sharedModels.upload` | direct insert | **not gated**: post-hoc only (`e5a0297c` `feedService.js:59–87`) | gated (`feedService.js:96`), block passed into the insert |
| C3 | `POST /verses/aesthetic/posts/create` (`verseController.js:555`) → `createAestheticPost` (`verseService.js:13432`, gate `:13678`); this is also how Reader works, Atlas entries and Discovery Loop posts are created | `create_verse_post` | **gated** | unchanged |
| C4 | Showcase typed create `POST /:id/showcase/works` (`showcaseRoutes.js:231`) → `createShowcaseWork` (`showcaseRuntimeService.js:1001`, insert `:1058`) | `create_verse_post` | not gated, but stores `caption ""` and `media []`, so the gate would approve | unchanged (§8 R4) |
| E1 | `POST /verses/aesthetic/posts/update` (`verseController.js:558`) → `updateAestheticPost` (`verseService.js:13783`) → `sharedModels.updateVersePost` (`sharedModels.js:412`, RPC `:430`). Covers aesthetic posts, **Collection Atlas** and **Discovery Loop** entries, and the pin/feature/cover/visibility toggles that re-post the whole post | `update_verse_post` (`metadata = COALESCE(p_metadata, metadata)`) | **not gated** (`e5a0297c` `verseService.js:14010–14022`), post-hoc text check only | screened by `screenPostEdit` (`verseService.js:14031`) |
| E2 | `PATCH /:id/reader/works/:workId` (`readerRoutes.js:270`) → `mutateReaderWork` (`readerRuntimeService.js:1292`, RPC `:1353`) | `mutate_reader_work_v1` (changes `text_content` = body) | **not gated, and no post-hoc moderation at all** (`e5a0297c` `:1291–1332`) | screened (`readerRuntimeService.js:1329`); block carried in the same RPC write |
| E3 | Reader feature/archive/restore (`readerRoutes.js:286–290`) | same RPC | no screened content changes | unchanged |
| E4 | Showcase edit/feature (`showcaseRoutes.js:240`, `:270`) → `mutateShowcaseWork` (`showcaseRuntimeService.js:1128`, RPC `:1193`) | `mutate_showcase_work_v1` changes only `metadata.showcase` and visibility; cover and materials must be `moderation_status='clean'` Resources, revalidated in the RPC transaction | no screened content changes | unchanged (§8 R4) |
| E5 | Main post edit | none exists: Main routes are create, delete, like and comments only (`mainController.js:1315–1324`) | n/a | n/a |
| M1 | Replacement media bytes | uploads always go to a fresh random key with `upsert: false` (`shared/stagedMediaUpload.js:15,25,34`), so bytes are never replaced in place. A replacement is a **new attachment** written through E1 | not screened before it was public | E1 screens it; the edit trigger re-arms the scan |
| M2 | Additional media by reference | `buildMediaFromMetaAndFiles` keeps any client-supplied URL (`verseService.js:5911`) | not screened | E1 compares attachment identities and screens additions |
| K1 | Comment create / edit (`mainContentService.js:632`, `:716`; Reader `readerRuntimeService` comment paths) | `rora_comments` | **not gated at create**: post-hoc `moderateComment` on both | unchanged (out of scope per the brief) |

**The hold machinery an edit meets** (unchanged except where noted):
- `decisionService.moderateAtWriteTime` (`decisionService.js:166`). It returns the stored state when the row carries a hold (`:170`); otherwise it evaluates text only.
- `repository.upsertSubjectState(automatic)` (`repository.js:105`) refuses any row with `actioned_by`, any non-visible row, and any row not clean/flagged. `updateAutomatedSubjectState` (`:178`) does the same.
- `queueForMediaReview` (`asyncMediaReview.js:35`) is unique on (subject, url) with `ignoreDuplicates` (`:76`). So a text-only edit, or a re-posted URL, queued **nothing**.
- The portal's Clear writes `humanClearedAt` and leaves `actioned_by` empty (`privilegeRouter.js:748`, `:787`). Restore sets `actioned_by` (`repository.restoreSubject`, `:205`).
- In the worker (`embed-worker/rora_embed_worker.py`):
  - `screen_post_for_publication` (`:2110`) skips any post a person decided (`:2125`).
  - `human_approval_covers_job` (`:2083`) skips jobs queued before a Clear.
  - `release_publication_hold` (`:2020`) releases only the exact revision the block names.

## 2. Findings

### Proven defects (reproduced on `e5a0297c`, fixed here)

Each is reproduced by the same test run against the old code. The observed values are in `edit-gate-pgproof-baseline-e5a0297c.json` and `unit-baseline-e5a0297c.txt`.

| ID | Defect | Old-code observation |
|---|---|---|
| D1 | Verse post edits skip the gate | Review-required text edit: `visible/flagged`, other members get the full post (S1). Refused text: **written**, then removed post-hoc (S2). Replacement picture: `visible`, **new bytes served to other members** before any scan (S3) |
| D2 | A person's approval of old content covers any later edit | After Clear: the edit stays public and its new bytes are served (S6). After Restore: the added media is **never screened**; the worker answers `already_decided` with 0 provider calls, and the post is public (S7) |
| D3 | A Verse edit drops a pending hold's gate block, so the worker can never release the post | Pin re-save of a held picture post (S5) and caption edit of a held post (S8): the clean scan returns `released:false` and the post stays hidden until a person acts |
| D4 | Reader work edits skip the gate and every moderation hook | Refused body written; review-required body published (S10) |
| D5 | Legacy `/rora/upload` creates posts without the gate | Review-required post published (`visible/flagged`); refused content written (S11) |
| D6 (policy) | A text-only edit of an approved picture post is not re-screened | `visible`, no job re-armed (S4) |

### Already resolved earlier (evidence; not re-fixed)

- **A worker result for an older revision cannot release an edited post.** The worker binds every verdict to `checks.sourceRevision` and re-checks a locked snapshot before applying. Phase-8A pipeline proof, on both old and new code: "PASS text/manual/policy/legacy holds and changed text refuse media-only approval" and "PASS late pass/review, human remove/quarantine/approval, shared upsert attribution, edited/deleted source fences" (`phase8a-pipeline-*-output.txt`). This branch relies on it; S9a re-proves it with an edit landing mid-scan.
- **Jobs queued after a Clear are still screened.** Same proof: "PASS a person's approval survives jobs queued before it; jobs queued after it are still screened".
  - Only partly a resolution. The edited post stayed **public** while that job waited, the rule did not cover Restore, and a text-only edit queued no job at all. D2 and D6 close what was left.
- **Hidden content survives an edit.** A person's removal, a person's hide, and a hold that needs a person already survived an edit on `e5a0297c` (S8a–c pass there). They are kept as non-regression cells.

### Found, not changed

- **F-1. Portal Clear/Restore does not name the revision the moderator saw.** See §8 R1.
- **F-2. `mutate_reader_work_v1` and `mutate_showcase_work_v1` raise on refusals.**
  - Every refusal after the post lookup (stale write, idempotency mismatch, invalid request, lifecycle conflict, dependency failure) returns `v_post.updated_at` into a `timestamptz` result column. `rora_posts.updated_at` is `timestamp without time zone` in production (catalog read, `production-catalog-comparison.json`).
  - PostgreSQL therefore raises `structure of query does not match function result type`, and the client gets a 500 ("Reader request failed.") instead of, e.g., "This work changed elsewhere."
  - Reproduced for the Reader RPC on the clone (rollback step of the rehearsal); the Showcase RPC was checked by inspection.
  - Not a safety issue: drafts are kept on any error. It is outside this brief and left unchanged. Fix: `v_post.updated_at::timestamptz` (or `AT TIME ZONE 'UTC'`).
- **F-3. Recipe metadata text is not screened at create or edit.** This covers the Reader title and excerpt, Atlas title, Discovery Loop caption and title, and Showcase title and description; the gate screens only the caption/body and post media. Edits now match creates exactly. Extending the screened text is an owner decision (§8 R3).

## 3. The fix

| SHA | Commit |
|---|---|
| `db40b3f93af4cbeb8bceb5125ffb9199a0f27b05` | fix(moderation): a held edit is held in the same transaction, and an approval of old content does not cover it (migration + rollback) |
| `ea138ae7404305eb23a5027c4b701fb6d6bcaa42` | fix(moderation): the legacy /rora/upload route is screened by the publication gate |
| `409672a618767984d44e2ffabfde9b3c0068237f` | fix(moderation): post edits are screened like creates before they are written (+ unit tests) |
| `02de01916b74c606a1d47059258785a92cac42eb` | test(moderation): real-stack proof that edits go through the publication gate |
| `ecc98e5adc93a11d0294e741591e78b159549e57` | fix(legal): re-record verseService.js after the edit-gate change |

### 3.1 Backend (`publicationEditGate.js`, used by E1 and E2)

`screenPostEdit` runs before the write and decides what the edit needs:

- **Unchanged content** is not re-screened. The stored `metadata.moderationGate` is carried forward byte for byte, so the decision already made still governs it, and a pending hold stays releasable. This covers a pin, a cover, a visibility change, and a Reader title-only edit.
  - Attachments compare as **object identities**: the storage key, the object the URL names, and the declared kind.
  - That matters because the update path rewrites a re-posted gateway URL into the stored Storage URL (`canonicalizeMediaDeep`). Comparing URL strings would hide every approved picture post whenever its owner pinned it.
  - Reordering is not a change. Adding, replacing or removing an attachment is, and so is changing its declared kind.
- **Changed content** goes through the create-time gate. The outcome is one of:
  - **refused:** `422 {code:"content_refused"}`, nothing written;
  - **held:** a new block is written in the same write;
  - **approved:** no block. A post that is already hidden stays hidden.
- **A pending gate hold whose URLs were only re-spelled** is re-screened, so its block names the revision actually stored.
- The **Reader fingerprint excludes the block**, so a retry with the same idempotency key still replays (unit-proven).
- **Response:** `review: {status:"in_review", reason}` when the edit is held. When pictures need the scan, the worker is woken as on create.

`publicationGate.sourceRevisionFor` is a pure refactor of the existing digest. The worker's `post_source_revision` must match it, and the tests check it independently.

### 3.2 Migration `TRACK_B_2026-10-03_publication_gate_edits.sql` (+ `.rollback.sql`)

- sha256 `3a1da316…c0bb` (migration); `e5657cf1…2652` (rollback).
- **`rora_post_publication_edit_hold_v1()`** is an `AFTER UPDATE` trigger on `rora_posts`, filtered to rows whose `metadata.moderationGate` changed. It reads `hold` with the insert trigger's fail-closed rule. In the edit's own transaction:

  | State before the edit | After |
  |---|---|
  | none | `soft_hidden` + `pending_review`, bound to the new block |
  | `visible`: worker release, automated baseline, a person's Clear or Restore | held. `actioned_by` cleared; the approval kept as `metadata.supersededApproval {actionedBy, humanClearedAt, humanClearedBy, decisionState, supersededAt}`; `humanClearedAt` removed so it no longer covers jobs |
  | pending gate hold the worker could release | still held, re-bound to the new block |
  | pending gate hold that needs a person (`rora_publication_gate_auto_releasable_v1` = false) | still held, **old binding kept**, reason codes merged: an edit cannot turn a human review into an automatic one |
  | removed / quarantined / a person's hide / any other hold | **unchanged** |

  When the block requires media screening, the trigger re-arms one existing job for the post if none is pending. Every job scans the whole current post, and the unique (subject, url) key would otherwise leave a text-only edit with nothing to wake the scan.
- **`mutate_reader_work_v1`:** production's definition (md5 `afca3c9d…`) with three marked additions: an optional `moderationGate` edit key, its type check, and storing or removing it in the same metadata write. Without the key it behaves exactly as before (rehearsed).
- **Grants:** the two new functions are `REVOKE`d from PUBLIC, anon and authenticated (rehearsed: anon/authenticated false). `mutate_reader_work_v1` keeps its grants.
- **Rehearsal:** fresh clone of `schema_current`, plus today's four production migrations.
  - 24 touched or depended-on functions and triggers are md5-identical to production (`production-catalog-comparison.json`).
  - Applied twice, identical md5s: reader `81c07179…`, trigger `16e65ef8…`, edit hold `05bc9ee2…`, predicate `e7a2d0ac…`. Only `mutate_reader_work_v1` differs from production.
  - **Migration-first is backward compatible:** an old-shape Reader edit is accepted and an unchanged block moves nothing.
  - **Rollback** restores production's md5s exactly, including the function's CRLF body bytes, and is idempotent. Re-apply matches.

### 3.3 Precedence rules: what is kept, and the one deliberate change

**Kept, and re-proven with the trigger in place:**
- A late automation result cannot replace a person's newer decision (S9b: removal during an in-flight scan stands).
- A person's approval survives a job queued before it (S9c).
- The post-write evaluation and the automatic baseline cannot release a hold (S9d).
- Old-revision scans go stale (S9a).
- The phase-8A pipeline proof's 13 PASS lines are unchanged.

**Changed deliberately:** an author's edit is new content, so an approval of the previous revision stops being the subject's decision. It stays on record as `supersededApproval` and in the audit trail. The new revision is then released only by a complete scan of the stored revision, or by a person.

## 4. Tests and evidence

### 4.1 Unit, handler level (`tests/publicationGateEdits.test.mjs`, vitest)

Handlers plus the real gate run; storage, model, policy and network are doubled.

| Code | Result | File |
|---|---|---|
| fix `ecc98e5a` | **16/16 PASS** | `unit-fix.txt` |
| `e5a0297c` | **13 FAIL / 3 PASS** (the 3 are non-regression checks) | `unit-baseline-e5a0297c.txt` |

Command: `cd backend-logic && npx vitest run tests/publicationGateEdits.test.mjs`

### 4.2 Real stack (`tests/publicationGateEdits.pgproof.mjs` + `embed-worker/proofs/publication_edit_gate_pg.py`)

Command:
```
sg docker -c "node --experimental-test-module-mocks tests/publicationGateEdits.pgproof.mjs --state=<state.json> --python=<venv>/bin/python [--out=…] [--label=…]"
```

| Code | Result | File |
|---|---|---|
| fix `ecc98e5a` | **31/31 PASS**; apply ×2, migration-first, rollback, re-apply all PASS | `edit-gate-pgproof-fix.json` and `edit-gate-pgproof-fix-output.txt` |
| `e5a0297c` | **12 PASS / 19 FAIL** | `edit-gate-pgproof-baseline-e5a0297c.json` and `-output.txt` |

The clone and the PostgREST container were removed after each run (`cloneDropped: true`).

**Scenario map (the brief's cases → cells):**
- *Allowed published post edited into review-required content:* S1, S10.
- *Replacement media bytes:* S3 (held; bytes refused to other members; released only by a complete scan of the stored revision; quarantined when flagged) and S4.
- *Late automation versus human decisions:* S9a–d, S7, S6.
- *Hidden content remaining unavailable until its authorized release:* S8a–e and S3.
- *Approval of old content does not approve an edit:* S6, S7.
- *Unchanged re-saves are not disturbed:* S5.

### 4.3 Existing suites (fix)

| Suite | Fix | Old |
|---|---|---|
| `npm run test:publication-hold` | 10/10 | — |
| `npx vitest run tests/mediaFenceCoverage.test.mjs tests/versePostReadRule.test.mjs` | 20/20 | — |
| `node --test tests/legalArtifactGuard.test.mjs` | 2/2; `assertLegalArtifactIntegrity()` OK | — |
| `tests/phase8aPipeline.proof.mjs` | 13/13 PASS | 13/13 PASS |
| 16 related contracts (`related-suites-*.txt`) | identical exit codes and identical failing assertion names to old | — |

How the phase-8A proof ran: embedded PostgreSQL 18.4 and PostgREST 14.12, the binary taken from the local `postgrest/postgrest:v14.12` image, sha256 `3b452073…`. Its Python ran from the embed-worker venv, with the system `requests` appended after the venv packages because the venv lacks it.

The 16 related contracts include five that fail on `e5a0297c` already, unrelated to this change:
- `readerParticipationContract` 11/14;
- `verseLifecycleReadPaths` 13/14;
- `settingsContract` 75/76;
- the Atlas and Discovery Loop backend-wiring contracts.

### 4.4 Policy choice (flagged)

**Chosen:** a text-only edit of an approved picture post is **held until the whole post is re-screened**, exactly as a new post with that text and those pictures would be. That is the conservative reading of "changed content receives the required checks". It is also what the existing source-revision binding expects: one verdict covers text and attachments together.

**Cost:** the post is hidden for the scan. Production holds every picture post for its scan at create anyway; the edit wakes the worker (S4 releases on the first pass).

**Alternative:** if the owner prefers, re-run only the text checks and keep the post visible when the attachment set is unchanged and was released by a complete scan. This would be a small change in `screenPostEdit`.

## 5. Schema and client-contract changes

**Schema.** One migration (§3.2). No table or column changes. It adds 2 functions and 1 trigger, and replaces 1 function. **Deploy order: migration first, then the backend.**
- New code on the old schema refuses Reader edits: the old RPC rejects the key, and because of F-2 it raises (a 500).
- Verse edit holds would not take effect without the trigger.
- Rollback order: backend first, then `.rollback.sql`.

**Client contract (additive; no shipped client changes required):**
- `POST /verses/aesthetic/posts/update`:
  - new **422** `{ ok:false, error:<safe reason>, code:"content_refused" }`, the same shape the create path already returns;
  - on 200, new optional **`review: { status: "in_review", reason: "awaiting_human_review" | "uncertain_result" | "provider_unavailable" | "unsupported_format" }`** when the edit is held.
- `PATCH /verses/:id/reader/works/:workId`: new **422** `{ ok:false, error, code:"content_refused" }`; optional **`review`** in the 200 body.
- `POST /rora/upload` (legacy, no shipped client): new **422** `{ error, code:"content_refused" }`.
- **Client work to name:** today's composers ignore `review` and say "Changes saved." / show the post as saved. A client should say **"Your edit is in review"** when `review.status === "in_review"`. Until then, the author sees the read filter's under-review annotation where the client renders it, and other people simply do not see the post.

**Moderation state vocabulary (additive metadata keys):** `editHeldAt` and `supersededApproval`. Existing columns and CHECK values are unchanged.

## 6. Live evidence

None. This session ran no live check by design.

**The lead's live check** uses only a dedicated `[8B test]` post on account `rora` (54). Run it after the migration and then the backend deploy.

1. **Preconditions (catalog only):**
   - trigger `rora_posts_publication_edit_hold` exists;
   - `md5(pg_get_functiondef('public.mutate_reader_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)'::regprocedure))` = `81c07179945fa265480985897ea90d20`;
   - `rora_post_publication_edit_hold_v1()` = `05bc9ee26256fa8330da16f5420870d2`;
   - `rora_publication_gate_auto_releasable_v1(jsonb)` = `e7a2d0ac82f587970d1508a4071631cd`.
2. **Create:** as `rora`, a picture post with caption `[8B test] edit gate <UTC time>` and one harmless image (the existing flow).
   - It is held for its scan, then released.
   - Anonymous post read and bytes answer 200 once released.
3. **Caption-only edit** (`… retitled`) through the composer:
   - API 200 with `review:{status:"in_review",reason:"uncertain_result"}`;
   - the post's `moderation_subject_state` is `soft_hidden/pending_review`, with `metadata.editHeldAt` set and `metadata.publicationGate.checks.sourceRevision` new;
   - one `moderation_media_jobs` row for the post is `pending`;
   - anonymous read and bytes answer 404.
   - **Within about 1–2 min:** state `visible/clean`, one new `cleared` scanner event, and the anonymous read answers 200 again.
4. **Replace the image** with another harmless image: same as step 3, plus a new job row for the new URL.
5. **Re-save without changes** (toggle cover, or visibility public → followers → public):
   - no `review` field;
   - the state stays `visible`;
   - no new pending job.
6. **Watch:**
   - no 5xx and no `Edit refused by the publication gate` lines;
   - the held edit appears in the moderation queue only until the worker releases it. Do not act on it.
7. **Clean up:** delete the `[8B test]` post.

Do **not** test refused or review-required *text* live. Production's text rules are owner-authored (the blocklist shipped empty), so such a test needs a policy change. Those cells are proven on the clone.

## 7. Phone retests

After the deploy, on account `rora` (54) with the `[8B test]` post, iOS and Android:
1. Edit the caption in the Aesthetics composer.
   - Expected with today's client: "saved", no error; the author still sees the post.
   - A second account does **not** see it until the scan releases it (~1–2 min); then it does.
2. Replace the picture: same expectation.
3. Pin, or change visibility: no change in who sees it.

The Reader composer has the same contract change ("Changes saved." while in review). Retest it only if a Reader test Verse exists. No retest is needed for `/rora/upload`.

## 8. Remaining risks

- **R1. Portal approval race.**
  - A moderator who opened an older revision and clicks Clear or Restore *after* an edit landed approves the edited revision unseen. The edit re-holds, but the portal's action carries no revision.
  - Recommended follow-up:
    - Clear and Restore accept `expectedUpdatedAt` (the `modState.updated_at` shown) and answer 409 when the state moved (an edit hold changes it).
    - The portal sends it.
  - The fix needs a portal rebuild (`priv-portal-dist`) and a bound-file change (`privilegeRouter.js`), so it was left to the lead and owner.
- **R2.** The §4.4 policy choice: a short hide of edited picture posts.
- **R3.** Recipe metadata text is unscreened at create and edit (F-3).
- **R4.** Showcase works never pass through the gate. The gate would approve them anyway (no caption or post media). Their images are moderation-clean Resources revalidated per write; their text is unscreened (F-3).
- **R5.** Comments are post-hoc only at create and at edit, as before.
- **R6.** Deploy and rollback order (§5). F-2 makes a wrong order a 500, not a typed refusal.
- **R7.** No retroactive sweep. Posts edited in production before this deploy are not re-screened. Their current states stand.
- **R8.** A held post's bytes are refused to its author too (byte authority D8, unchanged). The author sees the post as under review without the picture until release. A held edit sends no inbox notice: held creates send none either.
- **R9.** Legal review. `verseService.js` was re-recorded (`ecc98e5a`), stating that data collection does not change: the same caption and attachments are screened against the same policy, and only existing moderation fields are written. Flagged for legal review as with prior re-records.
