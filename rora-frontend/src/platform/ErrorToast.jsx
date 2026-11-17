// Release 2.2.19h (owner, 17 Nov: "any errors should be displayed via the internal toast system that dissmiss after
// 5 seconds not static banners" ... "yes convert the other errors to toasts too").
//
// One way to show an error everywhere in Rora: a Rora toast (react-hot-toast, drawn by AppNoticeHost) that closes
// after 5 seconds. Each surface passes its own id, so a newer error from that surface replaces the older one instead
// of stacking. What stays in place instead: a load failure that replaces a screen and offers Retry, a message tied to
// one form field, and outcomes that are not errors (an age or eligibility decision, a moderation result).
import { useEffect, useRef } from "react";
import toast from "react-hot-toast";

export const ERROR_TOAST_MS = 5_000;

const plain = (message) => (typeof message === "string" ? message.trim() : "");

/** Show an error as a 5-second Rora toast. Empty messages are ignored. */
export function showErrorToast(message, id) {
  const text = plain(message);
  if (!text) return;
  toast.error(text, { ...(id ? { id } : {}), duration: ERROR_TOAST_MS });
}

/**
 * Drop-in for a static error banner: renders nothing, and raises the toast whenever `message` becomes a new,
 * non-empty string. The same message twice in a row is one toast; clearing it and setting it again is a new one.
 */
export default function ErrorToast({ message, id }) {
  const last = useRef("");
  useEffect(() => {
    const text = plain(message);
    if (!text) {
      last.current = "";
      return;
    }
    if (text === last.current) return;
    last.current = text;
    showErrorToast(text, id);
  }, [message, id]);
  return null;
}
