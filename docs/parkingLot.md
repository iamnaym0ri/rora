# Rora Phase 11UX — Channel Hub Reality Audit For Claude Design
# Goal: Audit the current implemented recipe against the original Claude Design blueprint and produce one dense report for Claude Design.

You are Codex.

You are in a NEW CHAT, so this brief is self-contained. Read it carefully before touching the repo.

Current branch:

phase11ux/chat-community

This is a READ / AUDIT / REPORT pass.

Do NOT implement fixes.
Do NOT modify frontend/backend/compiler/CSS/product code.
Do NOT polish anything.
Do NOT make new migrations.
Do NOT rewrite the recipe.
Do NOT treat prior automated tests as proof of product quality.
Do NOT call the recipe complete.

Your job is to inspect the current `chat_community / channel_hub` recipe, compare it against the original Claude Design blueprint, incorporate the user’s manual product feedback, and produce one dense report that Claude Design can use to identify the gap between “what exists now” and “what this recipe was supposed to become.”

Claude Design will later use your report to produce a revised design gap analysis / patch blueprint.

Claude Code or Codex will then bridge that gap depending on whether issues are logic/system or UI/CSS/product polish.

==================================================
1. HIGH-LEVEL CONTEXT
==================================================

Rora is a modular social platform built around “Verses.”

A Verse is meant to be a self-contained social world with its own:
- layout
- blocks
- regions
- behavior policies
- data model
- owner controls
- support systems
- visual identity
- social function

The self-verse architecture was rebuilt across many phases so Rora can mint independent user-controlled social domains, not just reskinned copies of one predefined Aesthetic Verse.

Phase 11UX is the next layer:
The architecture works, but generated self-verses were visually weak, empty, repetitive, and not product-grade.

The new strategy:
- Claude Design designs each recipe as a real app-like product blueprint.
- Claude Code implements the recipe deeply, adding compiler/manifest/block/region/backend/CSS/data-model support as needed.
- Each recipe should make the Verse engine smarter for future recipes.

The current recipe is the first serious test of that process.

==================================================
2. CURRENT RECIPE
==================================================

Archetype:

chat_community

Recipe key:

channel_hub

User-facing name:

Room Network / Channel Hub

Branch:

phase11ux/chat-community

Core model:

Verse
  → chatrooms
    → channels
      → messages

Product inspiration:

Discord-like community structure, but NOT a Discord clone.

Important:
- In Discord, the top-level object is a server.
- In Rora, the top-level object is the Verse.
- Inside the Verse, chatrooms act like major community areas.
- Each chatroom can contain one or more channels.
- Each channel is a simple chat stream.

The recipe should support:
- simple communities with one room / one channel
- deeper communities with multiple rooms and many channels
- announcement channels
- normal free-chat channels
- restricted channels
- future role/content/age/volume rules
- owner setup
- member onboarding
- invite/member presence
- mobile channel navigation

==================================================
3. ORIGINAL DESIGN INTENT
==================================================

Claude Design produced a full HTML design blueprint and implementation-facing Markdown extraction.

The original design target was not “make chat prettier.”

It was a product-grade default for chat-first community Verses.

The default was supposed to feel like:
- a real community product created in minutes
- pre-furnished, not blank
- structured, not random
- Rora-native, not a cheap Discord clone
- polished enough that a creator immediately understands what they made
- expandable toward deeper community use cases

The blueprint emphasized:
- clear chatroom rail
- clear channel column
- obvious active channel stage
- visible composer
- visible member/presence rail
- visible owner controls
- role-aware empty states
- mobile drawer
- tablet adaptation
- channel restrictions
- owner setup flow
- starter structures
- suggested channels
- support/degraded states
- strict pass/fail gates

Automatic blockers from the blueprint include:
- generic dashboard layout with no chatroom rail
- empty rails or dead panels
- unclear active channel / unclear channel navigation
- composer hidden behind a modal/button
- owner controls hidden only in settings
- mobile not designed and merely desktop-stacked
- predefined Verse regression
- channels faked as labels with no data backing unless a documented bridge exists
- global CSS leaking into predefined Verse selectors
- blueprint requirements silently ignored without explicit blocker notes

