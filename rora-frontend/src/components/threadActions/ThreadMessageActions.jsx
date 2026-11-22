import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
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
import { firstMenuItem, focusIsOnMenuItem, isTextEntry } from "./menuFocus.js";
import { useDismissLayer } from "../../platform/useDismissLayer.js";
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import useImageSavePolicy from '../media/useImageSavePolicy.js';
import { IMAGE_SAVE_RESTRICTED, isImageAttachment, requestImageSave } from '../media/contentPolicy.js';
import "./threadActions.css";

// From when the app loads, not from the first menu that mounts: the tap that
// opens a conversation comes before any menu exists, and it is what tells the
// menus a finger is in use.
trackInputModality();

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
 *  - Focus is managed without a trap: it moves to the first item when the
 *    menu opens, back to the trigger before the menu closes, and Android's
 *    back button closes the menu like Escape does.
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
  imageSaveVerseId,
  reportSubject = null,
  confirmingDelete = false,
  busy = false,
  deleteLabel = "Delete message",
  // Refinement list 02: a Verse comment's menu names its verbs for a comment.
  editLabel = "Edit message",
  reportLabel = "Report message",
  triggerLabel = "Message actions",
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
  const confirmRef = useRef(null);
  const menuId = useId();
  const [savingUrl, setSavingUrl] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const candidates = (Array.isArray(attachments) ? attachments : []).filter(isSaveableAttachment);
  const hasImage = candidates.some(isImageAttachment);
  const policy = useImageSavePolicy(imageSaveVerseId, isOpen && hasImage);
  const saveable = candidates.filter(item => !isImageAttachment(item) || policy.allowed);
  const [saveNotice, setSaveNotice] = useState('');
  const saveFlight = useRef(false), saveLifetime = useRef(0);
  const attachmentScope = JSON.stringify(candidates);
  useEffect(() => { const owner = saveLifetime; owner.current++; return () => { owner.current++; }; }, [attachmentScope, policy.verseId]);
  const copyText = String(messageText || "").trim();
  const showCopy = canCopy && !!copyText && copyText !== "[attachment]";
  const showReport = !!reportSubject && typeof onReport === "function";
  const hasAnything = (canReply && !hideReply) || canForward || canEdit || canDelete
    || showCopy || showReport || candidates.length > 0;

  // Closing the menu removes its items, and focus on one of them would fall
  // to <body>: a screen reader starts again from the top of the page. Every
  // close hands focus back to the trigger first, and an item's own action
  // runs after that, so a sheet it opens remembers the trigger as the place
  // to return to. Focus that is elsewhere (the composer) is left alone.
  const returnFocusToTrigger = useCallback(() => {
    if (typeof document === "undefined") return;
    if (focusIsOnMenuItem(detailsRef.current, triggerRef.current, document.activeElement)) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const setOpen = useCallback((next) => {
    if (!next) returnFocusToTrigger();
    if (detailsRef.current) detailsRef.current.open = next;
    setIsOpen(!!next);
    onOpenChange?.(next);
  }, [onOpenChange, returnFocusToTrigger]);

  // However it opened (a tap, a key, a long press on the row, a screen
  // reader), focus moves to the first item so the menu is announced and
  // usable from where focus is. Not from a text field: that would drop the
  // keyboard (menuFocus.js), and a screen reader reaches the items next
  // after the trigger anyway.
  const focusFirstItem = useCallback(() => {
    if (typeof document === "undefined" || isTextEntry(document.activeElement)) return;
    firstMenuItem(menuRef.current)?.focus({ preventScroll: true });
  }, []);

  // Android's back button closes the open menu before it leaves the screen.
  useDismissLayer(isOpen && hasAnything, () => setOpen(false));

  const place = useCallback(() => {
    placeMenu(detailsRef.current, triggerRef.current, menuRef.current);
  }, []);

  // A parent can force the menu open — that is how a long-press on the row
  // reaches a control the finger never actually touched.
  useEffect(() => {
    if (controlledOpen === undefined || !detailsRef.current) return;
    if (!controlledOpen) returnFocusToTrigger();
    detailsRef.current.open = !!controlledOpen;
    place();
  }, [controlledOpen, place, returnFocusToTrigger]);

  // Asking to confirm a delete adds a row, which may no longer fit below.
  useEffect(() => {
    place();
  }, [confirmingDelete, policy.state, saveNotice, place]);

  // ...and swaps out the item that asked, so focus on it would fall to
  // <body> with nothing said. Focus moves to the confirmation before paint,
  // and its name says what it confirms. Not from a text field (menuFocus.js).
  useLayoutEffect(() => {
    if (!confirmingDelete || !detailsRef.current?.open) return;
    if (typeof document === "undefined" || isTextEntry(document.activeElement)) return;
    confirmRef.current?.focus({ preventScroll: true });
  }, [confirmingDelete]);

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
      setOpen(false);
    };
    window.addEventListener("pointerdown", closeFromOutside);
    window.addEventListener("keydown", closeFromEscape);
    return () => {
      window.removeEventListener("pointerdown", closeFromOutside);
      window.removeEventListener("keydown", closeFromEscape);
    };
  }, [onOpenChange, setOpen]);

  const runAndClose = (handler) => {
    returnFocusToTrigger();
    handler?.();
    setOpen(false);
  };

  const handleCopy = async () => {
    returnFocusToTrigger();
    const ok = await copyTextToClipboard(copyText);
    onCopy?.(ok);
    setOpen(false);
  };

  const handleSave = async (attachment) => {
    if (saveFlight.current || (isImageAttachment(attachment) && !policy.allowed)) return;
    saveFlight.current = true;
    const visit = saveLifetime.current, account = nativeSessionBoundary.capture();
    const current = () => visit === saveLifetime.current && nativeSessionBoundary.current(account);
    // Before the item is disabled ("Saving…"), which would drop its focus.
    returnFocusToTrigger();
    setSavingUrl(String(attachment?.url || ""));
    setSaveNotice('');
    try {
      const result = isImageAttachment(attachment) ? await requestImageSave({ verseId: policy.verseId, current,
        read: async () => (await axios.get(policy.path, { timeout: 15000, roraLocalVerseRead: true })).data,
        transfer: () => saveAttachmentToDevice(attachment),
      }) : await saveAttachmentToDevice(attachment);
      if (!current()) return;
      if (result.reason === 'restricted' || result.reason === 'unavailable') {
        setSaveNotice(result.reason === 'restricted' ? IMAGE_SAVE_RESTRICTED : 'Image download settings are unavailable.');
        void policy.load(); return;
      }
      onSave?.(result, attachment);
      setOpen(false);
    } catch {
      if (current()) setSaveNotice('The attachment could not be saved.');
    } finally {
      saveFlight.current = false;
      if (current()) setSavingUrl("");
    }
  };

  if (!hasAnything) return null;

  return (
    <details
      ref={detailsRef}
      className={`rora-msg-actions${size === "compact" ? " is-compact" : ""}`}
      // Which input brought focus here decides whether the focus styling
      // shows (threadActions.css). Set before the browser paints the focus.
      onFocus={(event) => { event.currentTarget.dataset.input = inputMarker(); }}
      onToggle={(event) => {
        const open = event.currentTarget.open;
        place();
        setIsOpen(open);
        onOpenChange?.(open);
        if (open) focusFirstItem();
      }}
    >
      <summary
        ref={triggerRef}
        // Closing from the trigger itself: Safari leaves focus on the item
        // that had it, which is about to disappear.
        onClick={() => { if (detailsRef.current?.open) returnFocusToTrigger(); }}
        className="rora-msg-actions-trigger"
        aria-label={triggerLabel}
        aria-haspopup="menu"
        aria-controls={menuId}
        title={triggerLabel}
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
            <Pencil size={14} aria-hidden="true" /> {editLabel}
          </button>
        ) : null}

        {saveable.map((attachment, index) => {
          const url = String(attachment?.url || "");
          const isImage = isImageAttachment(attachment);
          return (
            <button
              key={`save-${url}-${index}`}
              type="button"
              role="menuitem"
              disabled={!!savingUrl}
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
        {(policy.restricted && hasImage) || saveNotice ? <small className="rora-msg-save-notice" role="status">{policy.restricted && hasImage ? IMAGE_SAVE_RESTRICTED : saveNotice}</small> : null}

        {showReport ? (
          <button type="button" role="menuitem" onClick={() => runAndClose(() => onReport(reportSubject))}>
            <Flag size={14} aria-hidden="true" /> {reportLabel}
          </button>
        ) : null}

        {canDelete ? (
          confirmingDelete ? (
            <>
              <button
                ref={confirmRef}
                type="button"
                role="menuitem"
                className="is-danger"
                disabled={busy}
                // The text stays "Confirm delete"; the name says which delete
                // ("Confirm: Unsend for everyone" in Rora Main DMs).
                aria-label={busy ? undefined : `Confirm: ${deleteLabel}`}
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
