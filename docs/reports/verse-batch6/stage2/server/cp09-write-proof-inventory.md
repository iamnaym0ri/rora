# CP-09 write-proof inventory: every SOURCE-WORKS row (26 Oct 2026; corrected turn 12, updated turn 14)

This is acceptance check 2 (brief CP-09, coordinator note on #821): every register row marked **SW** (SOURCE-WORKS), with the proof that covers its server half.

- **Register:** `command-panel-register.md` on `android/verse-b6-s2` @ `4c74528c`. It has **37 SW rows: 20 write a value, 17 read or navigate**.
- **Proof levels** (directive: mark each link):
  - **I-PG route:** the route's own handler and the real models on a disposable `postgres:17`;
  - **I-PG service:** the real service function on a disposable database;
  - **I-PG function:** the database function itself on an embedded cluster;
  - **I:** real handlers over in-memory tables;
  - **C:** source.
- Every proof below ran this turn on the tree of this commit, unless marked "carried".

**None of this is P2 or installed evidence.** The phone half of each row (reachability, Back, the receipt on a device) stays with android and the iMac.

## Writes (20)

| Register ID | Control | Server write proven (write → fresh read) | Proof (kind · test · since) |
|---|---|---|---|
| LG-ALL-members-10 | Report member | a member files a report: the row reads back open with reporter, target, reason and details; the same report again is the open duplicate, one row | **I-PG route** · panel-writes **F1–F2** · new; I · governance R1 · `ee289ddc` |
| LG-ALL-AUD-04 | Leave this Verse | owner refused with no write; membership inactive; persona dormant with `purge_after` = +30 days; rejoin returns the same persona | I-PG route · panel-writes L1–L7 · `eeab1752` |
| LG-ALL-members-03 | Roles editor: create / label / capabilities / save | save reads back; other governance keys kept; GET re-reads it | I-PG route · panel-writes R1–R6 · `eeab1752`; I-PG function · role identity 15/15 (migration #2) |
| LG-ALL-members-05 | Delete a role | unconfirmed removal refused with nothing written; confirmed removal clears holders in place; without #2, refused before any write | the same, plus I · governance (fallback refusal) · `fb33769f` |
| LG-ALL-members-06 | Timeout / End timeout / Kick / Ban / Unban | timeout, peer refusal, kick, departed-kick refusal (**M1–M4**); **end timeout, ban with owner note, unban** read back on the membership (**M5–M7**) | I-PG route-function (`moderateChannelHubMember`) · panel-writes M1–M4 `ce9961cd`, **M5–M7 new** |
| LG-ALL-members-11 | "+ Invite" / invite form | mint stores hash and tail only; the list carries no token; member refused; revoke idempotent; cross-Verse 404 | I-PG route · panel-writes I1–I5 · `ce9961cd`; I-PG function · inviteTokens 7/7 |
| LG-C-recipe-04 | Invites (Members) | the same | the same |
| LG-C-mod-03 | Report decisions | a review-only custom role refused with no write; decision reads back; the same decision is `replayed` with nothing written; no reopening. **Remove a reported resource, then restore it**, each read back on the resource | I-PG route · panel-writes D1–D5 · `ee289ddc`; **I-PG service · resource P10 · new** |
| LG-ALL-res-09 | Report a resource | the report row and its `created` action (with the resource snapshot) read back; the same report again is the duplicate | **I-PG service · resource P9 · new** |
| LG-ALL-SVC-01 | Add-ons attach / pause / resume / detach | attach and detach effects and the refusals (VSB02/03); **a successful pause then resume, each read back from `verse_service_bindings` with one audit row each** (turn 12; until then the only pause calls were refusals: iMac SR-C8F-01) | **I-PG function** (the lifecycle function called directly, not the route) · serviceBindingOutletPgProof **17/17** |
| LG-ALL-res-03 | Create link / text | create, then a fresh read and the member's list; custom-role create/edit; refusals write nothing | I-PG service · resource P7 · `ce9961cd` |
| LG-ALL-res-06 | Archive | **archive reads back `archived` and leaves the member's list; a member is refused with no write** | **I-PG service · resource P8 · new** |
| LG-ALL-SETUP-01 | Checklist + Open (owner) | **a declared task completes (row reads back); a repeat is one row; an undeclared task and a member are refused with no write** | **I-PG route · panel-writes S1–S3 · new** |
| LG-ALL-SETUP-03 | Setup › Pins, Invites | **an owner note pin reads back through the shared chat authority; a moderator and an empty pin are refused with no write; unpin is gone on a fresh read.** Invites as above | **I-PG route · panel-writes P1–P3 · new**; I1–I5 |
| LG-C-recipe-01 | Rooms and channels: create / edit / archive / permissions | **room create and rename; channel create (stamped owner-created on the active instance); policy change, with an unknown value refused by field; moderator refused with no write; channel archive kept as history; archiving the only public room refused, then a real room archive** | **I-PG route · panel-writes C1–C7 · new** |
| LG-R-recipe-01 | Publish a new work (Reader) | **creation on a database (turn 13):** the real writer (`sharedModels.createVersePost`) with the real B5 operation identity (`requestOperation`) inserts the row, and the live trigger writes its receipt; both read back. A lost-answer resend returns the original (one row, one receipt); the same key with a different body is `409 idempotency_conflict`; an unkeyed create goes through the live `create_verse_post` | **I-PG service** · verseB6S2WorkCreatePgProof **W1–W3, W5** (postgres:17, live shapes, live functions md5-checked). The route layer (authority, publication screening) is **I** · verseB6ReaderCreateReplay. The two-connection race on the live trigger: verseB6Sr6Boundaries (I-PG) |
| LG-S-recipe-01 | Add a new work (Showcase) | **creation on a database (turn 13):** the same writer; the row (recipe, title, series) and its receipt read back | **I-PG service** · verseB6S2WorkCreatePgProof **W4**. The route layer (authority, screening, the image binding) is **I** · verseB6ShowcaseOwnerDecisions SC-OP |
| LG-ALL-design-02 | Verse search image | **Both halves, on one database (turn 14).** **Upload:** the real handler stages the bytes (real reserve/finish/alias functions, storage double) and opens ONE `verse_visual` admission whose object and target name the upload, plus one job; the live config is unchanged. A lost-answer resend is the same stage and admission, with no second storage write. Refusals (non-owner, slot, no file, the route's type filter, mislabelled bytes, `refuse_new`) write nothing. **Screen and release:** the worker's real claim → automated decision → release: canonical Verse not installed by the database, stage published, one outbox row. **Deliver:** the real drainer → a Config Core revision whose config and projection carry it; the owner's GET shows it live (approved media path). A refusal keeps the live image; a superseded upload never goes live. **Release half** as before (V1–V3) | **I-PG route** · verseB6S2DesignVisualUploadPgProof **U1–U9 30/30** (new; embedded Postgres + Config Core; worker result supplied, no classifier) and verseB6S2AdminConfigRoutePgProof **V1–V3**. **It exposed a defect, fixed in `74f50e47`:** the GET answered the storage origin. *Corrected (SR-C8F-01): C6-S2-POS proves hero/background positions through a mocked bridge, not the search slot; that credit is removed* |
| LG-ALL-design-05 | Legacy "Customize design" | **the route on the lane production takes** (`authorityAwareWriters` on, per live `/health`): the owner's `designProfile` save → a new Config Core revision whose config (`builderSurface.designProfile`) and projection (theme accent) read back; the frozen `builder_config` column isn't written; one `owner.config.patched` row; a non-owner is refused with no write | **I-PG route** · verseB6S2AdminConfigRoutePgProof **D1, D4** (new) on embedded Postgres with the repository's Config Core chain; the Verse made canonical by the production cutover (`canonicalizeVerse`). Lower layer: variantLayerConfigCorePgProof 134/134 |
| LG-ALL-design-06 | Reset design | the command's exact body (`designProfile: {}`) → the next revision with an empty profile; the projection's accent back to the recipe default; the same reset again with its idempotency key makes no new revision | **I-PG route** · verseB6S2AdminConfigRoutePgProof **D2–D3** (new) |

## Reads and navigation (17): no write to prove

| Register ID | Control | Server half | Proof |
|---|---|---|---|
| LG-ALL-TIER-01 | Actor and tier | one authority for panel and server | I · verseAuthorityParity 7/7 (61,440 paired assertions), verseAuthorityMatrix 6/6 |
| LG-C-mod-02 | Reports queue | review gate, target summaries, paging, 503 not empty | I · governance REPORTS + R1; I-PG D1 |
| LG-C-mod-04 | Restricted channels | read list (`GET …/channels/restricted`, owner only; `available:false` when the policy vocabulary is unreadable) | C (read only) |
| LG-ALL-AUD-06, LG-ALL-members-01, -02 | People, roster, member detail | roster projection, restriction for operators only, notes never shown | I · governance (members.list.operator) |
| LG-ALL-AUD-01 | Your Verse profile | a read-only card in the panel (Hub profile edits: I-PG function · channelHubProfilePgProof 18/18, rerun) | C |
| LG-ALL-AUD-02 | Your access | authority projection | I · parity |
| LG-ALL-res-02 | Detail, Open file | byte gate and visibility | I-PG service · resource P3; I (turn 1) |
| LG-R-res-11 | Reader "Add a reference" | navigates to res-03's create | covered by res-03 |
| LG-ALL-design-04 | Open Design Studio | navigation; Studio eligibility and bindings | I-PG function · designStudioBindingLifecycle 10/10, designStudioR4 8/8 (rerun) |
| LG-ALL-HOME-02, LG-R-HAND-01 | Quick Access, runtime hand-offs | navigation | C |
| LG-ALL-DIAG-01, LG-ALL-HOME-01, LG-ALL-INS-01, LG-R/C-ANA-01 | Diagnostics, gauges, Insights, Analytics | health summary, recipe-applicable metrics, **analytics gate (this turn)** | I · resources-and-health suite, governance CP04-AUTH-ANALYTICS-01 |

## Not database-proven (named, with the reason)

1. ~~**LG-ALL-design-02, the upload/admission half.**~~ **Closed in turn 14** (U1–U9 above). What's still not covered: the multipart parse itself (the route's real fileFilter runs, but busboy doesn't), the real storage service (a double), the classifier (its result is supplied), and a legacy (non-canonical) Verse, where the release function installs `builder_config` itself.
2. **LG-R-recipe-01 / LG-S-recipe-01: creation.** *Closed at the service level in turn 13:* the real writer and operation identity on postgres:17 (W1–W5). **Still not run on a database:** the route layer in front of it (authority, publication screening, the Showcase image binding); it is proven in memory (I).
3. **LG-ALL-SVC-01:** proven at the function level (the route in front of it is not run on a database).

**Turn 15 (iMac #851):** LG-C-mod-03's decisions now commit with their history in one transaction (migration #4, not applied). D1–D10 rerun through the function (62/62); the iMac's two failure interleavings proven on two connections (`verseB6S2ReportDecisionPgProof` 11/11; 3/11 on the pre-fix code).

**Also on a database (turn 14), outside the SW list:** LG-R-recipe-03, the Reader curator write. `PATCH …/reader/curator/me` and `PUT …/reader/curator/favourites` run through their real route handlers on postgres:17 (verseB6S2ReaderCuratorPgProof **6/6**, `8e0e1693`):
- the owner's save reads back, and the notes are kept;
- a member is refused with no write;
- an over-long bio or an unsafe link is refused with no write;
- favourites save; an archived work (409) or four works (400) are refused with no write;
- after archiving, the answer drops the stale favourite while the stored list is kept (S2-R-FAV).

*Corrected in turn 12 (iMac SR-C8F-01). The turn-10 inventory credited the work mutation proofs to creation, the outlet proof to a pause/resume it only refused, and the position proof to the search image. The legacy Customize/Reset route gap from turn 10 is now closed (D1–D4).*

**Field-level assertions completed (SR-C8F-01 note):** M5 checks `muted_at` too; C2 checks the kept topic; F1 checks details, reporter and target; P1 checks the pin body and Verse.

## Harness notes (proof code only)

- **`tests/helpers/pgRestSubset.mjs` gained `like` (turn 12, for the media guard's released-admission read) and `upsert`:** `ON CONFLICT (onConflict)`, merging the other sent columns, or `DO NOTHING` with `ignoreDuplicates`. Without `onConflict` it refuses rather than guess. Before this, an upsert in a proof threw.
- **Table shapes:** rooms, channels, pins and setup tasks are built from the models' own column lists, not the live catalog. The report tables are the live shape plus the repository's migrations. The panel proof's `verse_recipe_instances` gained the instance columns the channel-origin stamp reads; without them the stamp failed quietly (it is caught and logged), and C3 now asserts it.
- **Not exercised:** the channel archive's resource-link cleanup (its table isn't in this proof; the failure is caught and logged by design).
- **Turn 14:** an array written into a json/jsonb column is sent as JSON, as PostgREST does. `media_admissions.objects` exposed it: pg sent a Postgres array literal. Every other proof using the helper reruns unchanged.

Evidence: `stage2/evidence/s2-cp09-panel-writes-pgproof.txt` (turn 12 section, 62/62), `stage2/evidence/s2-cp03-resource-integrity-pgproof.txt` (turn 10 section, 53/53; rerun turn 12, 53/53) and `stage2/evidence/s2-r2-turn12-tests.txt` (admin-config route 13/13, outlet 17/17).
