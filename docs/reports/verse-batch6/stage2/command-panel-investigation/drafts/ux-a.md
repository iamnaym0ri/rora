# ux-a draft — UI/UX of the pages inside the phone Command Panel (Home, audience pages, telemetry, Setup, add-ons, search, lifecycle)

Investigator: ux-a · 25 Oct 2026 · worktree `C:\rw\verse-s2` (`android/verse-b6-s2`, HEAD `23ca4254f`) · investigation only, no product edits.
Evidence folder: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\evidence\ux-a\` (every PNG named `<recipe>-<tier>-<page>.png`; `-full.png` is the same page grown to its full scroll length; one JSON ledger per recipe and tier holds the measurements quoted below).
Renders: Playwright, Chromium, 384×832, `isMobile`, `hasTouch`, DPR 2, port 4292, every non-local request aborted, synthetic data shaped as the server emits it (metric labels, audit summaries, service declarations and health labels copied from `backend-logic` source). Browser time zone is the laptop's (UTC−5), so times read "2:42 AM" for 07:42Z.

(Sections are written in the brief's §8 order. This file was written incrementally.)

## 1. Summary

**Scope covered:** 13 pages and 26 controls/blocks (§2), rendered for 3 recipes × 4 tiers = 12 combinations, plus new-Verse, failed-read, add-on pause, archive, leave, report and moderator-Setup flows: **156 screenshots, 18 JSON ledgers** in the evidence folder.

**Records:** **24 UI/UX records** and **20 logic records** this slice depends on (§3.10).
- UX by area: Verse Home 3 · audience pages 5 · Insights/Analytics/Diagnostics/pickers 5 · Verse Logs 1 · Setup 2 · add-ons 2 · search 1 · receipt and states 2 · lifecycle 3. By recipe tag: ALL 21, C 3 (UX-C-HOME-02, UX-C-ANA-02, UX-C-SVC-02), R 0, S 0 (recipe-specific defects for R and S sit inside ALL records, called out per recipe).
- LG by state: **BROKEN 5** (C-HOME-03, AUD-01, AUD-06, C-SET-02, RCPT-07) · **MISLEADING 2** (TEL-01, SET-01) · **UNREACHABLE 2** (S-AUD-02, C-SVC-03) · **NEEDS-SERVER 3** (AUD-03, AUD-04, S-TEL-02) · **WORKS 2** (LOGS-05 read path, SVC-02) · **SOURCE-WORKS 2** (DIAG-04, LIFE-08) · **HYP 1** (HOME-02) · **works as coded, wrong by design 3** (HOME-04, ANA-03, SRCH-06).

**Friendliness, mean of the 24 records (1–5):** clarity **2.0** · hierarchy **2.0** · copy **1.9** · touch **2.5** · feedback and states **2.7** · consistency with Main and the Verse's identity **2.0** — overall **≈ 2.2**. The best page is People for members (≈ 3.2); the worst are the receipt (1.0) and the member Report row (1.3).

**What is wrong, in one paragraph.** Every page in this slice is the desktop component, recipe-blind by design, in the Verse's colours: an archive, a community and a gallery get the same tiles, uppercase 12-px labels, cards inside cards and explanatory notes, with system tokens on screen (group keys "moderation"/"owner", "$ CANCELLED user_declined", "PATCHED", "caught up", slugs, user ids, a raw database error). Page titles are 20 px while search and Diagnostics headings are 28 px; telemetry pages carry 92–162 text runs under 14 px; Diagnostics has 28 of 33 targets under 44 px. Recipe-irrelevant metrics fill Reader and Showcase (channel join requests, pins, rooms). Several things are broken, not just noisy: a member's **Report this Verse** goes nowhere and says "The requested control is ready."; a declined confirmation leaves **"$ CANCELLED user_declined"** on every following page; Channel Hub's **moderation add-on cannot be reached on phones**; a moderator's **Setup says every step is "TO DO"** and binds a step to the wrong command (`audit:history`); Channel Hub's Home prints the content page's intro and a dead "Pinned" control; Archive names the Verse by its **slug**; Verse Logs summaries are **cut to "Ow…"**.

**What it should be.** Discord's model, adapted per recipe: an identity-first Home with a "Needs you" strip, three numbers with their change and authored recipe shortcuts; one recipe-shaped Insights page (Reader "Readership", Channel Hub "Activity" with busiest channels, Showcase "Audience"); Diagnostics reduced to a one-sentence "Health" verdict with three recipe signals; an "Activity log" written in sentences; Setup as "3 of 6" with tappable steps; add-ons as "Connected services" rows; member pages as a Verse header, "You here", and the two exits at the bottom; search results with breadcrumbs instead of chips; outcomes as Rora toasts, errors in place; flat grouped lists in the Verse's own type at 15–16 px body and 44-px targets.

**Priority (for the plan):** P0 — UX-ALL-AUD-05 (Report dead end), UX-ALL-RCPT-01 (receipt leakage), UX-C-SVC-02 (unreachable add-on), UX-ALL-SET-02 (false Setup for moderators). P1 — UX-ALL-HOME-01, UX-ALL-INS-01/ANA-01 (merge, recipe metrics), UX-ALL-LOGS-01, UX-ALL-DIAG-01, UX-ALL-AUD-01, UX-ALL-LIFE-02, UX-ALL-SRCH-01, UX-C-HOME-02. P2 — the rest.

## 2. Inventory

Tiers as the panel resolved them in the renders (`data-tier`): owner and moderator → `operator`; member → `member`; visitor → `visitor`. "R / C / S" = Reader (Ink Archive fixture, compiled `editorial_journal.reader`), Channel Hub (B6 Switchboard "Kiln Assembly", Foundry preset, manifest freshly compiled from `chat_community.channel_hub`), Showcase (Home Rail "Atelier North", `gallery_showcase.showcase_wall`). O = owner, Md = moderator, Mb = member, V = visitor. ● shown · – absent · ✕ shown but should not be (see record).

### 2.1 Which pages each tier reaches (index rows, RENDER `*-index.png`)

| Tier | Reader | Channel Hub | Showcase |
|---|---|---|---|
| Owner | Verse Home, Insights, Verse Logs, Resources, Content and identity, Analytics, Members, Moderation, Design, Setup, Diagnostics, Exit Verse (12 rows) | same 12 | Verse Home, Insights, Verse Logs, Resources, Content and identity, Members, Design, Setup, Diagnostics, Exit Verse (10; no Analytics, no Moderation: manifest `stats:false`, `moderation:false`) |
| Moderator | Verse Home, Resources, Content and identity, Analytics, Members, Moderation, Setup, Diagnostics, Exit (9) | same 9 | Verse Home, Resources, Content and identity, Members, Setup, Diagnostics, Exit (7) |
| Member | You & this Verse, Your resources, People, Exit (4) | same 4 | same 4 |
| Visitor | About this Verse, Exit (2) | same 2 | same 2 |

Source: sections `commands/commandPanelContract.js:34-42` (audience), compiled sections printed from the compiler for all three recipes (recorded in §6 tests run).

### 2.2 Controls in this slice, per page

| Page › control (phone copy) | R O/Md/Mb/V | C O/Md/Mb/V | S O/Md/Mb/V | Component |
|---|---|---|---|---|
| **Verse Home** › section heading "Verse Home" | ●/●/–/– | ●/●/–/– | ●/●/–/– | `commandPanelBlock.jsx:1008-1012` |
| › card "HOW YOUR VERSE IS DOING RIGHT NOW" + Refresh (icon, 44×44) | ●/●/–/– | ●/●/–/– | ●/●/–/– | `commandPanelInsightsSection.jsx:196-212` |
| › gauges: recipe entities (R Works, Topics · C Rooms, Channels, Messages · S Works, Series) + People here, Reports needing you, Join requests waiting, Last time something happened | ● (Join requests ✕) | ● | ● (Reports ✕, Join requests ✕) | `…InsightsSection.jsx:22-27, 163-171` |
| › "Quick Access" (first enabled row of up to 5 groups; subtitle = description or raw group key) | ● | ● | ● | `…InsightsSection.jsx:113-149` |
| › "Comments: members only" checkbox (owner only) | ●/–/–/– | ●/–/–/– | ●/–/–/– | `commandPanelBlock.jsx:1023`, `main/engagement/VerseOwnerControls.jsx:55-65` |
| › C only: note "Manage the content and identity of your Verse." + "Pinned" card "Pick a room first." | – | ✕/✕/–/– | – | `commandPanelBlock.jsx:468-471, 1069-1092`; `commandPanelOperationalSections.jsx:67-69` |
| **You & this Verse** (member) › "Your Verse profile" card (avatar, name, @handle, bio, MEMBERSHIP, ROLE, [ROLE TYPE], PROFILE, JOINED) | Mb | Mb | Mb | `commandPanelAudienceSections.jsx:126-168` |
| › "About this Verse" card (initial, name, recipe label, [description], RUN BY, ACCESS, PEOPLE) | Mb, V | Mb, V | Mb, V | `…AudienceSections.jsx:95-124` |
| › "Your access" card (role chip, "4 permissions available", capability list) | Mb | Mb | Mb | `…AudienceSections.jsx:170-205` |
| › "Membership controls": Report this Verse | Mb | Mb | – (no report row; Showcase declares no moderation) | `…AudienceSections.jsx:230-235, 267-287` |
| › Leave this Verse + retention note → confirm dialog | Mb | Mb | Mb | `…AudienceSections.jsx:237-260, 288-301` |
| **About this Verse** (visitor) › About card + "Your access / Visiting / Public Verse information" | V | V | V | `…AudienceSections.jsx:305-322` |
| **Your resources** (member) › search, type/visibility/status selects, storage note, LINK/TEXT/FILE, IMPORT STARTER PACK, info, rows with chips, detail pane | Mb | Mb | Mb | `commandPanelResourcesSection.jsx` (`mineOnly`, :296-304, :1011-1030) — operator view is ux-b's |
| **People** (member) › search, refresh, "N PEOPLE", rows with role chips | Mb | Mb | Mb | `commandPanelMembersSection.jsx` — operator view is ux-b's |
| **Insights** › "HISTORY WINDOW" select + Refresh · families "What's in this Verse", "People and activity", "Reports" · "Over time" · "RETAINED SINCE …" · bar series | O | O | O | `…InsightsSection.jsx:398-450, 218-335`; `commandPanelWindowPicker.jsx` |
| **Verse Logs** › "What you and your moderators have done", scope note, rows (tag · summary · time), empty, error + Retry | O | O | O | `…InsightsSection.jsx:337-396` |
| **Analytics** › window + Refresh · "Verse totals" + note · C only "Broken down by channel" + scope and retention notes · "RETAINED SINCE" · "The full history is under Insights." · Add-ons | O, Md | O, Md | – | `commandPanelTelemetrySections.jsx:49-176` |
| **Diagnostics** › hint · window + Refresh · verdict · Monitoring coverage · Automatic check-ins · Conditions monitored · Current checks · Recent check history · Commands you've run · 12+ disclosures | O, Md | O, Md | O, Md | `…TelemetrySections.jsx:183-220`; `commandPanelDiagnostics.jsx:705-751` |
| **Setup** › "Getting set up" + "Steps are checked off only after they are completed." · rows (DONE / TO DO / NOT CHECKED, title, hint, Open ›) · setup command row "Open setup checklist" · "Pins" · "Invites" | O, Md | O, Md | O, Md | `commandPanelOperationalSections.jsx:172-283` |
| **Add-ons** (in Analytics and Moderation) › "Add-ons" + outlet note · attached service "Label · state · owner-managed", summary, "Last result … (ok). Tap: posture" line, result grid, Pause/Resume/Detach + note · "Available to switch on" list, "Would read …", Attach | Analytics O/Md; Moderation O/Md | Analytics O/Md; **Moderation: not rendered on phones** | – | `commandPanelServices.jsx:114-414`; host `commandPanelBlock.jsx:1055`, `…TelemetrySections.jsx:173` |
| **Search results** (operators only) › "Results for "q"" · group labels · rows: source letter (G/R/M…), label, OWNER / MOD / DISABLED chips, description · empty "No terminal suggestions match "q"." · `@` namespace (C only) | O, Md | O, Md | O, Md | `commandPanelBlock.jsx:1008-1199` |
| **Lifecycle** › Leave this Verse (You & this Verse) | Mb | Mb | Mb | as above |
| › "Verse lifecycle" / "Archive Verse" (top of Content and identity, canonical owner only) → confirm | O | O | O | `…AudienceSections.jsx:327-368`; host `commandPanelBlock.jsx:1071-1073` |
| › Exit Verse (last index row; index is out of scope) | all | all | all | `commandPanelBlock.jsx:997-1000` |
| **Shared:** in-panel receipt "$ STATE reason CLEAR" above every page | all | all | all | `commandPanelBlock.jsx:1013-1019`; `commands/commandTerminalResult.jsx` |

Controls counted in this slice: **26 page controls / blocks** (rows above, excluding headings), on **13 pages** (Verse Home, You & this Verse, About this Verse, Your resources, People, Insights, Verse Logs, Analytics, Diagnostics, Setup, Add-ons, Search results, lifecycle), rendered in **3 recipes × 4 tiers = 12 combinations**.

## 3. Records

Scores are 1 (poor) – 5 (Main-level). Evidence tags per brief §6: **SOURCE** file:line · **RENDER** screenshot · **TEST** · **HYP**. Screenshot names below are files in `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\evidence\ux-a\`; source paths are under `C:\rw\verse-s2\rora-frontend\src\` unless they start with `backend-logic`. Measurements come from `page.evaluate` in the same run and are stored in `<recipe>-<tier>.json` beside the screenshots.

The LG IDs under "Depends on logic" are defined at the end of this section (§3.10) as short logic records in the brief's format; the logic investigators may renumber them.

### 3.1 Verse Home (operators)

#### UX-ALL-HOME-01 — Verse Home is a generic metric wall with an accidental shortcut list

- **Where:** Verse Home, R/C/S, owner and moderator. `blocks/features/commandPanelInsightsSection.jsx:154-216` (page), `:22-27` (the four platform keys), `:113-149` (Quick Access); host `blocks/features/commandPanelBlock.jsx:1020-1023`.
- **What the user sees (RENDER `reader-owner-verse-home-full.png`, `channel-owner-verse-home-full.png`, `showcase-owner-verse-home-full.png`, moderators `*-moderator-verse-home.png`):** the title "Verse Home"; a bordered card headed by a centred uppercase line "HOW YOUR VERSE IS DOING RIGHT NOW"; a lone Refresh icon (44×44) centred on its own row under it; six or seven tiles in two 153-px columns, number on top, label under it in 12-px uppercase letter-spaced type (JetBrains Mono in Reader, Archivo in Channel Hub, Inter in Showcase): R "14 WORKS · 4 TOPICS · 4 PEOPLE HERE · 1 REPORTS NEEDING YOU · 0 JOIN REQUESTS WAITING · Oct 25, 2026, 2:42 AM LAST TIME SOMETHING HAPPENED"; C "3 ROOMS · 8 CHANNELS · 126 MESSAGES · 12 PEOPLE HERE · 1 REPORTS NEEDING YOU · 1 JOIN REQUESTS WAITING · …"; S "9 WORKS · 3 SERIES · 4 PEOPLE HERE · 1 REPORTS NEEDING YOU · 0 JOIN REQUESTS WAITING · …". Then a second bordered card "Quick Access" with five bordered rows, each a title plus a 12-px subtitle; then (owner) "Comments: members only" with an 18×18 native checkbox in a pure-black pill. Length 1.51 / 1.74 / 1.38 screens (R/C/S owner); 11–15 text runs below 14 px per page.
- **The user's job:** see in one glance whether anything needs them, then go do the most common job.
- **Noise:**
  - "HOW YOUR VERSE IS DOING RIGHT NOW" repeats the page's purpose; the Refresh row costs ~72 px to do what opening the page already did.
  - "LAST TIME SOMETHING HAPPENED" with a full date and time ("Oct 25, 2026, 2:42 AM") wrapping to three lines; a relative "2 h ago" is what a person reads.
  - "JOIN REQUESTS WAITING" on Reader and Showcase: the metric counts `verse_channel_access_requests` (channel access; `backend-logic/verseArch/operationalTelemetry/operationalMetricSources.js:31-32, 278-283`), which neither recipe has. "REPORTS NEEDING YOU" on Showcase, whose manifest declares `moderation:false` and gives the owner no Moderation page to act on it.
  - Quick Access subtitles fall back to raw group keys when a command has no description (`…InsightsSection.jsx:144`, `command.description || command.group`): R owner "Report this archive / moderation", "Customize design / design"; C owner "Create room / owner"; C moderator "Open access requests / owner" (a moderator reading "owner"); S "View Verse info / verse".
  - Quick Access is "the first enabled command of each of up to five groups, in provider order" (`:114-125`), so its content is an accident of provider order: a Reader owner's home offers "Report this archive" (reporting your own archive) and "Customize design" (the legacy sheet, while Design Studio is the real editor).
  - Subtitle copy written for engineers: "Manage shared Verse materials: links, text notes, and files (private signed-access or public)."
- **Components:** keep the counts that belong to the recipe (R Works/Topics, C Channels/Messages/People, S Works/Series) · merge "Reports needing you" and "Join requests waiting" into one "Needs you" list that appears only when a count is above zero, and only in recipes that have a page to act on it · drop the "HOW YOUR VERSE…" line and the Refresh row (refresh on open; pull to refresh) · drop Quick Access as built; replace it with three or four authored, recipe-specific shortcuts · move "Comments: members only" to a settings page (UX-ALL-HOME-03).
- **Friendliness:** clarity 2 (numbers without context or change) · hierarchy 2 (title 20 px, labels 12 px uppercase, every tile the same weight) · copy 2 (group keys, engineer copy) · touch 3 (rows are large; the checkbox is 18×18) · states 3 (loading / failed / not switched on are distinct and honest, `blocks/features/commandPanelTelemetry.jsx:191-244`) · consistency 2 (a desktop dashboard card inside a Verse page).
- **Reference:** Discord's server settings open on **Overview**, which is the server's identity (name, icon, banner) and a few settings, not numbers (https://computerhope.com/issues/ch002193.htm); numbers live in **Server Insights** (Growth and Activation, Engagement, Audience) behind their own permission (https://support.discord.com/hc/en-us/articles/360032807371). Substack's dashboard Home shows three headline numbers (subscribers, views, open rate) each with a 30-day change (https://on.substack.com/p/dashboard). Telegram's channel statistics open on followers, views, shares and notification share for the last seven days (https://core.telegram.org/api/stats). Borrow: identity first, at most three numbers with their change, a "needs you" strip, no raw timestamps.
- **Proposal (phone):** keep the name; rebuild the page as the Verse's front desk.
  1. Identity row: the Verse's mark and official name in its own display font, one line "Reader · Ink Archive · Invite only" (C "Channel Hub · Switchboard · Invite only", S "Showcase · Home Rail · Public"), chevron to Content and identity.
  2. "Needs you" (only when non-empty): 56-px rows with a count and chevron — "1 report to review" (R, C → Moderation), "1 request to join a channel" (C → access requests), "Setup · 3 of 6 done" (→ Setup). Empty: one quiet line, "Nothing needs you right now."
  3. "This week": at most three recipe numbers with the change against the previous week — R "14 works · 4 topics · 4 readers"; C "126 messages · 12 people · 8 channels"; S "9 works · 3 series · 4 people" — and "Last active 2 h ago" as one line.
  4. Shortcuts: three or four authored rows per recipe, icon + label, 56 px — R Publish a work · Add a reference · Share the archive; C Create a channel · Invite people · Moderation queue; S Add a work · Feature a work · Share the wall.
  No card in a card, no uppercase labels; numbers in the Verse's own type.
- **Depends on logic:** LG-ALL-TEL-01, LG-ALL-HOME-02, LG-ALL-HOME-04.

#### UX-C-HOME-02 — Channel Hub's Home shows a content-editor note and a dead "Pinned" control

- **Where:** Verse Home, Channel Hub, owner and moderator. The current Channel Hub manifest declares `pinned[overview]` and `audit[diagnostics]` (compiler output, §6); `commandPanelBlock.jsx:468-471` renders a section's declared controls on any non-recipe section, and `blocks/features/commandPanelOperationalSections.jsx:67-69` prints the recipe page's intro unconditionally on phones.
- **What the user sees (RENDER `channel-owner-verse-home-full.png`, `channel-moderator-verse-home.png`):** under "Comments: members only": "Manage the content and identity of your Verse." then a card "Pinned" whose only content is "Pick a room first."
- **The user's job:** as UX-ALL-HOME-01.
- **Noise:** the sentence is the Content and identity page's intro; "Pick a room first." offers no way to pick a room here. The same intro is printed on every section that receives a declared control (Channel Hub Members, Moderation, Diagnostics: `access[members]`, `reporting[moderation]`, `audit[diagnostics]`) — cross-reference ux-b for Members and Moderation.
- **Components:** drop the intro outside the recipe page · move "Pinned" to Setup's Pins block or to the channel itself.
- **Friendliness:** clarity 1 · hierarchy 2 · copy 1 · touch 3 · states 1 (a dead end presented as content) · consistency 2.
- **Reference:** Discord keeps pins on the channel (the pin icon in the channel header), not in server settings. *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** remove both from Home; if Channel Hub keeps a pinned-welcome control in the panel, it lives in Setup ("Pin a welcome · Done") and opens the channel's pins.
- **Depends on logic:** LG-C-HOME-03.

#### UX-ALL-HOME-03 — "Comments: members only" is a Main control dropped into the Verse with a native checkbox

- **Where:** Verse Home, R/C/S, owner only. `commandPanelBlock.jsx:1023`; `main/engagement/VerseOwnerControls.jsx:55-65` (class `main-verse-settings-control`, `<input type="checkbox">`).
- **What the user sees (RENDER `reader-owner-verse-home-full.png` bottom, same in C and S):** a pure-black rounded pill on the Verse's floor (Ink Archive brown, Foundry grey, Showcase navy) reading "Comments: members only" with an 18×18 checkbox; nothing says which comments; success is a toast "Saved" (`VerseOwnerControls.jsx:41`), failure a toast "Could not confirm the update. Your text is kept." (`:46`).
- **The user's job:** decide who may comment on this Verse's posts in Rora.
- **Noise:** the label does not say where these comments are (Main's comments on Verse posts); "Your text is kept" is wrong for a toggle.
- **Components:** move to a settings page (Content and identity, or a "Visibility and comments" group) · replace the checkbox with a switch row and a supporting line.
- **Friendliness:** clarity 2 · hierarchy 2 · copy 2 · touch 1 (18×18) · states 3 · consistency 1 (Main's black styling inside a Verse; D2/D5).
- **Reference:** Material 3 and iOS Settings use a switch row with a title and a supporting line; Discord keeps per-channel posting rules with the channel. *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** a 56-px switch row "Only members can comment" with "Applies to this Verse's posts in Rora's feeds."; the error stays in place under the row ("Couldn't save. Try again.").
- **Depends on logic:** none (Main's write path; SOURCE-WORKS).

### 3.2 Audience pages (member and visitor)

#### UX-ALL-AUD-01 — "You & this Verse" is four stacked cards of tautologies and repeated facts

- **Where:** You & this Verse, R/C/S, member. `blocks/features/commandPanelAudienceSections.jsx:126-168` (Your Verse profile), `:95-124` (About this Verse), `:170-205` (Your access), `:267-304` (Membership controls).
- **What the user sees (RENDER `reader-member-you-and-this-verse-full.png`, `channel-member-you-and-this-verse-full.png`, `showcase-member-you-and-this-verse-full.png`; device equivalent in the brief, `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\r4-panel-section.png`):** four bordered cards, each opening with an icon tile, a title and a 12-px description sentence: "Your Verse profile / The identity attached to your membership in this space." → avatar (an outlined person icon when there is no picture), display name at 28 px, @handle, bio, then a definition list in 12-px uppercase letter-spaced labels "MEMBERSHIP Active · ROLE Member · PROFILE This Verse only · JOINED Oct 23, 2026"; "About this Verse / The shared space, its owner and who can find it." → a circle with the Verse's initial, the name at 28 px, the recipe label ("Reader", "Room Network", "Showcase Wall"), "RUN BY · ACCESS · PEOPLE"; "Your access / What your current Verse role allows you to do." → a "Member" chip, "4 permissions available", four bordered rows with a check icon ("See the member roster", "Read Verse resources", "Post in Verse chat", "Report content"); "Membership controls / Report a concern or manage your place in this Verse." → "Report this Verse / Flag this shared space for review." + a full-width "Report this Verse" button, "Leave this Verse / Deactivate your membership and return to your Verse list." + a full-width "Leave this Verse" button, then "Leaving deactivates this membership. Rejoin within 30 days to restore the subaccount before its retained data is removed." Length 1.98 / 2.01 / 1.81 screens; 149 / 156 / 136 words; 22–24 text runs below 14 px; in Reader 18 of them are JetBrains Mono. The two action buttons are 288×40 (under 44).
- **The user's job:** check who they are here and what this place is; occasionally report it or leave.
- **Noise:**
  - "MEMBERSHIP Active" is always "Active" (hard-coded, `:159`) — a member page is only reachable with an active membership; "PROFILE This Verse only" is hard-coded too (`:162`) and tells the member nothing they can act on.
  - The role appears twice ("ROLE Member" and the "Member" chip in Your access).
  - Four card descriptions that restate their titles ("The identity attached to your membership in this space.", "The shared space, its owner and who can find it.", "What your current Verse role allows you to do.", "Report a concern or manage your place in this Verse.").
  - The capability list is the platform's permission vocabulary, the same in every recipe (`CAPABILITY_DESCRIPTORS`, `commands/verseAuthority.js:90-300`): "Post in Verse chat" in a Reader archive and a Showcase wall, which have no chat; "Read Verse resources"; "4 permissions available".
  - "Report this Verse" said three times (row title, row description, button); "Leave this Verse" twice plus the note.
  - "subaccount", "retained data", "deactivates this membership" — system words; the confirm dialog repeats the same paragraph.
  - The Verse's description is missing for Reader and Showcase (renders show none; the device screenshot of MyArchive shows none): the card reads `verse.description` / `builder_config.description` / `recipe.summary` (`:60-66`) while Reader edits its archive description and Showcase its wall statement elsewhere — the iMac study's L-15, still open.
- **Components:** keep identity (avatar, name, handle, bio), the Verse's name, owner and people count, Report and Leave · merge "Your Verse profile" + "Your access" into one profile block ("Member since Oct 23, 2026") with an Edit profile action where the recipe has one (Reader does: its runtime grants members `canEditOwnProfile`, `tests/visual/reader-stabilization.fixture.ts:357`; Showcase and Channel Hub: check) · drop "MEMBERSHIP Active", "PROFILE This Verse only", the permission list and every card description · move Report and Leave to the bottom as two plain rows, Leave in a muted danger colour.
- **Friendliness:** clarity 2 · hierarchy 2 (three 28-px names compete; actions buried at 1.9 screens) · copy 2 · touch 2 (40-px buttons) · states 3 (leave pending "Leaving…", error in place) · consistency 2 (desktop "account settings" cards; the device shows the same monospace labels the owner called meaningless metadata).
- **Reference:** WhatsApp's Community info screen is the Verse's identity (picture, name, description, member count) followed by plain rows, ending in "Exit community" and "Report" (https://www.guidingtech.com/delete-deactivate-or-exit-whatsapp-community, https://www.whatsapp.com/communities/learning/staying-safe?lang=de); Discord's mobile server menu ends in "Leave Server" (long-press the server › More Options › Leave Server, confirmed by a second "Leave Server" tap; https://www.gmapswidget.com/how-to-leave-a-discord-server-desktop-mobile/, https://www.androidpolice.com/how-to-delete-a-discord-server/); the rows above it (Edit Server Profile, Notifications, Privacy) are product knowledge. Borrow: identity header, a short list of rows, the exits at the bottom.
- **Proposal (phone):**
  1. Verse header: the Verse's cover or mark, its official name in its display font, the description/statement in one or two lines (R the archive description, C the hub description, S the wall statement), then "Run by E. Marchetti · 4 people · Invite only".
  2. "You here": avatar, name, @handle, "Member since Oct 23, 2026"; one row "Edit your profile" where the recipe has a member profile (R yes) — or nothing.
  3. Rows, recipe-shaped: R "Saved works", "Your references" (→ Your resources); C "Notifications" (if present), "Your files"; S "Your saved works" if present.
  4. Bottom: "Report this Verse" (flag icon) and "Leave this Verse" (muted red), 56-px rows, no explanation paragraphs; the consequence goes in the confirmation.
- **Depends on logic:** LG-ALL-AUD-01 (description source), LG-S-AUD-02 (Showcase members cannot report), LG-ALL-RCPT-01 (receipt leakage, below).

#### UX-ALL-AUD-02 — The visitor's "About this Verse" offers nothing to do

- **Where:** About this Verse, R/C/S, visitor. `commandPanelAudienceSections.jsx:95-124, 305-322`.
- **What the user sees (RENDER `reader-visitor-about-this-verse.png`, `channel-visitor-about-this-verse.png`, `showcase-visitor-about-this-verse.png`):** the page title "About this Verse" and directly under it a card also titled "About this Verse" with "The shared space, its owner and who can find it."; the Verse's initial in a circle, its name, the recipe label; "RUN BY · ACCESS · PEOPLE"; a second card "Your access / What is available while you visit this Verse." with a people icon, "Visiting" at 28 px and "Public Verse information". 43–52 words, one screen, no interactive element in the content (0 targets).
- **The user's job:** understand where they are and decide to join, follow, share or leave.
- **Noise:** the duplicated title; "Your access / Visiting / Public Verse information" (a status, not information); "ACCESS Invite Only" shown to someone already inside, with no way to ask for an invite.
- **Components:** keep name, owner, people count, description · drop the duplicate title and the Visiting card · add the one action a visitor can take (Join / Request to join / Share) where the platform supports it, and Report.
- **Friendliness:** clarity 3 · hierarchy 2 · copy 2 · touch n/a (nothing to touch) · states 3 · consistency 2.
- **Reference:** Discord's server preview for a non-member shows the server's banner, name, description, member and online counts, and a single "Join" button. Telegram channel info for a non-subscriber leads with "Join Channel". *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** the same Verse header as UX-ALL-AUD-01, then one primary action (R "Join to save works and discuss", C "Join to post", S "Follow this wall" — only if a join path exists; otherwise "Share this Verse"), then "Report this Verse".
- **Depends on logic:** LG-ALL-AUD-03 (what join path a visitor has inside a Verse — NEEDS-SERVER).

#### UX-ALL-AUD-03 — "Your resources" is the operator's library wearing a member's title

- **Where:** Your resources, R/C/S, member. `commandPanelBlock.jsx:1061-1068` (`mineOnly`); `blocks/features/commandPanelResourcesSection.jsx:296-304` (filter to the member's own rows), `:1011-1030` (create bar and Import starter pack on `canCreate`). Operator Resources is ux-b's.
- **What the user sees (RENDER `reader-member-your-resources-full.png`; C and S identical in structure):** a search field; three full-width native selects ("All types", "All visibility", "Active") each 348×40; "Sizes, dates and placements come from the files themselves." in 12-px mono; four uppercase buttons "LINK", "TEXT", "FILE", "IMPORT STARTER PACK" plus an info icon; the member's one row ("My reading notes · example.com · LINK MEMBERS ACTIVE · Oct 24, 2026"); then a 230-px empty pane "Pick something to see its details and what you can do with it." Five of 11 targets are under 44 px (the selects and search 38–40 px tall).
- **The user's job:** find or add the things they shared with this Verse.
- **Noise:** three filters for a list that holds what one person added (usually 0–5 items); the "Owner only" visibility option offered to a member; "Sizes, dates and placements come from the files themselves."; a starter-pack importer (a Verse-building tool) offered to a member; chips "LINK · MEMBERS · ACTIVE" in uppercase; a desktop master-detail empty pane.
- **Components:** keep the list and an Add button · drop the filters until the list is long (show search after ~10 items), the storage sentence, Import starter pack (HYP that members may use it; NEEDS-SERVER LG-ALL-AUD-04) and the empty detail pane (open details as their own page).
- **Friendliness:** clarity 2 · hierarchy 2 · copy 2 · touch 2 · states 3 (loading/empty/error present in source) · consistency 2.
- **Reference:** Discord's per-member surfaces (your server profile) carry no file library; Patreon and Substack show a member's own items as a simple list. Reader's own "Reference Shelf" language is the right noun for Reader. *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** title per recipe — R "Your references", C "Your files and links", S "Your materials"; a list of the member's items (icon by type, title, host or file size, date); a single "Add" button opening a sheet with Link / Note / File; tap a row → its own page with Open, Edit, Remove.
- **Depends on logic:** LG-ALL-AUD-04.

#### UX-ALL-AUD-04 — "People" for members is close to right; metadata and targets need trimming

- **Where:** People, R/C/S, member. `blocks/features/commandPanelMembersSection.jsx` (member view of the operator directory; full section is ux-b's).
- **What the user sees (RENDER `reader-member-people.png`):** a search field (294×40) and a Refresh icon; "4 PEOPLE" in uppercase mono; rows "E. Marchetti @owner_one OWNER", "Ada Moderator @ada MOD", "Lena @lena", "Reader Guest · you @reader_guest". One screen, 29 words. Above it, on this run, the leaked receipt "$ CANCELLED user_declined CLEAR / No change made." (UX-ALL-RCPT-01).
- **The user's job:** find someone and open their profile.
- **Noise:** "MOD" (abbreviation) and "OWNER" as boxed uppercase chips; @handles in monospace; a manual Refresh.
- **Components:** keep search, rows, "you" marker · change chips to plain words in the row's secondary line ("Owner", "Moderator") · drop the Refresh button (pull to refresh).
- **Friendliness:** clarity 4 · hierarchy 3 · copy 3 · touch 3 (rows ≥ 56 px; search 40 px) · states 3 · consistency 3.
- **Reference:** Discord's member list groups people under role headers ("Owner — 1", "Moderators — 1", "Members — 2") with avatars and no chips; WhatsApp's community member list marks "Community admin" as a quiet secondary label. *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** sections "Run by", "Moderators", "Members" with counts; rows with avatar (black default), name, @handle in the body font; tap opens the person's Verse profile.
- **Depends on logic:** none in this slice (ux-b owns member actions).

#### UX-ALL-AUD-05 — A member's "Report this Verse" goes nowhere and says "The requested control is ready."

- **Where:** You & this Verse › Membership controls › Report this Verse, R and C (Showcase shows no Report row at all), member. `commandPanelAudienceSections.jsx:230-235, 276-287` → `commandPanelBlock.jsx:703-710`: the report command has a declared surface in the **Moderation** section (`reporting[moderation]`), so the panel navigates there and settles "completed"; a member has no Moderation section, so `effectiveActiveSection` falls back to the first page (`:388-393`).
- **What the user sees (RENDER `reader-member-report-this-verse-tap.png`; TEST ledger `extras-reader-member-report.json`: no dialog opened, section still `overview`):** the page jumps back to the top and shows "$ COMPLETED CLEAR / The requested control is ready." No report form appears.
- **The user's job:** report this Verse.
- **Noise:** a success receipt for something that did not happen.
- **Components:** the Report row must open the report form (in place, as a sheet) for members.
- **Friendliness:** clarity 1 · hierarchy 2 · copy 1 · touch 2 · states 1 (MISLEADING receipt) · consistency 1.
- **Reference:** Discord's "Report Server" and WhatsApp's "Report community" open the report flow directly from the info screen. *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** Report opens a Rora bottom sheet with the reason list and an optional note, "Send report" → toast "Report sent"; the sheet takes the Verse's colours.
- **Depends on logic:** LG-ALL-AUD-06 (the iMac study's L-2, still open).

### 3.3 Insights, Analytics, Diagnostics, window pickers

#### UX-ALL-INS-01 — Insights is every platform gauge in uppercase tiles, recipe-blind, then charts that scroll sideways

- **Where:** Insights, R/C/S, owner only (`verse.settings.manage`). `blocks/features/commandPanelInsightsSection.jsx:398-450` (page), `:91-111` (tile), `:218-335` (history), `:32-37` (family names); window picker `blocks/features/commandPanelWindowPicker.jsx:11-27`.
- **What the user sees (RENDER `reader-owner-insights-full.png`, `channel-owner-insights-full.png`, `showcase-owner-insights-full.png`; new Verse `reader-owner-insights-new-full.png`):** "HISTORY WINDOW" (12-px uppercase) beside a 204×44 native select "Last 7 days"; a Refresh icon alone on the next row; three bordered families of tiles — "What's in this Verse" (R Works 14, Topics 4), "People and activity" (People here, Posts, Likes on posts, Rooms open, Last time something happened, Pinned items, Requests to join a channel, Join requests waiting), "Reports" (Reports waiting, Reports being looked at, Reports passed up, Reports dealt with, Reports needing you); then "Over time", "RETAINED SINCE 10/10/2026, 7:00:00 PM", a family "Recorded activity" holding a series also titled "Recorded activity" ("Actions per hour, counted in UTC") and a second "Recorded activity" ("People active in each UTC hour; hours do not add up"), then "What's in this Verse" again with "Works / Value recorded at each check" (a near-flat bar row 13, 13, 13 … 14). Each bar chart shows 5 of 12 bars; the rest scroll sideways (15 elements measured beyond the right edge); the bucket labels are cut to "10/24/…" (20 clipped labels). 2.71 screens, 264 words, 92 text runs under 14 px (56 of them JetBrains Mono in Reader). A brand-new Verse sees 15 zero tiles and "Nothing to show over time yet" set at 28 px.
- **The user's job:** understand whether the Verse is growing and what people do in it.
- **Noise:**
  - Channel-only metrics in Reader and Showcase, all 0: "ROOMS OPEN", "PINNED ITEMS", "REQUESTS TO JOIN A CHANNEL", "JOIN REQUESTS WAITING"; and Reader's "POSTS 14" duplicating "WORKS 14" (Reader works are stored as posts). In Channel Hub "POSTS 0" and "LIKES ON POSTS 0" (no posts in a Channel Hub). Source: the server always returns the full platform list (`backend-logic/verseArch/operationalTelemetry/operationalMetricSources.js:19-33, 223-283`); the client renders every row (`…InsightsSection.jsx:407-443`).
  - "REPORTS NEEDING YOU" is the sum of the three tiles before it (waiting + being looked at + passed up; `operationalMetricSources.js:14-18`), shown as a fifth equal tile. In Showcase there is no Moderation page to act on any of the five.
  - The window picker changes only "Over time"; the 15 tiles above are current gauges and do not move when "Last 30 days" is chosen — the page never says so (Analytics does, in jargon; UX-ALL-ANA-01).
  - "RETAINED SINCE 10/10/2026, 7:00:00 PM" (seconds, raw `toLocaleString`, `commandPanelTelemetry.jsx:262-267`); "counted in UTC"; "hours do not add up"; a chart of a gauge that barely changes.
  - Duplicate headings ("Recorded activity" ×3, "What's in this Verse" ×2).
- **Components:** keep 3–4 recipe numbers with a week-on-week change, and one activity chart · merge the Reports family into a single "1 report to review" line linking to Moderation (R, C only) · drop the Channel metrics outside Channel Hub, "Posts"/"Likes on posts" where they duplicate or do not apply, the gauge history charts, "RETAINED SINCE" · move the window choice next to the one chart it changes.
- **Friendliness:** clarity 2 · hierarchy 2 (every tile equal; 12-px uppercase labels) · copy 2 · touch 3 (picker 44 px; sideways scroll inside a vertical page) · states 4 (pending / not here / failed are distinct and honest) · consistency 2 (a desktop analytics console; no recipe voice).
- **Reference:** Discord Server Insights is organised by question — Growth and Activation, Engagement ("how many people are talking, which channels are most used"), Audience — and compares against a benchmark (https://support.discord.com/hc/en-us/articles/360032807371, https://discord.com/community/understanding-server-insights). Telegram's channel stats open on followers, views per post, shares and "top hours" graphs (https://core.telegram.org/api/stats). For Reader, Substack/Ghost lead with subscribers, views and opens per post (https://on.substack.com/p/dashboard, https://ghost.org/help/post-analytics.md); for Showcase, Behance and ArtStation lead with views, appreciations/likes and follows, filterable by week / month / 3 months, with a per-project breakdown (https://help.behance.net/hc/en-us/articles/23707595489051-Guide-Advanced-Analytics, https://www.artstation.com/school/hub).
- **Proposal (phone), recipe-shaped:**
  - **Reader — "Readership":** segmented "7 days · 30 days · 90 days"; three numbers with change (Works published, Readers here, Discussions); one bar chart "Activity by day" with day labels ("Mon", "Tue"); "Top works" list (title, topic) when the server supplies per-work counts (NEEDS-SERVER).
  - **Channel Hub — "Activity":** People active, Messages, New members with change; "Busiest channels" list (channel name, message count) — the channel breakdown already exists (UX-C-ANA-02); "Busiest hours" strip.
  - **Showcase — "Audience":** Works, Series, People with change; "Most viewed works" grid when per-work views exist (NEEDS-SERVER: no view metric is recorded today; LG-S-TEL-02).
  - No uppercase labels; local day labels, not UTC hours; charts fit the width (7 or 30 bars, no sideways scroll).
- **Depends on logic:** LG-ALL-TEL-01, LG-S-TEL-02.

#### UX-ALL-ANA-01 — Analytics repeats Insights with more jargon and the add-on block

- **Where:** Analytics, R and C (Showcase has none: `stats:false`), owner and moderator. `blocks/features/commandPanelTelemetrySections.jsx:49-176`.
- **What the user sees (RENDER `reader-owner-analytics-full.png`, `channel-owner-analytics-full.png`, moderators `*-moderator-analytics*.png`):** the same window picker and Refresh; "Verse totals" with the note "Values below are current gauges. The history window scopes retained-history presence; it does not turn gauges into window totals."; the same 15 (R) / 16 (C) tiles as Insights, flattened into one grid; (C) "Broken down by channel" (UX-C-ANA-02); "RETAINED SINCE …"; "The full history is under Insights."; then "Add-ons" (UX-ALL-SVC-01). 2.79 (R) / 3.58 (C) screens, 233 / 301 words. A moderator has Analytics but not Insights, so "The full history is under Insights." points a moderator to a page they cannot open.
- **The user's job:** as UX-ALL-INS-01; for a moderator, see whether the community is active and whether reports are piling up.
- **Noise:** "current gauges", "scopes retained-history presence", "window totals", "The full history is under Insights.", "Breakdown history is retained 400 days, which is shorter than the Verse-wide row." (C); every tile from Insights again.
- **Components:** merge Insights and Analytics into one page (owner sees all of it; a moderator sees the same page without owner-only parts) · move the add-on block to its own page or row (UX-ALL-SVC-01) · drop the explanatory notes.
- **Friendliness:** clarity 1 · hierarchy 2 · copy 1 · touch 2 (Pause/Detach 37 px tall) · states 4 · consistency 2.
- **Reference:** Slack has one Analytics page with Overview / Channels / Members tabs and one date-range control (https://get.slack.help/hc/articles/218407447). Discord has one Insights page.
- **Proposal:** one index row "Insights" (owner and moderators with `analytics.view`) → the recipe-shaped page in UX-ALL-INS-01; Channel Hub adds a "Channels" tab (UX-C-ANA-02). Remove "Analytics" as a separate page.
- **Depends on logic:** LG-ALL-TEL-01, LG-ALL-ANA-03 (one page, capability-gated parts).

#### UX-C-ANA-02 — "Broken down by channel" is a grid of repeated slugs

- **Where:** Analytics, Channel Hub, owner and moderator. `commandPanelTelemetrySections.jsx:116-166`.
- **What the user sees (RENDER `channel-owner-analytics-full.png`):** "Broken down by channel", "Current gauges grouped by channel. Each recorded slice belongs to the Verse total above.", then ten tiles in two columns, each channel slug repeated once per metric ("start-here MESSAGES 4", "start-here PINNED ITEMS 1", "announcements MESSAGES 9", "announcements PINNED ITEMS 1", …), then "Breakdown history is retained 400 days, which is shorter than the Verse-wide row."
- **The user's job:** which channels are busy, which are dead.
- **Noise:** each channel named twice; lowercase slugs without "#"; a pin count per channel in a grid of equal tiles; two notes about slices and retention.
- **Components:** keep messages per channel · drop pins per channel (belongs to Setup or the channel) and both notes.
- **Friendliness:** clarity 2 · hierarchy 2 · copy 2 · touch 3 · states 3 · consistency 2 (Channel Hub's own channel rows exist and look nothing like this).
- **Reference:** Discord Server Insights "Engagement" lists the most-used channels as a ranked table (https://support.discord.com/hc/en-us/articles/360032807371).
- **Proposal:** "Busiest channels" — a ranked list in Channel Hub's own channel-row style ("# general · 71 messages", "# introductions · 22", …), a thin bar behind each count in the Verse accent, tap opens the channel's activity page (`ChannelActivityPage`, already present).
- **Depends on logic:** none beyond LG-ALL-TEL-01.

#### UX-ALL-DIAG-01 — Diagnostics is a monitoring console: five screens of probes, provenance and command counts

- **Where:** Diagnostics, R/C/S, owner and moderator. `commandPanelTelemetrySections.jsx:183-220`; `blocks/features/commandPanelDiagnostics.jsx:705-751` and the section components above it.
- **What the user sees (RENDER `reader-owner-diagnostics.png`, `reader-owner-diagnostics-full.png`, `channel-owner-diagnostics-full.png`, `showcase-owner-diagnostics-full.png`, disclosure `reader-owner-diagnostics-disclosure.png`; new Verse `reader-owner-diagnostics-new.png`):** "See what is working, what needs attention, and what has not been checked yet."; the window picker and Refresh; a verdict "Still learning this Verse / Trend checks need 14 days of history; 3 days are ready."; "Monitoring coverage — COMPLETE — 288 of 288 check-ins — Every expected monitoring check-in was recorded. — 2 servers reported — ▸ What this proves"; "Automatic check-ins — 2 WORKING — Checks the shared services your Verse depends on every 5 minutes." with three tiles (R "Publishing work — Not checked automatically — Checked only when someone uses this feature.", "Loading the archive — Working — The latest automatic check answered. — Checked 2 minutes ago — ▸ Probe details", "What references need — Working …"); "Conditions monitored — STILL LEARNING — Trend checks need 14 days of history; 3 days are ready." (the verdict's sentence again) — "▸ Checks still waiting"; "Current checks — 5 MEASUREMENTS" (Last thing saved successfully, Saves that failed, Things that loaded badly, Parts that weren't answering, Slowest hour for loading 842 ms — each with "▸ How this was measured"); "Recent check history — UP TO 12 HOURS PER CHECK — RETAINED SINCE 10/10/2026, 7:00:00 PM" with three collapsible series; "Commands you've run — LAST 3 RECORDED HOURS" with per-hour tiles "COMMANDS RUN 3 · COMPLETED 2 · FAILED 0 · CANCELLED 1". Measured: 4.64 (R, S) – 4.88 (C) screens, 315–351 words, 159–162 text runs under 14 px, 85 of them in `ui-monospace` (the provenance text), section titles at 28 px under a 20-px page title, and **28 of 33 targets under 44 px** (every disclosure summary is 17 px or 34 px tall). A new Verse sees the picker above "Not switched on here / This Verse isn't set up to record activity yet."
- **The user's job:** "Is my Verse working? If not, is it something I should do?"
- **Noise:** "Monitoring coverage", "288 of 288 check-ins", "2 servers reported", "Probe details" ("Database: available"), "What this proves" ("At least one server instance checked in during each slot."), "Trend checks", "Slowest hour for loading 842 ms", "Commands you've run" (a count of Command Panel executions — a developer metric), "UP TO 12 HOURS PER CHECK", "RETAINED SINCE …", the verdict sentence twice. The labels are honest and carefully worded (the naming pass, `commandPanelDiagnostics.jsx:169-180`) but the page answers an engineer's question, not the owner's.
- **Components:** keep the verdict and the three recipe signals (R Publishing work / Loading the archive / References; C Sending messages / Loading channels / Live chat; S Publishing work / Loading the gallery / Media), each as Working / Slow / Not answering / Not checked · drop coverage, probe provenance, current-check tiles, check history and command outcomes from the phone (or hide all of it behind one "Technical details" row) · drop the window picker (health is "now").
- **Friendliness:** clarity 2 · hierarchy 1 (28-px section titles above a 20-px page title; 12-px body) · copy 2 · touch 1 (28 / 33 targets under 44) · states 4 · consistency 1 (an ops console in a Verse).
- **Reference:** Discord has no per-server diagnostics; platform health lives on its official status page, which third parties mirror per component (https://statusgator.com/services/discord/web). iOS Settings › Battery and Android Settings › Storage are the pattern: one verdict sentence, a short list of contributors, details on tap.
- **Proposal (phone) — rename the row "Health":** a verdict card in the Verse's colours ("Everything is working" with a check; or "Publishing is failing — 2 saves failed today. Try again; if it keeps happening, it's on our side."); three rows with a coloured dot and the recipe's words ("Publishing works · Working", "Opening the archive · Working", "References · Working"), "Checked 2 min ago"; "Still learning — 3 of 14 days" only while it matters; one "Technical details" row at the bottom for the rest.
- **Depends on logic:** LG-ALL-DIAG-04 (a recipe-worded health summary from the server's health projection — the data exists; the summary contract does not).

#### UX-ALL-TEL-02 — The window picker and Refresh row are a desktop toolbar

- **Where:** Insights, Analytics, Diagnostics. `blocks/features/commandPanelWindowPicker.jsx:11-27`; phone CSS `verse-reader-phone.css:177`.
- **What the user sees (RENDER every `*-insights.png`, `*-analytics.png`, `*-diagnostics.png`; ledger `*-window-picker` boxes):** "HISTORY WINDOW" in 12-px uppercase letter-spaced type; a 204×44 native `<select>` showing "Last 7 days" in the Verse's mono face (Reader); the Refresh icon wraps to its own row. Options "Last 24 hours · Last 7 days · Last 30 days · Retained history". On a phone the select opens the system picker (NEEDS-DEVICE for its look on the A16).
- **The user's job:** pick the period the numbers cover.
- **Noise:** "HISTORY WINDOW", "Retained history"; a manual refresh.
- **Components:** replace with a segmented control "24 h · 7 d · 30 d · All" placed above the chart it changes; drop Refresh (refresh on open and on pull).
- **Friendliness:** clarity 2 · hierarchy 3 · copy 2 · touch 4 · states 3 · consistency 2.
- **Reference:** ArtStation filters stats by "week, month or last 3 months" with a single control (https://www.artstation.com/school/hub); Slack's date range sits top-right of the analytics page (https://get.slack.help/hc/articles/218407447); Material 3 segmented buttons.
- **Proposal:** segmented control, Verse accent for the selected segment, 44-px tall; the choice is remembered per Verse.
- **Depends on logic:** none.

### 3.4 Verse Logs

#### UX-ALL-LOGS-01 — Verse Logs rows are unreadable on a phone and carry server strings

- **Where:** Verse Logs, R/C/S, owner only. `blocks/features/commandPanelInsightsSection.jsx:337-396`; summaries written by the server (`backend-logic/verseArch/verseService.js:18954-18963` `buildConfigPatchSummary`, `:19506`; `backend-logic/roraArch/services/inboxService.js:1819, 1963`; `backend-logic/verseArch/lifecycle/verseLifecycleService.js:293, 324`).
- **What the user sees (RENDER `reader-owner-logs.png`, `channel-owner-logs.png`, `showcase-owner-logs.png`; empty `reader-owner-logs-new.png`):** "What you and your moderators have done", then "Recorded control audit entries for this Verse. Runtime errors, ordinary member activity, and events that were not written to this audit stream are not included." in 12-px mono; five single-line rows: an uppercase tag ("PATCHED", "JOINED", "CHANGED", "JOINED", "RESTORED" — the last word of the action key, `:380-382`), the summary cut to "Ow…" / "User …" / "O…", and a time with seconds ("10/24/2026, 1:12:00 PM") taking ~40% of the row. All five summaries are clipped (measured). Full summaries (from the server code paths): "Owner config patch — config:[tagline,description] + governance", "User 4417 joined verse via an accepted join request", "Owner set 2 custom roles", "User lena joined verse via invite", "Owner restored the Verse (broadr)".
- **The user's job:** find out who changed what and when.
- **Noise:** "PATCHED"/"CHANGED" tags; "config:[tagline,description] + governance"; a raw user id ("User 4417"); the slug in brackets; seconds in times; "audit stream". The heading says "you and your moderators", but moderators cannot open this page (it needs `verse.settings.manage`, `commandPanelContract.js:18`) and the log holds owner-side events only (iMac L-13, still open). On a read failure the server's raw reason is printed (`:371` shows `audit.reason`, which the server fills with "Owner audit read failed: <database message>", `backend-logic/verseArch/controlPlane/ownerAuditService.js:233-236`).
- **Components:** keep actor, action, time · drop the tag, the scope note, seconds · move the detail (before/after) to a tap-through page.
- **Friendliness:** clarity 1 (the summaries cannot be read) · hierarchy 2 · copy 1 · touch 3 (rows are not tappable at all) · states 3 (empty "Nothing yet. Actions you take in this panel are recorded here." is fine; error leaks the raw reason) · consistency 2.
- **Reference:** Discord's Audit Log shows each entry as the actor's avatar and a sentence ("Ada banned Lena"), a relative time, filters by member and action, and expands an entry to show what changed; it keeps 90 days and is available on mobile under Server Settings (https://peakbot.pro/blog/how-to-check-discord-audit-log-who-banned-deleted, https://support.discord.com/hc/fr/community/posts/360029625092-Audit-logs-on-mobile).
- **Proposal (phone) — "Activity log":** grouped by day ("Today", "Yesterday", "Oct 22"); rows with the actor's avatar and a sentence written for people — "You changed the archive description", "Lena joined through an invite", "Someone joined after you accepted their request", "You restored the Verse" — and a relative time; two lines, never clipped; tap opens "Before / After". The server writes a structured event and the client composes the sentence (LG-ALL-LOGS-05). Moderator actions appear when the log carries them; until then the heading is "Changes to this Verse".
- **Depends on logic:** LG-ALL-LOGS-05.

### 3.5 Setup

#### UX-ALL-SET-01 — Setup is a checklist of state chips with a second checklist inside it, plus two blocks that do not apply

- **Where:** Setup, R/C/S, owner and moderator. `blocks/features/commandPanelOperationalSections.jsx:172-283`; steps from the manifest's `firstRunTasks` merged with the server's `setup_progress` (`:179-183`; server `backend-logic/verseArch/recipes/readerRuntimeService.js:411-420`, `showcaseRuntimeService.js:822-860`, Channel Hub `backend-logic/verseArch/verseService.js:21299-21311`).
- **What the user sees (RENDER `reader-owner-setup-full.png`, `channel-owner-setup-full.png`, `showcase-owner-setup-full.png`):** "Getting set up" and "Steps are checked off only after they are completed."; one bordered row per step with a boxed uppercase state on the left ("DONE", "TO DO", "NOT CHECKED"), the step's title and hint, and for To-do steps a 44×44 "›" button set on its own line under the text (the row grows by ~60 px); R six steps (three Done, two To do, "Share Reader" Not checked), C five (three Done), S seven (three Done, three To do, "Share the wall" Not checked). After the steps, a command row duplicating the page: R "Open setup checklist / Walk the first-run steps for your Reader archive.", C "Open setup checklist / Closes the panel and opens the checklist on the Verse.", S "Open setup checklist / Reveal the first-run steps for hanging your Showcase Wall.". Then "Pins / Where things are pinned in this Verse." (R, S "Nothing is pinned here yet."; C the two pin labels as plain, untappable text) and "Invites" (R, S "Invitations cannot be managed here, and the invite list is unavailable."; C "Invite members / Opens where this lives."). 1.84 / 1.59 / 1.91 screens.
- **The user's job:** finish making the Verse ready, one step at a time.
- **Noise:** "Steps are checked off only after they are completed."; boxed "DONE"/"TO DO" chips repeated on every row; "NOT CHECKED" (the server could not observe the step — the owner cannot tell whether to do it); "Share Reader" (the recipe's internal name, not the archive's); a second "Open setup checklist" that leaves the panel for the same list on the Verse; "Pins" in Reader and Showcase (pins are a Channel Hub object; Reader's equivalent is a featured work, already a step); "Invitations cannot be managed here, and the invite list is unavailable." (states a system limit, offers nothing; Reader and Showcase invite by sharing); "Opens where this lives."
- **Components:** keep the steps, the progress, each step's destination · merge the state into a check circle and collapse Done steps · drop the intro sentence, the duplicate checklist row, Pins and Invites in R and S · in C, fold "Pin a welcome" and "Create an invite link" into their step rows (they already are steps) and drop the separate blocks.
- **Friendliness:** clarity 3 (the steps themselves are well written: "Add a PDF, source link, text note, or file to the Reference Shelf.") · hierarchy 2 · copy 3 · touch 3 (44-px chevrons, but only the chevron is tappable) · states 2 ("Not checked") · consistency 2 (Reader and Showcase have their own on-Verse checklists in their own style; this one is a third look).
- **Reference:** Discord's Onboarding / Server Guide gives new members to-do items and gives the owner a guided setup with default channels and questions (https://support.discord.com/hc/en-us/articles/11074987197975); store builders and Discord's new-server card show "2 of 4" with a progress bar and tappable steps.
- **Proposal (phone):** header "Finish setting up · 3 of 6" with a thin progress bar in the Verse accent; undone steps first as 64-px rows (empty circle, title, one-line hint, whole row tappable → the step's destination); "Done (3)" collapsed below; a step the server cannot observe ("Share the archive") shows as an action row without a state; recipe words in titles ("Share the archive", "Share the wall", "Create an invite link"). When everything is done the index row and Home's "Needs you" line disappear.
- **Depends on logic:** LG-ALL-SET-01, LG-C-SET-02.

#### UX-ALL-SET-02 — A moderator's Setup page says every step is "TO DO" and offers disabled or wrong buttons

- **Where:** Setup, R/C/S, moderator. `commandPanelOperationalSections.jsx:119-141` (step → command resolution), `:216-249`; server returns `setup_progress: []` to anyone but the owner (`readerRuntimeService.js:415-416`, `showcaseRuntimeService.js:827-828`; Channel Hub `verseService.js:21307` — NEEDS-SERVER for its non-owner answer).
- **What the user sees (RENDER `reader-moderator-setup-full.png`, `channel-moderator-setup-full.png`, `showcase-moderator-setup-full.png`; TEST call log in §6):** every step "TO DO", although the owner has finished half of them (same Verse, `*-owner-setup.png`). Reader moderator: Open buttons only on "Add first reference" and "Share Reader". Channel Hub moderator: five Open chevrons, of which four are **disabled** with no visible reason, and the first ("Open Add a channel of your own") is bound to the wrong command — `data-command-id="audit:history"`, title "Recent verse-scoped audit events (moderation actions + more)." — because the step's declared command (`owner:create-channel`) is owner-only and filtered out, so the resolver falls back to the first-matching `OPEN_COMMAND_PANEL` intent (`:127-131`), the very collision the code comment describes.
- **The user's job:** a moderator has no setup job; at most they can see how far the owner got.
- **Noise:** the whole page, for a moderator.
- **Components:** drop Setup for moderators, or show it read-only ("The owner has finished 3 of 5 steps") with no buttons.
- **Friendliness:** clarity 1 (false state) · hierarchy 2 · copy 2 · touch 2 (disabled 44-px chevrons with no reason) · states 1 (untrue "TO DO") · consistency 2.
- **Reference:** Discord shows server setup tasks only to people with Manage Server. *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** hide the Setup row from tiers that hold no setup command; if kept, read-only progress.
- **Depends on logic:** LG-ALL-SET-01, LG-C-SET-02.

### 3.6 Add-on services inside sections

#### UX-ALL-SVC-01 — The add-on block speaks the service outlet's language

- **Where:** Analytics (R, C) and Moderation (R on phones) — owner manages, moderator views. `blocks/features/commandPanelServices.jsx:114-200` (attached), `:256-276` (Pause/Resume/Detach/Attach), `:278-395` (block, available list); declarations `backend-logic/verseArch/interpretationService/interpretationServiceDeclaration.js:186-230`, `backend-logic/verseArch/moderationService/moderationServiceDeclaration.js:89-101`; tap postures `backend-logic/verseArch/serviceOutlet/serviceOutletContract.js:856-863`.
- **What the user sees (RENDER `channel-owner-analytics-full.png` bottom, `reader-owner-moderation-addons.png`, `reader-moderator-moderation-addons.png`):** "Add-ons" and "Platform services reading this Verse through its outlet, and what each has said. Labels and statements come from each service's own declaration."; an attached service headed "Analytics insights · active · owner-managed"; its summary; "Last result Oct 25, 2026, 3:00 AM (ok). Operational observations: caught up; Computed history: serving."; six result tiles — "insufficient history / INTERPRETATI ON" (the label breaks mid-word in a 153-px tile), "0 STANDING STATEMENTS", "Oct 10, 2026, 7:00 PM OBSERVED HISTORY SINCE", "14 DAYS OBSERVED IN THE LAST 91", "Oct 24, 2026, 7:00 PM COMPUTED THROUGH", "Oct 25, 2026, 3:00 AM LAST INTERPRETED"; "Pause" (78×37) and "Detach" (87×37); "Pausing stops it reading this Verse and keeps what it has produced. Detaching removes its access and reading position; results already produced stay with this Verse." Available: "Moderation pipeline — Reviews content published in this Verse and files findings into the moderation queue for a human to decide. (owner-managed)" / "Would read: Content lifecycle, Operational observations. One of those carries who did it, not just how much." / "Attach" (72×31). The moderator sees the same without buttons and without a word on who can change it.
- **The user's job:** know which helpers are switched on, what each is telling them, and switch one on or off.
- **Noise:** "outlet", "declaration", "owner-managed" / "platform-managed", state tokens ("active", "ok"), tap postures ("caught up", "serving"; others are "never pulled", "gap pending", "past replay window"), result labels "Interpretation", "Standing statements", "Computed through", "Days observed in the last 91"; the reassuring part ("Nothing unusual" / "Still learning") is hidden inside the "Interpretation" tile as "insufficient history".
- **Components:** keep name, on/off state, the service's latest sentence, Pause/Turn off/Turn on, the consent sheet (which is already well written: "Connect service" / "Not now", it names what the service reads; `tests/visual/self-verse-command-launcher.spec.ts:705-708`) · drop the outlet intro, boundary line, tap postures and result tiles from the phone page · move each service to its own page.
- **Pause flow (RENDER `channel-owner-analytics-addon-pause-confirm.png`, `channel-owner-analytics-addon-paused.png`; ledger `extras-channel-owner-flows.json`):** the dialog reads "Pause "Analytics insights"? / It stops reading this Verse and stops producing results. What it has already produced is kept, and you can resume it." with "Cancel" and a generic "Confirm"; after accepting, the whole block is replaced by "Add-ons / Loading attached services…" for the reload, then returns with "· paused ·", "Resume" / "Detach", and the outcome "Analytics insights is now paused." printed at the very bottom of the block, under the explanatory note — not by the button that was tapped.
- **Friendliness:** clarity 2 · hierarchy 2 · copy 1 · touch 2 (37-px and 31-px buttons) · states 3 (outcome appears after the reload, at the block's foot) · consistency 2.
- **Reference:** Discord's Server Settings › Integrations is "a place to manage all the bots, webhooks, and other apps", listing each with when it was added and by whom; tapping one shows the permissions it asked for (https://support.discord.com/hc/en-us/articles/360045093012); only the owner or Manage Server may remove one (https://support-apps.discord.com/hc/en-us/articles/26577510840087).
- **Proposal:** a "Connected services" group (in Insights for the analytics helper, in Moderation for the moderation helper): 64-px row — icon, "Analytics insights", second line "On · Still learning (14 of 28 days)" or "On · Nothing unusual this week" or "Paused" — tap → a page with what it does (the declared summary), what it reads in plain words ("Activity in this Verse — counts only, not who"), the latest statement as a sentence, and two rows "Pause" and "Turn off" (danger). Moderators see the row read-only with "Only the owner can change this."
- **Depends on logic:** LG-ALL-SVC-02, LG-C-SVC-03.

#### UX-C-SVC-02 — Channel Hub's moderation add-on cannot be reached on a phone

- **Where:** Moderation, Channel Hub, owner and moderator. `commandPanelBlock.jsx:827-830` (`phoneTaskPage` is true whenever any command carries `payload.moderationPage`, which Channel Hub's queue rows do) and `:1055` (`showModerationServices && !phoneTaskPage`).
- **What the user sees (RENDER `channel-owner-moderation-top.png`; ledger `channel-owner-moderation-addons: missing`, `channel-moderator-moderation-addons: missing`):** the Reports / Restricted channels task page; no "Add-ons" block anywhere. Reader on the same build shows the block (`reader-owner-moderation-addons.png`).
- **The user's job:** switch on automated content review for a community that has the most content.
- **Noise:** n/a — the control is absent.
- **Components:** add the service row to the Moderation page (or the queue page's header) on phones.
- **Friendliness:** clarity 1 · hierarchy n/a · copy n/a · touch n/a · states 1 · consistency 1 (desktop has it, phone does not).
- **Reference:** Discord keeps automated moderation (AutoMod) beside the other safety tools in server settings rather than in a separate add-on area (product knowledge; not re-confirmed by search this round).
- **Proposal:** Moderation page header row "Automatic review · Off ›" leading to the service page in UX-ALL-SVC-01.
- **Depends on logic:** LG-C-SVC-03.

### 3.7 Search results as a page

#### UX-ALL-SRCH-01 — Search results are a terminal's suggestion list: source letters, role chips, engineer copy, inverted type

- **Where:** Search results, R/C/S, owner and moderator (members and visitors have no search). `commandPanelBlock.jsx:919-934` (field), `:1008-1012` (heading), `:1103-1112` (empty), `:1113-1199` (rows; `badgeForSource` `:146-156`, role/status tags `:158-171, 1173-1184`).
- **What the user sees (RENDER `reader-owner-search.png`, `channel-owner-search-full.png`, `showcase-owner-search.png`, moderators `*-moderator-search.png`; empty `*-search-empty.png`; `@` `channel-owner-search-at.png`, `reader-owner-search-at.png`):** "Results for "channel"" (20 px); group headings at **28 px** ("Navigation", "Owner controls", "Moderation", "Stats", "Diagnostics"), larger than the page title; rows with a boxed source letter "R" or "G" (decorative, `aria-hidden`, no legend), the label (14 px), an "OWNER" chip on every owner-only row the owner sees, a "DISABLED" chip on a disabled row ("View channel activity / Pick a channel first."), and descriptions such as "Resource Library is API-backed, supports private signed-access file storage plus legacy public files, with runtime adapters in Channel Hub, Open Hours, and Hearth." (on a Channel Hub; it names other recipes) and, for "work" in Reader and Showcase, "Review resource storage note / How file storage works: members/owners-only files are private signed-access; public files use a permanent URL." as the first result. Empty: "No terminal suggestions match "zzz"." `@` lists people only in Channel Hub ("G @owner_one / E. Marchetti · owner · active"); in Reader and Showcase `@` returns "No terminal suggestions match "@"." The search field sits above every operator page, not only the index; typing on any page replaces it with results.
- **The user's job:** "where is the setting for X?" — jump straight to it.
- **Noise:** source letters, "OWNER"/"MOD"/"DISABLED" chips, "terminal", "Stats", "Owner controls", "active", engineer descriptions, a dead (disabled) row among results.
- **Components:** keep label and a "where it lives" line · drop source letters, role chips, disabled rows (or show the reason as plain secondary text) · demote group headings to the body size · keep `@` / `#` as Channel Hub power features with avatar and channel rows.
- **Friendliness:** clarity 2 · hierarchy 1 (28-px groups over 14-px results) · copy 1 · touch 3 (rows 54–122 px tall; "CLEAR" on the leaked receipt 57×28) · states 2 ("terminal suggestions") · consistency 2.
- **Reference:** iOS Settings and Android Settings search return plain rows with a breadcrumb line ("Privacy & Security › Location Services"); Discord's mobile settings search (where present) and Slack's preferences search do the same; Material 3 search view lists results as list items. *(product knowledge; not re-confirmed by search this round)*
- **Proposal (phone):** search lives on the index only; results are 56-px rows — icon, label, breadcrumb ("Content and identity", "Members › Roles"); grouped by page with 14-px uppercase-free headings; empty "No settings or actions match "zzz"."; in Channel Hub "@ada" shows the person (avatar, name, role in words) and "#general" the channel, each opening the right page.
- **Depends on logic:** LG-ALL-SRCH-06 (command descriptions authored for people; registry copy).

