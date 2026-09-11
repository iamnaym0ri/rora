// Channel Hub Switchboard — canonical attachment access controller (R4B §9.4).
//
// Pure, non-React, node-testable. Manages per-attachment access state
// (idle → loading → idle|error) for deliberate Open activations and optional
// inline image previews. Signed capabilities are consumed immediately and are
// NEVER stored in state or storage: previews retain only revocable local blob
// URLs. One in-flight request per operation/attachment. Browser operations are
// injected, so this module loads no Axios/DOM client.

export function createAttachmentAccessController({
  verseId,
  transport,
  openUrl,
  loadImageBlob = null,
  createObjectUrl = null,
  revokeObjectUrl = null,
  createAbortController = () => new AbortController(),
} = {}) {
  if (!transport || typeof transport.requestAccess !== "function") {
    throw new TypeError("Attachment access controller requires a transport");
  }
  if (typeof openUrl !== "function") {
    throw new TypeError("Attachment access controller requires an openUrl opener");
  }
  const state = new Map(); // attachmentId -> "loading" | "error"
  const inflight = new Set();
  const listeners = new Set();
  const previews = new Map(); // attachmentId -> { status, objectUrl? }
  const previewInflight = new Map(); // attachmentId -> AbortController
  const previewListeners = new Set();
  let disposed = false;

  const snapshot = () => Object.fromEntries(state);
  const publish = () => { const snap = snapshot(); for (const l of listeners) l(snap); };
  const previewSnapshot = () => Object.fromEntries(previews);
  const publishPreviews = () => {
    const snap = previewSnapshot();
    for (const listener of previewListeners) listener(snap);
  };
  const clearPreviewUrl = (attachmentId) => {
    const current = previews.get(attachmentId);
    if (current?.objectUrl && typeof revokeObjectUrl === "function") {
      try {
        revokeObjectUrl(current.objectUrl);
      } catch {
        // A stale browser object URL is already unusable; cleanup stays best effort.
      }
    }
  };

  return Object.freeze({
    getState: snapshot,
    stateFor: (attachmentId) => state.get(attachmentId) || "idle",
    getPreviewState: previewSnapshot,
    previewStateFor: (attachmentId) => previews.get(attachmentId) || { status: "idle" },
    subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("Listener must be a function");
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    subscribePreviews(listener) {
      if (typeof listener !== "function") throw new TypeError("Listener must be a function");
      previewListeners.add(listener);
      listener(previewSnapshot());
      return () => previewListeners.delete(listener);
    },
    async open(messageId, attachmentId) {
      if (disposed || !attachmentId || inflight.has(attachmentId)) return;
      inflight.add(attachmentId);
      state.set(attachmentId, "loading");
      publish();
      try {
        const capability = await transport.requestAccess({ verseId, messageId, attachmentId });
        if (disposed) return;
        // Hand the URL straight to the browser and keep no reference to it.
        openUrl(capability?.url);
        state.delete(attachmentId);
      } catch {
        if (disposed) return;
        // Content-free: the reason a foreign/expired/missing target failed is
        // never surfaced. A single "error" is all the UI learns.
        state.set(attachmentId, "error");
      } finally {
        inflight.delete(attachmentId);
        if (!disposed) publish();
      }
    },
    async loadPreview(messageId, attachmentId) {
      if (
        disposed
        || !attachmentId
        || previewInflight.has(attachmentId)
        || previews.get(attachmentId)?.status === "ready"
      ) return;
      if (
        typeof loadImageBlob !== "function"
        || typeof createObjectUrl !== "function"
      ) {
        previews.set(attachmentId, { status: "error" });
        publishPreviews();
        return;
      }

      const abortController = createAbortController();
      previewInflight.set(attachmentId, abortController);
      clearPreviewUrl(attachmentId);
      previews.set(attachmentId, { status: "loading" });
      publishPreviews();
      try {
        const capability = await transport.requestAccess(
          { verseId, messageId, attachmentId },
          { signal: abortController.signal },
        );
        if (disposed || previewInflight.get(attachmentId) !== abortController) return;
        // The signed URL lives only as an argument to the immediate byte fetch.
        // Observable state receives a local blob URL, never the capability.
        const blob = await loadImageBlob(capability?.url, { signal: abortController.signal });
        if (disposed || previewInflight.get(attachmentId) !== abortController) return;
        const objectUrl = createObjectUrl(blob);
        previews.set(attachmentId, { status: "ready", objectUrl });
      } catch {
        if (disposed || previewInflight.get(attachmentId) !== abortController) return;
        previews.set(attachmentId, { status: "error" });
      } finally {
        if (previewInflight.get(attachmentId) === abortController) {
          previewInflight.delete(attachmentId);
        }
        if (!disposed) publishPreviews();
      }
    },
    releasePreview(attachmentId) {
      const pending = previewInflight.get(attachmentId);
      pending?.abort?.();
      previewInflight.delete(attachmentId);
      clearPreviewUrl(attachmentId);
      const removed = previews.delete(attachmentId);
      if (removed && !disposed) publishPreviews();
    },
    clearError(attachmentId) {
      if (state.get(attachmentId) === "error") {
        state.delete(attachmentId);
        publish();
      }
    },
    dispose() {
      disposed = true;
      for (const controller of previewInflight.values()) controller.abort?.();
      for (const attachmentId of previews.keys()) clearPreviewUrl(attachmentId);
      state.clear();
      inflight.clear();
      listeners.clear();
      previews.clear();
      previewInflight.clear();
      previewListeners.clear();
    },
    get isDisposed() { return disposed; },
  });
}
