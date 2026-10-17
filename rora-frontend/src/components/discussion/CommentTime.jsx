import { useCallback, useSyncExternalStore } from 'react';
import { formatCommentAge } from './commentTime.js';

// One clock for all mounted comments. React only updates a row when its label
// changes (older comments do not rerender every second). Nothing ticks hidden.
const listeners = new Set();
let timer;
const tick = () => { for (const listener of listeners) listener(); };
const resume = () => {
  clearInterval(timer);
  if (document.visibilityState !== 'hidden') { tick(); timer = setInterval(tick, 1000); }
};
function subscribe(listener) {
  listeners.add(listener);
  if (listeners.size === 1) { document.addEventListener('visibilitychange', resume); resume(); }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) { clearInterval(timer); document.removeEventListener('visibilitychange', resume); }
  };
}
export default function CommentTime({ value }) {
  const snapshot = useCallback(() => formatCommentAge(value), [value]);
  const label = useSyncExternalStore(subscribe, snapshot, snapshot);
  return <time dateTime={value || undefined}>{label}</time>;
}

export function EditedMark({ edited }) {
  return edited ? <small className="rora-comment-edited"> edited</small> : null;
}
