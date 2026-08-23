---
doc_key: panel_layout_pass_report
date: 2026-08-22
status: production-data-fixed_code-ready_pending-deploy
---

# Command Panel layout, density, and missing-controls pass

## Outcome and status taxonomy

This pass found three different deployment stories, not one:

| Item | Status | Outcome |
|---|---|---|
| Recipe Controls | **Fixed in production** | The live compiler was correct, but 38 active canonical Verse projections were stale. Their Command Panel projections were refreshed atomically and all 38 now carry controls. |
| Unsupported `slow` choice | **Fixed in production data; code deployment deferred** | The repaired Channel Hub form revealed a choice the authority does not enforce. It was removed from all 13 live Channel Hub projections and from the local compiler; deploying that compiler change makes the repair durable across future recompiles. |
| Member settings surface | **Fixed locally; deployment deferred** | The deployed panel always mounted operator sections and telemetry. The local implementation now renders a small member settings surface with no operator fetch or denial state. |
| Service placement | **Fixed locally; deployment deferred** | The deployed frontend hard-codes services under Insights and the deployed service response has no placement metadata. Declarations, response contract, and frontend section filtering are fixed together. |
| Request-backed control sources | **Fixed locally; deployment deferred** | Each surface now fetches only the sources it references, and request query allowlists survive frontend normalization. This removes duplicate request fan-out and restores declared queue filtering. |
| Verse archive and member leave | **Fixed locally; deployment deferred** | Existing lifecycle authorities are now reachable with typed, confirmed panel controls. |
| Diagnostics/history/layout/tone | **Fixed locally; deployment deferred** | Information remains available, but the first screen is smaller, history is gridded, provenance is disclosed, and secondary type has a measured 12 px floor. |
| Visitor panel | **Partially fixed / live route unproven** | A defensive visitor information shell exists locally. Current public/unlisted visitor routes do not mount the self-Verse launcher, while authenticated outsider samples are invite-only and cannot enter. |
| Cooldown, Verse-wide write-disable/read-only, delete, panel-off writer | **Deferred by design** | These do not have complete enforcement/lifecycle authorities. No intent-only controls were added. |
| Full repository lint | **Audit mismatch** | Changed frontend files lint clean apart from pre-existing Fast Refresh warnings; the full repo still has unrelated errors listed in §G. |

No application code was deployed in this pass. The production database repair was performed because the repository instructions explicitly direct small/medium Supabase changes to the live database. Local frontend/backend changes still require the normal paired deployment before they can be claimed on `rorasocial.com`.

## A — What was actually deployed

### A1. Deployment identity

At investigation time the deployed backend SHA, local `HEAD`, and `origin/main` were all:

`48ed822d736fcf03259c8847f2ec0601c5f9bc5b`

That rules out a simple “local commit exists but production is one commit behind” explanation.

### A2. Why Recipe Controls was empty

The current compiler generated operational controls for all seven recipes, but the production inventory initially showed:

- 51 active Verses total;
- 38 active, non-predefined canonical recipe Verses;
- 0/38 stored Command Panel projections with `operationalControls`;
- seven distinct recipe keys represented.

The UI derived rows from the stored `compiled_payload`, not from a fresh compiler run. Prior reports counted declarations/fresh compiler output and never proved the active stored projection or rendered DOM. The empty state was therefore real even while contract tests were green.

The repair driver in `backend-logic/scripts/refreshActiveCommandPanelManifests.mjs` compiles and validates every candidate before a single serializable transaction, locks the exact Verse/config rows, compare-and-sets the known revisions/hashes, and changes only `/manifest/runtime/commandPanel`. It then verifies the full set and either commits all rows or none.

Production apply result:

- initial apply: 38/38 projections changed;
- post-apply: 38/38 with operational controls, 0 version-stamp mismatches;
- follow-up after removing unsupported `slow`: 13 Channel Hub projections changed, 25 others already current;
- final read-only proof: 13 active Channel Hub projections, 0 containing a `slow` control option.
- closure plan: 38 targets, 38 already current, 0 requiring refresh.

