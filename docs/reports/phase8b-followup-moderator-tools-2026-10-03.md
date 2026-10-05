# Phase 8B follow-up — moderator tools: enforced classification and review of held media (2026-10-03)

**Executor:** a helper session for the Phase 8B lead, on the WSL host.
**Brief:** the coordinator brief §5.2 and §5.3, relayed by the lead.
**Worktree:** `/home/iamnaym0ri/projects/rora-p8b-f-modreview`, branch `server/phase8b-f-moderator-review`, from `e5a0297c` (= live `1410cd82` plus docs).
**Evidence:** [`phase8b-followup-moderator-tools-2026-10-03-evidence/`](phase8b-followup-moderator-tools-2026-10-03-evidence/).

Nothing here is deployed, pushed or applied outside a disposable clone. There were no production writes, no production row reads and no requests to `api.rorasocial.com` or `rorasocial.com`.

Statuses: PASS / FAIL / NOT RUN / DEPENDENCY HOLD.

## 0. First page

| Item | Status | Proof |
|---|---|---|
| §5.2 gap: no writer for `contentClassification` | **Proven** on the base | Base code: `/actions/classify` → 404; `set_post_content_classification_v1` absent. Readers and bytes ignore what nobody can write (C1–C3 fail) |
| §5.2 gap: an author edit drops a stored classification | **Proven** on the base (latent today, live once anything writes the key) | Base: after the real Verse edit handler, a stored `mature` is gone, its fence is released, **anonymous bytes are public again and a 16-year-old gets the post** (C6b). The update RPC lowers or drops it (C7) |
| §5.2 writer, audit and fence | **PASS** (proof only) | Migration + route + service; 42/42 cells on the new code and schema |
| §5.2 every relevant metadata and media path | **PASS** (proof only) | Lists, single reads and the Main/Verse read rule refuse a minor and an anonymous reader; adults get it blurred. Bytes leave the public path; refused to a minor; private to an adult. Purge enqueued (C1–C3, C8–C11) |
| §5.2 an author edit cannot lower it | **PASS** (proof only) | Real Verse edit handler (C6a, C6b) and the update RPC itself (C7). A database guard covers every writer |
| §5.3 existing scoped review path | **None existed** | §3.1 |
| §5.3 least-privilege audited review path | **PASS** (proof only) | Authorised: unassigned open item, the assignee, an open report, an appeal on the reviewer's own decision. Denied: an unrelated or reassigned mod, a closed item, no item, a resolved report, another mod's appeal, child-safety material at every tier, an ordinary member, the author of another post, no session, an expired session (R1–R18) |
| §5.3 the ordinary gateway still refuses held bytes | **PASS** (unchanged) | 404 to anonymous, the author, an adult and another author (B2, B3, R10) |
| Tests that fail on the old code | **PASS** | Proof: base **8/37**, new **42/42**. Unit tests: base 0/3 plus 2 files that cannot load; new 22/22 (§4) |
| Regressions | **None** | Every related suite has the same result on base and new, including the pre-existing failures (§4.3) |
| Live check | **NOT RUN** (by brief) | The lead's plan for controlled content is in §6 |
| Deploy | **DEPENDENCY HOLD** (lead) | Migration not applied; `priv-portal-dist` not rebuilt (§5) |

**What the owner should know (policy choices made here, each a one-line change if the owner disagrees):**
1. **Child-safety material is never served by the review path, at any tier.** This covers a `csam` reason, a `csam` report, or a child-safety case not closed without escalation. It matches the case view's existing rule ("bytes never are").
2. **An open queue item assigned to someone is theirs alone, for every tier.** An admin who needs it reassigns it first; the reassignment is audited.
3. **Lowering an enforced classification is admin and root only.** A mod cannot undo its own classification. Raising is mod.
4. **Moderators review individual items, not whole quarantined Verses.** A post in a quarantined Verse is reviewable only while it is itself under open review. There is no Verse-wide media browser: §52 keeps a Verse's internals out of platform reach.
5. **New admin data handling** (§7): two new audit action types in the existing `privilege_audit_log`, under the existing 30-day `security_accountability` rule. Please confirm.

## 1. Revisions and commits

