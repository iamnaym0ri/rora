> **Status note (iMac lead, 23:0xZ):** prepared against C0 app code. Since then C4 (`21c6ba73`, installed on the iPhone 22:53Z) carries `bc1d372e`: the Command Panel launcher opens on a pointer-free click (PASS on the iPhone, `device/c4-installed-results.json`). Stage 3 is not open; nothing here is executed before the coordinator opens it. New shared findings listed in §5 (share links built from the page origin; Aesthetic compose limits; Reader top bar safe area) are for Android/server when the phase opens.

# Verse + Command Panel: iPhone device-test inventory (prep only; Stage 3 NOT open)

helper2 (read-only) for the iMac lead, 2026-10-05. **Source:** worktree HEAD `8d767899`. Its app code is identical to `939c501a` (C0 `32b75fb0` + iOS `01a5e36c`; `git diff 939c501a HEAD -- rora-frontend backend-logic shared` is empty), which is the build installed on the iPhone, **mcc0n1**. The Android branch (`7c71eb67`) is ahead of it, and that includes the Verse fix **`bc1d372e` (launcher click), which is not in HEAD or mcc0n1**. Nothing here was run on a device or sent to an API. "Expected" means what current source should do.
Path abbreviations: FE=`rora-frontend/src/`, BE=`backend-logic/`, VC=`BE/verseArch/verseController.js`, VS=`BE/verseArch/verseService.js`, VN=`FE/verseNav.jsx`, CPB=`FE/blocks/features/commandPanelBlock.jsx`, DC=`BE/verseArch/templateCompiler/diversityCatalog.cjs`, CPC=`BE/verseArch/templateCompiler/commandPanelContract.cjs`. Fix owners: **A**=Android (shared JS/CSS), **S**=server, **I**=iMac (iOS native).

## 1. Recipes exposed by current source

Catalog: archetypes DC:258. Recipe blocks: hearth DC:316, open_hours DC:520, discovery_loop DC:746, collection_atlas DC:1022, channel_hub DC:1318, reader DC:2225, showcase_wall DC:2492. The creator lists only creation-eligible recipes (DC:2953-2961). The only creation UI is `VerseGenerateFlow` (scope note FE/pages/VerseGenerateFlow.jsx:17-20; mounted FE/main/sections/VersesSection.jsx:2747,2901,3392). `VerseCreatorFlow` is not mounted. The app declares caps `reader,showcase_wall,channel_hub` plus families (FE/main/contracts/installedClient.js:27-48,103-125).

**Shared steps for the three recipes**
- **Create:** Hub "Create" tab (VersesSection.jsx:2105) sends `POST /verses/generate` (VerseGenerateFlow.jsx:314; BE/verseArch/translation/translationRoutes.js:48). Limit is 10 per hour (:59-60), with 3 optional images of up to 12 MiB each (BE/middlewares/multer.js:206-207).
- The description decides the recipe kind (VerseGenerateFlow.jsx:81-82).
- Privacy defaults to invite_only; unlisted and public are the other choices (:190,674-676).
- A reroll discards the Verse it replaces, but its slug stays reserved (:73-79).
- Creation ends with the Command Panel open at Setup (:455-460,469-471; VN:1098).
- **Enter:** Hub "Enter verse" (VersesSection.jsx:2127-2191) calls `GET /verses/resolve/:slug` (VN:732), then `POST /verses/enter/:id` (VN:758; VC:437).
- **Exit:** Command Panel "Exit Verse" (CPB:535-541,888-897) goes to VN:2289-2336.

