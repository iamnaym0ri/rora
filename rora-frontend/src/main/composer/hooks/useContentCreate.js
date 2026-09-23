import { useReliableAction } from '../../../platform/useReliableAction.js';
import { useCallback, useState } from "react";

function safeString(value) {
  const text = String(value ?? "").trim();
  return text || "";
}

export default function useContentCreate() {
  const action = useReliableAction("main-composer:1", "main_post", "/rora/main/content/create");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ loaded: 0, total: 0, percent: 0 });
  const [error, setError] = useState("");

  const createContent = useCallback(async ({
    postType,
    textContent,
    caption,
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

      const response = await action.submit(formData);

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
  }, [action]);

  const resetProgress = useCallback(() => {
    setProgress({ loaded: 0, total: 0, percent: 0 });
    setError("");
  }, []);

  return {
    action,
    uploading,
    progress,
    error,
    createContent,
    resetProgress,
  };
}
