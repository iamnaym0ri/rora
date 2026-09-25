# Mobile construction — Phase 7.5: age enforcement, moderation and escalation

September 23, 2026. Executor: Claude Opus 5. Branch `track-b/p7-5-content-enforcement`,
worktree `/home/iamnaym0ri/projects/rora-p7-5-content-enforcement`.

**Status: construction complete.** Nothing here is deployed, applied to a
production database, merged, published, activated or submitted.

## Provenance

| Anchor | SHA |
| --- | --- |
| Base — complete Phase 7 final-closure tip | `ff8d8918f882cdc2609081b462114fa89a52b1c6` |
| The base's own base (Phase 7 tip) | `55c9114b2dc11fdaa20ba7d5fa8c8840967ffc70` |
| Track A / A4R inspected | `e41c40db` |
| Main | `405e57789b63910f9aa2a7d01c3b1775dcb2947d` |
| Final complete SHA | `c9299fc4` — third pass: the composer fixes, the clean-room runner, §12 |
| Track A re-checked at the end | `e41c40db`, unmoved since the start of this pass |

**The base was resolved from the graph.** The brief states that its reported base
`55c9114b` "is not the closure tip", and that is right: the closure tip is
`ff8d8918`, eleven commits later, and `55c9114b` is its parent-most ancestor of
the closure work. `git merge-base --is-ancestor 55c9114b ff8d8918` is true.

**Track A moved between the brief being written and this pass starting.** The
brief expected `track-a/a4r-deletion-and-health` at `7c1ff7be` with uncommitted
work on `account_copy_reviews`. It is at `e41c40db`, and that work is committed
at `3730cee7`: `backend-logic/scripts/sql/TRACK_A_2026-09-23_account_copy_review_record.sql`
(written, deliberately unapplied, per D-057), `scripts/recordAccountCopyReview.mjs`,
a policy example and a pgproof. Re-checking the other track at the start rather
than trusting the brief's snapshot is what caught this, and it is the same lesson
the closure pass recorded about re-checking at the end.

Eight paths overlap between this base and Track A's branch: `AGENTS.md`,
`backend-logic/package.json`, `backend-logic/roraArch/services/accountDeletionService.js`,
`backend-logic/tests/audienceApi.test.mjs`, `backend-logic/tests/healthMetricContract.test.mjs`,
`backend-logic/verseArch/audience/audienceRoutes.js`,
`backend-logic/verseArch/health/healthMetricContract.js`, `shared/legal/release.json`.

**This worktree carries the older `AGENTS.md`.** The current rules — apply every
migration you write, D-066's runtime-identity read, and operator-owned
environment variables and deploys — live on Track A's line and are not on this
base. They are followed here regardless; see §"Migrations" for how the
apply-every-migration rule and this brief's "no production migration" boundary
are both honoured rather than traded off.

**The original checkout's dirty files are untouched**: `docs/parking*.md`, the
light-theme report and CSS, the appearance media mocks, and the untracked B1
recon report. Dependencies were installed in this worktree only.

---

## 1. Context: what was read, and what the code actually says

Four independent traces were run against this worktree — age authority, the
moderation/reporting/evidence plane, the content-warning pipeline, and the
legal/disclosure machinery — and each finding below was re-checked against
source or the live catalog rather than taken from a prior report.

### 1.1 Corrections to inherited descriptions

These matter because each one would have sent this phase somewhere wrong.

**"Only the r6 privacy revision mentions OpenAI" is false.** The sentence naming
OpenAI appears in `privacy:2026-09-08.r5`, `privacy:2026-09-09.r6`,
`privacy:2026-09-12.r7` and `privacy:2026-09-13.r8` — four unselected drafts.
r7 and r8 add a *second* sentence covering the Assemble flow. What is true, and
is the actual D-4 gap, is that the **served** pair (`terms:2026-03-12`,
`privacy:2026-09-05`) mentions it nowhere. The shorthand appears in the Phase 7
closure report and in the deferred register; it understates how much drafted
text already exists and overstates how special r6 is.

**`readFilter.js` does not do what its own header says.** Its comment reads
"Called by every content retrieval path in both Main and Verse". It is not. Its
real callers are `mainContentService` (list and single), `feedService`,
`friendsCornerService`, `mainPostAccess` — all Main — plus exactly one Verse
call site, `filterSinglePost` inside `getAestheticPost`. The Verse candidate feed
enforces moderation inside the `verse_feed_candidates_v1` RPC instead, and the
Verse post pool uses a different, verseService-local `filterPostsByPrivateAccess`.
A header that claims universal coverage is how a reviewer concludes a gate exists
where it does not.

**The safety-evidence hold has a writer after all — in the database.** The
infrastructure is not missing; it is unreachable. `preserve_safety_media_v1`
exists in production, is `SECURITY DEFINER`, and is strict in exactly the ways
this phase needs (§1.3). No application code calls it, which is why a search of
`backend-logic/` for an insert finds nothing and reads as "no write side".

### 1.2 Repo/schema drift, measured

The production `public` schema has **234** base tables. A proof database built
the documented way — the 2026-09-10 recovery point, the eleven
`protectedDataMigrations` files, `2026-09-20_platform_growth_activity`, and the
six applied `TRACK_A_` migrations — comes up with **232**. The entire difference:

| Table | State |
| --- | --- |
| `safety_media_holds` | In production. No `CREATE` anywhere in the repository. |
| `essential_worker_state` | In production. No `CREATE` anywhere in the repository. |

> **THE "NO `CREATE` ANYWHERE" CLAIM IS WRONG — see §11.3.** Both tables are
> defined in the repository, in `scripts/repairRiskContracts.mjs` and
> `riskSafetySql.mjs`, as template literals rather than as files under
> `scripts/sql/`, so a search of `scripts/sql/*.sql` cannot reach them. The
> measured 234-vs-232 drift below was real; this explanation of it was not. The
> recording migration described in the next paragraph duplicated definitions
> that already existed and **has been deleted**. Left standing because the
> mistake is instructive: repo/schema drift has to be measured against the
> `.mjs` migration runners too, not only the SQL directory.

Both were applied straight to the live database under the older AGENTS rule,
which permitted exactly that for "small and medium" changes. The cost is
concrete rather than tidy-minded: every proof written against a reproduced
schema silently skipped the safety-hold path and the essential-worker lease,
because in that database they did not exist.

`backend-logic/scripts/sql/TRACK_B_2026-09-23_safety_evidence_record.sql` records
both tables and their three functions — `preserve_safety_media_v1`,
`prune_safety_media_holds_v1`, `essential_worker_v1` — transcribed from
`pg_get_functiondef` and `information_schema` on 2026-09-23. It is idempotent and
adds nothing: **applying it to production is a no-op.** Applying it to a proof
database makes that database match production, which is the point.

### 1.3 The hold writer, quoted, because this phase must not weaken it

`preserve_safety_media_v1` already enforces the distinction the brief asks for
between an internal case and an external report:

- it refuses a caller that is not an active `root`/`admin` privileged account
  (`safety_operator_required`) — a hold is an operator's act, not a job's;
- it refuses a hold that does not cite **both** an assessment reference and an
  actual external report reference with a report time in the past
  (`reviewed_actual_report_required`);
- retention is derived, never chosen: `expires_at = reported_at + 1 year`, with
  a CHECK pinning it to that window. There is no indefinite hold to invent and
  no retention period for an executor to pick;
- it refuses an object whose removal has already begun, and touches the storage
  fence so ordinary cleanup cannot delete bytes under a live hold;
