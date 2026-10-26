# Command Panel experience map — CP-02 preparation

Updated 25 October 2026 for increment 1, after **PARITY GATE PASSED** (#800/directive). Client base `0e53d65d83bde9281eab6becbf0eabe49c069255`; product baseline `01b9bddb438bc9c93deabe2e228ffde253009617`. Latest fetched contract input: server **`eeab17524b6c925e67b3f6a71bcb2e0d6a3caa0d`** (#798), cumulative turns 1–4. The original 27 byte-pinned cp-v1 fixtures remain bound to c00ed655; no fixture is treated as deployed. See [increment-1 report](android/cp-increment1.md).

The coordinator owns [the canonical register](command-panel-register.md). Source/fixture proposals in the report are separate from review, deployment, install and acceptance. Foundation/result consumers and the connected design prototype now exist; the **three-entry server freeze reconciliation precedes build/install and client-round**. The design gate has not passed. Full CP-04–07 page families remain after critique/mobile/server checks and one owner review.

## How to read the rows

The page catalog and tier table form one normalized map: each page × tier row inherits that page's job, first information, current values, primary/secondary actions, detail destination, state/navigation profile, contract anchor and finding IDs. Tier rows narrow those fields; a hidden page fetches nothing. Entries grouping related existing editors are **page families**: CP-02 must expand each real editor into its own concrete route/return case before prototype acceptance. No new routes or API spellings are asserted by these planning identifiers.

All three recipes retain their own scheme and UI typeface. Reader uses “Your archive”, “References”, “Readership”; Hub uses “Rooms & channels”, “Resources”, “Activity”; Showcase uses “Your wall”, “Studio materials”, “Audience”. Official Verse name, archive name, curator, work author and member persona are separate fields.

## Shared interaction and disclosure contract

- Preserve the accepted centred Command Panel header, lit `>_`, bare Back chevron and 44px icon circles. Worded task rows and confirmations follow owner D12. Exit Verse is last on the index and returns to its Main origin.
- Index search only; list pages get only their relevant search. Flat grouped rows show a current value or one useful consequence. Detail/edit opens in view, not below a long list. Use existing navigation/scroll/modal ownership.
- Needed now: identity, current value, scope, freshness, available next action. Needed when deciding: consequence, target context, restrictions, audience, review status, history window. Technical detail: probes, drift and diagnostic provenance, still permission-gated. Internal only: IDs, intent keys, manifest/outlet vocabulary, raw database errors and storage implementation.
- Toolbar icons have accessible names. Labels remain persistent. Reuse Verse tokens and a fixed readable role scale; no small uppercase/monospace prose. Rows grow for long names and text scaling. Preserve native-font display names.
- **No authority by tier name alone.** Use the shared authority and each declaration before mounting a data reader; the server still authorizes every read/write. A denied or revoked view drops privileged data and stops subsequent reads. A custom role's actual capabilities override presumptions about its tier.
- Do not fetch owner notes, owner audit/setup data, staff report targets, private persona/work data or analytics and then hide them in CSS. Visitor About uses only permitted catalog/preview metadata. No first-generation or invite-only runtime leakage.
- Each operation and view owns its result. Navigation and Cancel are silent. Confirmed persistence gets the existing Rora outcome toast; definite validation/permission refusal stays by the control. Awaiting review, partial and uncertain are distinct. A stale response cannot become a receipt on another page.
- No new retry system. Reuse operation identity, exact payload, status-first bounded recovery. A local Cancel never undoes a committed action. Retain input/pending work until its existing safe recovery contract resolves.

## State and navigation profiles

Shared findings carried by every page: **LG-ALL-RCPT-07**, **LG-ALL-TERM-02**, **UX-ALL-RCPT-01** (operation/view-owned results), and **UX-ALL-STATE-01** (truthful state presentation). Together with the catalog below, these reference all 150 canonical register rows without advancing their product state.

Every row inherits loading, ready, empty, filtered-empty, unavailable, denied, partial, pending and saved handling below, plus its profile.

| State | Required presentation and data behavior |
|---|---|
| Loading | Keep page identity/Back stable; no premature zero or success. |
| Empty | First-use explanation and one permitted next action. Zero is allowed only when measured. |
| Filtered empty | Keep query and filters; offer clear/change filter. |
| Unavailable | In-place failure with safe read retry; distinguish from no data and not applicable. |
| Denied/revoked | Remove privileged content; useful reason and Back; no automatic logout, fallback page or new authority. |
| Stale/not applicable | Show measurement age or omit inapplicable metric; never relabel stale coverage healthy. |
| Validation/permission refusal | Explain the actual refusal; retain allowed input, no success or uncertain wording. |
| Pending/review | Name what is pending; preserve journal identity; no false publish claim. |
| Partial/uncertain | State what is confirmed and what is unknown; status-first recovery, no blind resend. |
| Saved | Server-confirmed result; invalidate the affected read; fresh read/re-entry shows it. Reset dirty baseline only to confirmed saved values. |

| Profile | Entry / Back | Focus / keyboard | Dirty / refresh / return |
|---|---|---|---|
| N — task/detail | Named parent → task; Back returns to same parent selection and scroll. | Heading or safe container; no input autofocus. | Read-only by default; quiet authorized refresh. Existing editor handoff records exact panel origin. |
| L — list/summary | Index or named parent → list; item → detail; Back restores query/filter/page/scroll. | Heading/search is available without raising keyboard automatically. | Read requests may retry; refresh does not erase selection or display success toast. Ignore obsolete responses. |
| F — focused edit/decision | Exact parent → one form/confirmation; Cancel and Back return there. | Explicit edit may focus its field; errors focus/announce relevant field. Save and focused field stay above keyboard. | Preserve drafts; dirty guard on changed values; disable duplicate submit while active; confirmed save resets baseline and invalidates exact dependent reads. |

Hardware Back, edge Back, sheet dismissal, safe areas, focus restoration and keyboard coverage require physical evidence on both phones. Fixture renders do not certify those behaviors. No phone text-scale setting is changed without owner terms allowing it.

## Page catalog

| Page | Recipe | Main job | First useful information / current values | Primary action | Secondary actions | Detail/disclosure boundary | Profile | Contract | Canonical finding IDs |
|---|---|---|---|---|---|---|---|---|---|
| P01 Index | All | Find the next task | Verse identity; authorized destinations | Open a worded task row | Search; Exit Verse last | No counters without a destination | N | A1 | UX-ALL-shared-01, UX-ALL-shared-02, LG-ALL-SECT-01, LG-ALL-TIER-01, LG-ALL-TIER-02 |
| P02 Search and help | All | Find an available command | Label and page breadcrumb | Open the actual destination | Clear query; contextual help | Internal command IDs never shown | L | A1 | UX-ALL-SRCH-01, UX-ALL-SRCH-02, LG-ALL-SRCH-06, LG-ALL-TERM-01, LG-ALL-TERM-03, LG-ALL-TERM-04 |
| P03 Overview | All | Know what needs attention | Real actionable queue counts; last updated; up to three applicable figures | Open the relevant task | Recipe shortcuts; refresh | Metric definitions behind Insights; no raw status tokens | L | A2 | UX-ALL-HOME-01, UX-C-HOME-02, LG-ALL-HOME-01, LG-ALL-HOME-02, LG-ALL-HOME-02b, LG-C-HOME-03 |
| P04 About / You & this Verse | All | Understand this Verse and your place in it | Official name, permitted description, access, your actual role | Your valid next action | Profile; People; Report; Leave when eligible | Never private runtime, works or personas for a visitor | N | A3 | UX-ALL-AUD-01, UX-ALL-AUD-02, LG-ALL-AUD-01, LG-ALL-AUD-02, LG-ALL-AUD-07 |
| P05 Members / People | All | Find a person | Name, handle, role label; restriction only when permitted | Open person | Search; filters; Roles; Invites if authorized | Owner notes excluded from roster and non-owner requests | L | A4 | UX-ALL-AUD-04, UX-ALL-members-01, LG-ALL-AUD-06, LG-ALL-members-01, LG-uxb-01 |
| P06 Member detail | All | Understand a person and choose an allowed action | Native persona; role; actual restriction and expiry if permitted | Open one permitted action | Report; history; owner note for owner only | No Main profile substitution; history window named | N | A4 | UX-ALL-members-02, UX-ALL-members-03, UX-ALL-members-04, LG-ALL-members-02, LG-ALL-members-06, LG-ALL-members-08, LG-ALL-members-09, LG-ALL-members-10 |
| P07 Roles | All | Find the role to maintain | Human label; holder count if provided | Open role | Create role | No editable role ID | L | A4 | UX-ALL-members-05, LG-ALL-members-03, LG-ALL-members-04, LG-ALL-members-05 |
| P08 Role editor / assignment | All | Change permissions or assign a stable role | Editable label; visible grouped switches; current holders/assignment | Save the specific change | Cancel; delete last with consequences | Immutable identity internal; no chat permissions in Reader/Showcase | F | A4 | UX-ALL-members-05, LG-ALL-members-03, LG-ALL-members-04, LG-ALL-members-07 |
| P09 Report form | All | Explain a supported problem | Target name and type; reason unset; destination | Send report | Cancel to originating page | No false promise of a staff queue; target IDs internal | F | A5 | UX-ALL-AUD-05, UX-ALL-members-06, LG-ALL-AUD-03, LG-ALL-mod-01, LG-ALL-members-10, LG-ALL-res-09 |
| P10 Reports | All | Select a problem needing review | Safe target summary, reason, time and status | Open report | Filter; refresh | No inaccessible excerpts or irrelevant queue totals | L | A5 | UX-R-moderation-01, UX-C-moderation-01, UX-S-members-01, LG-R-mod-06, LG-S-mod-07, LG-C-mod-02 |
| P11 Report detail / decision | All | Make an allowed decision with context | Target, reason, current target state and decision state | Resolve / remove / restore only when allowed | Back; history; check pending result | Decision history kept; system tokens technical only | F | A5 | UX-C-moderation-02, UX-C-moderation-04, LG-C-mod-03, LG-C-mod-05, LG-ALL-mod-08 |
| P12 Invites | All | Manage genuine invitations | Active links, expiry and uses from server | Create invite through current workflow | Open/revoke existing link; share through unified Share | Never expose link secrets as decorative metadata | F | A6 | UX-C-members-01, LG-uxb-09, LG-ALL-members-11, LG-C-recipe-04 |
| P13 Channel access requests / grants | Hub | Decide channel access or revoke a grant | Requester, channel, pending decision and actual grant | Owner approve / deny / cancel a pending request; revoke a grant | History; Back | Canonical ChannelAccessPage; no requester withdrawal route or notification promise; request note max 240 | F | A6 | UX-C-moderation-03, LG-C-members-12, LG-C-members-13, LG-C-mod-04 |
| P14 References / Resources / Studio materials | All | Find a usable ordinary resource | Title; type; audience; size when meaningful; review state | Open item | Search, paging, Add if allowed; compatible packs | Managed work/design/persona images excluded server-side | L | A7 | UX-ALL-AUD-03, UX-ALL-resources-01, UX-ALL-resources-07, UX-S-resources-01, LG-ALL-AUD-05, LG-ALL-res-01, LG-ALL-res-13 |
| P15 Resource detail | All | Understand and use this item | Preview, audience, review state, description, placements | Open available content | Edit; attach; archive; remove if permitted; Report | No misleading public/private byte claim; destructive consequences before action | N | A7 | UX-ALL-resources-02, UX-ALL-resources-04, LG-ALL-res-02, LG-ALL-res-05, LG-ALL-res-06, LG-ALL-res-07, LG-ALL-res-08 |
| P16 Add / edit resource | All | Save a link, note or file accurately | Title; URL/text/file; saved audience; held/clean/refused state | Save / upload | Cancel; choose attachment placement | Awaiting review is distinct from publication; narrowing bytes must succeed or be refused | F | A7 | UX-ALL-resources-03, LG-ALL-res-03, LG-ALL-res-04, LG-ALL-res-05, LG-ALL-res-08, LG-R-res-11, LG-S-res-12 |
| P17 Starter packs | All | Add compatible ordinary resources | Compatible pack and item preview | Add selected items | Back | No raw skipped keys or managed images; shelf invalidation after import | F | A7 | UX-ALL-resources-05, LG-ALL-res-10 |
| P18 Appearance | All | Find the right design tool or image | Design Studio first; actual image usage in this layout and Rora | Open Studio or image task | Legacy customization where supported | Creation-locked layout; slot destinations, not storage terms | N | A8 | UX-ALL-design-01, UX-ALL-design-02, UX-C-design-01, UX-S-design-01, LG-ALL-design-01, LG-ALL-design-02 |
| P19 Image detail / position | All | Change an image at its owning surface | Preview, where used, review state, current position | Save admitted replacement / position | Cancel | C6-S2-POS required; held replacement must not masquerade as live | F | A8 | UX-ALL-design-01, LG-ALL-design-01, LG-ALL-design-03 |
| P20 Design Studio / legacy return | All | Customize without losing panel context | Bound Studio version; actual draft/applied state | Open supported legacy/V1/V2 tool | Return; reset only with confirmation | Preserve each existing editor and Apply contract | F | A8 | UX-ALL-design-02, UX-ALL-design-03, LG-ALL-design-04, LG-ALL-design-05, LG-ALL-design-06 |
| P21 Connected services / service detail | All | Understand and control an add-on | On/paused/unavailable; freshness; actual queue destination | Open service; apply allowed lifecycle action | Technical detail; Back | Do not equate attached with operational or auto-release held files | F | A9 | UX-ALL-SVC-01, UX-C-SVC-02, LG-ALL-SVC-01, LG-ALL-mod-08 |
| P22 Readership / Activity / Audience | All | Understand relevant activity | Applicable metrics, reporting period, freshness | Choose period or supported breakdown | Refresh; metric definition | Single Insights destination; unknown != zero; consume summary.metrics | L | A2 | UX-ALL-INS-01, UX-ALL-ANA-01, UX-ALL-TEL-02, UX-C-ANA-02, UX-C-recipe-02, LG-ALL-INS-01, LG-R/C-ANA-01, LG-C-recipe-03 |
| P23 Health | All | Know availability and freshness | Plain current verdict; measured time; recipe signals | Open affected signal / technical details | Refresh | Stale check coverage cannot say healthy | L | A2 | UX-ALL-DIAG-01, LG-ALL-DIAG-01, LG-ALL-DIAG-02 |
| P24 Technical details | All | Investigate why a signal is stale or unavailable | Scope, last observation, gaps, causal evidence when known | Inspect relevant detail | Back to Health | System events/drift retained here; never exposed to unauthorized tiers | L | A2 | UX-ALL-LOGS-02, LG-ALL-LOG-02, LG-ALL-DIAG-02 |
| P25 Activity log | All | See who changed what | Actor, authored action, target, time; supported window | Open event detail | Filter; refresh | System drift/seeding/resource_created goes to technical detail | L | A2 | UX-ALL-LOGS-01, UX-ALL-LOGS-02, LG-ALL-LOG-01, LG-ALL-LOG-02 |
| P26 Setup | All | Finish a real remaining task | Applicable completed/remaining counts | Open exact unfinished task | Completed tasks; Back | Never intent fallback to unrelated audit; no unsupported Pins | L | A10 | UX-ALL-SET-01, UX-ALL-SET-02, UX-C-recipe-03, LG-ALL-SETUP-01, LG-ALL-SETUP-01m, LG-ALL-SETUP-02, LG-ALL-SETUP-03, LG-C-SET-02 |
| P27 Danger zone / Leave | All | Understand and confirm a lifecycle change | Official Verse name; authoritative active/archived status; consequences | Archive for owner; Leave for non-owner insider | Cancel; safe return/exit | Confirmed archive exits: entry becomes 404 even for owner; Restore is in existing Rora Verse settings; Exit Verse remains last on index | F | A3 | UX-ALL-LIFE-01, UX-ALL-LIFE-02, UX-ALL-LIFE-03, LG-ALL-AUD-04, LG-ALL-LIFE-01, LG-ALL-LIFE-02 |
| P28 Your archive | Reader | Manage publication and identity | Archive display name, curator, feature, notes/favourites summaries | Open relevant existing editor | Publish; References; Share; comment setting when owner | Official Verse identity, archive display name and curator remain distinct | N | A11 | UX-R-recipe-01, UX-R-recipe-02, UX-R/S-recipe-03, LG-R-recipe-01, LG-R-recipe-02, LG-R-recipe-03, LG-R-recipe-04, LG-R-HAND-01 |
| P29 Archive / curator editor; publication | Reader | Save the chosen existing Reader task | Actual current fields, favourites and notes; individual refused fields | Save / publish | Cancel to Your archive | S2-R-FAV, S2-R-NOTES, S2-CF-02 consumed once; partial/uncertain remain distinct | F | A11 | UX-R-recipe-02, LG-R-recipe-01, LG-R-recipe-02, LG-R-recipe-03 |
| P30 Rooms & channels | Hub | Find the room or channel to manage | Named room/channel list; current visibility | Open one room/channel task | Create if permitted; Access requests | No forms or autofocus on landing page | L | A12 | UX-C-recipe-01, UX-C-recipe-04, LG-C-recipe-01, LG-C-recipe-05 |
| P31 Room / channel task | Hub | Create or change one selected space | Name, description, permitted access value; explicit consequences | Save | Cancel; archive last if allowed | Field and Save above IME; no generic multiform page | F | A12 | UX-C-recipe-01, UX-C-recipe-04, LG-C-recipe-01, LG-C-recipe-05 |
| P32 Your wall | Showcase | Manage works and the wall's presentation | Statement, works, series, featured selection | Open one existing wall operation | Add work; Studio materials; Share | Series and featured use wall operations; no duplicate write model | N | A13 | UX-S-recipe-01, UX-S-recipe-02, UX-R/S-recipe-03, LG-S-recipe-01, LG-S-recipe-02, LG-S-res-12, LG-R-HAND-01 |
| P33 Wall statement / work / series / featured task | Showcase | Save the selected wall operation | Current statement/work/series/feature and admitted media | Save / publish | Cancel to Your wall | Each editor keeps owning-feature APIs; bindings for series/featured pending server declaration | F | A13 | UX-S-recipe-02, LG-S-recipe-01, LG-S-recipe-02, LG-S-res-12 |
| P34 Comments on posts in Rora | All | Choose who may comment on Verse posts in Main | Current members-only value; its Main-post scope | Save switch change | Back | Verse-side adapter; do not imply native discussion rules changed | F | A14 | UX-ALL-HOME-03, LG-ALL-HOME-03 |

## Page × tier exposure

Uppercase capabilities refer to `VERSE_CAPABILITY` in `rora-frontend/src/commands/verseAuthority.js`; they are source anchors, not newly granted permissions. Reader/Showcase queues and invites are owner-approved direction but still require the server's declarations. 'Only if granted' must be checked before fetching, including for custom roles. The absence of a private page is not an invitation to obtain its data from a different endpoint.

| Page | Tier | Exposure, permitted subset and fetch boundary |
|---|---|---|
| P01 Index | Owner | Authorized tasks |
| P01 Index | Moderator | Authorized tasks |
| P01 Index | Member | Personal tasks only |
| P01 Index | Visitor | Permitted About metadata only |
| P02 Search and help | Owner | Authorized commands |
| P02 Search and help | Moderator | Authorized commands |
| P02 Search and help | Member | Authorized commands |
| P02 Search and help | Visitor | Public-safe commands only |
| P03 Overview | Owner | Capability-gated summary |
| P03 Overview | Moderator | Only permitted summary reads |
| P03 Overview | Member | Use P04 |
| P03 Overview | Visitor | Use P04 |
| P04 About / You & this Verse | Owner | Own identity and About |
| P04 About / You & this Verse | Moderator | Personal identity and About |
| P04 About / You & this Verse | Member | Personal identity and About |
| P04 About / You & this Verse | Visitor | C6-S2-ABOUT projection only; permitted catalog entry actions; invite-only 403 means no About; no private runtime fetch |
| P05 Members / People | Owner | MEMBERS_VIEW; operator roster |
| P05 Members / People | Moderator | MEMBERS_VIEW; safe operator roster |
| P05 Members / People | Member | MEMBERS_VIEW; people only |
| P05 Members / People | Visitor | Hidden; no member fetch |
| P06 Member detail | Owner | Per-action capability; owner-only note |
| P06 Member detail | Moderator | Moderation by rank, no peer/higher actions; no note request |
| P06 Member detail | Member | Public member context and Report only |
| P06 Member detail | Visitor | Hidden; no fetch |
| P07 Roles | Owner | Owner role management |
| P07 Roles | Moderator | Hidden; no roles-management fetch |
| P07 Roles | Member | Hidden; no roles-management fetch |
| P07 Roles | Visitor | Hidden; no fetch |
| P08 Role editor / assignment | Owner | Owner only; C6-S2-GOV-ASSIGN custom IDs published; SR-D55-01/02 source-fixed at eeab1752; independent review pending |
| P08 Role editor / assignment | Moderator | Hidden; no assignment request |
| P08 Role editor / assignment | Member | Hidden; no assignment request |
| P08 Role editor / assignment | Visitor | Hidden; no fetch |
| P09 Report form | Owner | Supported other-target reports only; no self-report shortcut |
| P09 Report form | Moderator | MODERATION_REPORT and valid target |
| P09 Report form | Member | MODERATION_REPORT and valid target |
| P09 Report form | Visitor | Hidden until an explicit contract permits reporting; no assumed authority |
| P10 Reports | Owner | MODERATION_REVIEW; R/S hosts pending |
| P10 Reports | Moderator | MODERATION_REVIEW; R/S hosts pending |
| P10 Reports | Member | Hidden; no staff queue fetch |
| P10 Reports | Visitor | Hidden; no fetch |
| P11 Report detail / decision | Owner | MODERATION_REVIEW; resolve separately gated |
| P11 Report detail / decision | Moderator | MODERATION_REVIEW; resolve and rank separately gated |
| P11 Report detail / decision | Member | Hidden; no detail fetch |
| P11 Report detail / decision | Visitor | Hidden; no fetch |
| P12 Invites | Owner | ACCESS_MANAGE; Reader/Showcase declarations pending |
| P12 Invites | Moderator | Only if ACCESS_MANAGE is actually granted |
| P12 Invites | Member | Hidden; no invite-management fetch |
| P12 Invites | Visitor | Hidden; no fetch |
| P13 Channel access requests / grants | Owner | Canonical owner; use existing grants workflow |
| P13 Channel access requests / grants | Moderator | Hidden under current owner-only tool; no expansion without contract |
| P13 Channel access requests / grants | Member | No staff queue; own request only through its declared channel action |
| P13 Channel access requests / grants | Visitor | Hidden; no fetch |
| P14 References / Resources / Studio materials | Owner | RESOURCES_VIEW; management separately gated |
| P14 References / Resources / Studio materials | Moderator | RESOURCES_VIEW; management separately gated |
| P14 References / Resources / Studio materials | Member | Shared shelf; Yours only where contribution exists |
| P14 References / Resources / Studio materials | Visitor | Hidden; no private shelf fetch |
| P15 Resource detail | Owner | RESOURCES_VIEW; actions individually gated |
| P15 Resource detail | Moderator | RESOURCES_VIEW; actions individually gated |
| P15 Resource detail | Member | Only authorized visible item; Report as allowed |
| P15 Resource detail | Visitor | Hidden; no fetch |
| P16 Add / edit resource | Owner | RESOURCES_MANAGE |
| P16 Add / edit resource | Moderator | Only RESOURCES_MANAGE |
| P16 Add / edit resource | Member | Hidden unless an explicit contribution contract permits the operation |
| P16 Add / edit resource | Visitor | Hidden; no fetch |
| P17 Starter packs | Owner | RESOURCES_MANAGE and recipe compatibility |
| P17 Starter packs | Moderator | Only permitted compatible imports |
| P17 Starter packs | Member | Hidden |
| P17 Starter packs | Visitor | Hidden |
| P18 Appearance | Owner | Existing owner/design capabilities |
| P18 Appearance | Moderator | Hidden unless an exact supported capability permits a subtask |
| P18 Appearance | Member | Hidden |
| P18 Appearance | Visitor | Hidden |
| P19 Image detail / position | Owner | Canonical owner; C6-S2-POS adoption pending |
| P19 Image detail / position | Moderator | Hidden; no visuals-management request |
| P19 Image detail / position | Member | Hidden |
| P19 Image detail / position | Visitor | Hidden |
| P20 Design Studio / legacy return | Owner | Existing exact Studio authority |
| P20 Design Studio / legacy return | Moderator | Only if existing Studio authority allows; no broadening |
| P20 Design Studio / legacy return | Member | Hidden |
| P20 Design Studio / legacy return | Visitor | Hidden |
| P21 Connected services / service detail | Owner | SERVICES_VIEW; manage separately |
| P21 Connected services / service detail | Moderator | SERVICES_VIEW only when granted; manage separately |
| P21 Connected services / service detail | Member | Hidden unless explicitly granted; no ambient fetch |
| P21 Connected services / service detail | Visitor | Hidden |
| P22 Readership / Activity / Audience | Owner | ANALYTICS_VIEW; C6-S2-METRIC-NA and C6-S2-CHA; never infer missing data as zero |
| P22 Readership / Activity / Audience | Moderator | ANALYTICS_VIEW; same guarded reads |
| P22 Readership / Activity / Audience | Member | Only custom role with ANALYTICS_VIEW, not tier alone |
| P22 Readership / Activity / Audience | Visitor | Hidden; no analytics fetch |
| P23 Health | Owner | DIAGNOSTICS_VIEW |
| P23 Health | Moderator | DIAGNOSTICS_VIEW |
| P23 Health | Member | Only explicitly granted DIAGNOSTICS_VIEW |
| P23 Health | Visitor | Hidden; no telemetry fetch |
| P24 Technical details | Owner | Diagnostic permission plus each source permission |
| P24 Technical details | Moderator | Same; no owner audit fetch via diagnostics |
| P24 Technical details | Member | Only exact source permissions; otherwise hidden |
| P24 Technical details | Visitor | Hidden |
| P25 Activity log | Owner | Existing owner audit permission |
| P25 Activity log | Moderator | Hidden until server explicitly permits a projection |
| P25 Activity log | Member | Hidden; no audit fetch |
| P25 Activity log | Visitor | Hidden |
| P26 Setup | Owner | Owner progress and exact task targets |
| P26 Setup | Moderator | Hidden with current owner-only setup data; no fetch |
| P26 Setup | Member | Hidden |
| P26 Setup | Visitor | Hidden |
| P27 Danger zone / Leave | Owner | Archive exits on confirmation; Restore from existing Rora settings; cannot Leave own Verse |
| P27 Danger zone / Leave | Moderator | Leave active membership; no archive |
| P27 Danger zone / Leave | Member | Leave active membership; no archive |
| P27 Danger zone / Leave | Visitor | Hidden; Exit only |
| P28 Your archive | Owner | Per-command owner/configure/publish capability |
| P28 Your archive | Moderator | Only genuinely supported commands; hide empty page |
| P28 Your archive | Member | Hidden; reading/curator viewing stays in runtime |
| P28 Your archive | Visitor | Hidden |
| P29 Archive / curator editor; publication | Owner | Per existing editor authority |
| P29 Archive / curator editor; publication | Moderator | Only existing content permission; no owner identity editing |
| P29 Archive / curator editor; publication | Member | Hidden |
| P29 Archive / curator editor; publication | Visitor | Hidden |
| P30 Rooms & channels | Owner | ROOMS_MANAGE and declared commands |
| P30 Rooms & channels | Moderator | Only exact ROOMS_MANAGE; otherwise hidden |
| P30 Rooms & channels | Member | Hidden; runtime channel access remains separate |
| P30 Rooms & channels | Visitor | Hidden |
| P31 Room / channel task | Owner | Exact declared operation authority |
| P31 Room / channel task | Moderator | Only exact declared operation authority |
| P31 Room / channel task | Member | Hidden |
| P31 Room / channel task | Visitor | Hidden |
| P32 Your wall | Owner | Per-command configure/publish authority |
| P32 Your wall | Moderator | Only genuinely supported commands; no unavailable token rows |
| P32 Your wall | Member | Hidden; wall viewing remains runtime |
| P32 Your wall | Visitor | Hidden |
| P33 Wall statement / work / series / featured task | Owner | Per existing task authority |
| P33 Wall statement / work / series / featured task | Moderator | Only explicit existing task authority |
| P33 Wall statement / work / series / featured task | Member | Hidden |
| P33 Wall statement / work / series / featured task | Visitor | Hidden |
| P34 Comments on posts in Rora | Owner | Canonical owner only |
| P34 Comments on posts in Rora | Moderator | Read value only if already permitted; no setter |
| P34 Comments on posts in Rora | Member | No management control |
| P34 Comments on posts in Rora | Visitor | Hidden |

## Source anchors and contract prerequisites

All paths below are relative to `rora-frontend/src/` at the baseline commit. A source trace is **C / source**, not a write proof. Endpoint templates describe existing calls where verified; no future endpoint is invented. Expand request, authorization, persistence, fresh read, receipt and Back proofs for each concrete setting when its contract lands.

| Anchor | Existing command / API / component | Required next contract or reconciliation |
|---|---|---|
| A1 | `commands/commandPanelContract.js`, `commands/commandRegistry.js`, `blocks/features/commandPanelBlock.jsx`; `verse:info`, `command:help`; `OPEN_COMMAND_PANEL`, `OPEN_VERSE_INFO`, `OPEN_COMMAND_HELP` | CP-03 interception, page-owned destinations, view-scoped results. Bind info to About, not the broken legacy settings route. Server owns all freeze changes. |
| A2 | `commandPanelInsightsSection.jsx`, `commandPanelTelemetrySections.jsx`, `commandPanelDiagnostics.jsx` under blocks/features; `commands/operationalTelemetry.js`; GET `/verses/:id/operational-telemetry`, GET `/verses/:id/admin/audit`; `stats:channel-activity`, `stats:verse-overview`, `diagnostics:recipe`, `audit:history` | C6-S2-CHA/METRIC-NA/HEALTH/PUBLISH/ACT/DRIFT/SETUP-SCOPE. Published serializer/freshness contracts; SR-D55-03 activity classification source-fixed at eeab1752, not independently accepted here. S3 live writer diagnosis remains O16; no new analytics without existing data. |
| A3 | `blocks/features/commandPanelAudienceSections.jsx`; POST `/rora/main/verses/leave`, POST `/verses/:id/archive`; current preview and runtime projections | C6-S2-ABOUT; S10/S21/S23 and O6: permitted subtitle projection, 30-day Leave retention, confirmed archive exits (entry 404); existing Rora Verse settings owns Restore. No Main edit. |
| A4 | `blocks/features/commandPanelMembersSection.jsx`; `members:open-directory`, `members:moderate`, `members:report`; GET members/roles/audit-events; PUT `/verses/:id/roles`; POST `/verses/:id/members/:subaccountId/moderate` and `/notes` | C6-S2-GOV-ASSIGN/RANK/RESTRICTION/ROLES. Custom IDs, restriction and owner notes O8/S2-CF-01 settled in source; removal safety and departed-member reason have SR-D55-01/02/04 source fixes at eeab1752; independent review is separate. History window must describe the actual reader. Never confuse subaccount/member/persona/Main IDs. |
| A5 | `commands/pages/ModerationReportsPage.jsx`; GET `/verses/:id/moderation/reports`, GET report detail, PATCH report detail; `moderation:queue`, `reader:report-archive`, `moderation:report-verse`, `OPEN_REPORT_TARGET_SHEET` | C6-S2-GOV-REPORTS target_summary published. O1/O2 Reader/Showcase staff hosts and member entry need the CP-04 manifest/freeze request; decision/remove/restore/history UI still to prove. Member entry does not grant queue access. |
| A6 | `commands/pages/ChannelAccessPage.jsx`, `channelAccessOperations.js`; `owner:access-requests`, `comms:request-access`, `comms:invite`, `comms:invite-people`, `access:invite-links` | C6-S2-GOV-ACCESS settles O9/S15: owner PATCH approved/denied/cancelled, revoke grant; no requester withdrawal or notification. O3 invite flags need CP-04 contract-request. Current ChannelAccessPage uses owner-gated recipe state. No moderator grant inferred from a menu label. |
| A7 | `api/verseResourcesCore.js`; GET/POST `/verses/:id/resources`; GET/PATCH/DELETE item; GET item `/access` and `/links`; POST item `/archive` and `/links`; DELETE item link. `commandPanelResourcesSection.jsx`, `commandPanelResourcePacksPanel.jsx`; `reader:add-reference`, `showcase:add-material` | C6-S2-RES-MANAGED/NARROW/RESERVED/PENDING/PAGING/SCOPES published. Adopt typed refusals, own held list, opaque cursor with q, and changedScopes shelf invalidation. O10 pack compatibility/custom-role support remains a server prerequisite. Generic library actions must refuse managed images even via direct HTTP. |
| A8 | `blocks/features/commandPanelDesignSection.jsx`; GET/POST `/verses/:id/design/visuals`; `reader:design`, `design:customize`, `design:reset`; existing Studio handoff | C6-S2-POS/S2-CF-03 supplies PATCH position {slot,imagePosition,expectedUrl?}, owner only; 409 VISUAL_SLOT_CHANGED requires fresh read; not consumed in this client baseline. O12 names Appearance in Rora and actual image uses. W-1 stays held; legacy/V1/V2 retained. |
| A9 | `commands/serviceBindings.js`, `blocks/features/commandPanelServices.jsx`; GET `/verses/:id/services`, POST `/verses/:id/services/:serviceKey/:action` | Service state/freshness and supported phone hosts; O11 human review, never auto-release. View and manage capabilities remain separate. |
| A10 | `blocks/features/commandPanelOperationalSections.jsx`; `setup:open-checklist`, `reader:view-setup`, `showcase:view-setup` | C6-S2-SETUP-SCOPE: setup_progress is owner-only; [] for others is not observed. Applicable counts and exact commandId; no fallback to another command sharing an intent. |
| A11 | `commands/providers/readerCommands.js`; `reader:new-work`, `reader:feature-work`, `reader:open-references`, `reader:add-reference`, `reader:open-curator`, `reader:edit-profile`, `reader:edit-curator`, `reader:share-archive`; existing Reader runtime action bridge | C6-S2-RFAV/RNOTES (S2-R-FAV/S2-R-NOTES), S2-CF-02; retain existing editors and native discussion/controller contracts; save/read/Back fixtures and exact invalidation. |
| A12 | `commands/providers/channelHubCommands.js`; `owner:create-room`, `owner:create-channel`, `owner:edit-room`, `owner:edit-channel`; `commandPanelControlSurface.jsx` and declared transports | O9; split list and focused task; ignore catalog autofocus on landing. Honor real authority and existing room/channel serializers. |
| A13 | `commands/providers/showcaseCommands.js`; `showcase:new-work`, `showcase:edit-statement`, `showcase:open-works`, `showcase:open-sets`, `showcase:open-materials`, `showcase:add-material`, `showcase:share-wall`; existing Showcase runtime bridge | O13 series/featured declarations and return to panel; materials compose destination. No new work-image library path; keep discussion props/controller. |
| A14 | Existing owner-only members-only control in `blocks/features/commandPanelBlock.jsx` | O18 Verse-side presentation adapter; authoritative save/refusal/fresh read. No Main file edit in this plan. |

## Exact contract binding for every inherited page × tier row

All current bindings in this section mean **server source eeab1752 (S2-5)**, not production. The 136 tier rows inherit the bindings below through their page ID and A anchor, then apply the narrower capability boundary already in their row. `C6-S2-*` names resolve in [the exact published contract document](https://github.com/iamnaym0ri/rora/blob/eeab17524b6c925e67b3f6a71bcb2e0d6a3caa0d/docs/reports/verse-batch6/contracts.md). Fixtures are the [versioned server bundle](https://github.com/iamnaym0ri/rora/tree/c00ed65547704e1667e40c4a3dece763d81294a5/shared/contracts/verseCommandPanel/v1), copied byte-for-byte under `rora-frontend/tests/fixtures/verse-cp-v1/` with provenance. No backend or shared-contract file was merged into this client branch.

| Pages / anchor | Binding and concrete consumer decision | Fixture / readiness / remaining dependency |
|---|---|---|
| P01–P02 / A1 | **C6-S2-RS** at all panel, typed and search execution boundaries. Navigation must reach an authorized destination; a declared slot cannot pre-empt the Report or access page. `verse:info` opens P04 About. | Result catalog supplied; M1/M3/M4 negatives executable. O1/O2/O3 declaration changes await the CP-04 request. No new freeze generated. |
| P03, P22 / A2 | **C6-S2-METRIC-NA**: hide rooms/pins/channel requests in Reader/Showcase when `state=not_applicable`; measured 0, unknown, unavailable and stale remain distinct. **C6-S2-CHA**: selected-channel metrics are `data.summary.metrics`, not `data.metrics`; only `state=ok`/finite values display as counts. | `channel.analytics.summary.ok/read-failed`; metric NA envelopes are documented synthetic test inputs. Existing NA renderer passes; channel-summary consumer fails. |
| P04 / A3 | **C6-S2-ABOUT**: use the recipe surface subtitle; Reader `reader.description`, then tagline/description; Hub/Showcase tagline/description; final fallback `verseIdentity.ui.tagline`. Visitor reads only the supplied projection, never an extra private runtime fetch. Invite-only 403 gives no About. | Contract source, no full About fixture in this bundle. Recipe-specific projection/read/render proof remains CP-02/06; no placeholder description claim. |
| P05–P06 / A4 | **C6-S2-GOV-RESTRICTION/RANK/ASSIGN**: operators read `restriction.mutedUntil`; members get no restriction key. Non-owner moderators cannot act on peers/higher; owner-only notes and history remain separate reads. Preserve actual persona/custom role; no Main ID substitution. | `members.list.operator`, `members.mute.confirmed`, `members.refused.rank`, `members.refused.unknown-role`, `members.set-role.custom`. `reason=rank_peer_or_higher` is 403; `member_not_active` has a source fixture at eeab1752; `role_removed` is409 and requires reloading roles. History is owner-only and its window must be named. |
| P07–P08 / A4 | **C6-S2-GOV-ROLES/ASSIGN**: create immutable ID; edit label/switches. Assign with `targetRole=<id>` through real HTTP schema. Before held-role removal show holder count and obtain explicit confirmation; only then send `removeRoleIds`. `ROLE_IN_USE`/`ROLE_ID_HAS_HOLDERS` 409 are definite refusals, not stale/uncertain. `ROLE_HOLDERS_UNAVAILABLE` 503 offers safe read recovery. Partial holder clear never reads Saved. | `roles.refused.in-use`, `roles.removed.confirmed`. **Source fixes SR-D55-01/02 at eeab1752**: atomic removal/migration2 and complete fallback holder census; positive fixture is not independent safety certification or live dependency. No deletion prototype write to a live account. |
| P09–P11 / A5 | **C6-S2-GOV-REPORTS**: render `target_summary` by kind (Verse persona, ≤140-char excerpt, channel, work/resource title). Held means no excerpt; gone/null means unavailable target context, never fabricated content. Never show reporter identity. Queue capability and decision capability are separate; member Report grants neither. | `reports.list.owner`. APIs exist; **WAIT CP-04 O1/O2 declaration/freeze request** for Reader queue/Showcase Reports and member entry. Resolve/remove/restore uses existing target-state/history contract and needs decision fixtures. |
| P12–P13 / A6 | **C6-S2-GOV-ACCESS**, O3/O9: canonical ChannelAccessPage only. Owner PATCH `/verses/:id/accessRequests/:requestId` with approved/denied/cancelled; revoke via DELETE channel grant. Requester POST note max 240; 409 already granted/pending; 404 unavailable decision target. No requester withdrawal route and no owner notification promise. | Source contract, no standalone access capture in v1. Existing B6 grant proofs carry by source equality. Reader/Showcase invites **WAIT CP-04 O3 flags/freeze**. Never infer moderator access management. |
| P14 / A7 | **C6-S2-RES-PENDING/PAGING/MANAGED**: own pending uploads first, up to 20 on first unscoped page only; later pages omit this field. Keep pending list separate from the ordinary list and do not erase it merely because a later page omitted the key. Search `q` on server; reset cursor when filters/query/actor change; continue with `nextCursor` even after a short page. | `resources.list.owner/pending-mine/search-page`. Search-page fixture is a summarized capture (`ids/hasNext`), not a wire cursor. Client loader currently drops pendingMine/cursor and never sends q; executable negatives. |
| P15–P16 / A7 | **C6-S2-RES-MANAGED/NARROW/RESERVED**, **RS**: do not manage rows with managedBy. Direct managed mutation 409 includes `details.managedBy`; explain owning feature. Public-file narrowing 409 leaves stored audience unchanged; offer re-upload with appropriate audience then remove original. Reserved metadata 422 is definite input refusal; generic Showcase image read 404 stays indistinguishable from absent. | `resources.refused.managed/narrowing/reserved-metadata/permission`, `resources.not-found.work-gated`, `showcase.work-image.member`. Client in-place refusal message controls pass. Backend guard still requires deployment; no byte-access assertion from UI tests. |
| P16 / A7 | **C6-S2-RS/RES-PENDING**: upload `pending=true` or 202 overrides `outcome.completed`: checking = automated, awaiting_review = human; no “Resource created/published”. `refused` means Not accepted. Partial creation keeps the saved resource and offers only the missing placement. Never re-upload to recover a lost answer. | `resources.create.image.pending-review/pdf.pending-review/text.confirmed/partial`, `resources.delete.confirmed`. Form and generic-control negatives; confirmed text/refusal controls. Dirty baseline resets only to confirmed values. |
| P15–P17 / A7 | **C6-S2-RES-SCOPES**: create with placement, attach/detach and pack import answer `changedScopes`. Refresh only affected shelf reads: Reader/Showcase `verse/null`, Hub `channel/id`; preserve list query/selection/return position. | Create captures include changedScopes; attach test uses a labelled synthetic envelope. O10 compatibility and custom-role pack support remain server dependencies, not inferred from Resource Core permissions. |
| P18–P20 / A8 | **C6-S2-POS**, S2-CF-03: live-image move uses PATCH visuals/position with slot/imagePosition/expectedUrl; 409 VISUAL_SLOT_CHANGED is stale and rereads the slot. Replacement stays at the owning feature; old/legacy/V1/V2 round trips remain. | Recovered settings source/tests, no new v1 fixture for position. W-1 held admission diagnosis remains O16; O12 groups these under Appearance in Rora. |
| P21 / A9 | Existing service bindings; **C6-S2-RS** distinguishes navigation, refusal, pending and uncertain service actions. View/manage capabilities checked before their reads. | No new recipe-compatible service offer in this bundle. Phone host and O11 human review remain future tests. |
| P23–P24 / A2 | **C6-S2-HEALTH/PUBLISH**: first screen uses `health.summary.verdict`, monitoring age, checks freshness, signals. `unknown` monitoring outranks a legacy nothing_unusual claim; no score. Detailed coverage/probes/history one level deeper, under their own capability. First Reader/Showcase publication observation fixed server-side. | `health.summary.stale/fine` are summary projections; test wraps summary in health explicitly. Stale verdict render fails. S3 worker/writer cause still requires O16 direct-session facts; no production read here. |
| P25 / A2 | **C6-S2-ACT/DRIFT**: human-facing Activity uses authored actor/action/target/time; technical events go to P24 if authorized. Repeated drift only on actual change. | **SR-D55-03 source-fixed at eeab1752**: actorless/resource.resource_created are system events. Adopt the authored-only projection in CP-06; independent server review remains separate. |
| P26 / A10 | **C6-S2-SETUP-SCOPE**: owner-only observation; moderator [] means not observed, not zero remaining. Named task commandId must exist for this actor; never substitute another row with the same intent. | No new setup capture. Executable missing-ID negative; full applicable counts/current targets remain CP-06. |
| P27 / A3 | S10/S23/O6 + **C6-S2-RS**: confirmed archive exits; eeab1752 corrects entry to **400 “Invalid verse name”**, including owner. Word this as archived only when a prior confirmed archive/current authorized metadata establishes that fact; do not relabel every 400 as archived. Explain existing Rora Verse-settings Restore; no in-panel Restore after archive. Leave is for non-owner membership with 30-day retention, not immediate purge. | Source facts only; existing lifecycle operations retained. Pending/uncertain write cannot trigger premature exit or erase drafts; persisted re-entry proof remains CP-05. |
| P28–P29 / A11 | **C6-S2-RFAV/RNOTES**, S2-CF-02: consume fresh valid favourites; 422 content_refused/details.noteId is definite and field-local. Individual identity/curator save outcomes stay separate; no “could not be confirmed” on known refusal. | Recovered server settings tests supplied by #780; client adoption once after gate. Keep Reader discussion/controller and Main projection seams. |
| P30–P31 / A12 | **C6-S2-GOV-ACCESS/CHA**, existing room/channel operations, **RS**: list → focused task; no landing autofocus. Read actual saved fields and use exact access destination. | Room/channel values/keyboard proofs remain CP-07. **C6-S2-W2** is source-only: maxFiles stays 1 until owner's live migration receipt; never enable five from a fixture. |
| P32–P33 / A13 | Existing wall write contracts + **RS/RES-SCOPES**; reuse wall's statement/work/series/featured operations and return to originating panel. Materials share ordinary-resource contracts. | O13 declarations and Add a material destination need CP-07 work; no generic work-image edit; no duplicate work ID/Feed ID adapter. |
| P34 / A14 | Existing canonical owner-only setter + **C6-S2-RS**. Verse-side presentation adapter (O18); truthful checkbox outcome and fresh read. | No new authority or Main UI change. No new transport fixture in v1; adapter proof later. |

### Result-state precedence and recovery (C6-S2-RS)

These are operation outcomes, not replacements for the existing telemetry's six CommandResult values. The implementation must adapt at the command boundary and preserve existing transport/reporting contracts; any required freeze delta belongs in the server request. Cancel is silent. A raw wire response must never enter result telemetry (tokens/private links can be present).

| Result | Wire/dispatch evidence, in precedence order | User-visible result / recovery |
|---|---|---|
| navigated | No request; authorized visible page/tool took ownership | No toast/receipt. Page is the result. |
| uncertain | No response/timeout; 500/502/504 or untyped 503 | Keep input; explicitly unknown. Existing operation class determines status-first recovery, same ID/payload only when allowed. |
| partial | 2xx and outcome.state=partially_applied (before pending/completed) | What saved and what failed; retry only missing step per operation class. |
| pending_review | 202 or pending=true, including outcome.completed | Being checked / awaiting a person; uploader-only pending list; no publish success. |
| confirmed | Other valid 2xx saved entity, changed=false, or completed outcome | One action-outcome toast, affected reads invalidated, dirty baseline updated from confirmation. |
| stale | 409 READER_STALE_WRITE, READER_LIFECYCLE_CONFLICT, VISUAL_SLOT_CHANGED, SHOWCASE_STALE_WRITE, REVISION_CONFLICT | Reread current value; preserve input for deliberate reconciliation. |
| refused_permission | 401/403 | In-place reason, revoke privileged view and reads; no retry or account switch. |
| refused_invalid | 400/404/409/413/415/422 (apart from stale codes) | In-place actual refusal; no unknown wording, no resend. 404 remains absent-or-invisible; safe list reread. Includes managed/narrowing/ROLE_IN_USE. |
| unavailable | 429 or typed 503 | In-place availability message, Retry-After if supplied; retry only under existing operation rules. |

Each operation is bound to its view and identity. Clear visible receipt on page change; an older in-flight response may update its own recovery journal but cannot publish into a new view. Search, typed entry and task rows must share this rule. The tests preserve original failures; a red test is not a fixed setting.

### Remaining contract work and proof gaps

- **Server:** SR-D55-01..04 have source fixes in eeab1752 (atomic role removal, complete holder census, system activity classification and refusal reasons); independent re-review is separate. Still waiting: SR-C00-01..04 (W-2 singleton/receipt proof, health window and pendingMine read failure); O10 packs/custom-role support; any missing safe report decision captures. This map does not accept role removal or activity classification as independently reviewed.
- **Android CP-04 contract-request, bound to the latest server-source then:** O1 Showcase Reports/member Report; O2 Reader shared queue; O3 Reader/Showcase invites and stored-manifest adaptation. Batch any recipe-compatible permission labels, destination declarations and required command-freeze deltas with this request. No freeze/manifest edit now and no duplicate request before a concrete round exists.
- **Owner/release:** O16 facts through the direct-session bundle; W-2 additive migration live receipt and multi-binding admission proof; W-3 deferred. Source availability does not advance dependency-live. No owner action is required for this preparation checkpoint.
- **Exit-proof inventory:** the new callback/serializer suite covers M1, the Setup part of M3, M4, the metric portion of M5, and selected CP-05/06 consumers. **M2** phone task-page hosts, remaining slot/capability guards, complete nine-state integration, all command-entry equivalences, actual Back/focus/keyboard/dirty/refresh and persistence still need the connected prototype/device/disposable proofs. This is the start of the CP-03 exit suite, not its final gate.

## Connected prototype specification and increment-1 binding

| Journey | Required fixture coverage | Observable completion |
|---|---|---|
| Owner Overview → Members → member → Roles/editor → result → Back | Current and custom roles; immutable ID; visible switches; long names; successful save; validation denial; stale result on another page | User finds current role/permissions, explains consequence, sees confirmed state on fresh read, returns to same member/list position. |
| Moderator Reports → target/reason → action → result | Reader, Hub, Showcase; safe target summaries; peer/higher rank denied; report-context unavailable/held/gone; resolve/remove/restore; failed and pending decisions | No real moderation; exact allowed target transition and history are demonstrated in fixtures/disposable DB. Back returns to queue. |
| Resources → item → edit/visibility/review | More than 50 ordinary resources; filtered empty; held/clean/refused; narrowing denied; managed images absent and direct-route refusal proven by server | Correct current audience and actual byte-access consequence; unchanged input on refusal; shelf updates after confirmed edit/attach/import. |
| Health → stale summary → technical detail | C6-S2-HEALTH summary.fine/stale; unknown, failed and not-applicable envelopes; stale 287/287 is a labelled synthetic variant, not a live sample | Stale does not read healthy. User can identify unavailable signal and age; raw technical material is one level deeper and permission-safe. |
| Member / visitor About → allowed actions | Member, visitor, custom no-analytics, resource-manager, partial-moderation and revoked roles; denied private reads | No hidden privileged requests. Member Report reaches form; visitor has only contract-permitted preview actions; Cancel is silent. |

The isolated increment-1 prototype renders normal, dense, empty, long-name, approximately 130% and 200% text, denied and unavailable states in representative Reader, Hub and Showcase schemes. Broaden across the nine accepted layouts only for layout-dependent behavior; do not redesign them. Record which are fixture renders and which are physical-device observations.

Before accepting this map as complete, expand P08 assignment/editor; P11 decisions; P16 creation/edit; P20 legacy/V1/V2; P21 services; P27 lifecycle; P29 archive/curator/publication; P31 room/channel; and P33 statement/work/series/featured into their actual per-route cases. These grouped rows are deliberate skeleton limits, not completed setting proofs.

The three independent gates remain: functional truth (server contracts/disposable proof), usable presentation (coordinator critique and one batched owner review), and device behavior (iMac and Android physical checks). No one of them substitutes for another.

## Coverage and next inputs

- CP-00: coordinator parity passed from #791/#800 on exact01b9bddb; no catch-up blocker remains. Q13 is now source-fixed with default-label proof, not yet installed.
- CP-02: 34 page families/136 tier rows remain the inventory. Five connected fixture journeys in production page/control/Health components now have53 browser captures across three schemes. Synthetic wrappers/adapters are labelled; this is not the completed family implementation or a device certificate.
- CP-03: the five mechanisms have source changes; the original21 red tests now pass. Extended suite56/56; no baseline assertions weakened. Phone-host/source changes still need actual mounted/native validation after freeze reconciliation.
- CP-04: eeab1752 C6-S2-GOV-ASSIGN supplies reasons, including `role_removed` (reload roles), and GOV-ROLES keeps immutable ids, editable labels/capabilities, ROLE_IN_USE and confirmed removal. The generic result boundary consumes these; actual role/member/report pages remain the next family. O1/O2/O3 declarations are still a separate contract request at that boundary.
- CP-05/06: selected pendingMine/paging/search/changedScopes/metric/Health consumers are repaired now. Resource lifecycle, full About projection, authored-only Activity, Setup counts, recovered Reader settings and complete recipe pages remain future rounds. eeab1752's system event classification does not authorize a client to fetch privileged audit data.
- CP-08: W-1 held-media diagnosis, W-2 one file until live receipt (migrations not applied), W-3 deferred, W-4 recovered fixes consumed only once in their family, W-5 exact named follow-ups and W-6 owner operation.
- CP-09:56 focused tests,53 browser captures; original failures retained. Coverage inventory is72 layout/tier/platform combinations plus custom roles, not72 repeated gestures. No new P2/install/disposable-DB proof this turn.
- CP-10: no release or production action. Next server input: CP03-FREEZE-01 on eeab1752, three helper inventories. Then normal gated build, fresh A16 preservation/install/physical proof, increment1 client-round and design-gate reviews.

## Skills-used record

Read as text only, per the brief. No kit launcher, installer or hook ran. Craft-floor was read immediately before increment-1 UI edits; implementation/validation decisions are recorded in the increment-1 report. Historical preparation entries below retain their original evidence limits.

| Pin / section | Decision changed here | Artifact / validation |
|---|---|---|
| Impeccable `08d5b470`: SKILL, operate, distill, clarify | One task per page; current value before explanatory text; consequence and accurate next action; remove repeated captions | Catalog P01–P34 and disclosure rules; checked against canonical findings and current client source, not rendered yet. |
| Same pin: layout, typeset | List → detail/edit; preserve Verse typefaces and schemes; readable fixed roles and expanding rows | Navigation profiles and prototype long-name/large-text requirements; physical/render verification outstanding. |
| Same pin: harden, adapt.native, android | Distinguish denied/unavailable/empty/stale; explicit keyboard entry; save reachability and native Back/return proofs | State table and five journeys; no phone settings changed. Owner's accepted shell/Capacitor architecture and 44px circles override generic Material-rewrite suggestions. |
| Vercel rules `434b7f91`: command.md, Accessibility / Focus / Forms / Touch | Persistent labels, visible switch state, accessible icon names, no landing autofocus, inline errors | P08/P16/P31 and profiles; prototype must verify rendered behavior. |
| rora-android-phone (local SKILL.md) | Lock, read-only inspection, before/after preservation and no touch implied by JS evidence | CP-00 report and sanitized preservation receipt; lock released and no adb forwards. |
| This preparation: Impeccable `08d5b470` clarify / Errors and permissions, Loading/empty/success | Bind pending, partial and uncertain wording to the actual server answer; do not call known refusals unconfirmed | C6-S2-RS table and executable generic/resource receipt negatives; no UI rewrite or live response used. |
| This preparation: same pin harden / Concurrent operations, Large datasets | Test a late response after page navigation and a short page with continuation; keep failure/unavailable distinct from empty | `verseCommandPanel.cp-v1.test.mjs`, final35checks14pass/21fail, raw `cp-contract-preparation-evidence/run-4.txt`. |

### Increment-1 result and disclosure bindings

P01/P08/P11/P16/P23/P02 are connected in the test-only prototype using real page primitives, form renderer and Health verdict; their production family completion is still gated. Result C6-S2-RS, 409/422, ROLE_IN_USE, `role_removed`, pendingMine, q/cursor, changedScopes, summary.metrics, not_applicable and health.summary all have explicit consumers/tests. About, authored Activity, access workflows, archive/leave copy and recovery remain mapped to eeab1752 for later families. Existing captured fixtures are c00ed655 snapshots, while the latest refusal-reason list and archive correction are read from eeab1752 contracts/turn4.


## Increment1 prototype review checkpoint — 26 Oct UTC

The connected five-journey prototype now consumes the exact fb33769f S2-8 deltas and coordinator critique; see [round report](android/cp-increment1-round.md) for the current fixture/source boundary and A16 evidence. Current resource names match P14/O4; O15 Insights names remain mapped here for their design-gated family. No production endpoint is inferred from the synthetic role/report editor. UI-only state fixtures cover unavailable/unknown/denied/held-read failures; source contracts remain undeployed. CP04–07 pages and the full editor/return inventory still await DESIGN GATE PASSED. The prior source-bound map remains historical evidence, not a deployed-capability claim.

### S2-11 successor binding (26 Oct)

P08/P11 prototype now explains review+resolve dependency and finishes conflicting report decisions from the returned report. Channel-access recovery demonstration reads the exact grant, distinguishes active/revoked/none/unknown, and never infers withdrawal from the capped list. Production page wiring remains after the design gate. Directive128 aligns both Hub stats commands and ChannelActivityPage to ANALYTICS_VIEW. [Source/fixture proof and phone disposition](android/cp-inc1-s2-11.md).


## CP-04 contract boundary — 26 Oct, after the design gate

Directive133 authorizes CP04 after coordinator-recorded approval of cc688ebc, server#872 and iMac#873. The historical gate-pending notes above retain their original source scope. Current [declaration request and correction report](android/cp04-declaration-request.md) binds latest server55927c6a.

P11/P13: Reader's queue command and both recipes' invite destinations remain absent; Showcase moderation is still declared false and member reporting absent. Request the unresolved CP04-CONTRACT-01 R1/R2 declaration subset and explicit stored-manifest propagation before full-family exposure; no capability bypass. Actual compiler/provider inventory records eight source gaps. HTTP/report/rank/history contracts already supplied are not re-requested.

P13: ChannelAccessPage now handles channel_grants_available:false separately from a known-empty list, retains request visibility, names capped-list limits, and performs exact withdrawal recovery even when the list failed. A partial empty list never establishes global absence. P11 prototype and adapter pass ownerId through decision/recovery/conflict paths. P08 prototype keeps drafts through the existing Rora sheet (C5), with primary Keep editing; full member-page adoption awaits its implementation. Health dates use Sep. C3 and ANALYTICS_VIEW adoption are unchanged, already present on the approved base.

Proof: new baseline3/11pass8fail→11/11;141/141 affected suite,freeze9603,11isolated browsercaptures in three schemes with normal/200%text. This is source/fixture coverage, not a new phone installation or the completed CP04 family. Roster, grouped role editing, history, reports/invites and complete Back/re-entry write chains remain next.