The live rows are correct now. Because application code was not deployed, the production compiler still needs the paired backend deployment before a future production recompile can be assumed to preserve the `slow` removal.

The deployed owner screenshots now show real rows in every recipe, including [Channel Hub](panel-layout-pass-evidence/production-after-manifest/production-after-manifest-channel_hub-owner-desktop-recipe.png), [Hearth](panel-layout-pass-evidence/production-after-manifest/production-after-manifest-hearth-owner-desktop-recipe.png), [Open Hours](panel-layout-pass-evidence/production-after-manifest/production-after-manifest-open_hours-owner-desktop-recipe.png), [Reader](panel-layout-pass-evidence/production-after-manifest/production-after-manifest-reader-owner-desktop-recipe.png), [Showcase](panel-layout-pass-evidence/production-after-manifest/production-after-manifest-showcase_wall-owner-desktop-recipe.png), [Collection Atlas](panel-layout-pass-evidence/production-after-manifest/production-after-manifest-collection_atlas-owner-desktop-recipe.png), and [Discovery Loop](panel-layout-pass-evidence/production-after-manifest/production-after-manifest-discovery_loop-owner-desktop-recipe.png).

### A3. Why service placement and the member surface were absent

These were source mismatches at the audited SHA:

- service declarations and service-outlet responses had no panel placement field;
- Insights explicitly mounted the attached-services surface;
- the operator section resolver and telemetry hook ran for every tier;
- Phase 6 derived a tier and changed a launcher label, but did not swap the section content;
- the launcher still contained a defensive `enabled=false` suppression path despite Exit Verse living inside the panel (the compiler already refuses that declaration for a self-Verse).

The prior reports described an intended outcome, not a deployed/rendered one. [The member before screenshot](panel-layout-pass-evidence/before/before-channel_hub-member-desktop-overview.png) is the decisive evidence: an operator rail, a red 403-derived box, and a retry that could never succeed.

### A4. Why a request-backed control could remain loading

The declarative renderer originally handed every mounted control surface the complete `optionSources` list. `useDeclaredSources` then fetched every request-backed source in that list, whether the surface referenced it or not. In Channel Hub Moderation, independent report, restricted-channel and queue surfaces could therefore fan out duplicate restricted-channel and moderation-queue requests. Browser verification surfaced this as an intermittent restricted-channel `Loading…` that could outlive a 60-second evidence settle window.

The same inspection found that `readOptionSources` dropped the compiler-validated `query` allowlist. A queue surface could build its declared `status` binding, but the source no longer knew that `status` was allowed onto the query string.

The frontend now derives source dependencies only from `subject.source`, `rows.source` and field `optionsFrom` references, filters descriptors before the fetch hook, and preserves the normalized query list. The operations contract proves both properties; the final 213-section browser pass has zero unresolved loaders.

## B — Diagnosis across recipes, tiers, and sections

### B1. Live inventory, not a fabricated 231-cell matrix

The requested theoretical matrix is 11 sections × 7 recipes × 3 tiers. The production inventory cannot supply every cell for the audit actor:

| Tier/relationship | Live recipe coverage for the audit actor | What could be opened |
|---|---|---|
| Owner/operator | All seven recipes | Full panel; all visible sections captured at 1440×900, 1024×768, and 390×844. |
| Ordinary member | Channel Hub, Reader, Showcase | Deployed before-state and local after-state captured. No member relationship exists for the other four recipe families. |
| Authenticated visitor/outsider | Samples exist mainly on invite-only Verses | The route refuses entry before a self-Verse panel can mount. |
| Anonymous visitor | Public/unlisted Channel Hub, Reader, Showcase | The public recipe surface opens, but no self-Verse launcher/panel is mounted at any viewport. |

The gap is reported rather than filled with mocked screenshots. [Anonymous visitor evidence](panel-layout-pass-evidence/local-after-visitors-sweep.json) records nine route/viewport cases and the corresponding [Channel Hub desktop route](panel-layout-pass-evidence/local-after-visitors/local-after-visitors-channel_hub-visitor-desktop-no-panel.png), [Reader desktop route](panel-layout-pass-evidence/local-after-visitors/local-after-visitors-reader-visitor-desktop-no-panel.png), and [Showcase desktop route](panel-layout-pass-evidence/local-after-visitors/local-after-visitors-showcase_wall-visitor-desktop-no-panel.png).

