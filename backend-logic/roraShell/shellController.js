import express from "express";
import { upload } from "../middlewares/multer.js";
import requireAuth from "../middlewares/requireAuth.js";
import checkHeaders from "../middlewares/checkHeaders.js";
import * as shellService from "./shellService.js";

const router = express.Router();

//POST register
router.post("/register", shellService.register);

//POST login
router.post("/login", shellService.login);

//POST createSubAccount
router.post("/createSubaccount", checkHeaders, shellService.createSubaccount);

//POST pullUser
router.post("/pullUser", shellService.searchUser);

//POST notifications
router.post("/notifications", shellService.notifications);

//GET notifications
router.get("/newNotifications", shellService.newNotification);

//POST update User Profile
router.post("/updateProfile", upload.fields([
    {name: "pfp", maxCount: 1},
    {name: "banner", maxCount: 1}
]), shellService.updateProfile);

//GET previous
router.get("/previousFrndReq", shellService.previousFriendRqst);

//POST update notificationTag
router.post("/updateTag", shellService.updateReqTag);

//POST addFriend
router.post("/friendsList", shellService.newFriend);

//GET friends 
router.get("/friends", shellService.friends);

//POST remove friend
router.post("/remove", shellService.removeFr);

//POST upload post
router.post("/upload", upload.array("media"), shellService.post);

//GET posts 
router.get("/posts", requireAuth, shellService.fetchPosts);

// GET comments/replies for a post
router.get("/posts/:postId/interactions", shellService.getPostInteractions);

// CREATE comment/reply on a post
router.post("/posts/:postId/interaction", requireAuth, shellService.createPostInteraction);

//POST like/unlike post
router.post("/posts/:postId/like", requireAuth, shellService.togglePostLike);

//POST logout
router.post("/logout", (req, res) => {
    req.session.destroy(() => {
        res.clearCookie("connect.sid");
        res.status(200).json({message: "Successfully logged out :)"});
    });
});

//GET me
router.get("/me", (req, res) => {
    console.log("Session in /me:", req.session);
    if(!req.session?.user){
        return res.status(401).json({message: "Not authenticated"});
    }

    res.status(200).json({user: req.session.user});
});

router.get("/test", (req, res) => {
    return res.status(200).json({message: "Hi rora⭐"});
})

export default router;