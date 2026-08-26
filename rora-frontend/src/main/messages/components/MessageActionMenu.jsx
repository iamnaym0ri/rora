import { Ellipsis, Forward, MessageCircle, Pencil, Trash2, X } from "lucide-react";
import { useEffect, useRef } from "react";

export default function MessageActionMenu({
  mine = false,
  canEdit = false,
  canReply = false,
  canDelete = false,
  canForward = false,
  confirmingDelete = false,
  busy = false,
  deleteLabel = "Unsend for everyone",
  onEdit,
  onReply,
  onForward,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}) {
  const detailsRef = useRef(null);
  useEffect(() => {
    const closeFromOutside = (event) => {
      const details = detailsRef.current;
      if (!details?.open || details.contains(event.target)) return;
      details.open = false;
    };
    const closeFromEscape = (event) => {
      if (event.key === "Escape" && detailsRef.current?.open) detailsRef.current.open = false;
    };
    window.addEventListener("pointerdown", closeFromOutside);
    window.addEventListener("keydown", closeFromEscape);
    return () => {
      window.removeEventListener("pointerdown", closeFromOutside);
      window.removeEventListener("keydown", closeFromEscape);
    };
  }, []);
  const runAndClose = (handler) => {
    handler?.();
    if (detailsRef.current) detailsRef.current.open = false;
  };

  if (!canReply && !canEdit && !canDelete && !canForward) return null;

  return (
    <details ref={detailsRef} className={`main-message-action-menu${mine ? " is-self" : ""}`}>
      <summary aria-label="Message actions" title="Message actions">
        <Ellipsis size={17} aria-hidden="true" />
      </summary>
      <div className="main-message-action-menu-popover" role="menu">
        {canReply ? (
          <button type="button" role="menuitem" onClick={() => runAndClose(onReply)}>
            <MessageCircle size={14} /> Reply
          </button>
        ) : null}
        {canForward ? (
          <button type="button" role="menuitem" onClick={() => runAndClose(onForward)}>
            <Forward size={14} /> Forward
          </button>
        ) : null}
        {canEdit ? (
          <button type="button" role="menuitem" onClick={() => runAndClose(onEdit)}>
            <Pencil size={14} /> Edit
          </button>
        ) : null}
        {canDelete ? (
          confirmingDelete ? (
            <>
              <button type="button" role="menuitem" className="is-danger" disabled={busy} onClick={() => runAndClose(onConfirmDelete)}>
                <Trash2 size={14} /> {busy ? "Working…" : "Confirm"}
              </button>
              <button type="button" role="menuitem" disabled={busy} onClick={() => runAndClose(onCancelDelete)}>
                <X size={14} /> Cancel
              </button>
            </>
          ) : (
            <button type="button" role="menuitem" className="is-danger" disabled={busy} onClick={onRequestDelete}>
              <Trash2 size={14} /> {deleteLabel}
            </button>
          )
        ) : null}
      </div>
    </details>
  );
}