### B2. Recipe Controls matrix

Fresh and repaired per-instance control declarations are:

| Recipe | Active canonical Verses | Groups per Verse | Command IDs per Verse | Deployed result |
|---|---:|---:|---:|---|
| Channel Hub | 13 | 9 | 13 | Room/channel create/edit/archive, policies, access requests, and related controls render. |
| Hearth | 1 | 5 | 7 | Room state and drop-governance navigation controls render. |
| Open Hours | 4 | 5 | 7 | Cadence and ritual response controls render. |
| Reader | 12 | 3 | 4 | Publishing and archive-identity controls render. |
| Showcase | 6 | 1 | 1 | New-work publishing navigation renders. |
| Collection Atlas | 1 | 2 | 2 | Entry publishing and organization controls render. |
| Discovery Loop | 1 | 2 | 3 | Publishing, feature, and starter-material controls render. |

The deployed production after-sweep contains 39 recipe/relation/viewport records and is marked complete: [production-after-manifest-sweep.json](panel-layout-pass-evidence/production-after-manifest-sweep.json). The older diagnostic `controlRows: 0` in that file is an instrumentation mismatch: the harness queried obsolete role names while screenshot text and DOM showed the controls. The selector was corrected to count actual `control-surface` and command-row elements; §H records this explicitly.

### B3. Section/tier outcome matrix

Tiering remains capability-derived. Recipe identifiers do not appear in panel code.

| Section | Operator | Member | Visitor defensive shell |
|---|---|---|---|
| Verse Home / You & this Verse / About | Operator snapshot and actions | Account, membership, Verse identity/owner, positive capabilities, report and leave | Public Verse identity and owner facts |
| Insights | Same operator content, compact history | Absent | Absent |
| Resources | Verse library and management | **Your resources**, filtered to resources created by the current user/subaccount | Absent |
| Recipe Controls | Recipe-declared controls plus Verse lifecycle | Absent | Absent |
| Analytics | Operator metrics plus analytics services | Absent | Absent |
| Support | Same capability/recipe result; currently not applicable in live recipes | Absent | Absent |
| Members / People | Operator roster, roles, invites and member controls | Readable member directory | Absent |
| Moderation | Operator queues/controls plus moderation services | Absent; reporting is a real action in the member overview | Absent |
| Design | Operator design command | Absent | Absent |
| Setup | Operator checklist, pins, invites | Absent | Absent |
| Diagnostics | Operator telemetry, checks, claims and disclosed provenance | Absent; no authorization request is made | Absent |
| Header | Exit Verse always available | Exit Verse always available | Exit available if this defensive panel is ever mounted |

Every member rail item has useful content. There are no disabled operator rows, no empty operator sections, and no red “not permitted” treatment.

## C — Placement and content fixes

### C1. Service attach placement

`panelSection` is now an optional schema-v1 declaration field with two valid values: `moderation` and `analytics`. Moderation and interpretation declarations set it; the service outlet copies it into attached and available response records. The frontend mounts a generic placement-filtered service component in Moderation and Analytics and removes service rendering from Insights.

Compatibility behavior is deliberate: an old backend response with no placement is omitted rather than guessed from a service key. Frontend and backend must therefore deploy together. Production currently has zero service bindings, and the backend placement change is not deployed, so a live attach/pause/detach screenshot remains **unproven**, not silently claimed from contract tests.

Request-backed control descriptors use the same compatibility rule: only a source explicitly referenced by a surface is resolved. Request query parameters remain an allowlist transported from the compiler; arbitrary query keys still cannot reach the wire.

### Capability inventory