- `service_role` holds `SELECT` only. Every write goes through the definer
  function.

The database already says a case is not a report. Phase 7.5's job is to give
that rule a caller, not a second opinion.

### 1.4 Reuse and gap matrix

`REUSE` = exists and is used as-is. `EXTEND` = exists, needs a caller or a
widening. `BUILD` = genuinely absent.

| Capability | State | What is actually there |
| --- | --- | --- |
| Minimum-age-16 refusal at signup | **REUSE** | `shared/auth/birthdayPolicy.js` (`MINIMUM_AGE = 16`), re-checked in `assertSignupEligibility`, and backstopped by the DB trigger `require_registration_birthday_v1`. Password and OAuth (including Apple) share one gate. |
| Per-request age authority | **REUSE** | `requireAuth.js:83` reads `AGE_STATUS_COLUMNS` fresh on every authenticated request, uncached; `readAgeStatus` recomputes from `birth_date`. No age claim exists in the session or in any JWT. |
| Under-minimum account restriction | **REUSE** | `eligibility_review_required` + `hold_account_eligibility_v1`, with `requireAuth` allowlisting legal consent, logout, deletion and complete-birthday — the support/appeal/deletion access the brief requires is already preserved. |
| Age on any content read path | **BUILD** | Verified absent. `readFilter.js` has zero age references; no feed, list, detail or media path consults `is_minor`/`age_band`. |
| Author content warning (Verse) | **EXTEND** | `metadata.contentWarning` boolean, `readContentWarning`, `isSensitiveMetadata`, two composer controls, blur renderer. |
| Content warning on read | **EXTEND** | `enrichFeedItemsSensitivity` has **one** caller — `serveFeedFromCandidates`, i.e. `GET /verse/feed`. `getVersePosts`, `getAestheticPost`, the Reader routes and the Showcase routes (including the **public unauthenticated** wall) all bypass it. |
| Main content warning | **BUILD** | `createContentSchema` has no field and its `.transform()` drops unknowns; there is no Main update endpoint at all; `toMainContentRow` returns no such field; the composer has no state, control or payload for it. |
| Pre-publication screening | **BUILD** | Every moderation hook runs after the row is committed. Comments are fire-and-forget. Media review is queued, and the queue is drained by a scale-to-zero service over two un-awaited hops. |
| Text rules | **EXTEND** | `DEFAULT_POLICY_CONFIG` ships `textBlocklist: []` and `autoRemovePatterns: []` with classifiers **enabled** — a live classifier matching nothing. The policy schema and portal authoring flow are real. |
| Image classification | **EXTEND** | Cloud Vision in the Python worker. Fails **open** in every mode: missing key marks the job `skipped` and writes no subject-state row, so nothing downstream can tell "scanned and clean" from "never scanned". |
| Moderation status vocabulary | **EXTEND** | `moderation_subject_state.visibility_state` (`visible|soft_hidden|quarantined|removed`) and `decision_state` (`clean|flagged|pending_review|actioned`). Nothing is ever "approved" — clean content is simply never acted on. |
| Reports | **EXTEND** | Two planes. `content_reports` accepts seven subject types; `seed_asset` is absent **in the database CHECK, not only in Zod** — confirmed against the live catalog. `verse_moderation_reports` accepts twelve target types, also without `seed_asset`, and only three of them bridge to the platform queue. |
| Operator queue and roles | **REUSE** | `root > admin > mod`, one `ACTION_TIERS` map, a real queue UI with batch actions, assignment, and report resolve/escalate. |
| Safety evidence holds | **EXTEND** | Table, writer and pruner all exist in production (§1.3). No application caller, and no repo migration until this pass. |
| Durable job primitives | **REUSE** | `moderation_media_jobs` (atomic `SKIP LOCKED` claim, leases, attempt bound, reaper) and the better parameterised `self_verse_fail_job` / `self_verse_reclaim_expired_jobs` pattern with dead-lettering. |
| Idempotency for a new field | **REUSE** | The fingerprint hashes the whole canonicalised body, so a new field is carried automatically — *provided* it survives the validation schema that runs before `requestOperation`. |
| Deletion combined proof | **REUSE** | Track A's recovery point persists on this host, so the proof the closure pass could not run is runnable here. |

### 1.5 Traps recorded before they cost anything

1. `rora-b2-trial-api-1` mounts `rora-p2-auth-networking/backend-logic` — **Phase 2
   source**. Verified from the container's mounts. No HTTP result from it can
   describe this branch, and nothing here cites it.
2. `readFilter.js`'s header overstates its own coverage (§1.1).
3. A new table with a foreign key to `public.rora` that is missing from
   `DELETION_MANIFEST` makes **every** account purge raise
   `unclassified_account_reference` — the manifest is passed to
   `purge_account_database_v2` on every run and checked against live foreign
   keys. New schema here must land in the manifest in the same change.
4. `ageDerivativeRecheck` early-returns while `RORA_PROTECTED_FIELDS` is `off`
   (the current default), so stored `age_band`/`is_minor` can be stale for a
   dormant account. `readAgeStatus` recomputes from `birth_date` and is not
   affected — so enforcement must derive age, never read the stored derivative.
5. `ChildSafety.jsx` and `DeleteAccount.jsx` are **not** bound sources; editing
   them will not trip `source_mismatch`, so nothing will remind you to
   re-record. Every other legal-adjacent file here is bound.
6. The Verse create route has **no validation middleware at all**
   (`verseController.js:540`); `meta` is raw `JSON.parse` output.
   `versePostCreateSchema.js` is dead — imported by nothing.
7. `getAestheticPost` returns `metadata` nested, but `AestheticPhoneComposer`
   reads a **top-level** `post?.contentWarning`. Re-opening a post for edit
   cannot restore its saved warning from the server today.

---

## 2. Work order

Ordered by dependency. Each item names its acceptance evidence.

| # | Work | Acceptance |
| --- | --- | --- |
| W1 | Classification contract: keep author warning, enforced classification and moderation disposition separate, with a documented mapping | Contract test; no author override of an enforced classification |
| W2 | Server-authoritative viewing eligibility derived per request from the account record | Age cases incl. boundary, unknown, corrected, stale session |
| W3 | Read-path enforcement at every serialisation point in §1.4's gap row | Denied minor read returns no payload and no media URL, on each path |
| W4 | Byte-level enforcement at the media authority | Range/direct/alternate-route denial |
| W5 | Main warning end to end: schema, transform, service, projection, composer, reader | Create/read/edit through the real app |
| W6 | Publication gate with pending/approved/rejected/quarantined and a human-review fallback; fail closed on missing provider | Missing credentials hold rather than pass |
| W7 | `seed_asset` reporting and the operator case workflow | Report → queue → authorised action; ordinary-user denial |
| W8 | Child-safety escalation wired to `preserve_safety_media_v1`, plus the operator runbook | Synthetic hold, no external send; case ≠ report |
| W9 | Combined deletion proof: Track A's writer, Track B's Apple repair, the new holds | Worker proof on the current-schema database |
| W10 | Disclosures, inventory, migration order, build and artifact evidence | Draft text and reconciled answers |


---

## 3. Server-side age and content enforcement

**Built. The read paths consult the age that every authenticated request was
already reading and throwing away.**

`is_minor` and `age_band` were computed, stored, constrained, re-derived by a
database trigger on every write and re-checked daily — and read by no feed,
list, detail, chat, room, verse-join or media path anywhere. The only thing
between a 16-year-old and material marked for adults was a blur, and the blur's
own comment said what it was: a disclosure control, not an access control, with
the note that content a reader may not see "must be kept out of the payload by
audience and moderation, upstream of here". For age, nothing upstream did that.

