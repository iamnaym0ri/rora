import PostsBlock from "./features/postBlock";
import MessagingBlock from "./features/messageBlock";
import WatchlistBlock from "./features/wachlistBlock";

const blockPayload = {
  posts: PostsBlock,
  messages: MessagingBlock,
  watchlist: WatchlistBlock
};

export default blockPayload;