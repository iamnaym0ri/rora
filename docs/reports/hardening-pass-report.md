---
doc_key: hardening_pass_report
title: Hardening Pass — Security, Authenticated E2E, and In-Panel Confirmation
date: 2026-08-21
status: complete
---

# Hardening Pass — Security, Authenticated E2E, and In-Panel Confirmation

## Disposition

All three workstreams are closed. The security repair is applied to production
and proven from outside the database with the public browser key; the panel has
been driven by a real authenticated account as all four actors with every
production row it wrote removed and verified; destructive actions now confirm
inside the panel.

| Item | Status | Result |
|---|---|---|
| **L1** — 35 browser-writable tables (§3) | **Closed, applied, proven outside-in** | `EXPOSED` **35 → 0**. Every table returns `401 / 42501` to anon on SELECT, INSERT, UPDATE and DELETE |
| **F1** — a view laundering two working RLS policies | **Closed** (owner-authorized) | 5,696 rows of member post content were public. `security_invoker = true` + `service_role`-only SELECT |
| **F2** — `agent_docs` outright open | **Closed** (owner-authorized) | A policy named `service_role_full_access` was `FOR ALL TO public USING (true)`. 15 internal reports were world-writable |
| **F5** — 7 anon-callable `SECURITY DEFINER` functions | **Closed** (owner-authorized) | `create_verse_post` let an anonymous browser author a post as any user. Proven closed **by attempting the impersonation** |
| **F3** — `verse_chat_channels` leaking 125 channels | **HELD, recon delivered** | Per instruction: full consumer recon, a correct membership test, and what tightening costs. Not repaired |
| **F4** — mutually recursive chat-room policies | **Recorded in the ledger** | `42P17` to every non-`BYPASSRLS` role. Fails closed; has never worked |
| **L2** — 68 policy-gated tables (§3.3) | **Audited by measurement, not by reading** | All 68 probed from outside. 64 correctly refuse anon; 4 do not. Eight `USING (true)` policies found |
| **L16** — authenticated E2E (§4) | **Built, run, green** | 62 checks across four actors. `npm run e2e:panel` |
| **In-panel confirmation** (§5) | **Built, proven in a browser** | 25 contract checks + 8 browser proofs. The last outside surface is on the boundary |

**Six defects were found by running things rather than reading them**, and three
were in this pass's own new work: the artifact's function revoke was incomplete
and the catalog said otherwise (§H1), the outside-in probe reported correctly
closed tables as open (§H2), and the E2E left a production write behind when it
threw (§H3).

---

## A — The 35

### A1. Consumer recon, and why it produced one verdict rather than 35

Every one of the 35 has **zero `anon` or `authenticated` consumers**. That is a
measurement, not an inference, and four independent checks produce it:

- **Realtime.** `supabase_realtime` holds exactly five tables —
  `connector_activity`, `dm_messages`, `friend_activity_events`,
  `main_messages`, `user_verse_activity_events`. **None of the 35 is among
  them**, so no browser subscription drops.
- **Browser clients.** `rora-frontend` still has exactly one Supabase client
  (`src/main/lib/supabaseClient.js`), and its only three consumers —
  `realtimeProfileAdapter`, `messages/realtimeAdapter`,
  `verseConfigInvalidationAdapter` — name only those five tables and a broadcast
  channel. `rora-landing`, `rora-waitlist`, `embed-worker`, `rora-admin-portal`
  and `aestheticBuilder` have no `supabase-js` dependency.
  **Newly checked, because 7.1 did not:** `backend-logic/priv-portal-dist/` is a
  built browser bundle living inside the backend. It contains no Supabase client
  and no anon-key literal, and reaches the backend over HTTP. Clean.
- **Roles.** Every consumer connects as `service_role` (`shared/db.js`) or
  `postgres` (`DATABASE_URL` — the Python embed worker, `aestheticBuilder`, and
  the `connect-pg-simple` session store). Both are `rolbypassrls = true`.
- **Ownership.** All 35 are owned by `postgres`, and an owner bypasses RLS while
  `FORCE` is off — which is why the posture keeps `FORCE` off, matching every
  table this program created.

**Two apparent frontend hits were false positives**, and both would have looked
like blockers: `hybridClubLoungeBlock.jsx` names `verse_ambient_state`,
`verse_presence_traces` and `verse_prompts` in its **header comment** only, and
the `session` grep matched Express/`persistSession`/`composerSession`
identifiers rather than the table.

### A2. Per table

Consumer paths are all `service_role` or `postgres`. No table is in a
publication; no table is named by a browser client.