| | Value |
|---|---|
| Base | `e5a0297ccd9426796191bcb5bdd5b217b54c2fc3` (live `1410cd823eba4f122e25d484f572913b05d0d8d1` plus docs) |
| Branch head before this report | `66ed71c0fd0090138b9dff0677c2d1a1e3e3a70e` |
| Migration | `TRACK_B_2026-10-03_enforced_classification_writer.sql`, sha256 `bf7755f03fe40750ef5d09dc12bf83a859cd9070105e6e9505dfeb9f1708e1a6`. Rollback sha256 `2e4e44957c76f8fba235642fcedbd51dca65c610b369ea93a1fb944bb036644e` |
| Legal bindings | 306, all matching after the re-record (`regression-suites.log`) |

| Commit | What |
|---|---|
| `52cfef5a96ed94b0b9fd43d313bb9a815fd662e8` | Migration and rollback: the database guard and the writer |
| `a898d1688e294edf2f16c1ef5baedf084f8f9a84` | §5.2: `POST /actions/classify`, `contentClassificationService.js`, gate keys, the Verse edit carries the classification, unit tests |
| `1ae029009513eb17784954e29e4c946ad87d4e2e` | §5.3: `GET /queue/item/:type/:id/media/:index`, `subjectMediaReviewService.js`, gate key, allowlist, descriptors, unit tests |
| `779376aa4a9f41e419bd3d5639b64ff457cb0064` | Portal source: review media, the Classification panel, appeal media (**needs a `priv-portal-dist` rebuild**) |
| `2c0336ce228d5dff5df408c100c0c68cc3855b93` | The real-stack proof `tests/moderatorReview.pgproof.mjs` |
| `66ed71c0fd0090138b9dff0677c2d1a1e3e3a70e` | Legal re-record: `privilegeRouter.js`, `privilegePolicyGate.js`, `verseService.js` |
| (this commit) | This report and its evidence |

## 2. §5.2 — the moderator-enforced classification

### 2.1 The intended admin action, from the code and the briefs

The design already named the action; only the writer was missing.

- `roraArch/contracts/contentEligibility.js` separates three concepts:
  - **the author's warning** (`metadata.contentWarning`, a disclosure);
  - **the enforced classification** (`metadata.contentClassification`: general, mature or prohibited). The contract says "It is an ACCESS decision, and only moderation writes it. An author cannot set it, cannot clear it, and cannot lower it by editing the post." `mergeClassification` adds that "a moderator action passes `{ byModerator: true }` and may set any value, including lowering one — a restore after review";
  - **the moderation disposition** (`moderation_subject_state`).
- `mediaArch/mediaRestrictions.js` mentions "a moderator lowering a classification on review". `mediaArch/ownedMedia.js` says "a moderator classifying the post while this request is in flight must stop the bytes".
- Phase 7.5 §3 table: "moderation only; an author cannot lower it by editing" and "a moderator can classify long after upload".
- Phase 8A brief (`historical-8a-parking3.md`): "Keep author warnings, enforced classifications, moderation dispositions and age eligibility distinct. Approval for publication must not make restricted content visible to a minor."
- Round 2 spec (D7) and round 3 (§3.5.4): "no writer exists today".

**The action:** a moderator sets a post's enforced classification from the review screen, alongside clear, soft-hide, quarantine and remove.
- It applies to posts only. That is where the field lives and where the readers and the fence look.
- Everything else follows from the existing contract:
  - **effective = the stronger of the author's warning and the enforced value**;
  - `mature` reaches known adults only, and `prohibited` reaches nobody.

### 2.2 Gaps proven on the base (`e5a0297c`, production's schema)

`moderator-review-old-code-old-schema.json`, 8/37:
- **No route, no writer** (C1, C4, C5, C12): the action answers 404 and the database function does not exist. Readers and bytes treat every post as unclassified (C2, C3).
- **An author's edit drops a stored classification** (C6b):
  - a post carrying `contentClassification: mature` and its `mature` fence row was edited by its author through the real Verse edit handler;
  - afterwards the key was gone and the fence released (`fence: []`);
  - **the anonymous gateway served the bytes `public`**, and the 16-year-old got the post.
- **Cause.** `update_verse_post` sets `metadata = COALESCE(p_metadata, metadata)`, and the ordinary edit sends a freshly built object without the key. The update RPC alone also lowers or drops the value (C7: `general`, then `null`).

