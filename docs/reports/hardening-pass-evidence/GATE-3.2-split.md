# §3.2 GATE — the split, reported before anything is applied

Measured live 2026-08-21. Survey baseline reproduced exactly:
**EXPOSED 35 · POLICY_GATED 68 · SERVICE_ONLY 40** (7.1 recorded 39; 7.2 added
`platform_probe_observations`). 7.1's `system_settings` repair is still closed.

## The split

**CLOSING: 35 of 35. HELD: 0.**

Every one of the 35 has **zero `anon`/`authenticated` consumers**. The finding is
uniform and it is measured, not inferred:

- **Realtime:** `supabase_realtime` holds exactly five tables — `connector_activity`,
  `dm_messages`, `friend_activity_events`, `main_messages`,
  `user_verse_activity_events`. **None of the 35 is among them**, so no browser
  subscription drops.
- **Browser clients:** `rora-frontend` still has exactly one Supabase client
  (`src/main/lib/supabaseClient.js`, anon key). Its only three consumers are
  `realtimeProfileAdapter`, `messages/realtimeAdapter` and
  `verseConfigInvalidationAdapter`, which name only the five realtime tables and a
  broadcast channel. `rora-landing`, `rora-waitlist`, `embed-worker`,
  `rora-admin-portal` and `aestheticBuilder` have no `supabase-js` dependency.
  **Newly checked, because 7.1 did not:** `backend-logic/priv-portal-dist/` is a
  built browser bundle inside the backend — it contains no Supabase client and no
  anon-key literal, and reaches the backend over HTTP. Clean.
- **Roles:** every consumer connects as `service_role` (`shared/db.js`) or
  `postgres` (`DATABASE_URL` — the Python workers, `aestheticBuilder`, and the
  `connect-pg-simple` session store). Both are `rolbypassrls = true`, so RLS
  cannot refuse them. All 35 tables are owned by `postgres`, and the only
  grantees anywhere across them are `anon, authenticated, postgres, service_role`.
- **Two apparent frontend hits were false positives.** `hybridClubLoungeBlock.jsx`
  names `verse_ambient_state` / `verse_presence_traces` / `verse_prompts` in its
  header **comment** only. The `session` grep matched Express/composer/`persistSession`
  identifiers; the only real consumer of the *table* is `server.js`'s
  `connect-pg-simple` store (`tableName: "session"`, `conString: DATABASE_URL`).

The three tables 7.2 asked to be looked at specifically:

| Table | Verdict |
|---|---|
| `verse_prompt_responses` (13 rows, member-authored) | Clear. Backend-only via `promptEngineModel` / `openHoursGAModel` / `cadenceModel`. Close it. |
| Hearth + Open Hours runtime (`verse_hearth_pins`, `verse_hearth_drops`, `verse_open_hours_streaks`, `verse_open_hours_featured_responses`, `verse_ambient_state`, `verse_presence_traces`, `verse_cadences`, `verse_cadence_runs`) | Clear. Backend models only; the browser reaches them through backend routes. Close them. |
| `session` (0 rows) | Clear, and the **most severe of the 35**. `anon` holds UPDATE on the Express session store: rewriting an existing row's `sess` JSON escalates a live user's session, and DELETE logs the platform out. The signed-cookie secret stops row *forgery*, not row *rewriting*. Close it. |

## But the pass does not stop at the 35 — four findings outside that list

Three of these are **more open than anything in the 35**, and two would have made
this repair read as complete while the data stayed reachable.

## F1 — `verse_builder_feature_sources` launders two working RLS policies

Measured 2026-08-21, from outside the database, holding only VITE_SUPABASE_ANON_KEY.

| Target | anon GET /rest/v1/… | Meaning |
|---|---|---|
| `rora_posts` | `200 []` | RLS policy refuses anon — working as designed |
| `verse_seed_assets` | `200 []` | RLS policy refuses anon — working as designed |
| `verse_feed_post_features` | `200` + rows | EXPOSED (in the 35) |
| **`verse_builder_feature_sources`** | **`206`, content-range `0-999/5696`** | **The view returns 5,696 rows including `rora_posts.text_content` and media URLs** |

Catalog: `relkind='v'`, owner `postgres` (`rolbypassrls = true`), `reloptions = NULL`
→ `security_invoker` is NOT set, so the view executes with the OWNER's rights and
base-table RLS is never consulted. `anon` and `authenticated` hold
`SELECT,INSERT,UPDATE,DELETE,REFERENCES,TRIGGER,TRUNCATE` on it.

