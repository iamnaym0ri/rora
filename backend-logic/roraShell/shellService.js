import * as shellModel from "../roraArch/mainModel.js";
import bcrypt from "bcrypt";
import { uploadToBucket } from "../shared/mediaUpload.js";
import { error } from "console";
import path from "path";
import { resolveProfilePicture } from "../roraArch/contracts/profileDefaults.js";

//registers into rora
export async function register(req, res) {
  const { username, password, email, name } = req.body;

  if (!email || !password || !username) {
    return res.status(400).json({ message: "Missing required fields." });
  }

  const exist = await shellModel.findUser(email);

  if (exist) {
    return res.status(409).json({
      message: "An account already exist with this email. Please log in.",
    });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await shellModel.saveUser(username, hash, name, email);

    req.session.user = {
      id: result.id,
      username: result.username,
      email: result.email,
      role: result.role,
    };

    req.session.lastActivity = Date.now();

    return res.status(201).json({ message: "Regestration was succsesful⭐" });
  } catch (err) {
    console.error("The problem is:", err.message, err.details, err.hint);
    return res.status(500).json({ message: "Internal Sever Error😞." });
  }
}

//logs into rora
export async function login(req, res) {
  console.log("login route hit!");
  const { identifier, password } = req.body;

  const foundUser = await shellModel.findUserByIdentifier(identifier);

  if (!foundUser) {
    console.log("Dont exist");
    console.log("Found User:",foundUser)
    return res.status(404).json({ message: "User not found." });
  }

  const match = await bcrypt.compare(password, foundUser.password);

  if (!match) {
    return res
      .status(401)
      .json({ message: "Incorrect password, please try again." });
  }

  const profile = await shellModel.findUserProfile(foundUser.id);

  req.session.user = {
    id: foundUser.id,
    username: foundUser.username,
    email: foundUser.email,
    role: foundUser.role,
    pfp: resolveProfilePicture(profile.profile_picture),
    banner: profile.banner_picture,
    bio: profile.bio,
    name: foundUser.name,
  };

  req.session.lastActivity = Date.now();

  res.status(200).json({
    message: "Login Successful ✨",
    user: req.session.user,
    successful: true,
  });
}

//creats a sub account for a verse
export async function createSubaccount(req, res) {
  const { user, verseType } = req.body;

  const type = verseType;

  console.log("createSubaccount → user:", user);
  console.log("createSubaccount → verseType:", verseType);

  const create = await shellModel.subAccCreation(user, type);

  if (!create) {
    return res.status(401).json({ message: "Sub accont creation failed!" });
  }

  return res
    .status(200)
    .json({ message: "Sub account created!", succesful: true });
}

//updates user profile and session
export async function updateProfile(req, res) {
  const user = JSON.parse(req.body.user);
  const bio = req.body.bio;

  const profile = await shellModel.findUserProfile(user.id);

  let pfpUrl = profile.profile_picture;
  let bannerUrl = profile.banner_picture;

  const pfpFile = req.files?.pfp?.[0];
  const bannerFile = req.files?.banner?.[0];

 if (pfpFile) {
    const up = await uploadToBucket({ file: pfpFile, folder: `users/${user.id}/pfp` });
    pfpUrl = up.publicUrl;
  }

  if (bannerFile) {
    const up = await uploadToBucket({ file: bannerFile, folder: `users/${user.id}/banner` });
    bannerUrl = up.publicUrl;
  }

  const updateBio = bio ? bio : profile.bio;

  const update = await shellModel.editUserProfile(updateBio, pfpUrl, bannerUrl, user.id);

  if(!update){
    return res.status(401).json({message: "Profile Update Proccess Failed❌"});
  }

  console.log("Before:", req.session.user);

  req.session.user = {
    ...req.session.user,
    bio: updateBio,
    pfp: pfpUrl,
    banner: bannerUrl,
  };

  console.log("After:", req.session.user);

  return res.status(200).json({message: "Profile Succesfully Updated✨", succesful: true});
}

//pure function that pulls user info
export async function getFullUserByIdentifier(identifier) {
  const user = await shellModel.findUserByIdentifier(identifier);
  if (!user) return null;

  const profile = await shellModel.findUserProfile(user.id);

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    name: user.name,
    pfp: resolveProfilePicture(profile.profile_picture),
    banner: profile.banner_picture,
    bio: profile.bio,
  };
}


//pulls full user information
export async function searchUser(req, res) {
  const identifier = req.body.identifier || req.body.username || req.body.id || req.body.email;
  console.log("Pull User Route hit!");

  const fullUser = await getFullUserByIdentifier(identifier);
  if (!fullUser) {
    return res.status(404).json({ message: "User Not Found😔" });
  }

  return res.status(200).json({ message: "Full User Found!", fUser: fullUser });
}

