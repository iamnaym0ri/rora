# Command Panel investigation, file 1 of 2: the pages' UI/UX (25 Oct 2026)

**What this is.** The owner asked for an investigation of the Command Panel before any rework. This file is the UI/UX half: what every page inside the phone Command Panel shows, per recipe and per tier, how user-friendly it is, what is noise, what other platforms do, and what each page should become. File 2 is the logic half: what works and what is broken behind every setting, and what has to come from the server and the database first.

**Who reads it.** An external plan creator. The owner will have that planner write a plan from these two files. The Stage 2 lead (the laptop Claude Code session) then refines the plan and adapts it to the relay workflow. Section 0 gives the project context; file 2's section 0 adds the relay mechanics and what happens next. Read both files' section 0 before the findings.

- File 1 (this file): `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation-ui-ux.md`
- File 2: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation-logic.md`
- Investigator drafts and screenshots: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\` (`BRIEF.md`, `drafts\`, `evidence\`)

---

## 0. Context for the plan creator

### 0.1 Rora, Verses and recipes

- **Rora** is a social platform. Its core is **Rora Main**: the feed, profiles, DMs, notifications, search, the Verse Hub. It ships as a web app and as Capacitor apps on Android and iOS, built from one React client (`rora-frontend/`), with a Node/Express backend on Supabase Postgres (`backend-logic/`) deployed on Railway.
- A **Verse** is a self-contained community or space that a user creates inside Rora. In the owner's words, "if rora main is a universe then verses are galaxies each with their own configs and style and layouts and controls and permissions." Each Verse has its own colour scheme, pages, rules and controls. It should be a whole platform at Main-level quality (V15, V16).
- Every Verse is built from one of three **recipes**. Each recipe has three **layouts**, chosen when the Verse is created and locked after:

  | Recipe | What it is | Layouts | Verses on the test phone |
  |---|---|---|---|
  | **Reader** | a publication or archive of written works, with a curator, topics, saved items and discussion | Reading Room, Broadsheet, Ink Archive | MY LIBLARY, BroadR (Broadsheet, owned by the test account), MyArchive (Ink Archive, test account is a member) |
  | **Channel Hub** | a community of rooms and channels with chat, People, Material and References pages | Switchboard, Stage Forward Rail, Community Map | Another Lay, MY HANGOUT SPOT |
  | **Showcase** | an artist's wall of works and series, with discussion per work | Home Rail, Catalogue Cabinet, Exhibition Promenade | caser and Artwork (Home Rail), anShow (Cabinet), shower (Promenade); the test account is a member in all four |

- The **Command Panel** is each Verse's control centre. It is opened from the `>_` button in the Verse header. Owners and moderators manage the Verse there. Members and visitors get a smaller menu. What it shows depends on the recipe, the tier and the Verse's compiled manifest (server-declared capabilities per recipe). It also holds **Exit Verse**, the only way out of a Verse on a phone.

### 0.2 Where the project is

- **Verse batch 6, Stage 1** (20–22 Oct) restructured all nine layouts. It was released as **R** `9a2ca7cc` and is live: Railway API deployment `5a09f517`, rollback `9df352ba`. It included the Command Panel as pages and the wiring of its controls (B6-1.16, B6-1.17), with one named serious limitation. **L13**: there is no stored-image position-only API.
- **Stage 2** (from 22 Oct) is refinement.
  - **Track A**: the laptop session and the owner work in realtime on the Android phone (Galaxy A16, test account 30). There is no relay; the owner points, the lead edits, builds, installs in place, and the owner checks.
  - **Track B** is the relay. It runs the server (logic) and the iMac (iPhone adaptation of each Android round).
  - Ten realtime rounds are done and committed on `android/verse-b6-s2` in `C:\rw\verse-s2`:

    | Round | Commit | What changed |
    |---|---|---|
    | R1–R2 | `8a6b143d` | headers and the circular `>_` |
    | R3 | `19e034a9` | Back stops at the Verse home; edge swipe; Reader work view |
    | R4 | `d635aaf7` | the **phone Command Panel page**, the outer shell this investigation leaves alone |
    | R5 | `72445255` | Broadsheet |
    | R6–R7 | `8ea412ff` | Channel Hub floor, channel row, image previews |
    | R8 | `343beb33`, `e919f059` | Channel Hub messages; Showcase section bars and work view |
    | R9–R10 | `23ca4254` | Showcase reels, zoom, the Promenade sections sheet, a `<` in every Verse header |

    Running log: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\android-realtime-log.md`.
  - The branch is **not pushed yet**, and no `client-round` has gone to the iMac: the owner paused the relay globally. Pushing and handing these rounds to the iPhone is pending (file 2, section 0).
- **Now:** the owner moves to the Command Panel: "the UI/UX rework of it for the android and iphone build, they need to match the modernized command panel UI/UX, in the pages themselves specifically", and the logic made "completely 100% end to end". The order is: investigation (these two files) → an external plan → the lead adapts it to the relay → relay work on the logic, the withheld server items and the UI/UX of the pages.

### 0.3 The phone Command Panel today (the outer layer, out of scope)

Built in Stage 2 round 4, in every Verse:

- a full page with "Command Panel" centred;
- the `>_` button at the header's right, lit while open, which is the only way in or out;
- an **index** of section rows (icon and label). Members see "You & this Verse", "Your resources" and "People". Operators see up to about 11 sections: Verse Home, Insights, Verse Logs, Resources, "Content and identity" (the recipe section), Analytics, Members, Moderation, Design, Setup and Diagnostics, filtered by recipe capability;
- a "Search commands" field;
- "Exit Verse" last, with a soft danger border.

A section opens as a page with a bare `<`; Back and the edge swipe return to the index.

The **pages inside** still render the desktop panel's section components. That is what the owner wants reworked: "not the outer layer but what it looks like in each setting, too much information being displayed randomly, not user friendly at all, and too much meaningless metadata as well, it all needs to show what matters to the user like how discord does it or so, but adapted to each verse."

Example (A16, member, MyArchive), from `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\r4-panel-section.png`:
- a card "Your Verse profile — The identity attached to your membership in this space." in monospace;
- then MEMBERSHIP Active · ROLE Member · PROFILE This Verse only · JOINED Oct 23, 2026 as uppercase monospace labels;
- then "About this Verse — The shared space, its owner and who can find it." with RUN BY · ACCESS · PEOPLE.

The index itself: `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\r4-panel-index.png`.

### 0.4 Rules any plan must respect

- **Direction V13–V18** (`C:\Users\Joshua\rora-coordinator\b6\direction-v16.md`, D1–D12):
  - each Verse has its own scheme (no Main black forced on Verses), its own pages and nested Back;
  - all nine layouts stay distinct;
  - the Command Panel fully works except named serious limitations;
  - Design Studio (legacy, V1, V2) stays intact;
  - Main-level quality; recipe identity stays (repair, not rebuild);
  - icon-only buttons with accessible names and 44pt targets, with "Exit Verse" the worded exception, last in every panel.
- **Rora Main's UI is frozen (V14).** Main changes need an explicit owner yes, recorded as "owner Q<n>". Approved so far: Q5, Q10, Q12. Panel pages may reuse Main components (bottom sheets, lists, toasts) but not change them.
- **The owner's standards:**
  - speed first; plain words;
  - pixel-level phone checks; optical centring;
  - Rora-styled pickers and sheets; errors in place;
  - toasts only for the outcome of a user action;
  - no developer metadata in user-facing UI.