==================================================
4. WHAT WAS IMPLEMENTED SO FAR
==================================================

There were at least two implementation passes.

V1 reportedly shipped:
- compiler/manifest recipe scaffold
- recipe region and block scaffolds
- scoped CSS under `four_region_chat`
- initial frontend blocks for Channel Hub layout
- docs/reports

V2 reportedly shipped:
- first-class `verse_chat_channels` table
- nullable `channel_id` on existing messages
- `SELECT_CHANNEL` reducer / routeState wiring
- channel-scoped message reads/writes
- read/write policy enforcement in `/verses/chat/messages` and `/verses/chat/send`
- recipe picker in VerseCreatorFlow
- starter choices:
  - Cozy Crew
  - Topic Network
  - Staff & Stage
- end-to-end mint verification against live Supabase
- predefined safety claims

The V2 report says a scratch script successfully minted a `chat_community / channel_hub` Verse with `topic_network`, creating:
- Welcome room with `start-here`, `announcements`, `rules`
- Community room with `general`, `introductions`, `questions`
- Media room with `drops`

The report also says `listVerseRooms` returns embedded `channels[]`, and messages can be inserted with `channel_id`.

However, V2 still deferred or left incomplete:
- Playwright interactive QA and screenshots
- per-channel unread counts / read-state cursor
- owner-facing channel CRUD UI
- suggested channel consumer block
- tablet channel-tab surface
- partial mod-role enforcement
- possibly mobile drawer depending on later pass state

A later QA/local testing pass reportedly made local login possible and automated tests/screenshots were run, but the user manually tested the recipe and says the product still fails the quality bar.

==================================================
5. USER MANUAL FEEDBACK — TREAT AS IMPORTANT
==================================================

The user manually opened and tested the recipe locally.

Their product feedback:

- The recipe is far from finished.
- “99% of things don’t work or are missing.”
- It feels like a knockoff version of Discord.
- It does not yet feel like a polished Rora-native community Verse.
- Layout/coherence improved compared to the original broken self-verses, but it is still not enough.
- The top/identity area and color scheme feel wrong.
- The implementation appears too shallow relative to the blueprint.
- Previous instructions may have allowed Claude Code to stop too early.
- Future implementation must be recursive until the checks are actually complete.
- Automated tests are not enough if the manual product review fails.

Do not dismiss this feedback just because reports say build/tests passed.

The goal of this audit is to turn that manual reaction into a concrete gap report.

==================================================
6. SOURCE FILES / DOCS TO READ
==================================================

Read these before judging.

Original design:

- docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.html
- docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md

Design context/gates:

- docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET.md
- docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_PASS_FAIL_GATES.md
- docs/self-verse-design/tooling/VISUAL_QA_RUBRIC.md
- docs/self-verse-design/tooling/RECIPE_BLUEPRINT_EXPECTATIONS.md
- docs/self-verse-design/tooling/WHY_THIS_PHASE_EXISTS.md

Implementation / QA reports:

- docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v2_consolidated_report.md
- docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report.md
- docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report_v2.md
- docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_mint_acceptance.md
- docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_interactive_qa_report.md, if present
- docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v3_qa_and_polish_report.md, if present
- docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_local_auth_csrf_debug_report.md, if present
- docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_local_login_500_debug_report.md, if present
- docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_local_testing_runbook.md, if present

Screenshots:

- docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/

Current code:

Backend/compiler:
- backend-logic/verseArch/templateCompiler/compiler.cjs
- backend-logic/verseArch/templateCompiler/diversityCatalog.cjs
- backend-logic/verseArch/templateCompiler/behaviorContract.cjs
- backend-logic/verseArch/templateCompiler/validator.cjs
- backend-logic/verseArch/verseModel.js
- backend-logic/verseArch/verseService.js
- backend-logic/verseArch/verseController.js
- backend-logic/verseArch/schemas/verseChatSendSchema.js
- supabase/migrations/20260508000063_verse_chat_channels.sql

