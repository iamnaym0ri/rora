import express from "express";
import * as verseService from "./verseService.js"
import requireAuth from "../middlewares/requireAuth.js";
import optionalAuth from "../middlewares/optionalAuth.js";
import { upload, uploadChat } from "../middlewares/multer.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { validate } from "../middlewares/validate.js";
import { versePostCreateSchema } from "./schemas/versePostCreateSchema.js";
import { verseDmSendSchema } from "./schemas/verseDmSendSchema.js";
import { verseChatSendSchema } from "./schemas/verseChatSendSchema.js";
import { feedEventSchema } from "./schemas/feedEventSchema.js";
import { seedAssetEventSchema } from "./schemas/seedAssetEventSchema.js";
import { verseSearchSubmitSchema } from "./schemas/verseSearchSubmitSchema.js";
import { versePostUpdateSchema } from "./schemas/versePostUpdateSchema.js";
import { toggleFollowSchema } from "./schemas/toggleFollowSchema.js";
import { respondFollowRequestSchema } from "./schemas/respondFollowRequestSchema.js";
import { createVerseCommentSchema } from "./schemas/createVerseCommentSchema.js";
import { createDmThreadSchema } from "./schemas/createDmThreadSchema.js";
import { deleteDmThreadSchema } from "./schemas/deleteDmThreadSchema.js";
import { dmGroupMembersSchema } from "./schemas/dmGroupMembersSchema.js";
import { dmGroupLeaveSchema } from "./schemas/dmGroupLeaveSchema.js";
import { createBoardSchema } from "./schemas/createBoardSchema.js";
import { updateBoardSchema } from "./schemas/updateBoardSchema.js";
import { addPostToBoardSchema } from "./schemas/addPostToBoardSchema.js";
import { patchVerseSettingsSchema } from "./schemas/patchVerseSettingsSchema.js";

function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${userId}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

const router = express.Router();

// Phase 4 endpoints
router.post("/create", requireAuth, verseService.createVerseInstance);
router.get("/mine", requireAuth, verseService.getMyVerses);
router.get("/preview/:slug", optionalAuth, verseService.getVersePreview);
// Verse System V2 — Phase C6: Browse/Discover search contract (user-created verses)
router.get("/discover", requireAuth, verseService.discoverVerses);
router.patch("/:id/admin/config", requireAuth, verseService.updateVerseAdminConfig);
router.post("/:id/invites", requireAuth, verseService.createVerseInvite);
router.get("/join/:token", verseService.resolveVerseInvite);
router.post("/join/:token", requireAuth, verseService.acceptVerseInvite);
router.delete("/:id/invites/:token", requireAuth, verseService.revokeVerseInvite);

// Verse System V2 — Phase B4: Chat V2 room CRUD
router.get   ("/:id/rooms",                    requireAuth, verseService.listVerseRoomsHandler);
router.post  ("/:id/rooms",                    requireAuth, verseService.createVerseRoomHandler);
router.patch ("/:id/rooms/:roomId",            requireAuth, verseService.patchVerseRoomHandler);
router.delete("/:id/rooms/:roomId",            requireAuth, verseService.deleteVerseRoomHandler);

// Verse System V2 — Phase C3: Private room member management (owner-only)
// NOTE: /eligible-members must be declared BEFORE the :userId catch-all
// DELETE below, otherwise Express will match "eligible-members" against
// :userId on routes that share the /members prefix.
router.get   ("/:id/rooms/:roomId/eligible-members", requireAuth, verseService.listEligibleRoomMembersHandler);
router.get   ("/:id/rooms/:roomId/members",          requireAuth, verseService.listVerseRoomMembersHandler);
router.post  ("/:id/rooms/:roomId/members",          requireAuth, verseService.addVerseRoomMemberHandler);
router.delete("/:id/rooms/:roomId/members/:userId",  requireAuth, verseService.removeVerseRoomMemberHandler);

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
router.post("/dm/thread", requireAuth, validate(createDmThreadSchema), verseService.createDmThread);

//GET messages
router.get("/dm/messages", requireAuth, verseService.getDmMessages);

//POST messages
router.post("/dm/message", requireAuth, rateLimit("vdm", 60, 30), uploadChat.array("attachments", 4), validate(verseDmSendSchema), verseService.sendDmMessage);

//POST mark DM thread as read
router.post("/dm/read", requireAuth, verseService.markDmThreadRead);

