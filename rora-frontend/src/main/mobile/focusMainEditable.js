import { isNativeIOS } from '../../platform/native.js';

const EDITABLE = 'textarea, input:not([type]), input[type="text"]';

// Call during mousedown capture, before the browser's default editable focus.
// iOS emits this for a completed tap, unlike touchstart/pointerdown on a scroll.
// Labels activate their control on click: focusing on label mousedown would be
// undone by its default blur, followed by a second (scrolling) focus on click.
// Keep the default action: it owns tap caret placement, selection and keyboard.
// Already-focused fields (including Reply/Edit and selection gestures) are left
// alone. No touch cancellation, delayed refocus or viewport offset correction.
export function focusMainEditableOnPress(event) {
  if (!isNativeIOS() || event.defaultPrevented || event.button !== 0) return;
  const target = event.target;
  if (!target?.closest) return;
  const field = event.type === 'mousedown' && target.matches(EDITABLE) ? target
    : event.type === 'click' && !target.closest('button, a, input, textarea, select, [contenteditable]') ? target.closest('label')?.control : null;
  if (!field?.matches(EDITABLE) || !event.currentTarget.contains(field)
    || !field.isConnected || field.disabled || field.readOnly
    || field.ownerDocument.activeElement === field) return;
  field.focus({ preventScroll: true });
}