This leak is latent in production today because nothing writes the key. It becomes live the moment anything does.

### 2.3 The writer, the guard and the audit

**Database** (`TRACK_B_2026-10-03_enforced_classification_writer.sql`):
- **`rora_posts_enforced_classification`** is a BEFORE INSERT OR UPDATE OF metadata trigger.
  - Unless the moderation writer marked the transaction, a write keeps the stored valid value exactly: it can neither lower, raise nor drop it.
  - An insert cannot carry the key at all.
  - This covers the Verse update RPC, the typed Reader and Showcase mutations (`mutate_reader_work_v1` and `mutate_showcase_work_v1` also assign `metadata`), and any later writer.
  - The mark is a transaction-local setting that only SQL can set. Neither PostgREST nor the backend can reach `set_config`.
- **`set_post_content_classification_v1`** is SECURITY DEFINER and EXECUTE for `service_role` only. In one transaction it:
  - requires an active privileged account (mod, admin or root) and that account's live privileged session;
  - locks the post;
  - refuses a lowering by a `mod` (`classification_lowering_requires_admin`);
  - changes only that key, with `jsonb_set`;
  - appends a `moderation_events` row (`reviewed`, previous and new values, reason codes);
  - appends a `privilege_audit_log` row (`content_classified`, target `content`, `post:<id>`).

  A repeat with the same value changes nothing and records nothing, so a retry is safe. **No classification change can exist without its audit rows.**
- No table, column, index, RLS or existing grant changes. Production has 0 classified posts, so nothing existing moves.

**Server:**
- **Route.** `POST /p/:token/actions/classify` takes `{subjectType: "post", subjectId, classification, reasonCodes?, note?}`. See `privilegeRouter.js` and `contentClassificationService.js`.
- **Gates:**
  - `classify_content` (mod) raises or sets;
  - moving below the stored value also needs `declassify_content` (admin);
  - the database applies the same floor itself (C5).
- **Validation.** It takes posts only and the three values only. Reason codes come from the contract vocabulary. The note is at most 1,000 characters and stored minimised, as every audit payload is.
- **The bytes.** The post's `media_content_restrictions` rows are rewritten from the **stored** metadata through the existing recorder (`recordPostMediaRestriction`), and the purge worker is woken.
  - Both the metadata update and the fence rows already enqueue the edge purge through `media_authority_change_v2` (C1, C10: generation advanced).
  - The live round-3 proof (class A) showed such a fence row denies already-cached edge copies within 7.6–13.1 s.
  - If a restrictive fence cannot be written, the action answers 503 `fence_incomplete`. The readers already enforce the value, and the retry re-fences.
- **Verse edit fix** (`verseService.js`). The ordinary edit carries the stored value forward and fences from the row the update returns. The guard covers the gap between the edit's read and its write.
- **Queue item detail.** It now returns `classification: {authorWarning, enforced, effective, adultOnly}`, so the two concepts are shown apart.
- **Portal.** A Classification panel on the content detail shows the author's warning, the enforced value and what readers get, and sets the value. A lowering is disabled without `declassify_content`.

### 2.4 Proof that it reaches every relevant path (new code, new schema: 42/42)

`moderator-review-new-code-new-schema.json`:

| Cell | Observed |
|---|---|
| C1 write | 200; stored `mature`; the author's `contentWarning` untouched; fence `["mature"]`; purge enqueued; one `reviewed` event by `mod`; one `content_classified` row with retention `security_accountability`, 30 days |
| C2 metadata | Lists (`applyContentAccess`): minor `restricted:under_18`, anonymous `restricted:anonymous`, adult `allowed:blurred`. Single reads (`guardSingleContent`): minor and anonymous refused, adult allowed. Read rule (`visiblePostReferences`, used by Main and the Verse interaction, save, share and inbox routes): minor absent, adult and author present |
| C3 bytes | Anonymous 404 (off the public, cacheable path); minor 404; adult `private, no-store` |
| C4 / C5 | A mod's lowering: 403 at the route (recorded as `permission_denied`, no raw client address) and refused by the database floor; nothing changed |
| C6a / C6b | The real Verse edit handler, after a moderator's classification and after a pre-stored one: the value and the fence survive; a minor is refused; anonymous bytes 404 |
| C7 | The update RPC with a lowering attempt, then without the key: still `mature` |
| C8 | Classified mature, then **approved** (clear → `visible`/`clean`): a minor is still refused, in the post and the bytes; anonymous bytes 404; adult bytes private |
| C9 | `prohibited`: an adult is refused, in the post and the bytes; the author's own read rule omits it |
| C10 | Admin restores to `general`: lowered, fence removed, purge enqueued, anonymous public again; audited as a lowering by `admin` |
| C11 | An enforced `general` on a post its **author** marked: effective stays `mature` and the fence stays. The author's warning is not overridden by a moderator's lower value |
| C12 / C13 | Comment subject, bad value, missing post, bad id and bad reason code are refused; the detail shows the two concepts apart |
| M1–M5 | Apply twice is a no-op; `update_verse_post` unchanged; grants are service_role only; anon through PostgREST refused. **Rollback** drops exactly the writer and the guard, the gap returns (drop → `null`), the action fails closed (503) and readers still honour stored values. Re-apply restores both |

**Coverage of "all relevant metadata paths".** Every read surface classifies through `classifyContent(metadata)`, which reads the author warning and the enforced value together. Phase 7.5 and round 2 proved each surface's wiring, including the Verse read-rule proof's P20 (`contentClassification: mature`) and P21 (`prohibited`) across 10 viewers. The proof here exercises the three shared entry points that every surface calls: lists, single reads and the read rule. They are fed by a value the new writer stored.

## 3. §5.3 — reviewing held and quarantined media

### 3.1 Was there already a scoped review path? No

| Candidate | What it does |
|---|---|
| Queue item detail (`/queue/item/:type/:id`) | Returns `projectMediaDeep(rawContent)`, the public gateway URL. The gateway refuses a moderated post's bytes to everyone, so the portal got 404 (Phase 8A §3H: "media bytes were 404 for everyone, including the owner") |
| Appeal detail (`/appeals/:id`) | The same gateway URLs, for content that is usually removed |
| Child-safety case view | Lists evidence-hold object keys, and "bytes never are" (`childSafetyCaseService.getCase`) |
| Reports | `content_reports` has no attachments; the screen links to the queue item detail |
| Seed-asset moderation | Toggles `feed_eligible` and state; no byte path |
| `revealForModeration` | Opens sealed message **text** for review; no media |
| The Vision worker | Reads private bytes server-side with service credentials, for the classifier and not for people |
| Other byte streamers | All member-facing, each under its own domain authority: Channel Hub attachments, Showcase, Verse resources, push display. None is reachable by a privileged session |

### 3.2 The path

`GET|HEAD /p/:token/queue/item/:subjectType/:subjectId/media/:index` is implemented in `subjectMediaReviewService.js`.

**Who may see what:**
- **Tier.** `review_subject_media` (mod) is only the first gate.
- **Open review work on that subject:**
  - its moderation state is in the queue (`pending_review` or `flagged`) and not assigned to someone else; or
  - a user report on it is open (`open`, `under_review` or `escalated`); or
  - an appeal on it is open and the actor may action that appeal. This is the portal's existing appeal rule: admin and above any appeal, a mod only an appeal on its own decision.
- **Child-safety material is never served, at any tier** (owner choice 1).
- **The object must be one the subject's own row references.**
  - It is resolved server-side from the media columns only. A message body is never opened for a byte request.
  - It must be Rora-owned, live, not erased and not being removed: the same preconditions the byte authority applies before any audience rule.
  - The request names an index, never a key.
- **No capability is issued** (no token, signed URL or bearer URL).
  - Every request, each video Range request included, is decided again before the upstream fetch and before the first byte.
  - So a decision, a reassignment or a closure ends access at once (R16, R17), and so does the end of the privileged session (mod: 2 h idle, 4 h at most).

**Protected responses:**
- `Cache-Control: private, no-store, max-age=0, must-revalidate`, with `Vary: Cookie, Origin, Range`.
- `Cross-Origin-Resource-Policy: same-origin`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, inline only.
- Served only under the concealed portal path, behind the privileged session cookie (`SameSite=Strict`, path-scoped).
- The edge bypasses everything on the API host except `GET|HEAD /media/v1/o/*` (`infra/cloudflare/cache-rules.json`), and this path is never that.
- The path is extensionless, so the portal's request classifier routes it as API and never as a static asset.
- **The public gateway and its cache are untouched.** Quarantined objects stay non-public, and the gateway still answers 404 (B2, B3, R7, R10).

