# Command Panel investigation — shared brief (25 Oct 2026)

Every investigator reads this file first, all of it. Your own prompt names your slice.

## 1. Why we are here (owner, 25 Oct, verbatim extract)

> ok now we are moving onto the command panel and the UI/UX rework of it for the android and iphone build, they need to match the modernized command panel UI/UX, in the pages themselves specifically and before we do any of that first we do an investigation round to see exactly what works and what is broken in the command panel for the three recipes because as we know the command panel behaves and shows or is supposed to show different things depending on the verse the user is in. So for the three recipes we will inspect every single last setting it exposes and figure out their state, what works and what doesnt then decide what needs fixing to make the command panel logic completely 100% end to end then for the UI/UX we investigate with the help of skills just like what we did to rework the verses UI for the three recipes. [...] First we investigate the UI/UX of the command panel, not the outer layer but what it looks like in each setting, too much information being displayed randomly, not user friendly at all, and too much meaningless metadata as well, it all needs to show what matters to the user like how discord does it or so, but adapted to each verse. [...] start a parallel investigation onto the UI/UX of each setting data display and whats broken, measure for user friendliness, necessary vs unnecessary components, references from other platforms etc via skills [...] AND then logic investigation of all the settings of the command panel, if some of these tasks need database work then we defer to the relay and move on until we receive the data.

So: **investigation only. No product edits.** The findings feed an external plan; the plan is then run through the relay (server for logic and database, iMac for the iPhone, the laptop for Android UI).

## 2. Where things are

