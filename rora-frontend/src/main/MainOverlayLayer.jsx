import { useState, useCallback } from "react";
import Contain from "../MainComponents/Contain.jsx";
import Edit from "../pages/Edit.jsx";
import Tweet from "../pages/Tweet.jsx";
import MediaPost from "../pages/Post.jsx";
import Friends from "../pages/Friends.jsx";
import Comment from "../pages/Comments.jsx";
import Reply from "../pages/Reply.jsx";
import Profile from "../pages/mProfile.jsx";
import MainSearchResultOverlay from "./components/MainSearchResultOverlay.jsx";
import FriendRequestModal from "./components/FriendRequestModal.jsx";
import { useMain } from "./useMain.js";
import { useNavigate } from "react-router-dom";
import { createPost } from "./actions/postActions.js";
import { executeFriendCheck, sendFriendRequest, acceptFriendRequest } from "./actions/friendActions.js";
import { emitVerseClick } from "./verses/verseEvents.js";

const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";

export default function MainOverlayLayer() {
  const {
    user,
    setActiveSection,
    overlay,
    openOverlay,
    closeOverlay,
    searchResult,
    clearSearch,
    friendRequest,
    openFriendRequest,
    closeFriendRequest,
    triggerFeedRefresh,
  } = useMain();

  const navigate = useNavigate();
  const [clickable, setClickable] = useState(true);

  // Search result handlers
  const handleUserClick = useCallback(() => {
    if (!searchResult?.data?.username) return;
    executeFriendCheck({
      user,
      username: searchResult.data.username,
      navigate,
      openFriendRequest,
    });
    clearSearch();
  }, [searchResult, user, navigate, openFriendRequest, clearSearch]);

  const handleVerseClick = useCallback(() => {
    if (!searchResult?.data) return;
    const verseKey = String(searchResult.data.verseType || searchResult.data.name || "").trim().toLowerCase();
    if (verseKey) {
      void emitVerseClick({
        verseKey,
        surface: "search",
        context: {
          source: "overlaySearch",
          ui: "overlayResult",
        },
      });
    }
    setActiveSection("verses");
  }, [searchResult, setActiveSection]);

  // Post handler
  const handlePost = useCallback((data) => {
    createPost(data, user, closeOverlay, triggerFeedRefresh);
  }, [user, closeOverlay, triggerFeedRefresh]);

  return (
    <>
      {/* Friend request modal */}
      <FriendRequestModal
        open={!!friendRequest}
        previous={friendRequest?.state === "previous"}
        mutual={friendRequest?.state === "mutual"}
        username={friendRequest?.username}
        profilePic={friendRequest?.profilePic}
        onAcceptMutual={() => acceptFriendRequest(user, friendRequest?.username, closeFriendRequest)}
        onSend={() => sendFriendRequest(user, friendRequest?.username, closeFriendRequest)}
        onClose={closeFriendRequest}
        onClosePrevious={closeFriendRequest}
        defaultPfpUrl={DEFAULT_PFP_URL}
      />

      {/* Edit profile overlay */}
      {overlay?.type === "edit" && (
        <Contain classN="displayBox" bgColor="transparent">
          <Edit close={closeOverlay} />
        </Contain>
      )}

      {/* Friends list overlay */}
      {overlay?.type === "friends" && (
        <Contain classN="displayBox" bgColor="transparent">
          <Friends close={closeOverlay} />
        </Contain>
      )}

      {/* Tweet creation overlay */}
      {overlay?.type === "tweet" && (
        <Contain classN="displayBox" bgColor="transparent">
          <Tweet close={closeOverlay} onPost={handlePost} />
        </Contain>
      )}

      {/* Media post creation overlay */}
      {overlay?.type === "post" && (
        <Contain classN="displayBox" bgColor="transparent">
          <MediaPost close={closeOverlay} onPost={handlePost} />
        </Contain>
      )}

      {/* Comments overlay */}
      {overlay?.type === "comments" && (
        <Contain
          classN="displayBox"
          bgColor="transparent"
          type={clickable ? "button" : ""}
          task={closeOverlay}
        >
          <Comment
            post={overlay.props?.post}
            enter={() => setClickable(false)}
            leave={() => setClickable(true)}
          />
        </Contain>
      )}

      {/* Reply overlay */}
      {overlay?.type === "reply" && (
        <Contain
          classN="displayBox"
          bgColor="transparent"
          type={clickable ? "button" : ""}
          task={closeOverlay}
        >
          <Reply
            tweet={overlay.props?.post}
            enter={() => setClickable(false)}
            leave={() => setClickable(true)}
          />
        </Contain>
      )}

      {/* Full profile overlay */}
      {overlay?.type === "fullProfile" && (
        <Contain
          classN="displayBox"
          bgColor="transparent"
          type={clickable ? "button" : ""}
          task={closeOverlay}
        >
          <div
            className="fullView"
            onMouseEnter={() => setClickable(false)}
            onMouseLeave={() => setClickable(true)}
          >
            <Contain classN="userProfileBox" height="100%" bgColor="transparent">
              <Profile
                adapt={true}
                openEdit={() => openOverlay("edit")}
                openFriendsList={() => openOverlay("friends")}
                postMedia={(type) => openOverlay(type)}
                fullProfile={(media) => openOverlay("fullProfile", { media })}
                clMedia={overlay.props?.media}
              />
            </Contain>
            <Contain classN="friendsBox" height="100%" bgColor="transparent">
              <Friends close={closeOverlay} adapt={true} />
            </Contain>
          </div>
        </Contain>
      )}

      {/* Search result overlay */}
      <MainSearchResultOverlay
        showResults={!!searchResult}
        error={searchResult?.kind === "error" ? searchResult.data.error : null}
        profilePic={searchResult?.kind === "user" ? searchResult.data.pfp : null}
        username={searchResult?.kind === "user" ? searchResult.data.username : null}
        imageData={searchResult?.kind === "verse" ? searchResult.data.backgroundGif : null}
        textData={
          searchResult?.kind === "verse"
            ? searchResult.data.title
            : searchResult?.kind === "placeholder"
              ? searchResult.data.placeHolder
              : null
        }
        onUserClick={handleUserClick}
        onVerseClick={handleVerseClick}
        defaultPfpUrl={DEFAULT_PFP_URL}
      />
    </>
  );
}