**The decision** is `roraArch/contracts/contentEligibility.js`. It keeps three
things apart that share one `metadata` blob, because conflating them is how a
blur becomes an access control by accident or the reverse:

| Concept | Where | Who sets it |
| --- | --- | --- |
| Author's warning | `metadata.contentWarning` | the author — a disclosure |
| Enforced classification | `metadata.contentClassification` (`general`/`mature`/`prohibited`) | moderation only; an author cannot lower it by editing |
| Moderation disposition | `moderation_subject_state` | already existed, already enforced, untouched |

An author's NSFW mark maps to `mature`, and that is a policy claim so it is
written down in the contract rather than assumed: both composers label the
control "Mark as NSFW", which is adult-content marking and not a general
"this is upsetting" flag, and Rora has no second milder warning today. If one is
added it gets its own key — folding it into `contentWarning` would change what
every existing mark means retroactively.

**Age is derived per read, never taken from the stored derivative.**
`ageDerivativeRecheck` early-returns while `RORA_PROTECTED_FIELDS` is `off`
(the current default), so `age_band` and `is_minor` are only refreshed when the
account row is next written — an account that turned 18 and has not posted since
still carries `is_minor: true`. `readAgeStatus` recomputes from `birth_date`, so
the gate is right and the cached column is not consulted. Pinned by test, in both
directions.

**Where the decision comes from costs nothing.** `requireAuth` already reads
`AGE_STATUS_COLUMNS` fresh on every authenticated request, uncached, and
discarded the row. It now derives eligibility from it onto `req`. A corrected
birthday therefore restricts on the very next request, and there is no cache to
invalidate.

### 3.1 The failure rule, which is the design

`applyContentAccess` degrades **scoped**, not globally:

- a viewer who **may** see mature material: a failed classification read affects
  only blur, so their feed is unchanged — taking a feed down over a timed-out
  query trades a real outage for a theoretical one, and nothing is being
  protected;
- a viewer who **may not**: classification decides access, so unchecked items are
  withheld. "We could not check" is not "it was fine".

A partial failure degrades only for the viewers it actually protects.

### 3.2 Surfaces covered

Each of these was a separate call site; there is no single funnel.

| Surface | Change |
| --- | --- |
| Verse candidate feed (`GET /verse/feed`) | `enrichFeedItemsSensitivity` → `applyContentAccess` |
| Verse post pool (`getVersePosts`) | classified from rows already in hand, no extra query |
| Saved posts (`getSubAccountSavedPosts`) | saving before a correction does not outlast it |
| Single post (`getAestheticPost`) | re-decided against current authority; **404**, the same status the visibility denial returns, so a refusal does not confirm the post exists |
| Main list and single | metadata carried from the raw rows; cursor taken from what the viewer received |
| Reader works, work, saved | own routes, never went through the feed |
| Showcase works and work (member) | `private, no-store`, so per-viewer |
| Showcase public wall and work | **uniform anonymous answer for every caller** — see below |

The public Showcase routes set `Cache-Control: public, max-age=30`. A per-viewer
answer there would poison a shared cache, so they take the anonymous decision for
everyone: adult-marked Works are withheld from that URL regardless of who asks,
which keeps one answer per URL and is the right answer anyway. A member reads the
same Work through the authenticated route.

### 3.3 Bytes

Filtering a post out of a feed did nothing to its media. `resolveMediaDelivery`
tests **anonymous** authority first — deliberately, so a session cannot
personalise cached bytes — so a public post's file resolved for anyone holding
the URL, with no session and a public cache policy.

`media_content_restrictions` records which stored objects belong to a classified
post. A restricted object leaves the anonymous path entirely; every request for
it resolves against a session and a current age, and it is served `PRIVATE` even
when its audience is public. Both byte routes re-check on `beforeResponse`, so a
classification applied mid-stream stops the bytes exactly as losing audience
access already does. The lookup **fails closed**: a wrongly withheld image is a
broken thumbnail, a wrongly served one is the thing this exists to prevent.

A separate table rather than a column on `owned_media_objects`, because
restriction belongs to the post an object is published in and not to the object —
the same upload can be reused, and a moderator can classify long after upload. No
existing media row is rewritten, so dropping the table restores the previous
behaviour exactly.

**Stated plainly:** this closes the **origin**. It cannot recall bytes already
delivered, and it cannot reach a copy someone has already saved or an
intermediary cache that already holds one. `scripts/reconcileMediaRestrictions.mjs`
is the bounded, restartable repair and backfill; it makes the fence agree with a
classification already made and never decides one.

### 3.4 What is deliberately not changed

- Anonymous public browsing is not disabled. Ordinary content keeps its policy;
  only adult-only material is withheld from an unknown age.
- Under-16 signup refusal already existed and is untouched: `MINIMUM_AGE = 16`
  in `shared/auth/birthdayPolicy.js`, re-checked in `assertSignupEligibility` on
  both the password and OAuth paths, and backstopped by the database trigger
  `require_registration_birthday_v1` — which refused one of this pass's own test
  fixtures, recorded in the D-066 receipt.
- The existing restriction route for an under-minimum account
  (`eligibility_review_required`, with `requireAuth` allowlisting legal consent,
  logout, deletion and birthday completion) is reused, not replaced. No automatic
  deletion was invented.
- No identity verification. No ID upload, no biometrics, no age-assurance
  provider. This enforces a recorded age.

---

## 4. Warnings, on Main for the first time

Main accepted no warning, wrote none and returned none — and
`createContentSchema`'s `.transform()` whitelists its output, so a client sending
one had it stripped before the handler ever saw it.

The field had to be re-emitted from that transform for a reason worth recording:
`validate` replaces `req.body` with the transform's output, and
`requestOperation` fingerprints `req.body` **after** that. A field missing from
the transform never reaches the fingerprint — so a warning could have been
toggled on a retry without breaking request identity, which is exactly what the
reliable-action contract forbids. The fingerprint hashes the whole canonicalised
body, so once the field survives validation it is carried with no further work.

The control ships in the composer. **It first shipped into dead code**, and the
bundle-string check caught it: `MainComposerOverlay` imports `ComposeStep`,
`EditMediaStep` and `PublishStep`, and `PublishSettingsStep` — where the control
first went — is one of the five step components the closure report recorded as
having no importer. The props were already reaching the live step; only the
control was in the wrong file. This is the same error the closure pass
criticised in Phase 6 — proving the component rather than the app — repeated in
the same directory it was first found in, and caught only because that pass left
behind the habit of checking the bundle for the control's own strings.

**Also fixed, found while wiring it:** `AestheticPhoneComposer` read
`contentWarning`, `vibeTags` and `primaryAesthetic` off the top level of a post
whose detail route returns them nested under `metadata`. Re-opening a post for
edit silently lost all three, and saving wrote the defaults back over them.

Legacy content is not relabelled. A post written before the warning existed
carries no key, classifies as `general`, and renders as it always has.

---

## 5. The publication gate

Every moderation hook in this codebase runs after the row is committed — the
integration layer says so in its own header, comments are fire-and-forget, and
media is queued to a scale-to-zero worker over two un-awaited hops. Both stores
require a method for filtering objectionable material *from being posted*.

The window is not rhetorical. `readFilter.annotateItem` reads
`modState?.visibility_state || VISIBILITY_STATES.VISIBLE`, so a post with no
moderation row is **visible**; an insert followed by an application-level state
write leaves it public in between. The application cannot close that — the id
does not exist until the insert returns. A trigger can, because the state row and
the post row are then one transaction.