//notification helper function
export async function handleNotificationInsert(notification) {
  const nType = notification.type;
  const pfp = notification.senderPfp || notification.pfp;

  let message, sendersMsg, sType, link;

  const reciver = await shellModel.findUserByIdentifier(notification.reciver);

  if (nType === "friend_request") {
    message = `@${notification.senderU} sent you a friend request.`;
    sendersMsg = `You sent a friend request to @${reciver.username}`;
    link = "/friendsList";
    sType = "friend_request_sender";

    const reciverId = reciver.id;
    const senderId = notification.sender;

    const notificationInsert = await shellModel.notification(reciverId, senderId, nType, sType, message, sendersMsg, link, pfp);

    if (notificationInsert) return notificationInsert;
  }

  if (nType === "notify") {
    message = notification.message;
    link = notification.link;

    const reciverId = notification.reciver;
    const senderId = notification.sender;
    const status = notification.friend;

    const notificationInsert = await shellModel.notification(reciverId, senderId, nType, null, message, null, link, pfp, status);

    if (notificationInsert) return notificationInsert;
  }

  return null;
}


//Inserts Notifications
export async function notifications(req, res) {
 console.log("notifications route hit!");
  const { notification } = req.body;
  let username;

  if (!notification || !notification.reciver || !notification.sender) {
    return res.status(400).json({ message: "Invalid notification payload." });
  }

  if(typeof notification.reciver === "number"){
    const reciverInfo = await shellModel.findUserByIdentifier(notification.reciver);
    username = reciverInfo.username;
  }

  const result = await handleNotificationInsert(notification);

  if (result) {
    return res.status(200).json({ message: `You sent a friend request to @${typeof notification.reciver === "number" ? username : notification.reciver}`, result });
  }

  return res.status(500).json({ message: "Something went wrong!" });
}

//Fetches Notifications
export async function newNotification(req, res) {
  const {userId} = req.query;
  const result = await shellModel.getNotifications(userId);

  if(result){
    return res.status(200).json({message: "Notifications Fetched!", notification: result});
  }
  
  return res.status(500).json({ message: "Something went wrong!" });
}

//Checks if there are any previous friend request before sending new one.
export async function previousFriendRqst(req, res){
  const {senderId, reciverU, duplicate, other} = req.query;

  const reciver = await shellModel.findUserByIdentifier(reciverU);
  const reciverId = reciver.id;

  if(duplicate){
    console.log("duplicate if statement hit!");
    const result = await shellModel.prevFriendReqst(reciverId, senderId, duplicate);

    if(result.length != 0 && result[0].senders_notification){
      console.log("Senders notification pulled, returning empty array");
      return res.status(200).json({previousReq: []})
    }
    console.log("The result is :", result);
    return res.status(200).json({previousReq: result});
  }else if(other){
    const result = await shellModel.prevFriendReqst(reciverId, senderId, false, other);

    if(result.length != 0 && !result[0].friend_status){
      console.log("friend status is null, returning empty array");
      console.log(result[0]);
      return res.status(200).json({previousReq: []})
    }
    return res.status(200).json({previousReq: result});
  }else{
    const result = await shellModel.prevFriendReqst(reciverId, senderId);
    return res.status(200).json({previousReq: result});
  }
}

//updates notification tag
export async function updateReqTag(req, res) {
  console.log("Tag update on backend hit!");
  const {id, state, idString} = req.body;
  console.log(id, state, idString);

  let result

  if(idString){
    const sederInfo = await shellModel.findUserByIdentifier(id);
    const senderId = sederInfo.id;
    result = await shellModel.updateTag(senderId, state);
    console.log("The result is: " , result);
  }else{
    result = await shellModel.updateTag(id, state);
    console.log("The else result is: " , result);
  }
  
  if(result){
    console.log("Update tag on backend done!");
    return res.status(200).json({message: "tag update done!", updatedRow: result});
  }

  return res.status(404).json({ message: "No notification found to update." });
}

//adds friend and notification
export async function newFriend(req, res) {
  console.log("newFriend Function hit");
  const {user, friendU} = req.body;

  const friendInfo = await shellModel.findUserByIdentifier(friendU);

  if (!friendInfo) return res.status(404).json({ message: "Friend not found." });
  const friendId = friendInfo.id;
  const userId = user.id;

  const result = await shellModel.friends(userId, friendId);
  const secResult = await shellModel.friends(friendId, userId);

  if(!result || !secResult){
    return res.status(500).json({message: "Friend could not be added to the list!"});
  }

  const notification = {
    reciver: friendId,
    sender: userId,
    type: "notify",
    message: `@${user.username} accepted your friend request✨`,
    link: "/viewProfile",
    pfp: user.pfp,
    friend: "accepted"
  }

  const result2 = await handleNotificationInsert(notification);

  if(!result2){
    return res.status(500).json({message: "Couldnt add notification!"});
  }

  if(result && result2){
    return res.status(200).json({result: result, message: "Notification added and friend added!"});
  }
    
  return res.status(500).json({message: "Something went wrong!"});
}

export async function friends(req, res) {
  const { userId } = req.query;

  const result = await shellModel.myFriends(userId);
  console.log("Friends pulled from shell service function: ", result);

  if(result){
    return res.status(200).json({message: "Friends Pulled!", friends: result})
  }
  
  return res.status(500).json({message: "Something went wrong while pulling friends!"});
}

