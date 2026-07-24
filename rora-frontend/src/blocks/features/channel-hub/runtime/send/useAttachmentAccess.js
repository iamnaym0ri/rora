// Channel Hub Switchboard — canonical attachment access hook (R4B §9.4).
//
// Thin React binding over `createAttachmentAccessController`. It builds the
// browser access transport (credentialed Axios) and a safe anchor opener, keeps
// one controller per Verse, exposes per-attachment state plus a deliberate
// `openAttachment`, and disposes on unmount. No signed URL is ever retained.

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

const defaultCreateController = (verseId) => createAttachmentAccessController({
  verseId,
  transport: createAttachmentAccessTransport({ client: axios }),
  openUrl: browserOpenUrl,
});

export function useAttachmentAccess({ verseId = null, createController = defaultCreateController } = {}) {
  const controllerRef = useRef(null);
  const [accessState, setAccessState] = useState({});
  const key = verseId || null;

  useEffect(() => {
    if (!key) {
      controllerRef.current = null;
      setAccessState({});
      return undefined;
    }
    const controller = createController(verseId);
    controllerRef.current = controller;
    const unsubscribe = controller.subscribe(setAccessState);
    return () => {
      unsubscribe();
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

  return useMemo(() => ({ accessState, openAttachment, clearError }), [accessState, openAttachment, clearError]);
}