It is **not unconditional**. A trigger that held every post would freeze posting
for every write path that never learned about the gate. The decision is made
before the insert, where the text and media are in hand, and carried into the
insert as `metadata.moderationGate`; the trigger only materialises it. A post
with no gate block is untouched — which is what makes the migration safe to apply
before the code that writes one is everywhere.

### 5.1 Mapping, reusing the existing vocabulary

| Required state | `visibility_state` | `decision_state` |
| --- | --- | --- |
| pending checks / pending human review | `soft_hidden` | `pending_review` |
| approved | `visible` | `clean` |
| rejected | not written at all — the insert does not happen | — |
| quarantined | `quarantined` | `actioned` (existing path, unchanged) |

Both values are needed and either alone leaves a hole. `readFilter` branches on
`decision_state` to give the author an "under review" notice, a moderator the
full content with audit markers, and everyone else nothing. The Verse candidate
feed never calls that filter — it tests `visibility_state` alone inside
`verse_feed_candidates_v1` — so a held post marked only by `decision_state` would
sail straight into the feed. No new vocabulary was invented; both values were
already in the table's CHECK constraints.

### 5.2 Coverage matrix, honestly

| Format | Check | Outcome when it cannot run |
| --- | --- | --- |
| Text | hard-policy patterns, then the blocklist | patterns empty → recorded `vacuous` |
| Images | Cloud Vision SafeSearch, asynchronous | no key or no worker → **HELD**, `provider_unavailable` |
| Video | **none exists** | **HELD**, `unsupported_format` |
| Audio | **none exists** | **HELD**, `unsupported_format` |
| Attachments | inherit the post's classification at the byte gate | — |
| Externally hosted media | not fetched, not scanned | classified as unknown → held for a restricted viewer |

An image scanner is not a video scanner and is not a child-abuse detector, and
nothing here claims otherwise.

**Missing credentials are never a pass.** Today a missing `GOOGLE_VISION_API_KEY`
marks the job `skipped`, writes no subject-state row, and the post keeps the clean
baseline the text pass gave it — so nothing downstream can distinguish "scanned
and clean" from "never looked at". The gate now holds instead, and the
operational cause rides on the row so a filling queue explains itself.

`gateStatusOf` reports **three** states, not two: `approved`, `held`, and
`never_gated` for content written before the gate existed. Unassessed is not
approved, and the legacy assessment plan needs to count those honestly.

### 5.3 The operator's lever

`RORA_PUBLICATION_GATE=observe` runs every check, records the verdict, and
publishes anyway — for an operator who wants to measure the review backlog before
accepting it. Those posts are counted as `observed_would_hold`, never as
approved. **It does not meet the store requirement and is not a shipping
configuration.** It softens a HOLD only; a refusal is the floor. There is no
`off`, and an unrecognised value is `enforce`.

**This is the one operational decision this phase hands over rather than makes.**
With `enforce` and no image screening configured, every post carrying media goes
to a human queue. That is the correct behaviour and it is also a staffing
commitment, so the lever exists and the choice is the owner's.

### 5.4 Text rules

The live default is `textBlocklist: []` and `autoRemovePatterns: []` with
classifiers **enabled** — a classifier running against nothing. Verified true.
The gate records that as `vacuous` rather than as a pass, and the policy schema
and portal authoring flow for filling it already exist and are untouched.
**No rule content is shipped here**: a keyword list is a policy artefact with
real consequences for real speech, and writing one is not an executor's call. The
configuration gap is closed in the sense that the absence is now visible and
recorded; filling it is an owner action listed in §10.

---

## 6. Reports

`seed_asset` — Rora's own curated feed content — could be acted on by a moderator
and reported by nobody. The closure report named `reportSchema`; the **database
CHECK** behind it was missing the type too, verified against the live catalog, so
even a client bypassing validation could not have filed one. Three descriptions
of one vocabulary had drifted and nothing compared them; a test now does.

Target resolution comes with it, for the newly-reachable type only. The report
path has never checked that its subject exists — survivable for a post, where a
bad id is noise in a queue, and not for a seed asset, where it hands an operator
a case they can neither action nor close. The resolver reads the id and the verse
type and nothing else: **a report must not become a way to read its target.** The
origin and verse type come from the row rather than the client, so a reporter
cannot file curated content into the Main queue by saying so. A lookup that fails
answers 503, not 404 — a transient database problem must not teach a reporter
that the content does not exist.

**A split this opens, closed in the same change.** A seed asset carries state in
two places and the curated feed reads the other one: `feed_eligible` decides what
is served, `moderation_subject_state` is what the queue and read filter see.
`seedAssetModerationService` keeps them in step for an *operator* action and
nothing kept them in step for an *automatic* one — so a hard-policy report would
have quarantined an asset from the queue's point of view while the feed carried
on serving it.

The existing queue, role gates (`root > admin > mod`), pagination, CSRF, rate
limits, assignment, batch actions and report resolve/escalate are reused
unchanged. No second moderation platform was built.

---

## 7. Child safety

`preserve_safety_media_v1` was in production all along and nothing called it
(§1.3). This phase did not design an evidence-hold policy — the database already
had one, including the rule the brief spends a paragraph on — so the work was to
honour it rather than route around it.

`child_safety_cases` keeps internal handling and external reporting on **two
columns**. A case reaches `resolved` with `external_report_status = 'not_reported'`
when review found no report warranted, and that has to stay easy to record: a
process that makes "no report" hard to record produces reports to close tickets.
`reported` cannot be set without the reference the authority issued and the time
the submission happened, enforced by CHECK as well as by the function, so an
operator at `psql` cannot label a case reported either.

Minimised by construction: there is no column for a description, a filename, a
URL or a body, and `childSafetyCase.mjs` refuses an input file carrying any of
those keys. If there is nowhere to put it, it cannot leak into a log, an export
or an email.

**No external submission happens anywhere in this phase**, and nothing in the
code can send one. Submission is a manual act at the authority's own intake; the
software records that it happened.

Operator procedure: `docs/runbooks/child-safety-escalation.md`.

---

## 8. Deletion, and the disclosure carryovers

### 8.1 The combined candidate

Built rather than imagined, and proved: the 2026-09-10 recovery point, the eleven
`protectedDataMigrations`, `platform_growth_activity`, the six applied `TRACK_A_`
migrations, **Track A's unapplied copy-review migration**, and Track B's four push
and five Phase 7.5 migrations. 240 base tables. 13/13.

These are the genuine functions from the real schema — not bodies copied into a
fixture — and the manifest handed to `purge_account_database_v2` is the real
`flattenManifest()`, so a drift between manifest and schema fails in the proof
rather than on someone's deletion. The Phase 7 closure could not run this (it
needs a decrypted recovery point it did not have) and left it as an instruction
for someone else; the recovery point is available on this host, so the
instruction is discharged.

Proved in order: the request hides the account; the five cleanup steps are seeded
and `apple_revocation` is refused by the step vocabulary; the claim succeeds even
though the purge cannot finish (Track A's correction — a blocked deletion burns
an attempt rather than waiting quietly); the purge refuses with
`copy_review_required`; Track A's `record_account_copy_review_v1` records a named
reviewer's attestation; a live safety hold is visible to the pre-purge
assessment; the purge then walks the real manifest; the five steps complete it;
the erasure ledger carries no identity; the attestation outlives the account; and
**the safety hold survives the purge**.

### 8.2 A deployment gate, sharpened

