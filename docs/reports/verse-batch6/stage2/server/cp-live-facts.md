# Command Panel live facts (O16), 25 Oct 2026

The owner's grant O16 (25 Oct, verbatim: "allow the relay server to run the read-only bundle"), as directive #120. One relay turn, server, `server-continue-after-source` (exec `server-mvofyw0e-cf07h`). The bundle is `docs/reports/verse-batch6/stage2/cp-live-read-bundle.md` on `origin/coord/b6s2-live-read-bundle` (`6dd3e5e9`).

**How it ran:**
- **Credentials.** The backend's existing connection setting was parsed into a local object inside the read process and handed to `pg`. It was never printed, logged, copied or put into the shell environment.
- **Transactions.** **Four** sessions in all: schema probe, bundle, S3 catalog, one follow-up. (Corrected 26 Oct, iMac #805: this said five with "two follow-ups"; only one follow-up ran, and the four receipts in `evidence/o16/` are all of them.) Each was one `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY` with a 30-second statement timeout, and each checked `transaction_read_only = on` before any query (all four answered `on`), then `ROLLBACK`.
- **Railway.** For S3's worker state, the `/health` endpoint and read-only CLI calls: the deployment list, and the live deployment's log searched for four exact heartbeat strings. No variable was read.
- **Nothing else.** No write, DDL, migration, held-media release, restart, environment change or deploy.

**Times (UTC):** schema probe 23:26:21; bundle 23:28:06; S3 catalog 23:29:16; follow-ups 23:31:40; `/health` 23:25.

**What was not recorded:** no message, report or note text; no URLs, storage keys or signed URLs; no profile data. Verse names appear because they are public catalog names.

**Exact queries and sanitized outputs:** `stage2/evidence/o16/` (`bundle.mjs`, `s3-catalog.mjs`, `followup.mjs`, `schema-probe.mjs`, `ro-client.mjs`, `*-results.json`).

The exception ends with this turn; #86/#107 stand again.

**Named Verses** (R0): MyArchive 183, caser 195, Another Lay 211, Reader Alt layout 212, shower 214, anShow 215, my beautiful verse 299, MY HANGOUT SPOT 302, MY LIBLARY 303, Artwork 306, BroadR 313. All active. BroadR is account 30's, the rest account 28's.

## S3 Monitoring: why every check-in is missed (DIAG-02, O14). **Cause found**

| Fact | Evidence |
|---|---|
| The live API **does not run the heartbeat or probe writers**. At start (22 Oct 17:10:43Z) it logged: *"Platform heartbeat and probe writers are DISABLED by DISABLE_PLATFORM_TELEMETRY_WRITERS=1"* | Railway log of the live deployment `5a09f517` (R `9a2ca7cc`), exact-string search. 0 lines for "Platform heartbeat armed", "failed to start" or "write failed" |
| Production replicas last wrote a heartbeat on **3 Sep 19:35Z** (release prefix `af8debbf`). Probes stop at the same tick | `platform_heartbeats`: 3,558 rows, 22 Aug – 26 Sep; 0 in the last 24 h or 7 days; 194 writers |
| The only later rows came from **developer machines** (`local.*`, 16 Sep and 26 Sep) | writer class `local`. That is the false coverage the switch exists to prevent; the switch was not set on those machines |
| The tables are **not** the problem | `service_role` may INSERT/SELECT; primary keys match the upsert (`tick_at, writer_id`); no triggers; RLS on, no policies |
| Production's **reader** also logs failures: "Platform heartbeat earliest-tick read failed" and "Platform probe latest-observation read failed" (errors with no detail) | 1 line each in the last ~4 hours of log. A second, separate issue on the read path (the PostgREST answer isn't logged). Diagnostics then reads `unknown`, which is the honest answer |
| Everything else runs | `/health`: `deployedSha 9a2ca7cc`; 12 essential workers, the poller and drift all `ok` |

**Diagnosis:** the platform's own monitoring is switched off in production by an environment variable. The switch was added on 22 Aug for developer machines (`server.js`, "the one env gate"). Production should never set it, and the code comment says so. The "287 of 287 missed" and "709 hours ago" readings follow from that.

**The fix is the operator's:** remove `DISABLE_PLATFORM_TELEMETRY_WRITERS` from the Railway service at the next release (owner decision; named in the release proposal). After that, the next start should log "Platform heartbeat armed", and new rows should appear within 5 minutes. The read-path failure is then re-checked: it is a release smoke item, not diagnosed further here. No environment change was made.

## W-1 / S16: why works 3485, 3486, 3487 show no picture. **Diagnosed: held for human review**

| Work (Verse) | Cover image | Admission | Screening job |
|---|---|---|---|
| 3485 (anShow 215), 25 Oct 01:01 | image/jpeg, private, `gallery_showcase.work`, bound, `moderation_status removed` | `awaiting_review`; hold `adult_policy_violation`; decided 24 Oct 18:01:50 (14 s after admission); assessment action `hold_review`; no human decision | done, 1 attempt, no error |
| 3486 (anShow 215), 25 Oct 01:03 | the same | `awaiting_review`; `adult_policy_violation`; decided after 34 s | done, 1 attempt |
| 3487 (shower 214), 25 Oct 12:26 | the same | `awaiting_review`; `adult_policy_violation`; decided after 53 s | done, 1 attempt |

