import Feed from "../../pages/Feed.jsx";
import { useMain } from "../useMain.js";
import { sharePost } from "../actions/postActions.js";
import { useCallback } from "react";

export default function FeedSection() {
  const { feedRefreshKey, openOverlay } = useMain();

  const handleInteractions = useCallback((data) => {
    if (data.post_type === "post") {
      openOverlay("comments", { post: data });
    } else {
      openOverlay("reply", { post: data });
    }
  }, [openOverlay]);

  return (
    <Feed
      reRender={feedRefreshKey}
      clear={() => {}}
      interactions={handleInteractions}
      share={sharePost}
    />
  );
}