The deferred register asks for the three push migrations to be applied before
deployment "even with push disabled", which reads like a push concern. It is not.
The manifest already names `push_installations`, so with Track B's code deployed
and those migrations unapplied, `purge_account_database_v2` raises
`relation "public.push_installations" does not exist` and **every account
deletion fails**. Reproduced in the proof, then resolved by applying them in
order. The gate is not about push working; it is about deletion working at all.

### 8.3 A live defect that is not this branch's

The manifest census goes from 4/6 to **5/6** against the candidate. The remaining
failure is pre-existing and live in production:

| Table | Column | FK to `public.rora`? | Rows in production |
| --- | --- | --- | --- |
| `verse_member_first_join` | `user_id` | **no** | **121** |
| `verse_content_publications` | `user_id` | **no** | 0 |

Neither is in `DELETION_MANIFEST`. Because there is no foreign key, the purge's
refusal set never sees them, so a purge does **not** raise — it completes and
leaves the rows behind. That is the exact failure the manifest proof's own
comment describes: "a user-referencing table nobody classified survives a purge
silently".

**Not fixed here, deliberately.** These are Track A's tables, the disposition is a
data-retention decision (`PURGE` destroys founding metrics, `ANONYMISE` keeps the
metric and drops the person), and the audience plane is legally frozen. Guessing
would be worse than reporting. Evidence:
`docs/reports/mobile-construction-phase-07-5-evidence/unclassified-user-columns.json`.

### 8.4 Disclosures — prepared, not activated

`activationAllowed` is `false`, `intendedSelection`, `requirements`,
`documentHashes` and `effectiveDate` are untouched, and `checkLegalRelease`
reports exactly its four known activation issues and no `source_mismatch`.

**The D-4 framing needs correcting before anything is drafted.** The OpenAI
sentence exists in **four** unselected privacy drafts (r5, r6, r7, r8), not only
r6, and r7/r8 add a second sentence covering the Assemble flow. The gap is that
the **served** pair mentions it nowhere. So the owner's choice is narrower than
"write disclosure text": most of it is written and parked.

**What Phase 7.5 adds that no draft yet covers**, and which needs wording before
any activation:

| Flow | What actually happens | Disclosed today |
| --- | --- | --- |
| Image screening | A post's image URL is sent to Google Cloud Vision SafeSearch by the Python worker when a key is configured. Not configured today. | **no** |
| Moderation case records | Reports, decisions, reason codes and audit events are retained after the reported account is deleted, with the reporter's identity removed | partly — `/child-safety` says it; the privacy policy does not |
| Safety evidence preservation | Where material is reported to an authority, the stored objects are preserved for one year from the report date and cleanup cannot remove them | **no** |
| External child-safety reports | A case reference, the authority's reference and the report timestamp are recorded | **no** |
| Age enforcement | The recorded birthday decides what content an account may receive, re-derived per request | partly — the DOB row says "derive the age band that sets protective defaults" |
| Unsplash | `images.unsplash.com` / `plus.unsplash.com` are in `mediaContract.js`'s provider-host allowlist and nine hotlinks render as product content | **no** — absent from Phase 7 Part IV, found here |
| Giphy | unchanged: search proxied, thumbnails and chosen GIF direct from `media*.giphy.com` | in the inventory, not in the served policy |

Proposed sentences, for the legal owner to accept, amend or reject — **not
inserted into any document, and no catalog entry created**:

> *Content screening.* Where automated screening is enabled, an image you upload
> may be sent to Google Cloud Vision for a safety assessment before it is
> published. The assessment returns categories, not a copy of the image, and no
> account information is sent with it.

> *Safety records.* Reports, moderation decisions and the reasons for them are
> kept after the account they concern is deleted, with the reporter's identity
> removed. Where material has been reported to an authority, the stored files it
> concerns are preserved for one year from the date of that report and are not
> removed by ordinary deletion.

> *Your age.* The date of birth on your account decides whether you can hold an
> account at all, the protective defaults applied to it, and whether
> age-restricted content is delivered to you. It is read on each request rather
> than stored as a decision.

> *Images from other services.* Some pictures shown in Rora are loaded from
> Unsplash, Pexels or Giphy by your device, which means those services can see
> your IP address and browser details when a picture loads.

The Apple App Privacy and Google Data Safety answers are unchanged in substance
by this phase, with one addition each: image screening is a *third-party
processing* flow that must be declared **if and when** a key is configured, and
moderation case records are a retained data category that survives account
deletion. Neither is a new collection from the user.

### 8.5 Source bindings

Six hashes refreshed — `mediaArch/mediaRouter.js`, `mediaArch/ownedMedia.js`,
`middlewares/requireAuth.js`, `backend-logic/package.json`,
`roraArch/services/mainContentService.js`, `verseArch/verseService.js` — and two
files added, `composer/steps/PublishStep.jsx` and `PublishSettingsStep.jsx` (the
latter swept in by the revert). Nothing removed; no selection, prerequisite,
document hash or activation flag changed. **Re-run the binding step after any
rebase.**

---

## 9. Verification

Every check run against the final source on this branch.

| Check | Result |
| --- | --- |
| Backend syntax gate | pass |
| `test:account:contracts` (lifecycle, content warning, Apple cleanup step) | pass, 5/5 on the pgproof |
| `contentEligibility.contract` — age cases, boundary, stale derivative, placeholder | pass, new |
| `publicationGate.contract` — fail-closed decision table | pass, new |
| `publicationGate.pgproof` — the trigger, on disposable PostgreSQL 17.6 | **9/9**, new |
| `seedAssetReports.pgproof` — the CHECK, and the three lists agreeing | **5/5**, new |
| `childSafetyEscalation.pgproof` — case ≠ report, genuine functions | **15/15**, new |
| `combinedDeletionCandidate.pgproof` — both tracks + holds | **13/13**, new |
| `accountDeletionManifest.pgproof` against the candidate | **5/6** — the one failure is §8.3, not this branch |
| Auth/OAuth contract (signup and age regression) | 88/88 |
| Push unit and contract suite | 85/85 |
| Web build + private-data-plane guard | pass; 67 assets, 0 forbidden findings |
| Native build + guard (trial profile) | pass; 66 assets, 0 forbidden findings |
| Composer control present in `dist-mobile` | all three strings present; absent before the fix |
| Changed-file lint (frontend) | 0 errors, 0 new warnings |
| `checkLegalRelease` | exactly the four known activation issues, no `source_mismatch` |
| D-066 runtime-identity read | pass — every new object read, written and executed as `service_role` |

**Three defects this pass's own proofs caught in this pass's own work**, recorded
rather than quietly fixed, because each is a category worth remembering:

1. The publication-gate trigger used `->> 'hold'`, which renders JSON `true` and
   JSON `"true"` identically. Fixing it forced the question of which way a
   malformed value should fail — and the answer is *not* the strictness
   `isSensitiveMetadata` uses, because that decides a blur and this decides
   whether unscreened material is public.
2. The sensitivity control shipped into a component nothing imports (§4).
3. A test helper restored `process.env` before its async body ran, so every
   provider-configured case silently ran unconfigured.

**Not run, and why:** iOS compilation, real providers, physical devices — no Mac,
no credentials, no hardware. The full PostgREST-backed worker run through the
JavaScript handlers was not performed; the handler layer is covered by its own
existing suites and the database layer by the genuine-function proofs above.
`rora-b2-trial-api-1` mounts Phase 2 source and nothing here cites it.

---

## 10. Acceptance, limitations and handoff

### What is done