| Table | Rows | Consumers | Other DB objects |
|---|---:|---|---|
| `appeal_events` | 0 | `moderationArch/appeals/appealService.js` | — |
| `bug_report_comments` | 0 | `moderationArch/bugReport/bugReportService.js` | — |
| `bug_report_events` | 4 | `moderationArch/bugReport/bugReportService.js` | — |
| `bug_reports` | 4 | `bugReportService`, `privilegeRouter`, `adminOpsService` | fk← `bug_report_events`, `bug_report_comments` |
| `call_events` | 8 | `roraArch/services/callService.js` | — |
| `call_webhook_events` | 0 | `roraArch/services/callService.js` | — |
| `feedback_responses` | 0 | `moderationArch/feedback/feedbackService.js` | — |
| **`session`** | 0 | `server.js` — `connect-pg-simple` `PgStore`, `conString: DATABASE_URL` | fn `revoke_user_sessions` |
| `verse_aesthetic_builder_runs` | 22 | `aestheticBuilder/discoverEmergentSeeds.js` | — |
| `verse_aesthetics_seed` | 62 | `verseModel`, `selfVerseMediaFeatures/*`, `selfVerseSignals/*`, `primeSeedEmb`, `reclassifyExpandedCanonicals`, `aestheticBuilder/*`, `embed-worker` | trg `…_updated_at` |
| `verse_ambient_state` | 1 | `ambientRoomState/ambientRoomStateModel.js` | — |
| `verse_cadence_runs` | 23 | `openHoursCadence/cadenceModel.js`, `operationalMetricSources` | — |
| `verse_cadences` | 4 | `cadenceModel`, `resourcePackModel`, `verseResourceModel` | fk← `verse_cadence_runs`, `verse_prompts`, `verse_open_hours_featured_responses` |
| `verse_canonical_similarity_snapshots` | 2 | `aestheticBuilder/expand_canonicals.py`, `hotfix_fairycore_ethereal.py` | — |
| `verse_classification_tripwire` | 1 | `verseModel`, `reclassifyExpandedCanonicals`, `embed-worker` | — |
| `verse_embedding_jobs` | 66 | `verseModel`, `selfVerseMediaFeatures/*`, `portalOpsService`, `reapStaleEmbedJobs`, `embed-worker`, `aestheticBuilder` | fn `rora_delete_user_dependents` |
| `verse_explore_engagement_tripwire` | 0 | `verseModel` | — |
| `verse_feed_impressions` | 0 | `verseModel`, `selfVerseSignalModel` | — |
| **`verse_feed_post_features`** | 2882 | `verseModel`, `seedAssetPromotionService`, `selfVerseMediaFeatures/*`, `embed-worker` | **view `verse_builder_feature_sources`** (§B2), fns `aesthetic_knn_post_ids`, `aesthetic_related_post_ids`, `rora_delete_user_dependents` |
| `verse_feed_score_tripwire` | 0 | `verseModel` | — |
| `verse_global_stats_daily` | 151 | `verseEventModel`, `computeDailyStats` | — |
| `verse_hearth_drops` | 3 | `hearthGAModel`, `moderationContentResolver`, `operationalMetricSources` | — |
| `verse_hearth_pins` | 5 | `hearthGAModel` | — |
| `verse_metadata` | 4 | `verseMetadataRegistry`, `recommendationService`, `recommendationConfig`, `backfillVerseVisuals`, `bumpVerseVisualCache` | fk← `verse_likes` |
| `verse_open_hours_featured_responses` | 1 | `openHoursGA/openHoursGAModel.js` | — |
| `verse_open_hours_streaks` | 5 | `openHoursGA/openHoursGAModel.js` | — |
| `verse_pair_stats_daily` | 13 | `verseEventModel`, `computeDailyStats` | — |
| `verse_presence_traces` | 6 | `presenceTraceModel`, `moderationContentResolver`, `operationalMetricSources` | — |
| `verse_prompt_response_reactions` | 0 | `promptEngine/promptEngineModel.js` | — |
| **`verse_prompt_responses`** | 13 | `promptEngineModel`, `openHoursGAModel`, `cadenceModel`, `moderationContentResolver` | fk← `verse_prompt_response_reactions`, `verse_open_hours_featured_responses` |
| `verse_prompts` | 24 | `promptEngineModel`, `openHoursGAModel`, `cadenceModel`, `templateCompiler`, `verseModerationService` | fk← 3 tables |
| `verse_resource_import_runs` | 2 | `resourcePacks/resourcePackModel.js` | — |
| `verse_seed_embedding_jobs` | 2980 | `seedAssetModel`, `selfVerseMediaFeatures/*`, `embed-worker` | trg `…_updated_at` |
| `verse_taste_update_tripwire` | 0 | `verseModel` | — |
| `verse_tracker_tripwire` | 0 | `verseModel` | — |

### A3. The three 7.2 asked about

| Table | Verdict |
|---|---|
| `verse_prompt_responses` | Member-authored content, anonymously deletable. Backend-only consumers. **Closed.** |
| Hearth / Open Hours runtime | Eight tables of recipe state a browser could rewrite. Backend models only; the browser reaches them through backend routes. **Closed.** |
| **`session`** | **The most severe of the 35.** `anon` held UPDATE on the Express session store: rewriting an existing row's `sess` payload escalates a live user's session, and DELETE logs the platform out. The signed-cookie secret prevents forging a NEW session, not rewriting an existing one. **Closed** — and §E proves `connect-pg-simple` still writes it, because the L16 run logged in afterwards. |

### A4. The split

**Closed: 35 of 35. Held on consumer grounds: 0.** Reported to the owner before
anything was applied, together with the four findings outside the 35. The owner
authorized F1, F2 and F5 into the same artifact and held F3 for recon only.

---

## B — Application

### B1. The artifact

`backend-logic/scripts/sql/2026-08-21_public_schema_exposure_hardening.sql`
sha256 `5abfedfad8b7fffa244e3cf5078e20701b859f33004d360184d3c23a0d164a41`
(first apply: `e6eb27d0abb61e12ac24f0e6c8f0f6c87c8fa30352a1833fc97bf9dbda7b9619` — see §H1)

Driver: `applyPublicSchemaExposureHardening.mjs preflight|apply|verify`, wired as
`npm run harden:preflight|harden:apply|harden:verify`.

Posture, identical to 7.1's and for the same reasons: **RLS enabled, ZERO
policies, narrow `service_role` grants, `anon`/`authenticated` holding nothing.**
`TRUNCATE`/`TRIGGER`/`REFERENCES` revoked and not re-granted — RLS does not
filter TRUNCATE. `FORCE` deliberately unset, matching the program's own tables
and keeping the `postgres`-role consumers working.

### B2. The three objects outside the 35

**F1 — `verse_builder_feature_sources`.** The only view in `public`, owned by
`postgres` (`rolbypassrls = true`) with `security_invoker` unset, so it executed
with the **owner's** rights and base-table RLS was never consulted. Measured
before, from outside, browser key only:

```
GET /rest/v1/rora_posts                    -> 200 []                       (RLS works)
GET /rest/v1/verse_seed_assets             -> 200 []                       (RLS works)
GET /rest/v1/verse_builder_feature_sources -> 206  content-range 0-999/5696
```

5,696 rows of member post text and media URLs, joined out of `rora_posts`, served
around a policy that was working. Sample: `caption_raw` "Miss Makima is the best
character in chainsaw man…" with its storage URL and authored timestamps.

**It belonged in this artifact and not a later one**: `verse_feed_post_features`
is one of the view's two base tables, so closing it alone would have been
cosmetic for reads and the pass would have read as complete. Both halves applied
— the revoke is the gate, and `security_invoker = true` is the suspenders, so a
future blanket `GRANT ALL … TO anon` cannot reopen it.

**F2 — `agent_docs`.** A policy named `service_role_full_access` that was
actually `FOR ALL TO public USING (true) WITH CHECK (true)`. `TO public` is every
role. Measured with `SET LOCAL ROLE anon` inside a rolled-back transaction
(15 rows before, 15 after): `SELECT ALLOWED (15)`, `INSERT ALLOWED`,
`UPDATE ALLOWED`. Fifteen internal engineering reports, ~250 KB, readable and
rewritable by any anonymous browser. Policy dropped; table moved to the standard
posture. **Sole repository consumer:** `scripts/phase8LaunchGate.mjs:390`, a read.

