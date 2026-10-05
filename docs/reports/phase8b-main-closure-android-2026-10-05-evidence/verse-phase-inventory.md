# Verse-phase inventory (input for the next acceptance phase; nothing here was tested)

Read-only source survey of `rora-frontend/src` at commit `afab5962` plus existing reports. Purpose: list the shipped
Verse entry points reachable from Main, the recipe/layout catalogue as shipped, and the surfaces with no phone
evidence. **The broad Verse campaign (creation, recipe tools, layouts, roles, Command Panel) has NOT started and
nothing below is claimed as passed.** Main-side Verse rows (cards, entry/return, role-sensitive metadata) are in the
Main ledger.

Evidence keys: **ADT** = `docs/reports/mobile-phase-08b-android-device-testing.md`; **R3I** =
`docs/reports/phase8b-round3-ios-convergence-and-device-tests-2026-10-03.md`; **F-up** = server
`docs/reports/phase8b-followup-server-2026-10-03.md` and its `phase8b-followup-edit-gate-2026-10-03.md`.
File:line references are at commit `afab5962`.

## 1. Entry points from Main into Verses

| # | Entry point (Main surface) | Source | Destination | Phone evidence today |
|---|---|---|---|---|
| E1 | Verse Hub tab (dock star) → Joined / Library / Owned cards → **Enter verse** | `main/sections/VersesSection.jsx`; `main/utils/verseEntryPath.js` (manifest `defaultSurface`, else routes: messages > board > feed > explore > profile) | `/verse/:slug/:surface` | A16: tabs, swipes, Library filter, Create back/keyboard/image slots (ADT §6.9). Enter itself not itemized |
| E2 | Verse Hub card → **Preview verse** | `pages/VersePreviewRoute.jsx`, `main/utils/versePreviewRoute.js` | `/main/:verseName/preview` (+ "Exit Preview") | A16 PASS: swipe back preview → hub (ADT §6.9/6.10) |
| E3 | Verse Hub → **Create a Verse** (describe-first generation: name, description, ≤3 images, reroll, enter; then `openCommandPanelSetup`) | `pages/VerseGenerateFlow.jsx` (the only creation flow mounted; `VerseCreatorFlow.jsx` is not imported anywhere) | new self-Verse, Command Panel setup | A16: dialog Back/keyboard/image slots only. Generation never run on a phone |
| E4 | Verse Hub → **Outreach drafts** (mode switch in Create; panel) — capability-gated | `draftPreview/outreach/*`, `useOutreachCapability` | draft + `/p/:token` preview | not run |
| E5 | Verse Hub → Recommendations panel (Recommended for you / Dismissed) | `VersesSection.jsx`, `main/contracts/rendererRegistry.js` recommendation families | preview/enter | not run |
| E6 | Feed (Joined Verse Feed) card → **Enter verse**; count-only comment on Reader/Showcase/Atlas/Discovery cards → the work's discussion **in its Verse** (deliberate) | `main/sections/FeedSection.jsx`, renderer registry | `/verse/...` | iPhone PASS: generic card Comment → `/verse/rora-verse/feed` (R3I §5, `c3743048`) |
| E7 | Profile → Verse posts / Verse library (`ProfileVerseLibrary.jsx`), Verse activity | `main/profileLibrary/*`, `main/profileActivity/*` | post focus / Verse | Profile card header/layout PASS (ADT §6.12); entry not itemized |
| E8 | Overview (subaccount cockpit) → **Open panel**, **Enter verse**, Set as default, Pin/Unpin, **Deactivate** subaccount | `main/sections/OverviewSection.jsx:4101-4105` | Verse / panel | rail/panel animation PASS (ADT §6.10); actions not run |
| E9 | Top bar **Verse quick access** (pinned Verses) and **Verse settings drawer** (default Verse, pins) → `/verse-settings` | `main/MainShell.jsx` (VerseSettingsPanel), `pages/VerseSettings.jsx` | Verse / settings | not run |
| E10 | Messages → **Look Into** rail (Verse seats' conversations): `direct_message`, Channel Hub channel (`CHANNEL`), Reader/Showcase work discussion (`WORK_DISCUSSION`); composer **Enter Verse** when `canEnterVerse` | `main/messages/MessagesSection.jsx`, `lib/lookIntoCommunication.js`, `components/LookIntoNativeConversation.jsx` | Verse surface | A16: Look Into list latency measured (ADT §6.13); sending not run |
| E11 | Messages → shared post / shared board cards, deep-link prompt, **JoinVerseModal** (board invite) | `components/SharedPostCard.jsx`, `SharedBoardCard.jsx`, `SharedPostDeepLinkPrompt.jsx`, `JoinVerseModal.jsx`, `lib/sharedContentNavigation.js` | post/board in Verse, join | not run |
| E12 | Inbox → Verse invite (accept/decline), join request (approve/decline), member joined, Verse archived, Verse post like/comment/reply | `main/inbox/inboxEventRegistry.js`, `components/MainInboxItem.jsx` | Verse / item | not run |
| E13 | Links: `/verse/:verseName/*`, `/join/:token` (invite accept), `/s/:type/:id/:slug` (share landing), `/showcase/:verseSlug` (public, signed-out), `/main/:verseName/preview`, `/p/:token` (outreach preview; app hands it to the browser) | `main.jsx` routes, `platform/linkDelivery.js` | | iPhone `/p/:token` browser fallback PASS (R3I §5); others not run |
| E14 | Return to Main: in-Verse "Exit Verse" (`EXIT_VERSE` → `/main/verses`, `verseNav.jsx:786, 2326`), back/swipe, dock | `verseNav.jsx` | Verse Hub | not run (only the preview return) |

## 2. Recipes as shipped (`commands/providers/recipeProviderRegistry.js:38-46`)

| Recipe | Main Feed card (`main/contracts/rendererRegistry.js`) | Runtime / tools | Edit / write routes (edit gate, server F-up §5.1) | Layouts shipped | Phone evidence |
|---|---|---|---|---|---|
| Channel Hub | generic fallback | `blocks/features/channel-hub/` (Switchboard runtime, reliable send + staged attachments 1 × 10 MiB, setup checklist) | reliable send/stage (`attachmentRoutes.js:43`) | `communityMap`, `stageRail` (`presentation/layouts/`) | none |
| Hearth | generic fallback | `HearthRoomMaterials.jsx`, `useHearthCore.js` (inside the hybrid club lounge) | — | via hybrid club | none |
| Open Hours | generic fallback | `OpenHoursResourceMaterials.jsx`, `useOpenHoursCadence.js` (inside the hybrid club lounge) | — | via hybrid club | none |
| Reader | `ReaderWorkCard` | `blocks/features/reader/` (`ReaderComposer`, `useReaderRuntime.js`, reference shelf, discussion) | `PATCH /verses/:id/reader/works/:workId` → 422 `content_refused` / 200 `review.in_review`; client says "Changes saved." (`useReaderRuntime.js:573`) — A2.3 | roots: Broadsheet, Ink Archive, Reading Room | none |
| Showcase Wall | `ShowcaseWorkCard` | `blocks/features/showcase/` (composer, discussion, materials shelf) | `PATCH /verses/:id/showcase/works/:workId` (not re-screened; server R4) | roots: Cabinet, Home Rail, Promenade | none |
| Collection Atlas | `CollectionAtlasEntryCard` | `blocks/features/collection-atlas/` (`AtlasComposer`, ledger, section map, source cabinet) | `POST /verses/aesthetic/posts/update` (`AtlasComposer.jsx:23`, `collectionAtlasBlock.jsx:47`) — A2.3 | — | none. iMac a11y note: **Atlas has no comment UI** (product gap, owner) |
| Discovery Loop | `DiscoveryLoopSignalCard` | `blocks/features/discovery-loop/` (composer, detail, signals) | `POST /verses/aesthetic/posts/update` (`DiscoveryLoopComposer.jsx:25`, `discoveryLoopBlock.jsx:47`) — A2.3 | — | none. iMac note: **detail shows only a comment count** (product gap) |

Predefined (non-recipe) Verses (`main/utils/verseAvailability.js`): **aesthetics = live** (Aesthetic Phone shell `verses/aestheticPhone/*`: feed, explore, boards, messages, profile, settings, composer `AestheticPhoneComposer.jsx` → `/verses/aesthetic/posts/update` (`:60`) — A2.3; tracker; tablet grunge messages); **anime, car, tech = scaffold → "Coming soon"** (tech still has `TechPostCard` and tech Look Into/hero/cockpit widgets). Other in-Verse editors that hit the same update route: `verseNav.jsx:5123` (`updateEndpoint`).

## 3. Layout presets and builder families (`verseBuilderCatalog.js`)

- Surfaces: Feed, Messages, Board, Profile, Settings.
- Shell presets: Minimal, Editorial, Dense Command, Gallery, Social Dark, Soft Community.
- Builder families (layoutPreset): Media Social (three_region), Boards / Collections (three_region), Chat Community (three_region), Editorial / Journal (one_region), Gallery / Showcase (one_region), Hybrid Club (three_region).
- Verse runtime routes (`verseNav.jsx:6011-6054`): `/`, `feed`, `explore`, `messages`, `profile`, `profile/:id`, `aesthetic/:id`, `news`, `watchlist`, `art`, `board`, `viewProfile`, `viewBoard`, `series/:seriesId`, `project/:projectId`, `project/new`, `settings`; tablet aesthetic variants fold several into `feed`.
- Postponed: `_postponed_avatar3d` (not shipped behaviour to test).

## 4. Command Panel (owner management)

- Entry: `SelfVerseCommandLauncher` (`Verse.jsx:624, 669`, self-Verses only) emits `OPEN_COMMAND_PANEL`; `verseStripBlock.jsx:111` `openCommandPanel`; fresh creation lands with `openCommandPanelSetup` (`VerseGenerateFlow.jsx:458, 470`); `actionSheetBlock.jsx` embeds `CommandPanelBlock`.
- Sections (`blocks/features/commandPanel*.jsx`): control surface, audience, design (design studio runtime host), insights, members, operational, resources, resource packs, services, telemetry (+ sections), diagnostics, window picker; `ownerSetupBlock.jsx`, `restrictedComposerBlock.jsx`, `memberListBlock.jsx`.
- Phone evidence: **none** on either phone.

## 5. Known untested surfaces and open items to carry into the Verse phase

1. Verse creation (generation, reroll, recovered creation, enter) and Command Panel setup: never run on a phone.
2. Every recipe tool and composer above (Reader, Showcase, Atlas, Discovery Loop, Aesthetic Phone, Channel Hub send/stage, Hearth, Open Hours): Phase 6 matrix says source/bundle evidence only; no physical-phone evidence.
3. Edit gate on Verse edits: client feedback for 200 `review.in_review` and 422 `content_refused` is Main-round work (A2.3); the Verse phase must re-verify it per recipe, and caption-only edits being held ~1–2 min (owner default kept).
4. Recipe-metadata text screening (Reader title/excerpt, Atlas title, Discovery Loop caption/title, Showcase title/description): server work this round; client handling of the resulting 422 per recipe is untested.
5. Server F-2 (pre-existing): Reader/Showcase RPCs raise on stale-write refusals → client sees 500 "Reader request failed." instead of a conflict message.
6. Moderator Clear/Restore race (server, this round) and held-media review — server/portal; phone-visible effect (held post hidden from others) belongs to the edit-gate retest with a designated moderator.
7. Look Into: Channel Hub target 1 × 10 MiB images/pdf/text vs the Messages composer's 12 MiB/any-type pick (see `dm-attachment-parity.md`); work-discussion target is text-only; Look Into sends are not idempotent (lost response → manual retry may duplicate); Verse-runtime `/verses/dm/message` and `/verses/chat/send` declare 4 attachments while the parser takes 3.
8. Role-sensitive metadata: Owned-tab stats (Stats, Weekly traffic, Members, Rooms, Public likes), founding badge, invite-only, coming-soon, Look Into capabilities (`canEnterVerse`, `canSendMedia`), non-member vs member vs owner views — no second-viewer evidence.
9. Public/signed-out Verse surfaces: `/showcase/:verseSlug`, `/s/...` share landing, `/join/:token` — not run on phones.
10. Scaffold Verses (anime/car/tech) must stay "Coming soon" and unenterable (`isVerseRouteAuthorized`); not checked on phones.
11. Accessibility inside Verses (TalkBack/VoiceOver) — not run anywhere.
