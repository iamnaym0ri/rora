import express from "express";
import { upload } from "../middlewares/multer.js";
import requireAuth from "../middlewares/requireAuth.js";
import checkHeaders from "../middlewares/checkHeaders.js";

// Domain services
import * as identity from "./services/identityService.js";
import * as social from "./services/socialService.js";
import * as feed from "./services/feedService.js";
import * as messaging from "./services/messagingService.js";
import * as settings from "./services/settingsService.js";
import * as verseHub from "./services/verseHubService.js";

const router = express.Router();

// ─── Identity ────────────────────────────────────────────────────────

router.post("/register", identity.register);
router.post("/login", identity.login);
router.post("/createSubaccount", checkHeaders, identity.createSubaccount);
router.post("/pullUser", requireAuth, identity.searchUser);
router.post("/updateProfile", requireAuth, upload.fields([
  { name: "pfp", maxCount: 1 },
  { name: "banner", maxCount: 1 },
]), identity.updateProfile);

router.get("/me", (req, res) => {
  if (!req.session?.user) {
    return res.status(401).json({ message: "Not authenticated" });
  }
  res.status(200).json({ user: req.session.user });
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.status(200).json({ message: "Successfully logged out :)" });
  });
});

// ─── Social (Friends + Notifications) ────────────────────────────────

router.post("/notifications", requireAuth, social.notifications);
router.get("/newNotifications", requireAuth, social.newNotification);
router.get("/previousFrndReq", requireAuth, social.previousFriendRqst);
router.post("/updateTag", requireAuth, social.updateReqTag);
router.post("/friendsList", requireAuth, social.newFriend);
router.get("/friends", requireAuth, social.friends);
router.post("/remove", requireAuth, social.removeFr);

// ─── Feed (Posts + Interactions) ─────────────────────────────────────

router.post("/upload", requireAuth, upload.array("media"), feed.post);
router.get("/posts", requireAuth, feed.fetchPosts);
router.get("/posts/:postId/interactions", requireAuth, feed.getPostInteractions);
router.post("/posts/:postId/interaction", requireAuth, feed.createPostInteraction);
router.post("/posts/:postId/like", requireAuth, feed.togglePostLike);

// ─── Messaging (Foundation) ──────────────────────────────────────────

router.get("/messages/contacts", requireAuth, messaging.getContacts);
router.get("/messages/threads", requireAuth, messaging.getThreads);
router.get("/messages/threads/:threadId", requireAuth, messaging.getThread);
router.post("/messages/thread", requireAuth, messaging.createThread);
router.post("/messages/send", requireAuth, messaging.sendMessage);
router.post("/messages/threads/:threadId/read", requireAuth, messaging.markThreadRead);
router.post("/messages/read", requireAuth, messaging.markThreadRead);

// ─── Settings (Foundation) ───────────────────────────────────────────

router.get("/settings", requireAuth, settings.getSettings);
router.patch("/settings", requireAuth, settings.updateSettings);
router.post("/settings", requireAuth, settings.updateSettings);

// ─── Verse Hub (Foundation) ──────────────────────────────────────────

router.get("/overview", requireAuth, verseHub.getOverview);
router.get("/verses/hub", requireAuth, verseHub.getVerseHub);
router.get("/verses/joined", requireAuth, verseHub.getJoinedVerses);
router.post("/verses/join", requireAuth, verseHub.joinVerse);
router.post("/verses/feedback", requireAuth, verseHub.recordFeedback);
router.get("/verses/subaccounts", requireAuth, verseHub.getSubaccountPanel);
router.post("/verses/subaccounts/default", requireAuth, verseHub.setDefaultVerse);
router.post("/verses/subaccounts/pin", requireAuth, verseHub.updatePinnedVerse);
router.get("/verses/recommendations", requireAuth, verseHub.getRecommendations);
router.get("/verses/directory", requireAuth, verseHub.getVerseDirectory);
router.get("/verses/search", requireAuth, verseHub.searchVerses);

// ─── Health ──────────────────────────────────────────────────────────

router.get("/test", (req, res) => {
  return res.status(200).json({ message: "Hi rora⭐" });
});

export default router;