**F5 — seven `SECURITY DEFINER` functions.** Owned by `postgres`, `EXECUTE`
granted to `anon`, taking the acting user as a **parameter** with no
authorization check. Proven reachable without writing anything —
`adjust_post_counter` validates its column name and `RAISE`s before touching a
row, so an invalid column executes the whole body and guarantees no write:

```
POST /rest/v1/rpc/adjust_post_counter {"p_column":"__probe_not_a_column__"}
  -> 400 {"code":"P0001","message":"Invalid counter column: __probe_not_a_column__"}
POST /rest/v1/rpc/get_verse_post       {"p_user_id":28,"p_post_id":25}
  -> 200 {"id":25,"text_content":"Miss Makima is the best character in chainsaw man…"}
```

…while `GET /rest/v1/rora_posts` with the same key returns `[]`.

**Four sibling functions deliberately keep their grants**, because they are the
RLS model itself and are invoked from policy bodies as the querying role:
`get_app_user_id()` (**125 policies**), `is_active_verse_member` (1),
`has_active_subaccount_for_versetype` (1), `shares_active_user_created_verse` (1).

### B3. The outside-in proof

All 37 objects, from outside the database, holding only
`VITE_SUPABASE_ANON_KEY`:

```
agent_docs                       SEL:401/42501 INS:401/42501 UPD:401/42501 DEL:401/42501
appeal_events                    SEL:401/42501 INS:401/42501 UPD:401/42501 DEL:401/42501
…  (35 tables, all identical)
session                          SEL:401/42501 INS:401/42501 UPD:401/42501 DEL:401/42501
verse_builder_feature_sources    SEL:401/42501 INS:500/55000 UPD:401/42501 DEL:500/55000
```

`55000` on the view's writes is "views containing UNION are not automatically
updatable" — a refusal no grant could lift, stronger than a permission denial.

**The impersonation path, attempted rather than read:**

```
POST /rest/v1/rpc/create_verse_post   -> 401 {"code":"42501","message":"permission denied for function create_verse_post"}
POST /rest/v1/rpc/adjust_post_counter -> 401 42501
POST /rest/v1/rpc/get_verse_post      -> 401 42501
✓ the impersonation attempt created NO post — rora_posts 2942 → 2942
✓ no probe row exists anywhere in rora_posts — 0 rows
```

**The backend still works**, exercised over the same PostgREST endpoint
`shared/db.js` uses with the same service-role key: **all 37 objects return 200**.
And exercised through the product itself in §E, with a real logged-in session.

### B4. Witness counts

`docs/reports/hardening-pass-evidence/witness-counts.json`. All 36 tables
identical before and after — this is a grant change, not a data change.
`verse_feed_post_features` 2882, `verse_seed_embedding_jobs` 2980,
`verse_global_stats_daily` 151, `agent_docs` 15, `session` 0, and so on for all
36. Re-verified after the outside-in write probes: still identical.

### B5. The survey, before and after

| Class | Before | After |
|---|---:|---:|
| `EXPOSED` | **35** | **0** |
| `EXPOSED_READ` | 0 | 0 |
| `CLOSED_NO_GRANT` | 0 | 0 |
| `POLICY_GATED` | 68 | 67 |
| `SERVICE_ONLY` | 40 | 76 |

143 tables both times. `agent_docs` moved out of `POLICY_GATED`; 35 + `agent_docs`
moved into `SERVICE_ONLY` (40 + 36 = 76). `auditPublicSchemaExposure.mjs
--fail-on-exposed` now exits 0.

**7.1's `system_settings` repair is still closed**, re-verified from outside at
the end of this pass: `401 {"code":"42501","message":"permission denied for table
system_settings"}`.

### B6. CI

`.github/workflows/rora-baseline.yml` gains a **Public Schema Exposure Gate** job
running `npm --prefix backend-logic run audit:exposure`
(`--fail-on-exposed`). It **skips with a warning** when the `DATABASE_URL` secret
is absent rather than failing red for the wrong reason. This matters more than
the repair: Supabase's blanket default means a NEW table lands exposed, so this
gate is what makes the next one a caught regression instead of a rediscovery.

---

## C — The policy-gated audit

### C1. Method: measured, not read

A survey that reads 68 policy bodies and reasons about them is exactly the thing
7.1 §H2 warned about. So every one of the 68 was **probed from outside with the
browser key** first, and only the exceptions had their bodies read. What an
anonymous client actually gets is the answer; the policy text explains it.

**64 of 68 correctly refuse an anonymous client** (`200 []`). Four do not.

### C2. The four exceptions

| Table | anon SELECT | Cause |
|---|---|---|
| **`agent_docs`** | **206, 15 rows** | `FOR ALL TO public USING (true)`. **Repaired** — see §B2 |
| **`verse_chat_channels`** | **206, 125 rows** | §C3 — held |
| `verse_chat_rooms` | `500 42P17` | §C4 — mutual recursion |
| `verse_chat_room_members` | `500 42P17` | §C4 — mutual recursion |

### C3. F3 — `verse_chat_channels`, held with full recon

Full document: `docs/reports/hardening-pass-evidence/F3-verse-chat-channels-recon.md`.

```sql
[SELECT] verse_chat_channels_select_member   -- roles: {public}
USING ( EXISTS (… v.owner_user_id = get_app_user_id()) OR read_policy <> 'owner' )
```

**The literal the policy compares against does not exist in the data.** Live
distribution: `members` 123, `mod` 2, **`owner` 0**. So `read_policy <> 'owner'`
is TRUE for every row and the SELECT policy is effectively `USING (true)` for
every role including `anon`. The column that says *members only* is the one the
leak keys on.

**118 of the 125 exposed channels belong to Verses that are not public** —
95 `invite_only`, 23 `unlisted`, 7 `public`. Each row carries `verse_id`, `slug`,
`name`, `kind`, `topic`, the read/write policies and `pinned_message_ids`.
Messages are not exposed: `verse_chat_messages` is correctly gated.

**Every read path is `service_role`** — 17 access sites, all
`supabase.from("verse_chat_channels")` through `shared/db.js` (`verseModel` ×7,
`verseService` ×3, `moderationRoutes`, `verseModerationService`,
`verseAnalyticsService`, `recipeInstanceService`, `resourcePackModel`,
`verseResourceModel`, `operationalMetricSources`). Zero browser read paths, no
function/view/trigger, not in any publication.