Frontend:
- rora-frontend/src/Verse.jsx
- rora-frontend/src/verseContext.js
- rora-frontend/src/verseNav.jsx
- rora-frontend/src/pages/VerseCreatorFlow.jsx
- rora-frontend/src/blocks/blockPayload.js
- rora-frontend/src/blocks/blockShell.jsx
- rora-frontend/src/blocks/features/channelStageBlock.jsx
- rora-frontend/src/blocks/features/channelListBlock.jsx
- rora-frontend/src/blocks/features/chatroomRailBlock.jsx
- rora-frontend/src/blocks/features/chatBlock.jsx
- rora-frontend/src/blocks/features/chatLobby.jsx
- rora-frontend/src/blocks/features/navBarBlock.jsx
- rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx
- rora-frontend/src/verse.css
- any scoped `verse-channel-hub.css`, `channel-hub.css`, or equivalent

Tests:
- rora-frontend/tests/visual/channel-hub.spec.ts
- any Channel Hub test helpers
- any recipe/mint probe scripts

If a path does not exist, record that fact explicitly.

==================================================
7. SOURCE OF TRUTH HIERARCHY
==================================================

Use this hierarchy when judging:

1. Original Claude Design blueprint = target product spec
2. User manual product review = product-quality reality check
3. Current code = implementation reality
4. Screenshots = visual evidence
5. Reports/tests = supporting evidence, not final truth

If tests pass but screenshots/manual review fail, mark the area as failing product-quality.

==================================================
8. PART 1 — BLUEPRINT TARGET SUMMARY
==================================================

Extract the intended target from the original blueprint.

Write a section summarizing:

1. Product thesis
   - what Channel Hub should feel like
   - what it solves for creators/members
   - what the default should feel like

2. Visual/UX target
   - desktop layout
   - tablet layout
   - mobile layout
   - topbar / Verse identity strip
   - room rail
   - channel column
   - active channel stage
   - member/presence rail
   - composer
   - empty states
   - owner controls
   - member controls

3. Functional target
   - chatrooms
   - channels
   - messages
   - channel restrictions
   - announcements-only
   - read/write policies
   - starter structures
   - suggested channels
   - channel switching
   - owner setup
   - invite/member presence
   - mobile drawer
   - tablet tab behavior
   - degraded/support state

4. Quality bar
   - what would make it feel Rora-native
   - what would make it feel like a cheap Discord clone
   - what the blueprint says should block acceptance

Do not summarize vaguely. Pull concrete expectations.

==================================================
9. PART 2 — CURRENT IMPLEMENTATION INVENTORY
==================================================

Inspect the current implementation and report what actually exists now.

Organize by layer:

1. Compiler / manifest
   - recipe key
   - recipe starter
   - default surface
   - route shape
   - regionPolicy
   - starterStructure
   - behaviors
   - validation

2. Database / model
   - `verse_chat_channels`
   - `channel_id`
   - channel CRUD support, if any
   - read/write policies
   - RLS
   - legacy room-only compatibility

3. Backend API
   - message read by channel
   - send by channel
   - channel list
   - room list embeds channels
   - create flow seeds channels
   - restrictions enforcement
   - missing channel endpoints
   - missing owner CRUD routes
   - missing unread/read markers
   - missing suggested channel endpoints
   - missing member/mod role handling

4. Frontend state/routing
   - `ENTER_CHAT_ROOM`
   - `SELECT_CHANNEL`
   - activeRoom/activeChannel state
   - default bootstrapping
   - route-state reliability
   - stale state risks
   - mobile drawer state
   - tablet tab state

5. Blocks/UI
   - chatroom rail
   - channel list
   - channel stage
   - chat block
   - member rail
   - owner setup
   - empty states
   - composer
   - restriction badges
   - invite controls
   - suggested channels
   - support/degraded banner

6. CSS/responsive
   - desktop
   - tablet
   - mobile
   - topbar/identity
   - color system
   - density
   - scroll ownership
   - scoped styles
   - visual bugs

