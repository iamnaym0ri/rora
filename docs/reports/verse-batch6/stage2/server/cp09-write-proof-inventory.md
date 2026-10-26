# CP-09 write-proof inventory: every SOURCE-WORKS row (26 Oct 2026)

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
| LG-ALL-SVC-01 | Add-ons attach / pause / resume / detach | the binding lifecycle on the real tables | I-PG service · serviceBindingOutletPgProof 16/16 · carried, rerun |
| LG-ALL-res-03 | Create link / text | create, then a fresh read and the member's list; custom-role create/edit; refusals write nothing | I-PG service · resource P7 · `ce9961cd` |
| LG-ALL-res-06 | Archive | **archive reads back `archived` and leaves the member's list; a member is refused with no write** | **I-PG service · resource P8 · new** |
| LG-ALL-SETUP-01 | Checklist + Open (owner) | **a declared task completes (row reads back); a repeat is one row; an undeclared task and a member are refused with no write** | **I-PG route · panel-writes S1–S3 · new** |
| LG-ALL-SETUP-03 | Setup › Pins, Invites | **an owner note pin reads back through the shared chat authority; a moderator and an empty pin are refused with no write; unpin is gone on a fresh read.** Invites as above | **I-PG route · panel-writes P1–P3 · new**; I1–I5 |
| LG-C-recipe-01 | Rooms and channels: create / edit / archive / permissions | **room create and rename; channel create (stamped owner-created on the active instance); policy change, with an unknown value refused by field; moderator refused with no write; channel archive kept as history; archiving the only public room refused, then a real room archive** | **I-PG route · panel-writes C1–C7 · new** |
| LG-R-recipe-01 | Publish a new work (Reader) | `mutate_reader_work_v1`: authority, CAS, idempotent replay | I-PG function · readerWorkMutationPgProof 13/13 · carried, rerun |
| LG-S-recipe-01 | Add a new work (Showcase) | `mutate_showcase_work_v1`: authority, CAS, replay, featured invariant under concurrency | I-PG function · showcaseWorkMutationPgProof 26/26 · carried, rerun |
| LG-ALL-design-02 | Verse search image | position-only save (C6-S2-POS) | I · verseB6S2CommandPanelSettings (set 1, `4cc22448`). **Upload not database-proven** (below) |
| LG-ALL-design-05 | Legacy "Customize design" | the Config Core mutation write (CAS, idempotency, revision, rollback) | I-PG function · variantLayerConfigCorePgProof 134/134 · carried, rerun. **The `PATCH /admin/config` designProfile route is not database-proven** (below) |
| LG-ALL-design-06 | Reset design | the same | the same |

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

1. **LG-ALL-design-02 (Verse search image upload).** `POST /verses/:id/design/visuals` writes storage and opens a media admission. A route-level proof needs the storage double and the real admission chain together (the chain is proven for Hub attachments in `channelHubMultiAttachmentPgProof`). The position-only save is proven (I). **Gap:** upload → admission → fresh read of the visual.
2. **LG-ALL-design-05/06 (legacy Customize / Reset).**
   - **Proven:** the write is the Config Core mutation (database-proven, 134/134).
   - **Not proven:** the route that builds it (`updateVerseAdminConfig`). It compiles the projection and reads the variant-layer authority, which is outside `pgRestSubset`.
   - **Gap:** `designProfile: {}` through the route → fresh read of `builder_config` and `compiled_payload`.
3. **Function-level only:** the Reader and Showcase work proofs run the database functions, not the routes in front of them. The routes' own handling is covered by the Stage 1 route tests (carried).

## Harness notes (proof code only)

- **`tests/helpers/pgRestSubset.mjs` gained `upsert`:** `ON CONFLICT (onConflict)`, merging the other sent columns, or `DO NOTHING` with `ignoreDuplicates`. Without `onConflict` it refuses rather than guess. Before this, an upsert in a proof threw.
- **Table shapes:** rooms, channels, pins and setup tasks are built from the models' own column lists, not the live catalog. The report tables are the live shape plus the repository's migrations. The panel proof's `verse_recipe_instances` gained the instance columns the channel-origin stamp reads; without them the stamp failed quietly (it is caught and logged), and C3 now asserts it.
- **Not exercised:** the channel archive's resource-link cleanup (its table isn't in this proof; the failure is caught and logged by design).

Evidence: `stage2/evidence/s2-cp09-panel-writes-pgproof.txt` (turn 10 section, 58/58) and `stage2/evidence/s2-cp03-resource-integrity-pgproof.txt` (turn 10 section, 53/53).