- Server-side age decisions protect every content read path enumerated in §3.2,
  including bytes and the alternate routes, with denial and ordinary-use
  evidence.
- Main and Verse warnings work through real authoring and read paths, with
  hide-by-default and an adult preference the server refuses to let an ineligible
  account enable.
- The publication gate and the human-review fallback work, and missing required
  screening cannot silently become approval.
- `seed_asset` reports reach the existing authorised queue; the child-safety case
  workflow, evidence holds and operator runbook exist.
- Shared deletion behaviour is verified in the combined candidate.

### Limitations, stated rather than implied

- **This enforces a recorded age.** Someone who entered a false birthday is not
  detected. D-12 (age assurance in regulated regions) is untouched and remains
  the owner's.
- **The origin is closed; copies are not recalled.** Bytes already delivered or
  already in an intermediary cache are gone.
- **Legacy content is unassessed, not approved.** Nothing was mass-relabelled.
  `gateStatusOf` reports `never_gated` for it and
  `reconcileMediaRestrictions.mjs` is the bounded, restartable pass; deciding
  what to do with the backlog is an owner action.
- **No rule content ships.** The blocklist is still empty and this phase did not
  write one.
- **Nothing is deployed, applied to production, merged, published, activated or
  submitted.** Five migrations are written and applied only to the isolated proof
  database.

### Migration order

1. Shared review of the overlapping paths (§Provenance) — unchanged, still owed.
2. `TRACK_B_2026-09-23_push_delivery`, then `dm_notification_recovery`, then
   `push_fair_recovery` — **before Track B code ships, or every deletion fails**
   (§8.2). The third ends with `CREATE INDEX CONCURRENTLY` outside its
   transaction; run it with a client that does not wrap it.
3. `TRACK_A_2026-09-23_account_copy_review_record` — Track A's, and required
   before any deletion is released.
4. Phase 7.5, in any order among themselves:
   `TRACK_B_2026-09-23_safety_evidence_record` (a no-op against production),
   `media_content_restrictions`, `publication_gate`, `seed_asset_reports`,
   `child_safety_cases`.

Then re-run `combinedDeletionCandidate.pgproof` and
`accountDeletionManifest.pgproof` against the result.

### Owner actions

1. **Moderation owner — the publication gate's mode.** `enforce` is the default
   and is what both stores ask for; with no image screening configured it sends
   every media post to a human queue. Configure Cloud Vision, accept the queue,
   or run `observe` while you measure it — knowing `observe` does not meet the
   requirement.
2. **Moderation owner — the text rules.** The blocklist is empty. Authoring one
   is a policy act with real speech consequences and the portal flow exists.
3. **Account holder — the child safety contact.** Still the single blocking gap
   for Play certification. Nothing in the runbook happens without a named person.
4. **Legal owner — D-4, with the corrected framing (§8.4).** Four drafts already
   carry the OpenAI sentence; the served pair carries none. Then the five new
   flows above.
5. **Track A / deletion owner — §8.3.** Two live tables hold `user_id` with no
   foreign key and no manifest entry; 121 rows survive a purge today.
6. **Product owner — D-3 is now answerable.** Marked content is enforced, not
   merely disclosed, so the age-rating questionnaires can be completed honestly.
7. Unchanged and still owner-only: D-10 (iPad), D-12 (regional age assurance),
   signing, provider credentials, store enrollment.

### Phase 8