Sample leaked payload (member-authored, joined from `rora_posts`):
`caption_raw`: "Miss Makima is the best character in chainsaw man…", plus
`image_url` pointing at the public storage bucket, plus authored timestamps.

**Why it matters to this pass specifically:** closing `verse_feed_post_features`
under §3.4 would NOT close this path. The repair would read as complete and the
data would still be served. The view is the only view in `public`.

Only repo consumer: `backend-logic/verseArch/seedAssetModel.js:206`
(`.from("verse_builder_feature_sources")`) through `shared/db.js` → `service_role`.
Zero browser consumers.

## F2 — `agent_docs` is outright open, behind a policy named `service_role_full_access`

```
policy service_role_full_access  FOR ALL  TO public  USING (true)  WITH CHECK (true)
```

`TO public` is every role. Measured with `SET LOCAL ROLE anon` inside a
rolled-back transaction (15 rows before, 15 after):

```
SELECT: ALLOWED (15 rows)   INSERT: ALLOWED (1)
UPDATE: ALLOWED (1)         DELETE: ALLOWED (0 — no matching key, not a refusal)
```

Confirmed from outside with the browser key: `GET /rest/v1/agent_docs` → **HTTP 206,
15 rows**, first row `doc_key='phase_2_3_report'`.

It holds **fifteen internal engineering reports, ~250 KB**, including
`verse_system_v2_backend_report`, `verse_system_v2_data_report`,
`phase_6_mutability_report` and `phase_8_report`. Any anonymous browser can read
them, rewrite them, or insert new ones.

**This is the most dangerous single finding in the pass**, and precisely the shape
§3.3 warned about: it is `POLICY_GATED`, so both the survey and a reader skimming
the class would count it as handled. It is more open than any of the 35 — those
merely had RLS switched off; this one has a policy that *says* `service_role` and
*means* everyone.

**It is also where this brief instructs the report to be written**
(`doc_key='hardening_pass_report'`).

§3.3 says: *do not rewrite a policy unless one is outright open, in which case stop
and report before touching it.* **Stopping. Not touched.**

## F3 — `verse_chat_channels`: Verse scope referenced, not enforced

```
[SELECT] verse_chat_channels_select_member
  USING ( EXISTS (… v.owner_user_id = get_app_user_id()) OR read_policy <> 'owner' )
```

For an anonymous caller `get_app_user_id()` is NULL, so the first branch is false —
but the second branch has **no membership test at all**. Every channel whose
`read_policy` is not the literal `'owner'` is world-readable.

Measured from outside with the browser key: **HTTP 206, 125 rows** — every chat
channel on the platform, with its `verse_id`, name and settings. This is the
brief's own question answered: the row's Verse scope is *referenced* by the policy
and *not enforced* by it.

## F4 — `verse_chat_rooms` ↔ `verse_chat_room_members`: mutual RLS recursion

`verse_chat_rooms.verse_room_members_read_private` sub-selects
`verse_chat_room_members`; that table's `room_member_select` sub-selects
`verse_chat_rooms`. Each evaluation re-enters the other's policy.

Both return **HTTP 500 `42P17 infinite recursion detected in policy`** to any
non-`BYPASSRLS` role. This **fails closed**, so it is not a leak — but neither
policy has ever worked, and the pair is unreadable to every browser and every
authenticated user. It also demonstrates that this path has never been exercised
from a real session, which is exactly what L16 exists to catch.

## F5 — Seven `SECURITY DEFINER` functions are callable by `anon` with no authorization check

Owned by `postgres` (`rolbypassrls = true`), `EXECUTE` granted to `anon` and
`authenticated`, and they take the acting user as a **parameter**:

| Function | What an anonymous caller gets |
|---|---|
| `create_verse_post(p_user_id, …)` | **Authors a post into `rora_posts` as any user id it names.** No check. |
| `update_verse_post(p_user_id, …)` | Edits a post as any user id it names |
| `promote_seed_asset_to_post(…)` | Calls `create_verse_post` internally |
| `adjust_post_counter(p_post_id, p_column, p_delta)` | Rewrites any post's like/comment/share/view/save counts |
| `get_verse_post(p_user_id, p_post_id)` | **Reads any post, bypassing `rora_posts` RLS** |
| `mark_dm_thread_read(p_thread_id, p_subaccount_id)` | Marks any DM thread read for any subaccount |
| `mark_main_thread_read(p_thread_id, p_user_id)` | Same for main threads |

