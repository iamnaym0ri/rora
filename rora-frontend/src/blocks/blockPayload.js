// CORE
import FeedBlock from "./features/feedBlock.jsx";
import ChatBlock from "./features/chatBlock.jsx";
import NewsBlock from "./features/newsBlock.jsx";
import SettingsBlock from "./features/settingsBlock.jsx";
import ActivityBlock from "./features/activityBlock.jsx";
import PostsBlock from "./features/postBlock.jsx";
import MessagingBlock from "./features/messageBlock.jsx";
import AestheticDiscoveryBlock from "./features/aestheticDiscovery.jsx";
import AestheticProfileCanvasBlock from "./features/aestheticProfileCanvas.jsx";
import AestheticFeedBlock from "./features/aestheticFeedBlock.jsx";
import AestheticGuidanceBlock from "./features/aestheticGuidanceBlock.jsx";
import NavbarBlock from "./features/navBarBlock.jsx";
import ChatLobbyBlock from "./features/chatLobby.jsx";
import DiscoverRoomsBlock from "./features/discoverRooms.jsx";
import DmThreadsBlock from "./features/dmThreadBlock.jsx";
import DmEmptyBlock from "./features/dmEmptyBlock.jsx";
import ChatRoomMembersBlock from "./features/chatroomMembersBlock.jsx";

//DATA DISPLAY
import PostCommentsDisplayBlock from "./features/dataDisplay/postCommentsDisplayBlock.jsx";
import PostBoardSavesDisplayBlock from "./features/dataDisplay/postBoardSavesDisplayBlock.jsx";

// OVERLAYS
import RoomRulesOverlay from "./features/overlays/roomConfirm.jsx";
import UserDisplayOverlayBlock from "./features/overlays/userDisplayOverlayBlock.jsx";

// GRUNGE
import GrungeBoardBlock from "./features/grunge/grungeBoardBlock.jsx";
import AvatarProfileBlock from "./features/grunge/avatarProfileBlock.jsx";
import OutfitRegistryBlock from "./features/grunge/outfitRegistryBlock.jsx";
import PostFocusBlock from "./features/grunge/postFocusBlock.jsx";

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
  // Core substrate
  feed: FeedBlock,
  chat: ChatBlock,
  news: NewsBlock,
  settings: SettingsBlock,
  activity: ActivityBlock,
  aestheticDiscovery: AestheticDiscoveryBlock,
  aestheticProfileCanvas: AestheticProfileCanvasBlock,
  aestheticFeed: AestheticFeedBlock,
  aestheticGuidance: AestheticGuidanceBlock,
  posts: PostsBlock,
  messages: MessagingBlock,
  navbar: NavbarBlock,
  chatLobby: ChatLobbyBlock,
  discoverRooms: DiscoverRoomsBlock,
  dmThreads: DmThreadsBlock,
  dmEmpty: DmEmptyBlock,
  chatroomMembers: ChatRoomMembersBlock,

  // Data Display
  postCommentDisplay: PostCommentsDisplayBlock,
  postBoardDisplay: PostBoardSavesDisplayBlock,

  // Overlays
  roomRulesOverlay: RoomRulesOverlay,
  userDisplay: UserDisplayOverlayBlock,

  // Grunge
  grungeBoard: GrungeBoardBlock,
  avatarProfile: AvatarProfileBlock,
  outfitRegistry: OutfitRegistryBlock,
  postFocus: PostFocusBlock,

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
