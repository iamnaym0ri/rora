import { useId, useLayoutEffect, useRef, useState } from 'react';
import './discussion.css';

export default function ReplyGroup({ loaded, total = null, revealKey, resetKey, children, continuation }) {
  const [expanded, setExpanded] = useState(false);
  const control = useRef(null);
  const anchor = useRef(null);
  const revealed = useRef(null);
  const id = useId();
  const toggle = next => {
    const button = control.current;
    let scroller = button?.parentElement;
    while (scroller && scroller !== document.body && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    anchor.current = button?.isConnected && scroller && scroller !== document.body ? { scroller, top: button.getBoundingClientRect().top } : null;
    setExpanded(next);
  };
  useLayoutEffect(() => {
    setExpanded(false);
    revealed.current = revealKey;
    // A sheet dismissal resets disclosure, but a detent/keyboard change or
    // child overlay does not change this key.
  }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (revealKey && revealKey !== revealed.current) { revealed.current = revealKey; setExpanded(true); }
  }, [revealKey]);
  useLayoutEffect(() => {
    const saved = anchor.current;
    anchor.current = null;
    if (saved?.scroller.isConnected && control.current?.isConnected) saved.scroller.scrollTop += control.current.getBoundingClientRect().top - saved.top;
  }, [expanded]);
  const known = Number.isInteger(total) && total >= loaded;
  const count = known ? total : loaded;
  if (!count && !continuation) return null;
  return <div className="rora-reply-group">
    <button ref={control} type="button" className="rora-replies-toggle" aria-expanded={expanded} aria-controls={id} aria-describedby={!known ? `${id}-count` : undefined} onClick={() => toggle(!expanded)}>
      {expanded ? 'Hide replies' : !count && continuation ? 'View replies' : `View ${count} ${count === 1 ? 'reply' : 'replies'}`}
    </button>
    {!known ? <small id={`${id}-count`} className="rora-replies-count-note">Only replies in this view are counted.</small> : null}
    <div id={id} hidden={!expanded} className="rora-reply-items">{children}{continuation}</div>
  </div>;
}
