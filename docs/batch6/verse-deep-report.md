Rora Verse transformation — Batch 6 coordinator report
Prepared 20 October 2026 for the owner and the Claude relay coordinator.

Purpose: turn the owner's Verse vision and the existing investigations into an executable, two-stage Batch 6. The intended repository destination is docs/batch6/verse-deep-report.md. The coordinator should derive the requirements, fresh-session catch-up, manifests and launch blocks from this document.

Outcome sought: Reader, Channel Hub and Showcase, including their supported layouts and the Verses built from them, should feel like carefully designed phone applications within Rora. Deliver the restructure, then refine it. The separate platform-wide policy/readiness stage follows. This supersedes the earlier conversation's use of “B6” for only the final refinement pass. [O; M§1, §9]

Evidence boundary: this report synthesizes the supplied Main handoff, three Reader investigations, the iMac prototype and the owner's instructions. It does not claim a fresh repository audit, production check, phone inspection, deployment or independent acceptance. The source labels used throughout resolve in Appendix A. Older findings must be checked against the post-B5 baseline before editing.

Precedence: current owner instructions and answers govern product intent; exact current source/contracts establish what exists; the latest release receipts establish what was delivered. Older reports, prototypes and skills inform the work but cannot override those inputs. A conflict must be recorded and resolved, not silently blended into a new requirement.

Instructions to the coordinator: preserve the owner's goals; resolve full source identities; import the local investigation material; register coherent work units with exact-source dependencies; let the agents exchange routine findings through the board. Escalate material product decisions and production authority, not every completed test. Do not treat this report as a production grant or a registered manifest.
1. The owner's Verse vision
The owner described the intended experience this way:
“it needs to behave like ur not even in rora anymore but u are at the same time because the verse is urs but part of the rora ecosystem”

“the comman panel cant be an overlay anymore, it needs its own separate page when it renders on a phone”

“the actual phones themseves will be the main refrences”

The owner also explicitly wants to “preserver the verse creation as well to allow for diffrent combinations” and wants VerseArch and Main, especially Overview and Look Into, to “talk to each other cleanly.” These are product requirements, not optional styling suggestions. [O]

“Each Verse feels like its own app” means:
- A clear arrival, recognizable identity, understandable primary activity and obvious route back to Rora.
- Navigation, keyboard handling, safe areas, scrolling, overlays, media and gesture behavior designed around the physical phone.
- Content and task hierarchy that makes the first useful action evident without explanatory paragraphs or a wall of tools.
- A coherent identity throughout home, content, discussion, personal identity and management. The home cannot be polished while dialogs and owner tools remain desktop forms.
- Distinct recipe experiences and distinct layout compositions. Shared reliability and navigation should not turn every Verse into the same generic dashboard.
- Real, trustworthy operations: an attractive Save control must save, a loading state must correspond to work in progress, and permissions must remain enforced.
- Continuity across Rora: the same work, persona, discussion, media, saved state and permitted activity should remain recognizable when opened from Main or inside its Verse.
- Preservation of meaningful creator configuration. An elegant default is not permission to erase supported fonts, identities, layouts, resource choices or versioned appearance contracts.
The standard is at least the quality of the completed Rora Main experience, with greater depth where the recipe warrants it. Aesthetic is a useful internal reference for immersion, not a skin to paste onto Reader or the other recipes. Native capabilities should support actual tasks—Back, keyboard, safe areas, accessibility, media and sharing—without adding gratuitous effects. [O; recommended interpretation]

Recipe order remains Reader → Channel Hub → Showcase. All three Reader layouts are included. Inventory every currently supported Channel Hub and Showcase layout before planning those implementations; the earlier Reader investigation does not establish their complete inventories. The phone Command Panel is a shared redesign, with recipe-specific destinations and capabilities. [O; RI; RS]

The owner agreed to a focused post-B5 evidence round before implementation. Its purpose is to close the device and contract gaps in the existing research, not repeat the investigation from zero. Physical checks must also happen during implementation, particularly after the first shared shell and Reader slice; discovering the iPhone keyboard model only at the end is unacceptable. [O]

Stage boundary: Stage 1 must deliver a usable, coherent product on both phones. Stage 2 improves depth, edge cases, performance, accessibility and integration completeness. A broken primary journey, insecure projection, misleading success, dead essential control or data-loss risk is not cosmetic refinement and cannot be deferred merely to call Stage 1 complete.
2. The current state of each Verse area
2.1 The baseline has changed substantially since the investigations
The Main coordinator reports the following state on 20 October. These are abbreviated identifiers from that packet, not full immutable identities verified here. Resolve them locally before registering executable tasks. [M§2]
Layer	Latest reported state	Consequence for B6
API	Railway deployment 9df352ba, source R 1805fe28; reported healthy; rollback 446995f5	Verify the current boundary. Never reuse the obsolete 79b56524 / 4d2327da release from the earlier Feed history.
Database	B5 D1–D12 applied and verified	Preserve those changes. D11 supplies the accepted-join event; D12 protects accept_verse_join_request_v1 for service-role use.
Website	R4 55a42b25, Vercel dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN	The website does not yet include the seven latest phone owner fixes. Automatic Git deployment remains disabled.
Phones	android/b5-owner-fixes documentation tip dec33f21; executable source 7e5e51fa, R4 plus seven owner fixes	This is the intended B6 starting lineage. Pin the full commit and executable/native trees; do not confuse a report tip with a build identity.
Main release history	server/main-batch5-r at 7ef27377	Preserve its release evidence and backend lineage.
Repository main	b4642c05, untouched by B5	Do not start B6 from main.
Device records	Android account30, 12 drafts; iPhone account28, 30 drafts and 3 failed actions	These are historical observations, not permission to assume today's boundary is unchanged. Failed actions are legitimate preserved state.


The three Reader investigations examined ce477fc694f2805db541b2a8eec67dae869cd584, the old B5 base, with Reader executable code matching R3 410590b876cda4a004462c2a02d66b242d098b1c. They are valuable causal evidence and design work, but their production references and overlap lists are historical. Import reports and selected evidence deliberately; never merge their old product trees over the B5 result. [RI; RA; RS]
2.2 Runtime and shell
What already works: Reader has one shared runtime above a fail-closed layout registry, URL state, account/resource-scoped recovery and native authority. Android's source audit found a legitimate internal Reader scrolling container already present. A rewrite of the runtime or indiscriminate replacement of every scroller is not justified. [RS§2; RA]

What was observed: the iMac's real-Reader browser fixture lost collection position when opening a work and returning; works could inherit the archive offset, hiding their title and Back. The floating command control overlapped content and remained actionable above dialogs. The visible route home was inadequate. Reader chrome did not consistently consume safe-area insets. These were browser/source findings, with one older iPhone safe-area report referenced—not new physical checks on B5. [RI§1; findings.md R-01–R-04]

What remains unknown: current iPhone outer-WebView movement during keyboard focus, actual keyboard inset propagation into Verse routes, native Back ordering, safe-area behavior on the installed Android WebView, font scaling and performance. The Android report identified possible causes; it did not reproduce them on a phone. [RA; RI§7]

Inspect the current Verse entry/exit path, loading titles and Main-origin restoration. B5 later changed verseNav.jsx, native/platform behavior and shared discussion components, so preserve those changes while addressing the remaining shell defects. Created Verse slugs still appearing during loading are separately recorded against Main's native-name rule. [M§5, §8]
2.3 Reader: three layouts, one behavioral foundation
Layout	Existing identity worth keeping	Investigated problem and intended direction
Ink Archive — reader.layout.ink_archive.v1	Canonical archive, editorial identity, curator and collection	In the synthetic 36-work fixture, first works began more than two screens down. Make useful work visible on arrival; reduce decorative/statistical overhead and repeated row tools.
Reading Room — reader.layout.reading_room.v1	Topic/index organization, room metaphor, navigation furniture	Make the index and topic shelves function as the home structure, rather than eventually collapsing into the same tall list as other layouts.
Broadsheet — reader.layout.broadsheet.v1	Lead work, editorial edition, compact secondary rows	Give the lead and a dense catalogue an intentional phone composition; avoid toolbar-heavy reading and generic list repetition.


