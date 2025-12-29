import PostsBlock from "./features/postBlock";
import MessagingBlock from "./features/messageBlock";
import WatchlistBlock from "./features/wachlistBlock";
import GrungeBoardBlock from "./features/grungeBoardBlock";
import TechPanelBlock from "./features/techPanelBlock";

const blockPayload = {
  posts: PostsBlock,
  messages: MessagingBlock,
  watchlist: WatchlistBlock,
  grungeBoard: GrungeBoardBlock,
  techPanel: TechPanelBlock
};

export default blockPayload;