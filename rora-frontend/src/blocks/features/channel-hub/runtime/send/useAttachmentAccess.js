// Channel Hub Switchboard — canonical attachment access hook (R4B §9.4).
//
// Thin React binding over `createAttachmentAccessController`. It builds the
// browser access transport (credentialed Axios), a safe anchor opener, and a
// private-image byte loader. Capability URLs are never retained: inline previews
// expose only revocable local blob URLs and disposal revokes them.
//
// Media Gateway note. The access receipt used to carry a signed Supabase
// Storage URL, which was self-authenticating and therefore fetched with
// `credentials: "omit"`. It now carries a Rora byte route, whose authority is
// the viewer's own session — so the byte fetch must send credentials, and the
// opener must be able to carry them too. Everything else about this file is
// unchanged: the capability still lives only as an argument to the immediate
// fetch, and observable state still receives a blob URL and nothing else.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../../../axios.jsx";
import { createAttachmentAccessTransport } from "./attachmentAccessTransport.js";
import { createAttachmentAccessController } from "./attachmentAccessController.js";

function browserOpenUrl(url) {
  if (typeof document === "undefined" || typeof url !== "string" || !/^https?:\/\//i.test(url)) return;
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

async function browserLoadImageBlob(url, { signal } = {}) {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url) || typeof fetch !== "function") {
    throw new TypeError("Image preview capability is invalid");
  }
  const response = await fetch(url, {
    method: "GET",
    // The byte route re-checks chat authority and moderation visibility for
    // THIS viewer on every request; without the session cookie it has nobody to
    // check and answers 401.
    credentials: "include",
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    const error = new Error("Image preview unavailable");
    error.status = response.status;
    throw error;
  }
  const blob = await response.blob();
  if (!String(blob?.type || "").toLowerCase().startsWith("image/")) {
    throw new TypeError("Attachment preview is not an image");
  }
  return blob;
}

const defaultCreateController = (verseId) => createAttachmentAccessController({
  verseId,
  transport: createAttachmentAccessTransport({ client: axios }),
  openUrl: browserOpenUrl,
  loadImageBlob: browserLoadImageBlob,
  createObjectUrl: (blob) => URL.createObjectURL(blob),
  revokeObjectUrl: (url) => URL.revokeObjectURL(url),
});

export function useAttachmentAccess({ verseId = null, createController = defaultCreateController } = {}) {
  const controllerRef = useRef(null);
  const [accessState, setAccessState] = useState({});
  const [previewState, setPreviewState] = useState({});
  const key = verseId || null;
  const [readyKey, setReadyKey] = useState(null);

  useEffect(() => {
    if (!key) {
      controllerRef.current = null;
      setReadyKey(null);
      setAccessState({});
      setPreviewState({});
      return undefined;
    }
    const controller = createController(verseId);
    controllerRef.current = controller;
    setReadyKey(String(key));
    const unsubscribe = controller.subscribe(setAccessState);
    const unsubscribePreviews = controller.subscribePreviews(setPreviewState);
    return () => {
      unsubscribe();
      unsubscribePreviews();
      controller.dispose();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, createController]);

  const openAttachment = useCallback((messageId, attachmentId) => {
    controllerRef.current?.open(messageId, attachmentId);
  }, []);
  const clearError = useCallback((attachmentId) => {
    controllerRef.current?.clearError(attachmentId);
  }, []);
  const loadAttachmentPreview = useCallback((messageId, attachmentId) => {
    controllerRef.current?.loadPreview(messageId, attachmentId);
  }, []);
  const releaseAttachmentPreview = useCallback((attachmentId) => {
    controllerRef.current?.releasePreview(attachmentId);
  }, []);

  return useMemo(
    () => ({
      ready: !!key && readyKey === String(key),
      accessState,
      previewState,
      openAttachment,
      loadAttachmentPreview,
      releaseAttachmentPreview,
      clearError,
    }),
    [
      accessState,
      key,
      previewState,
      readyKey,
      openAttachment,
      loadAttachmentPreview,
      releaseAttachmentPreview,
      clearError,
    ],
  );
}