7. Tests/screenshots
   - what tests exist
   - what tests actually prove
   - what screenshots exist
   - what screenshots do not prove
   - missing manual/product checks

==================================================
10. PART 3 — REAL PRODUCT GAP ANALYSIS
==================================================

Compare the blueprint target vs implementation.

Create a table:

| Area | Blueprint expected | Current implementation | Gap severity | Owner of fix |
|---|---|---|---|---|

Severity levels:
- BLOCKER
- HIGH
- MEDIUM
- LOW

Owner of fix:
- Claude Design
- Claude Code
- Codex/UI
- Mixed

Include at least these areas:

1. Overall product feel
2. Discord-inspired but Rora-native distinction
3. Topbar / Verse identity area
4. Color scheme / visual coherence
5. Desktop layout
6. Room rail
7. Channel column
8. Active channel stage
9. Member/presence rail
10. Composer
11. Empty states
12. Owner setup flow
13. Owner controls
14. Member controls
15. Channel switching
16. Announcements-only behavior
17. Restrictions/read/write policy
18. Suggested channels
19. Mobile drawer
20. Mobile active-channel view
21. Tablet tab/channel surface
22. Channel CRUD
23. Unread/read markers
24. Invite/member flows
25. Real populated-state feel
26. Predefined regression safety
27. Test coverage quality
28. Manual local testing confidence

Be strict.

If something exists but is shallow, call it shallow.
If something is only presentational, call it presentational.
If something is API-backed, say API-backed.
If something has tests but still lacks product confidence, say that.

==================================================
11. PART 4 — MANUAL USER FEEDBACK INTEGRATION
==================================================

Create a dedicated section titled:

“Manual Product Review Override”

Include the user’s feedback:

- manually tested recipe
- recipe feels far from finished
- many features feel missing or non-working
- feels like a knockoff Discord
- top/color/coherence concerns remain
- automation was too lenient
- needs recursive implementation until product-quality checks pass

Then explain:
- where automated tests may have been too shallow
- what the current screenshots/tests likely failed to measure
- what manual acceptance must include next time

Do not sanitize the feedback. Product taste matters here.

==================================================
12. PART 5 — SCREENSHOT REVIEW
==================================================

Inspect screenshots under:

docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/

If screenshots are missing or incomplete, say so.

For each screenshot, score:

- Blueprint match: 1–5
- Visual polish: 1–5
- Rora-native identity: 1–5
- Usability clarity: 1–5
- Completeness: 1–5

Then write notes:
- what looks right
- what looks wrong
- what feels generic
- what feels copied/knockoff
- what feels underdesigned
- what should be sent back to Claude Design

If Codex cannot view screenshots directly, record that limitation and still produce a review based on filenames, code, docs, and user feedback. But if screenshots are accessible, inspect them.

==================================================
13. PART 6 — WHAT CLAUDE DESIGN MUST REVIEW NEXT
==================================================

Create a dedicated section for Claude Design.

Ask Claude Design to review:

1. Original blueprint vs current implementation
2. Topbar/header correction
3. Color scheme / dark Rora translation
4. Room rail and channel rail visual language
5. Active channel stage composition
6. Member rail composition
7. Composer placement/behavior
8. Empty-state quality
9. Owner setup / first-run state
10. Mobile drawer design
11. Tablet channel tabs
12. How to avoid Discord clone feeling
13. What must be redesigned visually
14. What is already good enough
15. What must be handled by logic/system instead of design

Claude Design output should be:
- strict gap report
- revised visual patch blueprint
- prioritized patch list
- desktop/tablet/mobile correction notes
- Codex/UI tasks
- Claude Code/system tasks
- pass/fail criteria for the next implementation pass

==================================================
14. PART 7 — WHAT CLAUDE CODE / CODEX MUST FIX LATER
==================================================

Classify issues into:

A. Codex/UI/CSS likely enough
Examples:
- visual polish
- color/tokens
- layout refinements
- topbar/header CSS
- empty-state presentation
- spacing/density
- screenshot tests
- component polish where contracts already exist