**Audit (fail closed):**
- The first request per privileged session, object and 10-minute window writes a `subject_media_reviewed` row **before any byte**. No row, no bytes (unit test "no audit, no bytes").
- Refusals after the tier gate are recorded best-effort as `permission_denied` (R15).

**Portal (source, needs a rebuild):**
- The queue item and appeal details now carry `mediaReview`: paths and kinds, or the reason there are none. Object keys never leave the server (R13).
- The content detail renders review media, with no "Open source" link for a private copy.
- The appeal detail renders review media too.
- Main posts' `{visualMedia}` media now renders at all; the screen used to show none.

### 3.3 Proof (new code, new schema)

| Cell | Who | Result |
|---|---|---|
| R1 | Mod, unassigned held item | **200**, exact bytes, `private, no-store…`, CORP `same-origin`, Vary Cookie, no Set-Cookie |
| R1b, R2 | Same | One audit row (actor, tier `mod`, session, basis `queue`, object index, decision state; no key); retention `security_accountability`, restricted, review 14 days, expiry 30 days. A second request in the window adds no row |
| R3 | Same, video | Range → 206, `bytes 0-9/4096` |
| R4 | Unrelated mod / assignee | 404 / **200** |
| R5, R6 | Closed item; no review item | 404; 404 |
| R7 | Open report on a followers-only post | **200**; gateway anonymous and adult 404; after the report is resolved 404 |
| R8 | Appeal: deciding mod / other mod / admin | **200** / 404 / **200** |
| R9 | `csam` subject: mod / admin / root | 404 / 404 / 404 |
| R10 | Post in a quarantined Verse, open report | review **200**; gateway 404 |
| R11 | Bad index; malformed id; unknown type | 404; 404; 404 |
| R12 | Ordinary member who is the author; another author; an adult member; unauthenticated; expired privileged session | 401 (×5) |
| R13, R14 | Portal descriptors | Assignee: one item with its path, no key in the payload; other mod: `assigned_elsewhere`. Appeal: available to admin |
| R16, R17 | Decision; reassignment | Access ends at once (200 → 404) |
| R18 | Storage | Never asked for the `csam`, closed or unreviewed objects |

On the base code every grant cell fails: the route does not exist, so every request answers 404. That includes R12, where the base answers 404 instead of 401.

## 4. Tests: old versus new

### 4.1 Real stack (`tests/moderatorReview.pgproof.mjs`)

```
sg docker -c "node tests/moderatorReview.pgproof.mjs --state=<state.json> --schema=new [--code=<tree>] --database=modr_… --out=<receipt>"
```

| Code / schema | Result | Receipt |
|---|---|---|
| Base `e5a0297c` / production's state | **8/37** (only the unchanged denials and controls pass) | `moderator-review-old-code-old-schema.json` |
| New `66ed71c0` / production's state + migration | **42/42** | `moderator-review-new-code-new-schema.json` |
| New `66ed71c0` / production's state, no migration (deploy order) | 25/37: review path all PASS; classify **fails closed with 503** and writes nothing; the Verse edit keeps a stored value (C6b PASS); the bare RPC still drops it (C7) | `moderator-review-new-code-old-schema.json` |

**Environment:**
- Each run uses a fresh clone of `schema_current` brought to production's state: invalidation closure, push session ref, byte-authority closure and ban migration.
- Each run has its own PostgREST v14.12 container, removed at the end.
- All clones (`modr_review_*`, `modr_explore`) were dropped. The templates were never touched.
- One proof ran at a time; each run takes about 6 s.

### 4.2 Unit tests

Command: `node --experimental-test-module-mocks --test tests/<file>`. Output: `unit-tests.log`.

| File | Base | New |
|---|---|---|
| `moderatorReviewGate.test.mjs` (gate keys, allowlist, request classifier) | 0/3 | 3/3 |
| `moderatorClassification.test.mjs` (writer arguments, fence from stored metadata, author warning distinct, refusals, fence failure) | cannot load (module absent) | 6/6 |
| `subjectMediaReview.test.mjs` (decision matrix, object resolution, descriptor, audit before bytes, no audit no bytes, refusals, recheck before first byte) | cannot load (module absent) | 13/13 |