| Recipe (stored key; archetype) | Capabilities in current source (client file:line; route) | Layouts |
|---|---|---|
| **Reader** `reader` (editorial_journal) | **Read:** archive, saved, references, curator, archived. **Owner work actions:** new work `POST /verses/aesthetic/posts/create` (FE/blocks/features/reader/useReaderRuntime.js:565); edit `PATCH reader/works/:id` (:541; BE/verseArch/recipes/readerRoutes.js:270); feature/archive/restore (:605-606; readerRoutes.js:286-290); delete (:659; :272); held → review notice (:580). **Member:** save (:1081; :111); discussion CRUD (:1255-1304; :128-163). **Profiles, curator, notes, profile media:** (:890-1203; :172-242). **Archive settings:** `PATCH /admin/config` (:883). **Automatic presence POST** (:1328). | Ink Archive, Reading Room, Broadsheet (FE/blocks/features/reader/presentation/readerLayoutCatalog.js) |
| **Showcase** `showcase_wall` (gallery_showcase) | **Destinations:** Wall, Works, Series, Materials, Artist (FE/blocks/features/showcase/presentation/ShowcaseLayoutParts.jsx:21-50). **Works:** POST/PATCH/DELETE/feature (useShowcaseRuntime.js:302-354; showcaseRoutes.js:231-270). **Images:** gated `/works/:id/image` (showcaseRoutes.js:215-229). **Materials/media:** 1 file, 12 MiB (useShowcaseRuntime.js:285-292; showcaseRoutes.js:285-305). **Share:** (:384-396; :319). **Automatic view POST** (:404-416). **Discussion CRUD:** (:448-553; :364-433). **Series:** a free-text field on each work, grouped on the client; there is no series API (showcaseWork.js:146-167,228-235). **Public wall:** `/showcase/:slug` (FE/main.jsx:111; showcaseRoutes.js:119-167). | Home Rail, Exhibition Promenade, Catalogue Cabinet (showcaseLayoutCatalog.js:6-8) |
| **Channel Hub** `channel_hub` (chat_community) | **Home** redirects to `/messages` (VN:6018-6023). **Rooms/channels CRUD:** (VC:397-410). **Read mark** (VN:880). **Pins:** owner only (VC:420-422; VS:20865-20880). **Access requests:** (VC:424-425). **Room members:** (VC:431-434). **Reliable send:** `/channel-hub/messages/send` (channelHub/send/reliableSendRoutes.js:10). **Staged attachment:** 1 file, 10 MiB, jpeg/png/webp/gif/pdf/txt (attachments/attachmentRoutes.js:15-19; FE/.../switchboard/channelComposerRequirements.js:13,22). **Context, wall summary, profile:** (contextRoutes.js:7-9; wallSummaryRoutes.js:7; profileEditParts.jsx:78). Without the Switchboard presentation the Hub shows "unavailable" with Retry and the launcher (FE/Verse.jsx:593-627). | Switchboard, Stage Forward Rail, Community Map (channelHubLayoutCatalog.js:21-23) |
| **Aesthetic** (built-in `aesthetics`; predefined, not a recipe) | No creation. Entered at `/verse/aesthetics`. **Layout:** below 600 px it uses `AestheticPhoneShell` (VN:622,6009). Between 600 and 1099 px, which includes iPhone landscape, it uses the tablet layout (VN:94-97). **Exit:** ✕ "Exit Aesthetic verse" (AestheticPhoneTopbar.jsx:35-39,92-93); no launcher, because predefined Verses are not self_verse (Verse.jsx:624,669,725). **Tabs:** Feed/Explore/Compose/Messages/You (AestheticPhoneTabBar.jsx:18-23), plus Activity/Tracker/Boards (AestheticPhoneShell.jsx:564-652). **Compose:** create/update/delete (AestheticPhoneComposer.jsx:60-63; VC:555-559). **DMs/groups/chat:** (AestheticPhoneMessages.jsx:20-30; VC:479-515). **Boards:** (VC:672-684). **Tracker:** get/refresh (VC:464-467). **Discovery/explore:** (VC:470,579). | Phone, tablet, desktop |

**Legacy compatibility paths (intentional)**
- **Older Verses with no recipe key** are always "supported" (installedClient.js:69-70,87). They render generic compiled blocks, and their chat uses `chatBlock` (FE/blocks/blockPayload.js:104). The Aesthetic tablet layout also uses `chatBlock` (grunge/aestheticTabletMessagesBlock.jsx:2).
- **Legacy Verse DM/chat routes** are still in use (VC:482,515).
- **The `OPEN_INVITE_SHEET` setup intent** maps to `comms:invite` (FE/blocks/features/commandPanelOperationalSections.jsx:134-136).
- **Owner config** still goes through the legacy `/admin/config` edge (VN:3669-3676; FE/verses/configCore/ownerConfigMutationAdapter.js:11).
- **The old Channel Hub profile write** returns a "retired" error (VS:6971-6972).

**Retired recipes** (BE/verseArch/templateCompiler/recipeCreationPolicy.cjs:15-48): `discovery_loop` (lookup "Discover"), `collection_atlas` ("Collector"), `hearth`, `open_hours`.
- **New creation:** hidden in the creator (DC:2953-2961). An explicit request gets **409 `recipe_creation_retired`**, "This recipe is no longer available for new Verses." (policy :11-13,105-131; configCore/configCoreErrors.js:88,135; VS:353,16769,16922,20191).
- **Existing instances** still resolve by their stored identity (policy :3-9).
  - **Web:** renders them. With no caps header, every recipe counts as supported (BE/roraArch/contracts/installedClient.js:120-127).
  - **iPhone app:** shows **"Update needed"** with Back and "Open on the web" (FE/verses/VerseUpdateRequired.jsx:16-46; VN:941-947,5965-5984). The verdict arrives on enter (VS:8322).
  - **Recipe writes:** refused with 409 `update_required` on /reader, /showcase, /channel-hub, /design-studio and /config-core paths (BE/verseArch/shared/recipeCompatibilityGate.js:28,36-42,86-90; mounted VC:168).
- Their web command providers are still registered (FE/commands/providers/recipeProviderRegistry.js:25-46).
- **Scaffold Verses** (anime/car/tech) stay "Coming soon".

## 2. Command Panel

