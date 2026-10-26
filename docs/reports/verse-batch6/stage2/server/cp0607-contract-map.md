# CP-06 / CP-07 contract map: Overview, Insights, Health, Activity, Setup, About; recipe controls and Main boundaries (server, 26 Oct 2026, turn 29)

For android's client increment 4 (brief §3 CP-06, CP-07). Every CP-06/07 register row with a server dependency is listed with its contract, routes, fixtures, proof and state.
- Contracts are in `docs/reports/verse-batch6/contracts.md`.
- Fixtures are in `shared/contracts/verseCommandPanel/v1/fixtures/`.
- Proof kinds:
  - **I**: route or service over in-memory tables;
  - **I-PG**: real handlers on a disposable Postgres;
  - **C**: code read.
- **Branch state:** code at `f42ddca0` (declarations), `900ee608` (CP-06) and `507acbd8` (tests), turn 29, prepared on the branch. It is **not yet a published source**: android's CP-05 round builds on `ca65adb0`. It ships with my CP-05 round-contract.

## CP-06 rows with a server dependency

| Register ID | What the client needs | Contract | Route(s) | Fixtures | Server proof | State |
|---|---|---|---|---|---|---|
| **LG-ALL-HOME-01** · UX-ALL-HOME-01 (Home gauges) | Recipe-applicable gauges only; never a 0 for something the recipe can't have | C6-S2-METRIC-NA (+ S2-25: posts) | `GET /verses/:id/operational-telemetry?scope=analytics&window=…` | `insights.reader`, `insights.showcase`, `insights.channel-hub` (new) | I `verseB6S2Increment4` INSIGHTS; turn 3 N/A | **done** (S2-25 adds posts) |
| **LG-ALL-HOME-02** (Quick Access / "Needs your attention") | Each attention item maps to a real destination | (map below) | the same read, plus `recipeState.setup_summary` | as above | C: every recipe declares `moderation` (compiled sections below) | **contract settled**; the item list is client (A) |
| LG-ALL-HOME-02b (Home reads analytics without a capability gate) | Don't fetch what the tier may not see | (existing) | the read answers `403 "This actor cannot read these metrics"` without `verse.analytics.view` | none | C `operationalTelemetryRoutes.js` | client (A): gate the fetch on `analytics.view`, as Analytics already does |
| **LG-ALL-INS-01** · UX-ALL-INS-01 · LG-R/C-ANA-01 (Insights / Analytics; O15) | One number per idea, in the recipe's words; a fixture from the real serializer | **C6-S2-INSIGHTS** (new), C6-S2-METRIC-NA | the same read (Insights and Analytics both read it; O15 merges the pages) | `insights.*` (3, new) | I INSIGHTS 3/3 (real sources and serializer) | **source-fixed** this turn: Reader/Showcase "Posts" → `not_applicable`; "Likes on works"; "Channel requests waiting" |
| **LG-ALL-DIAG-02** · LG-ALL-DIAG-01 · UX-ALL-DIAG-01 (Health, O14) | Availability **and** freshness; a stale read is never "fine" | C6-S2-HEALTH, C6-S2-PUBLISH | `…/operational-telemetry?scope=diagnostics` → `health.summary` | `health.summary.fine`, `.stale`, `.outage` | I HEALTH (turn 3) | **done**. Live cause S3: the writers are disabled by `DISABLE_PLATFORM_TELEMETRY_WRITERS=1` (release item E1, operator). The read-path warnings in the live log are undiagnosed (limit) |
| **LG-ALL-LOG-01** · **LG-ALL-LOG-02** · UX-ALL-LOGS-01/02 (Activity, S26) | Authored events (actor, action, target, time); system events in a technical view; drift recorded only when it changes | C6-S2-ACT, C6-S2-DRIFT | `GET /verses/:id/admin/audit` (owner) → `activity.kind` | none | I (turn 2) | **done**. Owner config saves through `/admin/config` are recorded (`owner.config.patched`); Config Core routes are dormant client-side (`VITE_VARIANT_CONFIG_CORE_ROUTES` unset). **Disposition:** moderator actions live in member history (C6-S2-GOV-HISTORY) and the Reports queue (C6-S2-GOV-REPORTS), not in this log. Title it "Changes to this Verse", not "what you and your moderators have done" (client) |
| **LG-ALL-SETUP-01 / -01m / -02 / -03** · UX-ALL-SET-01/02 · LG-C-SET-02 | Applicable steps, current labels, a true count; moderators see no false checklist | **C6-S2-SETUP-SUMMARY** (new), C6-S2-SETUP-SCOPE | `GET /verses/:id/recipeState` → `setup_progress` (owner; current `label` and `commandId` per row) and `setup_summary {total, done, remaining, unknown, steps}` (owner; `null` for others) | none (route test) | I SETUP 5/5 (real handler, real Hub compile) | **source-fixed** this turn (count). Labels: `setup_progress` already carries current copy for Reader and Showcase; stored `firstRunTasks` labels are refreshed for existing Verses by item 14. Client: use `setup_summary.remaining` and the rows' labels |
| **LG-ALL-AUD-07** · UX-ALL-AUD-02 (About, S5) | Where About's text comes from | C6-S2-ABOUT | `POST /verses/enter/:verseId` projection | none | C, live S5 | **done** |
| **LG-ALL-TERM-04** ("View Verse info", S24) | Its replacement | (fact) | none: point it at the panel's About page. The legacy `/verse/:slug/settings` is the per-viewer settings block | none | I (turn 3, TERM-04) | **client** (destination); no server change |
| LG-ALL-AUD-02 (Your access) | Capabilities per tier | (existing `verseActor` / manifest) | none new | none | C | client (A) |
| LG-C-recipe-03 (Channel activity) | `data.summary.metrics` | C6-S2-CHA | `GET …/channels/:channelId/analytics` | `channel.analytics.summary.ok`, `.read-failed` | I (turn 1) | **done** (client read path) |
| LG-ALL-HOME-03 ("Comments: members only") | Scope and refusal copy | (existing engagement settings; S9 live: table exists) | existing | none | C | client (A, O5/O18) |
| S22 ("Top works / most viewed") | Only if data exists | (fact) | none | none | live S22: Showcase views exist, Reader none | owner rule S22: Showcase may show views; Reader may not |

