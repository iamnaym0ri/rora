# Command Panel experience map — CP-02 preparation

Draft prepared during CP-00 on 25 October 2026. Source baseline: `28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359`; product tree equals `23ca4254`. This is a task/disclosure skeleton, not an implemented UI, a new authority contract, or the design-gate prototype. The revision-2 brief and owner decisions O1–O18 take precedence over the investigation's older staffing, phone-account and approval statements.

The coordinator owns [the canonical register](command-panel-register.md). All linked findings keep their intake state. This draft organizes them; it does not claim that they are fixed, reviewed, deployed, installed or owner accepted. Contract-dependent destinations remain conditional until a versioned server-source supplies the projection, validation and realistic fixtures. No bulk implementation starts before **PARITY GATE PASSED**.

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
| P13 Channel access requests / grants | Hub | Decide or withdraw channel access | Requester, channel, pending decision and actual grant | Approve / deny / withdraw as applicable | History; Back | Canonical ChannelAccessPage; no duplicate dead Members form | F | A6 | UX-C-moderation-03, LG-C-members-12, LG-C-members-13, LG-C-mod-04 |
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
| P27 Danger zone / Leave | All | Understand and confirm a lifecycle change | Official Verse name; authoritative active/archived status; consequences | Archive / Restore for owner; Leave for non-owner insider | Cancel; safe return/exit | Archive is not purge; Exit Verse remains a separate final index row | F | A3 | UX-ALL-LIFE-01, UX-ALL-LIFE-02, UX-ALL-LIFE-03, LG-ALL-AUD-04, LG-ALL-LIFE-01, LG-ALL-LIFE-02 |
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
| P04 About / You & this Verse | Visitor | Preview metadata only; join/request only if authorized by the catalog; S21 unresolved |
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
| P08 Role editor / assignment | Owner | Owner only; real HTTP custom-role contract required |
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
| P22 Readership / Activity / Audience | Owner | ANALYTICS_VIEW; exact metric contract pending |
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
| P27 Danger zone / Leave | Owner | Archive / Restore from persisted state; cannot Leave own Verse |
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
| A2 | `commandPanelInsightsSection.jsx`, `commandPanelTelemetrySections.jsx`, `commandPanelDiagnostics.jsx` under blocks/features; `commands/operationalTelemetry.js`; GET `/verses/:id/operational-telemetry`, GET `/verses/:id/admin/audit`; `stats:channel-activity`, `stats:verse-overview`, `diagnostics:recipe`, `audit:history` | S3/S4/S7–S9/S18/S22/S26/S27: serializer-shaped metrics, applicability, freshness, structured audit and system-event separation. No new analytics without existing data. |
| A3 | `blocks/features/commandPanelAudienceSections.jsx`; POST `/rora/main/verses/leave`, POST `/verses/:id/archive`; current preview and runtime projections | S5/S10/S21 and O6: actual description/visitor action contract and persisted archive/restore. Validate Restore route in versioned source before binding. |
| A4 | `blocks/features/commandPanelMembersSection.jsx`; `members:open-directory`, `members:moderate`, `members:report`; GET members/roles/audit-events; PUT `/verses/:id/roles`; POST `/verses/:id/members/:subaccountId/moderate` and `/notes` | Stable role identity and real HTTP custom-role validation; timeout/history projection and O7 rank; owner-only notes O8/S2-CF-01. Never confuse subaccount/member/persona/Main IDs. |
| A5 | `commands/pages/ModerationReportsPage.jsx`; GET `/verses/:id/moderation/reports`, GET report detail, PATCH report detail; `moderation:queue`, `reader:report-archive`, `moderation:report-verse`, `OPEN_REPORT_TARGET_SHEET` | O1/O2: Reader/Showcase staff hosts; permitted report targets and safe summaries; resolve/remove/restore and history fixtures. Member entry does not grant queue access. |
| A6 | `commands/pages/ChannelAccessPage.jsx`, `channelAccessOperations.js`; `owner:access-requests`, `comms:request-access`, `comms:invite`, `comms:invite-people`, `access:invite-links` | O3/O9, S15: applicable invites, one request/grant tool, actual approval and withdrawal outcomes. Current ChannelAccessPage uses owner-gated recipe state. No moderator grant inferred from a menu label. |
| A7 | `api/verseResourcesCore.js`; GET/POST `/verses/:id/resources`; GET/PATCH/DELETE item; GET item `/access` and `/links`; POST item `/archive` and `/links`; DELETE item link. `commandPanelResourcesSection.jsx`, `commandPanelResourcePacksPanel.jsx`; `reader:add-reference`, `showcase:add-material` | CP-03 asset guard and byte-visibility negatives first. Then real paging/search, held/clean/refused projections, compatible packs and invalidation. Generic library actions must refuse managed images even via direct HTTP. |
| A8 | `blocks/features/commandPanelDesignSection.jsx`; GET/POST `/verses/:id/design/visuals`; `reader:design`, `design:customize`, `design:reset`; existing Studio handoff | C6-S2-POS/S2-CF-03 supplies PATCH position; not present/consumed in this client baseline. O12 names Appearance in Rora and actual image uses. W-1 stays held; legacy/V1/V2 retained. |
| A9 | `commands/serviceBindings.js`, `blocks/features/commandPanelServices.jsx`; GET `/verses/:id/services`, POST `/verses/:id/services/:serviceKey/:action` | Service state/freshness and supported phone hosts; O11 human review, never auto-release. View and manage capabilities remain separate. |
| A10 | `blocks/features/commandPanelOperationalSections.jsx`; `setup:open-checklist`, `reader:view-setup`, `showcase:view-setup` | Applicable setup count and exact command targets. No intent fallback and no invented moderator counts. |
| A11 | `commands/providers/readerCommands.js`; `reader:new-work`, `reader:feature-work`, `reader:open-references`, `reader:add-reference`, `reader:open-curator`, `reader:edit-profile`, `reader:edit-curator`, `reader:share-archive`; existing Reader runtime action bridge | S2-R-FAV, S2-R-NOTES, S2-CF-02; retain existing editors and native discussion/controller contracts; save/read/Back fixtures and exact invalidation. |
| A12 | `commands/providers/channelHubCommands.js`; `owner:create-room`, `owner:create-channel`, `owner:edit-room`, `owner:edit-channel`; `commandPanelControlSurface.jsx` and declared transports | O9; split list and focused task; ignore catalog autofocus on landing. Honor real authority and existing room/channel serializers. |
| A13 | `commands/providers/showcaseCommands.js`; `showcase:new-work`, `showcase:edit-statement`, `showcase:open-works`, `showcase:open-sets`, `showcase:open-materials`, `showcase:add-material`, `showcase:share-wall`; existing Showcase runtime bridge | O13 series/featured declarations and return to panel; materials compose destination. No new work-image library path; keep discussion props/controller. |
| A14 | Existing owner-only members-only control in `blocks/features/commandPanelBlock.jsx` | O18 Verse-side presentation adapter; authoritative save/refusal/fresh read. No Main file edit in this plan. |