**How it opens**
- **Launcher:** `SelfVerseCommandLauncher`, mounted only for self_verse Verses (Verse.jsx:624,669,725), including the Hub's unavailable state. It emits `OPEN_COMMAND_PANEL` (FE/blocks/features/selfVerseCommandLauncher.jsx:110-112).
- **Activation in HEAD/mcc0n1:** only `pointerup` without a drag (:141-157), or Enter/Space on keydown (:190-192). **There is no `onClick`**, so a DOM `.click()`, or a screen-reader activation that sends no pointer events, does nothing.
- **Android `bc1d372e`:** the button's own click opens the panel, the keydown opener is removed, and the click that follows a drag is swallowed for 500 ms.
- **Label by tier:** an operator gets "Open Verse Command Panel" (puck label "Command"); everyone else gets "Open Verse menu" (:193; FE/commands/verseAuthority.js:853-885). Source says the launcher is never hidden for any tier, because Back is sealed (:869).
- **Placement:** a 44 px collapsed puck, top = safe-area top + 64 px (FE/selfVerseCommandLauncher.css:240-252; default :91-95). It has `touch-action:none` (:18), and its position is persisted and re-clamped on resize (:31,100-108).
- **Other openers:**
  - Cmd/Ctrl+K (Verse.jsx:393-402)
  - verseStripBlock.jsx:112, verseIdentityBlock.jsx:91, verseDrawerBlock.jsx:312,321
  - bottomTabsBlock.jsx:11 (opens Members)
  - Reader runtime (useReaderRuntime.js:796)
  - Hub switchboard and setup (SwitchboardRuntime.jsx:572; ChannelHubSetupChecklist.jsx:162-164)
  - a fresh creation (VN:1098)
  - any `EXIT_VERSE` raised outside the panel in a self-Verse, which opens the panel instead (VN:2289-2317)
- **Refused** when the manifest sets `commandPanel.enabled===false` (VN:3563-3566). Even then a disabled panel still shows Exit Verse (CPB:792-830).

**How it looks on the phone**
- Full-height modal inside the safe areas (VN:2296-2310; FE/verse.css:18361-18383).
- `role=dialog`, `aria-modal`, `data-tier` (CPB:841-854).
- The operator view autofocuses the search input (CPB:780-789). Escape closes it (CPB:783-786,847-850).
- Every tier gets Exit Verse and Close (CPB:888-905). The confirmation dialog marks its siblings inert (CPB:1138-1144).

**Tiers and roles**
- **Tiers:** visitor if not an insider; operator if the actor holds any capability beyond the member bundle; otherwise member (verseAuthority.js:849-865).
- **Built-in roles** (BE/verseArch/authority/verseAuthority.js:388-416):
  - **owner:** all capabilities
  - **mod:** adds member moderation, access management, moderation, resource management, analytics/diagnostics, recipe configuration and services view; it does **not** get ban or role assignment
  - **member:** view members, report, view resources, chat
  - **guest:** nothing
- At most 8 custom roles (:435). Withdrawn role spellings resolve to nothing (:364-372); an unknown role resolves to guest (:374).

| Section | Who sees it | What it controls, and where changes persist |
|---|---|---|
| Verse Home | All tiers. Member view is "You & this Verse", visitor view is "About this Verse" (FE/commands/commandPanelContract.js:34-42; CPC:28). | Leave this Verse (needs standing; confirmed) → `POST /rora/main/verses/leave` (commandPanelAudienceSections.jsx:236-252; BE/roraArch/mainController.js:1464). Report this Verse (:279). |
| Insights / Verse Logs | Needs `verse.settings.manage` (CPC:29-30) | `GET /verses/:id/admin/audit` (commandPanelInsightsSection.jsx:343; VC:337) |
| Resources | Insiders (CPC:31). Members see only their own (CPB:997). | `/verses/:id/resources` GET/POST: 1 file, 12 MiB, images/pdf/txt/md/csv/json. The picker has **no accept filter**, so wrong types are refused only by the server (commandPanelResourcesSection.jsx:401-406,642-647; BE/verseArch/resources/verseResourceRoutes.js:16-17; multer.js:51-65). |
| Recipe Controls | recipe/owner command groups (CPC:32) | **Hub:** room/channel forms → POST/PATCH/DELETE (DC:1386-1628; VC:397-410); access and invite links (DC:1629); access requests (DC:1639); member request access (DC:1386-1720). **Reader:** publishing/identity/report (DC:2354-2360). **Showcase:** publishing (DC:2626-2628). **Archive Verse:** canonical owner only, confirmed → `POST /verses/:id/archive` (commandPanelAudienceSections.jsx:326-345; lifecycle/verseLifecycleRoutes.js:31-36). |
| Members | Insiders (CPC:35) | Roster (`GET /members`); roles `GET`/`PUT /roles`, owner only; owner audit; actions: **owner** mute/unmute/kick/ban/set_role/unban, **mod** mute/unmute/kick (commandPanelMembersSection.jsx:236-287,416-417,468-469,493-494,507-513). Routes: moderate VC:645; roles governance/verseRolesRoutes.js:50; notes moderationRoutes.js:340. Inline Invite (CPB:977-981). |
| Moderation / Support / Analytics | Commands and services (CPB:991; serviceOutlet/serviceOutletRoutes.js:119) | Support is `not_applicable` for Hub, Reader and Showcase (DC:1932,2368,2636). |
| Design | Injected for operators who hold `settings.manage` (CPB:326-367) | Visuals `GET`/`POST /design/visuals`, owner only (commandPanelDesignSection.jsx:160,220; VC:321-335). Design Studio: bootstrap, targets, dry-run, apply (designStudio/designStudioRoutes.js:6-9). config-core mutations/rollbacks (configCoreRoutes.js:37-38). The owner patch accepts an allowlist only: recipe identity cannot change; slug and privacy are mirrored (VS:18025-18030,18078-18099; configCore/mutationCommandRegistry.js:37,83-86,152,171). |
| Setup | Operators | Tasks (commandPanelOperationalSections.jsx:109-114). An "Open" button appears only when a command matches the task's commandId or intent (:116-138,225-238). Marking done: `POST /setupTasks/:key/done` (VC:411). |
| Diagnostics | Embedded (CPC:39) | Read-only health view |

