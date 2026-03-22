import * as socialModel from "../models/socialModel.js";
import * as identityModel from "../models/identityModel.js";
import * as settingsModel from "../models/settingsModel.js";
import * as blockModel from "../models/blockModel.js";
import { getFullUserByIdentifier } from "./identityService.js";
import {
  emitFriendRequestReceived,
  emitFriendRequestAccepted,
  emitFriendRequestRejected,
} from "./inboxService.js";
import { logger } from "../../shared/logger.js";

// ─── Settings-based policy check ───
async function checkFriendRequestPolicy(receiverId, senderId) {
  try {
    const row = await settingsModel.getSettingsRow(receiverId);
    const policy = row?.settings?.privacy?.friendRequestPolicy || "everyone";

    if (policy === "none") {
      return { allowed: false, reason: "User is not accepting friend requests", policy };
    }

    if (policy === "friends_of_friends") {
      // Check if sender shares a mutual friend with receiver
      const senderFriends = await socialModel.myFriends(senderId);
      const receiverFriends = await socialModel.myFriends(receiverId);

      const senderFriendIds = new Set((senderFriends || []).map((f) => f.friend_id));
      const hasMutual = (receiverFriends || []).some((f) => senderFriendIds.has(f.friend_id));

      if (!hasMutual) {
        return { allowed: false, reason: "You must share a mutual friend to send a request", policy };
      }
    }

    return { allowed: true, policy };
  } catch (err) {
    // Fail-closed: deny friend request if we can't verify policy
    logger.warn({ err, context: 'checkFriendRequestPolicy' }, 'Settings read failed, denying by policy');
    return { allowed: false, reason: "Unable to verify friend request policy", policy: "unavailable" };
  }
}

// --- Notification helpers ---

export async function handleNotificationInsert(notification) {
  const nType = notification.type;
  const pfp = notification.senderPfp || notification.pfp;

  let message, sendersMsg, sType, link;

  const reciver = await identityModel.findUserByIdentifier(notification.reciver);

  if (nType === "friend_request") {
    message = `@${notification.senderU} sent you a friend request.`;
    sendersMsg = `You sent a friend request to @${reciver.username}`;
    link = "/friendsList";
    sType = "friend_request_sender";

    const reciverId = reciver.id;
    const senderId = notification.sender;

    const notificationInsert = await socialModel.notification(reciverId, senderId, nType, sType, message, sendersMsg, link, pfp);

    if (notificationInsert) return notificationInsert;
  }

  if (nType === "notify") {
    message = notification.message;
    link = notification.link;

    const reciverId = notification.reciver;
    const senderId = notification.sender;
    const status = notification.friend;

    const notificationInsert = await socialModel.notification(reciverId, senderId, nType, null, message, null, link, pfp, status);

    if (notificationInsert) return notificationInsert;
  }

  return null;
}

// --- Route handlers ---

export async function notifications(req, res) {
  const { notification } = req.body;

  if (!notification || !notification.reciver || !notification.sender) {
    return res.status(400).json({ message: "Invalid notification payload." });
  }

  try {
    let username;
    let receiverInfo;
    if (typeof notification.reciver === "number") {
      receiverInfo = await identityModel.findUserByIdentifier(notification.reciver);
      username = receiverInfo?.username;
    } else {
      receiverInfo = await identityModel.findUserByIdentifier(notification.reciver);
    }

    // Enforce block check before friend request
    if (notification.type === "friend_request" && receiverInfo?.id) {
      try {
        const blocked = await blockModel.isBlocked(receiverInfo.id, notification.sender);
        if (blocked) {
          return res.status(403).json({ message: "Cannot send friend request to this user" });
        }
      } catch (blockErr) {
        logger.warn({ err: blockErr, context: 'notifications' }, 'Block check failed, denying request');
        return res.status(403).json({
          message: "Unable to verify friend request permissions right now.",
          code: "block_check_unavailable",
        });
      }

      // Enforce friend request policy
      const policyCheck = await checkFriendRequestPolicy(receiverInfo.id, notification.sender);
      if (!policyCheck.allowed) {
        logger.info({ userId: receiverInfo.id, policy: policyCheck.policy, senderId: notification.sender, context: 'notifications' }, 'Friend request blocked by policy');
        return res.status(403).json({ message: policyCheck.reason });
      }
    }

    const result = await handleNotificationInsert(notification);

    if (result) {
      // Also emit to new inbox_events system (fire-and-forget)
      try {
        const receiverInfo = await identityModel.findUserByIdentifier(notification.reciver);
        if (receiverInfo) {
          emitFriendRequestReceived({
            senderId: notification.sender,
            senderUsername: notification.senderU,
            senderPfp: notification.senderPfp || notification.pfp,
            senderDisplayName: notification.senderU,
            receiverId: receiverInfo.id,
          }).catch((e) => logger.error({ err: e, context: 'notifications.inbox' }, 'emitFriendRequestReceived failed'));
        }
      } catch (inboxErr) {
        logger.error({ err: inboxErr, context: 'notifications.inbox' }, 'Friend request event emission failed');
      }

      return res.status(200).json({ message: `You sent a friend request to @${typeof notification.reciver === "number" ? username : notification.reciver}`, result });
    }

    return res.status(500).json({ message: "Failed to create notification" });
  } catch (error) {
    logger.error({ err: error, context: 'notifications' }, 'Failed to create notification');
    return res.status(500).json({ message: "Failed to create notification" });
  }
}

