import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Copy,
  Download,
  Ellipsis,
  EllipsisVertical,
  Flag,
  Forward,
  Pencil,
  Reply,
  Trash2,
  X,
} from "lucide-react";
import { copyTextToClipboard, isSaveableAttachment, saveAttachmentToDevice } from "./attachmentSave.js";
import { inputMarker, trackInputModality } from "./inputModality.js";
import "./threadActions.css";

/*
 * Opens the menu upward when it would not fit below its trigger in the part of
 * the list that can be seen (`data-drop="up"` in threadActions.css). Without
 * it, a message near the bottom of a phone chat opened its menu under the
 * composer, and only its first item showed.
 */
function placeMenu(details, trigger, menu) {
  if (!details?.open || !trigger || !menu) return;
  const viewport = window.visualViewport;
  let top = viewport ? viewport.offsetTop : 0;
  let bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  // Every scroller or clip around the row cuts the menu off at its edge.
  for (let node = details.parentElement; node; node = node.parentElement) {
    if (!/auto|scroll|hidden|clip/.test(window.getComputedStyle(node).overflowY)) continue;
    const box = node.getBoundingClientRect();
    top = Math.max(top, box.top);
    bottom = Math.min(bottom, box.bottom);
  }
  const anchor = trigger.getBoundingClientRect();
  const below = bottom - anchor.bottom;
  const above = anchor.top - top;
  if (below < menu.offsetHeight + 8 && above > below) details.dataset.drop = "up";
  else delete details.dataset.drop;
}

/**
 * The one message-action menu, for every thread surface on the platform.
 *
 * Rora had four of these: one in Rora Main DMs, one in Look Into, inline text
 * buttons in the Verse chat rooms, and another pair in the Channel Hub
 * Switchboard. They offered different verbs, sat in different places, and only
 * two of them could delete. A person moving between Main and a Verse had to
 * relearn the same interaction each time.
 *
 * Every surface now renders this, so the rules are stated once:
 *
 *  - The trigger is always on the FAR RIGHT of the row, whoever sent it.
 *    Mirroring it to the sender's side meant the control moved as you read
 *    down a conversation, so the target was never in the same place twice.
 *  - Which verbs appear follows the CONTENT, not the surface. Text can be
 *    copied and edited; files and images can be saved; anything can be
 *    replied to, forwarded and reported; only your own can be deleted.
 *  - `<details>` is the whole open/close mechanism. No portal, no focus trap:
 *    the menu is a popover inside a scrolling list, and a portal would need
 *    to track the row's position on every scroll frame.
 */