**Proven from outside, holding only the browser key, without writing anything.**
`adjust_post_counter` validates its column name and `RAISE`s before it touches a
row, so calling it with an invalid column executes the whole `SECURITY DEFINER`
body and guarantees no write:

```
POST /rest/v1/rpc/adjust_post_counter {"p_column":"__probe_not_a_column__"}
  → 400 {"code":"P0001","message":"Invalid counter column: __probe_not_a_column__"}
```

That error is the function's own. `anon` executed the body. With a valid column it
reaches the `UPDATE rora_posts`.

```
POST /rest/v1/rpc/get_verse_post {"p_user_id":28,"p_post_id":25}
  → 200 {"id":25,"text_content":"Miss Makima is the best character in chainsaw man…"}
```

…while `GET /rest/v1/rora_posts` with the same key returns `[]`. The table's RLS
works; the function walks around it.

**Consumer recon:** every caller of all seven is the backend through
`shared/db.js` (`service_role`) or a live-proof script using the service-role key.
**Zero browser callers. Zero policy bodies reference them.** Revoking `anon` and
`authenticated` EXECUTE would cost nothing.

**Four sibling functions must KEEP their grants** — they are the RLS model itself,
and this is the "count what depends on it" check:

| Function | Policies depending on it |
|---|---|
| `get_app_user_id()` | **125** |
| `is_active_verse_member` | 1 (`verse_memberships/member_read_verse_memberships`) |
| `has_active_subaccount_for_versetype` | 1 (`verse_sub_accounts/owner_or_member_select`) |
| `shares_active_user_created_verse` | 1 (`verse_sub_accounts/owner_or_member_select`) |

Revoking those would break RLS across the platform. They stay. Their residual
membership-oracle leak is inherent to the Supabase RLS-helper pattern and is
reported, not repaired.

## Per-table recon