**Denial is a server rule, not a UI one.** Hidden sections (FE/commands/commandPanelContract.js:138-153) prove nothing. The server checks: owner config (VS:18025-18030), pins (VS:20875), design visuals (VC:321-322), roles PUT. Prove denials at the API tier.

## 3. Access and visibility

- **Visibility promises** (BE/verseArch/contracts/versePreviewAccess.js:1-4,12-19):
  - public: listed in the Library
  - unlisted: anyone with the link can read
  - invite_only/private: members, the owner, or a valid Verse-scoped invite. An invite alone shows only an "invitation" card (:20-28) and is never cached (:29-35).
- **Enter gate:** a Verse that is not active returns 404; an invite_only Verse without an active membership returns 403 `VERSE_INVITE_ONLY` (VS:7981-8003).
  - Any other entry **creates a per-Verse subaccount** (VS:8023-8040), so exploring an unjoined Verse is not write-free.
  - Other automatic writes: Reader presence, Showcase views and channel read marks (useReaderRuntime.js:1328; useShowcaseRuntime.js:404-416; VN:880).
- **Preview call to action** (FE/pages/VersePreviewPage.jsx:313-346): Enter, Join Verse, Accept invite, Request access, Requested, Coming soon, Dormant. Join calls `POST /rora/main/verses/join` (5/min; mainController.js:1458).
- **Invites:** create, list and revoke (VC:339-348). The invite link is absolute, `<link origin>/join/<token>` (VS:18780), and the panel uses it as the server returns it (VN:2169-2181). Accepting: `GET`/`POST /verses/join/:token` (FE/pages/InviteAcceptPage.jsx:41,107); a signed-out user is sent to `?next=` (:96-101); landing (:125-128).
- **Deep links** (FE/platform/urlPolicy.js:2-17), accepted on `app.rorasocial.com` and `rorasocial.com` (App.entitlements applinks):
  - `/verse/<slug>[/…]`
  - `/join/<token>`
  - `/showcase/<slug>`
  - `/main/<slug>/preview`
  - `/s/(post|verse-post|board|profile|tracker)/<id>[/<slug>]`
  - `/p/<43-char token>` opens in the browser (FE/platform/linkDelivery.js:19-28)
- **Query keys kept on links from the OS:** only invite, inviteToken, invite_token, room, channel, threadId and tab (urlPolicy.js:37-40). **Reader `section/topic/work` and Showcase `sw/series/work` are dropped** (readerRuntimeModel.js:116-142; showcaseRuntimeModel.js:51-75).
- **Blocked users:**
  - Reader and Showcase filter blocks in both directions (BE/verseArch/recipes/readerRuntimeService.js:476-477,886-894; showcaseRuntimeService.js:1476,1510).
  - Verse DM and chat sends return 403 `blocked_contact` (VS:9080,9178 DM; 10678 chat).
  - Unblock from `/verse-settings` → Blocked users (FE/main/verseSettings/VerseSettingsPage.jsx:47,491).
- **Age:** `applyContentAccess`/`guardSingleContent` withhold adult-marked content from minors, accounts with no birthday and anonymous viewers, and fail closed for them (BE/roraArch/services/contentAccessService.js:1-43,98,167). Applied to:
  - Reader list/detail/saved (readerRoutes.js:79,93,106)
  - Showcase wall/works (showcaseRoutes.js:134,146,194,206)
  - the Verse feed and single posts (VS:8403,11666,14246,16711)
  - The author's mark is `contentWarning` (contracts/contentWarning.js:23-43).
  - **Minor account 78 stays minor:** use it only as a viewer, never reclassify it.
- **Held and removed content:**
  - Post visibility is public, members or owner_only, and archived Reader works are hidden (BE/verseArch/shared/selfVerseVisibilityPolicy.js:4-63).
  - Held edits show a review notice: Reader (useReaderRuntime.js:580), Showcase (ShowcaseHost.jsx:388), Aesthetic (AestheticPhoneComposer.jsx:233,623-639).
  - Clearing held content is a server moderator action.

## 4. iPhone device-test matrix (iPhone 11, account 28 `iamnaym0ri`)

**Column codes**
- **Evidence:** WI = Safari Web Inspector DOM/console (the iMac can drive this), SS = screenshot, VO = owner VoiceOver transcript, NET = Web Inspector network.
- **OP:** does the owner need to physically act? (gestures, system pickers, share sheet, rotation, typing on the keyboard, Airplane Mode)
- **VO:** is VoiceOver needed?
- Text size and Reduce Motion can be set by the iMac through the accessibility-audit session.

**Existing Verses on 28 to use read-only:** `myarchive` (Reader), `caser` (Showcase), `chatc` (Channel Hub), `aesthetics` (built-in).
- 28's role in each is not recorded in the reports; read the `data-tier` attribute or the launcher's aria-label on entry.
- Entry records Verse activity, and the automatic writes in §3 apply.