export async function removeFr(req, res) {
  try {
    console.log("Remove friend function has begun!")
    const { friendUsername, id } = req.body;

    if (!friendUsername || !id) {
      console.log("Ni friend Username or user id!");
      return res.status(400).json({ message: "critical data missing is shell service removeFr!" });
    }

    const friendInfo = await getFullUserByIdentifier(friendUsername);

    if (!friendInfo) {
      console.log("Couldnt pull friend info");
      return res.status(404).json({ message: `User '${friendUsername}' not found.` });
    }

    const { id: friendId, pfp: friendPfp } = friendInfo;

    const result = await shellModel.removeFriend(friendId, friendUsername, friendPfp, id);

    if (result) {
      console.log("Friend has been removed!");
      return res.status(200).json({ message: "Friend status has been updated!" });
    } else {
      return res.status(500).json({ message: "removeFriend returned no result.(backend message)" });
    }

  } catch (error) {
    console.error("removeFriend error:", error);
    return res.status(500).json({
      message: "Something went wrong while removing friends.",
      error: error.message,
    });
  }
}

export async function post(req, res) {
  try {
    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    const urls = [];

    const { caption, hashtags, tweet, type, user } = req.body;

    // parse user first
    let parsedUser = user;
    try {
      if (typeof user === "string") parsedUser = JSON.parse(user);
    } catch (err) {
      console.warn("Failed to parse user JSON:", err.message);
      parsedUser = null;
    }

    if (!parsedUser?.id) {
      return res.status(400).json({ error: "Missing user" });
    }

    const hashtagArray =
      typeof hashtags === "string" && hashtags.trim().length > 0
        ? hashtags
            .split(/\s+/)
            .filter((tag) => tag.startsWith("#"))
            .map((tag) => tag.toLowerCase())
        : [];

    for (const file of uploadedFiles) {
      try {
        const up = await uploadToBucket({ file, folder: `shell/posts/${parsedUser.id}` });
        urls.push(up.publicUrl);
      } catch (e) {
        console.error("uploadToBucket failed:", {
          name: file.originalname,
          mime: file.mimetype,
          size: file.size,
          err: e?.message,
        });
        throw e;
      }
    }

    const mediaPayload = { visualMedia: urls, caption };

    const result = await shellModel.upload(
      mediaPayload,
      hashtagArray,
      tweet,
      type,
      parsedUser.id
    );

    if (result) {
      return res
        .status(200)
        .json({ message: "Post has been saved to the database", post: result });
    }

    return res.status(500).json({ message: "shellModel did not save post to database" });
  } catch (err) {
    console.error("upload error(shellService):", err.message);
    return res.status(500).json({
      message: "Something went wrong while Uploading posts",
      error: err.message,
    });
  }
}

export async function fetchPosts(req, res) {
  try {
    const userId = req.user.id; 
    console.log("fetching posts...");

    const payload = await shellModel.allPostsWithUsersAndLikes(userId);

    if (payload) {
      console.log("Post has been fetched!");
      return res.status(200).json({ message: "Post has been fetched", payload: payload });
    } else {
      return res.status(500).json({ message: "shellModel did not fetch posts" });
    }

  } catch (err) {
    console.error("fetching error(shellService):", err.message);
    return res.status(500).json({
      message: "Something went wrong while fetching posts",
      error: err.message,
    });
  }
}

export async function getPostInteractions(req, res) {
  try {
    const { postId } = req.params;

    const comments = await shellModel.getInteractionsForPost(postId);

    if(comments){
      console.log("Comments has been fetched");
      return res.status(200).json({message: "Comments fetched", payload: comments});
    }else{
      return res.status(500).json({ message: "shellModel did not fetch posts" });
    }
   
  } catch (err) {
    console.error("getPostComments:", err);
    res.status(500).json({ message: "Failed to fetch comments" });
  }
}

export async function createPostInteraction(req, res) {
  try {
    const { postId } = req.params;
    const { text, parent_comment_id = null } = req.body;
    const userId = req.user.id; 

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ message: "Comment text required" });
    }

    const comment = await shellModel.createInteraction({
      postId,
      userId,
      text,
      parent_comment_id
    });

    if(comment){
      console.log("Comment has been created")
       return res.status(201).json({message: "Comment created", payload: comment }); //payload is an object
    }else{
      return res.status(500).json({ message: "shellModel did not create comment" });
    }
   
  } catch (err) {
    console.error("createPostComment:", err);
    res.status(500).json({ message: "Failed to create comment" });
  }
}

export async function togglePostLike(req, res) {
  try {
    const { postId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const result = await shellModel.toggleLike({
      postId,
      userId
    });

    return res.status(200).json({
      message: result.liked ? "Post liked" : "Post unliked",
      payload: result
    });

  } catch (err) {
    console.error("togglePostLike:", err);
    res.status(500).json({ message: "Failed to toggle like" });
  }
}