- **Worktree:** `C:\rw\verse-s2` (branch `android/verse-b6-s2`, HEAD `23ca4254f`). It is R (`9a2ca7cc`, the live build) plus the Stage 2 Android realtime rounds. `rora-frontend/` is the client (React + Vite, shipped in Capacitor on Android and iOS); `backend-logic/` is the server at R (Express + Supabase Postgres). The server's own Stage 2 fixes are **not** in this tree (see §5).
- **Recipes and layouts:** a Verse is one of three recipes. **Reader** (layouts Reading Room, Broadsheet, Ink Archive), **Channel Hub** (a community of channels: floor, rooms, channels, People/Material/References pages), **Showcase** (an artist's wall: Home Rail `showcase.layout.homeRail.v1`, Catalogue Cabinet `cabinet.v1`, Exhibition Promenade `promenade.v1`).
- **Real Verses seen on the A16 (account 30, "hack3r"):** Reader: MY LIBLARY, BroadR (account 30 **owns** it), MyArchive (Ink Archive; account 30 is a member, owner missMakim4). Channel Hub: Another Lay, MY HANGOUT SPOT. Showcase: caser (195), Artwork (306) Home Rail; anShow (215) Cabinet; shower (214) Promenade. Account 30 is a member, not the owner, in the Showcase Verses.
- **Tiers:** the panel resolves an actor and a tier (`rora-frontend/src/commands/verseAuthority.js`: `resolveVerseActor`, `resolvePanelTier`, `can`, `VERSE_CAPABILITY`): operator (owner, moderator), member, visitor. Sections come from the compiled manifest (`commands/commandPanelContract.js` `readCommandPanelSections` / `resolveCommandPanelSections`; server declarations in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`, `commandPanelCapabilities` blocks), audience sections from `MEMBER_PANEL_SECTIONS` / `VISITOR_PANEL_SECTIONS`, commands from `commands/providers/*` and `commands/commandRegistry.js`.
- **Panel code:** `rora-frontend/src/blocks/features/commandPanel*.jsx` (Block, ControlSurface, AudienceSections, InsightsSection, MembersSection, ResourcesSection, ResourcePacksPanel, DesignSection, OperationalSections, Services, Telemetry*, Diagnostics), `commands/pages/*` (ModerationReportsPage, ChannelActivityPage, ChannelAccessPage), `commands/**`, `main/engagement/VerseOwnerControls.jsx` (`VerseCommentsSetting`), `blocks/features/actionSheetBlock.jsx` (legacy design sheet), `blocks/features/selfVerseCommandLauncher.jsx`, `Verse.jsx` (overlay host).
- **The phone shell today (the "outer layer", already modernised in Stage 2 round 4, commit `d635aaf7`, out of scope):** a full page with "Command Panel" centred, the `>_` toggle at the header's right (lit; the only way in or out), an index of section rows (icon + label; the `recipe` section is relabelled "Content and identity" on phones), a search field ("Search commands"), and "Exit Verse" last with a soft danger border. A section opens as a page with a bare `<`; Back and the right edge swipe return to the index. `commandPanelBlock.jsx` `phonePage` / `phoneSection`. **The pages inside are what we investigate**: they still render the desktop section components (monospace labels, metadata chips, keyboard-era copy). Example: the member page "You & this Verse" shows a card "Your Verse profile / The identity attached to your membership in this space." then MEMBERSHIP Active, ROLE Member, PROFILE This Verse only, JOINED Oct 23, 2026 in uppercase monospace, then "About this Verse / The shared space, its owner and who can find it." with RUN BY, ACCESS, PEOPLE. Screens: `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\r4-panel-index.png`, `r4-panel-section.png`, `r4f-artwork-panel.png`, `r5b-panel-search.png`.

## 3. Earlier studies (read; verify against today's source, do not copy their conclusions)

- `C:\rw\verse-s2\docs\reports\verse-batch6\investigations\imac\command-panel-presentation.md` — Stage 1 iMac study of the shared panel on phones for Reader: a proposed grouped index, page patterns (Save bar, locked settings, hand-offs, consequential pages), a control map, and a logic ledger L-1…L-17. Some of it shipped in Stage 1, some did not. Re-check every L item against the current source and say FIXED / STILL OPEN / CHANGED.
- `...\investigations\android\reader-investigation-2026-10-17-evidence\command-panel-inventory.md` — Stage 1 Android inventory of Reader's panel controls.
- `...\investigations\server\reader-contract-integration-investigation-2026-10-18.md` — server-side Reader contract study.
- `...\investigations\imac\findings.md`, `experience-blueprint.md` — Reader experience findings.
- `C:\Users\Joshua\rora-coordinator\b6\direction-v16.md` — the owner's direction D1–D12 (Main-level quality, each Verse a whole platform, recipe identity, icon-only buttons with names and 44pt targets, "Exit Verse" the worded exception, a Command Panel that fully works, Design Studio intact).
- `C:\Users\Joshua\rora-coordinator\b6\package\docs\batch6\owner-words.md` — the owner's earlier words.
- Memory notes on the owner's standards (read, they are short): `C:\Users\Joshua\.claude\projects\C--Users-Joshua-projects-rora-android-testing\memory\owner-visual-standards.md`, `owner-app-ux-rules.md`.

## 4. Skills (UI/UX investigators must use them and keep a skill-use record)

The Verse refinement used a pinned design kit. Read the guidance as text; run no launcher, installer, hook or `npx` from the kit.

- **Impeccable 4.6.0** (`08d5b470`): `C:\Users\Joshua\rora-verse-reader\kit-2026-10-18-extract\rora-verse-claude-design-kit\vendor\pbakaus--impeccable\.claude\skills\impeccable\SKILL.md` and `reference\` — at least `critique.md`, `audit.md`, `clarify.md`, `distill.md`, `quieter.md`, `layout.md`, `typeset.md`, `adapt.md`, `android.md`, `ios.md`, `mode-operate.md`, `operate.md`, `harden.md`, `component-review.md`.
- **Vercel Web Interface Guidelines** (`434b7f91`): `...\vendor\vercel-labs--web-interface-guidelines\` — interaction, forms, feedback and accessibility checklist.
- **Anthropic frontend-design** (`...\vendor\anthropics--skills\`, the frontend-design skill) and **UI UX Pro Max** (`...\vendor\nextlevelbuilder--ui-ux-pro-max-skill\`) where useful.
- Kit notes: `...\rora-verse-claude-design-kit\02-SKILLS-AND-SOURCES.md`, `04-EVIDENCE-TEMPLATES.md`.

Skill-use record, one line each: skill/version · file read · the decision it informed · the finding IDs it shaped.

## 5. What the server already found (Stage 2, local on rora-Server, not pushed: SSH push blocked)

From `C:\Users\Joshua\rora-coordinator\b6s2\state.md` (23 Oct 04:13Z): the server audited B6-2.05 Reader (20 rows) and B6-2.08 shared (22 rows) in `stage2/cp-settings-audit.md` on its local branch `server/verse-b6-s2` (commit `4cc22448`). Fixed there: S2-R-FAV (an archived/deleted favourite broke curator saves, 409), S2-R-NOTES (notes text screened, 422 `content_refused`), L13 server side (`PATCH /verses/:id/design/visuals/position`, C6-S2-POS, owner only, CAS). Client findings: S2-CF-01 the owner-note placeholder says moderators can read it (server: owner only); S2-CF-02 Reader identity save shows definite refusals (422/400) as "could not be confirmed"; S2-CF-03 adopt C6-S2-POS for Move on a live image. Latent: S2-SH-CFGCORE-01 (flag-gated). Deletion items S2-DEL-01/-02. We cannot read that file from here; note where your finding overlaps one of these.

## 6. Rules (hard)

- **Investigation only.** Do not edit anything under `rora-frontend/src`, `backend-logic/` (except temporary probe files named below) or any other repo file. Write only into your own draft file and evidence folder (your prompt names them). Remove any temporary probe file before you finish and say so.
- **Never touch the A16 or the iPhone** (the lead holds the phone) and never `C:\rw\main-b4`.
- **No production access:** no SQL against the live database, no deploy, no environment variable, no token. Never print or use any token (`docs/parking2.md` holds one: never read it). Backend `.env` on this laptop is stale anyway. A question that needs the live database or the server goes into your file as **NEEDS-SERVER** with the exact question or read-only query the server should run.
- A disposable local Postgres (`backend-logic/tests/helpers/disposablePostgres.mjs`) and the repository's own unit or contract tests are fine for proving behaviour; say what you ran and the result.
- Browser rendering: Playwright with the repository's fixtures (mocked API, synthetic data, no network to production). Port 4173 is held by VS Code: use **your own port** (named in your prompt) with a temporary config modelled on this one, saved as `rora-frontend/_cpinv-<you>.config.ts` and a spec `rora-frontend/tests/visual/_cpinv-<you>.spec.ts`:

  ```ts
  import { defineConfig } from "@playwright/test";
  export default defineConfig({
    testDir: "./tests/visual",
    testMatch: /_cpinv-<you>\.spec\.ts/,
    timeout: 180_000,
    use: { baseURL: "http://127.0.0.1:<port>", headless: true },
    webServer: { command: "npm run dev -- --host 127.0.0.1 --port <port> --strictPort", port: <port>, reuseExistingServer: false, timeout: 180_000 },
  });
  ```
  Run from `C:\rw\verse-s2\rora-frontend`: `npx playwright test -c _cpinv-<you>.config.ts --reporter=line`. Emulate the A16: viewport 384×832, `isMobile: true`, `hasTouch: true`, `deviceScaleFactor: 2`. Fixtures to start from: `tests/visual/self-verse-command-launcher.spec.ts` (Channel Hub panel on a phone), `command-panel-recipe-contract-rendering.spec.ts`, `reader-stabilization.fixture.ts`, `reader-closeout.fixture.ts`, `showcase-polish.fixture.ts` (`mockShowcaseApi`, `mockFixtureArt`, with `mockAuthenticatedApi` from `./helpers`), `verse-b6-channel.fixture.ts`, `channel-hub.fixture.json`. `node_modules` is a junction shared with another checkout: do not install or update packages.
- **The owner's standards:** speed first, plain words, pixel-level phone checks, Main-level quality, each Verse a whole platform with its own identity, icon-only buttons with accessible names and 44pt targets, errors shown in place, toasts only for the outcome of a user action, no developer metadata in user-facing UI.
- Be honest about evidence: mark each claim **SOURCE** (read in code, file:line), **RENDER** (seen in your Playwright render, screenshot path), **TEST** (a test you ran), or **HYP** (unproven). Never mark a thing WORKS from source reading alone when a write path is involved; say SOURCE-WORKS and what would prove it.

## 7. Record formats

**UI/UX record** (`UX-<R|C|S|ALL>-<section>-<nn>`; R Reader, C Channel Hub, S Showcase, ALL shared):
- Where: section › control (phone label), recipes, tiers; component file:line
- What the user sees (quote the copy, list fields, chips, labels, metadata; RENDER screenshot path)
- The user's job on this page (one sentence: what they came to do)
- Noise: meaningless metadata, jargon, developer or keyboard-era copy, duplicated facts (quote each)
- Components: keep / merge / move / drop, each with a reason
- Friendliness 1–5 on: clarity, hierarchy, copy, touch (44px, spacing), feedback and states (loading, empty, error, success), consistency with Rora Main and with the Verse's identity — one line per score
- Reference: how a named platform does the same job (Discord server settings is the owner's anchor; also Slack, Telegram channel admin, WhatsApp communities, Patreon, Substack/Ghost for Reader, Behance/ArtStation/Cara for Showcase, iOS Settings and Material 3 lists) — what to borrow, adapted to the recipe
- Proposal: the page as it should be on a phone (structure, copy, controls), adapted to the recipe
- Depends on logic: the LG IDs this proposal needs working first

**Logic record** (`LG-<R|C|S|ALL>-<section>-<nn>`):
- Control: section › control, recipes, tiers that see it, tiers that may use it
- Client path: component file:line → intent / handler (`commands/commandHandlerRegistry.js`) → request (method + path)
- Server path: route file:line → authorization check → service → tables / RPC / function
- Effect: what changes in the Verse and where a user would see it (which page, which layout)
- Receipt: what the UI says on success and on each failure, and whether that is true
- Errors and recovery; role filtering (does the UI show it only to tiers the server allows?)
- Tests that cover it (path; run them where cheap and say the result)
- **State:** WORKS (proved) / SOURCE-WORKS (reads right, unproved) / PARTIAL / BROKEN / NO-OP / UNREACHABLE / MISLEADING (receipt lies) / NEEDS-SERVER / NEEDS-DEVICE
- Evidence (file:line, test output)
- Fix owner: Track A (client) / server / database (migration; owner gate if destructive) / owner decision
- For NEEDS-SERVER: the exact question or read-only query

## 8. Output

Write your draft to the file your prompt names, in this order: (1) a one-screen summary with counts by state or score; (2) an inventory table of every control in your slice, per recipe and tier; (3) the records; (4) cross-cutting patterns; (5) NEEDS-SERVER / NEEDS-DEVICE list; (6) skill-use record (UI/UX) or tests run (logic); (7) what you could not cover and why. Screenshots go in your evidence folder. Paths in the file are absolute. Your final message to the lead: five lines at most, the counts and the draft's full path.
