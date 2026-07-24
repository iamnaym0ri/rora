// Channel Hub Switchboard — canonical attachment access controller (R4B §9.4).
//
// Pure, non-React, node-testable. Manages per-attachment access state
// (idle → loading → idle|error) for deliberate Open activations and performs a
// strict open-and-forget: the short-lived signed URL is handed straight to the
// browser via the injected `openUrl` and is NEVER stored in state, closures, or
// storage after handoff. One in-flight request per attachment. The transport
// and opener are injected (the hook supplies browser implementations; tests
// supply fakes), so this module loads no Axios/DOM client.

export function createAttachmentAccessController({ verseId, transport, openUrl } = {}) {
  if (!transport || typeof transport.requestAccess !== "function") {
    throw new TypeError("Attachment access controller requires a transport");
  }
  if (typeof openUrl !== "function") {
    throw new TypeError("Attachment access controller requires an openUrl opener");
  }
  const state = new Map(); // attachmentId -> "loading" | "error"
  const inflight = new Set();
  const listeners = new Set();
  let disposed = false;

  const snapshot = () => Object.fromEntries(state);
  const publish = () => { const snap = snapshot(); for (const l of listeners) l(snap); };

  return Object.freeze({
    getState: snapshot,
    stateFor: (attachmentId) => state.get(attachmentId) || "idle",
    subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("Listener must be a function");
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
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
    clearError(attachmentId) {
      if (state.get(attachmentId) === "error") {
        state.delete(attachmentId);
        publish();
      }
    },
    dispose() {
      disposed = true;
      state.clear();
      inflight.clear();
      listeners.clear();
    },
    get isDisposed() { return disposed; },
  });
}
