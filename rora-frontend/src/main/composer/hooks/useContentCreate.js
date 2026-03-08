import { useCallback, useState } from "react";
import axios from "../../../axios.jsx";
import { toHashtagString } from "../lib/composerContracts.js";

function safeString(value) {
  const text = String(value ?? "").trim();
  return text || "";
}

export default function useContentCreate() {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ loaded: 0, total: 0, percent: 0 });
  const [error, setError] = useState("");

  const createContent = useCallback(async ({
    postType,
    textContent,
    caption,
    hashtags,
    visibility,
    allowLikes,
    allowComments,
    replyPermission,
    mediaFiles,
    blocks,
  }) => {
    setUploading(true);
    setError("");
    setProgress({ loaded: 0, total: 0, percent: 0 });

    try {
      const formData = new FormData();
      formData.append("postType", safeString(postType) || "post");

      const text = safeString(textContent);
      if (text) formData.append("textContent", text);

      const cap = safeString(caption);
      if (cap) formData.append("caption", cap);

      const tagString = toHashtagString(hashtags);
      if (tagString) formData.append("hashtags", tagString);

      const vis = safeString(visibility);
      if (vis) formData.append("visibility", vis);

      if (typeof allowLikes === "boolean") formData.append("allowLikes", String(allowLikes));
      if (typeof allowComments === "boolean") formData.append("allowComments", String(allowComments));
      if (safeString(replyPermission)) formData.append("replyPermission", safeString(replyPermission));

      if (blocks && typeof blocks === "object") {
        formData.append("blocks", JSON.stringify(blocks));
      }

      const files = Array.isArray(mediaFiles) ? mediaFiles : [];
      files.forEach((file) => {
        if (file instanceof File) {
          formData.append("media", file);
        }
      });

      const response = await axios.post("/rora/main/content/create", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
        onUploadProgress: (event) => {
          const loaded = Number(event?.loaded || 0);
          const total = Number(event?.total || 0);
          const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
          setProgress({ loaded, total, percent });
        },
      });

      setProgress((prev) => ({ ...prev, percent: 100 }));
      return response?.data;
    } catch (err) {
      const message = err?.response?.data?.error
        || err?.response?.data?.message
        || "Failed to publish content.";
      setError(message);
      throw err;
    } finally {
      setUploading(false);
    }
  }, []);

  const resetProgress = useCallback(() => {
    setProgress({ loaded: 0, total: 0, percent: 0 });
    setError("");
  }, []);

  return {
    uploading,
    progress,
    error,
    createContent,
    resetProgress,
  };
}