B. Claude Code/system logic needed
Examples:
- real channel CRUD
- mobile drawer if tied to route/region orchestration
- tablet channel-tab state if tied to region orchestration
- unread counts
- read markers
- suggested channel consumer block
- owner controls connected to API
- restriction enforcement gaps
- member/mod role behavior
- invite/member presence logic
- behavior-policy expansions

C. Mixed
Examples:
- owner setup flow
- channel management UI
- composer restrictions UX
- announcements-only UX
- access-denied UX
- support/degraded banners

Do not implement. Only classify.

==================================================
15. PART 8 — STRICT FUTURE PASS CONDITIONS
==================================================

The next implementation pass must not be allowed to say “done” just because:
- build passes
- route opens
- endpoint returns 200
- screenshots exist
- manifest contains recipe key
- Playwright clicked through shallow selectors

Define stricter future pass conditions.

They should include:

1. User can create a Channel Hub Verse from UI.
2. New Verse opens directly into a polished Room Network layout.
3. Room/channel structure is visually clear.
4. Channel switching visibly changes active stage.
5. Owner can create/edit channels OR the UI honestly states this is not yet supported.
6. Member immediately understands what to do.
7. Announcement channels behave and look correctly.
8. Restricted channels behave and look correctly.
9. Mobile drawer exists and works.
10. Tablet tab/collapse state exists and works.
11. Empty states are role-aware and not dead.
12. Suggested channels are surfaced or honestly deferred.
13. Unread/read markers are implemented or honestly omitted.
14. The UI does not feel like a Discord clone.
15. The UI feels Rora-native.
16. Screenshots match revised design target.
17. Predefined Aesthetic smoke still passes.
18. Manual user review passes.

==================================================
16. REQUIRED OUTPUT FILES
==================================================

Create this report:

docs/self-verse-design/chat-community/recipes/channel_hub/design_review/channel_hub_current_recipe_audit_for_claude_design.md

This must be the main output.

It should be dense, structured, and written for Claude Design first, while still containing enough implementation detail for Claude Code/Codex afterward.

Also create a ready-to-paste Claude Design prompt:

docs/self-verse-design/chat-community/recipes/channel_hub/design_review/channel_hub_claude_design_gap_review_prompt.md

The prompt must tell Claude Design to:
- read the audit report
- read the original blueprint
- inspect screenshots
- compare original design target vs implemented recipe
- produce a strict gap report
- produce a revised visual/product patch blueprint
- classify fixes as UI/CSS vs logic/system
- not implement code

==================================================
17. CLAUDE DESIGN PROMPT CONTENT REQUIREMENTS
==================================================

The generated Claude Design prompt must include this framing:

“Claude Design, the current Channel Hub recipe has been implemented structurally but failed manual product review. Your job is to compare the original Room Network blueprint against the current implementation and identify the remaining gap. Do not be polite. Do not assume automated tests equal product quality. Produce a strict revised patch blueprint that tells Codex/Claude Code exactly what must change for this recipe to feel like a polished Rora-native chat community instead of a weak Discord knockoff.”

It must also point Claude Design to:
- branch: phase11ux/chat-community
- audit report path
- original blueprint HTML path
- extracted blueprint Markdown path
- screenshots folder
- implementation reports
- V2 consolidated report

==================================================
18. OPTIONAL LOCAL CHECKS
==================================================

If local servers are running and accessible, you may open/test the current recipe manually or with browser tooling to strengthen the audit.

If not, do not block the audit. Use docs, screenshots, code, and user feedback.

Do not turn this audit into a repair pass.

==================================================
19. GIT
==================================================

Work on branch:

phase11ux/chat-community

Commit only audit/report docs.

Suggested commit message:

Audit channel hub recipe for design gap review

Do not merge to main.
Do not push to main unless instructed.
Do not include product-code changes.

==================================================
20. FINAL RESPONSE
==================================================

Report:
- files created
- biggest gaps found
- whether Claude Design has enough info
- exact prompt file to paste into Claude Design
- commit hash if committed
- whether any screenshots were missing or inaccessible