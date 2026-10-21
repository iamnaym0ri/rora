import { Capacitor } from "@capacitor/core";
import { isNativeTrial } from "./native.js";

/**
 * The keyboard on Android, as the app's MainActivity reports it: how many CSS
 * px of the page's bottom it covers (0 while closed). The app is never resized
 * for the keyboard (owner, 8B: it must not compress the screen or push it up),
 * so the page lifts only what has to stay in view, as on the iPhone:
 *  - useKeyboardInset publishes this as --mobile-keyboard-inset, which a DM's
 *    composer and the sheets already use;
 *  - a focused field the keyboard would cover is brought into view: inside its
 *    scrolling area, which gains room below for it while the keyboard is up;
 *    on a page that does not scroll (the login page), the page moves up by just
 *    the amount needed and back when the keyboard closes. Nothing is resized.
 * The document carries `data-rora-keyboard` ("open"/"closed") and
 * --rora-keyboard-cover for any surface outside the main shell.
 */
const reports = typeof window !== "undefined" && isNativeTrial() && Capacitor.getPlatform() === "android";
let cover = reports ? Math.max(0, Number(window.__roraKeyboardCover) || 0) : 0;
const listeners = new Set();

export const nativeKeyboardReports = () => reports;
export const nativeKeyboardCover = () => cover;
export function onNativeKeyboard(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const EDITABLE = "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=file]), textarea, select, [contenteditable='true']";
const MARGIN = 16;

function scrollableAncestor(node) {
  for (let el = node?.parentElement; el && el !== document.body; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
  }
  return null;
}

// What was changed to bring a field into view, so it can be put back.
let made = null;
function undoReveal() {
  if (!made) return;
  if (made.kind === "room") made.el.style.paddingBottom = made.previous;
  else made.el.style.transform = made.previous;
  made = null;
}

// Two frames after the keyboard settles, so surfaces that lift themselves for
// it (the DM composer, the sheets) have already moved: a field that is then in
// view is left alone.
function revealFocusedField() {
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
    const field = document.activeElement;
    if (!cover || !field || !field.matches?.(EDITABLE)) return;
    // Create measures its own keyboard viewport and reveals only within the
    // form. A second generic padding/scroll adjustment would move it twice.
    if (field.closest('[data-field-reveal="contained"]')) return;
    const scroller = scrollableAncestor(field);
    // An inline message editor includes its Save/Cancel row below the field.
    // Revealing only the textarea can leave both actions behind the IME (or
    // clipped by the chat scroller), despite the field being fully visible.
    const editor = field.closest(".main-chat-inline-edit");
    const visibleBottom = Math.min(
      window.innerHeight - cover,
      editor && scroller ? scroller.getBoundingClientRect().bottom : Infinity,
    ) - MARGIN;
    const rect = (editor || field).getBoundingClientRect();
    const hidden = rect.bottom - visibleBottom;
    if (hidden <= 0) return;
    if (scroller) {
      // Ink's phone frame already subtracts the native cover. Reveal within
      // that live scrollport without adding the same keyboard space twice.
      // Main retains its existing anchored-sheet policy.
      if (field.closest('.rd-ink, .rd-reader-phone, .rd-command-page')
        && scroller.getBoundingClientRect().bottom <= window.innerHeight - cover + 1) {
        undoReveal();
        scroller.scrollBy({ top: hidden, behavior: 'auto' });
        return;
      }
      if (!made || made.el !== scroller) {
        undoReveal();
        made = { kind: "room", el: scroller, previous: scroller.style.paddingBottom };
        const current = Number.parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
        scroller.style.paddingBottom = `${current + cover}px`;
      }
      scroller.scrollBy({ top: hidden, behavior: "smooth" });
      return;
    }
    const page = field.closest(".auth-shell");
    if (!page) return;
    const already = made?.kind === "shift" && made.el === page ? made.offset : 0;
    if (!made || made.el !== page) {
      undoReveal();
      made = { kind: "shift", el: page, previous: page.style.transform, offset: 0 };
      page.style.transition = "transform .2s cubic-bezier(.32, .72, 0, 1)";
    }
    made.offset = already + hidden;
    page.style.transform = `translateY(${-made.offset}px)`;
  }));
}

if (reports) {
  const apply = (next) => {
    cover = Math.max(0, Math.round(Number(next) || 0));
    const root = document.documentElement;
    root.style.setProperty("--rora-keyboard-cover", `${cover}px`);
    root.setAttribute("data-rora-keyboard", cover > 0 ? "open" : "closed");
    if (cover > 0) revealFocusedField();
    else undoReveal();
    listeners.forEach((listener) => listener(cover));
  };
  apply(cover);
  window.addEventListener("rora:keyboard", (event) => apply(event.detail?.cover));
  // Moving to another field with the keyboard already up.
  document.addEventListener("focusin", () => { if (cover > 0) revealFocusedField(); });
}