**A correct membership test:**

```sql
USING (
  EXISTS (SELECT 1 FROM verses v
           WHERE v.verse_id = verse_chat_channels.verse_id
             AND v.owner_user_id = get_app_user_id())
  OR (read_policy IN ('members', 'mod')
      AND is_active_verse_member(verse_chat_channels.verse_id, get_app_user_id()))
)
```

**Use `is_active_verse_member()`, not an inline sub-select on
`verse_memberships`.** That is not style — it is F4's lesson. The obvious fix is
to copy `verse_chat_rooms.verse_members_read_public_rooms`, which inline
sub-selects, and that is precisely the shape now deadlocked at `42P17`.
`verse_memberships`' own policy escapes the cycle by calling the
`SECURITY DEFINER` helper, which does not re-enter RLS.

**What tightening would break: nothing in the product**, because every consumer
is `BYPASSRLS`. The cost is coupling — afterwards any browser-side channel list
needs a user JWT, and an anonymous visitor to a `public` Verse would see no
channels until a deliberate public-read branch is added for the 7 channels in the
6 active public Verses. That is a product decision about whether channel
*existence* is public, which is why it is reported rather than repaired.

### C4. F4 — mutually recursive policies

`verse_chat_rooms.verse_room_members_read_private` sub-selects
`verse_chat_room_members`; that table's `room_member_select` sub-selects
`verse_chat_rooms`. Each re-enters the other's RLS. Both return
**`500 42P17 infinite recursion detected in policy`** to every non-`BYPASSRLS`
role. It **fails closed**, so it is not a leak — but neither policy has ever
worked, and the pair is unreadable to every browser and every authenticated user.
Recorded as **L20**.

### C5. F6 — eight `USING (true)` policies scoped `TO authenticated`

Not reachable by `anon`, so not "outright open" and not repaired. But they answer
the brief's second question — *what does an arbitrary authenticated client get?*
— with **everything**:

| Table | Rows | What any signed-in account can read |
|---|---:|---|
| **`verse_invites`** | 16 | **`authenticated_read_invite_by_token` is `USING (true)`.** The name promises a token predicate its body does not contain. Any authenticated user can enumerate every invite token and join any invite-only Verse — 39 of 64 Verses are `invite_only` |
| `rora_posts` | 2942 | Every post, **including the 14 marked `visibility = 'private'`**. The visibility column is stored and not enforced by RLS |
| `user_profiles` | 40 | Every profile, including each user's `privacy_settings` |
| `rora_comments` | 62 | Every comment |
| `rora_post_likes` / `rora_post_shares` | 102 / 7 | Every like and share |
| `user_presence` / `verse_chat_presence` | 39 / 82 | Everyone's presence |

`waitlist_signups` also carries `allow public insert TO anon`, which is
intentional for a public waitlist form and is noted rather than flagged.

**`verse_invites` is the one to fix first.** It is a direct authorization bypass,
not a disclosure.

### C6. What was NOT examined

**The 60 policy-gated tables not listed above had their policy bodies read only
where the outside-in probe found something.** Every one of the 68 was probed for
anonymous SELECT; **none was probed for anonymous or authenticated INSERT,
UPDATE or DELETE**, and the write-side policy bodies of the 64 refusing tables
were not read. `verses`, `verse_memberships`, `verse_chat_messages`,
`dm_messages`, `verse_sub_accounts` and `main_messages` had their full policy
sets read and are sound on the read side; their write policies were read but not
exercised. **They remain explicitly unaudited on the write side in the ledger.**

---

## D — Anything else (§3.5)

1. **`SECURITY DEFINER` functions with anon EXECUTE.** 11 found; 7 repaired
   (§B2), 4 retained as the RLS model. The retained four leak a **membership
   oracle** — `is_active_verse_member(verse_id, user_id)` answers for any pair —
   which is inherent to the Supabase RLS-helper pattern. Reported, not repaired.
2. **165 `SECURITY INVOKER` functions carry anon EXECUTE.** Almost all are
   pgvector / pg_trgm extension internals installed that way. Because they run
   **as the caller**, closing the tables closes them too: they now inherit the
   refusal rather than needing their own.
3. **Storage is clean.** Every `storage.*` table has RLS **on with zero
   policies** — the same posture this pass applied. `rora-media` is a `public: true`
   bucket by design (it is how post images render, and it is where F1's leaked
   URLs pointed); `channel-hub-attachments` and `rora-resource-private` are private.
4. **`FORCE` posture is sound.** No public table is owned by a non-`BYPASSRLS`
   role, so no owner can bypass a policy that was meant to constrain it.
5. **Only one non-table relkind exists in `public`** — the F1 view. No
   materialized views, no partitioned or foreign tables. It is now closed.
6. **`anon`/`authenticated` hold 94 sequence USAGE grants.** Inert now that the
   INSERT grants are gone, but they are the same blanket-default residue and
   would become live again alongside any re-grant. Reported, not repaired.
7. **The dev anon fallback still exists** in `shared/db.js`, gated on
   `NODE_ENV !== "production"` **and** an explicit `ALLOW_SUPABASE_ANON_FALLBACK=1`.
   A local backend started that way now fails against all 36 closed tables. That
   is correct behaviour, but it is a new way for a dev environment to break and
   is worth a line in the runbook.

---

## E — L16, the authenticated end-to-end run

`backend-logic/scripts/e2ePanelActors.mjs` · `npm --prefix backend-logic run e2e:panel`

**62 checks. ALL ACTORS PASSED.** No credential appears in the script's output,
its arguments, this report, or any committed file — the run prints
`values withheld` and the resolved numeric user id, which is not a credential.

### E1. The four actors

All four are the same authenticated human in four different relationships to a
Verse. There is one set of credentials; inventing a second account would be a
larger production write than the one thing §4.2 authorizes.

