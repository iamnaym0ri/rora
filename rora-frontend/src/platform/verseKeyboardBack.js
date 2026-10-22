const TEXT_FIELD = 'textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=file]):not([type=color]):not([type=date]), [contenteditable=true]';
const PHONE = '.rora-verse-runtime[data-verse-phone=true]';

// Android can deliver Back before its first IME inset. Remember the actual
// focus/touch request, not a guessed animation delay. This guard is Verse-only;
// Main, native pickers and the established layer order remain unchanged.
export function createVerseKeyboardBack(doc, win, enabled) {
  let pending = null;
  const field = node => node?.matches?.(TEXT_FIELD) && !node.disabled && !node.readOnly
    && node.closest(PHONE) && !node.closest('[inert]') ? node : null;
  const request = event => { pending = field(event.target); };
  const blur = event => { if (pending === event.target) pending = null; };
  const inset = () => { pending = null; };
  if (enabled) {
    doc.addEventListener('focusin', request);
    doc.addEventListener('pointerdown', request);
    doc.addEventListener('focusout', blur);
    win.addEventListener('rora:keyboard', inset);
  }
  return {
    dismiss() {
      if (!enabled) return false;
      const active = field(doc.activeElement);
      if (!active || (!(Number(win.__roraKeyboardCover) > 0) && pending !== active)) return false;
      pending = null;
      active.blur(); // Cancels an opening IME too; leave the field's value intact.
      return true;
    },
    dispose() {
      doc.removeEventListener('focusin', request);
      doc.removeEventListener('pointerdown', request);
      doc.removeEventListener('focusout', blur);
      win.removeEventListener('rora:keyboard', inset);
      pending = null;
    },
  };
}
