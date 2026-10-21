# Reader contract and integration investigation — coordinator report

Date: 2026-10-18. Investigation only. Continued from Claude's handoff, completing its §8 steps 2–5 in order. No application fixes, migrations, builds, deployments, environment changes, phone operations, commits or pushes were performed in this continuation.

The existing Reader already has a shared runtime, three structural layouts, owner/member authority, work lifecycle operations, protected resources, native discussion, separate archive/curator identity, and a versioned Design Studio contract. The principal confirmed problems are setup wiring, split-save reconciliation, ineffective legacy design controls, a Reader invitation entry without a target command, and image-position editing without a save path. Work-create retry safety is incomplete in the visible client/service chain; database-level deduplication remains unverified. Discussion being locked after publication is an intentional v1 contract, not a missing edit implementation. See the source-backed contract map and L-series findings below.

## 1. Source and coverage record

| Field | Exact evidence / limitation |
| --- | --- |
| Checkout | /home/iamnaym0ri/projects/rora-verse-reader-investigation; local branch verse/reader-investigation |
| Source commit | ce477fc694f2805db541b2a8eec67dae869cd584 (abbreviated BASE / ce477fc6 below) |
| Frontend tree | ea6427d40a061ae759d03bc673d8c7cb20278d56 |
| Backend tree | d28820a94d26da2c774176abaa2bc17b1bc75070 |
| Baseline context | R3 410590b876cda4a004462c2a02d66b242d098b1c; main b4642c052118e47f296f9373b494e0deb673d1ae, as recorded in the handoff. These are source identities, not installed-build claims. |
| B5 Android comparison | 9bede78cb3121aa77d67715f95008fdb9e0b1bc2 (ANDROID below) |
| B5 server comparison | c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0 (SERVER below) |
| B5 iOS comparison | ec19d603937fae926b34d98ffd03e721540610bd; handoff reports no changes in the checked Verse/shared Reader paths. This does not mean the native iOS branch is unchanged. |
| Installed build / production | Not inspected. Handoff recorded /health at R2 4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35. This continuation could not reconfirm it; anonymous probes returned 403. |
| Recipe / layouts | reader / editorial_journal. Ink Archive, Reading Room and Broadsheet are registered; actual live layout usage is unknown. R/presentation/readerLayoutCatalog.js:24–83. |
| Role / fixture / route | Source paths evaluated for active owner, member, capability-bearing moderator and unavailable outsider. No authorized live account or Verse fixture was supplied or used. Routes traced through B/verseArch/recipes/readerRoutes.js:62–305. |
| Platform / viewport / keyboard | No browser or physical device reproduction. Phone composition inferred from root JSX and CSS; native keyboard/text-size behavior unverified. |
| Evidence types | Source inspection, immutable local git diffs, existing focused Node contract tests, and two anonymous HTTP read attempts. No screenshots or synthetic UI prototype. |
| Kit / rules | Already extracted kit and prior 123-entry checksum verification accepted from handoff; not extracted or verified again. README, 01–04, checkout AGENTS.md and the handoff govern scope. |
| Reference skills | Kit-pinned Impeccable 4.6.0 at 08d5b470495d242ca0470f4aeae1956c3a074f83: vendor/pbakaus--impeccable/.claude/skills/impeccable/SKILL.md and reference/audit.md. Vercel web-interface-guidelines at 434b7f91364665f2f733b310ec54809bf8f37937: vendor/vercel-labs--web-interface-guidelines/command.md. Used as audit guidance only; no vendor scripts or installation. |

**Citation convention:** Every unqualified source citation below is at BASE, not the current tip of any moving branch. F/ expands to rora-frontend/src/; R/ expands to rora-frontend/src/blocks/features/reader/; B/ expands to backend-logic/. Paths otherwise are repository-relative. Line intervals identify the causal code, not device observations. ANDROID and SERVER explicitly select the full B5 SHAs above. New B5 files have no BASE counterpart. The B5 map supplies counterpart locations for changed files referenced throughout the report.

**Evidence language:** “Code-confirmed” means source-supported, without device reproduction. A conditional failure described from code is not an observed runtime incident. “Hypothesis” requires reproduction. “Design recommendation” is a proposed experience, not an existing capability. All implementation findings are deferred; none is fixed by this report. L7 is an audit mismatch closed by the existing contract.

### Authoritative lane notice received

The owner supplied the actual notice text during this investigation: “Notice to the Verse lane: MAIN-B5 runs alongside you,” from the MAIN-B5 coordinator via the owner, dated 2026-10-17. This supersedes the provisional /home/iamnaym0ri/rora-relay-b5-context/docs/batch5/coexistence.md. The missing-notice dependency is **resolved**; no separate laptop file is required for this report.

