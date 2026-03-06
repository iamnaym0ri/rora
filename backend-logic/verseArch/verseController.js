import express from "express";
import * as verseService from "./verseService.js"
import requireAuth from "../middlewares/requireAuth.js";
import { upload, uploadChat } from "../middlewares/multer.js";

const router = express.Router();

//POST verse
router.post("/enter/:verseId", requireAuth, verseService.verse);

//GET posts for verse
router.get("/posts", requireAuth, verseService.getVersePosts);

//POST like a post in a verse
router.post("/posts/:postId/like", requireAuth, verseService.likeVersePost);

//GET watchlist for anime verse
router.get("/anime/watchlist", requireAuth, verseService.getWatchlist);

//GET messages for messaging verse
router.get("/messages", requireAuth, verseService.getMessages);

//GET resolve verseName to verseId
router.get("/resolve/:verseName", verseService.resolveVerse);

//PATCH chatrooms 
router.patch("/aesthetic/chatrooms", requireAuth, verseService.setAestheticChatrooms);

//POST add chatroom
router.post("/aesthetic/chatrooms/add", requireAuth, verseService.addAestheticChatroom);

//POST remove chatroom
router.post("/aesthetic/chatrooms/remove", requireAuth, verseService.removeAestheticChatroom);

//GET tracker summary/details
router.get("/aesthetic/tracker", requireAuth, verseService.getAestheticTracker);

//POST force refresh tracker snapshot
router.post("/aesthetic/tracker/refresh", requireAuth, verseService.refreshAestheticTracker);

//GET personalized aesthetic discovery (taste-adapted suggestions)
router.get("/aesthetic/discovery", requireAuth, verseService.getAestheticDiscovery);

//GET  private msg threads
router.get("/dm/threads", requireAuth, verseService.getDmThreads);

//POST create thread 
router.post("/dm/thread", requireAuth, verseService.createDmThread);

//GET messages
router.get("/dm/messages", requireAuth, verseService.getDmMessages);

//POST messages
router.post("/dm/message", requireAuth, uploadChat.array("attachments", 4), verseService.sendDmMessage);

//POST mark DM thread as read
router.post("/dm/read", requireAuth, verseService.markDmThreadRead);

//GET  USERS (search + profile)
router.get("/users/search", requireAuth, verseService.searchVerseUsers);

//GET USERS subaccounts by id
router.get("/users/subacc/:subAccId", requireAuth, verseService.getVerseUserProfile);
router.get("/users/subacc/:subAccId/connections", requireAuth, verseService.getVerseUserConnections);

//POST FOLLOW (jsonb-based MVP)
router.post("/users/follow/toggle", requireAuth, verseService.toggleFollowUser);
router.post("/users/follow/request/respond", requireAuth, verseService.respondFollowRequest);

//GET chatroom messages
router.get("/chat/messages", requireAuth, verseService.getChatMessages);

//POST chatroom messages
router.post("/chat/send", requireAuth, uploadChat.array("attachments", 4), verseService.sendChatMessage);

//POST heartbeat for chat presence
router.post("/chat/presence/heartbeat", requireAuth, verseService.heartbeatChatPresence);

//GET active 
router.get("/chat/active", requireAuth, verseService.getActiveChatMembers);

//GET feed 
router.get("/feed", requireAuth, verseService.getFeed);

//GET individual feed item
router.get("/feed/item", requireAuth, verseService.getFeedItem);

//POST feed event
router.post("/feed/event", requireAuth, verseService.logFeedEvent);

//GET Search history
router.get("/search/history", requireAuth, verseService.getSearchHistory);

//POST search
router.post("/search/submit", requireAuth, verseService.submitSearch);

//DELETE search
router.delete("/search/history/:id", requireAuth, verseService.deleteSearchHistory);

//POST create
router.post("/aesthetic/posts/create", requireAuth, upload.array("media", 10), verseService.createAestheticPost);

//POST update
router.post("/aesthetic/posts/update", requireAuth, upload.array("media", 10), verseService.updateAestheticPost);

//GET posts
router.get("/aesthetic/posts/get", requireAuth, verseService.getAestheticPost);

//GET comments
router.get("/posts/:postId/comments", requireAuth, verseService.getVersePostComments);

//POST comment
router.post("/posts/:postId/comments", requireAuth, verseService.createVersePostComment);

//POST unique views
router.post("/posts/:postId/view", requireAuth, verseService.viewVersePost);

//GET explore
router.get("/aesthetics/explore", requireAuth, verseService.getAestheticExplore);

//GET activity
router.get("/activity", requireAuth, verseService.getActivity);

//GET activity count
router.get("/activity/unread-count", requireAuth, verseService.getActivityUnreadCount);

//POST activity
router.post("/activity/read", requireAuth, verseService.markActivityRead);

//POST activity read all
router.post("/activity/read-all", requireAuth, verseService.markAllActivityRead);

//POST unread
router.post("/activity/unread", requireAuth, verseService.markActivityUnread);

//POST delete activity
router.post("/activity/delete", requireAuth, verseService.deleteActivity);

// GET /verses/settings?verseType=aesthetics
router.get("/settings", requireAuth, verseService.getVerseSettings);

// POST /verses/settings/profile-media
router.post("/settings/profile-media", requireAuth, upload.single("file"), verseService.uploadVerseProfileMedia);

// PATCH /verses/settings
router.patch("/settings", requireAuth, verseService.patchVerseSettings);

// PUT /verses/settings
router.put("/settings", requireAuth, verseService.replaceVerseSettings);

// POST /verses/settings/reset
router.post("/settings/reset", requireAuth, verseService.resetVerseSettings);

// POST /verses/settings/path
router.post("/settings/path", requireAuth, verseService.setVerseSettingPath);

// POST /verses/settings/path/delete
router.post("/settings/path/delete", requireAuth, verseService.deleteVerseSettingPath);

//GET post saves (who saved this post to their boards)
router.get("/posts/:postId/saves", requireAuth, verseService.getPostSaves);

//GET posts by subaccount (for profile panel)
router.get("/users/subacc/:subAccId/posts", requireAuth, verseService.getSubAccountPosts);

//GET boards
router.get("/boards", requireAuth, verseService.listBoards);
// must be BEFORE /boards/:boardId to avoid wildcard capture
router.get("/boards/my-saves", requireAuth, verseService.getMyBoardSavesForPost);
router.get("/boards/:boardId", requireAuth, verseService.getBoard);

//POST create board
router.post("/boards", requireAuth, upload.single("coverImage"), verseService.createBoard);
router.patch("/boards/:boardId", requireAuth, upload.single("coverImage"), verseService.updateBoard);
router.delete("/boards/:boardId", requireAuth, verseService.deleteBoard);

//POST board items
router.post("/boards/:boardId/items", requireAuth, verseService.addPostToBoard);
router.delete("/boards/:boardId/items/:postId", requireAuth, verseService.removePostFromBoard);


export default router;
