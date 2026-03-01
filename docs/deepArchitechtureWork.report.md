# Rora Main Redesign — Foundation Pass Report

## 1. New Contracts/Systems Introduced

### Backend (`backend-logic/roraArch/contracts/`)
| File | Purpose |
|------|---------|
| `contentPacket.js` | Joined-verse content packet contract with builder + validator |
| `rendererRegistry.js` | Renderer registry mapping verse/packet/variant to render metadata |
| `lookIntoContract.js` | "Look Into" verse message summary contract with builder + sorter |
| `verseMetadataRegistry.js` | Verse metadata registry backed by `verse_metadata` DB table with cache |
| `statePanelRegistry.js` | Per-verse state panel registry for Overview detail box |
| `profilePrivacy.js` | Profile aggregation + privacy rules (visibility levels, viewer relations) |
| `presenceContract.js` | Presence system with status definitions, heartbeat, batch queries |
| `connectorContract.js` | Connector foundation with catalog, linkage, activity recording |
| `subaccountCockpit.js` | Subaccount cockpit with snapshot cards, slot semantics, deactivation |
| `index.js` | Central barrel export |

### Backend Services (`backend-logic/roraArch/services/`)
| File | Purpose |
|------|---------|
| `verseLikeService.js` | Toggle/query public verse likes as popularity + recommendation signal |
| `lookIntoService.js` | Aggregates per-verse DM unread counts + last message previews |
| `contentDeliveryService.js` | Transforms verse posts into content packets for joined-verse feed |

### Frontend (`rora-frontend/src/main/contracts/`)
| File | Purpose |
|------|---------|
| `contentPacket.js` | Frontend mirror of packet contract with sort/nav helpers |
| `rendererRegistry.js` | Frontend renderer registry with component mapping placeholder |
| `verseMetadata.js` | Static verse metadata fallback + server merge helper |
| `statePanelRegistry.js` | Frontend mirror of panel registry |
| `index.js` | Central barrel export |

### Database (6 migrations applied)
| Migration | Tables/Columns |
|-----------|---------------|
| `add_verse_metadata_table` | `verse_metadata` table with 4 seed rows |
| `add_verse_likes_table` | `verse_likes` table (user_id + verse_key PK) |
| `add_user_presence_table` | `user_presence` table |
| `add_user_connectors_table` | `user_connectors` + `connector_activity` tables |
| `add_subaccount_cockpit_columns` | `verse_sub_accounts` → `is_default`, `is_pinned`, `display_slot`, `deactivated_at`, `last_active_at`, `created_at` |
| `add_profile_privacy_columns` | `user_profiles` → `background_image`, `privacy_settings` JSONB |

### New API Endpoints (added to `mainController.js`)
| Method | Route | Service |
|--------|-------|---------|
| GET | `/feed/joined-verses` | Content packet delivery |
| GET | `/messages/look-into` | Look Into summaries |
| POST | `/verses/like` | Toggle verse like |
| GET | `/verses/likes` | User's verse likes |
| GET | `/verses/metadata` | All verse metadata |
| GET | `/verses/metadata/:verseKey` | Single verse metadata |
| GET | `/verses/browse` | Browsable verses |
| GET | `/cockpit` | Subaccount cockpit data |
| POST | `/cockpit/default` | Set default subaccount |
| POST | `/cockpit/pin` | Toggle pin |
| POST | `/cockpit/deactivate` | Deactivate subaccount |
| POST | `/cockpit/reactivate` | Reactivate subaccount |
| POST | `/cockpit/slots` | Update slot order |
| GET | `/panels/:verseKey` | Verse state panels |
| GET | `/panels` | Full panel registry |
| POST | `/presence/heartbeat` | Presence heartbeat |
| POST | `/presence/status` | Set presence status |
| GET | `/presence/:userId` | Get user presence |
| POST | `/presence/batch` | Batch presence query |
| GET | `/connectors` | User's linked connectors |
| POST | `/connectors/link` | Link connector |
| POST | `/connectors/unlink` | Unlink connector |
| GET | `/connectors/activity` | Connector activity |
| GET | `/connectors/catalog` | Connector catalog |
| GET | `/profile/:userId` | Aggregated profile with privacy |

---

## 2. Joined-Verse Feed Packet Work

**Contract:** `contentPacket.js` defines the full packet shape:
- `VerseIdentity` — verseKey, verseName, fontClass, accentColor, iconUrl
- `ContentIdentity` — contentId, contentType, subaccountId, authorUsername, authorPfp
- `PacketPayload` — text, media[], stats, actions[], extra (verse-specific)
- `NavigationTarget` — verseKey + surface + params for deep-linking
- `PacketMeta` — createdAt, relevanceScore, feedCategory, fromFriend

**Delivery Service:** `contentDeliveryService.js` fetches verse posts from all joined verses, enriches with user data and friend status, and packages into content packets. Supports pagination via `before` cursor.

**Frontend:** `contentPacket.js` mirrors the contract with `sortPackets()` (friends-first option) and `buildNavIntent()` for verse navigation.

---

## 3. Renderer Registry Foundation Work