### 3.8 The in-panel receipt

#### UX-ALL-RCPT-01 — A declined confirmation leaves "$ CANCELLED user_declined" on every page that follows

- **Where:** every page, R/C/S, every tier. `commandPanelBlock.jsx:196, 1013-1019` (panel-level `terminalResult`), cleared only by running another command (`:619`) or by "Clear" — not by changing page (`:553-561`, `:984`); `commands/commandTerminalResult.jsx:13-56`.
- **What the user sees (RENDER `reader-member-leave-cancelled.png`, then `reader-member-your-resources-full.png`, `reader-member-people.png`, `reader-owner-search-empty.png`, `channel-owner-search-full.png`):** after tapping Cancel in the Leave or Archive confirmation, a bordered block "$ CANCELLED user_declined CLEAR / No change made." at the top of the page — and still there on Your resources, People and search results, until "CLEAR" (57×28) is tapped. Success receipts use the same block ("$ COMPLETED …").
- **The user's job:** none — they already know they cancelled.
- **Noise:** "$", "CANCELLED", "user_declined", "CLEAR", and the receipt following them across pages.
- **Components:** drop on phones.
- **Friendliness:** clarity 1 · hierarchy 1 (it is the first thing on the next three pages) · copy 1 · touch 1 · states 1 · consistency 1 (owner's rule: toasts for user-action outcomes since B5; errors in place).
- **Reference:** Discord and Material 3 confirm success with a short snackbar and say nothing on cancel. *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** cancel → nothing; success → Rora's toast with the animated check ("Archived", "You left Kiln Assembly", "Paused"); failure → the red line in place under the control that failed, with "Try again"; never carried to another page.
- **Depends on logic:** LG-ALL-RCPT-07.

#### UX-ALL-STATE-01 — Empty and failed pages: honest, but a wall of zeros and one raw error

- **Where:** Verse Home, Insights, Verse Logs, Analytics, Diagnostics; R (same components in C and S); owner. `blocks/features/commandPanelTelemetry.jsx:191-272`; Logs `commandPanelInsightsSection.jsx:367-376`.
- **What the user sees:** *New Verse* (RENDER `reader-owner-verse-home-new-full.png`, `reader-owner-insights-new-full.png`, `reader-owner-logs-new.png`, `reader-owner-diagnostics-new.png`): Home shows six zero tiles and "No activity yet / LAST TIME SOMETHING HAPPENED"; Insights shows **15 zero tiles** and then "Nothing to show over time yet" set at 28 px with "This starts filling in once your Verse has been used for a while. Nothing is wrong."; Logs "Nothing yet. Actions you take in this panel are recorded here."; Diagnostics keeps its window picker above "Not switched on here / This Verse isn't set up to record activity yet." *Failed read* (RENDER `reader-owner-verse-home-failed.png`, `reader-owner-insights-failed.png`, `reader-owner-analytics-failed.png`, `reader-owner-diagnostics-failed.png`, `reader-owner-logs-failed.png`): "Couldn't load this / This information could not be loaded. Try again in a moment." with a retry icon — twice on Analytics (numbers and Add-ons); Verse Logs prints "Owner audit read failed: relation "verse_owner_audit_events" does not exist" and an uppercase "RETRY".
- **The user's job:** know that nothing is wrong (new) or what to do (failed).
- **Noise:** zero tiles for a Verse that has nothing yet; a 28-px reassurance; a picker above a "not switched on" message; the database message.
- **Components:** keep the tone system (pending / not here / failed are distinct — a real strength) · replace zero walls with one first-use line and the next step ("Publish your first work to start seeing readers here." → Publish) · one failure line per page · never print a server reason.
- **Friendliness:** clarity 3 · hierarchy 2 · copy 3 (good: "Nothing is wrong.") · touch 3 · states 4 (except Logs) · consistency 3.
- **Reference:** Impeccable `clarify.md`/`onboard` guidance — empty states teach the next action; Substack's new-publication dashboard shows a "get your first subscribers" prompt instead of zeros (product knowledge).
- **Proposal:** first-use pages per recipe (R "No readers yet — share your archive", C "Quiet so far — invite people or post the first message", S "No visitors yet — share your wall") with the one button; failure "Couldn't load your numbers. Try again." in place, once.
- **Depends on logic:** LG-ALL-LOGS-05 (no raw reason).

### 3.9 Lifecycle controls on pages

#### UX-ALL-LIFE-01 — "Leave this Verse" is buried two screens down and confirmed by "Yes, do it"

- **Where:** You & this Verse, R/C/S, member. `blocks/features/commandPanelAudienceSections.jsx:237-260, 288-301`; copy `commands/commandConfirmation.js:207-210`.
- **What the user sees (RENDER `reader-member-membership-controls.png`, `reader-member-leave-confirm.png`, `channel-member-leave-confirm.png`, `showcase-member-leave-confirm.png`):** at 1.8–2.0 screens down, inside the "Membership controls" card: "Leave this Verse / Deactivate your membership and return to your Verse list." and a full-width outlined "Leave this Verse" button (288×40), then "Leaving deactivates this membership. Rejoin within 30 days to restore the subaccount before its retained data is removed." The confirmation: a warning icon, "Leave "The Ink Archive"?" at 28 px, "Your membership and subaccount are deactivated. Rejoining within 30 days restores the subaccount; after that retention window, its data is permanently removed.", then "Yes, do it" stacked above "Cancel"; both buttons ≈ 27 px tall (55 device px at DPR 2, measured on the screenshot), neither in a danger colour. On success the page says "You left … Returning to your Verses…" and exits after 250 ms (`:251-252`, SOURCE).
- **The user's job:** leave, knowing what they lose.
- **Noise:** "subaccount", "retention window", "retained data"; the consequence paragraph appears on the page and again in the dialog.
- **Components:** keep the row and the confirmation · move the consequence into the dialog only · rename the accept button.
- **Friendliness:** clarity 3 · hierarchy 2 (buried) · copy 2 ("Yes, do it") · touch 2 (40-px row button, ~27-px dialog buttons) · states 3 · consistency 3.
- **Reference:** Discord's leave dialog names the server and the consequence ("You won't be able to rejoin this server unless you are re-invited") and labels the red button "Leave Server" (https://support.discord.com/hc/de/community/posts/5882610444183-Leave-Server-confirmation-box-text-no-longer-correct); WhatsApp's "Exit community" tells you only the admins will know (https://www.whatsapp.com/communities/learning/staying-safe?lang=de).
- **Proposal:** last row of You & this Verse, muted red, "Leave this Verse"; dialog "Leave The Ink Archive?" / "You'll lose your place and your profile here. You can rejoin within 30 days and get them back." / buttons "Leave" (danger) and "Cancel", 48 px each, side by side or stacked with Cancel last; success toast "You left The Ink Archive" while the app returns to Your Verses.
- **Depends on logic:** LG-ALL-RCPT-07.

#### UX-ALL-LIFE-02 — "Archive Verse" opens the content page, names the Verse by its slug, and forgets itself

- **Where:** Content and identity (top), R/C/S, canonical owner. `commandPanelAudienceSections.jsx:327-368`; host `commandPanelBlock.jsx:1071-1073`; copy `commandConfirmation.js:203-206`. (The rest of Content and identity is ux-b's.)
- **What the user sees (RENDER `reader-owner-content-and-identity-top.png`, `reader-owner-archive-verse.png`, `reader-owner-archive-confirm.png`, `channel-owner-archive-confirm.png`, `showcase-owner-archive-confirm.png`):** the first block of Content and identity, at y = 185 px, before any content control: "Verse lifecycle / Archive removes the Verse from circulation but keeps its content, members, settings and design for restoration." and an outlined "Archive Verse" (318×44, not styled as danger). The confirmation reads **"Archive "reader-stabilization"?"** / "Archive "phase11-channelhub-qa"?" / "Archive "showcase-owner-polish-r1"?" — the route slug, because the control reads `verseName` from the route (`:328, :335`) while the member's Leave dialog uses the Verse's real name (`:226-229, :239`) — then "It stops resolving and disappears from active lists. Everything is kept, and you can restore it from your Verse settings." and "Yes, do it" / "Cancel". On success (RENDER `channel-owner-archive-accepted.png`, `channel-owner-archive-after-return.png`; mocked 200) the receipt says "$ COMPLETED … phase11-channelhub-qa is archived. Everything is kept; use Exit Verse to return.", the button turns into a dead "Archived", the content controls below remain fully live, and the owner is left standing inside an archived Verse. Leaving the page and coming back within the same panel keeps "Archived" (the component stays mounted); the state is local `useState(false)` (`:330`), so a fresh panel shows "Archive Verse" again (SOURCE; iMac L-12, still open on remount).
- **The user's job:** retire the Verse safely, knowing how to get it back.
- **Noise:** "Verse lifecycle", "removes the Verse from circulation", "stops resolving", the slug.
- **Components:** move out of Content and identity to the bottom of the index (settings list) as its own consequential page · name the Verse properly · leave the Verse after success.
- **Friendliness:** clarity 2 · hierarchy 1 (a destructive action is the first thing on the everyday content page) · copy 2 · touch 3 · states 2 (button state resets on return — iMac L-12; see §6) · consistency 2.
- **Reference:** Discord puts "Delete Server" at the bottom of the settings list, in red, separated from everything else, and asks the owner to type the server's name (product knowledge, not re-confirmed by search this round).
- **Proposal:** index last group (above Exit Verse) "Archive this Verse" in muted red → a page: what happens ("Members can't open it. Nothing is deleted."), where to restore ("Your Verses › Archived"), one button "Archive The Ink Archive"; on success, toast "Archived" and return to Your Verses.
- **Depends on logic:** LG-ALL-LIFE-08.

#### UX-ALL-LIFE-03 — Exit Verse and Leave this Verse sit side by side in meaning; the index row's label is pushed to the far edge

- **Where:** index (out of scope; noted only where it hurts a page) and You & this Verse. `commandPanelBlock.jsx:997-1000`; `verse-reader-phone.css:205, 349`; `verse-channel-hub.css` `.v-command-panel-section-btn` `justify-content: space-between`.
- **What the user sees (RENDER `showcase-member-index.png`, `reader-member-index.png`):** "Exit Verse" is the last index row with a soft red border, its icon on the left and its label pushed to the right edge (the generic section button spreads its two children), while every other row is left-aligned. A member who opens You & this Verse then sees "Leave this Verse" with a similar door icon (`LogOut` on both, `commandPanelAudienceSections.jsx:294`, `commandPanelBlock.jsx:999`) — two different consequences (navigate away / end membership) with the same icon.
- **The user's job:** go back to Rora (Exit) vs. stop being a member (Leave).
- **Noise:** the shared icon.
- **Components:** keep Exit Verse as the index's worded exception (D12) · give Leave a distinct icon (a person with a minus, or none) and the danger tone.
- **Friendliness:** clarity 3 · hierarchy 3 · copy 4 · touch 4 · states 4 · consistency 3.
- **Reference:** Discord separates "Leave Server" (red, in the server menu) from simply switching servers; nothing in Discord uses the same glyph for both. *(product knowledge; not re-confirmed by search this round)*
- **Proposal:** Exit row left-aligned like its siblings; Leave without the door icon.
- **Depends on logic:** none.

### 3.10 Logic records this slice depends on

Short records in the brief's format, limited to what the UX proposals need. The logic investigators own the full ledger; where one of theirs covers the same control, theirs wins.

**LG-ALL-TEL-01 — The server sends every platform metric to every recipe**
- Control: Verse Home gauges, Insights, Analytics; R/C/S; owner, moderator (view); nobody writes.
- Client path: `blocks/features/commandPanelInsightsSection.jsx:163-171, 407-443`; `blocks/features/commandPanelTelemetrySections.jsx:61-75` → `GET /verses/:id/operational-telemetry?scope=analytics&window=…` (`commands/operationalTelemetry.js:45-48`).
- Server path: `backend-logic/verseArch/operationalTelemetry/operationalTelemetryRoutes.js:112-128` (capability `verse.analytics.view`) → `operationalMetricSources.js:223-283` reads all 13 `PLATFORM_METRIC_DEFINITIONS` for every Verse (rooms, pins, channel access requests included) → `verse_memberships`, posts, `verse_rooms`, `verse_chat_messages`, `verse_channel_pins`, `verse_channel_access_requests`.
- Effect / receipt: Reader and Showcase show "Rooms open 0", "Pinned items 0", "Requests to join a channel 0", "Join requests waiting 0" as true zeros; the not-applicable path exists for entities only (`operationalTelemetryService.js:1170`).
- State: **SOURCE-WORKS but MISLEADING** for R and S (true numbers, meaningless labels). Matches iMac L-11 (STILL OPEN).
- Fix owner: server (mark channel-scoped platform metrics `not_applicable` for recipes without channels — the client already hides `not_applicable` tiles, `blocks/features/commandPanelMetricGrid.js:1-5`).

**LG-ALL-HOME-02 — Verse Home reads analytics without asking whether the actor may**
- Control: Verse Home gauges; operators. Client `commandPanelInsightsSection.jsx:156-161` calls the telemetry hook with no `enabled` gate, while Analytics and Diagnostics gate on `verse.analytics.view` / `verse.diagnostics.view` (`commandPanelTelemetrySections.jsx:52-59, 186-193`). Server refuses with 403 (`operationalTelemetryRoutes.js:128`).
- Effect: an operator holding a custom role without `analytics.view` would open Home on "Couldn't load this — You don't have permission to view this." (`commandPanelTelemetry.jsx:205-207`). State: **HYP** (no custom-role render this round). Fix owner: Track A.

**LG-C-HOME-03 — Declared non-recipe controls print the recipe page's intro and render without their subject**
- Control: Channel Hub `pinned[overview]`, `audit[diagnostics]`, `access[members]`, `member-access[members]`, `reporting[moderation]`, `restricted-channels[moderation]`, `moderation-review[moderation]`. Client `commandPanelBlock.jsx:468-471, 1069-1092`; `commandPanelOperationalSections.jsx:67-69` (unconditional phone intro).
- Effect: Home shows "Manage the content and identity of your Verse." and "Pinned / Pick a room first." (RENDER `channel-owner-verse-home-full.png`). State: **BROKEN (presentation)**. Fix owner: Track A (intro only on `section === "recipe"`; the pinned surface needs a room subject or belongs elsewhere).

**LG-ALL-HOME-04 — No authored shortcut list per recipe**
- Control: Quick Access. Client `commandPanelInsightsSection.jsx:113-149` derives rows from provider order. State: **WORKS as coded; wrong by design**. Fix owner: Track A with a per-recipe declaration (server compiler `diversityCatalog.cjs` if the list should be data) — owner decision on which shortcuts.

**LG-ALL-AUD-01 — The audience card reads a description field the recipes do not write**
- Control: About this Verse; member, visitor. Client `commandPanelAudienceSections.jsx:60-66` (`verse.description`, `builder_config.description`, `recipe.summary`). Reader edits the archive description through its runtime identity (`reader/runtime` `identity.description`), Showcase its wall statement (`builder_config.tagline` in the fixture).
- State: **BROKEN** for R and S (RENDER: no description; device `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\r4-panel-section.png` agrees). Matches iMac L-15 (STILL OPEN). Fix owner: Track A (read the recipe's projected identity), or server (project one `description` on entry).
- NEEDS-SERVER: `select id, name, (compiled_payload->'manifest'->'recipe'->>'key') as recipe, description is not null as has_desc, builder_config ? 'description' as cfg_desc, builder_config ? 'tagline' as cfg_tagline from verses where id in (<MY LIBLARY>, <BroadR>, <MyArchive>, 195, 306, 215, 214);`

**LG-S-AUD-02 — Showcase members have no way to report the Verse from the panel**
- Control: Membership controls › Report; Showcase; member. Client `commandPanelAudienceSections.jsx:230-235` needs an enabled command with `OPEN_REPORT_TARGET_SHEET` and `target_type: "verse"`; Showcase's providers declare none and its manifest has `moderation:false`. State: **UNREACHABLE** (RENDER `showcase-member-you-and-this-verse-full.png`). Fix owner: owner decision (should a Showcase be reportable from inside?) then Track A + server (report route accepts Verse targets generally: `verseModerationService.createReport`).

**LG-ALL-AUD-03 — What a visitor inside a Verse can do** — NEEDS-SERVER: which join / request-to-join route applies to a non-member who has entered a public or invite-only Verse (route and authorization), so About this Verse can offer it.

**LG-ALL-AUD-04 — Does an ordinary member get `canCreate` and the starter-pack importer?**
- Control: Your resources › LINK / TEXT / FILE / IMPORT STARTER PACK; member. Client `commandPanelResourcesSection.jsx:207-208, 1011-1030` shows the importer whenever `viewer.canCreate`. State: **NEEDS-SERVER** (fixture set `canCreate: true`). Query/question: what does `GET /verses/:id/resources` return in `viewer` for an active `member`, and does the pack-import route accept a member? Cross-reference ux-b (Resources).

**LG-ALL-AUD-06 — Member "Report this Verse" settles as completed without opening anything**
- Control: Membership controls › Report this Verse; R, C; member. Client `commandPanelAudienceSections.jsx:282` → `commandPanelBlock.jsx:703-710` (`embeddedSurfaceByCommandId` → `applyEmbeddedNavigation({initialSection:"moderation"})` → `completed("The requested control is ready.")`) → section not visible to members → falls back to `overview` (`:388-397`).
- Receipt: "The requested control is ready." — **MISLEADING**. State: **BROKEN** (TEST: `extras-reader-member-report.json`, dialogs 0, section `overview`). Same as iMac L-2 (STILL OPEN). Fix owner: Track A (members need the report surface in their own page or a sheet).

**LG-S-TEL-02 — Showcase has no audience metric** — no per-work view or like count is recorded (`operationalMetricSources.js:541`, entities only Works/Series). NEEDS-SERVER: is any per-work view/appreciation count stored for Showcase or Reader works (table/column)? If not, the recipe-shaped Insights proposals for "Most viewed works" / "Top works" need a new metric (database).

**LG-ALL-ANA-03 — Insights and Analytics as one page** — Insights is owner-only (`verse.settings.manage`, `commands/commandPanelContract.js:17`), Analytics `verse.analytics.view` (owner + mod). Merging needs the page to gate its parts by capability, not the whole page. State: design change; Fix owner: Track A (+ compiler section list on the server side).

**LG-ALL-DIAG-04 — A recipe-worded health summary** — the health projection already carries per-signal labels and states (`backend-logic/verseArch/operationalTelemetry/operationalHealthDiagnostics.js:75-93, 543-604`); the phone needs a single verdict + three signals. State: **SOURCE-WORKS** data, no summary contract. Fix owner: Track A (derive) or server (a `summary` block).

**LG-ALL-LOGS-05 — Audit rows are free-text summaries, owner-only, and the error leaks the database message**
- Client `commandPanelInsightsSection.jsx:337-396` (`:371` prints `audit.reason`). Server `GET /verses/:id/admin/audit` (`backend-logic/verseArch/verseController.js:337`) → `getVerseOwnerAudit` (`verseService.js:18992-19011`, `requireVerseOwner`) → `listOwnerAuditEvents` (`controlPlane/ownerAuditService.js:206-241`; failure reason "Owner audit read failed: <err.message>") → table `verse_owner_audit_events`; summaries built by callers (`verseService.js:18954-18963`, `inboxService.js:1819, 1963`, `lifecycle/verseLifecycleService.js:293, 324`).
- State: **WORKS** (read) but the copy is server-built and the heading over-claims moderators (iMac L-13, STILL OPEN). Fix owner: server (return `actor`, `action`, `target` as structured fields; never put `err.message` in `reason`) + Track A (compose sentences, map errors to plain copy).

**LG-ALL-SET-01 — Non-owners get no setup progress**
- Client `commandPanelOperationalSections.jsx:179-183`; server `readerSetupProgress` / `showcaseSetupProgress` return `[]` unless owner (`readerRuntimeService.js:415-416`, `showcaseRuntimeService.js:827-828`); Channel Hub `deriveChannelHubSetupProgress` (`verseService.js:21307`).
- Effect: a moderator's Setup says every step is "TO DO" (RENDER `*-moderator-setup*.png`). State: **MISLEADING** for moderators. Fix owner: Track A (hide Setup for tiers that hold no setup command) or server (return read-only progress to operators). iMac L-1: **CHANGED** — Reader and Showcase now have server-observed progress and resolvable command ids for the owner (RENDER `reader-owner-setup-full.png`, three Done); only the non-owner case and the duplicate "Open setup checklist" row remain.
- NEEDS-SERVER: what does `GET /verses/:id/recipeState` return in `setup_progress` for an active `mod` in a Channel Hub?

**LG-C-SET-02 — A step whose declared command is filtered out resolves to an unrelated command**
- Client `commandPanelOperationalSections.jsx:119-141`: declared `commandId` (owner-only, absent for a moderator) → falls back to `commandsByIntent.get(task.intent)`; Channel Hub steps share intent `OPEN_COMMAND_PANEL`.
- Effect: Channel Hub moderator, "Open Add a channel of your own" is bound to `audit:history` ("Recent verse-scoped audit events (moderation actions + more).") and disabled; four of five Open buttons disabled with no reason shown. State: **BROKEN** (TEST: Playwright call log, extras run 1, `data-command-id="audit:history"`; RENDER `channel-moderator-setup-targets.png`). Fix owner: Track A (never fall back to an intent match when a declared id exists).

**LG-ALL-SVC-02 — Add-on lifecycle outcome** — Client `commandPanelServices.jsx:223-254, 285-295`: success sets the outcome then reloads; during the reload the block is replaced by "Loading attached services…"; afterwards the outcome shows at the block's foot. State: **WORKS** (TEST: `extras-channel-owner-flows.json`, "Analytics insights is now paused."). iMac L-14: **CHANGED** (no longer lost; placed far from the control). Fix owner: Track A (toast per B5 rule; keep the block mounted while reloading).

**LG-C-SVC-03 — Channel Hub's moderation add-on is not rendered on phones** — `commandPanelBlock.jsx:827-830, 1055`. State: **UNREACHABLE** on phones (RENDER `channel-owner-moderation-top.png`; ledger `missing: true` for owner and moderator). Fix owner: Track A.

**LG-ALL-SRCH-06 — Command descriptions are authored for engineers** — e.g. `resource:status` "Resource Library is API-backed, … runtime adapters in Channel Hub, Open Hours, and Hearth." (`commands/providers/resourceCommands.js`), group labels from `commands/commandGroups.js`. State: **WORKS**, copy defect. Fix owner: Track A (copy), plus manifest-supplied rows (server compiler) for recipe rows.

**LG-ALL-RCPT-07 — The panel's receipt outlives the page that produced it** — `commandPanelBlock.jsx:196, 619, 1013-1019`; nothing clears `terminalResult` on page change. State: **BROKEN (presentation)** (RENDER `reader-member-people.png`). Fix owner: Track A (clear on navigation; phones use the platform toast for outcomes and in-place errors).

**LG-ALL-LIFE-08 — Archive names the slug, keeps the owner inside, and forgets on remount**
- Client `commandPanelAudienceSections.jsx:327-368` → `POST /verses/:id/archive` (server lifecycle `backend-logic/verseArch/lifecycle/verseLifecycleService.js:293` writes "Owner archived the Verse (<slug>)" to the owner audit). Confirmation and receipt use `useVerse().verseName` (the route slug); `archived` is local state.
- Receipt: "<slug> is archived. Everything is kept; use Exit Verse to return." — true, but names the slug. State: **SOURCE-WORKS** (write mocked; TEST shows the UI path). iMac L-12: **STILL OPEN** (no restore in the panel; state resets on a fresh panel). Fix owner: Track A (use the Verse's name; exit to Your Verses on success). NEEDS-SERVER: after `POST /verses/:id/archive`, what does `GET /verses/enter/:slug` return for the owner (does the Verse still open)?

## 4. Cross-cutting patterns

1. **One desktop vocabulary in three different places.** Every page in this slice is recipe-neutral by construction (the code comments say so with pride: "Nothing here names a service", "No recipe vocabulary is embedded here"), so an archive, a community and a gallery get the same page with different paint: the same tiles, the same uppercase labels, the same lengths (Insights 2.71–2.79 screens in all three). Only palette and fonts change. This is the opposite of D5/D11 (each Verse a whole platform, recipe identity). Proposal: keep the neutral data layer, add a thin **recipe vocabulary per page** — page names, which numbers lead, shortcut lists, nouns ("references", "materials", "channels") — supplied by the recipe declaration the compiler already emits.
2. **Type is small, uppercase and inverted.** Page titles are 20 px while group headings in Search and Diagnostics are 28 px; metadata and most sentences are 12 px (92–162 text runs under 14 px on each telemetry page); labels are uppercase letter-spaced; Reader sets sentences in JetBrains Mono (up to 136 mono runs on Diagnostics), and `ui-monospace` is hard-coded in Verse Logs, Diagnostics provenance and the receipt in every recipe. Text clips despite the owner's rule ("shrink the type, don't truncate"): Logs summaries "Ow…", "INTERPRETATI ON", chart labels "10/24/…". Proposal: one role scale per Verse (title 22–24, section 15–16 semibold, body 15–16, secondary 13–14), sentence case, mono only where the Verse's identity uses it for data, never for sentences.
3. **Cards inside cards, notes under every heading.** Bordered families inside bordered sections inside the page (Insights, Analytics, Diagnostics, You & this Verse); 20–23 explanatory notes on Diagnostics, 9–11 on Setup, 6–8 on Analytics, four card descriptions on You & this Verse — most restate the title or hedge ("Values below are current gauges…"). This is the "too much information displayed randomly" the owner named. Proposal: flat inset list groups (Material 3 / iOS grouped lists), one optional supporting line per row, no intro paragraphs.
4. **System tokens reach the screen.** Group keys ("moderation", "design", "owner", "verse"), state tokens ("active", "ok", "caught up", "serving", "insufficient history", "user_declined", "PATCHED"), the receipt's "$", slugs, raw user ids, config key lists ("config:[tagline,description] + governance"), the database error in Verse Logs. Proposal: a hard rule for phone pages — no token, key, id, slug or server sentence is rendered as copy; every one maps to people words or is dropped.
5. **Touch targets fail inside content, not in the shell.** The header (44×44 Back and toggle) and the 44×44 chevrons/refresh pass; inside pages: Diagnostics disclosures 17 px tall (28 of 33 targets under 44), Pause/Detach 37, Attach 31, Leave/Report 40, confirmation buttons ≈ 27, the Comments checkbox 18×18, "CLEAR" 57×28, selects and searches 38–40.
6. **Three feedback systems, none of them the owner's.** The terminal receipt block ("$ COMPLETED …"), per-block outcome lines (add-ons), and Main's toast (Comments). The owner's rule since B5: toast with the animated check for the outcome of a user action, errors in place, nothing on cancel. Confirmations use generic accept labels ("Yes, do it", "Confirm").
7. **Tiers see pages built for someone else.** Moderators get Analytics pointing to Insights they cannot open, a Setup page that lies ("TO DO") and has wrong/disabled buttons, and Home tiles they cannot act on; members get the operator's resource library and a capability list in platform vocabulary; visitors get a page with nothing to do. Each tier should get pages shaped around what it can do.
8. **Desktop structure on a phone.** Window pickers as toolbars, a manual Refresh on every telemetry page, horizontal chart scrollers, a master-detail empty pane in Your resources, the search field repeated above every operator page.
9. **What is already good and must be kept:** the honest four-way state system for numbers (nothing yet / not here / couldn't read / value, `commandPanelTelemetry.jsx:18-134`); the consent dialog for attaching a service (names what it reads, "Connect service" / "Not now"); the Setup step hints; the People page's structure; the 44-px header and chevrons; the Verse palette carried into every page (Reader brown, Foundry grey, Showcase navy).

### 4.1 Earlier ledger items in this slice, re-checked against today's source

| Item (iMac study) | Now | Evidence |
|---|---|---|
| P-1 operators' search autofocused on open | **FIXED** on phones | `commandPanelBlock.jsx:543` focuses the input only when `!phonePage` |
| P-4 desktop affordances (legend, `@`/`#` placeholder, mono copy, raw group labels) | **CHANGED** — legend hidden and placeholder "Search commands" on phones; mono copy and raw group labels **still open** | `verse-reader-phone.css:159`; `commandPanelBlock.jsx:926`; UX-ALL-HOME-01, UX-ALL-SRCH-01 |
| P-6 Exit Verse unconfirmed, drops forms | **CHANGED** — last index row, guarded for edited pages | `commandPanelBlock.jsx:211-216, 572-578, 997-1000` |
| L-1 Setup non-functional for Reader | **CHANGED** — owner progress observed by the server, steps resolve; moderator case broken | LG-ALL-SET-01, LG-C-SET-02 |
| L-2 member "Report this Verse" dead-ends | **STILL OPEN** | LG-ALL-AUD-06, RENDER `reader-member-report-this-verse-tap.png` |
| L-7 `@member`/`#channel` advertised but empty for Reader | **CHANGED** — no longer advertised on phones; `@` still answers "No terminal suggestions" in R and S | `reader-owner-search-at.png` |
| L-11 Channel-only metrics shown as 0 for Reader | **STILL OPEN** (also Showcase) | LG-ALL-TEL-01 |
| L-12 Archive state resets, no restore in panel | **STILL OPEN** | LG-ALL-LIFE-08 |
| L-13 Owner log heading overstates scope | **STILL OPEN** | LG-ALL-LOGS-05 |
| L-14 add-on outcome hidden by reload | **CHANGED** — visible after reload, at the block's foot | LG-ALL-SVC-02 |
| L-15 member "About" description source mismatch | **STILL OPEN** | LG-ALL-AUD-01 |
| L-17 launcher and panel resolve the actor from different ids | **likely FIXED** (SOURCE only) — both read `subAccnt.user_id` | `verseNav.jsx:1191-1197, 5828-5833` |

L-3…L-6, L-8…L-10 and L-16 are outside this slice (ux-b / logic). None of the server's Stage 2 findings (S2-R-FAV, S2-R-NOTES, S2-CF-01…03, S2-SH-CFGCORE-01, S2-DEL-01/-02) touches these pages.

## 5. NEEDS-SERVER / NEEDS-DEVICE

**NEEDS-SERVER** (read-only questions for rora-Server):
1. LG-ALL-AUD-01 — description fields of the real Verses: `select id, name, compiled_payload->'manifest'->'recipe'->>'key' as recipe, description is not null as has_desc, builder_config ? 'description' as cfg_desc, builder_config ? 'tagline' as cfg_tagline from verses where id in (<MY LIBLARY>, <BroadR>, <MyArchive>, <Another Lay>, <MY HANGOUT SPOT>, 195, 306, 215, 214);`
2. Which panel contract the live Channel Hubs carry (decides whether UX-C-HOME-02 reaches the A16 today): `select id, name, compiled_payload->'manifest'->'runtime'->'commandPanel'->>'contractVersion' as v, jsonb_path_query_array(compiled_payload->'manifest'->'runtime'->'commandPanel'->'capabilities'->'operationalControls', '$[*].section') as sections from verses where name in ('Another Lay','MY HANGOUT SPOT');`
3. LG-ALL-SET-01 — `GET /verses/:id/recipeState` `setup_progress` for an active `mod` in a Channel Hub (empty, or the owner's progress?).
4. LG-ALL-AUD-04 — the `viewer` block of `GET /verses/:id/resources` for an active `member`, and whether the starter-pack import route accepts a member.
5. LG-ALL-AUD-03 — the join / request-to-join route a non-member visitor inside a Verse can use (route + authorization), per recipe.
6. LG-S-TEL-02 — is any per-work view/appreciation/save count stored for Showcase or Reader works (table and column)?
7. LG-ALL-LIFE-08 — after `POST /verses/:id/archive`, what `GET /verses/enter/:slug` returns to the owner.
8. LG-ALL-LOGS-05 — whether moderator actions are written to `verse_owner_audit_events` at all (the page heading promises them): `select action_type, count(*) from verse_owner_audit_events group by 1 order by 2 desc;`

**NEEDS-DEVICE** (the lead holds the phones):
1. The window picker's native `<select>` on the A16 (system dialog vs. an anchored list) — UX-ALL-TEL-02.
2. Text at 130 % / 200 % system font size on Insights, Diagnostics and Verse Logs (clipping is already measured at 100 %).
3. The confirmation dialog's button height on the device (≈ 27 CSS px measured in the browser render).
4. The same pages on the iPhone (iMac track) — no iOS render was possible here.

## 6. Skill-use record and tests run

### 6.1 Skill-use record (UI/UX)

Kit read as text only (no launcher, installer, hook or `npx`; the Impeccable detector was therefore **not** run — Assessment B of `critique.md` is replaced by the Playwright measurements; single-context run, no sub-agents, per the owner's subagent limit).

| Skill / version | File read | Decision it informed | Findings shaped |
|---|---|---|---|
| Impeccable 4.6.0 | `SKILL.md` (modes) | Classified every page as **Operate** (task first, brand through type/palette/density only) except Showcase Insights, where the work leads (Experience-leaning) | all |
| Impeccable 4.6.0 | `reference/operate.md`, `mode-operate.md` | "Familiarity is a feature"; one family, fixed scale; standard controls; no costume of a terminal → the "$" receipt, source letters and console pages are a costume | UX-ALL-RCPT-01, UX-ALL-SRCH-01, UX-ALL-DIAG-01, §4 item 2 |
| Impeccable 4.6.0 | `reference/critique.md` (cognitive load checklist, working-memory rule, Nielsen #8, persona "Casey") | Counted options and facts per decision point (Home 13 items, Diagnostics 30+); thumb-zone placement of Leave/Report | UX-ALL-HOME-01, UX-ALL-DIAG-01, UX-ALL-AUD-01, UX-ALL-LIFE-01 |
| Impeccable 4.6.0 | `reference/audit.md` | P0–P3 framing and the 44-px rule used for the measured target lists | §4 item 5, every "touch" score |
| Impeccable 4.6.0 | `reference/clarify.md` | Destructive confirmations must name the action on the button; errors say what failed and what to do; no internal codes | UX-ALL-LIFE-01/02, UX-ALL-SVC-01, UX-ALL-LOGS-01, UX-ALL-AUD-05 |
| Impeccable 4.6.0 | `reference/distill.md` | "Never nest cards inside cards"; one primary action; say it once → keep/drop lists | UX-ALL-HOME-01, UX-ALL-AUD-01, UX-ALL-INS-01, UX-ALL-SET-01 |
| Impeccable 4.6.0 | `reference/quieter.md` | Operate-mode quiet = fewer borders and accents, flatter cards; keep hierarchy | §4 item 3, UX-ALL-ANA-01 |
| Impeccable 4.6.0 | `reference/layout.md` | Squint test, grouping by proximity, density by use frequency → flat grouped lists, "needs you" first | UX-ALL-HOME-01, UX-ALL-SET-01 |
| Impeccable 4.6.0 | `reference/typeset.md` | Role scale, 16-px body floor, light-on-dark compensation → measured 12-px bodies and inverted headings | §4 item 2, UX-ALL-SRCH-01, UX-ALL-DIAG-01 |
| Impeccable 4.6.0 | `reference/adapt.md` | Mobile: single column, progressive disclosure, no master-detail pane, larger targets | UX-ALL-AUD-03, UX-ALL-TEL-02, UX-ALL-INS-01 |
| Impeccable 4.6.0 | `reference/android.md` | 48-dp targets, Material lists, snackbars for transient feedback, dialogs only for decisions | UX-ALL-RCPT-01, UX-ALL-SVC-01, §4 item 5 |
| Impeccable 4.6.0 | `reference/ios.md` | Grouped inset lists for settings, platform switch, 44-pt targets | UX-ALL-HOME-03, proposals' list structure |
| Impeccable 4.6.0 | `reference/harden.md` (headings), `component-review.md` | Text-overflow and long-content checks → clipping measurements; component review is comp-led build tooling, not used beyond reading | UX-ALL-LOGS-01, UX-ALL-SVC-01 |
| Vercel Web Interface Guidelines `434b7f91` | `command.md` | "…" not "...", `Intl` formats, specific button labels, `autoFocus` sparingly, destructive confirm, `aria-live` on async updates | UX-ALL-LIFE-01, UX-ALL-INS-01 (raw `toLocaleString` with seconds), UX-ALL-SRCH-01 |
| Kit notes | `02-SKILLS-AND-SOURCES.md` | Rora precedence: pure black and Verse fonts stay legitimate; detectors don't certify native behaviour; text-guidance mode only | evidence method |
| Anthropic frontend-design / UI UX Pro Max | not opened | not needed for an Operate critique | — |

### 6.2 Tests and probes run

- Compiler check (node, scratchpad script): compiled `editorial_journal.reader`, `chat_community.channel_hub`, `gallery_showcase.showcase_wall` and printed their command-panel sections, flags, operational controls and first-run tasks — source of §2.1 and of the Channel Hub `pinned[overview]` / `audit[diagnostics]` finding.
- Playwright matrix (`_cpinv-ux-a.spec.ts`, config `_cpinv-ux-a.config.ts`, port 4292): 12 tests (3 recipes × 4 tiers) — **12 passed** (1.8 min; Channel Hub re-run after a wait fix, 4 passed, 53.9 s).
- Extras, run 1 (6 tests): **3 passed** (new-Verse states; member Report tap; add-on Pause + Archive accept), **3 failed** with findings in their call logs: the 503 read raised the app's service layer over the panel; the Channel Hub moderator's first Setup button was disabled and bound to `audit:history`; same probe for Showcase.
- Extras, run 2: did not start (port 4292 still held by run 1).
- Extras, run 3 (failure states with `dispatchEvent` clicks; moderator Setup targets recorded before clicking): **3 passed**. Results: every telemetry page shows the in-place "Couldn't load this / This information could not be loaded. Try again in a moment." on a 503; Verse Logs prints the server's raw reason ("Owner audit read failed: relation "verse_owner_audit_events" does not exist" + "RETRY"); in the browser a 503 also raises Rora's full-screen service layer ("Rora is temporarily unavailable … Try again / Close") over the panel — on the phone app that layer is suppressed (`platform/serverNotices.js:29-31`, `serverNoticesHidden()` on native), so only the in-place state applies there (SOURCE). Channel Hub moderator Setup targets: `audit:history` ×2 (disabled), `comms:focus-composer` (disabled, "Pick a channel first."), `nav:open-rules` (disabled, "Pick a room first."), `comms:invite` (enabled → Members page, receipt "The requested control is ready."). Showcase moderator: four enabled targets, including "Feature one work" → `showcase:open-works`.
- No repository unit or contract tests were run: this slice changes nothing and its claims are presentation; the logic investigators run the suites.
- References: every URL cited was returned by WebSearch (mode "standard") during this round. A reference marked "product knowledge" was not re-confirmed by search; Discord's preview/Join screen, member-list role headers, pins on the channel, AutoMod placement and "Delete Server" placement, Telegram's "Join Channel", WhatsApp's "Community admin" label and iOS/Android settings-search breadcrumbs are in that category and should be checked on a device before they are quoted to the owner.

## 7. What this draft could not cover, and why

- **The real phones.** The A16 and the iPhone stay with the lead; every render here is Chromium at the A16's size. Native `<select>` dialogs, system font scaling, the keyboard over the search field, the native suppression of the service layer and the iPhone build are NEEDS-DEVICE (§5).
- **Layouts beyond one per recipe.** The panel pages do not change with the Verse layout (same components; only the palette and fonts come from the Verse), so one layout per recipe was rendered: Reader Ink Archive (Reading Room and Broadsheet not rendered), Channel Hub Switchboard/Foundry, Showcase Home Rail (Cabinet and Promenade not rendered). Reader's daylight palette was not rendered.
- **Live manifests.** Channel Hub was rendered with a freshly compiled manifest (current contract). The repository's stored fixture (`tests/visual/channel-hub.fixture.json`) has no `runtime.commandPanel` and falls back to the old section list; which one the live Channel Hubs on the A16 carry is NEEDS-SERVER §5 item 2.
- **Custom-role operators** (a role with some operational capabilities but not others) were not rendered; LG-ALL-HOME-02 stays HYP.
- **Real data volumes** (long audit logs, hundreds of members or resources, long Verse names in the telemetry tiles) were not rendered; the clipping found at five rows will be worse at fifty.
- **Pages owned by ux-b** (Members & roles, Moderation, Resources for operators, Design, Content and identity's recipe controls) were opened only to place the add-on block and the Archive control; their content is not assessed here.
- **The index shell** is out of scope; two places where it hurts a page are noted (UX-ALL-LIFE-03: Exit Verse label alignment and the shared door icon; UX-ALL-SRCH-01: the search field repeated above every operator page).
- **Temporary probe files:** `C:\rw\verse-s2\rora-frontend\_cpinv-ux-a.config.ts` and `C:\rw\verse-s2\rora-frontend\tests\visual\_cpinv-ux-a.spec.ts` were deleted at the end of this round (see the final line of this file).

---

Probe files deleted at the end of this round (25 Oct 2026): `C:\rw\verse-s2\rora-frontend\_cpinv-ux-a.config.ts`, `C:\rw\verse-s2\rora-frontend\tests\visual\_cpinv-ux-a.spec.ts` and their `C:\rw\verse-s2\rora-frontend\test-results\_cpinv-ux-a-*` output folders. `git status` shows only documentation as untracked; no product file was edited.
