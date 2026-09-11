// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: mixed (shared registry with predefined-only entries)
// Policy: Block registry mapping `feature.type` → component. Mixes generic core blocks (feed/chat/navbar/settings/posts/verseIdentity/...), generic overlays, and predefined-aesthetics-specific blocks (grunge/anime/tech/car).
// Future-phase repair: Phase 6 (behavior modules) — module-driven redesign so block registration is per-module rather than centralized; predefined-aesthetics groups become predefined-owned modules.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

// CORE
import FeedBlock from "./features/feedBlock.jsx";
import ChatBlock from "./features/chatBlock.jsx";
import NewsBlock from "./features/newsBlock.jsx";
import VerseSettingsBlock from "./features/settingsBlock.jsx";
import PostsBlock from "./features/postBlock.jsx";
import MessagingBlock from "./features/messageBlock.jsx";
import AestheticDiscoveryBlock from "./features/aestheticDiscovery.jsx";
import AestheticProfileCanvasBlock from "./features/aestheticProfileCanvas.jsx";
import AestheticFeedBlock from "./features/grunge/aestheticFeedBlock.jsx";
import AestheticGuidanceBlock from "./features/aestheticGuidanceBlock.jsx";
import NavbarBlock from "./features/navBarBlock.jsx";
import VerseIdentityBlock from "./features/verseIdentityBlock.jsx";
import VerseDrawerBlock from "./features/verseDrawerBlock.jsx";
import VerseReaderBlock from "./features/verseReaderBlock.jsx";
import VerseWatchBlock from "./features/verseWatchBlock.jsx";
import ChatLobbyBlock from "./features/chatLobby.jsx";
import DiscoverRoomsBlock from "./features/discoverRooms.jsx";
import DmThreadsBlock from "./features/dmThreadBlock.jsx";
import DmEmptyBlock from "./features/dmEmptyBlock.jsx";
import ChatRoomMembersBlock from "./features/chatroomMembersBlock.jsx";
import ExploreBlock from "./features/exploreBlock.jsx";

// CHANNEL HUB (PHASE 11UX recipe — v2 core + default skin)
import ChatroomRailBlock from "./features/chatroomRailBlock.jsx";
import ChannelListBlock from "./features/channelListBlock.jsx";
import ChannelStageBlock from "./features/channelStageBlock.jsx";
import OwnerSetupBlock from "./features/ownerSetupBlock.jsx";
import ChannelEmptyStateBlock from "./features/channelEmptyStateBlock.jsx";
import VerseStripBlock from "./features/verseStripBlock.jsx";
import MemberListBlock from "./features/memberListBlock.jsx";
import RestrictedComposerBlock from "./features/restrictedComposerBlock.jsx";
import SuggestedChannelsBlock from "./features/suggestedChannelsBlock.jsx";
import ActionSheetBlock from "./features/actionSheetBlock.jsx";
import CommandPanelBlock from "./features/commandPanelBlock.jsx";
import DesignStudioRuntimeHost from "./features/designStudioRuntimeHost.jsx";
import ChannelTopTabsBlock from "./features/channelTopTabsBlock.jsx";
import ChannelPillsBlock from "./features/channelPillsBlock.jsx";
import BottomTabsBlock from "./features/bottomTabsBlock.jsx";

// HYBRID CLUB (PHASE 8A recipe — single-room soft-presence shell)
import HybridClubLoungeBlock from "./features/hybridClubLoungeBlock.jsx";

// READER (editorial_journal.reader recipe — publishing archive shell)
import ReaderArchiveBlock from "./features/readerArchiveBlock.jsx";

// SHOWCASE WALL (gallery_showcase.showcase_wall recipe — Phase 2 shell)
import ShowcaseWallBlock from "./features/showcaseWallBlock.jsx";

// COLLECTION ATLAS (boards_collections.collection_atlas recipe - Phase 2 shell)
import CollectionAtlasBlock from "./features/collectionAtlasBlock.jsx";

// DISCOVERY LOOP (media_social.discovery_loop recipe — Phase 3 Signal Room shell)
import DiscoveryLoopBlock from "./features/discoveryLoopBlock.jsx";

// OVERLAYS
import RoomRulesOverlay from "./features/overlays/roomConfirm.jsx";
import UserDisplayOverlayBlock from "./features/overlays/userDisplayOverlayBlock.jsx";
import PostCurationBlock from "./features/overlays/postCuration.jsx";
import ActivityOverlayBlock from "./features/overlays/activityBlock.jsx";
import AestheticProfileExpandedBlock from "./features/grunge/AestheticProfileExpandedBlock.jsx";
import BoardCreationBlock from "./features/overlays/boardCreation.jsx";
import AestheticTrackerOverlay from "./features/overlays/aestheticTrackerOverlay.jsx";

// GRUNGE
import GrungeBoardBlock from "./features/grunge/grungeBoardBlock.jsx";
import AestheticProfileBlock from "./features/grunge/AestheticProfile.jsx";
import OutfitRegistryBlock from "./features/grunge/outfitRegistryBlock.jsx";
import PostFocusBlock from "./features/grunge/postFocusBlock.jsx";
import SeedAssetFocusBlock from "./features/grunge/seedAssetFocusBlock.jsx";
import AestheticTabletMessagesBlock from "./features/grunge/aestheticTabletMessagesBlock.jsx";
import AestheticTabletBoardBlock from "./features/grunge/aestheticTabletBoardBlock.jsx";
import AestheticTabletViewerBlock from "./features/grunge/aestheticTabletViewerBlock.jsx";
import AestheticTabletViewProfileBlock from "./features/grunge/aestheticTabletViewProfileBlock.jsx";
import AestheticTabletViewBoardBlock from "./features/grunge/aestheticTabletViewBoardBlock.jsx";