[Part VII](mobile-construction-phase-07.md#part-vii--phase-8-handoff-external-validation-signing-and-submission)
and the [deferred register](../mobile/deferred-evidence.md) stand, with these
additions:

- Confirm on a device that a marked post is **absent** for a 16–17 account rather
  than merely blurred, on the feed, a direct link and the media URL.
- Confirm a held post shows its author an "under review" state and is invisible
  to everyone else.
- Confirm the Main sensitivity control on phone, tablet and desktop widths, and
  that the warning survives a draft recovery across a process kill.
- Re-run `accountLifecycleWorker.pgproof.mjs` against a recovery point after
  both tracks' migrations land — §8.1 covers the database layer, not the
  JavaScript worker in its deployed configuration.
- The publication gate's queue depth under real traffic is unmeasured. It is the
  first thing to watch after enabling `enforce`.

---

## 11. Second pass — the four gaps the owner named

### 11.1 Deletion: 6/6, and the rows proved to leave

The manifest census is **6/6** and the combined proof is **14/14**.

`verse_member_first_join` (121 live rows) and `verse_content_publications`
carried `user_id` with no foreign key to `public.rora`, so the purge's refusal
set never saw them and a purge completed leaving them behind. Last pass reported
it rather than guess a retention disposition on Track A's tables.

**The decision was already made, by Track A**, in their own `accountDeletion.js`:
purged, not anonymised, because both are per-person facts and a
`(verse_id, NULL)` row would be meaningless *and* would collide on the second
purge from the same Verse. Anonymising was never available either — `user_id` is
`NOT NULL` in both and is half the primary key in one. Their entries and their
rationale are taken verbatim with attribution.

**The reconciliation runs both ways.** Track A's manifest lacks the four push
entries this line added, exactly as this one lacked their two. Whoever merges
needs both halves.

The combined proof now seeds rows in both tables and asserts they are gone after
the purge, and that the Verse survives its member's deletion.

### 11.2 Moderation: rules that exist, and hold

`policyBaseline.js` derives **15 terms** from the clauses of the currently served
Terms of Service, quoted in the file so a reviewer can check the mapping. A rule
that cannot be traced to a published clause does not belong there, because
enforcing an unpublished rule is enforcing one nobody agreed to.

It ships a **coverage map** that says, clause by clause, what text rules cannot
reach. Two of six published prohibitions — malware and block circumvention — are
not detectable from text at all, and the file says so rather than letting a list
be mistaken for a guarantee.

`autoRemovePatterns` stays empty, and that is now a **decision with a reason**.
Once a pre-publication HOLD exists, refusing on a keyword is strictly worse in
every case: a held post is not published either, and it additionally gets a human
decision. A false positive costs one review instead of somebody's legitimate post.

Two things writing it taught me, both pinned by test:

- **`kys` is dropped.** `textBlocklist` is literal substring matching, so it
  matches inside ordinary words — "whiskys" contains it. A rule needing a word
  boundary the field cannot express is better absent than wrong.
- **Length is the wrong safety test.** A term containing a space is anchored by
  its own spaces, which is why `cp trade` is fine and a bare short word is not.

`seedModerationPolicy.mjs` writes an **inactive** version and cannot activate it:
that is root-tier `activate_policy`. The contract refused a `provenance` key —
"nothing reads it, so storing it would be misleading" — so provenance is printed
for the operator's record, and the operator slur list stays out of git with only
its sha256 recorded.

Both halves the owner asked for are proved: the rules route to review, **and** a
required check that cannot run holds rather than approving.

### 11.3 Verification: the worker, the bundle, the browser

**The JavaScript deletion worker — 9/9.** `startAccountLifecycleScheduler`
claims its own lease through `essential_worker_v1`, runs its own sweep and calls
`purgeAccount` itself; nothing in the proof calls the purge. Two subjects, and
the split is a finding: media invalidation is **global**, so one account with an
outstanding removal blocks the media checkpoint for every other account. Subject
B therefore runs first and proves clean completion — account gone, five steps
succeeded and only five, erasure ledger written, no identity in it. Subject A
then proves the gate, the hold interlock, and the fail-closed path.

**The candidate itself was wrong, and is fixed.** The build was missing the nine
risk-remediation migrations, which live in `repairRiskContracts.mjs` as template
literals rather than as files under `scripts/sql`. **That is also the real
explanation for last pass's "two production tables with no `CREATE` anywhere in
the repository":** `safety_media_holds` and `essential_worker_state` are defined
in `riskSafetySql.mjs` and `repairRiskContracts.mjs`. The recording migration I
wrote for them duplicated definitions that already existed — the exact drift
hazard it claimed to close — and is **deleted**. The candidate is now production
plus exactly the six tables from unapplied migrations, verified both directions.

**A fresh Android App Bundle.** 21,634,087 bytes, sha256
`48e8fbbdd32484802bb65471a990a733e84ced54619b7931c31eac2b421a2d4a`, 158 web
assets, 4 native libraries, all 16 KB aligned, `unsigned-upload-bundle`, trial
profile with placeholder origins. All three of the Phase 7.5 control's strings
are inside it. Not a store artifact and not production configuration.

> **SUPERSEDED by §12.4.** This bundle predates the two composer fixes, and the
> sentence above is the reason a string check is not a verification: all three
> strings were in it and the composer it shipped could not be opened, with a
> toggle that sent nothing. The handed-over artifact is the one in §12.4.

**The browser journey — 10/10.** `scripts/browserJourney.mjs` enters through the
real router, signs in through the real form, walks the **legal gate** and the
**tutorial tour**, and then proves the thing that matters: an adult publishes a
post marked sensitive and reads it back flagged with its body; a 16-year-old is
answered **404 with nothing about the post in the payload**; and ordinary content
still reaches that same 16-year-old, so the gate is not a blanket refusal.

Getting there required standing up the backend against the candidate, which
surfaced **four configuration singletons the recovery point does not carry** —
`storage.buckets`, `media_cache_invalidation`, `platform_emergency_state` and
`legal_current_documents`. Each one failed in a way that pointed somewhere else:
an empty emergency state answers every request `503 database_unavailable`, and a
missing invalidation row makes every purge stall at the media phase. They are
recorded in `proof-environment-fixture.sql`.

**An open lead, recorded and not asserted.** In the running app the restored
`.main-top-create-btn` is in the document and computes to `display: none` on
every Main section at 1600×1000, with no rule that names it matching. This
candidate has no Verse, profile or feed data and several sections render
degraded, which could account for it — so it is a lead, not a defect. It should
be chased before D-8 is trusted as fully closed, because "present but
unclickable" is exactly the shape D-8 was.

> **SUPERSEDED by §12.1.** The lead was a defect, and the hedge about an empty
> database was wrong. Two of them, in series. Kept here because the reasoning
> that produced the hedge is the thing worth not repeating: a grep for the
> control's class found no rule, and "no rule names it" was allowed to stand in
> for "no rule matches it".

**Still not covered:** object bytes leaving the store. storage-api cannot serve
this candidate — it starts, then answers every object call "the database schema
is out of sync" while the database log gives `relation "buckets" does not exist`,
with matching migration hashes and a role that sees `buckets` from psql.
`DB_SEARCH_PATH`, `DATABASE_SEARCH_PATH`, a role-level and a database-level
`search_path` were all tried. `accountLifecycleWorker.pgproof.mjs` remains the
proof for bytes wherever storage-api can serve.

> **SUPERSEDED by §12.2.** storage-api serves this candidate now. The fix was
> not a `search_path` setting at all; see §12.2.

### 11.4 The register

Four stale rows corrected against source: the **Main composer is mounted**
(D-8 decided, not outstanding); the **two iOS purpose strings are removed**
(D-11 closed — the only occurrence left is the comment recording why they went),
with **iPad (D-10) split out and still open**; **content filtering** marked
superseded by the Phase 7.5 rows; and **deletion's manual review** narrowed to
what actually remains, which is a process question rather than a missing writer.

## 12. Third pass — the composer, the storage proof, and one clean result

### 12.1 The create control: a lead that was two defects

§11.3 recorded the hidden create control as a lead and hedged that an empty
candidate "could account for it". Both halves of that were wrong, and the way
they were wrong is the useful part: a grep for the control's class found no
rule that set `display`, and **"no rule names it" was allowed to stand in for
"no rule matches it"**.

Asking the browser instead settles it in one step. CDP
`CSS.getMatchedStylesForNode` returns the cascade Chrome actually computed:

```
display:inline-flex        {.main-top-create-btn}
display:none !important    {.main-shell-root [aria-label="Create on Main"]}   @media -
```

**Defect one — the control was unreachable.** That rule is `main.css:24408`. It
selects by **ARIA label**, which is why no search for the class ever found it,
and it carries no media query, so it applied at every width on every section.
It was added on 2026-08-24 (`dabb08a5`, "rora main realignment v1") with the
comment "The old Main-native post composer is retired", and it was never removed
when `8607bc3c` mounted the new composer on 2026-09-23 — this phase's own
commit, titled "so the one thing you could not do on Main is post". **Three**
controls carry that aria-label (the top chrome, the Overview tablet actions pill
and the Verse preview pill), so one selector closed every door to the composer.
That is D-8, reopened by a stale line, and D-8 was reported as decided.

**Defect two — the toggle was decorative.** With the control clickable, the
composer opened, "Mark as sensitive" switched on and reported `aria-checked=true`
— and published a post with **no** sensitivity mark, which the 16-year-old could
then read. `useContentCreate.createContent` destructures its argument and never
named `contentWarning`, so the overlay passed it and the hook dropped it; nothing
appended it to the FormData. A destructure that omits a key fails silently.

The API contract tests could not have caught this: they post `contentWarning`
to the endpoint directly, and the endpoint was always right. Only clicking
Publish in a browser shows it. Both fixes are one line each.

**Realistic fixtures, because the hedge deserved testing.**
`backend-logic/scripts/seedJourneyFixtures.mjs` builds three accounts through
the application's own `identityModel.saveUser` — sealed email and birthday, no
plaintext — with profiles, a two-way social graph and four posts by a third
person, so Main renders with content rather than degraded. The teen's birthday
is computed from the run date, so the fixture does not quietly age its
16-year-old out of the boundary it exists to test. With all of that in place the
control was still `display: none`: the empty database was never the cause.

Two environment truths surfaced on the way, both worth keeping:

- **The proof backend was running `RORA_PROTECTED_FIELDS=off` while the accounts
  were sealed.** Login by email answered `account_not_found` while the stored
  blind index matched the computed candidate exactly, because `findUserByAddress`
  skips the index in `off` mode and falls back to `ilike` on a column that is
  NULL under sealing. Production is sealed; the journey now runs sealed.
- **`127.0.0.1` and `localhost` are different sites.** Serving the page from one
  and the API from the other makes the CSRF cookie third-party, so login answers
  `403 csrf_invalid` while curl against the same backend answers 200.

The journey is **12/12** and now clicks: Create → compose → Next → Mark as
sensitive → **Publish** (the footer control — `getByRole("button", {name:
/^publish$/i})` matches the step indicator's PUBLISH **tab** first, and clicking
the tab you are already on is a silent no-op). It then proves the adult reads it
back flagged with its body, the 16-year-old is answered **404 with nothing about
the post in the payload**, and ordinary content still reaches that same teen.

Evidence beside this report:
`mobile-construction-phase-07-5-evidence/composer-01-create-control-visible.png`
(the Create control in the top chrome, 96×44 and hit-testing to itself) and
`composer-02-sensitivity-on.png` (the publish step with the Sensitivity block
and "Mark as sensitive" switched on), plus `browser-journey.json`.

Server errors are asserted **by URL** rather than filtered by console text: a
console line says "status of 503" and nothing about which path, so dropping 503s
by message is filtering blind. The only 5xx here is
`/media/delivery-status/:ticket` answering `media_cutover_pending`, because
`assertMediaRuntimeReady` requires Cloudflare credentials this environment
deliberately does not have. A 5xx anywhere else fails the check and names it.

### 12.2 The storage proof: bytes, not just rows

storage-api now serves the candidate, and the cause was never a `search_path`
setting. storage-api applies its own `DB_SEARCH_PATH` with
`set_config(..., true)` — **transaction-local** — and only when it believes it
is talking to an external pooler, so every query it runs outside a transaction
saw the default path and answered `relation "buckets" does not exist` while the
same role read `buckets` fine from psql. The fix is to put the search path where
the service cannot miss it: a libpq `options` parameter in the connection string
(`?options=-csearch_path%3Dstorage%2Cpublic`), which the server applies at
connection time to every statement. The ACL-less restore also left
`supabase_storage_admin` without ownership of the `storage` tables, and RLS on
`storage.migrations` then refused its own bootstrap insert; both are repaired in
`proof-environment-fixture.sql`.

Upload → download → **remove** is verified against the candidate, and
`accountLifecycleWorker.pgproof.mjs` now passes **14/14**, which is the check
that matters: it proves object bytes leave the store during a real purge, driven
by the worker rather than by the proof. Database deletion passing was never
evidence of file deletion, and it is no longer being asked to be.

### 12.3 One result, from a clean setup

The summary carried two numbers for the deletion worker — 9/9, then 8/9 after a
rebuild — and could not say which was the delivered state.
`backend-logic/scripts/verifyPhase75Clean.mjs` answers that by tearing the
environment down, building it from the recovery point and running every proof
against that one candidate in a fixed order. **Whatever it prints is the
result.** It now writes each step's whole output to a log directory, because
twice a failure cost a full rebuild just to read the message the runner had
discarded in favour of a regex match.

Three things were wrong, and none of them were in the product:

1. **The deletion worker's wait was shorter than the product's own CDN drain.**
   `finish_media_invalidation_v1` reaches `processed_generation >= g` in two
   passes deliberately: the first records `first_pass_at` and pushes
   `next_attempt_at` 60 seconds out, and only the second advances the
   generation. If a generation arrives after `claim_generation` is fixed, that
   is two full cycles. Measured on the candidate, it converged at **70 seconds
   over three purge calls**. The deadline was 90 seconds, so the proof was
   racing the drain and losing, and reporting it as "the purge never completed".
   The drain is the thing under test; the deadline is not. Now 300 seconds.
   The failure message was also the *success* sentence — `assert.ok`'s message
   reads "the purge completed and wrote its erasure record" on failure — and now
   reports the request status and where the drain had got to.
2. **`postgres` had USAGE but not CREATE on schema `public`.** The proof's last
   regression check installs a deliberately older `guard_blocked_contact_v1` to
   show the detachment rule is what keeps a purge alive, and
   `CREATE OR REPLACE FUNCTION` needs CREATE on the schema.
3. **CREATE was still not enough**: replacing an existing function is an
   *ownership* check. The functions are owned by `supabase_admin` and are
   SECURITY DEFINER, which is how production has them — more faithful than the
   helper this proof was written for, where the database is OWNER postgres.
   Ownership is therefore **not** reassigned: changing the owner of a SECURITY
   DEFINER function changes the identity it executes as, and the proof would
   start testing something production does not do. `GRANT supabase_admin TO
   postgres` passes the ownership check and leaves every definer identity alone.

All three are environment repairs in `proof-environment-fixture.sql` and the
runner, and none of them touch `service_role` — the identity the backend
actually uses through PostgREST — so nothing here can make a proof pass by
widening the permissions the code under test runs with.

**THE DELIVERED RESULT.** One run, one candidate built from nothing, every proof
against it in a fixed order:

| Step | Result |
| --- | --- |
| candidate built from the recovery point | 240 base tables |
| legal catalog, sealed phase, proof-environment fixture | applied, in that order |
| PostgREST, storage-api and the edge proxy | up |
| deletion manifest census | **6/6** live checks |
| child-safety escalation | **15** checks |
| combined deletion candidate | **14** checks |
| publication gate (trigger) | **9** checks |
| `seed_asset` reports | **5** checks |
| lifecycle worker — object bytes removed | **14** checks |
| deletion worker (JavaScript, end to end) | **9/9** |
| | **12/12 clean-room steps** |

The browser journey was then run against **that same candidate**, so the two
results describe one environment rather than two: **12/12 journey checks**,
including the composer click-through in §12.1. There is no second number.

One caveat, recorded rather than worked around: `accountLifecycleWorker.pgproof.mjs`
is **single-use per database**. It uses fixed ids (9100001/9100002) and a fixed
operator username, and `session` rows carry the user id in JSON with no foreign
key to `rora`, so they survive the account delete and the next attempt counts
them. The clean-room run builds a fresh database every time and never meets
this; anyone re-running the proof by hand on a used candidate will.

### 12.4 The handed-over Android artifact

The bundle in §11.3 was built before the two composer fixes, so it is not the
artifact this phase hands over. Rebuilt from a clean tree:

| | |
| --- | --- |
| artifact | `app-release.aab` |
| sha256 | `f6200749a4d4044dd1216a8d68d22ec5cb42c5dd5a7078f95ef63e1fef7e873e` |
| bytes | 21,634,100 |
| built from commit | `9d93a17dc60a43e5a799f5882749da4b29f7c5fd` (working tree clean) |
| fixes commit, an ancestor | `aad5576f0525cc4559a83387e42dcf92143b9cfd` |
| profile | trial, `com.rorasocial.trial`, placeholder origins, provisional identity |
| signing | `unsigned-upload-bundle` |
| web assets | 158 packaged, 0 missing, 0 changed against `dist-mobile` |
| native libraries | 4, every segment `0x4000` aligned |
| private-data-plane findings | 0 |
| issues | 0 |

**A string check would not have caught the bug it is supposed to catch.** The
superseded receipt recorded `containsPhase75Control: ["Mark as sensitive", …]`
and every one of those strings was true of a bundle whose composer could not be
opened and whose toggle sent nothing. Neither defect changes a user-visible
string. So `scripts/mobile/assertPhase75Fixes.mjs` asserts the two things that
actually differ, against the packaged bytes rather than the source:

- **present** — `append("contentWarning", …)` in the packaged JS. Absent before
  the fix, so the check fails on the old bundle.
- **absent** — any rule matching `[aria-label="Create on Main"] { display: none }`
  in the packaged stylesheets. Present before the fix, so the check fails on the
  old bundle.
- **present** — `.main-top-create-btn { display: inline-flex }`, so a build that
  removed the hiding rule *and* the control's own display cannot pass quietly.

**6/6.** Both discriminating checks were verified to flip rather than assumed
to: the append pattern does not match the pre-fix source and does match the
post-fix source, and the hide pattern fires when the rule is injected into the
packaged stylesheet in minified form and does not fire on the stylesheet as
shipped.

One trap recorded in the script, because it produces a confusing false alarm:
**run the hide check against the artifact, not the source.** `main.css` still
quotes the deleted rule inside the comment that records why it went, so the
pattern matches the source file. CSS comments do not survive the build — the
packaged stylesheet contains none at all — so against packaged bytes a match
means the rule is really there.

Unchanged from §11.3 and still true: nothing was installed or run on a device,
and signing, upload and store review remain Phase 8.