These layout keys, the canonical fallback for older Reader Verses, and the existing roots are source-confirmed at the investigation base. Layout selection is structural and creation-time locked. Live usage counts remain unverified and are not required to include all three. [RS§2; RA§1; RI§3]

The work view uses a fixed-height horizontal document model that performed poorly in the phone fixture: small line capacity, excessive page counts and large toolbars. The iMac proposal retains editorial typography, Notes, Ink/Paper, useful empty states and consequence-aware confirmations. It changes phone reading to a continuous column, with paging only in a properly fitted Focus mode. The iMac handoff records owner approval of this reading model, root Back to Main and all three layouts. Carry those decisions; do not re-ask them without a concrete contradiction. [RI§1–3, §7]

The prototype illustrates direction, not production completeness. It uses synthetic content, simulated phone/keyboard dimensions and simplified state. Its settings pages are not all functional. It does not prove native gestures, authorization, data persistence, actual font delivery or all Design Studio versions. Reconcile its visual choices and wording with the newer Main rules before implementation. [P; M§4]
2.4 Channel Hub and Showcase
The owner reports that these recipes and their alternatives also feel cramped and webpage-like. The supplied detailed investigations establish Reader findings, not a completed Channel Hub or Showcase audit. Do not copy Reader defects into their ledgers as confirmed observations. [O; RI; RA; RS]

For each recipe, first inventory registered layout keys, actual roots, supported configuration, roles, content states, navigation and native/Main consumers. Record what works before changing it.
- Channel Hub: inspect channel discovery, selected-channel context, conversation/content hierarchy, long histories, unread/activity behavior, composer/media handling and transitions between the hub and its channels where those capabilities exist. Do not invent a new chat model or assume every variant has the same features.
- Showcase: inspect gallery and work detail, image/video presentation, discussion, metadata, creator actions, media aspect ratios and return-to-gallery position. B5 already changed cover resolution and discussion presentation; those corrections must survive.
- Other blocks/features: classify each as active recipe dependency, shared renderer, legacy/first-generation or unused. The MVP mandate is these three recipes and their supported layouts, not an unbounded redesign of every historical block.
Those are investigation scopes and proposed acceptance targets, not claims that particular interactions are currently broken. [O; M§5; recommendation]
2.5 Command Panel
The iMac fixture found a desktop command palette on phones: clipped horizontal categories, search-first autofocus, keyboard instructions, unclear hierarchy and inadequate nested Back behavior. The owner explicitly requires a dedicated phone page. Existing command providers, live authority and capability checks are assets to retain. [RI§4; RS§2–3; O]

Use an understandable index with labeled icons and task-oriented subpages. A proposed grouping is: Your Verse/identity; Content; Appearance; People and safety; Activity; Lifecycle. Actual labels and available destinations must follow recipe and role capabilities. Owner administration and member self-service must not be the same menu with many disabled entries.

The prior reports also identified logic gaps. Their confidence differs:
Finding family	Current evidential status	B6 treatment
Reader setup intents/progress, split identity saves, ineffective legacy design selectors, invitation target, position-only image edits	Server source-confirmed at the old base	Re-trace on B5, then repair affected primary paths and their outcomes.
Custom roles, report queue, held-upload and additional panel flows	iMac inventory raised issues; not all independently closed by server	Trace declaration → capability → handler → server → persisted result before declaring the precise defect.
Reader work-create duplicate safety	Visible client/service chain incomplete; database-level behavior unverified	Inspect the current RPC/transaction and exercise isolated ambiguous-response cases before selecting a repair.
Discussion enablement after publishing	Server found creation-time locking intentional	Do not unlock it as a supposed missing feature. A changed product contract needs a deliberate decision.


The server correction is important: five visible legacy selectors were ineffective in its inventory; not every declared selector was rendered, and accent worked. Do not delete functioning customization because an earlier summary overgeneralized. [RS L-series; RI logic ledger]
2.6 Creator, Design Studio, identities and media
Reader creation already selects a layout; one runtime serves all three. Design Studio supports legacy/unbound configuration, a V1 contract and a successor contract. At the investigated source, V1 exposes seven surfaces/eleven editable coordinates and V2 eight/twelve. Bindings, revisions, allowed roles, dry-run/apply and idempotency are part of that contract. “Every Reader has twelve editable coordinates” would be false. [RS§2]

Official Verse name, archive display name, curator identity, work author and member persona are different identities. Body typography must not inherit a decorative identity font by accident. Native avatar projection and authorized image bytes need separate checks. The work author must not silently become the curator or a Main profile. [RS§2; M§6]

Reader does not render the builder's hero/background as its page background, but related media fields feed external Rora surfaces. The iMac handoff records approval to hide irrelevant Reader-internal hero/background controls. That is not authority to erase the assets or their Main consumers. Keep external representation editable under an accurately named destination if needed; resolve the location once, not by silently removing data. [RI§7; RS media map]
2.7 Aesthetic, predefined Verses and backend
Aesthetic is the completed internal reference identified by the owner. Preserve its phone experience and current Main behavior while extracting reusable principles. The shared template key aesthetic_club does not mean every created Verse is the Rora-owned Aesthetic Verse. B5 explicitly corrected this naming distinction. [O; M§3]

Tech, Anime and Car remain marked in development, with unavailable Join/Enter behavior. Do not activate or redesign them as additional MVP recipes under this batch. Preserve first-generation compatibility and catalog behavior. [M§3]

VerseArch already provides significant behavior: Reader runtime/work operations, native discussions, persona authority, protected resources, layout validation and appearance contracts. The server audit ran 125 existing focused checks at its old base; those results neither validate today's B5 source nor constitute phone proof. B6 should reconnect and harden the existing architecture, introducing contracts only where evidence establishes a gap. [RS]
2.8 Existing Verse work to bring forward
Location	Material	Import decision
Laptop C:\rw\verse-reader, local verse/reader-investigation	Reader report; latest Main packet identifies unpushed docs commit f069746c	Import the report and evidence with provenance after checking current status.
iMac /Users/josh/Projects/rora-verse-reader	handoff, inventory, findings, experience blueprint, panel map, worker brief, prototype and boards; originally untracked/unpushed	Preserve and publish selected investigation assets. Do not assume the private artifact is accessible to fresh runners.
Server /home/iamnaym0ri/projects/rora-verse-reader-investigation	Contract/logic investigation continued by Codex; no product edits reported	Import the contract map, confidence distinctions and test references.
Design kit on all machines	Pinned skills, instructions and checksums	Reuse; do not repeat downloads or run vendor installers blindly.