**Backend:** `rendererRegistry.js` implements a priority-based resolver:
1. Exact match (verseKey + packetType + renderVariant)
2. Verse + type match
3. Universal + type + variant match
4. Universal + type match
5. Absolute fallback (GenericPacketCard)

Pre-registered renderers: GenericPacketCard, GenericCompactCard, GenericWidgetCard, GenericMediaCard, GenericHeroCard, GenericActivityCard, AestheticPostCard, AestheticMediaCard, VerseSummaryWidget.

**Frontend:** `rendererRegistry.js` mirrors the resolver + provides `RENDERER_COMPONENTS` map placeholder for the UI pass to populate with actual React components.

---

## 4. Verse Message Summary / Look Into Work

**Contract:** `lookIntoContract.js` defines `LookIntoSummary` shape:
- verseKey, verseName, fontClass, accentColor, iconUrl
- subaccountId, unreadCount, lastMessage (senderName, body, sentAt, threadTitle)
- navTarget (verseKey + "messaging" surface)
- hasUnread boolean for priority sorting

**Service:** `lookIntoService.js` aggregates across all joined verses:
1. Fetches user's active verse subaccounts
2. For each, queries dm_members → dm_threads
3. Counts unread (messages from others), extracts last message preview
4. Enriches with verse metadata
5. Returns sorted (unread first → count desc → recency)

---

## 5. Verse Metadata Registry Work

**DB Table:** `verse_metadata` with columns: verse_key (PK), display_name, description, font_class, hero_image_url, hero_background_url, icon_url, accent_color, status, popularity_score, member_count, like_count, recommendation_weight, browse_metadata (JSONB), joined_metadata (JSONB), display_metadata (JSONB), fallback_config (JSONB).

Seeded with: aesthetics (beta), tech (coming_soon), anime (coming_soon), car (coming_soon).

**Backend Registry:** `verseMetadataRegistry.js` provides:
- 5-minute in-memory cache layer
- `getAllVerseMetadata()`, `getVerseMetadata(key)`, `getVerseMetadataBatch(keys)`
- `getBrowsableVerses()` (active + beta)
- `updateVerseMetadata()` with cache invalidation
- `incrementVerseLikeCount()` / `decrementVerseLikeCount()`
- `refreshMemberCounts()` from verse_sub_accounts
- `resolveAsset()` with fallback config

**Frontend:** Static `VERSE_METADATA` fallback + `getVerseDisplayMeta()` that merges server data.

---

## 6. Subaccount Cockpit / State Panel Work

### Cockpit (`subaccountCockpit.js`)
- States: active, pinned, default, deactivated
- `MAX_VISIBLE_SLOTS = 4` with overflow drawer
- `buildCockpitData(userId)` returns `{ visible, overflow, deactivated }` snapshots
- Each snapshot includes: verse metadata, profileData, state flags, lastActiveAt, panels
- Sorting: default → pinned → most recently active
- Actions: `setDefault()`, `togglePin()`, `deactivateSubaccount()`, `reactivateSubaccount()`, `updateSlotOrder()`, `touchSubaccountActivity()`

### State Panels (`statePanelRegistry.js`)
Each verse declares panels with: panelKey, label, icon (Lucide), dataSourceKey, render capability (layout, supportsPreview, supportsBadge, supportsExpand, expandTarget), displayOrder.

Defined for all 4 verses:
- **Aesthetics:** feed, messages, activity, boards, tracker
- **Anime:** feed, messages, activity, watchlist, art
- **Tech:** feed, messages, activity, projects, discussions
- **Car:** feed, messages, activity, discovery, spotlight

API: `getPanelsForVerse()`, `getPanel()`, `verseSupportsPanel()`, `getBadgeablePanels()`, `registerVersePanels()` (dynamic).

---

## 7. Profile / Privacy Foundation Work

**Privacy Rules** (`profilePrivacy.js`):
- Visibility levels: public, friends, self, hidden
- Default privacy settings stored as JSONB on `user_profiles.privacy_settings`
- `getViewerRelation()` determines self/friend/outsider
- `isFieldVisible()` checks field against viewer relation + privacy settings

**Defaults match spec:**
- Saved content: friends
- Friends activity: self only
- Friend list: friends
- Online status: friends
- Joined verse count: public
- Subaccount count: public
- Content count: public
- Banner/background: public

**Profile Aggregation:**
- `buildAggregatedProfile()` produces a privacy-filtered profile view
- Includes: core (always), publicCounts, banner, savedContent, friends, presence, activity widgets
- Activity widgets: verseActivity, connectorActivity, friendsActivity (self-only)

**DB:** Added `background_image` and `privacy_settings` JSONB to `user_profiles`.

---

## 8. Presence / Connector Foundation Work

### Presence (`presenceContract.js`)
- Statuses: active, idle, inactive, dnd, offline
- Thresholds: idle = 5min, inactive = 30min, offline = 1hr
- DND is user-set and always respected
- `heartbeat(userId)` — upserts active status
- `setStatus(userId, status, customStatus)` — explicit status set
- `getPresence(userId)` — derives status from heartbeat timestamps
- `getPresenceBatch(userIds)` — batch query for friend lists
- `goOffline(userId)` — called on logout/session end

