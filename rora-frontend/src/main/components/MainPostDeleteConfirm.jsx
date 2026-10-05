import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "../../axios.jsx";
import useModalFocus from "../mobile/useModalFocus.js";
import { useDismissLayer } from "../../platform/useDismissLayer.js";
import { MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import { deleteMainPost, MAIN_POST_DELETE_OUTCOME, mainPostDeleteCopy } from "../contracts/mainPostDelete.js";

/**
 * Deleting one's own Main post, after a confirmation (8B Main acceptance).
 *
 * The post goes only once the server says so (deleteMainPost: a 200, or a 404
 * after an earlier success). Until then the dialog stays, busy, and nothing
 * dismisses it halfway (Back, Escape, the scrim, a swipe). A failure stays in
 * the dialog, inline, with a retry; there is no toast (owner). On a phone it is
 * a bottom sheet like the app's other confirmations (CloseDmConfirm); on wider
 * screens an alert dialog. Both follow the modal contract: focus moves in, to
 * "Keep it" first, the app behind is inert, and focus returns on close.
 */
export default function MainPostDeleteConfirm({
  open,
  postId,
  postKind = "post",
  mobileMode = false,
  onCancel,
  onDeleted,
  http = axios,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const cardRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    busyRef.current = false;
    setBusy(false);
    setError("");
  }, [open, postId]);

  const cancel = useCallback((event) => {
    // Escape belongs to this top dialog even if cancellation synchronously
    // updates the composer's later window listener before this event bubbles.
    if (event?.key === "Escape") event.preventDefault();
    if (busyRef.current) return;
    onCancel?.();
  }, [onCancel]);

  const confirm = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await deleteMainPost(http, postId);
      onDeleted?.(postId, result);
    } catch (failure) {
      setError(failure?.message || mainPostDeleteCopy[MAIN_POST_DELETE_OUTCOME.FAILED]);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [http, onDeleted, postId]);

  // Wider screens: the alert dialog joins the modal contract itself (the phone
  // sheet registers its own Back, Escape and focus).
  useModalFocus({ active: Boolean(open) && !mobileMode, containerRef: cardRef, onEscape: cancel });
  useDismissLayer(Boolean(open) && !mobileMode, cancel);

  const title = mainPostDeleteCopy.title(postKind);
  const card = (
    <div
      ref={mobileMode ? undefined : cardRef}
      className="rora-mod-card main-post-delete-card"
      {...(mobileMode ? {} : {
        role: "alertdialog",
        "aria-modal": "true",
        "aria-labelledby": "main-post-delete-title",
        tabIndex: -1,
      })}
      aria-describedby="main-post-delete-body"
      aria-busy={busy || undefined}
      data-role="main-post-delete-confirm"
      onMouseDown={(event) => event.stopPropagation()}
    >
      {mobileMode ? null : (
        <header className="rora-mod-head">
          <div className="rora-mod-head-copy">
            <h3 id="main-post-delete-title">{title}</h3>
          </div>
        </header>
      )}
      <div className="rora-mod-body">
        <p id="main-post-delete-body" className="rora-mod-lede">{mainPostDeleteCopy.body}</p>
        {error ? <p className="rora-mod-error" role="alert" data-role="main-post-delete-error">{error}</p> : null}
      </div>
      <footer className="rora-mod-foot">
        <button type="button" className="rora-mod-btn" onClick={cancel} disabled={busy}>
          {mainPostDeleteCopy.cancel}
        </button>
        <button
          type="button"
          className="rora-mod-btn is-primary is-danger"
          onClick={() => { void confirm(); }}
          disabled={busy}
          data-role="main-post-delete-submit"
        >
          {busy ? mainPostDeleteCopy.pending : error ? mainPostDeleteCopy.retry : mainPostDeleteCopy.confirm}
        </button>
      </footer>
    </div>
  );

  if (mobileMode) {
    return (
      <MobileBottomSheet
        open={Boolean(open)}
        className="main-post-delete-sheet"
        title={title}
        kicker="Main"
        labelledBy="main-post-delete-sheet-title"
        onClose={cancel}
        dismissible={!busy}
      >
        {card}
      </MobileBottomSheet>
    );
  }

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="rora-mod-overlay main-post-delete-overlay" role="presentation" onMouseDown={busy ? undefined : cancel}>
      {card}
    </div>,
    document.body,
  );
}
