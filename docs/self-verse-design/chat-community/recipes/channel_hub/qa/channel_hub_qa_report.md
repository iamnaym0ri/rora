# Channel Hub Recipe — QA Report

**Date:** 2026-05-08
**Branch:** `phase11ux/chat-community`

---

## 1. Static checks

| Check | Result |
|-------|--------|
| `node --check compiler.cjs` | PASS |
| `node --check diversityCatalog.cjs` | PASS |
| `node --check templates/aesthetic_club.cjs` | PASS |
| `node --check validator.cjs` | PASS |
| `node --check behaviorContract.cjs` | PASS |
| `npm run build` (rora-frontend, vite) | PASS — 1985 modules transformed, 0 errors |

## 2. Compiler probe — recipe path

Input: `aesthetic_club` template, `archetype: 'chat_community'`, `recipe: 'channel_hub'`, `recipeStarter: 'topic_network'`. Output (probe script `/tmp/probe_channel_hub.cjs`):

```
verseType: self_verse
regionPolicy.shape: four_region_chat
regionPolicy.regions: topbar,rail,left,center,right
recipe.key: channel_hub
recipe.starter: topic_network
starterStructure.chatrooms: welcome,community,media
chatRooms (payload): Welcome,Community,Media
messages.layout.type: chat_hub
messages.regions: topbar,rail,left,center,right
messages.features: navbar@topbar | verseIdentity@topbar
                  | chatroomRail@rail | channelList@left
                  | channelStage@center | chatroomMembers@right
chat.unread present: true { mode: 'lastReadAt', perChannel: true,
                            perChatroomMute: true, perVerseMute: true }
chat.invite present: true
warnings: []
```

All expected fields present, no warnings, chatRooms cleanly drawn from the starter (no stray `main` placeholder).

## 3. Compiler probe — predefined-safety baseline

Input: same template, no `recipe` field, no `archetype`. Output:

```
verseType: self_verse  shape: three_region
recipe: null
chatRooms: [ { name: 'main', topic: '', is_private: false } ]
messages.layout.type: chat
```

`manifest.recipe === null`, region policy shape stays `three_region`, messages layout stays `chat`. No leakage from the recipe overlay into non-recipe self-verse builds.

## 4. Manual screenshots

Skipped this pass — Playwright isn't wired into the dev environment for this branch yet. The frontend builds cleanly, all new blocks resolve, and the layout switch correctly routes `chat_hub` to `ChatHubLayout`. A screenshot pass is queued for the channel-switching wiring follow-up so we can capture an interactive state with messages flowing through the composite channelKey.

## 5. Known-deferred (carried forward)

- Channel switching not yet driven by `routeState.activeChannelKey`. `SELECT_CHANNEL` is emitted but unhandled.
- Restriction enforcement is presentational only (see implementation report §2).
- No channel persistence table yet — composite channelKey bridge in use.
- Tablet channel-tab surface is TODO; ≤1024px breakpoint currently hides the channel column.

## 6. Sign-off

- Build: green.
- Compiler: green for both recipe and non-recipe paths.
- Predefined verses: not perturbed (manifest gates clean, CSS scoped, dispatcher untouched).
- Recipe is real (compiler-visible + manifest-visible), not a frontend-only branch.

---

## v2 addendum (2026-05-09)

The deferred items in §5 above are now resolved or reclassified. Authoritative report: [`channel_hub_v2_consolidated_report.md`](../reports/channel_hub_v2_consolidated_report.md).

| §5 deferred item                                         | v2 status                                                                  |
|----------------------------------------------------------|----------------------------------------------------------------------------|
| Channel switching not driven by `routeState`             | ✅ Resolved — `SELECT_CHANNEL` reducer + `channelStageBlock` re-render     |
| Restriction enforcement is presentational only           | ✅ Resolved — API enforces `read_policy` / `write_policy` / `posting_mode` |
| No channel persistence table                             | ✅ Resolved — `verse_chat_channels` migration applied to live DB           |
| Tablet channel-tab surface (≤1024px)                     | ⏸ Still deferred                                                            |

### v2 verification

- Migration applied to live Supabase project — see [`channel_hub_db_contract.md`](../references/channel_hub_db_contract.md).
- End-to-end mint loop run against the live database — see [`channel_hub_mint_acceptance.md`](./channel_hub_mint_acceptance.md).
- Frontend lint clean for v2 files (two pre-existing warnings in `verseNav.jsx` unrelated to v2 remain).
- Backend `node --check` clean for `verseModel.js`, `verseService.js`, `verseChatSendSchema.js`.

### v2 still deferred

- Playwright interactive QA + before/after screenshots — env not wired this branch.
- Per-channel unread counts (`chat.unread` declared but not computed).
- Owner-facing channel CRUD UI (RLS already restricts, settings surface not built).
- `suggestedChannels` consumer block.
- Tablet channel-tab surface (≤1024px).