export async function newNotification(req, res) {
  try {
    const userId = req.user.id;
    const result = await socialModel.getNotifications(userId);

    if (result) {
      return res.status(200).json({ message: "Notifications Fetched!", notification: result });
    }

    return res.status(500).json({ message: "Failed to fetch notifications" });
  } catch (error) {
    logger.error({ err: error, context: 'newNotification' }, 'Failed to fetch notifications');
    return res.status(500).json({ message: "Failed to fetch notifications" });
  }
}

export async function previousFriendRqst(req, res) {
  const { senderId, reciverU, duplicate, other } = req.query;

  try {
    const reciver = await identityModel.findUserByIdentifier(reciverU);
    if (!reciver) return res.status(404).json({ message: "User not found", previousReq: [] });
    const reciverId = reciver.id;

    if (duplicate) {
      const result = await socialModel.prevFriendReqst(reciverId, senderId, duplicate);

      if (result.length != 0 && result[0].senders_notification) {
        return res.status(200).json({ previousReq: [] });
      }
      return res.status(200).json({ previousReq: result });
    } else if (other) {
      const result = await socialModel.prevFriendReqst(reciverId, senderId, false, other);

      if (result.length != 0 && !result[0].friend_status) {
        return res.status(200).json({ previousReq: [] });
      }
      return res.status(200).json({ previousReq: result });
    } else {
      const result = await socialModel.prevFriendReqst(reciverId, senderId);
      return res.status(200).json({ previousReq: result });
    }
  } catch (error) {
    logger.error({ err: error, context: 'previousFriendRqst' }, 'Failed to check friend request status');
    return res.status(500).json({ message: "Failed to check friend request status", previousReq: [] });
  }
}

export async function updateReqTag(req, res) {
  const { id, state, idString } = req.body;

  try {
    let result;

    if (idString) {
      const senderInfo = await identityModel.findUserByIdentifier(id);
      if (!senderInfo) return res.status(404).json({ message: "User not found" });
      result = await socialModel.updateTag(senderInfo.id, state);
    } else {
      result = await socialModel.updateTag(id, state);
    }

    if (result) {
      // Emit inbox event for rejection (fire-and-forget)
      if (state === "reject") {
        try {
          const rejecterId = req.user?.id;
          const rejectorUsername = req.user?.username;
          const senderId = idString ? (await identityModel.findUserByIdentifier(id))?.id : id;
          if (rejecterId && senderId) {
            emitFriendRequestRejected({
              rejecterId,
              rejectorUsername,
              senderId: Number(senderId),
            }).catch((e) => logger.error({ err: e, context: 'updateReqTag.inbox' }, 'emitFriendRequestRejected failed'));
          }
        } catch (inboxErr) {
          logger.error({ err: inboxErr, context: 'updateReqTag.inbox' }, 'Friend reject event emission failed');
        }
      }

      return res.status(200).json({ message: "Tag updated", updatedRow: result });
    }

    return res.status(404).json({ message: "No notification found to update." });
  } catch (error) {
    logger.error({ err: error, context: 'updateReqTag' }, 'Failed to update request tag');
    return res.status(500).json({ message: "Failed to update tag" });
  }
}