| Class | Capability | Result/location |
|---|---|---|
| Exists and exposed | Recipe operations | Recipe Controls, with in-panel forms or rows that explicitly say when they navigate to the recipe surface. |
| Exists and exposed | Channel write/read policies and announcement-only posting | Channel create/edit forms in Recipe Controls; enforced by the channel authority. |
| Exists and exposed | Custom roles, member moderation, invites | Members. |
| Exists and exposed | Resources, moderation/reporting, analytics, design, setup | Their corresponding operator sections. |
| Existed but was not exposed | Verse archive | New owner-only, confirmed control at the top of Recipe Controls; existing `POST /verses/:id/archive`; reversible through existing main settings restore. |
| Existed but was not exposed in the member panel | Leave Verse | New confirmed member action using existing `POST /rora/main/verses/leave`; the existing 30-day retained-data lifecycle is stated before confirmation. |
| Exists with a different lifecycle surface | Restore archived Verse | Already reachable in main Verse settings. An archived Verse cannot open its in-Verse panel, so duplicating restore there would be unreachable. |
| Internal-only lifecycle | Discard failed/rerolled generation | Server workflow, not a general owner delete authority; not exposed. |
| Does not exist end to end | Cooldown/slow mode | No setting writer plus send-path enforcement. A misleading `slow` option found during this pass was removed instead of made to store intent. |
| Does not exist end to end | Verse-wide write-disable/read-only | Channel policy exists; Verse-wide enforcement would require every writer/database function to honor one authority. No fake switch added. |
| Does not exist | General permanent Verse delete | Product lifecycle is archive/restore; discard is not equivalent. No delete button added. |
| Does not exist | Owner-writable self-Verse panel-off control | A recipe declaration writer exists, but the compiler correctly refuses `false` for a self-Verse because it conflicts with the only Exit path. The redundant launcher suppression path was removed. |
| Incomplete authority/consumer | Owner maintenance posture | Reserved/view-only and not fully consumed downstream. No owner control added. |

## C2 — Member and visitor surfaces

### Member implementation

The local member panel is a settings surface, not a filtered operator console:

- settings glyph and “Verse settings” heading;
- **You & this Verse**: profile/account identity, membership state/role/joined date, Verse name/description/recipe label, owner, access, member count, and only positive capabilities;
- **Your resources**: current-user/subaccount-created resources only, with neutral read-only wording;
- **People**: the usable roster, without owner moderation controls;
- real Report this Verse action;
- typed, confirmed Leave this Verse action and a visible Exit Verse header control.

[Before](panel-layout-pass-evidence/before/before-channel_hub-member-desktop-overview.png) and [local after](panel-layout-pass-evidence/local-after-members-fixed-desktop/local-after-members-fixed-desktop-channel_hub-member-desktop-overview.png) show the content swap directly. The final phone evidence has zero sub-12 px text, zero overflow, zero permission copy, and zero leaked controls: [JSON](panel-layout-pass-evidence/local-after-channel-member-phone-typefloor-sweep.json) and [screenshot](panel-layout-pass-evidence/local-after-channel-member-phone-typefloor/local-after-channel-member-phone-typefloor-channel_hub-member-phone-overview.png).

The original 403 appeared because `CommandPanelBlock` correctly computed `member` but still resolved the operator rail and mounted the operator telemetry hook. The fix prevents those requests rather than restyling their denial. A later browser pass also caught contract controls leaking beneath member Overview/People; operator-only control rendering is now explicitly gated and regression-tested.

One member need still has no honest provider: there is no member-readable, Verse-specific “is this Verse working?” endpoint. The existing diagnostics authority reports platform-wide/shared-substrate observations and is operator-gated; a successfully loaded route proves only that this page opened. Diagnostics is therefore absent instead of presenting a 403 or strengthening a platform check into a Verse-health claim. A future member status surface needs its own narrowly scoped read model and a non-moderation “report a technical problem” path.

### Visitor decision

The local code retains a one-section **About this Verse** visitor shell as a defensive outcome. The live routing model currently makes that tier unreachable inside the self-Verse runtime:

- authenticated outsiders selected by the inventory are generally invite-only and are stopped at the route boundary;
- anonymous visitors to public/unlisted recipe URLs use public recipe surfaces with no self-Verse launcher.

