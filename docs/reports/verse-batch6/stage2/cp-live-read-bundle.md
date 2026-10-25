# Command Panel live-read bundle (for decision O16; read-only)

**What this is.** The production facts that 18 of the 27 server questions (S1–S27) need. They come from the investigation drafts (logic-a §5, logic-b §5, ux-a §5) and the lead's A16 passes.

**How it runs (recommended).** In the server's **direct session** (Claude Code on rora-Server, outside the relay), under the owner's authority. The server:
1. reviews every query against the live schema first (column and table names may differ from these drafts);
2. runs them **read-only** (a read-only transaction, `SET TRANSACTION READ ONLY`, no writes, no `DATABASE_URL` printed);
3. writes sanitized results to `docs/reports/verse-batch6/stage2/cp-live-facts.md` on its branch.

The results carry, for each query, its text, time, row counts or aggregates, and limits. They must contain no tokens, no raw private message, report or note content, and no signed media URLs.

**Not included and not allowed:** any write, any held-media release, any environment change, any deploy. Directive #86 stays in force for the relay.

**Verse ids (resolve the unnamed ones first):** caser 195, Artwork 306, anShow 215, shower 214. Resolve by name: MY LIBLARY, BroadR, MyArchive, Another Lay, MY HANGOUT SPOT, Reader Alt layout, my beautiful verse. The owner is account 28 (iamnaym0ri); the test member is account 30 (hack3r).

## Queries

| S | Question | Query (draft; adjust to the schema) |
|---|---|---|
| S1 | Stored panel contract per live Verse | `select verse_id, name, compiled_payload->'manifest'->'recipe'->>'key' recipe, compiled_payload->'manifest'->'runtime'->'commandPanel'->>'contractVersion' v, jsonb_path_query_array(compiled_payload->'manifest'->'runtime'->'commandPanel'->'capabilities'->'operationalControls', '$[*] ? (exists(@.surfaces)).key') controls_with_surfaces from verses where compiled_payload->'manifest'->'recipe'->>'key' in ('reader','channel_hub','showcase_wall') order by verse_id;` |
| S2 | Active recipe instance per Verse | `select verse_id, recipe_key, archetype_key, status from verse_recipe_instances where verse_id in (<the nine>);` |
| S3 | **Monitoring:** why check-ins are missed platform-wide (287/287; probes "709–710 hours ago") | The current platform heartbeat and probe rows (newest 20, by time) and the coverage rollup for BroadR and Another Lay. **Plus, from the deployment:** is the heartbeat/probe scheduler deployed and running on Railway (worker list, last run)? Read the worker state only; no restart, no environment change. |
| S4 | Is a Reader first publication observed? | `select * from verse_operational_events where verse_id = <BroadR> order by 1 desc limit 200;` — is there any `publication-writes` health event after a known create? |
| S5 | Description fields | `select verse_id, builder_config->>'description' d, builder_config->'reader'->>'description' rd, builder_config->>'tagline' tl from verses where verse_id in (<the nine>);` |
| S6 | Member-owned resources | `select ri.recipe_key, count(*) from verse_resources r join verses v on v.verse_id=r.verse_id join verse_recipe_instances ri on ri.verse_id=v.verse_id and ri.status='active' where r.status='active' and r.created_by_user_id is distinct from v.owner_user_id group by 1;` |
| S7 | Owner log contents | `select verse_id, action_type, count(*) from verse_owner_audit_events where verse_id in (<BroadR>,195,306,<Another Lay>,<MY LIBLARY>) group by 1,2 order by 1,3 desc;` and whether `VITE_VARIANT_CONFIG_CORE_ROUTES` is on in the live R build (read the deployed build config; don't change it). |
| S8 | Stored setup labels | `select verse_id, jsonb_path_query_array(compiled_payload, '$.manifest.recipe.firstRunTasks[*].label') from verses where verse_id in (<the seven Reader/Showcase>);` |
| S9 | Engagement settings table | Does `verse_engagement_settings` exist? `select count(*) from verse_engagement_settings;` |
| S12 | Custom roles in use | `select verse_id, jsonb_array_length(governance->'roles') from verses where jsonb_typeof(governance->'roles')='array' and jsonb_array_length(governance->'roles')>0;` and `select verse_id, metadata->>'custom_role' role, count(*) from verse_memberships where metadata ? 'custom_role' group by 1,2;` |
| S13 | Reports nobody can read | `select v.verse_id, v.compiled_payload->'manifest'->'recipe'->>'key' recipe, r.status, r.reporter_type, count(*) from verse_moderation_reports r join verses v on v.verse_id=r.verse_id where v.compiled_payload->'manifest'->'recipe'->>'key' in ('reader','showcase_wall') group by 1,2,3,4 order by 1;` (counts only; no report text) |
| S14 | Access requests and grants | `select verse_id, status, count(*) from verse_channel_access_requests group by 1,2;` and `select verse_id, status, count(*) from verse_chat_channel_grants group by 1,2;` |
| S16 | Held media | Held file resources by type and admission state: `select v.verse_id, r.resource_type, r.mime_type, r.metadata->'mediaAdmission'->>'state' admission, count(*) from verse_resources r join verses v on v.verse_id=r.verse_id where r.moderation_status='removed' and r.metadata ? 'mediaAdmission' group by 1,2,3,4 order by 1;`. Plus: the admission rows for works **3485, 3486, 3487** (state, hold stage, timestamps); the design-visual admissions since 24 Oct by state; whether the screening worker is running and releasing. **No release, no change.** |
| S17 | Design Studio bindings beyond the seven checked on the A16 (all bound) | The Studio descriptor per live Reader/Channel Hub/Showcase Verse; list any unbound one. |
| S22 | Per-work measures | Does any table or column hold per-work views, appreciations or saves for Reader or Showcase works? (schema read; counts only) |
| S25 | Managed images in the library | `select v.verse_id, r.metadata->>'authority' authority, r.resource_type, count(*) from verse_resources r join verses v on v.verse_id=r.verse_id where r.status='active' and (r.metadata->>'authority' in ('gallery_showcase.work','channel_hub.profile') or r.title in ('Showcase work image','Verse hero image','Profile avatar','Profile banner')) group by 1,2,3;` (adjust to where the authority is stored) |
| S26 | The recipe drift detector | `select verse_id, count(*), min(created_at), max(created_at) from verse_owner_audit_events where summary like 'Recipe drift detected%' group by 1 order by 2 desc limit 30;` and one sample row's metadata per recipe (no private content). Does the drift reflect a real manifest/live-state difference? |
| S27 | Starter notes in Showcase Verses | `select v.verse_id, r.title, r.created_at from verse_resources r join verses v on v.verse_id=r.verse_id where v.verse_id in (195,306,215,214) and r.created_at < '2026-08-01' order by 1;` and where they came from (seed, pack import or recompile). |

**Code-only questions** (no live read; the server answers them from source, tests and a disposable Postgres in the relay): S10, S11, S15, S18, S19, S20, S21, S23, S24.