**Controlled `[8B test]` Verses** (needed for every write test)
- Create one Reader, one Showcase and one Hub: describe each kind explicitly and keep **invite_only**.
- Respect the 10-per-hour generation limit. Each reroll reserves another slug.

| # | Surface | Steps on the iPhone | Expected (source) | Evidence | Acct | OP | VO |
|---|---|---|---|---|---|---|---|
| P1 | Build pin | Confirm the installed build is C1, that C1 contains `bc1d372e` (`git merge-base --is-ancestor`), and record hashes | Launcher has an `onClick` | builds receipt | – | N | N |
| P2 | Role/recipe map | Read-only `GET /verses/mine`, `/rora/main/verses/joined`, `/rora/main/verses/hub` in WI | Table of slug → recipeKey, role, visibility. Pick one each: joined-not-owned, owned, retired-recipe, recipe-less, invite-only-unjoined | WI JSON (no personal data) | 28 | N | N |
| P3 | Origin | Read `location.origin` in WI | Expected `capacitor://<RoraWebViewHost>` (capacitor.config.ts:18; SceneDelegate.swift:41-42). This grounds N1. | WI | 28 | N | N |
| A1 | Hub | `/main/verses`: Joined/Library/Owned/Create tabs; Library filter and search | `GET /verses/discover` (VersesSection.jsx:817). Shelves: Active, Public, Invite only, Coming soon (:368-372) | WI+SS | 28 | N | N |
| A2 | Hub at 135/200% text | Set XXXL, then AX3 | Known Hub tab clipping (I-2); recheck on C1 | SS+WI rects | 28 | N | N |
| A3 | Preview | Card → Preview verse; edge-swipe back | Call to action matches the Verse's state (VersePreviewPage.jsx:313-346); swipe-back works (:183) | SS | 28 | Y | N |
| A4 | Invite-only, not joined | Open its preview only | "Request access", no auto-join (:333; versePreviewAccess.js:18) | SS | 28 | N | N |
| B1 | Enter supported recipes | Enter myarchive, caser, chatc | No "Update needed"; `data-recipe-compatibility=supported` (VN:5991); launcher present | WI | 28 | N | N |
| B2 | Launcher, DOM click | `document.querySelector('[data-role="verse-command-launcher"]').click()` | **mcc0n1: nothing happens.** C1: `[data-role="command-panel"]` appears exactly once | WI | 28 | N | N |
| B3 | Launcher, touch | Tap; drag; collapse/expand; tap right after a drag | One open per tap; a drag never opens it; position persists (selfVerseCommandLauncher.jsx:31,141-157) | SS video | 28 | Y | N |
| B4 | Exit Verse | Panel → Exit Verse | Returns to the Main origin with scroll restored, otherwise `/main/verses` (VN:2318-2336) | WI+SS | 28 | N | N |
| B5 | VoiceOver: launcher and exit | Focus launcher → double-tap → reach Exit Verse → activate. Also Close and the two-finger Z scrub | Launcher announced as a button; focus lands on the input or the dialog (CPB:780-789); Exit leaves the Verse. Record whether HEAD works (WebKit may synthesize pointer events) | VO | 28 | Y | Y |
| B6 | No native back | Left-edge swipe in each recipe and in Aesthetic | Nothing happens: WKWebView swipe-back is off and no Verse uses `useSwipeBack` (only MainShell.jsx:2080, SettingsPage.jsx:843, MessagesSection.jsx:3850, VersePreviewPage.jsx:183) | SS video | 28 | Y | N |
| B7 | In-Verse back | Reader work → page back; Showcase work → wall; Hub channel → floor | Stays inside the Verse; stamped history entries pass the seal (VN:1007-1019) | WI | 28 | N | N |
| B8 | Aesthetic exit | Tap ✕ "Exit Aesthetic verse" | Origin or `/main/verses` (AestheticPhoneTopbar.jsx:35-39) | WI | 28 | N | N |
| B9 | Failed entry | Airplane Mode (confirm Wi-Fi off) → Enter | Try again / Leave Verse (VN:5925-5926). Leave goes to `/main/verses` (:784-790) | SS | 28 | Y | N |
| B10 | Universal link | Tap `https://app.rorasocial.com/verse/<slug>?work=<id>` in Notes, cold and warm | Opens in the app; `work` is dropped (urlPolicy.js:37-40); Exit goes to `/main/verses` | WI | 28 | Y | N |
| B11 | Retired recipe | Enter from the Hub, then from a universal link | Update needed + Back + "Open on the web" (in-app browser). From the link, Back may be absorbed (risk F7) | SS | 28 | Y | N |
| B12 | Recipe-less Verse | Enter one (from P2) | Renders; launcher present; chat attach shows the wide picker (F1) | WI | 28 | N | N |
| C1 | Reader title | Top of myarchive | **Carried defect:** title under the clock. `.rd-chrome` has 14 px padding and no top safe-area inset (FE/verse-reader-ink-archive.css:31-50); only the Focus bar handles it (verse-reader.css:1475-1478) | SS+WI rect | 28 | N | N |
| C2 | Reader reading | Archive/references/curator/archived/saved; a long work; Focus mode | Smooth scroll; the Focus bar clears the status bar | SS | 28 | N | N |
| C3 | Reader save | Save, then unsave | `PUT save` persists after re-entering (useReaderRuntime.js:1081) | WI | 28 | N | N |
| C4 | Reader owner (fixture) | New work → edit → feature → archive → restore → delete | Notices "Work published" / "Changes saved", or the review notice (:565-581); a 422 refusal is shown | SS | 28 | Y | N |
| C5 | Reader references | Add a PDF and a text file; try a HEIC from Files | 1 file, 12 MiB; HEIC refused (FE/platform/NativeFileInput.jsx:41-42) | SS | 28 | Y | N |
| C6 | Reader discussion | Comment, edit, delete on the fixture work | Field stays above the keyboard; held/refused shown | SS | 28 | Y | N |
| C7 | Reader share | Share → share sheet → Copy → paste in Notes (send nothing) | Should be an https site link. **Source risk: `capacitor://` link (N1)** | SS | 28 | Y | N |
| D1 | Showcase featured image | caser featured hero: inspect the `<img>` | A picture or the "unavailable" placeholder. **Carried defect:** alt text shows. Record src, `data-media-state`, `data-media-gated`, naturalWidth, and the network status (ShowcaseLayoutParts.jsx:53-61; ProtectedImage.jsx:37-53) | WI+NET | 28 | N | N |
| D2 | Showcase navigation | 5 destinations; open a work; back | Stays in the Verse; one view POST per work | SS | 28 | N | N |
| D3 | Showcase owner (fixture) | Add a work from Photos and from the camera; edit statement/series/year; feature; set visibility; delete | `POST`/`PATCH`/`DELETE` (useShowcaseRuntime.js:302-354); held → review toast | SS | 28 | Y | N |
| D4 | Showcase materials/discussion/share | Upload a PDF; comment; Share → Copy | 1 file, 12 MiB (showcaseRoutes.js:285-305). **Share link built from origin (N1)** (useShowcaseRuntime.js:384-396) | SS | 28 | Y | N |
| E1 | Hub presentation | chatc floor and channels; top of the screen | Switchboard; else unavailable + Retry + launcher (Verse.jsx:610-627); check the top bar against the status bar | SS | 28 | N | N |
| E2 | Hub send (fixture) | Text; send with the network dropped, then retry | Idempotent send; composer stays above the keyboard (verse-channel-hub.css:6313) | SS | 28 | Y | N |
| E3 | Hub attachment | A 9 MiB image, a PDF, an 11 MiB file, a second file | One staged file; anything over 10 MiB refused before upload | SS | 28 | Y | N |
| E4 | Hub owner tools (fixture) | Pin/unpin; create, edit and archive a room and a channel from Recipe Controls | Persists after re-entering; archive asks for confirmation (VC:397-422) | WI | 28 | Y | N |
| E5 | Hub profile and access | Edit own Verse identity (avatar); request channel access, owner resolves | profile/me; `accessRequests` POST/PATCH (VC:424-425) | SS | 28+30 | Y | N |
| E6 | Hub layouts | Stage Forward Rail / Community Map | Launcher at safe-area top + 6/8 px (selfVerseCommandLauncher.css:191-203) | SS | 28 | N | N |
| F1 | Aesthetic shell | All tabs plus Tracker/Boards/Activity; top and bottom bars | Renders; bars clear the notch and the home indicator | SS | 28 | N | N |
| F2 | Aesthetic compose (fixture) | One JPEG post → edit → delete | create/update/delete (VC:555-559); held notice | SS | 28 | Y | N |
| F3 | Aesthetic compose limits | Pick 7 photos; one iPhone `.mov`; a photo over 8 MiB | The UI allows 10 any-type files (AestheticPhoneComposer.jsx:63,406-420); the server takes 6 files of 8 MiB, mp4/webm only → **400 (N2)**. Record the message shown | SS | 28 | Y | N |
| F4 | Aesthetic messages | Existing 28↔30 Verse DM: 1 text; 2 images; a `.csv` via Choose File | **Two files → only the first is stored (F3)**; the `.csv` → 400 (F1) | SS+history | 28 (30 sees) | Y | N |
| F5 | Aesthetic boards/tracker | Fixture board: add a post, remove it, delete the board; tracker refresh | `/verses/boards…` (VC:672-684); tracker (VC:464-467) | WI | 28 | N | N |
| F6 | Aesthetic landscape | Rotate the phone | Tablet layout (VN:94-97). Messages then use `chatBlock` with the wide picker (F1); Exit is still reachable | SS | 28 | Y | N |
| G1 | Panel tiers | Owned fixture (operator), joined Verse (member), public unjoined Verse (visitor; entry side effect) | `data-tier` and the section list as in §2 | WI | 28 | N | N |
| G2 | Panel header and keyboard | Open as operator | Autofocus must not hide Exit/Close; the sheet stays inside the safe areas | SS | 28 | Y | N |
| G3 | Members and roles | Roster, audit, actions per role; create and delete a custom role (fixture) | `PUT /roles` persists; owner has 5 actions, mod has 3 | WI | 28(+30) | N | N |
| G4 | Invite | Members → Invite → share sheet → Copy; revoke | https `/join/<token>` from the server (VS:18780) | SS | 28 | Y | N |
| G5 | Design | Replace hero/background/search images and reposition; Design Studio dry-run → apply → revert | Persists after re-entering (VC:321-335; designStudioRoutes.js:6-9); no Design section for non-owners | SS | 28 | Y | N |
| G6 | Resources | Upload; list; member's "Your resources" | Picker has no accept filter → server refuses wrong types | SS | 28 | Y | N |
| G7 | Setup | Fresh Reader, Showcase and Hub fixtures | Hub steps have "Open". **Reader/Showcase steps may have no "Open" (N4).** A step shows Done only after the server confirms it | WI | 28 | N | N |
| G8 | Services/Diagnostics/Insights/Logs | Open each | Loading, empty and error states shown honestly | SS | 28 | N | N |
| G9 | Leave and Archive | Leave this Verse (in 30's fixture); Archive the owned fixture → restore from `/verse-settings` | Confirmed and persisted (commandPanelAudienceSections.jsx:236-252,326-345) | WI | 28+30 | N | N |
| G10 | Confirmation dialogs with VoiceOver | Archive confirmation; ban confirmation (fixture) | Focus is trapped; siblings are inert (CPB:1138-1144) | VO | 28 | Y | Y |
| H1 | Invite-only access | 30 invites → 28 taps the `/join/<token>` link | Invitation card → Accept → member (InviteAcceptPage.jsx:107-128) | SS | 28+30 | Y | N |
| H2 | Visibility change | Owner sets the fixture to unlisted, then public | Unlisted readable by link and not listed; public appears under "Public Verses" | WI | 28(+30) | N | N |
| H3 | Blocking | 28 blocks 30, then unblocks | 30's Reader/Showcase comments hidden; DM refused with 403 (§3) | SS | 28+30 | N | N |
| H4 | Age gate | A fixture work marked for adults, viewed as 78 | Withheld or placeholder; server/API tier unless the owner signs in as 78 | API | 78 | Y | N |
| H5 | Held content | A held fixture work → 30 cannot see it → server clears it | Matches §3 | SS+S | 28+30 | N | N |
| I1 | Text size 135/200% | Every recipe, Aesthetic and the panel | No clipped title or control; Exit Verse and Close stay visible | SS | 28 | N | N |
| I2 | Reduce Motion | Turn on | Launcher drift stops (selfVerseCommandLauncher.css:231); sheets fade instead of sliding | SS video | 28 | N | N |
| I3 | Landscape | Rotate in each recipe | At 896 px the non-phone CSS applies (`is-phone` is <600 px: verse.css:18315); content clears the notch side; launcher re-clamped | SS | 28 | Y | N |
| I4 | Keyboard | Hub composer, discussions, Aesthetic DM, panel forms, create flow | The focused field stays visible | SS | 28 | Y | N |
| I5 | Long content and media | Long Reader work, Hub history, Aesthetic video, large Showcase image | No clipping; video plays in stream mode (FE/platform/nativeMedia.js:7-11) | SS | 28 | Y | N |
| K1 | Create | Name/address check, privacy, 3 image slots, description → Generate → result → Enter → Setup | `POST /verses/generate` (VerseGenerateFlow.jsx:314); reroll discards the old Verse (:437-450) | SS | 28 | Y | N |
| K2 | Create: cancel/retry | Cancel; lose the network while it assembles; reroll | No unrecorded Verse is left behind; the error copy is honest | SS | 28 | Y | N |

**Cleanup**
- Record each fixture's verse_id and slug, plus every work, comment, resource, message, board, room and invite created.
- Archive each fixture from the panel (owner).
- Server deletes fixtures through its cleanup ledger.
- Restore text size, Reduce Motion, VoiceOver, orientation lock, and the launcher position keys.

**Second viewer**
- Account 30 is on the A16, so its rows need a joint window (Android drives it).
- Use account 54 only if access and the relationship already exist.

## 5. Carried flags (§7) and new source findings

| Flag | Current source status (file:line) | Owner | Reproducible on iPhone? |
|---|---|---|---|
| F1 Wide file accept in Verse chat | **Open.** `chatBlock.jsx:1581` accepts `image/*,video/*,audio/*,.doc…,.zip,.rar,application/*,text/*` with no type or size check (:728, :806, :827). `AestheticPhoneMessages.jsx:2008-2009` accepts `image/*,video/*,application/pdf,text/*` (multiple). The server takes 14 MIME types, 3 files of 12 MiB (multer.js:22-44,159). Main and Look Into already validate (MessagesSection.jsx:2438-2453; attachmentTypes.js:39-42). | A | **Yes:** Aesthetic portrait messages (a `.csv` → 400). The `chatBlock` picker appears in Aesthetic landscape and in recipe-less Verses. |
| F2 Route declares 4 files, parser takes 3 | **Fixed** in S-next `6b88d0c3` (deployed): VC:482,515 now use `CHAT_ATTACHMENT_LIMITS.files`=3. **New analogue (N2):** `/aesthetic/posts/create` and `/update` declare 10 files (VC:555,558), but the parser takes 6 files of 8 MiB, jpeg/png/webp/gif/mp4/webm (multer.js:13-20,138-142). The Aesthetic composer offers 10 files of any type, including iPhone `.mov` (AestheticPhoneComposer.jsx:63,406-420,875,961-965). | S (route) + A (client limits) | 4-file: no. N2: **yes** (F3) |
| F3 Legacy Verse routes persist only the first file | **Open.** VS:8993 (DM) and VS:10705 (chat) store only `uploadedFiles[0]`. `chatBlock` clamps to 1 file, but Aesthetic Messages sends every picked file and shows them all as sent (AestheticPhoneMessages.jsx:1207-1219,1433,1448,1471), so files 2-3 are lost silently and 4+ files get a 400. The contract says offer one file (phase8b-main-acceptance-attachment-contract-2026-10-05.md:28). | A (limit to 1) / S (persist all) | **Yes** (F4; needs a 28↔30 DM, which already exists) |
| F4 Look Into work-discussion attachments discarded | **Closed by design.** The server says `canSendMedia:false` (BE/roraArch/contracts/lookIntoCommunicationContract.js:30-50; lookIntoCommunicationService.js:300). Attach and GIF are disabled (MessagesSection.jsx:2400; MessageComposer.jsx:84-87,103-106); picks are refused with a notice (MessagesSection.jsx:2432-2436,2469-2472); a send never carries files (:2983-2984; lookIntoCommunication.js:210-219); drafts reset when the conversation changes (:1406-1415). Small accessibility gap: the disabled reason is only in `title`, so VoiceOver does not read it. | A | Check that the controls are disabled; data loss cannot be reproduced |
| F5 Group-avatar parser | **Open on the server, not reachable from the UI.** `uploadChat.single("avatar")` (mainController.js:1417,1419) accepts any chat MIME type (video, audio, pdf, text) as an avatar, and the service stores it unchecked (messagingService.js:1335-1340; a failure is swallowed at :1464-1469). Client pickers are image-only and type-checked (GroupCreateModal.jsx:71-78,147; GroupManageModal.jsx:310). This is a Main group feature; Verse DM groups have no avatar route (VC:496-498). | S | No (only by a crafted request) |
| F6 Command Panel click / VoiceOver | **Open in HEAD/mcc0n1:** no click handler (selfVerseCommandLauncher.jsx:181-195), and this launcher is the only way out (VN:980-1034; verseAuthority.js:869-876). **Fixed** by `bc1d372e` (Android branch), which reaches the iPhone with C1. | A | **Yes:** B2 (DOM click), B5 (VoiceOver) |
| F7 Supported exit/back | History is sealed (VN:980-1034). Exits: Exit Verse, the Aesthetic ✕, failed-entry "Leave Verse", Update-needed Back, and the Main-origin return (VN:575-587; FE/main/utils/deepLinkReturn.js:5,41). iOS has no back gesture or hardware back; Android hardware back calls `navigate(-1)`, which the seal absorbs (NativePlatformBridge.jsx:263-271). **Risk:** Update-needed Back uses `navigate(-1)` (VerseUpdateRequired.jsx:20-23), which the seal absorbs when there is no Main origin (for example a cold universal link), and that screen has no launcher (VN:5965-5984), so the user may be trapped. | A | **Yes:** B6-B11 (B11 needs a retired-recipe Verse) |
| N1 Share links built from `window.location.origin` | Reader share (useReaderRuntime.js:799-806), Showcase share (useShowcaseRuntime.js:384-396) and Aesthetic "Copy link" (AestheticPhonePostFocus.jsx:817-826) build the link from the page origin, which is `capacitor://…` on iOS and `https://localhost` on Android. The correct builder is `shareCanonicalLink`, which uses the site origin (FE/platform/native.js:29-33). | A | **Yes:** C7, D4 (no send needed) |
| N3 Reader/Showcase setup steps have no action | Their firstRunTasks use intents such as `OPEN_READER_*` and `SHOWCASE_*` with no commandId (DC:2403-2440,2672-2713), while their providers only emit `READER_RUNTIME_ACTION` / `SHOWCASE_RUNTIME_ACTION` (readerCommands.js:24; showcaseCommands.js:32), so `commandForSetupTask` finds no match. | A/S | Verify in G7 |

**iOS-native (owner I) items**
- None of the carried defects is iOS-native code. The fixes for Reader title clipping (no top safe-area inset), the launcher and share links are shared JS/CSS.
- **Native facts the lead must verify or record:**
  1. **No swipe-back.** The WKWebView back/forward gesture is off (Capacitor default; no override in `SceneDelegate.swift:31-122`) and the phone has no hardware back. This matches the sealed-Verse design, so record it rather than "fix" it.
  2. **Page origin.** `iosScheme 'capacitor'` plus the `RoraWebViewHost` override (capacitor.config.ts:18; SceneDelegate.swift:41-42) produces the origin that N1 uses (P3).
  3. **Safe areas are a CSS job.** `contentInset:'never'` (capacitor.config.ts:20) and `viewport-fit=cover` (vite.mobile.config.mjs:43) leave safe-area handling to CSS.
  4. **Text size reaches Verses.** The native text-size signal `rora:text-scale` (SceneDelegate.swift:66-74,151-155) must reach Verse surfaces (I1).
  5. **Landscape is allowed.** Info.plist allows landscape on iPhone, so Aesthetic switches to its tablet layout and self-Verses lose their phone CSS. Whether to lock orientation is a coordinator decision.
  6. **VoiceOver activation in WebKit** may synthesize pointer events, so record B5 before and after C1.
  7. **HEIC is refused before upload.** Choose File refuses HEIC (NativeFileInput.jsx:24-27,41-42); Photos picks arrive as JPEG.