### 4.3 Regression suites (`regression-suites.log`, identical on base and new)

- **vitest** (privilege route contracts, allowlist, request class, dev-proxy parity, lists, audit durability, suppression, runtime controls, system settings, `mediaFenceCoverage`, `mediaRestrictionStrongest`, `versePostReadRule`): **217/221 on both**.
  - The 4 failures are pre-existing on `e5a0297c`: `moderationSuppressionFailClosed` ×2 and `runtimeControlsRealtime` ×2. Their mocks lack `db.rpc`.
- `privilegeContract`: 29/29.
- `privilegeAuditTargetType`: 83 call sites on new (81 on base, plus this work's two), all allowed.
- `childSafetyAuditCoverage`: 6/6.
- `mediaGateway.contract`: 57/57.
- `contentEligibility` and `contentWarning` contracts pass.
- `privPortalMount`: 10/10.
- `legalArtifactGuard`: 2/2. The repository's 306 bindings all match.
- `verseContainmentCoverage`: 13/14 on both (the known gate-order baseline from round 3).

## 5. Schema and portal changes (lead actions)

1. **Migration.** Apply `TRACK_B_2026-10-03_enforced_classification_writer.sql`.
   - It is rehearsed (apply twice, rollback, re-apply) on the production-schema clone.
   - It ends with `NOTIFY pgrst` and refuses to commit a half-installed writer.
   - It takes a brief lock on `rora_posts` (`lock_timeout` 5 s).
   - It is **not applied anywhere** by this session. The repo rule "apply every migration you write" yields to the brief: the lead owns migrations.
2. **Order.** Either order is safe:
   - code first: the action answers 503 until the migration lands (proven);
   - migration first: the guard only keeps values that nothing writes yet.
3. **Rebuild `priv-portal-dist`.** Until then the portal shows neither the review media nor the Classification panel. The server routes work regardless.
4. **Rollback.**
   - The rollback file drops the trigger and both functions. Stored values stay honoured.
   - Code: revert `1ae02900`, `a898d168` and `779376aa` (portal), then re-record the legal bindings.
   - The two are independent.
5. **Fixtures and scripts.** After the migration, anything that inserts a post with `contentClassification` (for example the `verseReadRule` proof's P20 and P21 seeds) must set `rora.enforced_classification_writer = 'moderation'` in its transaction, or the guard strips the key. `reconcileMediaRestrictions.mjs` only reads it and is unaffected.

## 6. Live verification the lead should run (not run here)

**Scope:**
- Only after the deploy, the migration and the portal rebuild, and outside the phones' reserved window.
- Only on controlled content: dedicated `[8B test]` image posts on `rora` (54), with the moderator account the owner designates.
- The minor-viewer check uses `testing` (78), declared 17 in 8A; the adult check uses `mr.test` (50) or `test` (64).
- No other account or relationship is touched.

**§5.3:**
1. Post a `[8B test]` image on 54. After Vision releases it, the designated moderator quarantines it in the portal.
2. Anonymous request and 54's own request for its gateway URL: expect 404 `no-store`.
3. The moderator opens the item. Expect:
   - the image renders from `/p/<token>/queue/item/post/<id>/media/0` with `private, no-store` and CORP `same-origin`;
   - exactly one `subject_media_reviewed` row (that account, its session, `post:<id>`);
   - one `admin_record_controls` row (`security_accountability`, expiry +30 days).
4. Denials:
   - an admin assigns the item to another operator: the original moderator now gets 404;
   - account 78's ordinary session requests the review URL: 401;
   - no cookie: 401.
5. The moderator clears or removes the item: the review URL answers 404 at once.

**§5.2:**
1. On a second released `[8B test]` post on 54, the moderator sets `mature`. Expect:
   - 200 and a fence row;
   - `content_classified` and `reviewed` rows;
   - anonymous media 404 within seconds (the class A path);
   - account 78: the post refused and its media 404;
   - account 50 or 64: the post blurred, media `200 private, no-store`.
2. The moderator tries `general`: expect 403. An admin sets `general`: anonymous media is public again after the purge, and the audit row shows `lowered`.

**Clean-up:** delete both posts, then confirm no fence rows remain and no change to 54's other data. The author-edit cell needs a Verse post; the clone proof covers it with the real handler, so a live repeat is optional.

## 7. New admin data handling (flag for the owner)

No new data about members is collected or exposed. Operator accountability records gain:

| Record | Contents | Retention |
|---|---|---|
| `privilege_audit_log` `content_classified` | Actor id and tier; privileged session; /24 network; `post:<id>`; previous and new classification; whether it was a lowering; reason codes; the note (at most 160 characters stored; a note containing a URL or an e-mail address is replaced entirely) | Existing `security_accountability` rule through the existing `assign_audit_retention` trigger: restricted, review at 14 days, expiry at 30 (owner, 2026-09-08) |
| `privilege_audit_log` `subject_media_reviewed` | Actor id and tier; session; /24 network; subject type and id; object index and kind; the review basis (queue, report or appeal); the subject's decision and visibility state. **No object key, URL, filename or content** | Same rule, 30 days |
| `moderation_events` `reviewed` | Per classification change: previous and new value, actor, reason codes. The existing append-only subject trail | As the existing table (no rule changed) |
| `permission_denied` | Refusals of the new actions. The new routes pass only the session to the gate, so no raw client address enters the payload | Same rule, 30 days |

**What a review row reveals.** The `subject_media_reviewed` row records that a named operator viewed a member's held content, including private-audience items such as a followers-only post or a DM attachment under open review. That matches the existing audited reveal of DM text for moderation.

## 8. Remaining risks and notes

1. **Pre-existing, not changed: raw client address in `permission_denied` payloads.** Existing routes pass `{ ipAddress: req.ip }` to `assertCan`, whose refusal log copies it into the payload uncoarsened. The column itself is coarsened. This contradicts `shared/ipMinimization.js` and is a two-line fix in `privilegePolicyGate.logRejection`. It is left for the lead because it changes every route's audit shape.
2. **The audit dedupe window is per process.** With more than one API replica, each replica writes its own row within the window. That means more rows, never fewer.
3. **Database load.** Each review request (and each video Range request) is decided twice, about 8 small queries per decision. That is fine at moderation volume.
4. **A pure-function inconsistency.** `mergeClassification`'s non-moderator branch ("an author may raise it") contradicts the contract header ("An author cannot set it"). The function has no callers. The database now holds the header's rule, and the function is unchanged.
5. **Review is per subject, not per Verse** (owner choice 4). The containment workflow (admin release, root quarantine) still sees the envelope only.
6. **The classification action takes any existing post,** not only queued ones, as the other content actions do. Lowering stays admin.
7. **Portal not rebuilt;** see §5.3. The portal source was parse-checked with esbuild's transform only. No Vite, dev server or browser was run.
8. **Old-run 404s for no-session requests.** On the base code the no-session cells answer 404 rather than 401, because the path is not allowlisted. Those are denials either way; the cell fails only on the status.

## 9. No-secret audit

- The evidence holds statuses, booleans, counts, synthetic ids (998xx, random UUIDs for fixture operators) and SHAs.
- It contains no JWT, key, cookie, token, password, connection string or state-file content (scanned).
- The proof generated a fresh JWT secret per run inside the process and never wrote it.
- The proof-environment state file was read by the helper only, never printed.

## 10. Coordinator block

```
8B-FOLLOWUP-MODERATOR-TOOLS
date: 2026-10-03
branch: server/phase8b-f-moderator-review (base e5a0297c); not pushed, not deployed, migration not applied
5.2: gap proven (no writer; author edit drops a stored classification -> public bytes, minor served); writer+guard+route+audit+fence; proof 42/42 new vs 8/37 base
5.3: no scoped path existed; least-privilege audited review path; full denial matrix PASS; gateway unchanged (still 404)
commits: 52cfef5a a898d168 1ae02900 779376aa 2c0336ce 66ed71c0 (+ this report)
lead: apply TRACK_B_2026-10-03_enforced_classification_writer.sql; rebuild priv-portal-dist; deploy; live check per section 6 on [8B test] posts on rora (54)
owner: confirm child-safety bytes never served; assignment binds all tiers; lowering admin-only; 30-day retention for the two new audit types
```