//POST delete DM thread / remove group membership
router.post("/dm/thread/delete", requireAuth, validate(deleteDmThreadSchema), verseService.deleteDmThread);

//POST group membership updates
router.post("/dm/group/members/add", requireAuth, validate(dmGroupMembersSchema), verseService.addDmGroupMembers);
router.post("/dm/group/members/remove", requireAuth, validate(dmGroupMembersSchema), verseService.removeDmGroupMembers);
router.post("/dm/group/leave", requireAuth, validate(dmGroupLeaveSchema), verseService.leaveDmGroup);

//GET  USERS (search + profile)
router.get("/users/search", requireAuth, verseService.searchVerseUsers);

//GET USERS subaccounts by id
router.get("/users/subacc/:subAccId", requireAuth, verseService.getVerseUserProfile);
router.get("/users/subacc/:subAccId/connections", requireAuth, verseService.getVerseUserConnections);

//POST FOLLOW (jsonb-based MVP)
router.post("/users/follow/toggle", requireAuth, validate(toggleFollowSchema), verseService.toggleFollowUser);
router.post("/users/follow/request/respond", requireAuth, validate(respondFollowRequestSchema), verseService.respondFollowRequest);

//GET chatroom messages
router.get("/chat/messages", requireAuth, verseService.getChatMessages);

//POST chatroom messages
router.post("/chat/send", requireAuth, rateLimit("vchat", 60, 60), uploadChat.array("attachments", 4), validate(verseChatSendSchema), verseService.sendChatMessage);

//POST heartbeat for chat presence
router.post("/chat/presence/heartbeat", requireAuth, verseService.heartbeatChatPresence);

//GET chat summary
router.get("/chat/summary", requireAuth, verseService.getChatSummary);

//GET active 
router.get("/chat/active", requireAuth, verseService.getActiveChatMembers);

//GET feed 
router.get("/feed", requireAuth, verseService.getFeed);

//GET individual feed item
router.get("/feed/item", requireAuth, verseService.getFeedItem);
router.get("/feed/seed-item", requireAuth, verseService.getSeedAssetItem);

//POST feed event
router.post("/feed/event", requireAuth, rateLimit("vevt", 60, 120), validate(feedEventSchema), verseService.logFeedEvent);
router.post("/feed/seed-event", requireAuth, rateLimit("vsevt", 60, 120), validate(seedAssetEventSchema), verseService.logSeedAssetEvent);

//GET Search history
router.get("/search/history", requireAuth, verseService.getSearchHistory);

//POST search
router.post("/search/submit", requireAuth, validate(verseSearchSubmitSchema), verseService.submitSearch);

//DELETE search
router.delete("/search/history/:id", requireAuth, verseService.deleteSearchHistory);

//POST create
router.post("/aesthetic/posts/create", requireAuth, rateLimit("vpost", 60, 5), upload.array("media", 10), validate(versePostCreateSchema), verseService.createAestheticPost);

//POST update
router.post("/aesthetic/posts/update", requireAuth, upload.array("media", 10), validate(versePostUpdateSchema), verseService.updateAestheticPost);

//GET posts
router.get("/aesthetic/posts/get", requireAuth, verseService.getAestheticPost);

//GET comments
router.get("/posts/:postId/comments", requireAuth, verseService.getVersePostComments);

//POST comment
router.post("/posts/:postId/comments", requireAuth, rateLimit("comment", 60, 20), validate(createVerseCommentSchema), verseService.createVersePostComment);

//POST unique views
router.post("/posts/:postId/view", requireAuth, verseService.viewVersePost);

//GET watch-page data for video_long posts (Verse System V2 — B3)
router.get("/posts/:postId/watch", requireAuth, verseService.getWatchPostItem);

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
router.patch("/settings", requireAuth, validate(patchVerseSettingsSchema), verseService.patchVerseSettings);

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
router.post("/boards", requireAuth, upload.single("coverImage"), validate(createBoardSchema), verseService.createBoard);
router.patch("/boards/:boardId", requireAuth, upload.single("coverImage"), validate(updateBoardSchema), verseService.updateBoard);
router.delete("/boards/:boardId", requireAuth, verseService.deleteBoard);

//POST board items
router.post("/boards/:boardId/items", requireAuth, validate(addPostToBoardSchema), verseService.addPostToBoard);
router.delete("/boards/:boardId/items/:postId", requireAuth, verseService.removePostFromBoard);


export default router;