- **Process and safety:**
  - Android UI work is realtime with the owner's eyes as acceptance; the iPhone adapts each round through the relay.
  - The command freeze (`backend-logic/tests/commandPanelFreeze`, 9603 entries) belongs to the server. Never regenerate or bypass it.
  - No production SQL, deploy or environment change through the relay.
  - On the phones: no uninstall, data clearing, logout, account switch or network change.
  - No real social actions by agents.

### 0.5 How this investigation was run

- **Four parallel investigators**, briefed by `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\BRIEF.md`:
  - **ux-a** and **ux-b** (UI/UX of the pages, split by section family);
  - **logic-a** and **logic-b** (end-to-end logic, the same split).
- **Families:**
  - family A: Verse Home, the member and visitor pages, Insights, Verse Logs, Analytics, Diagnostics, Setup, add-ons, search results, lifecycle;
  - family B: Members & roles, Moderation, Resources, Design, and the recipe section "Content and identity" per recipe.
- **UI/UX evidence:**
  - Playwright renders at the A16's 384×832 (touch, mobile), from the repository's own fixtures with synthetic data, as each tier in each recipe;
  - measurements taken in the page;
  - source reading for what could not be rendered;
  - the design kit's pinned skills: Impeccable 4.6.0 (`08d5b470`; critique, audit, clarify, distill, quieter, layout, typeset, adapt, android, ios, operate, harden) and Vercel Web Interface Guidelines (`434b7f91`), with Anthropic frontend-design and UI UX Pro Max where useful;
  - references from Discord (the owner's anchor) and others, checked on the web.
- **The real phone:** when the A16 was attached (17:44Z), the lead captured every panel page on it with real data, read-only, with preservation checked before and after:
  - BroadR as owner (account 30 owns it);
  - seven more Verses as a member;
  - the read-only device checks the investigators asked for.
- **Owner-side pass:** the owner then switched the phone to their own account (28), and the lead captured the owner pages of real Channel Hub, Showcase and Reader Verses (§9).
- **Not available this round:**
  - moderator-tier pages on a real Verse;
  - the live database is not reachable from the laptop (stale credentials, and no production SQL by rule);
  - the server's own Stage 2 audit is committed on the server but not pushed (SSH blocker #72).

---

## 1. Summary

**What was looked at.**
- **63 UI/UX records** over **every page inside the phone Command Panel**, in all three recipes, for owner, moderator, member and visitor:
  - ux-a: 24 records — Verse Home, the member and visitor pages, Insights, Analytics, Diagnostics, Verse Logs, Setup, add-ons, search, receipts, lifecycle;
  - ux-b: 39 records — Members & roles, Moderation, Resources, Design, Content and identity.
- **Evidence:**
  - about 460 fixture renders at the A16's 384×832, with 29 measurement files;
  - **93 captures and 43 measurement dumps from the real A16**, account 30:
    - BroadR, which account 30 owns, as owner: all 11 pages;
    - MY LIBLARY, MyArchive, Another Lay, MY HANGOUT SPOT, caser, anShow and shower as a member;
    - seven device checks.
  - **228 more from the owner-side pass on the owner's own account (28)**:
    - full owner panels of Another Lay (Channel Hub) and caser (Showcase);
    - chosen owner pages of MY HANGOUT SPOT, anShow, shower, MyArchive and MY LIBLARY;
    - nine device checks (§9).

**The verdict in one line.** The phone shell was modernised in Stage 2 round 4, but **every page inside it is still the desktop "command centre" component in the Verse's paint.** That means:
- uppercase 12-px monospace labels;
- cards inside cards;
- an explanatory note under every heading;
- system tokens on screen;
- detail views and forms opened inline in long lists;
- no current values on rows;
- the same page in an archive, a community and a gallery.

That is exactly what the owner described: "too much information being displayed randomly … too much meaningless metadata."

**Friendliness, 1–5** (mean of the scored records; the two investigators scored independently and agree):

| | Clarity | Hierarchy | Copy | Touch | Feedback and states | Consistency (Main and Verse) | Overall |
|---|---|---|---|---|---|---|---|
| Family A (Home, audience, telemetry, Setup, add-ons, search, lifecycle) | 2.0 | 2.0 | 1.9 | 2.5 | 2.7 | 2.0 | **≈ 2.2** |
| Family B (Members, Moderation, Resources, Design, Content and identity) | 2.2 | 1.9 | 1.7 | 3.1 | 2.7 | 1.8 | **≈ 2.2** |

- **Best surfaces:** the ones that are not panel pages. The Reader archive and curator editors and the Showcase composer and statement editor score 4. The member People page scores about 3.2. The Channel Hub reports queue has the cleanest type.
- **Worst:**
  - the in-panel receipt (1.0);
  - the member Report row (1.3);
  - the roles editor (1–2);
  - the resource detail (1);
  - Channel Hub's rooms and channels forms (1).

**Measured on the A16 (real data):**

| Page | What the phone shows |
|---|---|
| BroadR Insights | 156 text lines, 72 monospace runs, 4,310 px tall (6.7 screens). A Reader shows "1 ROOMS OPEN", "POSTS 4" beside "WORKS 4", and five report tiles of 0. |
| Diagnostics | 100 lines, 75 monospace runs, 5 screens. It shows "GAPS RECORDED 0 of 287 check-ins" directly above "287 expected check-ins were missed", and "Checked 709 hours ago". |
| Roles editor | 13 permission checkboxes render as **empty 348×36 boxes** (`appearance: none`), so whether a box is ticked cannot be seen. "POST IN VERSE CHAT" is offered in a Reader. |
| Every member page | "MEMBERSHIP Active · ROLE Member · PROFILE This Verse only · JOINED …". "Your access" promises "Post in Verse chat" in Reader and Showcase, which have no chat. Channel Hub calls itself "Room Network". |
| A member's "Report this Verse" (MyArchive) | No form appears. The page jumps to the top and prints "$ COMPLETED · The requested control is ready.", and that receipt is still there on the next page (People). |
| "View Verse info" (BroadR owner, from search) | A legacy page with the raw error "No subaccount found for verseType" under the status bar. Back from it **leaves the Verse** to Main's preview. |

**P0 for the plan** (broken, or tells the user something false):
1. The member "Report this Verse" dead end (UX-ALL-AUD-05).
2. The receipt that leaks across pages (UX-ALL-RCPT-01).
3. "View Verse info" dead end (UX-ALL-SRCH-02, device).
4. The resource detail opens 1,100–1,200 px below the tap (UX-ALL-resources-02).
5. The roles editor's invisible checkboxes (UX-ALL-members-05).
6. Moderators' Setup says every step is "TO DO" (UX-ALL-SET-02).
7. Moderators' recipe pages print "Declared command is unavailable in this manifest." (UX-R/S/C-recipe-03).
8. Channel Hub (all confirmed on the A16 as owner):
   - "+ Invite" prints a receipt instead of opening the form (UX-C-members-01);
   - the add-on and report form are unreachable on phones (UX-C-SVC-02, UX-C-moderation-04);
   - the approve/deny access page is unreachable (UX-C-moderation-03);
   - **Content and identity raises the keyboard the moment it opens** (UX-C-recipe-04).
9. **The Resources library lists managed images as ordinary files** (UX-ALL-resources-07). Examples: "Showcase work image" (caser, shower) and "Verse hero image" (MY LIBLARY). Removing one deletes the work's or the Verse's picture (logic LG-ALL-res-13).

**P1:** the page system in §4: list → detail pages, grouped lists with current values, recipe nouns, the type scale, no tokens, the feedback rules. Applied to Home, Insights+Analytics, Diagnostics → Health, Verse Logs → Activity log, Members, Roles, Resources, Design, Content and identity per recipe.

**P2:** the rest of the polish.

---

## 2. Per recipe: what each tier sees today

**Index rows per tier** (fixture renders, compiled from the current catalog; device-confirmed for a Reader owner and for members in every recipe):

| Tier | Reader | Channel Hub | Showcase |
|---|---|---|---|
| Owner | Verse Home, Insights, Verse Logs, Resources, Content and identity, Analytics, Members, Moderation, Design, Setup, Diagnostics, Exit Verse (12) | the same 12 | 10: no Analytics and no Moderation (`stats:false`, `moderation:false`) |
| Moderator | Verse Home, Resources, Content and identity, Analytics, Members, Moderation, Setup, Diagnostics, Exit (9) | the same 9 | 7: no Analytics, no Moderation |
| Member | You & this Verse, Your resources, People, Exit (4) | the same 4 | the same 4, and **no Report row** |
| Visitor | About this Verse, Exit (2) | the same 2 | the same 2 |

### 2.1 Reader (Reading Room, Broadsheet, Ink Archive)

The panel pages do not change with the layout; only the palette and fonts come from the Verse.

- **Monospace and uppercase everywhere.** Reader's command style maps every description, chip, count and date to its mono face (`--cmd-font-meta: var(--rd-mono)`, `verse-reader-phone.css:153`). That gives up to 44 monospace runs per fixture page and 75 on the device's Diagnostics. This is the heaviest "metadata" look of the three recipes.
- **Things that belong to Channel Hub, shown in a Reader:**
  - "Join requests waiting", "Rooms open", "Pinned items", "Requests to join a channel";
  - "Post in Verse chat" in Your access and in the roles editor;
  - the mute dialog: "cannot post in chat";
  - Setup's "Pins" and "Invitations cannot be managed here, and the invite list is unavailable."
- **Moderation is a form for reporting your own archive**, plus the add-on block. There is **no reports queue** (L-6).
- **Design offers hero and background images that no Reader layout draws.** Design Studio, the main design tool, sits last on the page. BroadR is Studio-bound on the device.
- **Content and identity** opens with "Archive Verse" (device). The real Reader controls are boxed buttons with descriptions. Featured work, the Reference Shelf, the Curator page and Share are **search-only**.
- **The Reader editors** (archive identity, curator, new work) are good. The panel closes onto them with a toast "Edit archive identity is open." and returns to the Verse, not to the panel.
- **The proposal, in Reader's words:**

  | Page | What it becomes |
  |---|---|
  | "Your archive" | name and description card; New work; Featured work; Curator profile; Share archive, each row with its current value |
  | "References" | not "Resources" |
  | "Readership" | Insights and Analytics merged: works, readers, discussions with change; activity by day; top works when per-work counts exist |
  | "Reports" | a Moderation queue with an "Automatic review" row |
  | "Health" | three Reader signals: Publishing works, Opening the archive, References |
  | Setup | "3 of 6" with tappable steps |

### 2.2 Channel Hub (Switchboard, Stage Forward Rail, Community Map)

- **Content and identity is four forms open at once** (Create room, Edit room, Create channel, Edit channel). It runs 3.5–3.7 screens with 27 targets under 44 px. It asks for developer fields: slug, kind, posting mode. Option values are raw keys ("members", "mods only", "free").
- **Invites:**
  - "+ Invite" prints "$ COMPLETED › Invite members · The requested control is ready." and does not move to the form.
  - Invite links show a token tail as their title, `state:`, `uses:` and `max:` lines, and raw ISO timestamps.
  - The owner sees a dead "Request access … This control is not available in the current context." card.
- **Access requests:**
  - The reachable queue sits at the bottom of the recipe page.
  - It says "cannot grant access", which is false since the server added approve.
  - Rows show only the requester's note.
  - The page that can Approve, Deny and Withdraw (`ChannelAccessPage`) is unreachable on current-contract Verses.
- **Moderation on phones is only the Reports page.** The add-on block and the report forms are hidden there (`phoneTaskPage`).
  - Report rows are titled with raw keys: "harassment · message".
  - Their four actions are icon-only (eye, check, ×, flag). The flag also means "Report" elsewhere.
  - Nothing says what or who was reported.
- **"Broken down by channel"** is a grid of repeated slugs.
- **Channel activity** never names the channel and shows "Unavailable" for every metric against the real server (logic file LG-C-recipe-03).
- **Home** prints the content page's caption and a dead "Pinned · Pick a room first." card.
- **The proposal, in Channel Hub's words:**

  | Page | What it becomes |
  |---|---|
  | "Rooms & channels" | channel list grouped by room; tap → channel settings; + New channel |
  | "Invites" | links with "2 joined · expires in 5 days · by you", Revoke |
  | "Requests" | Approve / Decline per person, "People with access" |
  | "Reports" | labelled Resolve / Dismiss / Escalate, the reported text and person |
  | "Activity" | people active, messages, new members; busiest channels in Channel Hub's own row style |
  | "Health" | Sending messages, Loading channels, Live chat |

### 2.3 Showcase (Home Rail, Catalogue Cabinet, Exhibition Promenade)

- **Quieter type:** its meta face is its UI sans, with 1–12 monospace runs per page. But the uppercase chips and the 9-px Design state chips remain.
- **Fewer hosts:**
  - no Moderation, so no queue and no automatic review, yet Home still shows "Reports needing you";
  - no Analytics, so no add-on host;
  - **members have no Report row**.
- **Design without Design Studio is empty**: no colour, type or layout tool at all (unbound). When bound, Studio is last.
- **Content and identity** opens with "Archive Verse", then one "Add a new work" button. "Edit wall statement", "Open the works", "Open series", "Open materials" and "Share this wall" are **search-only**. Series and featured have no panel control.
- **Materials are called "Resources"** in the panel. "Add a material" from search closes the panel (logic LG-S-res-12).
- **The proposal, in Showcase's words:**

  | Page | What it becomes |
  |---|---|
  | "Your wall" | wall title and statement card; Hang a new work; Featured work; Series; Artist profile; Share wall |
  | "Studio materials" | not "Resources" |
  | "Audience" | works, series, people; most viewed works when a per-work metric exists |
  | Design | leads with Design Studio, or an honest "Design Studio isn't set up for this wall yet"; then "Wall cover" and "Search card image" |
  | "Health" | Publishing work, Loading the gallery, Media |

### 2.4 Member and visitor (all recipes)

- **"You & this Verse"** is four stacked cards of tautologies:
  - "MEMBERSHIP Active" and "PROFILE This Verse only" are hard-coded;
  - the role appears twice;
  - four card descriptions restate their titles;
  - the permission list is in platform vocabulary;
  - Report and Leave sit about two screens down, on 40-px buttons.
- **The Verse's description is missing** in Reader and Showcase (L-15; device MyArchive and caser).
- **"Your resources"** gives a member three filters (including "Owner only"), a storage sentence and an empty detail pane for a list that is usually empty. Reader and Showcase members cannot add anything, so it is always empty there.
- **The visitor's "About this Verse"** offers nothing to do.
- **People** is close to right: plain role words, no Refresh box.
- **The proposal:**
  - a Verse header (cover or mark, official name in its display face, description or statement, "Run by … · N people · Invite only");
  - "You here" (avatar, name, "Member since …", Edit your profile where the recipe has one);
  - recipe-shaped rows;
  - Report and Leave as the last two rows (Leave in muted red).

---

## 3. Findings by page

Full records, with what the user sees, noise, components, scores, references and proposals:
- `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\drafts\ux-a.md`
- `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\drafts\ux-b.md`

Below, one line per record. **Dev** = also seen on the A16.

### 3.1 Shared pages (all recipes)

| ID | Page › control | What is wrong | What it should be | Score | Needs logic |
|---|---|---|---|---|---|
| UX-ALL-HOME-01 | Verse Home | A generic metric wall: "HOW YOUR VERSE IS DOING RIGHT NOW", 6–7 equal uppercase tiles, Channel metrics in R/S (Dev), "Last time something happened" as a full timestamp, a lone Refresh row. Quick Access = "first row of each group", so it offers "Report this archive / moderation" (raw group key, Dev) and the self-referencing "Open setup checklist" (Dev). | The Verse's front desk: an identity row; "Needs you" (reports, requests, setup N of M), only when non-empty; "This week" with at most 3 recipe numbers and their change; 3–4 authored recipe shortcuts | 2.2 | LG-ALL-HOME-01/02, TEL-01 |
| UX-ALL-HOME-03 / comments-01 | Verse Home › "Comments: members only" | Main's black pill with an 18×18 checkbox (Dev). It does not say these are comments on the Verse's posts in Rora. The failure toast says "Your text is kept." | A switch row in a settings group: "Only members can comment · Applies to this Verse's posts in Rora"; error in place | 1.8 | LG-ALL-recipe-05 |
| UX-ALL-AUD-01 | You & this Verse | Four cards of tautologies and platform vocabulary (Dev, every Verse); description missing (Dev R/S); actions buried at about 1.9 screens | Verse header, "You here", recipe rows, Report and Leave last | 2.2 | LG-ALL-AUD-07, AUD-02 |
| UX-ALL-AUD-02 | About this Verse (visitor) | Duplicate title; "Visiting / Public Verse information"; nothing to do | Verse header + one primary action (Join / Request / Share) + Report | 2.4 | NEEDS-SERVER S21 |
| UX-ALL-AUD-03 / resources-06 | Your resources (member) | The operator's library: 3 filters including "Owner only" (Dev), storage sentence, starter-pack import, empty detail pane; always empty in R/S | "Your references / Your files / Your materials" as a plain list, or hidden where members cannot add | 2.0 | LG-ALL-AUD-05, owner decision O4 |
| UX-ALL-AUD-04 | People (member) | "MOD"/"OWNER" boxed chips, mono handles, Refresh box | Sections "Run by / Moderators / Members" with plain role words | 3.2 | — |
| **UX-ALL-AUD-05** | You & this Verse › Report this Verse | **No form; "$ COMPLETED · The requested control is ready."** (Dev MyArchive) | Opens Rora's report sheet in the Verse's colours; toast "Report sent" | 1.3 | LG-ALL-AUD-03 (L-2) |
| UX-ALL-INS-01 | Insights | Every platform gauge in uppercase tiles. Channel metrics and "Posts" duplicating "Works" in a Reader (Dev: "1 ROOMS OPEN", "POSTS 4" / "WORKS 4"). Five report tiles where one is the sum of three. Charts scroll sideways with clipped labels; "RETAINED SINCE … 7:00:00 PM"; "counted in UTC". 6.7 screens on the device. | One recipe-shaped page: Reader "Readership", Channel Hub "Activity", Showcase "Audience"; 3–4 numbers with change; one chart that fits; local day labels | 2.2 | LG-ALL-INS-01, HOME-01 (L-11) |
| UX-ALL-ANA-01 | Analytics | Insights again with jargon ("current gauges", "scopes retained-history presence"). Points mods to Insights, which they cannot open. | Merge into the one Insights page, parts gated by capability | 1.7 | LG-ALL-ANA-03 |
| UX-ALL-TEL-02 | Window picker + Refresh | "HISTORY WINDOW" toolbar, Refresh box on its own row. Device: the select opens **Rora's dropdown** (good). | A segmented "24 h · 7 d · 30 d · All" above the chart it changes; pull to refresh | 2.7 | — |
| UX-ALL-DIAG-01 | Diagnostics | A monitoring console: coverage, probes, provenance, "Commands you've run". 28 of 33 targets under 44 px; 5 screens. Dev: "0 of 287 check-ins" over "287 … were missed"; "Checked 709 hours ago". | "Health": one verdict sentence, three recipe signals, "Technical details" behind one row | 1.8 | LG-ALL-DIAG-01, NEEDS-SERVER S3 |
| UX-ALL-LOGS-01 | Verse Logs | Tag + summary cut to "Ow…" + timestamp with seconds; server strings ("Owner config patch — config:[…]", "User 4417"); heading promises moderators; raw database error on failure. BroadR on the device: **empty**, although the owner has edited the archive. | "Activity log" by day, sentences with the actor's avatar, relative times, tap → before/after | 1.9 | LG-ALL-LOG-01, S7 |
| UX-ALL-SET-01 | Setup | Boxed DONE / TO DO / NOT CHECKED chips; a second "Open setup checklist" row that re-enters the page; "Pins" and the outage-like "Invitations cannot be managed here…" in R/S (Dev); "Share Reader" (Dev) | "Finish setting up · 3 of 6" with a progress bar; undone steps first, the whole row tappable; Done collapsed; recipe words | 2.5 | LG-ALL-SETUP-01/02/03 |
| **UX-ALL-SET-02** | Setup (moderator) | Every step "TO DO" although the owner finished half. Channel Hub: 4 of 5 buttons disabled with no reason, and one bound to `audit:history`. | Hidden for tiers with no setup command, or read-only "The owner has finished 3 of 5" | 1.7 | LG-ALL-SETUP-01, LG-C-SET-02 |
| UX-ALL-SVC-01 / moderation-01 | Add-ons | Outlet vocabulary ("outlet", "declaration", "owner-managed", "caught up", "serving"); six result tiles; 31–37 px buttons; the outcome lands at the block's foot after a reload | "Connected services" rows, "Analytics insights · On · Still learning (14 of 28 days)", a page per service, Pause / Turn off | 2.0 | LG-ALL-SVC-01 |
| UX-ALL-SRCH-01 | Search results | Source letters "R"/"G", OWNER / MOD / DISABLED chips, 28-px group headings over 14-px rows, engineer descriptions naming other recipes, "No terminal suggestions"; the field sits above every page | Index-only search; 56-px rows with a breadcrumb ("Members › Roles"); plain empty copy; @/# only in Channel Hub | 2.0 | LG-ALL-TERM-01, SRCH-06 |
| **UX-ALL-SRCH-02** (device) | Search › "View Verse info" | Opens `/verse/<slug>/settings`, a legacy page with the raw error "No subaccount found for verseType" + Retry, drawn under the status bar with the floating `>_`. **Back leaves the Verse** to Main's preview. | Remove the row; About lives on the index. Or fix the route and keep Back inside the Verse. | 1.0 | LG-ALL-TERM-04 (now BROKEN) |
| **UX-ALL-RCPT-01** | In-panel receipt | "$ CANCELLED user_declined CLEAR" / "$ COMPLETED … The requested control is ready." stays on every following page (Dev: People after Report) | Nothing on cancel; Rora toast for outcomes; errors in place; never carried to another page | 1.0 | LG-ALL-RCPT-07, TERM-02 |
| **UX-ALL-LOGS-02** (owner pass) | Verse Logs: system events | On the A16 the owner's log is mostly "DETECTED · Recipe drift detected between starter manifest and live state" (Another Lay 10 of 12 rows), "SEEDED · Starter seeded: 3 room(s), 7 channel(s) (rpc)", "RESOURCE_CREATED · resource_created", "JOINED · User 30 joined…", "ATTACHED · Verse service binding lifecycle transition" | The Activity log shows people's actions only; system events go to Health's technical details, or nowhere | 1.0 | LG-ALL-LOG-02, S26 |
| **UX-ALL-resources-07** (owner pass) | Resources › managed images | "Showcase work image · IMG_0385.png · IMAGE · MEMBERS · ACTIVE · PRIVATE FILE" (caser), "Verse hero image · 3c8ed9e7….jpg · PUBLIC FILE" (MY LIBLARY), listed beside the real materials and deletable from there | Never listed in the library; a work's picture is managed on the work, the hero in Design | 1.0 | LG-ALL-res-13 (destructive) |
| UX-ALL-STATE-01 | Empty and failed states | Honest four-way states (keep). But new Verses get walls of zeros, "Nothing to show over time yet" at 28 px, and Verse Logs prints the database error. | First-use line per recipe with the one next step; one failure line per page | 3.0 | LG-ALL-LOG-01 |
| UX-ALL-LIFE-01 | Leave this Verse | Buried; "subaccount / retention window"; the dialog's accept button is "Yes, do it" at about 27 px | Last row in muted red; "Leave The Ink Archive?" with a plain consequence; a 48-px "Leave" (danger) and Cancel | 2.5 | LG-ALL-AUD-04 |
| UX-ALL-LIFE-02 | Archive Verse | First and largest on Content and identity (Dev); the confirm names the **slug**; the state resets on a fresh panel; the owner is left inside an archived Verse | A "Danger zone" row at the end of the index → its own page; the Verse's name; Restore; exit after success | 2.0 | LG-ALL-LIFE-01 (L-12) |
| UX-ALL-LIFE-03 | Exit vs Leave | The same door icon for Exit Verse and Leave this Verse | Leave without the door icon; Exit stays the worded exception | 3.5 | — |
| UX-ALL-shared-01 | The page header | A full-width "Search commands" (88 px) above every page, then the page title at 20 px | Search on the index only. **Keep "Command Panel" centred in the header (owner, round 4).** The page title stays as the page's large title. | 3.0 | — |
| UX-ALL-shared-02 | Caption | "Manage the content and identity of your Verse." on Moderation, Members and Home (Dev BroadR Moderation) | Remove outside the recipe page | 1.0 | — |
| UX-ALL-members-01 | Members › roster | Two searches stacked; "N PERSON(S)"; mono handles; "OWNER"/"MOD" keys; the owner row clipped "Reader Verse Desk · y… @mr.…" (Dev); custom roles not shown on rows | One "Search people" in the page; filter chips (All · Moderators · custom roles · Restricted); avatar, name, "@handle · Moderator", chevron | 2.3 | LG-ALL-members-01, uxb-01 |
| UX-ALL-members-02 | Member detail | Inserted inline **above** the list (the page jumps; 1,076 px tall); "Messaging is deferred and is not exposed here."; "#id" when no handle | Its own page: header, About, Roles, Moderation rows, Owner note, History, "Report Ada" | 1.8 | — |
| UX-ALL-members-03 | Member actions | A select + minutes box with no unit + "Apply action"; dialog verb ("Mute") ≠ select ("Timeout"); "Confirm"; Reader dialog says "cannot post in chat" | One row per action with its consequence; a Timeout sheet with Discord's presets; verb buttons ("Time out Ada"); a toast + in-place state | 2.3 | LG-ALL-members-06/07 |
| UX-ALL-members-04 | Owner note + history | Placeholder promises moderators can read it (they cannot; S2-CF-01); timestamps with seconds; disclaimer | "Owner note · Only you can see this"; history "Timed out for 1 hour · 2 days ago · by you" | 2.7 | LG-ALL-members-08/09 |
| **UX-ALL-members-05** | Roles editor | Raw `role_id` field with rules; 7-line mono explainer (Dev); **13 checkboxes as empty 348×36 boxes, check state invisible** (Dev); system-permission labels; "Post in Verse chat" in a Reader (Dev); one Save for all | A "Roles" page (sibling of Members): role rows with counts → role page (name, "What this role can do" as grouped switches in plain words, People with this role, Delete last); id generated, never shown; groups follow the recipe | 1.5 | LG-ALL-members-03/04/07 |
| UX-ALL-members-06 | Report member | Leaves the panel; Main blue-grey sheet in Reader, the Verse frame with serif labels in S/C; broken sentence "Reporting: / **Ada** / . A verse moderator…"; "Spam" pre-selected; Close lands on the Verse | A page or Verse-styled sheet "Why are you reporting Ada?", reason rows, no preselection, back to the member | 2.7 | LG-ALL-members-10 |
| UX-ALL-resources-01 | Resources › list | Three stacked selects; "Sizes, dates and placements come from the files themselves." (Dev); LINK/TEXT/FILE/IMPORT buttons; rows with 3–5 chips including "PUBLIC" + "PRIVATE FILE"; "ACTIVE" on every row; called "Resources" in Reader and Showcase | Search + one chip row; two-line rows "PDF · Members only · 2.4 MB"; a "+" in the page header → Add sheet; the recipe noun (References / Studio materials) | 1.8 | LG-ALL-res-01 |
| **UX-ALL-resources-02** | Resource detail | **Opens 1,103–1,202 px below on an 832 px screen: a tap seems to do nothing**; MIME, "Status active", "Moderation clean", a private-storage note on a public item, "soft-deletes the resource row…" | Its own page: preview, one meta line, "Open", Description, "Shown in", Edit in the header, Archive / Delete last with plain consequences | 1.3 | LG-ALL-res-02/07 |
| UX-ALL-resources-03 | Create link / note / file | Inline form inside the list (2.8–3.0 screens); uppercase mono labels; "Attach to Verse library"; **submit 163–207 px under the keyboard** | Add sheet → a page with Save in the header or a sticky bar above the keyboard; Title / URL or Text or File / "Who can see it" | 2.2 | LG-ALL-res-03/04 |
| UX-ALL-resources-04 | Edit / archive / remove / attach | Floppy-disk Save (Reader editors use a check); "Attach Verse"; 28-px "DETACH" | Edit page with a check Save; "Shown in" with "Add to…" | 2.3 | LG-ALL-res-05/08 |
| UX-ALL-resources-05 | Starter packs | Version, tags, "Import mode", raw keys "CHANNEL.DEFAULT · SKIPPED" in a Reader; incompatible packs listed | Compatible packs only; preview = items with a switch each; "Add 3 items" | 1.7 | LG-ALL-res-10 |
| UX-ALL-design-01 | Design › images | 9-px chips; "Choose image" + "Add image" (Dev); hero and background offered where no layout draws them (Dev Reader) | One row per image the recipe shows, with a thumbnail and state → an image page with preview, drag to position, Save | 2.3 | LG-ALL-design-01/03 |
| UX-ALL-design-02 | Design › Design Studio | The main design tool is last, under the images (Dev BroadR); "authorized visual contract" | First row: "Design Studio — colours, fonts and layout. Nothing changes until you apply." | 1.8 | — |
| UX-ALL-design-03 | Legacy "Customize design" | Leaves the panel for a serif full-screen sheet; Close lands on the Verse | While legacy exists: a Design sub-page "Accent colour" with a live sample | 2.5 | LG-ALL-design-05/06 |

### 3.2 Recipe-specific

| ID | Recipe | What is wrong | What it should be |
|---|---|---|---|
| UX-R-moderation-01 | Reader | The owner/moderator self-report form; no reports queue (Dev BroadR) | Reports queue + Automatic review + Comment rules; no self-report |
| UX-R-recipe-01 | Reader | Boxed buttons with descriptions; featured / references / curator / share search-only | "Your archive" with current values |
| UX-R-recipe-02 | Reader | Hand-offs toast "… is open." and return to the Verse, not to the panel | Drop the toast; return to "Your archive" |
| UX-R/S-recipe-03 | Reader, Showcase (moderator) | "Declared command is unavailable in this manifest." | Hide what the actor cannot do |
| UX-C-HOME-02 | Channel Hub | The content caption and a dead "Pinned · Pick a room first." on Home | Remove; pins live in Setup or in the channel |
| UX-C-ANA-02 | Channel Hub | "Broken down by channel" = repeated slugs per metric | "Busiest channels" ranked list in the channel-row style |
| UX-C-SVC-02 | Channel Hub | Moderation add-on not rendered on phones | "Automatic review · Off ›" row on Moderation |
| UX-C-members-01 | Channel Hub | "+ Invite" = a receipt, no move; token tails, ISO dates; a dead "Request access" card for the owner | Separate "Invites" page; links "2 joined · expires in 5 days · by you" |
| UX-C-moderation-01 | Channel Hub | Report titles "harassment · message"; icon-only actions; the decision box detached from its card; nothing about what or who was reported | Segmented Open · Escalated · Closed; card with the reported person and text; labelled actions; follow-up actions on the person |
| UX-C-moderation-02 | Channel Hub | Restricted channels as dead-end cards | A sub-line on each channel row → channel settings |
| UX-C-moderation-03 | Channel Hub | Two access tools that contradict each other; the one that can approve is unreachable; rows show only the note; an empty grey row for an empty note | One "Requests" page: person, "wants to post in #announcements", note, Approve / Decline; People with access |
| UX-C-moderation-04 | Channel Hub | Report form and automatic review unreachable on phones | Report is a member action; Automatic review row |
| UX-C-recipe-01 | Channel Hub | Four forms open at once; slug, kind, posting mode | "Rooms & channels" list → channel settings page; + New channel with the slug derived |
| UX-C-recipe-02 | Channel Hub | Channel activity without the channel's name; on the A16 every metric reads "Unavailable" | "#start-here · Activity" compact stats |
| **UX-C-recipe-04** (owner pass) | Channel Hub | Opening Content and identity focuses Create room's empty name field and raises the keyboard over the page (A16, Another Lay; catalog `autoFocus`) | No keyboard until the owner taps a field; with the list → page model, focus only on a dedicated "New channel" page |
| UX-C-recipe-03 | Channel Hub (moderator) | Four "This control is not available in the current context." cards; a stale receipt | Only what the moderator can do |
| UX-C-design-01 | Channel Hub | "Reset design to variant default" beside Customize with equal weight | Reset inside the accent page |
| UX-S-members-01 | Showcase | One Report sheet, three looks across recipes | One Verse-styled report flow |
| UX-S-design-01 | Showcase | Unbound: no look control at all; bound: Studio last | Studio first, or the honest "isn't set up yet" row; Wall cover; Search card image |
| UX-S-recipe-01 | Showcase | Archive first and largest; one button; statement / works / series / materials / share search-only | "Your wall" with current values |
| UX-S-recipe-02 | Showcase | Hand-off toasts cover the wall header; return to the wall | Drop the toast; return to "Your wall" |
| UX-S-resources-01 | Showcase | "Resources" instead of "Studio materials" | Use the runtime's `materialsLabel` |

---

## 4. Cross-cutting patterns and the page system to adopt

The same 14 problems recur on every page. A plan should fix them **once, in shared components and tokens**, then apply the recipe vocabulary per page.

**The problems:**
1. **The desktop vocabulary survives inside phone pages.** The pages are recipe-neutral by construction; only paint and fonts change.
2. **Type is small, uppercase and inverted.** Page titles are 20 px while group headings are 28 px. Most text is 12 px; there are 9-px chips. Sentences are set in monospace (Reader). Text clips ("Ow…", "INTERPRETATI ON", "Reader Verse Desk · y…").
3. **Cards inside cards, and a note under every heading:** 20–23 notes on Diagnostics, 9–11 on Setup, four card descriptions on You & this Verse.
4. **System tokens reach the screen:** group keys, state tokens ("active", "ok", "caught up", "user_declined", "PATCHED"), "$", slugs, user ids, config key lists, MIME types, database errors, "declared command … manifest", "outlet".
5. **Pages are not pages.** Member detail opens inline above the list; resource detail opens far below it. Forms, packs and editors open inline, so pages grow to 2–3.7 screens and the tapped thing is often off-screen.
6. **Generic forms instead of decisions:** a select plus "Apply action", three filter selects, an import mode, a role id field.
7. **Touch targets fail inside content:**
   - 40-px selects and inputs;
   - 37/31-px add-on buttons;
   - 28-px "DETACH";
   - 18-px links and checkbox;
   - about 27-px dialog buttons;
   - 17-px disclosure summaries.
8. **Three feedback systems, none of them the owner's:** the terminal receipt, per-block outcome lines, and Main toasts (including "X is open." for navigation). Generic accept labels: "Yes, do it", "Confirm".
9. **Tiers see pages built for someone else:**
   - moderators get owner pages with dead cards and false states;
   - members get the operator library and a permission list;
   - visitors get nothing to do.
10. **No current values on rows.** Nothing says what a setting is now.
11. **Leaving the panel:** Report member, Customize design and every hand-off land on the Verse afterwards.
12. **Two or three visual systems in one flow:** the Report sheet in Main's blue-grey, the serif legacy sheet, the Reader editors, the mono panel.
13. **Recipe identity is absent inside the pages:** "Resources" in a Reader and a Showcase, "Content and identity" for a Channel Hub whose content is its channels, "chat" in recipes without chat.
14. **What is good and must stay:**
    - the honest four-way state system for numbers;
    - the attach consent dialog;
    - the Setup step hints;
    - People's structure;
    - Reports' decision journal and reconciliation;
    - the 44-px header and chevrons;
    - the Verse palette on every page;
    - the Reader and Showcase editors;
    - the Rora dropdown for selects (device).

**The page system to adopt** (rules for every page, all recipes; Impeccable "Operate" mode, iOS grouped lists, Material 3 lists):

| Rule | What it means on a page |
|---|---|
| Page stack | Index → page → detail/edit page, each with `<` and the edge swipe. Detail and forms are never inline in a list. The panel's own page stack (round 4) gets one more level. |
| Header | Keep the round-4 header: `<`, "Command Panel" centred, the lit `>_`. The page's title is the page's first large line. Search lives on the index only; list pages put their own search at the top of the page. |
| Lists | Flat grouped inset lists with separators; no boxes in boxes. A row = icon · label · **current value** or one supporting line · chevron. At least 56 px; 44 px minimum targets (48 dp on Android). |
| Type | One role scale per Verse in its own UI face: page title 22–24, section 15–16 semibold, body 15–16, secondary 13–14. Sentence case. Monospace only where the Verse's identity uses it for data, never for sentences, labels or chips. |
| Copy | No token, key, id, slug, MIME type, server sentence or "declared/manifest/outlet" on screen. Every state is a person's word; every count is a sentence ("1 report to review"). |
| Recipe vocabulary | Page names and nouns from the recipe: Reader "Your archive", "References", "Readership"; Channel Hub "Rooms & channels", "Invites", "Requests", "Activity"; Showcase "Your wall", "Studio materials", "Audience". The page set and data layer stay shared; the words, which numbers lead, and the shortcut list come from the recipe declaration. |
| Permission shaping | A page holds only what this person can do. A section with nothing for the tier is hidden. A read-only view says who can change it ("Only the owner can change this"). Never a disabled control without a reason. |
| Decisions | One row per action, each with its consequence. Confirmation sheets name the action on the button ("Time out Ada", "Leave", "Archive The Ink Archive"). Destructive rows go last, in muted red. Archive sits in a Danger zone at the end of the index. |
| Feedback | Nothing on cancel. A Rora toast with the animated check for the outcome of a user action (owner rule since B5). Errors in place under the control, with what to do. No receipt carried across pages. No "X is open." toasts for navigation. |
| Hand-offs | Editors opened from the panel return to the panel page they came from. |
| Forms on a phone | Save in the header or a sticky bar above the keyboard (`--mobile-keyboard-inset`). The dirty guard compares values with what was saved. Selects use Rora's dropdown. |
| Empty and first-use | One line and the one next step per recipe ("Publish your first work to start seeing readers here."). No walls of zeros. |

**Where the owner's existing rules already decide a question:**
- "Command Panel" stays centred in the header (round 4). ux-b's alternative of putting the page title in the header is therefore not proposed.
- "Exit Verse" stays the worded exception, last on the index (D12).
- Toasts only for user-action outcomes (B5).
- Errors in place.
- Black default avatar.
- Rora-styled pickers and sheets.

---

## 5. References from other platforms

Discord is the owner's anchor. Its server settings are a list of pages, each doing one job, with current values on the rows. Below is the mapping, adapted per recipe. Full citations, with URLs checked on the web this round, are in the drafts (ux-a §3, ux-b §6). References marked "product knowledge" there should be confirmed on a device before they are quoted.

| Discord page | What Discord does | Rora page (Reader / Channel Hub / Showcase) | Other references used |
|---|---|---|---|
| Overview | identity first: icon, banner, name | Verse Home's identity row; Design images | Behance and ArtStation cover editors (Showcase) |
| Server Insights | organised by question (growth, engagement, audience) | Readership / Activity / Audience | Substack and Ghost post analytics (Reader); Telegram channel stats (Channel Hub); Behance and ArtStation views/appreciations (Showcase); Slack one-page analytics |
| Roles | role list with counts → Display / Permissions / Members; permissions as switches with one-line explanations | Roles page | — |
| Members | one searchable list, role pills, filter by role, tap → profile | Members | Ghost member management; Material 3 lists |
| Member profile / actions | rows: Timeout (60 s … 1 week presets), Kick, Ban, last and in red | Member page | — |
| Invites | rows with inviter, uses, expiry, × to revoke; Pause invites | Invites (Channel Hub) | Telegram invite links with "N joined" |
| Member applications | approve/deny per person, on mobile | Requests (Channel Hub) | Telegram join requests |
| AutoMod | rules with on/off switches | "Automatic review" row | — |
| Reports and moderation inbox | the message, the author, the reason, actions (delete, time out, ban, resolve) | Reports | Substack "Reported" tab with Approve/Remove |
| Audit Log | sentences with actor and time, filters, expand for changes | Activity log | Telegram admin "recent actions" |
| Integrations | a list of connected apps; tap → what it can access | Connected services | — |
| Delete Server | bottom, red, separated | Danger zone: Archive | — |
| Leave Server (mobile menu) | red, named consequence | Leave this Verse | WhatsApp "Exit community" |
| Server preview (non-member) | banner, name, description, counts, one "Join" | About this Verse (visitor) | Telegram "Join Channel" |

iOS Settings and Material 3 supply the list, switch, grouped-section, search-with-breadcrumb and navigation-stack patterns that every page uses.

---

## 6. What the rework depends on (logic first)

These UI proposals cannot be built honestly until the logic behind them is fixed or answered (file 2 has the records):

- **Member Report** (UX-ALL-AUD-05) ← LG-ALL-AUD-03: the tier-blind interception of declared surfaces. For Showcase, also owner decision O1.
- **Receipts and feedback** (UX-ALL-RCPT-01, all toasts) ← LG-ALL-TERM-02, LG-ALL-RCPT-07, and the receipt rule for refusals (LG-R-recipe-02/03, LG-ALL-recipe-05, LG-ALL-res-04).
- **Recipe-shaped Insights and Home** ← LG-ALL-HOME-01 / INS-01: platform metrics `not_applicable` per recipe. Per-work view counts for "Top works" / "Most viewed" need a new metric (NEEDS-SERVER S22).
- **Health** ← a recipe-worded health summary (LG-ALL-DIAG-04), and **why production monitoring shows 287/287 missed check-ins** (S3).
- **Activity log** ← structured audit fields (actor, action, target) from the server; the moderator-actions scope (LG-ALL-LOG-01, S7).
- **Setup for moderators** ← LG-ALL-SETUP-01, LG-C-SET-02.
- **Roles page** ← custom role assignment accepted by the server (LG-ALL-members-07, BROKEN) and id-rename semantics (LG-ALL-members-04).
- **Members "Restricted" filter, Reports cards with the reported person and text** ← the server projects mute state, historical members for mods, and a safe target summary (LG-ALL-members-01, LG-C-mod-02, S20).
- **Requests page** ← one canonical access tool (owner decision O9) and its routing (LG-C-members-12).
- **Resources** ← paging or server search (LG-ALL-res-01), held uploads shown honestly (LG-ALL-res-04), visibility vs stored bytes (LG-ALL-res-05), and shelf refresh on attach/detach (LG-ALL-res-08).
- **Design rows per recipe** ← which slots each recipe draws (O12) and the position-only API (C6-S2-POS on the server's unpushed branch; LG-ALL-design-03).
- **Showcase pages** ← Moderation/Analytics hosts (O1), series/featured controls (O13), and "Add a material" (LG-S-res-12).

---

## 7. Open items: the phone and the owner

### 7.1 Device checks

**Done on the A16, read-only, preservation exact:**
- Member Report this Verse (MyArchive): BROKEN as described.
- The receipt carries over to People.
- BroadR Members › Roles: invisible checkboxes; draft cancelled, nothing saved.
- "View Verse info": raw error page, and Back exits the Verse.
- The window picker: Rora's dropdown.
- BroadR is Design Studio-bound.
- BroadR Verse Logs is empty.
- Production Diagnostics: 287/287 check-ins missed; probes 709 hours old.

**Done in the owner-side pass (account 28, read-only, preservation exact)**, see §9:
- Channel Hub and Showcase owner pages on real Verses;
- the Channel Hub report sheet stays above the keyboard on the device.

**Still open:**
- 130 % / 200 % system font size on Insights, Diagnostics, Verse Logs and Members (a phone setting, not changed without the owner's word).
- The Reader report sheet against the keyboard (in the render it ignores the inset).
- Moderator-tier pages on a real Verse (no moderator account on the phone).
- Every page on the iPhone (iMac track).

### 7.2 Owner decisions that shape the UI

These are listed with the logic ones in file 2 §6; IDs are shared.
- **O1** Showcase hosts (Moderation, Analytics).
- **O4** Members' "Your resources".
- **O5** Where "Comments: members only" lives.
- **O6** Archive in a Danger zone with Restore.
- **O12** Hero and background slots per recipe.
- **O13** Showcase series and featured in the panel.
- **O14** Diagnostics reduced to "Health" with "Technical details" behind one row.
- **O15** Insights and Analytics merged, with pages renamed per recipe ("Rooms & channels", "Your archive", "Your wall"…).
- **O17** No toasts for navigation hand-offs.
- **O18** Main components inside the panel. `VerseCommentsSetting` (`main/engagement/VerseOwnerControls.jsx`) is Main code, and Main is frozen (V14). Restyling it inside Verses needs a Verse-side control on the same API, or an owner Q.

---

## 8. Skill-use record and evidence

**Skills (design kit, read as text only; no launcher, installer, hook or `npx` run):**
- **Impeccable 4.6.0** (`08d5b470`).
  - Files: `SKILL.md`, `operate.md`, `mode-operate.md`, `critique.md`, `audit.md`, `audit.native.md`, `clarify.md`, `distill.md`, `quieter.md`, `layout.md`, `typeset.md`, `adapt.md`, `adapt.native.md`, `android.md`, `ios.md`, `harden.md`, `component-review.md`.
  - Every page is classified as **Operate** mode (a tool): familiarity first, standard controls, no costume of a terminal.
  - It shaped the page-stack rule, "never nest cards inside cards", the role type scale, named confirmation buttons, permission states that explain, empty states that teach, and 44/48 targets.
- **Vercel Web Interface Guidelines** (`434b7f91`, `command.md`): specific button labels; `Intl` dates; the destructive confirm; checkbox and label sharing one hit target; empty strings never rendering as broken UI.
- **Anthropic frontend-design:** its list of template tells (all caps labels, mono metadata, middle-dot meta strings) backs pattern 1. One middle-dot sub-line per list row is kept as the iOS/Material convention: a recorded exception.
- **UI UX Pro Max:** no clipping of chips and labels; truncation needs a full-value path.
- The per-record skill-use lines are in each draft (ux-a §6.1, ux-b §6).

**Evidence:**

| What | Where |
|---|---|
| Brief | `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\BRIEF.md` |
| Drafts | `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\drafts\` (`ux-a.md`, `ux-b.md`, `logic-a.md`, `logic-b.md`) |
| Fixture renders and measurements | `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\evidence\ux-a\` (174 files) and `…\evidence\ux-b\` (315 files) |
| A16 captures and measurement dumps | `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\cpinv\`: account 30, 93 PNG and 43 JSON (`broadr-owner-*`, `<verse>-*` member pages, `dev-*` device checks); the owner's account 28, 228 files (`o-*` owner pages, `dev-o-*` device checks) |
| Preservation | `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\pre-cpinv.json`, `post-cpinv.json`, `post-cpinv-2.json` (account 30, 1 draft, 0 actions, journal `8c5d3f23…` throughout) |
| Stage 1 study this re-checks | `C:\rw\verse-s2\docs\reports\verse-batch6\investigations\imac\command-panel-presentation.md` |

---

## 9. Owner-side pass on the A16 (account 28, 25 Oct)

The owner switched the phone to their own account, which owns most test Verses, so the owner pages could be seen with real data in every recipe. Read-only throughout; account 28's drafts, actions and journal were unchanged. Captures: `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\cpinv\o-*` and `dev-o-*`. The per-Verse table is in file 2 §10.

**What the owner sees, confirmed on the phone:**
- **Every Verse:**
  - Verse Home's uppercase metric wall with Channel metrics in Readers and Showcases;
  - Quick Access rows labelled with raw group keys ("Create room / owner", "Continue setup (5 remaining) / setup", "View Verse info / verse", "Report this archive / moderation");
  - "Comments: members only" at the bottom of Home;
  - Insights 4,500–5,200 px tall (7–8 screens);
  - Diagnostics' stalled monitoring (287/287 missed, about 710 hours since the last check);
  - Design Studio last on Design (every Verse checked is Studio-bound);
  - Archive Verse first on Content and identity.
- **Channel Hub (Another Lay, MY HANGOUT SPOT):**
  - Content and identity is one 2,700 px page of four forms (82 text lines, 27 targets under 44 px), and **it raises the keyboard as it opens**;
  - "+ Invite" prints "$ COMPLETED › Invite members · The requested control is ready." and stays put;
  - the owner sees a dead "Request access · This control is not available in the current context." card;
  - "Open access requests" lands at the top of that page;
  - Moderation is only the Reports page;
  - channel activity reads "Unavailable" for every metric;
  - "Open setup checklist" closes the panel and nothing appears;
  - the per-channel breakdown repeats every channel's slug for each of three metrics.
- **Showcase (caser, anShow, shower):**
  - no Moderation or Analytics;
  - Content and identity is Archive plus one "Add a new work";
  - "Add a material" from search closes the panel onto the wall's Materials page with no form;
  - the library mixes **work images** and **July community starter notes** ("Invite a co-host. Pin a welcome message", "moderators are here to help") with real materials;
  - anShow's library is empty and shower's lacks "The base", because held uploads are hidden (logic W-1);
  - "Continue setup (N remaining)" never equals the steps left.
- **Reader (MyArchive, MY LIBLARY):**
  - Moderation is the add-on block plus a form for reporting your own archive, with no queue;
  - MY LIBLARY has automatic review switched on, filing into that missing queue;
  - its library lists the Verse hero image as a deletable public file;
  - Setup still says "Choose topics" (an old stored label);
  - MyArchive's "Last time something happened" is 29 Jun although a member joined on 23 Oct.
- **Verse Logs, every Verse:** mostly system events ("Recipe drift detected…", "Starter seeded… (rpc)", "resource_created", "User 30 joined…"). That is the clearest example of the "meaningless metadata" the owner named.

**What this changes in the plan:**
- Two new P0 items: hide managed images from the library (and guard them on the server), and no keyboard on open.
- The Activity log needs the system events removed, not just reworded.
- Showcase's library needs its starter content and work images out before "Studio materials" can mean anything.
- With every checked Verse Studio-bound, the legacy "Customize design" path and the "unbound Showcase with no look control" case do not occur on these live Verses. They stay as fallbacks the plan should still handle.
