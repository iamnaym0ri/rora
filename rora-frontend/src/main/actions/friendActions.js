import axios from "../../axios.jsx";
import toast from "react-hot-toast";

function buildNotification(user, username) {
  return {
    sender: user.id,
    senderU: user.username,
    senderPfp: user.pfp,
    reciver: username,
    type: "friend_request",
  };
}

export async function executeFriendCheck({ user, username, navigate, openFriendRequest }) {
  if (!username) {
    toast.error("Unable to open profile.");
    return;
  }

  const notification = buildNotification(user, username);

  if (user.username === username) {
    navigate("/app");
    return;
  }

  const same = await axios.get(`/rora/main/previousFrndReq?reciverU=${notification.reciver}&senderId=${notification.sender}&duplicate=${true}`);
  const senderSide = await axios.get(`/rora/main/previousFrndReq?reciverU=${notification.reciver}&senderId=${notification.sender}&other=${true}`);
  const previous = await axios.get(`/rora/main/previousFrndReq?reciverU=${notification.reciver}&senderId=${notification.sender}`);

  const previousArray = previous.data.previousReq;
  const sameArray = same.data.previousReq;
  const senderSideArray = senderSide.data.previousReq;

  if (
    (senderSideArray.length !== 0 && senderSideArray[0].type === "notify" && senderSideArray[0].friend_status !== "removed") ||
    (sameArray.length !== 0 && sameArray[0].friend_status === "accepted")
  ) {
    navigate("/viewProfile", { state: { username: username.slice(0) } });
    return;
  }

  if (sameArray.length !== 0 && sameArray[0].friend_status !== "removed") {
    openFriendRequest("mutual", username, null);
  } else if (previousArray.length !== 0 && previousArray[0].type !== "friend_request_sender" && previousArray[0].friend_status !== "removed") {
    openFriendRequest("previous", username, null);
  } else {
    openFriendRequest("new", username, null);
  }
}

export async function sendFriendRequest(user, username, closeFriendRequest) {
  try {
    const notification = buildNotification(user, username);
    const response = await axios.post("/rora/main/notifications", { notification });

    if (response.status === 200 || response.status === 201) {
      closeFriendRequest();
      toast.success(response.data.message || "Friend request sent!", { duration: 5000 });
    } else {
      toast.error("Something went wrong. Try again.");
    }
  } catch (error) {
    console.error("Friend request error:", error);
    const msg = error.response?.data?.message || "Failed to send friend request.";
    toast.error(msg);
  }
}

export async function acceptFriendRequest(user, username, closeFriendRequest) {
  try {
    const result = await axios.post("/rora/main/friendsList", { friendU: username, user: user });
    if (result) {
      const result2 = await axios.post("/rora/main/updateTag", { id: username, state: "accept", idString: true });
      if (result2) {
        closeFriendRequest();
        toast.success(`${username} has been added to your Friends List✨`);
      }
    }
  } catch (error) {
    console.error("Friend Adding Error:", error);
    const msg = error.response?.data?.message || "Failed to add friend.";
    toast.error(msg);
  }
}
