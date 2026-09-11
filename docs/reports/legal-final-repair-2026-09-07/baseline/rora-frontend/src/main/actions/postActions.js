import axios from "../../axios.jsx";
import toast from "react-hot-toast";

export async function createPost({ files, text, caption, hashtags, type }, user, closeOverlay, triggerFeedRefresh) {
  try {
    let result;

    if (type === "tweet") {
      result = await axios.post("/rora/main/upload", {
        type,
        tweet: text,
        user,
      });
    } else {
      const formData = new FormData();

      if (files && files.length > 0) {
        files.forEach((file) => formData.append("media", file));
      }

      formData.append("caption", caption || "");
      formData.append("hashtags", hashtags || "");
      formData.append("type", type);
      formData.append("user", JSON.stringify(user));

      result = await axios.post("/rora/main/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    }

    if (result) {
      closeOverlay();
      triggerFeedRefresh();
      toast.success(type === "tweet" ? "Successfully Tweeted!" : "Successfully Posted!");
    }
  } catch (error) {
    closeOverlay();
    console.error("Posting error:", error);
    const msg = error.response?.data?.message || "Failed to post.";
    toast.error(msg);
  }
}

export async function sharePost(item) {
  const postId = item?.id;
  if (!postId) {
    toast.error("Unable to share this post.");
    return;
  }

  const shareUrl = `${window.location.origin}/app#post-${postId}`;

  try {
    if (navigator.share) {
      await navigator.share({
        title: "Rora",
        text: "Check this out",
        url: shareUrl,
      });
      return;
    }

    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Post link copied.");
      return;
    }

    toast.error("Sharing is not available on this device.");
  } catch (error) {
    if (error?.name !== "AbortError") {
      toast.error("Failed to share post.");
    }
  }
}