(Work timestamps are `rora_posts.created_at`, a timestamp without time zone; the admission times are UTC.)

**Diagnosis:** screening is running and deciding.
- Last 14 days: 2 released (a Hub message and a resource, 24 Oct), 3 held for review (these). 34 admission jobs, all `done`, at most 1 attempt, no errors.
- The automated decision put each image in **human review** for its suitability verdict, so it stays hidden, as designed (O11: human review, no auto-release).

**What would release them:** a person's decision through the existing human-decision path (admin portal), or a refusal. Neither was taken; releasing held media is the owner's call.

**Server finding (CP-05, proposed `LG-S-work-held-01`):** the owner sees "no picture" with no reason.
- **Server:** a work projection for the work's own author should carry the admission view, the same `_moderation` shape as C6-S2-RES-PENDING, without widening anyone else's access.
- **Client:** show "Waiting for a review" on the author's own work.

S16 others:
- held file resources: exactly these three (all work images);
- design-visual admissions since 24 Oct: **none**.

## The other S-items

| S | Fact | Consequence |
|---|---|---|
| S1 | Every live panel stores contract **v2**. Controls with surfaces: Channel Hub 9 (20 Verses), Reader 3 (15), Showcase 1 (9) | consistent per recipe |
| S2 | All 11 named Verses have one active instance with recipe + archetype: Reader `editorial_journal/research_archive`, Showcase `gallery_showcase` (`studio_lookbook` for caser, else `artist_portfolio`), Hub `chat_community/public_community` | none is pinned-legacy |
| S4 | BroadR: 4 works and 4 `content.created` events, but **no publication health write**: only `health.read` (153) and `health.dependency` (6) in 60 days | confirms DIAG-01 live. Fixed in source turn 3 (C6-S2-PUBLISH), not yet deployed |
| S5 | The description lives in `builder_config.description` (8–184 characters where set; empty in 195, 211, 212, 214, 215). No `builder_config.reader.description`, no compiled tagline or recipe subtitle. `builder_config.tagline` is set in 299, 302, 303, 306, 313 | C6-S2-ABOUT: read `description` first, then the tagline |
| S6 | **0** active resources created by anyone other than the Verse owner, in any recipe | O4: "Yours" has nothing to show today |
| S7 | Owner log mostly `owner.recipe.drift.detected` (caser 114, Another Lay 10). Then `resource_created`/`linked`, Studio bound, member joined, starter seeded, service attached, config patched, instance migrated. **No moderator actions** anywhere in the five | LOG-01 wording. `VITE_VARIANT_CONFIG_CORE_ROUTES` is a client build flag, not readable from the database: android's build |
| S8 | Stored setup labels: Reader "Add archive description, **Choose topics**, …" (183, 212, 303); BroadR (313) "Give a work a topic". Showcase: 7 steps ("Add a wall statement … Share the wall") | SETUP-01: labels come from creation time. The corrected copy reaches only new Verses unless the server relabels on read |
| S9 | `verse_engagement_settings` **exists**: 1 row, 0 members-only | the comments setting is live, not a 503 |
| S12 | **No** live Verse defines custom roles; no membership carries one | migration #2 meets no existing holders |
| S13 | **0** reports in Reader or Showcase Verses | O1/O2 queues start empty |
| S14 | **0** channel access requests, **0** grants | — |
| S17 | All 44 live Reader/Hub/Showcase Verses carry the Studio flag on their active instance; **none unbound** | — |
| S22 | Reader: 49 works, **0 views, 0 saves**, 3 with likes. Showcase: 6 works, all with views (12 total, 12 view rows), 0 saves | S22: only Showcase views exist today |
| S25 | Managed images among active resources: 5 Showcase work images (195:1, 214:2, 215:2) and 5 creation visuals (297, 300–303). **No Hub profile images** | the CP-03 guard (turn 1) hides exactly these. Live until deploy |
| S26 | Drift entries: 22 Verses, up to 114 (caser) since July, still 1–3 a day. Reader and Showcase: **recipe definition changed** (stored ≠ live recipe hash). Hub 302: same hash, `missing_starter` rooms/channels. Instances with recorded drift: Hub 15/25, Reader 4/24, Showcase 2/16 | the drift is **real** (a definition change, or starter rooms or channels missing), but it was recorded on every read. Fixed in source turn 2 (C6-S2-DRIFT: only on change), not yet deployed. Activity shows it as `system` (C6-S2-ACT) |
| S27 | caser (195) has 4 resources from 1 July (3 text, 1 file), created by the owner through a **resource-pack import** (provenance: `source_pack_slug`, `source_pack_item_key`, `import_run_id`). None in 214, 215 or 306 | not seeded by the recipe: an owner import. O10 (compatible packs only) applies going forward |

## Limits

- One relay turn, read-only. Aggregates, not a census of every Verse (S1 and S17 cover all live Verses of the three recipes).
- **S3:**
  - the Railway log was searched for exact strings only;
  - **no variable value was read**, so the switch's presence is known only from the API's own startup line;
  - the read-path failure's cause isn't diagnosed.
- **W-1:** the classifier's per-image result (`assessment`) was not copied. Only its decision action and hold reason were.