export default function ThreadMessageActions({
  canReply = false,
  canForward = false,
  canEdit = false,
  canDelete = false,
  hideReply = false,
  canCopy = true,
  messageText = "",
  attachments = [],
  reportSubject = null,
  confirmingDelete = false,
  busy = false,
  deleteLabel = "Delete message",
  size = "default",
  // "vertical" in Rora's phone DMs (owner, 8B); every other surface keeps the
  // horizontal dots.
  triggerIcon = "horizontal",
  open: controlledOpen,
  onOpenChange,
  onReply,
  onForward,
  onEdit,
  onCopy,
  onSave,
  onReport,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}) {
  const detailsRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();
  const [savingUrl, setSavingUrl] = useState("");

  const saveable = (Array.isArray(attachments) ? attachments : []).filter(isSaveableAttachment);
  const copyText = String(messageText || "").trim();
  const showCopy = canCopy && !!copyText && copyText !== "[attachment]";
  const showReport = !!reportSubject && typeof onReport === "function";

  const setOpen = useCallback((next) => {
    if (detailsRef.current) detailsRef.current.open = next;
    onOpenChange?.(next);
  }, [onOpenChange]);

  const place = useCallback(() => {
    placeMenu(detailsRef.current, triggerRef.current, menuRef.current);
  }, []);

  // A parent can force the menu open — that is how a long-press on the row
  // reaches a control the finger never actually touched.
  useEffect(() => {
    if (controlledOpen === undefined || !detailsRef.current) return;
    detailsRef.current.open = !!controlledOpen;
    place();
  }, [controlledOpen, place]);

  // Asking to confirm a delete adds a row, which may no longer fit below.
  useEffect(() => {
    place();
  }, [confirmingDelete, place]);

  useEffect(() => {
    trackInputModality();
  }, []);

  useEffect(() => {
    // While focus is in here, its styling follows whichever input is in use
    // (inputModality.js): a tap after keyboard focus hides it again.
    const remark = (marker) => {
      const details = detailsRef.current;
      if (details && details.contains(document.activeElement)) details.dataset.input = marker;
    };
    const closeFromOutside = (event) => {
      remark("pointer");
      const details = detailsRef.current;
      if (!details?.open || details.contains(event.target)) return;
      details.open = false;
      onOpenChange?.(false);
    };
    const closeFromEscape = (event) => {
      remark("keys");
      if (event.key !== "Escape" || !detailsRef.current?.open) return;
      detailsRef.current.open = false;
      onOpenChange?.(false);
    };
    window.addEventListener("pointerdown", closeFromOutside);
    window.addEventListener("keydown", closeFromEscape);
    return () => {
      window.removeEventListener("pointerdown", closeFromOutside);
      window.removeEventListener("keydown", closeFromEscape);
    };
  }, [onOpenChange]);

  const runAndClose = (handler) => {
    handler?.();
    setOpen(false);
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(copyText);
    onCopy?.(ok);
    setOpen(false);
  };

  const handleSave = async (attachment) => {
    setSavingUrl(String(attachment?.url || ""));
    try {
      const result = await saveAttachmentToDevice(attachment);
      onSave?.(result, attachment);
    } finally {
      setSavingUrl("");
      setOpen(false);
    }
  };

  const hasAnything = (canReply && !hideReply) || canForward || canEdit || canDelete
    || showCopy || showReport || saveable.length > 0;
  if (!hasAnything) return null;

  return (
    <details
      ref={detailsRef}
      className={`rora-msg-actions${size === "compact" ? " is-compact" : ""}`}
      // Which input brought focus here decides whether the focus styling
      // shows (threadActions.css). Set before the browser paints the focus.
      onFocus={(event) => { event.currentTarget.dataset.input = inputMarker(); }}
      onToggle={(event) => {
        place();
        onOpenChange?.(event.currentTarget.open);
      }}
    >
      <summary
        ref={triggerRef}
        className="rora-msg-actions-trigger"
        aria-label="Message actions"
        aria-haspopup="menu"
        aria-controls={menuId}
        title="Message actions"
      >
        {triggerIcon === "vertical"
          ? <EllipsisVertical size={size === "compact" ? 14 : 16} aria-hidden="true" />
          : <Ellipsis size={size === "compact" ? 14 : 16} aria-hidden="true" />}
      </summary>

      <div ref={menuRef} className="rora-msg-actions-popover" id={menuId} role="menu">
        {canReply && !hideReply ? (
          <button type="button" role="menuitem" onClick={() => runAndClose(onReply)}>
            <Reply size={14} aria-hidden="true" /> Reply
          </button>
        ) : null}

        {canForward ? (
          <button type="button" role="menuitem" onClick={() => runAndClose(onForward)}>
            <Forward size={14} aria-hidden="true" /> Forward
          </button>
        ) : null}

        {showCopy ? (
          <button type="button" role="menuitem" onClick={handleCopy}>
            <Copy size={14} aria-hidden="true" /> Copy text
          </button>
        ) : null}

        {canEdit ? (
          <button type="button" role="menuitem" onClick={() => runAndClose(onEdit)}>
            <Pencil size={14} aria-hidden="true" /> Edit message
          </button>
        ) : null}

        {saveable.map((attachment, index) => {
          const url = String(attachment?.url || "");
          const isImage = /^image\//i.test(String(attachment?.type || ""))
            || /\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?|$)/i.test(url);
          return (
            <button
              key={`save-${url}-${index}`}
              type="button"
              role="menuitem"
              disabled={savingUrl === url}
              onClick={() => handleSave(attachment)}
            >
              <Download size={14} aria-hidden="true" />
              {savingUrl === url
                ? "Saving…"
                : saveable.length > 1
                  ? `Save ${isImage ? "image" : "file"} ${index + 1}`
                  : `Save ${isImage ? "image" : "file"}`}
            </button>
          );
        })}

        {showReport ? (
          <button type="button" role="menuitem" onClick={() => runAndClose(() => onReport(reportSubject))}>
            <Flag size={14} aria-hidden="true" /> Report message
          </button>
        ) : null}

        {canDelete ? (
          confirmingDelete ? (
            <>
              <button
                type="button"
                role="menuitem"
                className="is-danger"
                disabled={busy}
                onClick={() => runAndClose(onConfirmDelete)}
              >
                <Trash2 size={14} aria-hidden="true" /> {busy ? "Working…" : "Confirm delete"}
              </button>
              <button type="button" role="menuitem" disabled={busy} onClick={() => runAndClose(onCancelDelete)}>
                <X size={14} aria-hidden="true" /> Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              role="menuitem"
              className="is-danger"
              disabled={busy}
              onClick={onRequestDelete}
            >
              <Trash2 size={14} aria-hidden="true" /> {deleteLabel}
            </button>
          )
        ) : null}
      </div>
    </details>
  );
}