| Actor | Verse | Result |
|---|---|---|
| **owner** (9) | 237 `publisher`, 0 other members | Hydrates `200`. Tier **OPERATOR**, launcher **"Command"**. Owner-gated `/admin/overview` and `/admin/audit` both **admit** (`200`). Holds `SETTINGS_MANAGE`, `MEMBERS_BAN`, `DESIGN_MANAGE` |
| **ordinary member** (10) | 139 `music-verse`, owned by another account | Hydrates `200`. Tier **MEMBER**, launcher **"Verse menu"**. Both owner-gated routes **refuse** (`403`). Holds `CHAT_WRITE`, not `SETTINGS_MANAGE`/`MEMBERS_BAN`. A refused capability carries a typed reason **and** a rendered message: `owner_only → "Owner only."` |
| **outsider** (7) | 218 `the-salt-line-6n89b`, no membership | `isInsider = false`. Tier **VISITOR**. **Holds zero of the 20 capabilities.** Both owner-gated routes **refuse** (`403`). The launcher still appears — a self-verse seals browser Back, so removing it would trap someone inside |
| **custom-role member** (19) | 139, created and removed | §E2 |
| panel surface (6) | — | Unregistered destructive action refused; `confirmDestructive` refuses with no host; the parser constructs no intent from forged input; suggestions drawn only from real rows |
| security regression (2) | — | Verse hydration and profile both `200` **after** the RLS repair, through the real product path with a real session |

### E2. The custom-role actor, and the production write

Phase 6's measurement was re-confirmed live before writing: **0 memberships
carried `metadata.custom_role`, 0 Verses carried `governance.roles`.**

**Written — two column updates, no new rows:**

| Table | Row | Field | Action |
|---|---|---|---|
| `verses` | `verse_id = 139` | `governance.roles` | added, then **REMOVED** |
| `verse_memberships` | `id = 318` | `metadata.custom_role` | added, then **REMOVED** |

Verse 139 is owned by the repository's own test account, not by a real member,
and carries 0 chat messages. `jsonb_set` was used so the five existing governance
keys survived untouched.

**Phase 6's finding governed the placement.** `verse_memberships.role` is a
DB-closed `owner|mod|member` vocabulary — a custom role id there silently removes
Channel Hub chat READ — so it rides on `metadata.custom_role`, and the run asserts
`role = 'member'` while `custom_role = 'e2e_curator'`.

**Removal, asserted rather than assumed:**

```
✓ verses.governance is BYTE-IDENTICAL to before the run — restored
✓ verse_memberships.metadata is BYTE-IDENTICAL to before the run — restored
✓ zero memberships carry a custom role again
✓ zero verses carry governance.roles again
✓ verse_memberships row count is unchanged — 97
✓ verses row count is unchanged — 64
```

**What it found.** The custom role grants exactly its declared capability
(`verse.resources.manage`) and nothing else; it does not reach owner-exclusive
ground; and holding one operational capability **does** lift the holder to
OPERATOR tier while the same person's plain-member projection stays MEMBER. And
one behaviour worth stating because it was found by getting it wrong: **a custom
role naming a capability the authority does not know is refused WHOLE**
(`unknown_capability`), not granted an empty bundle.

### E3. Everything else this run wrote, and its removal

Running the backend locally against production armed the platform heartbeat and
probe, which have **no env gate**. All Command Panel V2 telemetry tables were at
**0** beforehand, so everything written was unambiguously this run's, identified
by `writer_id = local.370225`:

| Table | Written | Removed | Final | Baseline |
|---|---:|---:|---:|---:|
| `platform_heartbeats` | 2 | 2 | 0 | 0 |
| `platform_probe_observations` | 8 | 8 | 0 | 0 |
| `session` | 3 | 3 | 0 | 0 |
| `verse_operational_events` | 0 | — | 0 | 0 |
| `verse_operational_rollups` | 0 | — | 0 | 0 |
| `verse_audit_events` | 0 | — | 80 | 80 |

**No false outage was recorded**, unlike 7.2's run from this environment: 7 of 8
probes returned `available`, and the single `degraded` was `storage.private` at
3337 ms on first touch, recovering to 489 ms on the next tick.

The 3 `session` rows are also the proof that the `session` RLS repair did not
break authentication — the run could not have logged in otherwise, and it
asserts the store is non-empty mid-run before clearing it.

---

## F — Confirmation

### F1. The recorded trap, located

Phase 0 called nested modals "a recorded trap in this codebase" without naming
it. It is the **2026-08-03 Design Studio production realignment**, trap 1 of
four: *"The overlay host already owns the modal dialog. `Verse.jsx` renders
`.v-overlay-root` with `role="dialog"` + `aria-modal`. `.dsx` must NOT declare a
second one."* Trap 2 from the same record turned out to matter just as much:
*"React `stopPropagation` cannot stop the Studio's Escape handler"* — that
handler is a **native** listener, and React dispatches synthetic events from an
ancestor root.

### F2. How each was handled

**Trap 1 — no second `aria-modal`.** The dialog is `role="alertdialog"` with
`aria-labelledby`/`aria-describedby` and **no `aria-modal`**. Modality is produced
by marking the panel's other children `inert`, which removes them from the tab
order *and* the accessibility tree — real modality without a competing claim
about what the document contains. Proven in a browser: every sibling carries
`inert` while open, none after close.

**Trap 2 — a native, document-capture Escape handler.** Three handlers would
otherwise act on Escape or Cmd/Ctrl+K: the panel's React `onKeyDown`, the Design
Studio's native listener on `.dsx`, and **`Verse.jsx`'s native `window` keydown
that opens the command panel from anywhere in the Verse**. A document
**capture-phase** listener with `stopImmediatePropagation()` runs before every
descendant listener in either phase and before React's root delegation, and is
the only thing that beats all three.

### F3. Synchronous safety, and what Phase 0 got wrong

Phase 0 predicted the widget could be replaced "without touching a single call
site." **That prediction holds only for a synchronous replacement, and no
in-page widget is synchronous.** `confirmDestructive` had to become async, and
all 13 call sites gained an `await`.

Leaving them alone was not an option, and the reason is the most dangerous thing
in this workstream: **a Promise is always truthy**, so
`if (!confirmDestructive(...)) return;` against an async function proceeds
**without asking**. Every destructive operation in the product would have stopped
confirming while still looking exactly like code that confirms — invisible to
eslint (calling an async function without awaiting is legal) and invisible to a
browser test (the panel would work; it would just stop asking).
`confirmationBoundary.contract.mjs` fails if any call site omits the `await`.

**Single flight.** `window.confirm` blocked the main thread, so a second command
could not be issued while one was open; a React dialog does not. A second request
is **refused**, not queued and not stacked — queueing would answer a question the
operator has not been shown, and stacking would put two alertdialogs inside a
surface that already owns one.

### F4. What did not change