## Connected prototype specification (after parity)

| Journey | Required fixture coverage | Observable completion |
|---|---|---|
| Owner Overview → Members → member → Roles/editor → result → Back | Current and custom roles; immutable ID; visible switches; long names; successful save; validation denial; stale result on another page | User finds current role/permissions, explains consequence, sees confirmed state on fresh read, returns to same member/list position. |
| Moderator Reports → target/reason → action → result | Reader, Hub, Showcase; safe target summaries; peer/higher rank denied; resolve/remove/restore; failed and pending decisions | No real moderation; exact allowed target transition and history are demonstrated in fixtures/disposable DB. Back returns to queue. |
| Resources → item → edit/visibility/review | More than 50 ordinary resources; filtered empty; held/clean/refused; narrowing denied; managed images absent and direct-route refusal proven by server | Correct current audience and actual byte-access consequence; unchanged input on refusal; shelf updates after confirmed edit/attach/import. |
| Health → stale summary → technical detail | Fresh, unknown, failed, not-applicable, and stale 287/287 sample; real serializer shape | Stale does not read healthy. User can identify unavailable signal and age; raw technical material is one level deeper and permission-safe. |
| Member / visitor About → allowed actions | Member, visitor, custom no-analytics, resource-manager, partial-moderation and revoked roles; denied private reads | No hidden privileged requests. Member Report reaches form; visitor has only contract-permitted preview actions; Cancel is silent. |