**DB:** `user_presence` table (user_id PK, status, custom_status, last_heartbeat_at, last_active_at).

### Connectors (`connectorContract.js`)
- Types: spotify, gaming, social, custom
- `CONNECTOR_CATALOG` defines known connectors with metadata (displayName, icon, activityTypes, status)
- All connectors currently `status: "planned"`
- `linkConnector()` / `unlinkConnector()` — account linkage
- `getUserConnectors()` — list linked connectors
- `recordActivity()` — log activity events
- `getRecentActivity()` — fetch for profile widget
- `buildActivitySlots()` — groups activity by connector for widget rendering

**DB:** `user_connectors` (linkage) + `connector_activity` (event log).

---

## 9. Main ↔ Verse Relationship Changes

**Strengthened boundaries:**

1. **Content packet delivery** — Verse content enters Main only through `contentDeliveryService.js` → `contentPacket.js` contract. Main never queries verse-internal tables directly for feed rendering.

2. **Unread summary boundary** — `lookIntoService.js` reads verse DM tables (`dm_threads`, `dm_members`) through a clean summary contract. Main gets `LookIntoSummary` objects, not raw verse thread data.

3. **Verse metadata alignment** — Both backend and frontend use `verseMetadataRegistry` as the single source of truth for verse identity, display, and capability metadata. No more scattered verse name/config hardcoding.

4. **Subaccount sharing** — Cockpit system reads `verse_sub_accounts` through `subaccountCockpit.js` contracts, enriches with verse metadata, and presents normalized snapshots. Verse internals (profiledata, acc_settings) are passed through but not interpreted by Main.

5. **Main as control plane / Verse as experience plane** — New routes are all under `/rora/main/`. Verse-internal behavior is untouched. The renderer registry ensures Main renders verse content through its own components, selecting rendering strategy via the registry rather than importing verse components.

---

## 10. What the Next Codex UI Pass Should Execute

The next pass can consume these foundations directly:

### Joined-Verse Feed
- Build `GenericPacketCard`, `GenericMediaCard`, `AestheticPostCard` React components
- Wire `RENDERER_COMPONENTS` map in frontend `rendererRegistry.js`
- Create `JoinedVerseFeedSection` that calls `GET /feed/joined-verses` and renders packets
- Implement pagination (before cursor), friends-first sorting toggle

### Friends Corner
- Build `FriendsCornerSection` using Main-native friend content
- Query `GET /posts` filtered to friends + empty state logic per spec
- No verse content in Friends Corner

### Look Into Panel
- Build `LookIntoPanel` component in Messages section
- Call `GET /messages/look-into`, render verse-styled widgets
- Implement verse entry flow (click → navigate into verse messaging)

### Verse Hub Redesign
- Use `GET /verses/metadata` for hero images, backgrounds, descriptions
- Use `GET /verses/browse` for browse mode
- Wire verse likes (`POST /verses/like`, `GET /verses/likes`)
- Build recommendation widgets using existing `/verses/recommendations` + metadata

### Overview / Cockpit
- Use `GET /cockpit` for subaccount snapshots
- Build cockpit constellation layout with visible/overflow/deactivated sections
- Wire slot reordering (`POST /cockpit/slots`)
- Wire deactivate/reactivate flows
- Build right-side detail box using `GET /panels/:verseKey`

### Profile Redesign
- Use `GET /profile/:userId` for privacy-filtered aggregated profiles
- Build banner/background surfaces with blur
- Wire content/saved toggle
- Build activity widgets (verse, connector, friends)
- Implement self vs outsider view differences

### Shell Chrome
- Build top bar and bottom nav overlays
- Wire presence heartbeat on app mount (`POST /presence/heartbeat`)
- Wire presence display in friend lists (`POST /presence/batch`)
- Dual settings entry points (Main settings + Verse settings)

### Connector Widgets
- Use `GET /connectors/catalog` for connector UI
- Build link/unlink UI (foundation only, no actual OAuth)
- Display activity slots on profile

---

## 11. Intentionally Deferred Areas

| Area | Reason | Foundation Status |
|------|--------|-------------------|
| Final UI components | Out of scope for this pass | Contracts + registries ready |
| Full VC implementation | Foundation-only scope | Backend contracts + DB tables ready |
| Real connector OAuth | Requires external API setup | Catalog + linkage tables + activity contract ready |
| Full live presence (WebSocket) | HTTP heartbeat foundation only | Heartbeat + batch query + status derivation ready |
| ML/recommendation engine | Not in scope | Existing recommendation service + like signal wired |
| Verse monolith cleanup | Explicitly disallowed | No changes to verseArch internals |
| Aesthetic Verse destabilization | Explicitly disallowed | Only read verse data through boundary contracts |
| Hard delete for subaccounts | Deferred/high-friction by spec | Deactivate flow implemented, hard delete not exposed |
| Content save/bookmark system | Needs separate design | `savedContent` slot exists in profile aggregation |