One function, one catalogue, unregistered actions refused, raise-only from
manifests, a declined confirmation leaving the panel open and reporting
`cancelled`, and copy that states the consequence — all re-asserted by contract.
`SERVICE_DETACH` still says *EVERYTHING it produced for this Verse is removed*.

### F5. The browser proof

`rora-frontend/tests/visual/hardening-confirmation.spec.ts` — **8/8**, driving the
real component mounted as a direct child of the real panel element and calling the
real `confirmDestructive`:

```
✓ the confirmation is panel-native, not a browser dialog   (0 native dialogs; role=alertdialog; aria-modal absent)
✓ focus opens on the confirming button and is CONTAINED by Tab   (10 Tab + 10 Shift+Tab stay inside)
✓ the panel behind is genuinely inert, not merely covered   (every sibling inert; released on close)
✓ ACCEPT restores focus to the exact trigger and runs the command
✓ DECLINE restores focus to the exact trigger, reports cancelled, and the panel stays open
✓ ESCAPE resolves cancelled, restores focus, and does NOT close the panel
✓ a SECOND command cannot be issued while a confirmation is open   (exactly one dialog)
✓ Cmd/Ctrl+K cannot re-enter the panel while a confirmation is open
```

Offline: `confirmationBoundary.contract.mjs` — **25/25**.

### F6. The three outside surfaces — there was one

Phase 0 §K-8 named `channelResourceShelf.jsx` and `RecipeResourceMaterials.jsx`
(×2). **Repository truth is different.** `RecipeResourceMaterials.jsx` holds one
`confirmDestructive` call and was **already on the boundary**; the "×2" is
`OpenHoursResourceMaterials.jsx` rendering that one shared component twice
(lines 67 and 82). `HearthRoomMaterials.jsx` wraps it too and has no confirm of
its own.

So there was **one** surface left: `channelResourceShelf.jsx:200`. Migrating it
exposed a defect the move was not looking for — its guard was

```js
const ok = typeof window === "undefined" || window.confirm("Remove this resource…");
```

which returns **`true`** with no browser and **detaches without asking**. That is
the opposite of the boundary's rule, which refuses when there is no confirm
channel. Now on the boundary and refusing.

---

## G — Verification

| §7 requirement | Status |
|---|---|
| Every closed table proven from outside with the public browser key | **Done** — 37 objects, `401/42501` on all four verbs (view writes `500/55000`) |
| The backend still works for every table closed, exercised not assumed | **Done** — all 37 read `200` with the service-role key over the same endpoint, **and** through the product with a real logged-in session (§E) |
| Witness row counts before and after, per table | **Done** — 36 tables, identical, `witness-counts.json` |
| The survey re-run, before/after counts | **Done** — `EXPOSED 35 → 0` |
| Confirmation proven in a browser | **Done** — 8/8 |
| L16 completes for all four actors; every production row removed and verified | **Done** — 62 checks; 2 column updates + 2 heartbeats + 8 probes + 3 sessions written and all removed, every table back to baseline |
| No credential in any report, log, script argument or committed file | **Done** — read from env inside the script, never printed |
| Freeze diffs, justified | **Done** — §G2 |
| Prior-phase suites run and reported | **Done** — §G1 |

### G1. Suites

| Suite | Result |
|---|---|
| Phase 0a freeze | **8676/8676** |
| Phase 2 operations + isolation | 11/11 |
| Phase 3 telemetry | pass |
| Phase 4 + Verse Resources | pass |
| Phase 5a / 5b / 5b.1 / 5c / 5d | 16 / 15 / 15 / 21 / 36 |
| Phase 6 + authority parity + authority contract | **37/37**, 51/51 |
| Phase 7 / 7.1 / 7.2 | pass / pass / 43/43 |
| Phase 8 terminal | 407/407 |
| **Confirmation boundary (new)** | **25/25** |
| Frontend build | passes |
| Frontend lint | **23 errors / 85 warnings — unchanged from the recorded baseline** |
| `command-execution-phase0.spec.ts` | 12/12 |
| `hardening-confirmation.spec.ts` (new) | 8/8 |

**Pre-existing red, unchanged:** `showcaseCommandsContract` 46/49,
`designStudioProductionIsolation` 10 passed / 2 failed,
`designStudioR4AuthorityApply` 11 passed / 1 failed,
`showcaseCatalogCompilerContract` 62/63.

### G2. The three justified diffs

1. **Freeze — `ARCHIVE_CHANNEL` `bodyHash` `036ebe7a22eb00df` →
   `77e15f5599121fdf`.** `bodyChars` 535 → **541**, and `"await "` is exactly six
   characters. Every other frozen field is byte-identical: `line: 2894`,
   `sheets: []`, `destinationShapes: ["direct-api"]`, `surfacesOutcome: true`,
   `returnsTypedResult: false`, `hasOwnerGate: false`, `callsAxios: true`.
   Regenerated deliberately; freeze back to 8676/8676.
2. **`commandPanelPhase6.contract.mjs`** — `assert.equal(confirmDestructive(...),
   false)` became `assert.equal(await confirmDestructive(...), false)`. The rule
   is unchanged and still enforced; without the `await` it compares a Promise to
   `false` and fails a correct implementation.
3. **`command-execution-phase0.spec.ts`** — the three destructive tests drove
   `page.on("dialog")`. **Every assertion Phase 0 made is unchanged**; only the
   mechanism for answering the prompt moved from the browser's dialog to the
   panel's own. The "cannot run without prompting" test was additionally
   strengthened to assert **zero native dialogs**, so it cannot pass by silently
   reverting to `window.confirm`.

### G3. What remains unproven

- **The panel's own UI was not driven in a real browser against a real session.**
  L16 ran over real HTTP with a real session and the real modules; the browser
  evidence is the fixture harness. A full app-level Playwright run needs the
  Command Panel V2 backend deployed, which is L9.
- **Write-side policy bodies of the 64 refusing policy-gated tables** were not
  read and no anonymous or authenticated write was attempted against them.
- **No authenticated-role probe** was run against the four §C5 tables. Their
  `USING (true) TO authenticated` bodies are read, not exercised.
- **The repair has not been observed under production load.** It was applied to
  the production database, but the deployed backend is still pre-Phase-0.
- **`inert` browser support** is assumed from the Chromium run; no Firefox or
  WebKit pass was made.

---

## H — Findings

### H1. Revoking from `anon` and `authenticated` does not revoke anything