The notice assigns B5 its branches/worktrees, F/main/**, F/components/**, native projects, rora-admin-portal/** and backend outside verseArch. Verse owns F/blocks/features/**, F/commands/**, F/designStudio/**, B/verseArch/** and F/pages/ShowcasePublicPage.jsx. Notify the owner before changes at the named Main/Verse boundaries, including useVersePresentation, MainCommentsSheet, Reader imports in Messages, VerseCreatorFlow, F/verses/** and entry routing. Preserve operation IDs and payloads with status-first recovery, membership non-disclosure, invite-only content boundaries, and B4's SceneDelegate.swift outer-scroll hold. The owner separately assigns design leadership to iMac and shared-client implementation to Android.

Only the investigation checkout was used for continuation work. B5 objects were read through this checkout's git database. There is no request to install, deploy, migrate, change accounts or send a relay message.

## 2. Contracts already supported

### Structure, navigation and authority

| Contract | Existing behavior and source | Integration consequence |
| --- | --- | --- |
| Layout choice | Three IDs: reader.layout.ink_archive.v1 (canonical), reader.layout.reading_room.v1, reader.layout.broadsheet.v1. R/presentation/readerLayoutCatalog.js:24–83; static root registry R/presentation/readerLayoutRegistry.js:41–56,91–100. Creator offers ReaderLayoutSelector and sends recipeLayout: F/pages/VerseCreatorFlow.jsx:593,756,1692–1693. | Do not remove a third layout to satisfy the brief's “two.” Live usage needs evidence. Preserve unknown-layout unavailable behavior. |
| Storage and locking | Existing verse_recipe_instances.runtime_flags.reader.layoutId; validation and projection in B/verseArch/reader/layoutSelection.js:21,143–219,255–256. Choice is at creation; there is no Reader post-creation layout selector in the inventoried provider. | No schema dependency for representing the three current layouts. A mutable-layout product would be a new contract decision. |
| One runtime | F/blocks/features/readerArchiveBlock.jsx:51–81 creates runtime and derives layout/design; :184–207 selects unavailable or one root. Compiler emits readerArchive alone, B/verseArch/templateCompiler/compiler.cjs:1042–1055. | Preserve shared behavior; roots own composition. Generic hero/navbar/ownerSetup blocks are not mounted into this Reader route. |
| Navigation and recovery | URL push/replace and dirty-transition handling R/useReaderRuntime.js:180–216; account-scoped recovery :75–87 and recovered composer draft :337–361. | Keep direct-entry and Back state, drafts and pending evidence when changing phone composition. Do not replace the runtime to redesign a root. |
| Membership and roles | B/verseArch/recipes/readerRuntimeService.js:285–327 requires non-predefined Reader/editorial_journal, active membership and a live Verse subaccount; outsider read fails as unavailable/404, missing subaccount as 503. Runtime identity/capabilities :776–823. | UI role labels cannot grant reads or owner writes. Owner profile/archive/work management differs from ordinary member self-profile editing. |
| Shared command authority | F/commands/verseAuthority.js:40–60,221–255,389–435 resolves roles/capabilities; F/blocks/features/commandPanelBlock.jsx:220–277 merges commands against live context. | Preserve custom capabilities and server authorization; “mod” in a provider is not permission to bypass capability checks. |

### Work, discussion and resources

Reader route prefixes below mean /verses/:id/reader. Source: B/verseArch/recipes/readerRoutes.js:62–305.

| User capability | Existing transport / behavior | Evidence and limits |
| --- | --- | --- |
| Browse/open works and saved works | GET /runtime, /works with lifecycle/limit/cursor, /works/:workId, /saved. | Routes :62–106; service bounded list default 24, range 6–48, body maximum 250,000 at B/verseArch/recipes/readerRuntimeService.js:48–65. |
| Publish | POST /verses/aesthetic/posts/create with multipart meta carrying Reader title/excerpt/topic/source/resources, body, visibility and initial discussionEnabled. | R/useReaderRuntime.js:532–568; B/verseArch/verseService.js:13590–13698,13845–13901. Existing create route; L6 is retry/reconciliation uncertainty, not an absent publish API. |
| Edit / feature / archive / restore | PATCH /works/:workId or POST /feature, /archive, /restore with expectedUpdatedAt and idempotencyKey. | R/useReaderRuntime.js:538–554,593–635; exact mutation keys B/verseArch/recipes/readerRuntimeService.js:57–65,1353–1364. Retain conflict and held-for-review outcomes. |
| Delete | DELETE /works/:workId with exact expectedUpdatedAt body. | R/useReaderRuntime.js:650–674; route B/verseArch/recipes/readerRoutes.js:287–299. Do not turn into an unversioned optimistic delete. |
| Save / presence | PUT /works/:workId/saved; POST /works/:workId/presence. | B/verseArch/recipes/readerRoutes.js:116–132. These are existing runtime actions, not missing Command Panel settings. |
| Discussion | GET discussion and paged replies; POST entry; PATCH/DELETE own entry. Creation requires enabled discussion and comment permission. | Routes :133–186; B/verseArch/recipes/readerRuntimeService.js:1196–1200,1241–1243,1258–1300. Creation uses native discussion operation handling; edit is mutateOwnedComment. Do not claim B5 Main/Profile edit receipts also apply to native Reader edits. |
| Shared discussion renderer | ReaderView imports NativeWorkDiscussion; it derives commentResource and uses one account/resource-scoped controller. | R/ReaderView.jsx:30; F/components/discussion/NativeWorkDiscussion.jsx:4–26,45–96. Shared engine is B5-owned. Reader can style rd-* classes and its renderComment result, preserving the B5 timestamp/editedSuffix extension. |
| Reference shelf / attachments | Resource Core lists, creates, edits, archives, removes, attaches/detaches and resolves access; Reader declares only Verse attachment scope. | F/api/verseResourcesCore.js:197–345; B/verseArch/templateCompiler/diversityCatalog.cjs:2351–2353. Protected access URLs are resolved when opening, not persisted into Reader work metadata: R/ReaderView.jsx:15–17,540–549. |
| Work cover metadata | coverResourceId is normalized/projected and validated as a same-Verse active clean resource. No cover picker or rendering consumer was found in the Reader composer/roots/view trace. | R/readerWork.js:129; B/verseArch/recipes/readerMetadata.js:194–200,228–285,330; B/verseArch/verseService.js:13681–13693. Storage support exists; a cover UI is a product/presentation decision, not proof a backend dependency is missing. |

### Native identity, fonts and media

The official Verse name, the archive display name and the curator profile are different identities. Reader host uses runtime.identity.verseTitle for official chrome and a separate archive display name; compiler derives archiveDisplayName from reader.displayName with the official name as fallback. Archive edits write reader.displayName and tagline, not name. Sources: F/blocks/features/readerArchiveBlock.jsx:105–125; B/verseArch/templateCompiler/compiler.cjs:766–783; R/useReaderRuntime.js:862–890. Clearing tagline can reveal the builder description fallback (L8).

| Role / media | Authority and consumers | What a redesign must preserve |
| --- | --- | --- |
| Reader native identity font | F/verses/identityFonts.css:5 defines Cormorant Garamond with Georgia/serif fallback; imported by F/index.css:1. rora-frontend/index.html:22 loads /fonts/rora-fonts.css; Cormorant @font-face at rora-frontend/public/fonts/rora-fonts.css:107–114. | Missing font binaries in this sparse checkout are not evidence of missing shipped fonts. Loading/rendering on phones remains unverified. |
| Recipe editorial roles | F/verse-reader.css:73–100 fixes legacy recipe canvas/type; :159–173 maps accent, JetBrains Mono, Spectral and native Reader identity family; :183 onward supplies separate note faces. | Do not make body text inherit an official title font. Preserve separate archive-name, curator-name and work-title roles. |
| Native title in Main | BASE B/roraArch/services/verseMembershipPayloadService.js:176–187,602–606 chooses projected designFontDisplay, themeFontDisplay, compiled designTokens.fontDisplay, then themeTokens.fontDisplay. BASE F/main/feed/useVersePresentation.js:13–48 also has recipe fallback logic. | SERVER extracts the same font rule into B/roraArch/contracts/verseNativeFont.js:9–20, imported by membership service :23. ANDROID F/main/feed/useVersePresentation.js:29–32,48–55 uses packet/cache native identity for the official title; work-title styling stays separate. New ANDROID F/main/feed/NativeVerseTitle.jsx:1–7 must survive integration. |
| Design Studio read/write | R/readerPresentationTokens.js:28–39,44–86,107–127 selects V1 or successor and projects only allowed surfaces. F/designStudio/designStudioClientCore.js:12–35 supplies bootstrap, targets, dry-run and apply with binding/revision and idempotency key. | V1 has 7 surfaces / 11 editable coordinates; successor adds discussionBackground for 8 / 12. Do not treat all archives as already bound to the successor. |
| Editable Studio roles | F/designStudio/core/recipes/reader/readerShapeContract.mjs:210–377: readerBackground, interfaceFontFamily; mastBackground, verseTitleColor; displayNameFontFamily/Color/Scale; railBackground; cardBackground, curatorNameFontFamily; workTitleFontFamily. featured_work has no editable properties at :362–363. Successor F/designStudio/core/recipes/reader/readerShapeContractV2.mjs:41–70 adds discussion background. | All layouts consume the same contract. An empty property list is intentional protection, not an omitted form. Studio requires an exact descriptor and active-owner design capability: F/commands/providers/runtimeCommands.js:23–44. |
| Hero/background/search media | Panel slots F/blocks/features/commandPanelDesignSection.jsx:20–39; GET current visuals :165–178; upload :214–243. Server slot mapping B/verseArch/verseService.js:18066–18100; owner read :18106–18159; upload admission :18172–18259 and release handling :18274 onward. | Hero/background are builder showcase fields; search uses browseAnimationUrl. Upload may return 202 pending checks, not immediate public success. L13 concerns position-only editing. |
| Media selection outside Reader | B/verseArch/shared/verseHeroImage.js:74–116 chooses canonical hero/background/search; membership banner B/roraArch/services/verseMembershipPayloadService.js:590–597 uses search, then own hero, then black. F/main/utils/overviewMedia.js:20–27 consumes the projected media. | Shared upload does not mean the Reader root paints a hero or background image; compiler emits only readerArchive (:1042–1055). Do not confuse Verse Library/Overview images with work coverResourceId or Studio background color. |
| Curator/member avatar | R/useReaderRuntime.js:903–925 stages avatar.sq upload with an operation key and offers discard; curator save :1017–1031, member save :1199–1200. B/verseArch/recipes/readerRuntimeService.js:161–208 validates managed same-Verse media and attempts lifecycle finalization; :361–407 projects pfp/protected renditions. R/parts/ReaderParts.jsx:66–79,548,608 and R/ReaderView.jsx:84 render protected media. | Keep Resource/media authority. Avatar URLs are not arbitrary permanent public links. Profile-save versus upload-finalization failure is a conditional risk in L5, not a proven broken avatar path. |

## 3. Command Panel inventory for Reader

This inventory covers declared Reader commands, shared sections instantiated for Reader, and controls reachable through those entries. It does not invent commands from a future/live manifest. Shared manifest commands can add validated declarations (F/commands/providers/manifestCommands.js:119–134); actual live compiled manifests were unavailable. Reader's declaration enables resources, design, setup, diagnostics and reporting, but disables communication/chat/rooms/channels; member-account panel is unavailable, messaging deferred and Support not applicable. Source: B/verseArch/templateCompiler/diversityCatalog.cjs:2329–2368.

O = owner with required capability; M = member with required capability; Mod = moderator/custom actor with the named capability. All writes remain server-authorized. “Explicit” means user submits a draft; it does not imply a transaction or durable retry receipt. Proposed sections are design recommendations for the later phone page.

### Reader commands and reachable editors

| User task | Existing control/path | Recipe/role | Mutable or locked | Read/write source | Save model | Current wiring | Proposed section |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Publish work | reader:new-work → new-work runtime action | Reader O, content.publish | New work; initial discussion choice | F/commands/providers/readerCommands.js:35–46; R/useReaderRuntime.js:1307–1312,532–568 | Explicit recovered composer draft; create request lacks retry key | Existing composer; L6 | Content → Publish |
| Edit work fields | Work toolbar → composer; title, excerpt, body/file, topic, visibility, source label, attached resources | Reader owner; work capability | Mutable metadata/body; discussion locked after publish | R/ReaderComposer.jsx:154–212; R/useReaderRuntime.js:538–554; server editable fields B/verseArch/recipes/readerRuntimeService.js:57–65 | Explicit versioned mutation; truthful review outcome | Existing, not a global Panel setting | Content → work context |
| Open/add references | reader:open-references / reader:add-reference | Open for permitted readers; add Mod + resources.manage | Navigation / mutable resources | F/commands/providers/readerCommands.js:49–74; R/useReaderRuntime.js:1313–1314; Resource rows below | Navigation then explicit create | Add routes to shared library create flow | Content → References |
| Curator page | reader:open-curator | Permitted readers | Read | F/commands/providers/readerCommands.js:77–86; R/useReaderRuntime.js:1317 | None | Existing navigation | Identity → Curator |
| Archive identity and notes | reader:edit-profile; archive display name, description, note texts | O settings.manage | Mutable archive content, not official Verse name | F/commands/providers/readerCommands.js:93–105; R/useReaderRuntime.js:866–900; config + PUT /reader/notes | Explicit two-request save | L4 partial outcome; L8 empty description fallback | Identity → Archive |
| Curator profile/favourites | reader:edit-curator; display name, bio, links, avatar, up to 3 works | O settings.manage | Mutable local curator profile | Provider :107–119; R/useReaderRuntime.js:903–925,1017–1057; service limits B/verseArch/recipes/readerRuntimeService.js:53–55 | Stage avatar, then explicit profile + favourites requests | L5 partial outcome | Identity → Curator |
| Setup | reader:view-setup; runtime:setup-progress when pending; six task rows | O settings.manage | Read progress / task navigation | Provider :122–134; F/commands/providers/runtimeCommands.js:48–69; R/useReaderRuntime.js:1286–1321 | Local show/dismiss; task side effects use their own saves | L1–L3, L9, L11 | Setup; completion summaries in relevant pages |
| Share archive | reader:share-archive | Permitted readers | Action, not access change | Provider :139–149; R/useReaderRuntime.js:799–818 | Native share/clipboard then local completion | Link copying does not create admission or an invite token | Archive action; not an access setting |
| Legacy design | reader:design → design customize sheet | Unbound Reader O settings.manage | Preset; accent; five ineffective selectors | Provider :151–185; F/blocks/features/actionSheetBlock.jsx:1171–1219,1241–1299 | Explicit config save; reset local draft before save | L10; emptyState/banner declared but not rendered | Appearance → supported legacy controls |
| Bound design | design:studio | Exact descriptor + active O design.manage | Contract coordinates above | F/commands/providers/runtimeCommands.js:23–44; F/designStudio/designStudioClientCore.js:12–35 | Preview/dry-run then explicit revision-checked apply | Replaces legacy command only when authorized | Appearance → Design Studio |
| Analytics shortcut | reader:stats → analytics | Mod analytics.view | Read | Provider :191–203 | Read/refresh | Existing shared analytics | Activity → Analytics |
| Report archive | reader:report-archive; reason/details form | Members permitted to report | Submission | Provider :209–218; B/verseArch/templateCompiler/diversityCatalog.cjs:146–174,2359 | Explicit report POST /moderation/reports | Declared inline report; no Reader review-queue surface declared | Reports and moderation → Report |
| Work/local reading actions | Save, feature/unfeature, archive/restore/delete, Ink/Paper, Focus; own member profile | Per runtime capability; reading modes local | Work lifecycle mutable; local reading preferences | R/ReaderView.jsx:399–462; R/useReaderRuntime.js:593–674,1199–1200 | Lifecycle explicit; modes local; profile explicit | Preserve work context; do not force all actions into Panel | Work actions / Your profile |

### Shared panel sections, controls and save behavior

Section declarations: B/verseArch/templateCompiler/commandPanelContract.cjs:27–40. Actual component dispatch: F/blocks/features/commandPanelBlock.jsx:973–1031. Global info/help: F/commands/providers/globalCommands.js:10–35. Header search/exit/close and section navigation: F/blocks/features/commandPanelBlock.jsx:812–927.

| User task | Existing control/path | Recipe/role | Mutable or locked | Read/write source | Save model | Current wiring | Proposed section |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Find commands / navigate / leave panel | Search, section navigation, Close, Exit Verse; View Verse info; Help | Shared, gated commands | Local navigation | commandPanelBlock :812–927; globalCommands :10–35 | Immediate; no settings write | Existing shell; exit differs from membership leave | Page header + section index |
| Overview | Current gauges and quick commands | Shared owner panel; tier-specific member/visitor home | Read / links | F/blocks/features/commandPanelInsightsSection.jsx:153–212; F/blocks/features/commandPanelAudienceSections.jsx:207–293 | Read | Keep command shortcuts and unavailable states | Command home |
| People search / refresh / history | Members directory, search, selected member, owner historical roster | Insiders members.view; moderation tools separately gated | Read | F/blocks/features/commandPanelMembersSection.jsx:185–218,229–307 | GET members; owner role/event reads | Roles and member history are separate sources; event history bounded | People and access → People |
| Roles | Roles editor, capability choices, explicit Save | O; server validates | Mutable role definitions | Same file :255–281,410–450,533–545; PUT /verses/:id/roles | Explicit; rejected entries and errors retained | Do not reduce custom capability bundles to one hardcoded role | People and access → Roles |
| Member actions | Mute/unmute, kick; owner ban/unban/set role; notes | Mod members.moderate; owner extras | Mutable | Same file :452–513; POST members/:subaccount/moderate with action/note/durationMinutes/targetRole; POST member notes | Explicit with confirmation for actions; explicit note add | Server-gated existing member operations, not per-work comment moderation | People and access → member detail |
| Report member / account / messaging | Report; account unavailable and messaging deferred for Reader | Members moderation.report | Report mutable; others unavailable | Same file :380–387; B/verseArch/templateCompiler/diversityCatalog.cjs:2366–2367 | Report flow | Do not display fake success or invent account/messaging support; Reader's own profile UI is separate | People → member detail |
| Invite | Owner + Invite button | Reader O | Intended action | commandPanelMembersSection :389–399,548; commandPanelBlock :977–980 | No Reader target request reached in declared setup | L12: looks for absent comms:invite | People and access, only with real admission contract |
| Resource browse/search/status | Library, filters, refresh, access/open, storage note/status | Members resources.view; member tier mineOnly; managers broader | Read | F/commands/providers/resourceCommands.js:46–98; F/blocks/features/commandPanelResourcesSection.jsx:200–250,712,942–959; F/api/verseResourcesCore.js:197–234 | Reads; resolve protected access on open | Backend viewer permissions authoritative | Content → Resources |
| Add resource | Add link, text note, file; title/description/visibility; optional attach | Mod resources.manage | Mutable | resourceCommands :102–161; commandPanelResourcesSection :382–434,989–992; verseResourcesCore :202–226 | Explicit; attachment may be a second operation | Existing partial-attach result distinguishes created resource from failed placement | Content → Resources → Add |
| Edit/archive/remove resource | Edit metadata/visibility; archive; delete/removal | Capability/ownership from resource response | Mutable lifecycle | commandPanelResourcesSection :436–501; verseResourcesCore :239–253 | Explicit; confirmations and result/error state | Removal explanation retains underlying bytes/placement semantics; no restore UI observed | Content → resource detail |
| Attach/detach resource | Reader's Attach Verse scope; detach existing placement | Authorized resource manager | Mutable placement | commandPanelResourcesSection :507–545; verseResourcesCore :258–345; diversityCatalog :2351–2353 | Explicit placement request | No Reader room/channel scope exists | Content → resource placement |
| Starter packs | List → preview → import; default/library_only where supported | Resource manager; pack compatibility checked | Mutable import | F/blocks/features/commandPanelResourcePacksPanel.jsx:59–115; F/api/resourcePacksCore.js:155–173 | Explicit import and outcome summary; refresh library | Existing resource-packs endpoints, not a missing dependency | Content → Resources → Starter packs |
| Resource reporting | Report selected resource | Reporting capability | Submission | commandPanelResourcesSection :547 onward | Explicit report | Retain target identity | Reports and moderation |
| Verse visuals | Hero, background, search image; choose/replace; drag position for hero/background | O settings.manage | Images mutable; position-only lacks save | F/blocks/features/commandPanelDesignSection.jsx:20–39,70–122,165–178,214–243,280–316 | File selection is draft; explicit per-slot upload, pending checks possible | L13; these images do not imply Reader work covers | Appearance → Verse images, with honest destination labels |
| Insights | 7-day current analytics summary | O settings.manage panel | Read | F/blocks/features/commandPanelInsightsSection.jsx:397–418 | Read/refresh | Summary, not a second mutation surface | Activity → Summary |
| Logs | Verse audit log, newest bounded rows | O settings.manage | Read | Same file :336–394; GET /admin/audit?limit=25 | Read | Not a complete account/security/event export | Activity → Audit log |
| Analytics | Current gauges, declared dimensions, window, reload | analytics.view | Read; local window selection | F/blocks/features/commandPanelTelemetrySections.jsx:49–89; F/commands/operationalTelemetry.js:6–7,35–48 | GET operational-telemetry; windows 24h/7d/30d/all | Distinguish unavailable, unknown and zero | Activity → Analytics |
| Diagnostics | Health signals, window, reload | diagnostics capability | Read | commandPanelTelemetrySections :183–218; diversityCatalog :2361–2365 | Default 24h read; same telemetry transport | Recipe-declared signals; no claim every live signal exists | Advanced → Diagnostics |
| Attached services | Declared moderation/analytics service cards; attach/pause/resume/detach | Owner manage, moderator permitted read | Mutable lifecycle where offered | F/blocks/features/commandPanelServices.jsx:223–251,404 onward; F/commands/serviceBindings.js:52–57,110–144 | GET services; explicit POST services/:key/:action | Conditional on server declarations; no evidence a particular Reader has a service attached | Advanced → Services |
| Inline operational form | Reader report form; generic field validation, submit, typed outcomes | Declared/gated control | Explicit mutation | F/blocks/features/commandPanelControlSurface.jsx:161–242,497,542–699,890–929 | Await declared intent/request; partial/error result retained | Reader publish/identity open runtime editors; they are not automatic generic inline writes | Preserve corresponding destination |
| Membership leave / Verse archive | Member Leave; owner Archive Verse | Active member / O | Membership/Verse lifecycle | F/blocks/features/commandPanelAudienceSections.jsx:237–246,327–364 | Explicit POST /rora/main/verses/leave or /verses/:id/archive | Different from Exit Verse and from B5 persona dormancy | Advanced → Membership / Archive Verse |
| Support / moderation queue | Reader Support not applicable; report form exists, no Reader queue declaration | Reader | Unavailable / product decision | diversityCatalog :2359,2368; commandPanelBlock :991 | No invented mutation | Missing UI declaration does not establish missing moderation backend | Expose only supported controls |

Phone organisation recommendation: a dedicated Command page with a short section index and subordinate pages for Identity, Appearance, Content, People and access, Reports and moderation, Activity, and Advanced; Setup can link to the relevant unfinished task. Member home retains Your profile/Your resources/People with capabilities. Preserve search, Help, Exit Verse and a Back path that returns to the original work/list state. Every current control in the tables must either retain a destination or show its real unavailable/locked state. This is a design recommendation for iMac, not implemented routing.

## 4. Logic findings — L-series

For all findings: evidence file is this report's pinned source trace; observation date is 2026-10-18. No device/platform/fixture was exercised. Reproduction steps below are acceptance journeys for future authorized isolated fixtures, not completed reproductions. Priority is the investigator's recommendation: High before trusting affected saves; Medium before calling the relevant control complete; Low for bounded usability/copy work. Android owns shared-client implementation; server work needs the corresponding owner; iMac owns design review. All layouts are affected unless stated otherwise. No fixes were made.

### L1 — Command Panel setup tasks do not resolve to Reader commands

- **Classification / impact:** Code-confirmed source-supported defect; Medium. Owner Setup lists six tasks without a resolvable Open command under the declared Reader configuration.
- **Source / causal trace:** B/verseArch/templateCompiler/diversityCatalog.cjs:2371–2376 declares OPEN_READER_ARCHIVE_SETTINGS, OPEN_READER_TOPICS, OPEN_READER_WORK_COMPOSER, OPEN_RESOURCE_CREATE, OPEN_READER_FEATURE_PICKER and OPEN_SHARE_SHEET without commandId. F/blocks/features/commandPanelOperationalSections.jsx:116–137 resolves a declared ID or matching intent; F/commands/providers/readerCommands.js:23–25,35–218 instead uses READER_RUNTIME_ACTION and other specific intents. Targeted frontend searches found no handlers for those six declared task intents.
- **Expected / actual source behavior:** A task opens its real existing editor/action. The resolver returns null for these declarations; a disabled/missing Open affordance is not a completed task.
- **Responsibility / proposal:** Shared panel resolution plus Reader manifest contract. Map tasks to stable commands/actions, preserving older compiled manifests; do not add six duplicate editors.
- **Acceptance / constraints:** In isolated new and older Reader fixtures, each unfinished task reaches its intended action, returns safely, and never marks success on navigation alone. All three layouts; owner versus member; Android and iOS after source tests. Coordinate compiler changes; avoid B5 shared controller edits.
- **Disposition / dependency:** Deferred to Command Panel logic phase; existing runtime actions are available. No missing API blocks basic repair.

### L2 — Setup has different completion authorities

- **Classification / impact:** Code-confirmed integration gap; Medium. Owner may see different completion in Reader and Command Panel.
- **Source / causal trace:** Panel merges recipeState.setup_tasks and setup_progress at F/blocks/features/commandPanelOperationalSections.jsx:154–163. Reader derives work/resource/description/share state at R/readerRuntimeModel.js:184–202 and R/useReaderRuntime.js:1286–1292. B/verseArch/recipes/readerRuntimeService.js:262 defines deriveReaderSetup, but targeted backend references found no caller. Recipe-state handler invokes Channel Hub derivation at B/verseArch/verseService.js:21113–21120, not Reader derivation.
- **Expected / actual source behavior:** Finishing a task through any valid entry should agree after refresh. Reader local derivation does not feed the panel's authority; the code paths are separate. No particular live Verse's checklist was inspected.
- **Responsibility / proposal:** Reader setup projection and shared panel contract. Select one server-backed completion projection, preserving explicit completion where needed; wire existing contract rather than persisting layout-specific flags.
- **Acceptance / constraints:** Complete tasks through both surface and panel, reopen/reload, compare. Include genuinely empty archive, failed save and historical completed task. Server contract tests plus both phone platforms; do not run production SQL.
- **Disposition / dependency:** Deferred; existing setup storage/projection machinery exists. Semantics of completion need agreement, not a new database by default.

### L3 — Share completion and checklist dismissal are session-local

- **Classification / impact:** Code-confirmed behavior; Medium if persistent setup is intended, otherwise copy/product clarification.
- **Source / causal trace:** R/useReaderRuntime.js:135–136 stores shareCompleted/setupVisible in React state; :799–818 sets shareCompleted after sharing; :1286–1292 consumes it. No durable setup-completion write is made there.
- **Expected / actual source behavior:** A promised completed/dismissed setup state should survive remount. These two flags do not. Other tasks can derive from durable work/resources; this is not a claim that every checklist item is transient.
- **Responsibility / proposal:** Reader setup state. Persist only the agreed completion/dismissal facts through the existing setup contract, or label dismissal as temporary. Do not equate opening the share sheet with successful admission of a reader.
- **Acceptance / constraints:** Share success/cancel/failure, dismiss, reload, switch authorized fixtures/accounts, return. Both platforms; no lost drafts or cross-account flags.
- **Disposition / dependency:** Deferred; depends on L2's chosen completion authority and product semantics.

### L4 — Archive identity and notes save without partial-success reconciliation

- **Classification / impact:** Code-confirmed split-save defect; High for trustworthy owner saves. A one-sided success is possible; no failure was injected here.
- **Source / causal trace:** R/useReaderRuntime.js:874–890 launches canonical config mutation and PUT /reader/notes via Promise.all. :893–899 updates runtime/closes only after both succeed, otherwise reports one generic failure. The config request carries an idempotency key; the combined action is not one transaction.
- **Expected / actual source behavior:** The editor must report which values saved and retain unresolved edits. Source cannot reconcile a successful config write followed by notes failure, or the reverse.
- **Responsibility / proposal:** Reader editor orchestration. Read/reconcile each existing result and show truthful partial outcome; keep operation/payload identity on retries. A server transaction is an option only after contract review, not an assumed prerequisite.
- **Acceptance / constraints:** Isolated transport failures in each request independently, reload, retry unchanged payload, edit again. Verify canonical reads and notes agree with reported outcomes; preserve official Verse name. Android/iOS form return journey after unit/integration checks.
- **Disposition / dependency:** Deferred; existing APIs suffice for a client reconciliation slice.

### L5 — Curator/favourites split save; staged avatar adds a conditional risk

- **Classification / impact:** Partial-save defect is code-confirmed; High. Avatar loss is a **hypothesis**, not reproduced.
- **Source / causal trace:** R/useReaderRuntime.js:1017–1057 saves curator profile and favourites in parallel, updating local state only on combined success. Avatar cancellation/discard is at :917–925,950–954. Server stores profile at B/verseArch/recipes/readerRuntimeService.js:682–704 and avatar lifecycle finalization catches/warns on failure at :184–208. B/verseArch/resources/verseResourceService.js:1168–1205 discards only an actor-owned staged upload.
- **Expected / actual source behavior:** Partial success must not appear wholly unsaved. Normal already-bound media is refused by discard: initial non-staged lookup produces 404, a binding race produces 409. Thus the handoff's blanket “bound discard returns 409” is too broad. The risky combination would require profile persistence, failed lifecycle finalization, another request failing, and later cancellation while the resource remains staged.
- **Responsibility / proposal:** Reader editor reconciliation; Resource lifecycle owner for the conditional staging issue. Retain saved-profile evidence, reconcile favourites separately, and prove avatar binding before discarding a staged reference.
- **Acceptance / constraints:** Isolated one-sided failures with/without avatar, successful binding then cancel, and induced finalization failure. Verify resource/profile state; do not reproduce by deleting live owner media. Both phones for form/Back behavior after service tests.
- **Disposition / dependency:** Partial-save repair deferred; avatar failure scenario needs isolated server evidence. Do not report a confirmed data-loss incident.

### L6 — Work-create has no visible retry key; database deduplication remains unknown

- **Classification / impact:** Missing client/service operation key is code-confirmed. Duplicate creation after ambiguous response is a **hypothesis**; High investigation priority before retry behavior changes.
- **Source / causal trace:** R/useReaderRuntime.js:538–568 keys edits but sends create multipart meta with no idempotencyKey/operationId. B/verseArch/verseService.js:13590–13698 validates Reader create; :13845–13901 applies gates then calls createVersePost without a retry coordinate. B/verseArch/verseModel.js:1903–1904 delegates to B/shared/sharedModels.js:326–359, which calls create_verse_post without one. SERVER counterpart create path is unchanged apart from +2 lines in verseService and +1 in verseModel.
- **Expected / actual source behavior:** After server acceptance and lost response, retry should reconcile the original operation rather than possibly publish twice. No such operation identity was found along this visible chain. The function body/constraints behind create_verse_post are absent from the inspected committed source, so uniqueness or other database deduplication cannot be ruled out.
- **Evidence limit:** B/scripts/sql/2026-08-21_public_schema_exposure_hardening.sql:250–261 records grants/signature, not the body. Historical docs/archive/2026-09-09-consolidation/reports/privacy-tos-recon-2026-09-06/database-metadata.json:32337–32339 records the signature. docs/reports/phase8b-followup-edit-gate-2026-10-03-evidence/production-catalog-comparison.json:14–18 records a hash. Neither certifies current SQL behavior. No production SQL was run.
- **Responsibility / proposal:** Reader create client + shared create/receipt contract, coordinated with B5 server owner because B/shared is B5 territory. Obtain an owner-provided function definition/contract or an authorized disposable fixture first; then decide whether existing receipt infrastructure can cover create. Never blindly retry with a new ID.
- **Acceptance / constraints:** In isolation, accept create then drop response, restart client, recover status, retry identical operation/payload, and verify one work; reject changed-payload reuse. Include review-pending response, file/resource dependencies and account switching. Both phones only after implementation authorization.
- **Disposition / dependency:** Deferred. Genuine missing evidence: database function body/retry semantics and isolated end-to-end receipt proof. This report does not prescribe a migration.

### L7 — Discussion setting on edit is intentionally locked (audit mismatch)

- **Classification / impact:** Code-confirmed intentional contract; no defect filed. Corrects the handoff's unresolved suspicion.
- **Source / causal trace:** R/ReaderComposer.jsx:182–194 explicitly says discussion cannot change after publication in Reader v1 and offers the checkbox only for create. B/verseArch/recipes/readerRuntimeService.js:57–59 excludes discussionEnabled from editable fields; :1354–1359 rejects unknown Reader keys. B/verseArch/recipes/readerMetadata.js:169–170 preserves the existing value on update.
- **Expected / actual:** Create chooses open/closed; edit explains the lock. Client and server agree. No new edit endpoint is needed to satisfy this contract.
- **Responsibility / acceptance:** Reader contract; retain the explanatory locked state on both phones and all layouts. Test create-open, create-closed, edit each, and reject attempted discussionEnabled patch. Any future mutability is an owner product decision with discussion/moderation implications.
- **Disposition:** Closed as audit mismatch; not “fixed.”

### L8 — Clearing archive description can reveal an older fallback

- **Classification / impact:** Code-confirmed conditional fallback; visible symptom is a **hypothesis** until a fixture has nonempty builder description. Medium.
- **Source / causal trace:** R/useReaderRuntime.js:879 writes empty tagline. Compiler B/verseArch/templateCompiler/compiler.cjs:780 uses tagline || description || ''; runtime B/verseArch/recipes/readerRuntimeService.js:800 projects that subtitle; host F/blocks/features/readerArchiveBlock.jsx:108 falls back to ui.subtitle when runtime description is empty.
- **Expected / actual source behavior:** If clear means deliberately empty, reread should stay empty. With an older description present, fallback can repopulate it.
- **Responsibility / proposal:** Canonical archive description semantics, not CSS. Distinguish unset from explicit empty without inadvertently deleting the official Verse description.
- **Acceptance / constraints:** Fixture with both descriptions, clear archive description, save/reload/open from Main; also absent and never-set values. Both phones after contract tests.
- **Disposition / dependency:** Deferred; owner decides clear-versus-fallback semantics. Existing config mutation is available.

### L9 — Open setup checklist does not guarantee a visible checklist

- **Classification / impact:** Code-confirmed command/render mismatch; Medium/Low.
- **Source / causal trace:** R/useReaderRuntime.js:1319 sets archive section and setupVisible=true. R/roots/ReaderInkArchiveRoot.jsx:115–122 and R/roots/ReaderReadingRoomRoot.jsx:301–306 suppress the checklist for first-run or completed states; Broadsheet also conditions its setup composition at R/roots/ReaderBroadsheetRoot.jsx:414–419.
- **Expected / actual source behavior:** An explicit Open command should show checklist or an intentional completed/first-run explanation. It can navigate to archive while the checklist remains suppressed. This is not a claim the command always has zero visible effect.
- **Responsibility / proposal:** Reader runtime/root rendering. Give explicit invocation a destination independent of home-card suppression, preserving first-run publishing emphasis.
- **Acceptance / constraints:** New, partially completed and fully completed fixtures; open from a work and from archive, then Back. All layouts and both phones.
- **Disposition / dependency:** Deferred; coordinate with L1/L2 rather than building another setup authority.

### L10 — Five rendered legacy design selectors do not reach the Reader surface

- **Classification / impact:** Code-confirmed source-supported defect for unbound archives; Medium. Corrects handoff's tentative count of seven visible controls.
- **Source / causal trace:** B/verseArch/templateCompiler/diversityCatalog.cjs:2274–2283 allows eight legacy fields. F/blocks/features/actionSheetBlock.jsx:1095 consumes the allowlist; :1241–1242 renders palette/surface, :1290 density, :1294 navigationSkin, :1299 typography. Accent renders at :1243–1283. emptyState and banner have no rendered field in this sheet. F/verse-reader.css:73–100 pins the relevant surface/type behavior; :159–161 consumes --rora-accent. F/commands/providers/readerCommands.js:153–185 documents the legacy retirement rule.
- **Expected / actual source behavior:** A saved setting should affect its advertised surface or explain why locked. Palette, surface, density, typography and navigationSkin are visibly offered without the intended Reader effect; navigationSkin has only one allowed value. Seven declared fields are ineffective, but only five ineffective selectors are rendered. Presets can still change accent, so they are not wholly inert.
- **Responsibility / proposal:** Legacy design schema/rendering, coordinated across shared sheet and Reader. Remove/label unsupported edits only after accounting for existing values; keep working accent until an authorized Studio replacement exists. Do not silently bind archives or mutate design contracts.
- **Acceptance / constraints:** Unbound archive: change each offered field, explicit save/reload, inspect actual tokens. Bound V1 and successor: exact Studio descriptor, one design entry, role/active-owner gates intact. All layouts and both phones.
- **Disposition / dependency:** Deferred; no new backend endpoint required for truthful legacy controls.

### L11 — Choose topics opens a work composer

- **Classification / impact:** Code-confirmed task-label mismatch; Low/Medium. No archive taxonomy editor was found.
- **Source / causal trace:** R/useReaderRuntime.js:1298 maps choose-topics to beginCompose(null); presets are derived at :162–167, and R/ReaderComposer.jsx:199–203 edits a work topic using a datalist. Declared task copy asks for archive categories at B/verseArch/templateCompiler/diversityCatalog.cjs:2372.
- **Expected / actual source behavior:** The task should explain that topics emerge from works, or open a real archive topic manager. Current action is publishing, not an archive-level CRUD contract.
- **Responsibility / proposal:** Reader setup copy/task semantics. Prefer truthful wording with current capability unless owner explicitly wants managed taxonomy.
- **Acceptance / constraints:** New archive → task → create first topic/work → revisit filters and completion; cancel must not mark done. Both phones, all layouts.
- **Disposition / dependency:** Deferred copy/logic work; taxonomy is a product decision, not automatically a missing API.

### L12 — Reader owner + Invite points to an absent command

- **Classification / impact:** New code-confirmed wiring defect under the declared Reader configuration; Medium.
- **Source / causal trace:** F/blocks/features/commandPanelMembersSection.jsx:548 always offers owner + Invite. F/blocks/features/commandPanelBlock.jsx:977–980 searches comms:invite, otherwise focuses that nonexistent row. The archetype provider emits it only for chat_community (F/commands/providers/archetypeCommands.js:44–54,86–91); shared invite provider excludes Reader at F/commands/providers/inviteCommands.js:16–19. Reader provider has share-archive but no invite command (:139–149). A future/live manifest could explicitly add a command; none is declared in the traced Reader configuration.
- **Expected / actual source behavior:** A visible Invite must reach an authorized admission flow. The declared Reader path falls back to focusing a missing row; copying an archive link is not equivalent to an invite token.
- **Responsibility / proposal:** Shared Members entry gating plus Reader admission exposure. Gate the button on a usable command or explicitly wire the existing invitation contract after permission review. Preserve nonmember/invite-only non-disclosure.
- **Acceptance / constraints:** Owner/member/custom roles; public and invite-only isolated fixtures; command absent/present. Verify no dead action and no content leak; Android/iOS. No production invitations issued for this audit.
- **Disposition / dependency:** Deferred; Reader exposure decision and contract review, not proof an invitation backend is absent.

### L13 — Existing-image position changes have no save path without a new file

- **Classification / impact:** New code-confirmed shared design defect; Medium. Applies to Reader's owner image panel and other consumers of that panel.
- **Source / causal trace:** F/blocks/features/commandPanelDesignSection.jsx:70–122 allows dragging/repositioning; :214–225 refuses save without draft.file; :283–316 enables Apply only with a new file. Positions are submitted with hero/background uploads; there is no position-only request in this component.
- **Expected / actual source behavior:** Repositioning a current image should either save explicitly or clearly be unavailable. The local preview can move while the save button stays disabled.
- **Responsibility / proposal:** Shared design panel and canonical media config boundary. Either expose an authorized position-only config update with explicit dirty state or restrict repositioning to an upload draft. Review canonical config support before adding any media endpoint.
- **Acceptance / constraints:** Existing hero/background with no replacement, replacement file, cancel, failed save, pending-check upload, reopen. Search slot has no hero-position semantics. Both platforms with pointer/keyboard access.
- **Disposition / dependency:** Deferred; no evidence a new media-storage dependency is needed. Shared-client change must retain existing admission/release outcomes.

## 5. Phone layout comparison and presentation findings

All composition statements here are **code-confirmed**, not measured device results. The template's two-layout table is expanded to three because the catalog actually registers three. No live Verse was changed to manufacture coverage.

### Composition sources

| Layout | Phone composition and scroll ownership | Exact sources |
| --- | --- | --- |
| Ink Archive | Persistent chrome; at ≤680px separate title, action and horizontally scrolling section rows. Archive identity, first-run or setup, curator/notes, featured work, then works/topic index. Single rd-scroll main beneath chrome; no phone dock. Coarse-pointer controls have a size floor. | R/roots/ReaderInkArchiveRoot.jsx:79–134,202–286,364–428; F/verse-reader-ink-archive.css:230–249,273–311,320–325. |
| Reading Room | Root-width bands; compact index below 980, phone below 700. Phone topbar keeps title; standing index becomes a dialog. Main/context stacks: featured and works, with notes/curator/references in context. Bottom dock contains Index, current-section label and owner New/member Share, subject to first-run state. Index dialog retains room/topic/profile/navigation actions. Single rd-scroll canvas; dock outside it. | R/presentation/readerLayoutBands.js:39–46; R/roots/ReaderReadingRoomRoot.jsx:74–79,93–148,225–359,492–610; F/verse-reader-reading-room.css:26,290–317. |
| Broadsheet | Root-width bands; below 700 one-column catalogue and lead-first sheet. Ribbon shows official title and Index, plus Back in work/composer; phone hides ribbon breadcrumb/New/Share. Owner New remains in index when applicable; archive Share remains reachable via command. Home order is lead, archive identity/counts, setup, catalogue, then curator/resources colophon. One rd-scroll main, summoned index; title/control wrapping below 360. | R/presentation/readerLayoutBands.js:51–58; R/roots/ReaderBroadsheetRoot.jsx:77–95,118–208,555–588,613–720; F/verse-reader-broadsheet.css:52–56,82–102,307–319,360–381. |

| Task or state | Ink Archive | Reading Room | Broadsheet | Shared problem / intended distinction | Acceptance |
| --- | --- | --- | --- | --- | --- |
| Arrive and find a work | Archive/curator lead into featured and index | Index-oriented rooms with dock; contextual material follows work shelves | One lead work then publication catalogue | Keep archive-led, room/index-led and publication-led structures distinct; do not normalize into identical cards. Sources: composition table. | Same authorized content, long official/archive names, dense and empty collections; owner/member on narrow/large phones. |
| Open/read/Back | Root selects composer/work before section | Same shared view in reading canvas | Same shared view with publication context | Shared ReaderView and runtime, different framing. R/roots/ReaderInkArchiveRoot.jsx:364–396; R/roots/ReaderReadingRoomRoot.jsx:391 onward; R/roots/ReaderBroadsheetRoot.jsx:456 onward. | Direct entry, return to topic/list position, dirty composer guard, no accidental Verse exit. |
| Saved/references/curator/archived | Section rail; archived owner-only | Index rooms and dock state | Summoned index | Capability parity does not require persistent tabs everywhere. R/roots/ReaderInkArchiveRoot.jsx:79–112; R/roots/ReaderReadingRoomRoot.jsx:96–148; R/roots/ReaderBroadsheetRoot.jsx:662–720. | Every permitted destination remains discoverable; member cannot manage owner archive. |
| First publish / setup | First-run leaf, otherwise setup card | First-run publishing state, otherwise checklist in archive | Lead-stage first-run state, otherwise setup | Shared L1–L3/L9/L11 are logic issues; not grounds to erase first-run distinction. Sources: root ranges above. | Empty → first work → partial setup → complete; same completion authority in Panel and root. |
| Discuss and own-profile editing | Shared discussion/editor components | Same | Same | Keep B5 controller, account/resource drafts and nested dismissal; layout presentation may vary. R/ReaderDialog.jsx:47–175; F/components/discussion/NativeWorkDiscussion.jsx:14–34. | Keyboard open, reply/edit, nested profile/resource, Back, background/resume and access loss; preserve uncertain action evidence. |
| Owner Command journey | Shared floating launcher → panel | Same; layout already reserves gutter | Same; layout already reserves gutter | Dedicated phone page is recommended by brief. Existing gutters make overlap a hypothesis, not a demonstrated defect. P1/P5. | Open from work, change setting, return to same reading context; desktop/tablet unchanged unless reviewed. |

### P1 — Command Panel is a modal plate; phone-page brief is not implemented

- **Classification / impact:** Code-confirmed structural mismatch to kit brief; design recommendation, Medium. Keyboard obstruction remains a **hypothesis**.
- **Source / actual:** F/verse.css:18361–18379 makes the panel a 6px-inset modal with safe-area-adjusted 100dvh. This rule replaces the generic overlay keyboard padding at :18339–18343. Phone navigation styling remains in F/verse-channel-hub.css:5803 onward; keyboard-aware panel rule at :6311–6325 is scoped to four_region_chat. The panel's header/body/navigation still live in F/blocks/features/commandPanelBlock.jsx:812–1031.
- **Native context, code-confirmed:** rora-frontend/capacitor.config.ts:29–31 disables SystemBars inset handling. rora-frontend/android/app/src/main/java/com/rorasocial/trial/MainActivity.java:134–170 consumes IME insets and reports keyboard cover to the page instead of resizing it. ANDROID preserves that code at :135–171, adding RoraSharePlugin registration at :60. This makes keyboard-cover handling relevant to frontend validation, but does not prove a physical failure or authorize a native change.
- **Expected / proposal:** Dedicated phone Command page and focused subpages, with one clear Back meaning, stable header and intentional content scroll. Retain desktop/tablet policy. Responsibility: shared Verse shell/Command Panel, not individual Reader layout.
- **Acceptance / constraints:** iMac specifies page/Back/inset model; Android implements shared client. Test search and long forms with keyboard, enlarged text and device Back on both phones after authorization. Do not alter B5 native inset/outer-scroll code to conceal a frontend problem.
- **Disposition:** Deferred design/implementation; no observed keyboard failure claimed.

### P2 — Reader editors use bottom dialogs, without explicit Reader keyboard-inset treatment

- **Classification / impact:** Code-confirmed dialog structure; keyboard/caret obstruction is a **hypothesis**, Medium.
- **Source / actual:** F/verse-reader.css:1874–1891 converts eligible Reader dialogs to bottom sheets capped at 86dvh; no mobile-keyboard-inset use was found in that Reader stylesheet. The small handle at :1887–1889 is cosmetic CSS, not proof of drag dismissal. R/ReaderDialog.jsx:146–175 renders in place, not through a portal. Existing safeguards matter: trigger capture :47–54, dismiss layer :57–63, sibling inert :71–89, focus restore :94–115 and keyboard handling :117–144. Index side sheets are a separate presentation class.
- **Expected / proposal:** Choose full page versus short sheet by task, keep caret and primary action reachable, preserve inert/focus/hardware Back. Responsibility: shared Reader dialog/editor composition; native integration only if device evidence identifies a native cause.
- **Acceptance / constraints:** Long identity/curator/composer fields, validation message, keyboard show/hide, nested media/profile, text selection and interrupted close on Android/iOS. Do not remove modal accessibility while restyling.
- **Disposition:** Deferred; requires physical keyboard evidence.

### P3 — Shared reading toolbar exposes many simultaneous controls

- **Classification / impact:** Code-confirmed density; actual crowding/height cost is a **hypothesis**, Medium.
- **Source / actual:** R/ReaderView.jsx:399–462 renders Back, reading modes and context-dependent save/share/owner lifecycle controls. F/verse-reader.css:1665–1679 wraps the toolbar and page turner on narrow screens rather than overflowing intentionally. Control count depends on role/work state; it is not a fixed nine on every screen.
- **Expected / proposal:** Keep reading and return actions primary, group secondary owner actions in a discoverable work-action destination. Responsibility: ReaderView shared by layouts and imported by Main; preserve exported ReaderDiscussionEntry/B5 props.
- **Acceptance / constraints:** Long title, saved/unsaved, owner/member, active/archived work, text enlargement and safe target sizes on both phones; feature parity after grouping.
- **Disposition:** Deferred to iMac design; no action should disappear solely to fit.

### P4 — Paged multi-column reading is deliberate, with phone usability still unverified

- **Classification / impact:** Code-confirmed reading model; usability **hypothesis** / design recommendation, Medium.
- **Source / actual:** F/verse-reader.css:1576 sizes the reading body with clamp(400px,62vh,620px). R/ReaderView.jsx:302–334 recognizes deliberate horizontal swipe while allowing vertical movement; :482–493 provides page controls and :520–529 the body. This is not evidence of broken scrolling.
- **Expected / proposal:** iMac should compare sustained vertical phone reading with current pagination, preserving explicit controls, selection, focus/Ink/Paper and position. Responsibility: shared ReaderView; do not silently change desktop reading behavior.
- **Acceptance / constraints:** Short/very long work, file-backed work, large text, landscape if supported, selection/copy, swipe versus vertical page scroll, Back/return and screen-reader traversal on both phones.
- **Disposition:** Deferred design decision; device evidence needed before replacement.

### P5 — Floating Command launcher already has phone space reservations

- **Classification / impact:** Code-confirmed shared floating control; remaining overlap is a **hypothesis**, Low/Medium. Corrects any blanket claim of unmitigated overlap.
- **Source / actual:** F/selfVerseCommandLauncher.css:9–23 fixes launcher independently of content. F/verse-reader-reading-room.css:350–352, F/verse-reader-broadsheet.css:440–442 and F/verse-reader-ink-archive.css:273–305 reserve phone chrome space. Historical comments in CSS are not new measurements by this investigation.
- **Expected / proposal:** Consider an integrated, stable Command entry in the phone shell, or prove current launcher placement works across persisted drag positions and font scales. Responsibility: shared Verse launcher plus root composition; B5 entry/navigation boundaries require owner coordination before changes.
- **Acceptance / constraints:** Default and moved/collapsed launcher; notch/landscape/text enlargement; every layout and work/composer state, Android/iOS. Preserve an obvious exit route.
- **Disposition:** Deferred validation/design; not a reproduced overlap defect.

### P6 — Hidden zero-width root can retain the initial wide layout band

- **Classification / impact:** Conditional **hypothesis**, Low. Normal visible phone mount is not proven wrong.
- **Source / actual:** R/presentation/readerLayoutBands.js:81–100 initializes B1 and retains prior band for width ≤0; :103–105 measures in useLayoutEffect before paint; :107–120 observes subsequent size/resize. Applies to Reading Room/Broadsheet, not Ink's CSS-only breakpoints.
- **Expected / proposal:** Hidden-to-visible/direct-entry transitions should settle to actual container width without persistent desktop composition. Retain container measurement; do not replace it with global device detection based on this hypothesis.
- **Acceptance / constraints:** Isolated hidden/zero-width mount then reveal, route transitions, split container, resize and text scale. Browser fixture can test measurement; phones must confirm actual transition presentation.
- **Disposition:** Deferred validation; no source change justified solely by the initial B1 default.

## 6. B5 overlaps and preservation map

These are immutable local comparisons against BASE, not a merged build or a promise about newer remote tips. No B5 worktree was opened or changed during the continuation. ANDROID and SERVER mean the exact full SHAs in §1. The owner-provided notice requires coordination before implementation at the shared boundaries; the present report needs no deployment or device permission.

| Shared boundary | BASE evidence | B5 counterpart / change | Required preservation |
| --- | --- | --- | --- |
| Reader discussion export | R/ReaderView.jsx:76–96 | ANDROID same path :76–96 adds timestamp and editedSuffix, with fallback date/edited text when props are absent. Other ReaderView citations in this report retain their line numbers because this diff has no line-count shift. | Preserve both props and existing callers. Main imports this export; do not replace it with an incompatible Reader-only row. |
| Matching Showcase export | F/blocks/features/showcase/ShowcaseDiscussion.jsx:43–52 | ANDROID same path :43–52 adds matching timestamp/editedSuffix behavior. | Shared comment presentation convention must survive any coordinated extraction. |
| **Shared discussion engine — not just ReaderView** | F/components/discussion/NativeWorkDiscussion.jsx:4–26 calls F/components/discussion/useCommentController.js:17–44; native entry is also used by Reader. | ANDROID useCommentController.js:19–47 adds mainSurface/action-kind handling; :220–258 adds guarded window refresh, enabled in background only for mainSurface; :361–429 separates keyed non-native edit handling and uncertain outcomes. | This is B5-owned F/components/**. Preserve account/resource journals, text-selection protection and uncertain-action semantics. Native Reader calls omit mainSurface (NativeWorkDiscussion :26); do not assume all Main refresh/edit behavior is enabled inside Reader. |
| Discussion supporting files | BASE F/components/discussion/ReplyGroup.jsx:1 and discussion.css:1 are existing shared dependencies; the other files in the next column are new at B5. | ANDROID adds F/components/discussion/CommentDelivery.jsx:1, CommentTime.jsx:1, commentTime.js:1, readCommentWindow.js:1, useBackgroundRefresh.js:1, useCommentScrollAnchor.js:1, failureReport.js:1, reportCommentFailure.js:1; also changes ReplyGroup.jsx/discussion.css and adds commentTime.test.mjs/readCommentWindow.test.mjs. Names verified by BASE→ANDROID path diff. | Include the entire dependency set in integration review. Styling only ReaderView while overwriting components/discussion would discard B5 work. |
| Main consumes Reader comments | F/main/feed/MainCommentsSheet.jsx:16 imports ReaderDiscussionEntry. | ANDROID same file :19 keeps import; :63 passes mainSurface=true; :109 anchors scroll; :116–120 passes timestamp/editedSuffix. | Test native Reader and Main's Reader comment overlay separately after integration. |
| Messages consumes Reader metadata | F/main/messages/lib/lookIntoWorkPreview.js:1 imports normalizeWork from R/readerWork.js. | This import file has no BASE→ANDROID change in the compared path. The notice nevertheless identifies Messages/Look Into as shared territory. | Preserve exported work normalization and field semantics; coordinate changes through owner. |
| Main title authority | F/main/feed/useVersePresentation.js:13–48; F/main/utils/verseCardData.js:61–80. | ANDROID useVersePresentation.js:29–32,48–55 separates packet/cache native title from recipe work-title styling; new F/main/feed/NativeVerseTitle.jsx:1–7 renders title presentation. | Never substitute the Reader archive-display font for official Verse identity in Main. |
| Creator selection/entry | F/pages/VerseCreatorFlow.jsx:593,756,1692–1693; creator state :1519 onward. | ANDROID selector at :594,757 and payload :1695–1696; added useCreatorSwipeBack import at :1 and hook at :1523–1524. CTA copy changes at :1283. Reader layout choice itself remains three-way. | Keep swipe-back, assembly state and layout payload. Creator is explicitly a notice coordination boundary. |
| Global font import | F/index.css:1 imports identityFonts. | ANDROID same :1 retains import; unrelated CTA colors change at :1437–1438. | Do not replace a whole stylesheet from BASE during Reader work. |
| Native font service | B/roraArch/services/verseMembershipPayloadService.js:176–187,590–606. | SERVER extracts helper to new B/roraArch/contracts/verseNativeFont.js:9–20; import at membership service :23; corresponding banner/identity block :577–593, nativeFontFamily at :593. | Same canonical font rule is shared with B5 Joined feed; service is B5 territory. BASE banner/identity claims above have this SERVER counterpart. |
| First-generation admission | B/verseArch/shared/firstGenerationAdmission.js:14–35. | SERVER same file :14–29 permits only caller-owned dormant unpurged persona restoration when that coordinate is explicitly passed; active-access logic :37–52 and assertion :55–71. | Do not roll back reactivation handling or broaden ordinary join admission. Reader active-membership rules remain separate. |
| Legacy catalog | B/verseArch/shared/legacyVerseCatalog.js:12–23. | SERVER same file :12–30 preserves recipe precedence and applies the conditional public-again mapping for Verse ID 1. | Preserve catalog/admission distinctions and the operator-dependent visibility condition; no production row change is proposed here. |
| Discover model | B/verseArch/verseModel.js:3652–3657,3711–3715,3739–3742. | SERVER same file :3653–3660 adds library_section and shared shelf filtering; :3715–3718 serializes it; :3744–3746 returns librarySections. Import at :4 shifts earlier functions by +1; BASE createVersePost :1903–1904 corresponds to SERVER :1904–1905. | Preserve B5 Library sections when editing anything in this large shared file. |
| **Unlisted server overlap: verseService.js** | B/verseArch/verseService.js:19443–19465. | SERVER same file :19445–19471 uses LIBRARY_SECTIONS and catalog-content ETag; new imports :2–3. This is an additional overlap absent from the owner's original packet list. | It is Library discovery work, not a Reader-create fix. Never restore the BASE file wholesale to implement L2/L6/L8. |

For every other verseService citation in this report, the inspected SERVER diff is only the imports/discovery change: BASE lines before 19443 map to SERVER +2; lines after the discovery change map to SERVER +6. In particular create BASE :13590–13698 and :13845–13901 maps to SERVER :13592–13700 and :13847–13903; media BASE :18066–18259 maps to SERVER :18068–18261; preview payload BASE :644–712 maps to SERVER :646–714; recipe-state layout BASE :21009 maps to SERVER :21015; setup BASE :21113–21120 maps to SERVER :21119–21126. These unchanged Reader paths must not be misattributed as B5 fixes.

Additional B5-adjacent Main files identified in the inherited source map include JoinedPostChrome, RendererFamilies, shareDelivery, feed media zoom/pinch support and verse-generate.css. They are not implementation targets for this investigation. The authoritative actionable overlaps are the pinned table above and the full owner notice. A BASE→iOS path-only diff during continuation reconfirmed no changes in blocks, commands, designStudio, verseArch, components/discussion, verses, main/feed, the checked renderers, verse*.css, Verse.jsx, verseNav.jsx and verseContext.js; native iOS work remains protected.

## 7. Genuinely missing evidence and product decisions

### Live Reader layout usage — investigated, insufficient read access

The owner authorized investigating a sufficient read-only source, with a report if none could be found. Code registers three layouts; no complete current inventory was established. Historical checked-in metadata/receipts cannot prove which layout every live Reader uses now.

The source offers authenticated discovery and recipe-state reads: B/verseArch/verseController.js:319 and :418 requireAuth. recipeState projects layoutKey at B/verseArch/verseService.js:21007–21009 (SERVER :21013–21015). The optional-auth preview route at B/verseArch/verseController.js:307 uses a restricted preview payload; its fields at B/verseArch/verseService.js:644–712 (SERVER :646–714) do not include the Reader runtime-flags layout key. Preview therefore is not a sufficient anonymous layout inventory.

Anonymous HTTP receipt from this continuation, **2026-10-18T17:03:38.137343Z**:

| Read attempted | Result | What it establishes |
| --- | --- | --- |
| GET https://api.rorasocial.com/health | HTTP 403; body “error code: 1010” | The edge refused this anonymous probe. It does not reconfirm deployedSha. |
| GET https://api.rorasocial.com/verses/discover?recipe_key=reader&limit=1 | HTTP 403; body “error code: 1010” | No layout inventory obtained. This is not an observed application-auth 401 or proof the app endpoint is broken. |

No credentials, production SQL or device session were used to work around the refusal. A sufficient future input is an owner-authorized read-only export of active Reader recipe instance IDs with runtime_flags.reader.layoutId, or authorized discovery plus per-Verse recipeState reads under membership rules. Include completeness/time/source metadata and normalize absent layout to canonical only according to the existing layout contract. No need to reveal work bodies or unrelated member information. Until then, “two live layouts” remains unverified and all three registered roots stay in scope.

### Dependency disposition

| Dependency / decision | Status | Next owner action / independent work |
| --- | --- | --- |
| Actual Verse lane notice | **Resolved by owner text in this conversation** | Apply §1 boundaries. No further copy request needed. |
| Live layout inventory / authorized fixtures | **Missing evidence** after read-only investigation above | Owner can provide minimal export or authenticated read route. Contract work and all-three-root design comparison can continue. Do not choose two by guess. |
| create_verse_post body and end-to-end retry guarantee | **Missing evidence**, L6 | Server owner supplies exact deployed definition/contract or authorized isolated fixture. No SQL/deploy/env action is requested by this report. |
| Phone/browser evidence, installed combined source | **Not available in this investigation** | Later owner-coordinated Android/iPhone sessions with exact combined SHA and authorized fixtures. No current device defect certification. |
| First-run/completed setup behavior; persistent share/dismiss; empty description | **Product semantics to settle**, L2/L3/L8/L9/L11 | iMac proposes truthful presentation; owner confirms semantics; Android/server wire existing owners. |
| Managed taxonomy, mutable layout, mutable published discussion, work-cover UI, Reader moderation queue | **Optional product changes, not established missing infrastructure** | Do not add them merely to make a mockup cleaner. Current topic, locked layout/discussion, cover metadata and report contracts are documented above. |
| Existing APIs, Design Studio, Resource Core, fonts | **Available in source** | Use the contracts above. Sparse font files, missing live data, and unused metadata do not prove a new backend/service is required. |
| B5 integration | **Required coordination, not blocked source investigation** | Owner relays overlap map to Android/server/iMac before implementation; refresh pins deliberately later, preserve current B5 work. |

## 8. Verification record

Executed the existing focused tests from the investigation checkout at BASE:

| Command | Result | What it proves / does not prove |
| --- | --- | --- |
| node backend-logic/tests/readerMetadataContract.mjs | PASS, 74/74 checks | Metadata normalization/validation contract. Not live database behavior or phone UI. |
| node backend-logic/tests/readerLayoutSelectionContract.mjs | PASS, 35/35 checks | Registered layout selection/storage projection contract. Not a live layout inventory. |
| node backend-logic/tests/readerCanonicalRuntimeContract.mjs | PASS, 16/16 checks | Focused canonical runtime/source contract. Not end-to-end failure recovery or installed-build certification. |

These 125 existing checks passed; no application code was changed to make them pass. No dependency installation or full build was needed for a documentation-only investigation. Targeted source reads and local git diffs kept disk work bounded. Citation validation resolved explicit file/line references against immutable git objects, including sparse-excluded evidence and new B5 files; mismatched draft paths were corrected before delivery. Repository status is checked at completion to ensure this report is the only new work product.

## 9. Final audit handoff and staged worker plan

1. **Structurally wrong:** Source-confirmed setup commands/completion disagree (L1–L3/L9/L11), two composite saves lack partial reconciliation (L4/L5), visible legacy controls promise ineffective changes (L10), and shared Invite/position controls lack usable Reader/current-image paths (L12/L13). Create retry safety needs database evidence (L6). P1 is a modal/page mismatch; P2–P6 contain device hypotheses, not certified failures.
2. **Intended Reader experience:** Preserve the official Verse identity, archive identity and curator as distinct roles; let arrival lead into reading with a clear return path and small primary control set. Use current protected resources, native discussion and durable recovery state. A phone Command page should provide focused edits and truthful saved/partial/locked/unavailable states. These are recommendations grounded in §§2–5, not new endpoints or implemented screens.
3. **Layout distinction:** Ink Archive remains an archive/curator-led index; Reading Room an index/rooms-oriented reading space with summoned phone index/dock; Broadsheet a publication-led lead work and catalogue. Preserve all three pending live usage evidence. Shared runtime/capability parity does not mean identical composition.
4. **Phone Command organisation:** Use the inventory's proposed destinations; keep every working control, capability gate, declaration-driven service and diagnostic state. Separate personal membership leave, Verse archive and Exit Verse. Do not add unsupported discussion toggles, chat, member messaging or an implied review queue.
5. **Staged work, with the first implementation slice:** Follow the worker table below. Presentation and logic are distinct phases; visual completion cannot claim a miswired command fixed. L4/L5/L6 reliability work must be resolved before changing retry/save behavior.
6. **Branch/base/overlap:** Investigation branch remains at ce477fc6; report only. No merges or pushes. Future Android work must integrate the pinned B5 ReaderView/controller/title/creator changes and server Library/admission changes, including unlisted verseService.js. No work in relay-managed B5 worktrees.
7. **Unverified/product decisions only:** Live layouts, database create guarantee, actual device journeys, setup semantics and any explicitly desired new capability. Notice is resolved. Existing APIs/fonts/media contracts are not missing by default.

| Worker task / dependency order | Exact inputs and files | Required behavior / implementation direction | Verification, exclusions and done means |
| --- | --- | --- | --- |
| 1. iMac design specification | BASE roots/CSS and inventory §§2–5; B5 map §6; owner notice | Compare same tasks across all three registered layouts. Specify phone Command route/subpage/Back model, reading controls, editor page/sheet choices, long-text and failure states. Preserve distinct identity/font roles. | Deliver reviewable compositions and interaction/state specification. Label mock/synthetic evidence. No competing frontend implementation, no phone install or production change. Live fixture choice waits for sufficient authorized evidence. |
| 2. First shared-client presentation slice, Android after design | F/blocks/features/commandPanelBlock.jsx, current section components, F/verse.css and panel rules in F/verse-channel-hub.css; shared Verse navigation needs owner coordination | Build the dedicated phone Command destination and one existing read-only section (Overview/Activity) with return-context behavior. Carry other controls through existing gated adapters while migrating destinations; do not silently omit them. Keep desktop/tablet behavior and B5 reliable-action semantics. | Focused route/Back/context checks; later authorized Android/iOS keyboard, safe area, text size and return-to-work evidence at exact combined SHA. Done means concrete page navigation plus complete control coverage tracking; logic ledger still explicitly open. No B5 native edits. |
| 3. Reader layout/read presentation, Android after iMac | R/roots/*, ReaderView, ReaderDialog, ReaderOverlays, three layout CSS files | Apply reviewed phone composition through shared runtime. Preserve ReaderDiscussionEntry timestamp/editedSuffix and NativeWorkDiscussion controller boundary. Keep member/owner states, direct entry and reading/selection behavior. | Same authorized content and task across layouts, first-run/dense/error/denied states, work→discussion/profile→Back, recovery on interruption. Device claims require both platforms; no architecture hardcoded to one Verse. |
| 4. Command Panel logic phase, Android + server as needed | L1–L5/L8–L13 exact traces; compiler setup declarations, recipe-state projection, Reader runtime and shared Members/Design controls | Repair task mapping/completion authority, partial-save reconciliation and truthful control gating. Treat L7 as intentional lock. Preserve supported old manifests, binding versions, custom capabilities and existing API contracts. | Targeted tests for partial outcomes and older/new fixtures; fail-closed membership; reload and retry acceptance journeys. Report fixed/partial/deferred separately. No migration by assumption. |
| 5. Create reliability, server owner + Android | L6 client→service→model→RPC chain; exact SQL/receipt evidence still needed | Establish the actual create guarantee before selecting a repair. If change is required, reuse status-first same-ID/same-payload semantics and preserve review/resource outcomes. | Disposable/authorized isolated ambiguous-response scenario must produce one work with correct recovery. No production SQL, environment change or deployment authorized here; owner/operator handles any future operational action. |
| 6. Coordinator acceptance | Approved combined source, owner-approved fixtures, all open L/P items | Reconcile live layout population, B5 contracts and physical evidence; decide whether any hypotheses deserve fixes. | Done means every claim has source/build/role/platform evidence and every unavailable item remains explicit. Never certify all Reader Verses from one fixture or a desktop WebKit screenshot. |

### Short cross-lane injection (prepared only; not sent)

From: Verse investigation / To: owner → Android, server and iMac MAIN-B5 owners

Type: source-ready overlap / contract question

Exact source: BASE ce477fc694f2805db541b2a8eec67dae869cd584; ANDROID 9bede78cb3121aa77d67715f95008fdb9e0b1bc2; SERVER c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0.

Files/contracts: R/ReaderView.jsx:76–96 and shared components/discussion engine; Main Reader comment/title and Creator boundaries; B/verseArch/verseService.js discovery :19443–19465 at BASE / :19445–19471 at SERVER (unlisted overlap); admission/catalog/verseModel changes in §6.

Concrete dependency/action: preserve these changes in later Verse implementation; supply sufficient live Reader layout evidence and the create_verse_post retry contract when available. L7 discussion edit is deliberately locked. L10 has five visible ineffective legacy selectors, not seven.

Evidence: this report §§2–8, source-only findings and 125 passing focused checks. What can continue independently: iMac design specification, contract-aware control mapping, and isolated logic/reliability test design. Production/device changes planned: **none**. This is not a request to install, deploy or rerun B5 suites.