The supplied latest packet reports no remote verse/* branch. Verify local state on all machines before choosing what to import. Outside investigation agents should stop writing when the B6 relay agents take over. Preserve their work, then establish one writer per code territory. [M§2, §9; RI; RA; RS]
3. Stage 1, bulk restructure
The following is the proposed implementation specification derived from the owner's goals and reconciled evidence. Existing behavior claims are sourced above; the targets below are requirements, not assertions of current functionality.
3.1 Begin with a bounded post-B5 evidence and contract round
Use the currently installed phone build for safe observations, then the exact B6 baseline for source reproduction. Record source/build, device/OS/WebView, role, recipe/layout, viewport, keyboard state and whether the result is source, isolated browser or physical evidence.

On both phones inspect arrival, root exit, deep Back, collection/detail return, command navigation, discussion focus, keyboard dismissal, modal isolation, real safe areas and large text. On iPhone specifically test whether focusing an editor can pan the outer WebView. On Android test hardware Back and whether returning to Main re-enters an old Verse history entry.

Use existing authorized content for read-only journeys. Supply isolated representative fixtures for missing layouts, owner/moderator roles, empty/error cases and mutation behavior. Missing live fixtures must be recorded, not manufactured through real social actions.

Server publishes a current contract matrix while Android maps source ownership and iMac reconciles its design boards with physical observations. Proceed into implementation once the foundational questions are answered; live layout counts and non-blocking secondary fixtures need not stall all work.
3.2 Shared phone foundation
Implement a Verse phone frame with:
- Safe-area-aware top identity/navigation, an explicit route back to the stored Main origin, and a command entry in a deliberate bar location.
- A clear hierarchy: Main origin → Verse root → content or subpage. Sheets and Focus have explicit dismissal ownership; closing one must not accidentally leave the Verse.
- One intended scroll owner per surface. Lists, reading and nested dialogs can each scroll in their own context, but the outer application must not pan like a webpage.
- Position restoration associated with the correct route, account, Verse, layout and live element. Restore only when measurable; do not overwrite later user movement or revive stale sessions.
- Keyboard-aware content/composer positioning with no exposed background gap, hidden fields, double inset or global page displacement.
- Complete modal isolation, including floating tools, background touch/scroll, focus and Back. Restore focus to a live meaningful target without stealing it from a newer interaction.
- Reduced-motion handling, readable text scaling and appropriately sized touch targets. Shrinking controls is not permission to make them unusable.
Use existing proven Main primitives where their contracts fit. Main's overlay portal and native scroll policy may be scoped to Main; do not transplant them into Verse routes without adapting and verifying that boundary. Preserve B4/B5 iOS outer-scroll protections. [RA; M§4]

Done: the first Reader vertical slice works on both physical phones before the team expands it across all layouts. Reading a work, opening its discussion/settings, dismissing the keyboard and returning to the original Main surface feels continuous and predictable.
3.3 Reader transformation
Phone reading: a continuous column is the normal work view. Title, byline and the beginning of the work are readily reachable; actions do not occupy multiple toolbar rows ahead of the content. Provide a compact action system for Save, Share, Discuss, Focus and More, adapting for smaller screens and text sizes. Owner controls belong in a contextual management destination, with destructive actions separated and confirmed.

Focus: retain the agreed optional paged reading model only if its pages fit the actual available viewport and respond correctly to text size. No fixed desktop-height document clipped inside a phone. Preserve the reading position between normal and Focus modes by a stable content anchor where feasible.

Homes: Ink Archive exposes the collection promptly; Reading Room makes its index/topics navigable; Broadsheet leads with an edition and genuinely compact secondary catalogue. Differentiate composition and information hierarchy, not just headings and colors. All use the same work/runtime/authority and state contracts.

Secondary journeys: author/curator/member identity, discussion, references, resources, saved works, compose/edit, work lifecycle and relevant owner management must fit the same quality system. Preserve B5 optimistic discussion presentation, timestamp and edited-suffix integrations; investigate native edit-recovery differences rather than claiming Main receipt parity.

Creator compatibility: every registered Reader layout remains selectable and produces the intended structure. Keep creation-time layout locking unless the owner deliberately changes that contract. Preserve supported configuration and existing data; do not rewrite existing Verses to fit a prototype.

Done: for every Reader layout, both phones can enter, browse, read, use supported secondary destinations and return without clipping or lost context. Isolated owner/member/capability fixtures demonstrate complete authorized operations and truthful failures. No first-screen wall of owner tools, internal engineering copy or duplicate retry surfaces remains.
3.4 Channel Hub transformation
First establish the supported layout and capability inventory. Then design a phone composition for each registered layout around the hub's actual purpose.

The user must understand the current channel/context, find another destination, read content, participate where authorized and navigate back without losing position. Keep frequently used navigation within reach; move administration into the shared command hierarchy. Keyboard and attachment surfaces must be coherent with the phone frame. If unread, live activity, search or thread features already exist, give them understandable states and preserve their contracts.

Do not force Reader's archive metaphor onto conversations, and do not replace the existing conversation/message resource model with a parallel store. Main Look Into and the native hub must address the same authorized objects.

Done: every supported Channel Hub layout has a reviewed home-to-primary-task journey, a complete command entry and verified keyboard/Back behavior on both phones. Each newly changed server contract has an isolated fixture and an integration consumer.
3.5 Showcase transformation
Inventory all registered layouts and current work/media/discussion capabilities. Design the phone around the work: gallery discovery, useful thumbnails, intentional aspect ratios, detail, media viewing, discussion and return to the same gallery position.

The user's content should lead. Avoid decorative chrome that crowds the image or video. Controls must remain legible and reachable without covering essential content; loading, unavailable/held media and authorization states must be clear. Keep actual artist/author attribution distinct from Verse owner identity.

Use existing delegated/protected media resolution and B5 discussion extensions. Do not switch to public URLs or substitute Main identities to make missing images disappear.

Done: every supported Showcase layout works with representative portrait, landscape and unavailable media; its primary work-to-discussion journey and return behavior pass on both phones. Main/Look Into previews resolve the same work and authority.
3.6 Shared phone Command Panel and creator/design surfaces
The phone panel becomes a full page with nested task pages, not a visually enlarged modal. Maintain an accessible visible Back and native Back semantics. Search is secondary and must not summon the keyboard on arrival.

Each section needs a label, icon, purpose, current state and predictable destination. Apply live capability filtering. Explain genuinely locked settings where understanding the restriction matters; omit irrelevant recipe features rather than presenting false affordances.

Forms need dirty-state handling and visible, truthful outcomes. Avoid a single “Saved” message over partly failed parallel writes. Preserve completed data and show the unresolved part; inspect existing transaction support before adding an atomic API. Uploaded media awaiting checks is pending, not published.

Carry B5's owner-only Main members-only setting and all role/privacy behavior into the new presentation. Keep desktop/tablet behavior functional; the requested phone page does not authorize an unrelated desktop redesign. [M§5; RS]

Complete the core setup and management routes exposed by the redesign. Stage 2 may deepen complex administration, but Stage 1 cannot advertise working setup/report/invite/save controls that dead-end.

Done: a member can find their identity, permitted resources, reporting/lifecycle actions and exit; an owner can find supported content, appearance, people/safety and setup tasks. Back unwinds one level, dirty edits are not silently discarded, and an authorized save survives a fresh read.
3.7 Server contracts and possible data changes
No mandatory new endpoint or migration has been established by the supplied investigations. Existing contracts cover much of the work. The server must publish the following current-source answers before dependent implementations:
Contract area	Required answer / implementation	Migration position
Recipe/layout registry and creation	Full supported IDs, defaults, locked/mutable settings and unknown-ID handling across all three recipes	No Reader schema change needed merely to retain its three layouts. Other gaps require evidence.
Navigation and identity projection	Canonical Verse/work/post/comment/persona IDs; titles/fonts; author vs curator; unavailable behavior; protected media references	Prefer correcting existing projections. No historical persona/media rewrite is implied.
Setup and Command Panel actions	Map every visible control to capability, handler, endpoint, persisted fields and completion state	Wiring fixes may be source-only. New durable state requires a concrete proposal.
Split saves and upload lifecycle	Revision/conflict rules, partial success, held uploads, finalization, retry and discard behavior	Transactions/functions only if needed and independently reviewed; never assume client rollback undoes a commit.
Work-create and native comment edits	Current idempotency/status/recovery guarantees and contrast with B5 Main/Profile receipts	Inspect current RPC/receipts first. Any new operation table/function, backfill or fingerprint change is sensitive and separately authorized.
Main integration	Overview, Look Into, Feed, Saved, Profile, Library, Creator, Share/deep links and activity projections	Reuse canonical resources; no parallel Main-only discussion/notification model.
Authorization	Membership, custom capabilities, anonymous/members-only modes, access loss, media gates	Never relax permissions to obtain data for a design. Authorization/data changes require explicit review.


For every proposed migration, identify exact source/hash, purpose, affected records/functions, lock/backfill implications, compatibility, execution verification and rollback/data-retention behavior. B5 D1–D12 are existing infrastructure, not migrations to rerun. Environment, policy and production changes remain owner-authorized release work. [M§1–2, §6; RS]

Prove a migration on disposable PostgreSQL before proposing production execution. Preserve the B5 D-066 gate: any new table must be read successfully through the backend's actual runtime identity, not merely through an administrative connection. Include that proof and the required production verification in the proposal. [M§7]

Native work is equally evidence-driven: iMac owns iOS keyboard/safe-area/outer-scroll/gesture adaptation; Android owns its inset, Back and WebView behavior. Avoid a new native dependency or bridge unless the existing bridge cannot satisfy a measured requirement.
3.8 Stage 1 completion standard
Stage 1 is complete only when the three recipe experiences and shared command navigation are installed from reviewed combined source on both phones, critical journeys and core logic work, Main integration checks pass, current state is preserved, and the owner receives a coherent natural recheck.

An attractive prototype, successful web build or one-platform pass is insufficient. Known limits remain visible by requirement ID. Do not defer a reproduced failure in the very behavior being released under the label “physical limitation.”
4. Stage 2, refinement
Stage 2 starts from the accepted Stage 1 source and its exact device evidence. It is a planned quality phase, not a receptacle for unfinished Stage 1 primary journeys.
1. Finish the experience across configurations. Refine every registered layout using sparse/dense content, long names, large text, owner/member/custom-capability views and supported appearance versions. Preserve each layout's purpose and creator choices.
2. Refine native interaction. Exercise interactive Back, interrupted gestures, keyboard reopen/resizing, app background/resume, text selection, long-press, screen-reader focus and reduced motion. Distinguish actual device behavior from desktop WebKit approximations.
3. Refine reading and content continuity. Preserve position across pagination, refresh, mode changes, restored navigation and legitimate content changes. Make long lists and discussions complete within the published pagination contract. Do not claim “all replies” when only a bounded page exists.
4. Complete the logic pass. Audit every visible command and operation from admission to persisted/recovered outcome. Cover conflicts, held content, partial saves, media finalization, lost access and stale state. Fix genuine defects in supported functionality; propose new capabilities separately.
5. Close integration gaps. Verify the canonical data and access transitions through Overview, Look Into and the other Main surfaces. Native Verse events remain Verse activity; any Overview aggregation references that same activity with its own authorization. Do not route a Verse event to Main's inbox simply because the action began in Main. [O]
6. Improve performance on the actual phones. Establish measurements first, especially on the Galaxy A16. Address avoidable rerenders, oversized image decoding, unstable list keys, long tasks and unnecessary requests. Do not attribute sluggishness to hardware without measurement or add virtualization that breaks focus, selection or restoration.
7. Complete accessibility and visual polish. Review reading order, labels, contrast, target size, text scaling, motion, keyboard access and meaningful status announcements. Refine spacing, typography and transitions after structure and behavior are sound.
8. Reconcile evidence and owner acceptance. Resolve reproduced defects or carry an explicit, scoped owner disposition. A missing fixture is not a pass. Report source, isolated and physical coverage separately.
Stage 2 should finish the Verse experience and its supported logic/integrations to the agreed MVP scope. The later policy stage has separate work; it does not erase unresolved Verse requirements.
5. The platform-wide store-policy stage
This is an outline for the subsequent batch, not a current policy audit or a guarantee of store approval.
- Review the then-current official Apple and Google requirements against the actual distribution builds.
- Trace user-generated-content reporting, blocking, moderation, appeals/support where applicable, and account deletion through the real application and server.
- Reconcile privacy disclosures, permission prompts, third-party SDK/data practices and retention with actual behavior.
- Resolve legal readiness, release evidence and store presentation requirements.
- Review universal/app links, signed-out landing, authentication/session continuity, release origins and distribution signing/configuration.
- Investigate the carried iPhone preflight/network-path issue through a focused security-aware client/server review; never remove CSRF protections merely to reduce requests.
- Finish platform-wide accessibility, resilience and performance checks, including surfaces outside the three recipes.
- Produce independent signed-artifact and store-readiness evidence, then conduct the owner's final acceptance.
The Main packet records four unresolved legal checks: release_prerequisites_unresolved, terms_selection_mismatch, privacy_selection_mismatch and release_evidence_incomplete. Keep activationAllowed=false during B6; a UI build is not a reason to bypass them. [M§6, §8]
6. Requirement rows
These rows are intended to be copied into the B6 requirements ledger. The coordinator may group them into dispatches; do not create a separate relay round for every row.

Evidence codes: P2 = observations on both physical phones, with exact build and fixture limits; I = focused isolated fixtures/regressions; C = source/contract/tree evidence; D = migration/API release evidence only if that change exists; O = owner visual/journey acceptance. “Physical” does not authorize real mutations. Test sends, edits, deletes, joins and faults in isolated fixtures.
Stage 1
ID	Requirement	Lead / partner	Acceptance checks	Evidence
B6-1.01	Establish the exact post-B5 baseline and import investigations	server / android	Full hashes/trees resolve from dec33f21 lineage; owner fixes and current backend retained; old reports imported without old runtime overwrite	C; iMac local-material confirmation
B6-1.02	Close foundational phone gaps and apply the design kit	imac / android	Current-phone Reader findings reconciled with prototype; shell/keyboard/Back gaps classified; skills used and resulting decisions recorded	P2, C; annotated findings
B6-1.03	Publish current recipe and integration contracts	server / android	Layouts, capabilities, identity/media, commands, operations and Main consumers mapped; conditional schema needs explicitly identified	C, I
B6-1.04	Build the phone Verse frame	android / imac	Safe areas, visible identity/exit, command slot and deliberate scroll ownership; no root clipping or floating control interception	P2, I
B6-1.05	Preserve navigation and reading/list position	android / imac	Work opens at its intended start; Back restores the correct live list; root exits to Main origin; no re-entry loop or user-scroll overwrite	P2, I
B6-1.06	Unify keyboard, sheets and focus isolation	android / imac	No outer page pan, keyboard gap or background interaction; focused fields stay visible; Back/dismiss/dirty state and focus restoration are correct	P2, I; native review
B6-1.07	Transform the Reader work view and Focus	android / imac	Continuous phone reading; fitted optional Focus paging; compact actions and contextual owner tools; fonts and reading position preserved	P2, I, O
B6-1.08	Recompose Ink Archive	android / imac	First useful work appears promptly; coherent archive hierarchy, compact rows and all supported role views	P2, I, O
B6-1.09	Recompose Reading Room	android / imac	Index/topic navigation forms a useful home; work and shelf returns preserve context	P2, I, O
B6-1.10	Recompose Broadsheet	android / imac	Lead work and dense edition catalogue fit the phone; same reliable reading and return behavior	P2, I, O
B6-1.11	Complete Reader secondary journeys and operation truthfulness	android / server	Discussion, profiles, resources, compose/work lifecycle and saves use current authority; recovered/partial/conflict states cannot become false success	I, C, safe P2 observations; D if needed
B6-1.12	Inventory and design Channel Hub layouts	imac / server	Exact layout/capability inventory; current physical observations; per-layout navigation and primary-task design	C, P2; design comparison
B6-1.13	Implement Channel Hub phone experiences	android / imac	All registered layouts complete their supported core journeys; keyboard/navigation/media and Main conversation identity are coherent	P2, I, O; server contracts
B6-1.14	Inventory and design Showcase layouts	imac / server	Exact layout/media/capability inventory; work-first designs grounded in current source and physical observations	C, P2; design comparison
B6-1.15	Implement Showcase phone experiences	android / imac	All registered layouts support gallery/work/discussion/return; media and authorship remain authorized and correctly attributed	P2, I, O
B6-1.16	Replace the phone Command Panel overlay with pages	android / imac	Understandable index, role/recipe filtering, nested Back, no forced search keyboard; desktop/tablet preserved	P2, I, O
B6-1.17	Repair exposed core Command Panel wiring	server / android	Every essential visible task reaches the correct authorized operation; setup progress and save outcomes match persisted state; dead actions removed or repaired	C, I; safe P2 readback, D if needed
B6-1.18	Preserve creator and versioned Design Studio combinations	android / server	Every supported layout/configuration round-trips; locked fields stay locked; V1/V2/unbound contracts and capability checks survive	C, I, P2; D only if justified
B6-1.19	Correct identity, fonts and media across recipe surfaces	server / android	Official title, display name, author/curator/persona stay distinct; authorized avatars/covers/banners render; no Main fallback or stand-in hero	C, I, P2 authorized bytes
B6-1.20	Integrate Overview with Verse changes	server / android	Membership, identity, activity and permitted media updates project correctly; access-loss/cache transitions do not disclose stale restricted content	C, I, safe P2
B6-1.21	Integrate Look Into with native recipe resources	android / server	Same canonical work/conversation/discussion, permissions and supported delivery states; no duplicate store; navigation restores context	C, I, P2
B6-1.22	Preserve the remaining Main entry and projection paths	android / server	Feed, Saved, Profile, Library, Creator, previews and sharing/deep links retain B5 behavior and canonical identity	Targeted I, C, safe P2
B6-1.23	Make loading, updates and failures coherent	android / server	Cold-load vs warm refresh distinguished; one useful failure surface; definitive access denial replaces retained content; retry never blindly replays a write	I, P2; operation contract map
B6-1.24	Meet core readability, interaction and responsiveness needs	imac / android	No clipped primary tasks at tested text sizes; meaningful labels/targets; reduced motion; no major interaction stalls	P2, I; measured baseline/delta
B6-1.25	Review and assemble exact Stage 1 source	server / imac	Matching client/backend/native reviews; full source/legal integrity; necessary deployment receipt or explicit unchanged-backend disposition	C, D where applicable
B6-1.26	Deliver Stage 1 on both phones	android / imac	Independent in-place installation, fresh preservation and affected observations; server reconciles both; owner recheck can begin	Two installed receipts, P2, O


Stage 2
ID	Requirement	Lead / partner	Acceptance checks	Evidence
B6-2.01	Complete the configuration/content coverage matrix	imac / android	Every registered layout and supported appearance generation covered; sparse/dense/long-text and role gaps retired or explicitly bounded	C, I, P2
B6-2.02	Refine recipe identity, typography and motion	android / imac	Each recipe/layout remains distinctive; phone compositions and transitions match the accepted design without flash/jump/clipping	P2, O
B6-2.03	Harden native interaction and lifecycle	imac / android	Interactive Back, keyboard changes, resume, interruption, selection and modal stacking preserve state and isolation	P2, I; native review
B6-2.04	Complete accessibility verification	imac / android	VoiceOver/TalkBack, reading order, focus, labels, contrast, large text and reduced motion work for the core journeys	P2; documented limitations
B6-2.05	Improve measured phone performance	android / imac	Baseline/delta identifies and reduces meaningful delays; no new restoration/focus regressions from optimization	P2 traces, I
B6-2.06	Complete long-content and pagination continuity	server / android	Cursor/order/dedup and reply continuation are truthful; reading anchors survive page/refresh changes; no silent truncation presented as completeness	I, C, safe P2
B6-2.07	Harden mutation, conflict and recovery behavior	server / android	Ambiguous commit, replay, partial failure and expiry do not duplicate work or discard evidence; native edit contract explicitly proven	I, C; D if needed
B6-2.08	Complete capability and access-loss coverage	server / imac	Custom roles, moderation, anonymity, private content and media remain enforced before and after access changes	I, C; scoped API review
B6-2.09	Reconcile native activity and Overview integration	server / android	Required MVP native events/delivery and same-event aggregation verified; no Main inbox substitution; missing/new capabilities explicitly decided	I, C; owner disposition for scope additions
B6-2.10	Harden media/resource lifecycle	server / android	Pending/held/removed/stale media, upload finalization, focal position and authorized delivery have truthful states and safe cleanup	I, C, P2; D if needed
B6-2.11	Close the full Command Panel logic ledger	server / android	Every remaining visible supported action traced and tested; partial-save/setup/role/report findings receive evidence-backed disposition	C, I; P2 representative journeys
B6-2.12	Verify cross-surface continuity and external entry	android / imac	Main/Verse/deep-link transitions retain canonical identity, access and return state; changed web fallbacks remain usable	P2, I; authorized website checks
B6-2.13	Deliver refined Verses and hand off platform readiness	server / imac	Both exact installations reconciled, per-ID limits visible, owner acceptance recorded; store-stage inputs carried without false closure	C, two receipts, P2, O


Each requirement ledger row should also carry status, exact source, review reference, fixture/platform coverage and remaining limitation. Keep “implemented,” “reviewed,” “installed,” “physically observed” and “owner accepted” separate.
7. Order and dependencies inside Stage 1
7.1 Coherent work units
Unit	Related requirements	Dependency and outcome
A — transition and evidence	1.01–1.03	Pin the B5 base, import reports, perform bounded phone checks and publish foundational contracts.
B — first Reader vertical slice	1.04–1.07, initial 1.08/1.16	One end-to-end Ink Archive → work → discussion/command → Back → Main journey, physically checked on both phones.
C — complete Reader and command foundation	1.08–1.11, 1.16–1.19, 1.23	All Reader layouts and secondary tasks, shared command navigation and relevant core logic/configuration.
D — Channel Hub	1.12–1.13, applicable 1.17–1.23	Complete its inventory/design, implement all registered layouts, then independently review/observe.
E — Showcase	1.14–1.15, applicable 1.17–1.23	Complete its inventory/design and all registered layouts with media-led phone behavior.
F — integration and Stage 1 delivery	1.20–1.26	Consolidate the continuously maintained Main regression proof, final reviews, assembly and independent phone receipts.


Do not postpone integration until F: server/Android should trace consumers while each recipe changes. F reconciles that evidence and addresses remaining concrete gaps.

The server can audit contracts and repair backend dependencies while Android implements an agreed client slice and iMac evaluates phone behavior/design. During review of one recipe, the next recipe's read-only inventory may proceed. Do not create three competing shared-client implementations. The Android role remains the single shared React/CSS writer; iMac contributes design direction, independent review and iOS-native source.
7.2 Relay operation and role ownership
The latest Main packet expects these roles: server owns backend/admin/assembly, android owns shared client/Android, imac owns iOS and independent review, and the Claude coordinator owns task dispatch and durable state. Earlier Verse sessions used different model assignments. Use the latest runner configuration; role ownership matters more than which model performs it. Confirm the configured agents once before launch, without restarting the design work. [M§1; O]

The reported board is http://100.110.63.1:7311 on the laptop's Tailscale network. The coordinator must inspect its actual schema and runner configuration; this report does not create a board session or define new API commands. Owner-held admin credentials must never be requested or placed in an agent prompt. [M§1]

Use the existing typed messages: source-ready, review-pass, changes-required, installed and blocked. Where the board supports server-source, ios-source or deploy-verified, use its actual schema. Each publication should identify:
- Exact immutable source and relevant trees, plus the requirement IDs it changes.
- What became available, which role can resume and the precise dependency.
- Focused evidence, changed public/native contracts and carried proof.
- Remaining findings and limits, including whether they block the dependent task.
- Where a fresh session can read the complete context.
A review of an earlier commit does not clear a new executable delta. Carry unaffected evidence by inspected source equality; do not rerun entire suites just because a documentation tip changed.

After publishing, an agent should continue independent work that is already assigned and safe. If only a dependency remains, it posts the exact blocker and pauses. The runner/coordinator resumes it when the gate is satisfied. Do not promise background continuation unless the actual runner is configured to provide it.

Fresh-session rules: begin every unit with the durable catch-up, latest owner directives, exact requirement subset, current source/control records and outstanding board messages. End with an updated handover. Capacity retries resume the same worktree and evidence; they do not restart completed research. Follow the B5 instruction to use no subagents inside relay agent turns. [M§7]
7.3 Context files and skill use
The coordinator should create the B6 folder with this report, stage requirements, owner decisions/quotes, source baseline, current status, a contract/consumer matrix, design decisions, evidence index, manifest builder and launch block. File names beyond the supplied report path are organizational recommendations; adapt them to the established board convention.

Reuse the verified design kit. iMac's investigation reports using the design guidance; server explicitly used the pinned Impeccable audit and Vercel guidance. Android verified/read the kit but its supplied report does not establish which individual design skills influenced the output. Record that distinction rather than claiming universal skill use. [RI; RS; RA]

For implementation, require a short skill-use record: skill/version, task, decision it informed and evidence of the outcome. Use the pinned Impeccable guidance for shaping/adapting phone composition, clarifying hierarchy, typography, hardening and final critique; use Vercel interface guidance for interaction/accessibility checks and relevant React guidance for measured performance work. Codex can consume the same written guidance; there is no need to replace useful skills solely because the runner changed.

Skills guide judgment. They cannot override owner choices, repository contracts, accessibility, privacy, actual phone evidence or production permissions. Avoid installing large collections or executing vendor hooks. Import the pinned skill sources already supplied and apply the relevant parts.
8. Main must not regress
B6 changes Verse interiors and their integration boundaries. It must preserve the delivered Main experience, including the later direct owner fixes. The latest Main packet is the authority for that behavior; the older Verse overlap notice is historical. The following matrix is the minimum integration audit. [M§3–6]
Boundary / current entry points	Behavior that must survive	B6 verification
Verse entry/exit — src/verseNav.jsx and Main navigation	Member Enter vs nonmember Preview; join from preview; native title/font; return to the originating Main location	Root Back and explicit exit work without history loops, stale route state or lost Main context.
Joined Feed — main/sections/FeedSection.jsx; main/components/renderers/RecipePacketCards.jsx	Canonical packet identity, current card/menu/media behavior, likes/saves, native fonts and authorized discussion	Reader/Showcase renderer exports and props remain compatible; reuse the real renderer path rather than a visual imitation.
Shared discussions — main/feed/MainCommentsSheet.jsx; components/discussion/**; ReaderView.jsx; ShowcaseDiscussion.jsx	Optimistic rows, quiet updates, timestamps, edited suffix, composer state, safe recovery and permissions	Preserve B5 props and controller contracts. Separately prove native edits where Main/Profile receipts do not apply.
Look Into — main/messages/**, including LookIntoWorkDiscussion and native conversations	Correct work/conversation context, permitted media/attachments, native discussion and return path	Same IDs and server authority inside and outside the Verse; no parallel discussion store or fabricated resource match.
Overview — main/components/OverviewVerseBackground.jsx; membership/media/activity projections	Correct persona, membership, native title, permitted banner/hero fallback, dormant state and activity	Trace authorized animation/banner → own hero → black as supported by current projection; no built-in stand-in. Refresh relevant data after a legitimate change.
Saved and Profile	Native Reader save identity/removal; the same post/comment identities and expanded discussion behavior	Resource projections and navigation targets survive. No historical saved-row rewrite to hide a consumer defect.
Library / Joined / Owned — main/sections/VersesSection.jsx; main/utils/verseCatalog.js	Current sections/order, created names, permitted card metadata, invite request/cancel/accept/cooldown and membership transitions	All supported layouts remain discoverable under current catalog rules. Availability of metadata must not expose private work content.
Creator — pages/VerseCreatorFlow.jsx and related flow	Current Main flow, layout choice, keyboard/navigation behavior and source of truth for configuration	New Verse configuration renders as selected; existing configuration is not silently remapped.
Preview — pages/VersePreviewPage.jsx and server preview projectors	Correct own hero/name/font; members Enter, others Preview; joining only through the existing allowed path	Read-only preview remains distinct from member runtime authority and held/unavailable content.
Sharing / deep links / Messages cards	Unified internal sharing, privacy/eligibility, canonical links and cold/warm navigation	Reuse /s/verse/<id>, /s/verse-post/<id>, /s/post/<id>, /s/profile/<username>; do not build archive links from a WebView localhost origin.
Main command integration	B5 owner-only members-only setting in commandPanelBlock.jsx	New panel keeps the setting, its capability check and server enforcement.
Identity/media helpers — main/feed/useVersePresentation.js; main/utils/verseDisplay.js; src/verses/**	Official native names/fonts, Rora-Aesthetic-specific labeling, author/persona isolation and authorized image resolution	The aesthetic_club template key never causes all created Verses to inherit the Rora Aesthetic label or avatar.
Backend shared boundaries — verseService.js, verseModel.js and roraArch consumers	Catalog/preview privacy, membership, activity, resources and current moderation/reporting behavior	Trace writes and invalidation through both architectures; API shape and authority changes receive independent review.


The integration pass must follow both directions: Verse change → Main projection, and Main action or access change → Verse state. Check cache ownership and invalidation by account/resource, not only whether one response contains the desired field.

Carry these Main-wide rules into the Verse implementation. [M§4]
- Use the established Rora confirmation/failure helpers for confirmed action outcomes. Routine errors also need a useful local explanation; avoid a generic success toast over pending or failed work.
- Keep quiet automatic refresh. Distinguish initial loading and an explicit failed-read Retry from a routine manual Refresh button. Do not reintroduce “works loaded,” engineering notes or three competing retry controls.
- Keep same-operation-ID/exact-payload, status-first recovery. A local cancel is not a server rollback.
- Keep native identity fonts, human display names and the distinction between Rora's Aesthetic Verse and user-created Verses.
- Keep the unified internal Share search/selection/send model and existing icon semantics: paper airplane for Share, upward arrow for Send.
- Preserve Main's pure black phone surfaces, truthful empty-media fallback, keyboard behavior and current lifecycle protections.
- Retain the current Library, member/preview, invitation, anonymity, members-only and engagement rules.
- Maintain the seven direct phone owner fixes, including activity dots, created Verse names, card-preview hero behavior, Profile refresh/container behavior, Aesthetic naming and removal of stand-in hero images.
One wording conflict needs careful interpretation: the Main rules say a Verse not joined “doesn't exist” for the user, while the same packet explicitly supports Library cards, previews and invitation requests for nonmembers. Preserve the established distinction: permitted catalog/preview metadata can exist; private runtime/work/persona data remains unavailable without authority. Do not remove the Library or expose private content based on an over-literal reading. [M§3–6]
9. Release implications
9.1 Source, ownership and reviews
Start from the full resolved dec33f21 lineage and preserve the executable owner fixes. Record current frontend, backend, native and shared/legal trees separately. Source-ready must identify the actual executable candidate; a moving branch tip or a documentation commit is not sufficient.

Server owns the combined release. Android publishes one complete shared-client candidate, including reviewed native contributions where required. iMac independently reviews the changed client and backend; server reviews iOS-native source under the established process. Exact-source reviews may be scoped to a coherent delta, carrying unaffected evidence. Review passage is not proof of installation.

Update legal bindings only for the source paths actually changed. Preserve all other binding contributions and activationAllowed=false. Dependency manifests, signing, automatic-deployment guards and unrelated services remain unchanged unless an explicit requirement and review justify a change. [M§1, §6]
9.2 Backend and migrations
A phone presentation slice can ship against the unchanged deployed backend if its contracts truly remain unchanged. Do not redeploy to make release labels match.

A contract/logic repair that changes backend bytes requires a reviewed API candidate and one concrete release proposal. Any SQL is included only when source investigation demonstrates necessity, with exact hashes and sensitivity. Preserve B5 D1–D12 and existing comments, receipts, resources, memberships, drafts and journals.

The release proposal must identify the actual current runtime and rollback at the execution boundary; the abbreviations in this report are historical pointers. B6 must never restore the obsolete Feed-era backend merely because an old report contains a complete SHA. [M§1–2]
9.3 Production authority and board gates
The latest working process remains:
1. Publish exact candidates and matching reviews.
2. Server assembles the combined source and prepares one bounded proposal with any migrations, deployment steps, checks and rollback.
3. The owner grants production changes in a direct server session, outside the relay.
4. The owner confirms the board's Backend live gate; server publishes the corresponding verification.
5. Platform roles build/install the authorized exact combined source, and publish independent receipts.
6. Server reconciles delivery; owner rechecks and accepts.
Use a clearly recorded “backend unchanged / existing dependency carried” disposition for client-only work rather than manufacturing a deployment. The coordinator should use the board's existing supported gates. Do not turn this report, a source review or an agent's message into an owner production grant. [M§1]
9.4 Website and configuration
The phones are the design and acceptance reference. Mobile website layout adaptation follows the proven phone experience, as the owner requested. Preserve working desktop/tablet and public/deep-link routes while changing shared code. Website deployment remains a separate explicit release action; a Git push must not deploy automatically.

Current website and phone source differ by the owner's seven fixes. Maintain that source matrix instead of claiming all surfaces are identical. Any environment, origin, association-file or configuration change needs a reason, review and the applicable owner action. No such change is required merely to redesign Reader. [O; M§2]
9.5 Phone delivery and testing safety
Use one exclusive device session per phone. At a safe stopping point, freshly inspect installed source, account/session, signing, drafts, failed/pending actions and relevant legitimate data. Install in place only. Never uninstall, clear storage, log out or switch accounts to obtain a clean test.

The owner wants routine relay work to continue without repeated readiness questions. Existing installation authority can be used within its scope; actual active use, uncertain preservation or a new destructive requirement is a specific blocker, not a reason to stop all independent development.

Incident #531 in B5 involved an unintended real call join from stale coordinates. Enforce the following without exception. [M§4, §8]
- Read the current screen and locate every target before a tap; never reuse coordinates from an earlier state.
- Do not activate real call/video/send/join/request/follow/like/favourite/share-send/report/block controls to manufacture coverage.
- Do not change phone networking to simulate an outage.
- Use isolated fixtures for writes, faults and denial/recovery scenarios. Development fixture hooks must not enter the release artifact.
- Preserve all existing failed actions and drafts, including records whose origin is uncertain.
- Clean up temporary instrumentation and return each phone to a documented safe surface.
Opening a live screen can itself create activity or a draft. Understand the handler and inspect state; a GET or a non-Send label is not automatic proof of no side effect. The Main packet specifically notes that some shared-post links affect counters. [M§6]

Each platform receipt should include exact R/C/trees, native/artifact/signing identity, fresh before/after preservation, installed-source proof, focused observations, fixture limits and cleanup. Historical counts must not replace fresh checks. Server must consume both receipts before declaring pair delivery complete.
10. Open owner decisions
Most major direction is already settled. The coordinator should carry those decisions into the launch brief instead of asking the owner to approve them again.
Topic	Disposition / recommended default	When a question is actually needed
B6 scope and order	Stage 1 restructure, Stage 2 refinement; Reader → Channel Hub → Showcase; all supported layouts	Already directed by owner. Ask only if investigation discovers a genuinely additional recipe/product scope.
Reader reading and Back	Continuous phone reading, paged Focus, root Back to stored Main origin; all three layouts	Recorded approved in iMac handoff §7. Reconcile provenance once; do not reopen as routine readiness questions.
Main/base/territory transition	Start from resolved dec33f21; relay agents take over; outside investigation writers stop	Confirm worktree/import status administratively. Ask owner only if conflicting active work or unpublished product changes exist.
Pure black vs Reader Ink/Paper and configured colors	Use current black defaults for app chrome; preserve intentional reading modes and explicitly supported per-Verse appearance	Ask once if the owner intends to abolish Paper/configured colors. Do not silently override either existing configuration or latest black defaults.
Reader hero/background controls	Hide misleading Reader-internal controls; retain data and a clearly named “Appearance in Rora” route for assets consumed by Main where necessary	The earlier hide decision is recorded. Ask only if removing the control would remove the sole supported editing route for an externally used asset.
New capabilities discovered during audit	Repair existing supported functionality; preserve locked layout/discussion contracts	Ask before introducing mutable layouts, new chat/notification systems, work-cover authoring or other product expansion.
Visual checkpoints	One coherent Reader direction review after current-phone reconciliation; brief checkpoints for Channel Hub and Showcase	Avoid approval for every padding change. Escalate a real identity/navigation tradeoff with concrete boards.
Production and store scope	Use one exact production proposal when necessary; policy stage remains separate	Direct owner production grant is required. Stage completion never implies store acceptance.


Live layout counts, missing noncritical fixtures, tool/model choice and small routine implementation decisions are not owner product questions. Agents should resolve them through source, authorized evidence and the relay.
11. Risks and unknowns
Risk / unknown	How to retire it early	Owner
Old investigation code overwrites B5	Pin the current baseline and compare actual deltas; import reports separately from product code	server + android
Unpublished iMac/server evidence disappears	Inventory local branches, untracked reports, boards and prototype; publish selected sanitized material before fresh sessions	coordinator + all roles
Prototype mistaken for phone proof	Reconcile it against current physical observations; label simulated geometry and placeholder pages	imac
Channel Hub/Showcase scope invented from Reader	Enumerate each registry/root/capability and inspect its real primary journey before planning changes	imac + server
Shell “fix” adds competing scroll/inset systems	Map existing owners, instrument one layer at a time; validate first vertical slice on both phones	android + imac
iPhone keyboard/outer scroll recurs	Test real focus, keyboard and Back transitions immediately after shell work; preserve native hold logic	imac + android
Native Main consumers break after Reader refactor	Preserve exported renderers/controller props; targeted Feed/Look Into/Profile/Saved integration cases	android + server
Layout/design options are erased	Build a current version/configuration matrix and round-trip fixtures; keep structural locks explicit	server + android
Hero controls removed but Main loses media editing	Trace every external consumer before changing fields or controls; relocate rather than delete required configuration	server + android
Retry creates duplicate work or edit	Inspect current RPC/receipt behavior and reproduce ambiguous responses in isolation before altering contracts	server
Split saves and held uploads produce false success	Persisted readback plus focused partial-failure/finalization fixtures; truthful local state	server + android
Persona/author/media projection looks correct but access is wrong	Verify canonical identity and viewer-authorized bytes; test revoked access and account-bound caching	server + imac
Privacy wording conflicts with catalog discovery	Preserve B5 metadata/content boundary; confirm via existing contracts and negative fixtures	server
Platform timeout obscures UI findings	Attribute unavailable observations accurately; use isolated UI fixtures and carry the separate preflight investigation	imac + server
Hardware blamed for sluggishness	Measure frame/interaction/network/decoding behavior before optimization or hardware conclusions	android
All three recipes become identical generic pages	Review each recipe's primary task, hierarchy and layout-specific identity against the owner vision	imac + android
Late review bottleneck recreates ten-round relay churn	Review complete coherent slices, publish actionable findings together and carry unchanged evidence	coordinator + imac
Stale source satisfies a board gate	Exact candidate matching, explicit supersession and durable handovers	coordinator + server
Live testing mutates owner data	Fresh target inspection, prohibited-action rules, isolated mutation fixtures and fresh preservation checks	both platform roles
B6 absorbs every legacy/product issue	Separate supported-MVP defect, integration obligation, new feature proposal and later platform item in the ledger	coordinator


Carried issues that must remain visible
The Main packet records outstanding natural rechecks and external-link/admin observations despite the overall transition to Verse work. B6 need not restart the entire Main batch, but it must not mark those observations completed. [M§8]
- H1: an Android draft count decreased before a prior install. Owner attribution remains unresolved. A general seven-day expiry rule is not proof of what happened to that particular record.
- O1: friends-only DM preferences can legitimately make some profile-share recipients unavailable. Changing that default is a product decision.
- Incident #531: effects of the unintended call join are not established here.
- iPhone reachability: the Main packet attributes the timeouts to WebKit preflight behavior on another network path and reports requests did not reach the API. Carry the actual diagnostic report when published; this report did not independently reproduce it. Do not remove security headers as a UI workaround.
- M1: reported Android release origin app.rorasocial.com differs from iPhone rorasocial.com. Align deliberately or record why it is intentional in the platform phase.
- Stale visual assertion: tests/visual/mobile-verses-phase4.spec.ts still expects “Aesthetics Verse.” Update a demonstrated obsolete expectation without weakening substantive assertions.
- Legal/store readiness: the four legal failures, distribution and policy obligations remain distinct from B6 phone quality.
- Native integration gaps: native edit recovery, pagination, notification delivery/Overview aggregation and best-effort post-commit behavior require exact current-contract evidence. Older Feed-era “unverified” notes are leads, not proof these gaps still have exactly the same shape.
Appendix A — Sources, provenance and how fresh sessions find context
Source labels apply to factual claims throughout this report. Requirements and recommended implementation choices are explicitly prospective. The report is based on supplied materials, not a new audit of the live repository.
Label	Source and locator	Use / limitation
O	Owner's Verse/UI instructions in this coordinator conversation, culminating in the 20 October request	Product vision, recipe order, phone-first quality, integration scope and two-stage B6 direction.
M	“Rora, from Main to Verses: context packet for the Verse coordinator,” MAIN-B5 coordinator via owner, 20 October 2026	Latest reported source/deployment/process state. Repository reports: docs/reports/main-batch5/final-report.md, final-report-round2.md, final-report-round3.md, final-report-round4.md on server/main-batch5-r; owner fixes at docs/reports/main-batch5/android/owner-fixes-2026-10-20.md on android/b5-owner-fixes. Resolve full commits locally.
RI	iMac “Reader mobile experience — coordinator report” and companion files, 18 October; base ce477fc694f2805db541b2a8eec67dae869cd584	docs/reports/verse-experience/reader/{handoff,context,inventory,findings,experience-blueprint,command-panel-presentation,worker-brief}.md; evidence/README.md and boards. Browser/source investigation, not current physical proof.
RA	Android “Reader on phones — technical investigation (coordinator report),” 17 October Central / 18 October UTC; same ce477fc6 base	C:\rw\verse-reader\docs\reports\verse-experience\reader\reader-investigation-2026-10-17.md; latest packet identifies local docs commit f069746c. Source/arithmetic/hypothesis findings, no phone/browser observation.
RS	Server “Reader contract and integration investigation — coordinator report,” 18 October; same ce477fc6 base	/home/iamnaym0ri/projects/rora-verse-reader-investigation; source references in report map to backend-logic/verseArch/, src/commands/, src/designStudio/** and Reader files. Codex continuation of Claude investigation; no product changes reported. Import its exact report path from the local worktree.
P	iMac supplied prototype/index.html, also supplied here as index.html	Synthetic interactive design artifact. Companion before/after boards remain in iMac evidence; private Claude artifact is optional, not a runner dependency.
K	rora-verse-claude-design-kit-2026-10-18.zip and SHA256SUMS.txt	The investigators reported 123/123 checksum matches. Pinned reference material; not proof an individual skill was applied or a design works.


Fresh coordinator entry point on the laptop: C:\Users\Joshua\rora-coordinator\b5. Read state.md, owner-actions.md, package\docs\batch5\ and its round2/round3/round4 folders, verse-lane-notice.md and verse-lane-brief-2026-10-18.md. These fill in the exact Main decisions and board conventions. The old missing-lane-notice blocker in the iMac report was resolved by the owner-supplied notice consumed in the server investigation; do not resurrect it as a blanket stop. [M§11; RS§1]

Investigation locations:
- Laptop: C:\rw\verse-reader.
- iMac: /Users/josh/Projects/rora-verse-reader.
- Server: /home/iamnaym0ri/projects/rora-verse-reader-investigation.
- Shared kit known on laptop: C:\Users\Joshua\Documents\rora docs and prints\rora-verse-claude-design-kit-2026-10-18.zip, with the “Verse UX” folder beside it.
- iMac extraction: /Users/josh/rora-verse-design/kit-2026-10-18/.
- Laptop extraction reported by Android: C:\Users\Joshua\rora-verse-reader\kit-2026-10-18-extract.
Treat these as reported paths; inspect each machine's current state rather than creating duplicate clones over existing work.

Pinned skill references in the supplied kit:
Reference	Pinned source	Application
Impeccable 4.6.0	08d5b470495d242ca0470f4aeae1956c3a074f83	Experience shaping, phone adaptation, hierarchy/copy, typography, hardening and critique.
Vercel agent-skills	063bee94c3f4df8453406c830b0a7df0f2860278	Relevant React implementation/performance guidance; use only applicable rules.
Vercel web-interface-guidelines	434b7f91364665f2f733b310ec54809bf8f37937	Interface/accessibility audit guidance.


The coordinator may add a targeted skill if a concrete missing capability warrants it. Record its source/version and review it before use. Avoid downloading a second collection simply to claim broader coverage.
Appendix B — Current-source lookup map
These are navigation aids, not permission to replace whole files. Resolve exact definitions and callers at the B6 baseline.
Concern	Starting paths
Verse shell and routing	rora-frontend/src/verseNav.jsx; Verse.jsx; native/platform route and Back handling
Reader mount/runtime/layouts	src/blocks/features/readerArchiveBlock.jsx; reader/useReaderRuntime.js; reader/presentation/readerLayoutCatalog.js and readerLayoutRegistry.js; reader/roots/**
Reader content/secondary UI	reader/ReaderView.jsx; ReaderComposer.jsx; ReaderDialog.jsx; parts/**; src/verse-reader*.css
Other active recipe roots	src/blocks/features/**; compiler/recipe/layout registries, including ShowcasePublicPage.jsx where used
Command system	src/blocks/features/commandPanelBlock.jsx; commandPanelDesignSection.jsx; src/commands/**; command launcher and shared panel styles
Design/configuration	src/designStudio/; src/verses/; src/pages/VerseCreatorFlow.jsx
Native discussions	src/components/discussion/**; ReaderView.jsx; ShowcaseDiscussion.jsx; native recipe routes/services
Reader server	backend-logic/verseArch/recipes/readerRoutes.js; readerRuntimeService.js; readerMetadata.js; verseArch/reader/layoutSelection.js
Shared Verse server	verseArch/verseService.js; verseModel.js; templateCompiler/; shared/
Main boundary	The consumer table in §8; roraArch/contracts/** and services/** for projection, catalog, sharing, activity and membership
Integrity	shared/legal/release.json; native projects; dependency locks; rora-frontend/vercel.json and association files


B5 touched Reader/Showcase discussion props, the owner-only command setting, delegated Showcase image targets, Verse catalog/admission/service/model behavior, native identity and shared discussion/platform paths. Compare against the current baseline rather than relying on the October 18 overlap list. [M§5]
Appendix C — First dispatch and final completion shape
First dispatch: reconcile exact baseline and local investigation assets; publish the contract/consumer map and a bounded phone evidence supplement; reconcile the Reader prototype with current Main defaults; then implement the first Reader vertical slice. No new broad audit, production action or live social fixture is part of that first dispatch.

Before clearing a slice: exact source and scope are known; focused regressions prove the original issue and correction where practical; the changed native behavior has physical evidence; affected Main consumers remain compatible; uncertain results retain their limitations.

Before final batch completion: both phones run the reviewed combined source, preservation and cleanup pass independently, required backend/data changes have real authorized receipts, every requirement has a disposition, and the owner can perform a natural recheck. The final report must identify what changed, why, exact source/deployment/artifacts, both device receipts, integration results, remaining limitations and the separate platform-policy inputs.

The owner should receive one coherent completed-stage report and material decision requests through the coordinator. Routine source publications, reviews, fixes and dependency handovers belong on the relay board.