export async function newFriend(req, res) {
  const { user, friendU } = req.body;

  try {
    const friendInfo = await identityModel.findUserByIdentifier(friendU);
    if (!friendInfo) return res.status(404).json({ message: "Friend not found." });

    const friendId = friendInfo.id;
    const userId = user.id;

    const result = await socialModel.friends(userId, friendId);
    const secResult = await socialModel.friends(friendId, userId);

    if (!result || !secResult) {
      return res.status(500).json({ message: "Friend could not be added to the list!" });
    }

    const notification = {
      reciver: friendId,
      sender: userId,
      type: "notify",
      message: `@${user.username} accepted your friend request`,
      link: "/viewProfile",
      pfp: user.pfp,
      friend: "accepted",
    };

    const result2 = await handleNotificationInsert(notification);

    if (!result2) {
      return res.status(500).json({ message: "Failed to add notification" });
    }

    // Also emit to new inbox_events system (fire-and-forget)
    try {
      emitFriendRequestAccepted({
        accepterId: userId,
        accepterUsername: user.username,
        accepterPfp: user.pfp,
        senderId: friendId,
      }).catch((e) => logger.error({ err: e, context: 'newFriend.inbox' }, 'emitFriendRequestAccepted failed'));
    } catch (inboxErr) {
      logger.error({ err: inboxErr, context: 'newFriend.inbox' }, 'Friend accept event emission failed');
    }

    return res.status(200).json({ result, message: "Friend added!" });
  } catch (error) {
    logger.error({ err: error, context: 'newFriend' }, 'Failed to add friend');
    return res.status(500).json({ message: "Failed to add friend" });
  }
}

export async function friends(req, res) {
  try {
    const userId = req.user.id;
    const result = await socialModel.myFriends(userId);

    if (result) {
      return res.status(200).json({ message: "Friends Pulled!", friends: result });
    }

    return res.status(500).json({ message: "Failed to fetch friends" });
  } catch (error) {
    logger.error({ err: error, context: 'friends' }, 'Failed to fetch friends');
    return res.status(500).json({ message: "Failed to fetch friends" });
  }
}

export async function removeFr(req, res) {
  try {
    const { friendUsername, id } = req.body;

    if (!friendUsername || !id) {
      return res.status(400).json({ message: "critical data missing in social service removeFr!" });
    }

    const friendInfo = await getFullUserByIdentifier(friendUsername);

    if (!friendInfo) {
      return res.status(404).json({ message: `User '${friendUsername}' not found.` });
    }

    const { id: friendId, pfp: friendPfp } = friendInfo;

    const result = await socialModel.removeFriend(friendId, friendUsername, friendPfp, id);

    if (result) {
      return res.status(200).json({ message: "Friend status has been updated!" });
    } else {
      return res.status(500).json({ message: "removeFriend returned no result.(backend message)" });
    }
  } catch (error) {
    logger.error({ err: error, context: 'removeFriend' }, 'Failed to remove friend');
    return res.status(500).json({
      message: "Something went wrong while removing friends.",
      error: "Something went wrong. Please try again.",
    });
  }
}

export async function cancelFriendRequest(req, res) {
  try {
    const senderId = req.user?.id;
    const receiverUsername = String(req.body?.receiverUsername || "").trim();
    if (!senderId || !receiverUsername) {
      return res.status(400).json({ message: "Missing sender or receiver." });
    }

    const receiver = await identityModel.findUserByIdentifier(receiverUsername);
    if (!receiver?.id) {
      return res.status(404).json({ message: "Receiver not found." });
    }

    const updated = await socialModel.cancelOutgoingFriendRequest(senderId, receiver.id);
    return res.status(200).json({
      message: updated.length > 0 ? "Friend request cancelled." : "No pending friend request found.",
      removed: updated.length > 0,
    });
  } catch (error) {
    logger.error({ err: error, context: 'cancelFriendRequest' }, 'Failed to cancel friend request');
    return res.status(500).json({ message: "Failed to cancel friend request." });
  }
}