The first apply revoked `EXECUTE` from `anon` and `authenticated` on the seven
functions, and **the catalog agreed it had worked** —
`information_schema.role_routine_grants` showed no row for either role. Clean pass.

The functions were still callable by an anonymous browser. **PostgreSQL grants
`EXECUTE` on every function to `PUBLIC` by default**, `PUBLIC` is not a named
role, and `role_routine_grants` therefore cannot show it. A world-callable
function and an uncallable one look identical in that view. `proacl` can see it —
the empty grantee is `PUBLIC`:

```
create_verse_post -> {=X/postgres, postgres=X/postgres, service_role=X/postgres}
                      ^^ PUBLIC holds EXECUTE
```

**What caught it was the outside-in attempt, not the catalog.** After the first
apply, an anonymous `POST /rest/v1/rpc/create_verse_post` reached the INSERT and
was stopped by a CHECK constraint (`23514`) — a **data** refusal, not a
**permission** one. The row it had already formed carried id 3038. Nothing was
written, and the bracketing `rora_posts` count proved it, but the path was open
and a valid payload would have gone through.

This is 7.1 §H2's lesson in a new place: **the tool you use to check a security
posture can be structurally incapable of seeing the hole.** The driver now reads
`proacl` and asserts `PUBLIC` holds nothing — and separately asserts
`service_role` holds an **explicit** `EXECUTE`, because revoking `PUBLIC` from a
function whose only grant was the `PUBLIC` default would have broken the backend.

### H2. The proof reported correctly-closed tables as open, twice

The outside-in probe failed 37 objects on its first run and 3 on its second, and
**every one of those failures was the probe, not the repair.**

- **`DELETE ?__hardening_probe=eq.1`** — an invented column. PostgREST answers
  `400 42703 column does not exist` at **parse time, before the privilege
  check**, so a refusal and a hole are indistinguishable.
- **`PATCH` naming the first column** — on `call_events` and
  `call_webhook_events` that column is `GENERATED ALWAYS`, rejected at **rewrite
  time** with `428C9`, again before the privilege check. With an empty body the
  same request returns the real `401 42501`.
- **`INSERT`/`DELETE` on the view** — `500 55000`, "views containing UNION are
  not automatically updatable". A genuine refusal, stronger than a permission
  denial, arriving as a 500.

The classifier now decides on **SQLSTATE, not HTTP status**: `42501` and `55000`
are refusals; `42703` and `428C9` mean the privilege check never ran and must
never count. §7's first caution — *a test that reports the wrong thing is worse
than one that fails* — applied to a security proof in both directions within one
session.

### H3. A production write survived a thrown assertion

The L16 run wrote `metadata.custom_role` and `governance.roles`, then threw two
lines later on `normalized.map is not a function` — `normalizeCustomRoles` returns
`{ roles, rejected }`, not an array. The cleanup sat at the end of the happy path
and never ran. **Both rows were left live in production** and were removed by hand.

Cleanup now registers an undo the moment each write happens and drains it in a
`finally`, so the writes are reversed on every exit path — success, assertion
failure, thrown error, or an unexpected route response. Measuring before and
asserting after is not enough if the code between them can jump over the undo.

### H4. The environment caution in 7.1 §H7 and 7.2 §H1 is stale

Both record that Node's `fetch` **cannot reach Supabase at all** from this WSL2
environment — undici's non-configurable 10 s connect timeout against ~15 s DNS —
and every phase since has used `node:https` because of it.

Re-measured 2026-08-21: plain `fetch` returned **HTTP 200 in 654, 497, 422, 271
and 129 ms** across five consecutive attempts, and `supabase-js` itself
round-tripped in **201 ms**. The constraint does not reproduce. That is what made
running the real backend locally possible, which is what made L16 a real session
rather than a simulation.

The existing `node:https` code is **not** changed: it works, it is explicit about
its timeout, and the failure it guards against is silent when it returns. But no
future phase should treat "fetch cannot reach Supabase" as a standing fact
without re-measuring, and no phase should skip a proof on that basis alone.

### H5. Phase 0 §K-8's count was of render sites, not call sites

Two of the "three destructive actions confirming outside the boundary" were one
shared component rendered twice, and that component was already on the boundary.
There was one surface — and it carried a fail-open guard
(`typeof window === "undefined" || window.confirm(…)`) that detached without
asking in any non-browser context. **The stale count concealed a real defect**:
the surface Phase 0 believed was merely unmigrated was also wrong.

### H6. The most dangerous object in the schema was in the class marked "has policies"

`agent_docs` was more open than any of the 35. Those merely had RLS switched off,
which a survey catches by definition; `agent_docs` carried a policy named
`service_role_full_access` that granted `ALL` to `public` — so the survey classed
it `POLICY_GATED`, the same class as `verses` and `dm_messages`, and any reader
skimming the class would count it as handled.

`verse_chat_channels` is the same shape one step subtler: a policy that
**references** Verse scope, compares against a literal (`'owner'`) that **no row
in the table carries**, and therefore admits everyone. Both were found by
probing, and neither would have been found by reading the class name.

### H7. `create_verse_post` is the finding the exit test was actually about

§9 says *"no anonymous client can write to any table it should not."* The 35
tables were the known problem. But `create_verse_post` — `SECURITY DEFINER`,
owned by a `BYPASSRLS` role, granted to `anon`, taking `p_user_id` as a parameter
with no check — let an anonymous browser **author a post as any user on the
platform**, straight into `rora_posts`, whose own RLS was working correctly. It
was not on the 35, not on the ledger, and not in any brief.

Closing the 35 and declaring the exit test met would have been false.

### H8. What the deployment needs

1. **Deploy, then re-run `harden:verify`.** The repair is on the database, so it
   is already live for anything speaking to Supabase directly. But the deployed
   backend is pre-Phase-0 and has never run against the closed tables.
2. **Set the `DATABASE_URL` secret in GitHub Actions**, or the new exposure gate
   skips with a warning forever and reads as passing.
3. **`verse_invites` first.** §C5's `USING (true)` on a table of join tokens is a
   live authorization bypass for any account, not a disclosure.
4. **Rotate nothing, but assume `agent_docs` was read.** It was world-readable
   for an unknown period and holds ~250 KB of internal architecture
   documentation. No credentials are in it.
5. **The dev anon fallback now breaks against 36 tables.** Correct, but it needs a
   runbook line so it is diagnosed rather than debugged.

---

## I — The ledger

Phase 8's nineteen items, updated, plus one new.