Render normal, dense, empty, long-name, approximately 130% and 200% text, denied and unavailable states in representative Reader, Hub and Showcase schemes. Broaden across the nine accepted layouts only for layout-dependent behavior; do not redesign them. Record which are fixture renders and which are physical-device observations.

Before accepting this map as complete, expand P08 assignment/editor; P11 decisions; P16 creation/edit; P20 legacy/V1/V2; P21 services; P27 lifecycle; P29 archive/curator/publication; P31 room/channel; and P33 statement/work/series/featured into their actual per-route cases. These grouped rows are deliberate skeleton limits, not completed setting proofs.

The three independent gates remain: functional truth (server contracts/disposable proof), usable presentation (coordinator critique and one batched owner review), and device behavior (iMac and Android physical checks). No one of them substitutes for another.

## Coverage and next inputs

- CP-00: android takeover/build/preservation report is [cp00-takeover.md](android/cp00-takeover.md). iMac adapts catch-up client-round #773 at baseline `28178d0a`; this documentation source is not a successor product round.
- CP-02: this map is in progress. The connected prototype is not implemented. Coordinator's parity directive, then incremental server contracts/fixtures and design critique, determine the next product increment.
- CP-03–07: all finding states are unchanged. The page references supply preparation coverage only. Keep the exact original failing suites and raw evidence; do not rename them PASS.
- CP-08: W-1 remains media diagnosis/held; W-2 remains one-image client until real five-image contract and live receipt; W-3 deferred by owner; W-4 consume recovered fixes once; W-5 retain each named follow-up; W-6 operator-owned.
- CP-09: coverage inventory covers 3 recipes (9 total layouts), 4 tiers and 2 platforms: 72 layout/tier/platform combinations, plus custom-role variants. Record applicable combinations and carry exact-source evidence instead of duplicating executions.
- CP-10: no release, production access, install, or acceptance is implied.

## Skills-used record

Read as text only, per the brief. No kit launcher, installer or hook ran; no UI edit occurred, so craft-floor is reserved for immediately before the first UI edit.

| Pin / section | Decision changed here | Artifact / validation |
|---|---|---|
| Impeccable `08d5b470`: SKILL, operate, distill, clarify | One task per page; current value before explanatory text; consequence and accurate next action; remove repeated captions | Catalog P01–P34 and disclosure rules; checked against canonical findings and current client source, not rendered yet. |
| Same pin: layout, typeset | List → detail/edit; preserve Verse typefaces and schemes; readable fixed roles and expanding rows | Navigation profiles and prototype long-name/large-text requirements; physical/render verification outstanding. |
| Same pin: harden, adapt.native, android | Distinguish denied/unavailable/empty/stale; explicit keyboard entry; save reachability and native Back/return proofs | State table and five journeys; no phone settings changed. Owner's accepted shell/Capacitor architecture and 44px circles override generic Material-rewrite suggestions. |
| Vercel rules `434b7f91`: command.md, Accessibility / Focus / Forms / Touch | Persistent labels, visible switch state, accessible icon names, no landing autofocus, inline errors | P08/P16/P31 and profiles; prototype must verify rendered behavior. |
| rora-android-phone (local SKILL.md) | Lock, read-only inspection, before/after preservation and no touch implied by JS evidence | CP-00 report and sanitized preservation receipt; lock released and no adb forwards. |