### "Needs your attention": items and their destinations

| Item | Source | Recipes | Destination (section) | Who |
|---|---|---|---|---|
| Reports needing you | `moderation.reports.actionable` | all three: every compiled manifest declares `moderation: available` (Showcase S2-17, Reader shared Reports O2). Existing Showcase manifests get it through item 14 | Moderation › Reports | operators with `verse.moderation.review` |
| Channel requests waiting | `platform.access_requests.pending` | Channel Hub only (`not_applicable` elsewhere) | Members › Channel access (O9) | owner (`verse.settings.manage`) |
| Setup steps left | `recipeState.setup_summary.remaining` | all three | Setup | owner only (`null` otherwise) |
| Your uploads being checked | `GET …/resources` `pendingMine` / `pendingMineState` | all three | Resources | the uploader |

Nothing else is an attention item. A gauge with no destination is shown as a number, never as "needs you".

## CP-07 rows with a server dependency

| Register ID | What the client needs | Contract | Route(s) | Fixtures | Server proof | State |
|---|---|---|---|---|---|---|
| **LG-C-recipe-05** (Content and identity raises the keyboard) | No `autoFocus` in the declared Create room / Create channel forms | **C6-S2-DECL (applied)** | compiled manifest | **`cp07.manifest-capabilities`** (new: existing vs new) | `verseB6S2DeclarationDeltaCheck` **14/14** (Hub 2 → 0; item-14 refresh path) | **source-fixed** (server); client: ignore `autoFocus` on a page with several forms |
| **LG-S-recipe-02** (statement, works, series, featured, materials, share; O13) | Panel entries into the wall's own operations | **C6-S2-DECL (applied)** | compiled manifest: `wall-identity` (`showcase:edit-statement`, `showcase:share-wall`), `works` "Works, series and featured" (`showcase:open-works`, `showcase:open-sets`), `materials` (`showcase:open-materials`, `showcase:add-material`). The writes behind them are unchanged: statement `PATCH /verses/:id/admin/config {builder_config:{tagline}}`; work edit and series label `PATCH …/showcase/works/:workId`; featured `POST …/showcase/works/:workId/feature`; share `POST …/showcase/share`; materials = Resources | `cp07.manifest-capabilities` | delta check 14/14; **I-PG** `showcaseWorkMutationPgProof` **26/26** (authority, CAS, replay, one Featured under concurrency); I-PG `verseB6S2AdminConfigRoutePgProof` (config route) | **source-fixed** (server); client: the links return to the panel |
| **LG-R-recipe-02** (Edit archive identity) | Truthful receipts for two separate writes | (existing) | `PATCH /verses/:id/admin/config {builder_config:{reader:{displayName, description}}}` (recorded as `owner.config.patched`) **and** `PUT …/reader/notes` (C6-S2-RNOTES, `422 content_refused`) | none | C | **contract settled**: two authorities, not one atomic write. Each answers its own refusal (4xx with a message); word a 4xx as refused, never "could not be confirmed" (S2-CF-02, client) |
| LG-R-recipe-03 (curator profile) | Favourites saveable; notes screened | C6-S2-RFAV, C6-S2-RNOTES | `PATCH …/reader/curator/me`, `PUT …/reader/curator/favourites` | none | I-PG Reader curator 6/6 (turn 14) | done |
| LG-C-recipe-01 · UX-C-recipe-01/04 (rooms and channels → task pages) | Create, edit, archive, permissions | (existing declared forms) | room and channel routes (declared submit endpoints) | none | I-PG panel writes (turn 10: create, rename, policy, refusals) | done (server); client: list → focused task pages, Save above the keyboard |
| Hub pending access | Approve, decline, withdraw; exact grant read | C6-S2-GOV-ACCESS | `…/channels/:channelId/accessRequests`, `…/access/grants/:grantId` | (CP-04) | I-PG panel writes **X0–X11** (turn 25) | done |
| LG-R-recipe-01 / LG-S-recipe-01 (publish / add a work) | Creation | (existing) | `POST /verses/aesthetic/posts/create`; `POST …/showcase/works` | none | I-PG `verseB6S2WorkCreatePgProof` W1–W5 (turn 13) | done (service); route layer limit stands (cp09 inventory) |
| LG-R-HAND-01 / LG-S-HAND-01 (hand-offs return to the panel) | none | none | none | none | none | client |
| UX-R/S-recipe-03, LG-R-recipe-04 (moderator recipe pages) | Capability per tier | (manifest capabilities) | none | none | C | client |
| **Main effects** (Overview, Look Into, previews, share, Library) | Through existing interfaces only | C6-MAIN (Stage 1) | unchanged this batch: no Main route or projection changed in turns 26–29 | none | Stage 1 proofs carry | **no change**; a statement (tagline) or archive identity edit reaches Main through the existing Verse card projection |

## Compiled sections per recipe (new Verses; existing ones after item 14)

| Recipe | Sections available | not_applicable |
|---|---|---|
| Reader | overview, insights, logs, resources, recipe, analytics, members, moderation, design, setup, diagnostics | support |
| Showcase | the same minus analytics | analytics, support |
| Channel Hub | as Reader | support |

## Deferred, with disposition

| ID | Why not now | Disposition |
|---|---|---|
| **SR-ORPHAN-VIS-01** (a replaced creation visual's earlier managed row stays stored) | Not small: removing it deletes bytes, and the earlier image may still be referenced by an earlier config revision (rollback). It needs reference fencing on the Design side | **deferred-with-disposition**: harmless today (unlisted; generic routes refuse it, C6-S2-RES-MANAGED). A Design-side cleanup with a reference check, after Stage 2 |
| Activity: moderator actions in the owner's log | A second stream merged with the owner log needs a new paging contract | **deferred-with-disposition**: shown where they act (member history, Reports). The page title says what the log holds |
| S3 read-path warnings (`earliest-tick` / `latest-observation` read failed, live log) | Needs production evidence (#107) | named in the release smoke: after E1, a Health read must show `monitoring.current` |