That routing behavior may be intentional. This pass does not widen access merely to make a panel screenshot possible. Visitor in-panel presentation is therefore **implemented but not live-proven**.

## D — Layout and density

### D1. Measured floor and overflow

The first instrumented deployed sweep found 3,462 sub-12 px text-node observations across 270 captured sections and multiple descendant overflows. The first local owner reduction revealed that a nominal `0.75rem` override was only 11.25 px under the operator shell's 15 px root.

The final rule uses an actual `12px` floor for secondary/operator selectors while leaving titles and primary values larger. A focused Channel Hub desktop proof now reports:

- 10 visible sections;
- 15 operational control surfaces/rows;
- 1 Verse lifecycle control;
- 0 sub-12 px text nodes;
- 0 descendant horizontal overflows;
- 0 permission-error copy;
- 0 browser/navigation errors.

Evidence: [local-after-channel-owner-desktop-final-sweep.json](panel-layout-pass-evidence/local-after-channel-owner-desktop-final-sweep.json).

The authoritative v12 pass, against the final local frontend and the production API, recorded:

| Viewport | Samples | Captured sections | Screenshots | Controls | Lifecycle | Sub-12 px | Overflow | Denial copy | Loaders | Nav mismatch | Errors |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop 1440×900 | 13 | 71 | 74 | 51 | 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| Tablet 1024×768 | 13 | 71 | 74 | 51 | 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| Phone 390×844 | 13 | 71 | 74 | 51 | 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **39** | **213** | **222** | **153** | **21** | **0** | **0** | **0** | **0** | **0** | **0** |

All three member samples per viewport had zero operational controls. All three authenticated visitor samples per viewport truthfully recorded the `no-self-verse-launcher` route boundary.

The full tablet matrix found two issues that the focused Channel Hub pass missed: member fact labels/subheads still computed to 11.25 px, and long Discovery descriptions could collapse their label column to 17–27 px. Exact 12 px declarations and bounded/wrapping grid tracks fixed both before v12. The harness also now proves one matching active navigation item per screenshot and centers horizontal phone tabs; this prevents a transition or off-screen tab from being mistaken for the captured state.

### D2. Per-section presentation changes

| Section/set | Change |
|---|---|
| Insights history | Responsive `auto-fit` grid. Two-point series become two numeric summary cells; short series use compact plots; retained series keep all points. |
| Diagnostics | Provenance and probe detail move behind disclosures; history series are individually collapsible; point lists have bounded internal height. No information field was removed. |
| Health history | Internal observations use two columns (one on phone) so a card cannot overflow its grid track. |
| Analytics metrics | Minimum useful card width and wrapping replace clipped unavailable/long values. |
| Resources | Narrow list rows use title/date on the first line and tags beneath; phone uses a two-column icon/content row. |
| Member settings | Cards use an auto-fit grid on desktop and a single column on phone; actions become full-width touch targets on phone. |
| Lifecycle | Destructive action is visually separate, explanatory, and stacked on phone. |
| All metadata | Known rail, label, badge, time, provenance, resource, setup, member, telemetry and diagnostics selectors have a measured 12 px floor. |

The section may still scroll when its actual information is longer than one viewport. The first screen now establishes the hierarchy, and dense histories/provenance no longer force every detail open at once.

## E — Wording

| Before | After |
|---|---|
| “Activity we recorded” | “Recorded activity” |
| “Everything we've kept” | “Retained history” |
| “Were we watching?” | “Monitoring coverage” |
| “Problems we recorded” | “Recorded problems” |
| “We couldn't read the automatic check results.” | “Automatic check results could not be read.” |
| “Things we watch for” | “Conditions monitored” |
| “Plain facts. We don't turn these into a score.” | “Raw measures; no score is calculated.” |
| “How old a check can be before we stop trusting it for this” | “Oldest check trusted for this claim” |

Coverage, freshness, substrate scope, non-summability, retention bounds, and “not a Verse health verdict” qualifiers remain intact. No shortened label upgrades a partial/observed/platform-wide fact into a stronger claim. Remaining `we`/`our` matches in the touched frontend files are developer comments, not rendered copy.