// ANIME
import AnimeTasteProfilerBlock from "./features/anime/animeTasteProfileBlock.jsx";
import AnimeSeriesHubBlock from "./features/anime/animeSeriesHubBlock.jsx";
import AnimeArtBlock from "./features/anime/animeArtBlock.jsx";
import WatchlistBlock from "./features/anime/wachlistBlock.jsx";

// TECH
import TechInterestProfilerBlock from "./features/tech/techInterestProfilerBlock.jsx";
import TechLevelGateBlock from "./features/tech/techLevelGateBlock.jsx";
import TechLongformFeedBlock from "./features/tech/techLongFormFeedBlock.jsx";
import TechLiveDiscussionBlock from "./features/tech/techLiveDiscussionBlock.jsx";
import TechProjectPanelBlock from "./features/tech/techProjectPanelBlock.jsx";
import TechPanelBlock from "./features/tech/techPanelBlock.jsx";

//CAR
import CarDiscoveryBlock from "./features/car/carDiscovery.jsx";
import CarSpotlightBlock from "./features/car/carSpotLight.jsx";

const blockPayload = {
  // Core 
  feed: FeedBlock,
  chat: ChatBlock,
  news: NewsBlock,
  settings: VerseSettingsBlock,
  verseSettings: VerseSettingsBlock,
  verseIdentity: VerseIdentityBlock,
  verseDrawer: VerseDrawerBlock,
  verseReader: VerseReaderBlock,
  verseWatch: VerseWatchBlock,
  aestheticDiscovery: AestheticDiscoveryBlock,
  aestheticProfileCanvas: AestheticProfileCanvasBlock,
  aestheticGuidance: AestheticGuidanceBlock,
  posts: PostsBlock,
  messages: MessagingBlock,
  navbar: NavbarBlock,
  chatLobby: ChatLobbyBlock,
  discoverRooms: DiscoverRoomsBlock,
  dmThreads: DmThreadsBlock,
  dmEmpty: DmEmptyBlock,
  chatroomMembers: ChatRoomMembersBlock,
  explore: ExploreBlock,

  // Channel Hub recipe (PHASE 11UX v2)
  chatroomRail:        ChatroomRailBlock,
  channelList:         ChannelListBlock,
  channelStage:        ChannelStageBlock,
  ownerSetup:          OwnerSetupBlock,
  channelEmptyState:   ChannelEmptyStateBlock,
  verseStrip:          VerseStripBlock,
  memberList:          MemberListBlock,
  restrictedComposer:  RestrictedComposerBlock,
  suggestedChannels:   SuggestedChannelsBlock,
  actionSheet:         ActionSheetBlock,
  // PHASE 11UX Phase 4 — Adaptive Verse Command Panel primitive. Mounted
  // through the actionSheet sheet registry (sheet: "commandPanel") for
  // overlay parity, but also registered here so a Verse can host the
  // panel directly if it ever needs to render it inline.
  commandPanel:        CommandPanelBlock,
  // DS-R4 sanctioned production edge. This host is intentionally tiny; the
  // Studio implementation remains behind its React.lazy import.
  designStudioRuntime: DesignStudioRuntimeHost,
  channelTopTabs:      ChannelTopTabsBlock,
  channelPills:        ChannelPillsBlock,
  bottomTabs:          BottomTabsBlock,

  // Hybrid Club recipe (PHASE 8A — Hearth / Open Hours single-room shell)
  hybridClubLounge:    HybridClubLoungeBlock,

  // Reader recipe (editorial_journal.reader)
  readerArchive:       ReaderArchiveBlock,

  // Showcase Wall recipe (gallery_showcase.showcase_wall)
  showcaseWall:        ShowcaseWallBlock,

  // Collection Atlas recipe (boards_collections.collection_atlas)
  collectionAtlas:     CollectionAtlasBlock,

  // Discovery Loop recipe (media_social.discovery_loop)
  discoveryLoop:       DiscoveryLoopBlock,

  // Overlays
  roomRulesOverlay: RoomRulesOverlay,
  userDisplay: UserDisplayOverlayBlock,
  postCuration: PostCurationBlock,
  activity: ActivityOverlayBlock,
  aestheticProfileExpanded: AestheticProfileExpandedBlock,
  boardCreation: BoardCreationBlock,
  aestheticTrackerOverlay: AestheticTrackerOverlay,

  // Grunge
  grungeBoard: GrungeBoardBlock,
  aestheticProfile: AestheticProfileBlock,
  outfitRegistry: OutfitRegistryBlock,
  postFocus: PostFocusBlock,
  seedAssetFocus: SeedAssetFocusBlock,
  aestheticFeed: AestheticFeedBlock,
  aestheticTabletMessages: AestheticTabletMessagesBlock,
  aestheticTabletBoard: AestheticTabletBoardBlock,
  aestheticTabletViewer: AestheticTabletViewerBlock,
  aestheticTabletViewProfile: AestheticTabletViewProfileBlock,
  aestheticTabletViewBoard: AestheticTabletViewBoardBlock,

  // Anime
  animeTasteProfiler: AnimeTasteProfilerBlock,
  animeSeriesHub: AnimeSeriesHubBlock,
  animeArt: AnimeArtBlock,
  watchlist: WatchlistBlock,

  // Tech
  techPanel: TechPanelBlock,
  techInterestProfiler: TechInterestProfilerBlock,
  techLevelGate: TechLevelGateBlock,
  techLongformFeed: TechLongformFeedBlock,
  techLiveDiscussion: TechLiveDiscussionBlock,
  techProjectPanel: TechProjectPanelBlock,

  //Car
  carDiscovery: CarDiscoveryBlock,
  carSpotlight: CarSpotlightBlock
};

export default blockPayload;