| Table | Rows | Consumers (all service_role / postgres) | DB objects | Realtime | Browser |
|---|---:|---|---|---|---|
| `appeal_events` | 0 | moderationArch/appeals/appealService.js | — | no | none |
| `bug_report_comments` | 0 | moderationArch/bugReport/bugReportService.js | — | no | none |
| `bug_report_events` | 4 | moderationArch/bugReport/bugReportService.js | — | no | none |
| `bug_reports` | 4 | moderationArch/bugReport/bugReportService.js<br>moderationArch/privilege/privilegeRouter.js<br>roraArch/services/adminOpsService.js | fk<- bug_report_events; fk<- bug_report_comments | no | none |
| `call_events` | 8 | roraArch/services/callService.js | — | no | none |
| `call_webhook_events` | 0 | roraArch/services/callService.js | — | no | none |
| `feedback_responses` | 0 | moderationArch/feedback/feedbackService.js | — | no | none |
| `session` | 0 | server.js (connect-pg-simple PgStore, conString=DATABASE_URL) | fn revoke_user_sessions | no | none |
| `verse_aesthetic_builder_runs` | 22 | aestheticBuilder/discoverEmergentSeeds.js | — | no | none |
| `verse_aesthetics_seed` | 62 | verseArch/verseModel.js<br>verseArch/selfVerseMediaFeatures/*<br>verseArch/selfVerseSignals/*<br>scripts/primeSeedEmb.js<br>scripts/reclassifyExpandedCanonicals.js<br>aestheticBuilder/*<br>embed-worker/rora_embed_worker.py | trg trg_verse_aesthetics_seed_updated_at | no | none |
| `verse_ambient_state` | 1 | verseArch/ambientRoomState/ambientRoomStateModel.js<br>scripts/probes/hearthGALiveProof.mjs | — | no | none |
| `verse_cadence_runs` | 23 | verseArch/openHoursCadence/cadenceModel.js<br>verseArch/operationalTelemetry/operationalMetricSources.js | — | no | none |
| `verse_cadences` | 4 | verseArch/openHoursCadence/cadenceModel.js<br>verseArch/resourcePacks/resourcePackModel.js<br>verseArch/resources/verseResourceModel.js | fk<- verse_cadence_runs; fk<- verse_prompts; fk<- verse_open_hours_featured_responses | no | none |
| `verse_canonical_similarity_snapshots` | 2 | aestheticBuilder/expand_canonicals.py<br>aestheticBuilder/hotfix_fairycore_ethereal.py | — | no | none |
| `verse_classification_tripwire` | 1 | verseArch/verseModel.js<br>scripts/reclassifyExpandedCanonicals.js<br>embed-worker/rora_embed_worker.py | — | no | none |
| `verse_embedding_jobs` | 66 | verseArch/verseModel.js<br>verseArch/selfVerseMediaFeatures/*<br>roraArch/services/portalOpsService.js<br>scripts/reapStaleEmbedJobs.js<br>embed-worker/rora_embed_worker.py<br>aestheticBuilder/discoverEmergentSeeds.js | fn rora_delete_user_dependents | no | none |
| `verse_explore_engagement_tripwire` | 0 | verseArch/verseModel.js | — | no | none |
| `verse_feed_impressions` | 0 | verseArch/verseModel.js<br>verseArch/selfVerseSignals/selfVerseSignalModel.js | — | no | none |
| `verse_feed_post_features` | 2882 | verseArch/verseModel.js<br>verseArch/seedAssetPromotionService.js<br>verseArch/selfVerseMediaFeatures/*<br>embed-worker/rora_embed_worker.py<br>view verse_builder_feature_sources<br>fn aesthetic_knn_post_ids / aesthetic_related_post_ids | fn aesthetic_knn_post_ids; fn aesthetic_related_post_ids; fn rora_delete_user_dependents; view verse_builder_feature_sources | no | none |
| `verse_feed_score_tripwire` | 0 | verseArch/verseModel.js | — | no | none |
| `verse_global_stats_daily` | 151 | roraArch/models/verseEventModel.js<br>scripts/computeDailyStats.js | — | no | none |
| `verse_hearth_drops` | 3 | verseArch/hearthGA/hearthGAModel.js<br>verseArch/moderationService/moderationContentResolver.js<br>verseArch/operationalTelemetry/operationalMetricSources.js | — | no | none |
| `verse_hearth_pins` | 5 | verseArch/hearthGA/hearthGAModel.js | — | no | none |
| `verse_metadata` | 4 | roraArch/contracts/verseMetadataRegistry.js<br>roraArch/services/recommendationService.js<br>roraArch/services/recommendationConfig.js<br>scripts/backfillVerseVisuals.js<br>scripts/bumpVerseVisualCache.js | fk<- verse_likes | no | none |
| `verse_open_hours_featured_responses` | 1 | verseArch/openHoursGA/openHoursGAModel.js | — | no | none |
| `verse_open_hours_streaks` | 5 | verseArch/openHoursGA/openHoursGAModel.js | — | no | none |
| `verse_pair_stats_daily` | 13 | roraArch/models/verseEventModel.js<br>scripts/computeDailyStats.js | — | no | none |
| `verse_presence_traces` | 6 | verseArch/presenceTrace/presenceTraceModel.js<br>verseArch/moderationService/moderationContentResolver.js<br>verseArch/operationalTelemetry/operationalMetricSources.js | — | no | none |
| `verse_prompt_response_reactions` | 0 | verseArch/promptEngine/promptEngineModel.js | — | no | none |
| `verse_prompt_responses` | 13 | verseArch/promptEngine/promptEngineModel.js<br>verseArch/openHoursGA/openHoursGAModel.js<br>verseArch/openHoursCadence/cadenceModel.js<br>verseArch/moderationService/moderationContentResolver.js | fk<- verse_prompt_response_reactions; fk<- verse_open_hours_featured_responses | no | none |
| `verse_prompts` | 24 | verseArch/promptEngine/promptEngineModel.js<br>verseArch/openHoursGA/openHoursGAModel.js<br>verseArch/openHoursCadence/cadenceModel.js<br>verseArch/templateCompiler/compiler.cjs<br>verseArch/services/verseModerationService.js | fk<- verse_prompt_responses; fk<- verse_open_hours_featured_responses; fk<- verse_open_hours_streaks | no | none |
| `verse_resource_import_runs` | 2 | verseArch/resourcePacks/resourcePackModel.js | — | no | none |
| `verse_seed_embedding_jobs` | 2980 | verseArch/seedAssetModel.js<br>verseArch/selfVerseMediaFeatures/*<br>embed-worker/rora_embed_worker.py | trg trg_verse_seed_embedding_jobs_updated_at | no | none |
| `verse_taste_update_tripwire` | 0 | verseArch/verseModel.js | — | no | none |
| `verse_tracker_tripwire` | 0 | verseArch/verseModel.js | — | no | none |