The neutral operational-telemetry labels added at the end of this pass are backend code and will remain old in local-frontend/production-backend screenshots until deployment; their source and contract tests are the available pre-deploy evidence.

## F — What was not built

- No cooldown/slow-mode enforcement. It requires a canonical duration writer, publication, shared server send-boundary check, client affordance, concurrency/rate semantics, and tests that attempt a second write and see it refused.
- No Verse-wide read-only/write-disable. It requires one shared authority observed by every content writer and any database function that can bypass service code.
- No permanent delete. The existing product lifecycle is reversible archive/restore; a destructive retention/deletion policy and authority would be a separate product/security project.
- No owner panel-off control. Self-Verse navigation seals browser Back and depends on panel Exit; the compiler correctly refuses a recipe-level opt-out because hiding the launcher can trap a user.
- No user-writable maintenance posture. Existing posture fields are reserved/view-only and downstream consumption is incomplete.
- No synthetic member/visitor production relationships were created for retired recipes just to fill screenshot cells.

## G — Verification and what remains unproven

### Production evidence

- [Complete before sweep](panel-layout-pass-evidence/before-sweep.json): 39 live recipe/relation/viewport samples and 279 screenshots.
- [Complete post-manifest production sweep](panel-layout-pass-evidence/production-after-manifest-sweep.json): 39 samples and 267 screenshots; real Recipe Controls rendered in all seven recipes.
- [Final deployed Channel Hub proof](panel-layout-pass-evidence/production-after-manifest-final-channel-sweep.json): one owner sample, 10 sections/screenshots, 15 real control surfaces/rows, and no unresolved loader, denial, browser or navigation-state error. [Recipe Controls screenshot](panel-layout-pass-evidence/production-after-manifest-final-channel/production-after-manifest-final-channel-channel_hub-owner-desktop-recipe.png).
- Direct production projection verification: 38/38 active canonical rows with controls, 0 stamp mismatches.
- Direct final Channel Hub verification: 13/13 active projections and 0 unsupported `slow` options.
- Final read-only refresh plan: 38 targets, 38 already current, 0 requiring refresh.

### Local browser evidence

- [Consolidated v12 summary](panel-layout-pass-evidence/local-after-final-authoritative-v12-summary.json): 39 samples, 213 section captures, 222 screenshots and zero measured defects. Raw evidence: [desktop](panel-layout-pass-evidence/local-after-final-authoritative-v12-desktop-sweep.json), [tablet](panel-layout-pass-evidence/local-after-final-authoritative-v12-tablet-sweep.json), and [phone](panel-layout-pass-evidence/local-after-final-authoritative-v12-phone-sweep.json).
- Per-recipe owner fallbacks are retained under `panel-layout-pass-evidence/local-after-owner-*` and contain three complete viewport records apiece.
- [Anonymous visitor sweep](panel-layout-pass-evidence/local-after-visitors-sweep.json): nine complete public/unlisted route samples, no self-Verse launcher.
- Representative final screenshots: [owner Recipe Controls](panel-layout-pass-evidence/local-after-final-authoritative-v12-desktop/local-after-final-authoritative-v12-desktop-channel_hub-owner-desktop-recipe.png), [owner Diagnostics](panel-layout-pass-evidence/local-after-final-authoritative-v12-desktop/local-after-final-authoritative-v12-desktop-channel_hub-owner-desktop-diagnostics.png), [member settings](panel-layout-pass-evidence/local-after-final-authoritative-v12-desktop/local-after-final-authoritative-v12-desktop-channel_hub-member-desktop-overview.png), and [member phone resources](panel-layout-pass-evidence/local-after-final-authoritative-v12-phone/local-after-final-authoritative-v12-phone-channel_hub-member-phone-resources.png).

### Automated verification

