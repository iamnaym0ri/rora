import { composerStages } from '../../../platform/useComposerStages.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { useReliableAction } from '../../../platform/useReliableAction.js';
import { unusableFileError, unusableFileMessage } from '../../../platform/mediaRefusal.js';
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
    // The author's sensitivity mark. It was missing from this list, and a
    // destructure that does not name a key drops it silently: the overlay
    // passed `contentWarning`, this hook never read it, nothing appended it,
    // and the switch published clean posts while reporting itself as on. The
    // API contract test could not see it either, because it posts the field
    // directly. Only clicking Publish in a browser shows it.
    contentWarning,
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
      // Sent whenever it is a boolean, including `false`, so the field is part
      // of the reliable-action fingerprint either way — toggling it on a retry
      // has to be a different request, not a silent change to the same one.
      if (typeof contentWarning === "boolean") formData.append("contentWarning", String(contentWarning));
      if (safeString(replyPermission)) formData.append("replyPermission", safeString(replyPermission));

      if (blocks && typeof blocks === "object") {
        formData.append("blocks", JSON.stringify(blocks));
      }

      const files = Array.isArray(mediaFiles) ? mediaFiles : [];
      const account = nativeSessionBoundary.account();
      const stagedMedia = files.length ? await composerStages.select(account, 'main-composer:1', { kind: 'main_post' }, files, { retry: true }) : null;
      if (stagedMedia) formData.append('stagedMedia', JSON.stringify(stagedMedia));

      const response = await action.submit(formData);
      if (stagedMedia) await composerStages.consumed(account, 'main-composer:1', { kind: 'main_post' }, stagedMedia.operationId);

      setProgress((prev) => ({ ...prev, percent: 100 }));
      return response?.data;
    } catch (err) {
      const message = err.stageRecovery ? err.message : unusableFileError(err) ? unusableFileMessage(err.response.data.code) : err?.response?.data?.error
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
    uploadFailed: err => setError(err.stageRecovery ? err.message : "The file upload is not confirmed. Publish checks again; you can also remove the file. Your draft is kept."),
    stageFiles: files => !action.saved() && composerStages.select(nativeSessionBoundary.account(), 'main-composer:1', { kind: 'main_post' }, files),
    uploading,
    progress,
    error,
    createContent,
    resetProgress,
  };
}