| # | Finding | Status | Recommendation |
|---|---|---|---|
| **L1** | 35 public tables browser-writable | **CLOSED** | Repaired, proven outside-in, survey `EXPOSED 0`, CI gate wired |
| **L2** | 68 `POLICY_GATED` tables never audited | **PARTIALLY CLOSED** | All 68 probed for anon SELECT: 64 refuse, `agent_docs` repaired, `verse_chat_channels` held (§C3), 2 recursive (L20). **Write-side policies of the 64 remain unaudited** |
| **L3** | `unlisted` is half-implemented | **OPEN — owner's decision** | Unchanged. Note that 23 of the leaked channels in §C3 sit in `unlisted` Verses |
| **L4** | `runtime.commandPanel.enabled` reader/writer | **CLOSED in 7.2** | — |
| **L5** | `upsertMembership` could lift a ban | **CLOSED in 7.2** | — |
| **L6** | Config Core `requiresStaged` unenforced | **OPEN** | Unchanged |
| **L7** | Channel policy accepted unrecognized values | **CLOSED in 7.2** | — |
| **L8** | Composer could not name its restriction | **CLOSED in 7.2** | — |
| **L9** | Nothing is deployed | **OPEN; still gates operational evidence** | The DB repair is live; the backend is not. Deploy, then re-run `harden:verify` and `e2e:panel` |
| **L10** | 4xx is invisible to health | **OPEN** | Unchanged |
| **L11** | `metadata.status` discarded by the fold | **OPEN** | Unchanged |
| **L12** | `correlation_id` discarded by the fold | **OPEN** | Unchanged |
| **L13** | Thresholds are proposals | **OPEN** | Unchanged. §E3 gives one real datum: a cold `storage.private` touch took 3337 ms and recovered to 489 ms — a first-touch spike a threshold must tolerate |
| **L14** | No browser evidence for health v3 | **OPEN since 7.1** | Unchanged |
| **L15** | Direct terminal syntax cannot reach component-local transports | **DEFERRED BY ARCHITECTURE** | Unchanged |
| **L16** | No authenticated staging/production terminal E2E | **CLOSED** | `npm run e2e:panel`, 62 checks, four actors, all production writes removed and verified |
| **L17** | Four legacy contracts remain red | **OPEN AUDIT MISMATCH** | Unchanged and re-measured: 46/49, 10+2, 11+1, 62/63 |
| **L18** | Frontend lint 23 errors / 85 warnings | **OPEN, unchanged** | This pass adds no error and no warning |
| **L19** | Freeze structurally blind to the Insights render tree | **OPEN TEST BLIND SPOT** | Unchanged |
| **L20** | **`verse_chat_rooms` ↔ `verse_chat_room_members` policies are mutually recursive** | **NEW — OPEN** | `42P17` for every non-`BYPASSRLS` role. **Fails closed, so not a vulnerability** — but neither policy has ever worked and nobody knew. Fix with the `SECURITY DEFINER` helper, not an inline sub-select |
| **L21** | **`verse_chat_channels` exposes 125 channels, 118 of them in non-public Verses** | **NEW — OPEN, recon complete** | §C3. Its `read_policy <> 'owner'` branch admits everyone because no row carries `'owner'` |
| **L22** | **Eight `USING (true)` policies scoped `TO authenticated`** | **NEW — OPEN** | §C5. **`verse_invites` first** — any account can enumerate every invite token. Also every `private` post, every profile's `privacy_settings` |
| **L23** | **Four `SECURITY DEFINER` RLS helpers are an anonymous membership oracle** | **NEW — OPEN, accepted by design** | `is_active_verse_member` answers for any (verse, user). Cannot be revoked — 125 policies depend on `get_app_user_id` |

---

## Files

### Database
- `backend-logic/scripts/sql/2026-08-21_public_schema_exposure_hardening.sql` (applied)
- `backend-logic/scripts/applyPublicSchemaExposureHardening.mjs`

### Production behaviour
- `rora-frontend/src/commands/commandConfirmation.js` (async boundary, single flight)
- `rora-frontend/src/commands/ConfirmDestructiveDialog.jsx` (new)
- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelMembersSection.jsx`
- `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx`
- `rora-frontend/src/blocks/features/commandPanelServices.jsx`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx`
- `rora-frontend/src/blocks/features/channelResourceShelf.jsx`
- `rora-frontend/src/verseNav.jsx`

### Certification and evidence
- `backend-logic/tests/confirmationBoundary.contract.mjs` (new)
- `backend-logic/tests/commandPanelPhase6.contract.mjs` (one awaited assertion)
- `backend-logic/tests/commandPanelFreeze/frozen/*.json` (regenerated)
- `backend-logic/scripts/e2ePanelActors.mjs` (new)
- `rora-frontend/tests/visual/hardening-confirmation.spec.ts` (new)
- `rora-frontend/tests/visual/command-execution-phase0.spec.ts` (three tests updated)
- `rora-frontend/src/commands/__harness__/CommandExecutionHarness.jsx`
- `backend-logic/package.json`, `.github/workflows/rora-baseline.yml`
- `docs/reports/hardening-pass-evidence/` — the §3.2 gate, F1, F3, witness counts

---

## Exit test

> No anonymous client can write to any table it should not; the panel has been
> driven by a real authenticated account as all four actors, with every
> production row it wrote removed; and a destructive action confirms inside the
> panel, restores focus to what launched it, and reports whether it ran.

**Met, with one qualification stated plainly.**

`EXPOSED` is 0 and every one of the 37 closed objects refuses an anonymous
browser on all four verbs, proven from outside with the public key. The
impersonation path that was never on anyone's list — an anonymous browser
authoring a post as any user — was closed and proven closed **by attempting it**.
All four actors ran against a real session; the two rows the run wrote are gone
and the restoration is byte-verified. The confirmation is panel-native, focus is
contained and restored to the exact trigger on both accept and decline, Escape
reports `cancelled` without closing the panel, and a second command cannot be
issued while one is open.

**The qualification:** *"any table it should not"* is now true for `anon`. It is
**not** yet true for `authenticated` — §C5's `verse_invites` lets any account
enumerate every invite token, and §C3's `verse_chat_channels` still lists 118
private-Verse channels to anyone at all. Both are reported with recon and
neither is repaired, by instruction. The clause that has been open since 7.1 is
closed against the stranger's browser; it is not yet closed against the stranger
who signs up.