- `npm run test:command-panel-phase2`: operations 16/16, isolation/sheet census green, freeze 9,261/9,261.
- `npm run test:command-panel-phase6`: 39/39; 61,440 client/server capability parity assertions; authority 51/51.
- Phase 3 contract: 17/17.
- `npm run test:command-panel-phase4`: 16/16 and resource contracts 130/130.
- Phase 5a: 34/34 plus PostgreSQL 16/16; Phase 5b: 37/37 plus PostgreSQL 15/15; Phase 5d: 36/36.
- Phase 7: 8/8; Phase 7.2: 44/44; Phase 8: 407/407.
- Confirmation boundary: 27/27.
- Targeted ESLint on all changed frontend JavaScript/JSX: 0 errors; six pre-existing `react-refresh/only-export-components` warnings in telemetry.
- Frontend production build: passed after 2,430 modules; only the existing large-chunk advisory remains.
- `node --check` passed for both production-repair and browser-audit scripts.
- `git diff --check`: passed.
- `npm run e2e:panel`: 62 passed, 0 skipped, `ALL ACTORS PASSED`. The temporary production custom role and governance declaration were removed in `finally`; both JSON fields were byte-identical afterward and Verse/membership row counts were unchanged.

### Audit mismatches / remaining proof gaps

- **Application deployment:** member/service/layout/wording/lifecycle code is not deployed, so those fixes are not claimed as production-complete.
- **Compiler durability:** live Channel Hub projections no longer contain `slow`, but the compiler-side removal is part of the pending backend deployment.
- **Services:** production has zero bindings and the deployed response lacks `panelSection`; attach/pause/detach placement has contract evidence but no truthful post-deploy screenshot.
- **Visitor tier:** implemented defensively but unreachable in current live routing/inventory.
- **Brand-new Verse:** empty data states were observed, but this pass did not create a disposable production Verse solely for screenshots.
- **Full lint:** `npm run lint -- --no-warn-ignored` reports 23 errors and 88 warnings in unrelated pre-existing files (Collection Atlas, Grunge, Owner Setup, Feed/Verses, Verse visuals/context and Vite config). None are in the changed panel files; they were not edited out of scope.

## H — Findings the grounding reports missed

1. A declaration count was treated as rendered evidence. Active stored projections were never checked.
2. The member “tier” implementation stopped at classification/labeling; it did not change the rail, data fetching, or content.
3. Service placement was neither declared nor transported; the frontend still hard-coded Insights.
4. The freeze generated destination behavior but omitted the generated embedded service-lifecycle analysis from its comparison list. The freeze now derives comparisons from all generated properties and freezes `destination-behaviour.json`.
5. The first screenshot harness also queried obsolete control selectors, producing a false `controlRows: 0` even after controls visibly rendered. The selector and report interpretation are corrected.
6. A broad `/permission/` screenshot detector misclassified truthful health copy about content permissions as an auth error. It now detects actual denial phrases.
7. Public visitor pages and self-Verse runtimes are separate surfaces. A theoretical visitor tier cannot be assumed reachable merely because the authority enum contains it.
8. The live audit actor has ordinary-member coverage in only three recipe families; “every recipe as a member” is impossible without changing production relationships.
9. The freshly repaired Channel Hub manifest exposed a `slow` option rejected/unread by the authority. Rendered inspection, not the green freeze, found it.
10. Starting the local backend is unsafe for a read-only UI audit because multiple production schedulers arm from the production `.env`; the audit harness now uses the production API and local Vite only. A briefly started alternate-port backend was stopped before its delayed interpretation job window, but this remains an operational footgun.
11. The frontend stripped request-source query allowlists and gave every surface every request-backed descriptor. Contract-green declarations therefore produced non-filtering queues and duplicate live requests; the renderer now preserves the allowlist and resolves only referenced sources.
12. Screenshot text/layout counters could be correct while the frame still caught a suspended rail transition or an off-screen phone tab. The harness now waits for matching keyed state, centers the active tab, stabilizes the rail transition for capture, and records computed navigation state; v12 has 0/213 navigation mismatches.

## Closure assessment

The production Recipe Controls defect is fixed and directly visible. The code now satisfies the intended owner/member split, exposes real lifecycle authority, removes an unenforced option, scopes declarative requests correctly, places services by declared section, and materially improves density and legibility. The brief as a whole remains **partially complete** until the paired application deployment and post-deploy service/member/layout screenshot pass occur.
