import { useId, useLayoutEffect, useRef } from 'react';
import { Check, Circle, Loader2, Search, Send } from 'lucide-react';
import ShareRecipientAvatar from './ShareRecipientAvatar.jsx';

// Rows arrive in the server's eligible/search/rank order. This component never
// turns a partial page into an allegedly complete local search or ranking.
export default function ShareRecipientPicker({ friends, query, onQueryChange, loading, error, hasMore, onMore, onRetry, onSend, pendingId, disabled = false, selectedIds, unavailableIds = [], profile = false }) {
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const id = useId();
  useLayoutEffect(() => {
    const input = inputRef.current, scroller = input?.closest('.main-share-sheet-body');
    if (!input || !scroller) return undefined;
    let retired = false, frame = 0;
    const reveal = () => {
      frame = 0;
      if (retired || !input.isConnected || document.activeElement !== input) return;
      const bounds = scroller.getBoundingClientRect(), field = input.getBoundingClientRect();
      const top = bounds.top + 8, bottom = bounds.bottom - 8;
      const first = listRef.current?.firstElementChild?.getBoundingClientRect();
      const targetBottom = first && first.bottom - field.top <= bottom - top ? first.bottom : field.bottom;
      if (targetBottom > bottom) scroller.scrollTop += targetBottom - bottom;
      else if (field.top < top) scroller.scrollTop += field.top - top;
    };
    const schedule = () => { if (!retired && !frame) frame = requestAnimationFrame(reveal); };
    const focus = () => { retired = false; reveal(); };
    const stop = () => { retired = true; cancelAnimationFrame(frame); frame = 0; };
    const resize = new ResizeObserver(schedule); resize.observe(scroller); resize.observe(input);
    input.addEventListener('focus', focus);
    scroller.addEventListener('wheel', stop, { passive: true }); scroller.addEventListener('touchmove', stop, { passive: true });
    window.visualViewport?.addEventListener('resize', schedule);
    return () => { stop(); resize.disconnect(); input.removeEventListener('focus', focus); scroller.removeEventListener('wheel', stop); scroller.removeEventListener('touchmove', stop); window.visualViewport?.removeEventListener('resize', schedule); };
  }, []);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    let retired = false;
    const rows = [...list.querySelectorAll('.main-share-sheet-friend')];
    const measure = () => {
      if (retired || !list.isConnected || list !== listRef.current || !list.clientWidth) return;
      if (rows.length <= 4) { list.style.removeProperty('--recipient-four-rows'); return; }
      const first = rows[0].getBoundingClientRect(), last = rows[3].getBoundingClientRect();
      const css = getComputedStyle(list);
      const edges = [css.borderTopWidth, css.borderBottomWidth, css.paddingTop, css.paddingBottom].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
      const dpr = window.devicePixelRatio || 1;
      list.style.setProperty('--recipient-four-rows', `${Math.ceil((last.bottom - first.top + edges) * dpr) / dpr}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(list); rows.slice(0, 4).forEach(row => observer.observe(row));
    measure();
    return () => { retired = true; observer.disconnect(); };
  }, [friends]);
  return <div className="main-share-recipient-picker">
    <label htmlFor={id} className="rora-sr-only">{profile ? 'Search Rora by username' : 'Search friends by username'}</label>
    <div className="main-share-recipient-search"><Search size={17} aria-hidden="true" /><input ref={inputRef} id={id} type="search" value={query} onChange={event => onQueryChange(event.target.value)} placeholder={profile ? 'Search by username' : 'Search friends'} autoComplete="off" spellCheck={false} /></div>
    <div role="status" className="rora-sr-only">{loading ? 'Loading friends' : `${friends.length} friends shown${hasMore ? ', more available' : ''}`}</div>
    {error ? <p className="main-share-recipient-error" role="alert">{error} <button type="button" disabled={loading} onClick={onRetry}>Try again</button></p> : null}
    {!friends.length ? <div className="main-share-recipient-empty">{loading ? <Loader2 size={20} className="main-action-spin" aria-hidden="true" /> : !error ? <p>{query.trim() ? profile ? 'No matching users.' : 'No matching friends.' : profile ? 'Search by username to choose recipients.' : 'No friends available to share with.'}</p> : null}</div> : null}
    <div ref={listRef} className="main-share-sheet-friends main-share-recipient-list" aria-label={profile ? "Rora users" : "Eligible friends"}>
      {friends.map(friend => <button key={friend.userId} type="button" className="main-share-sheet-friend" aria-pressed={selectedIds ? selectedIds.includes(friend.userId) : undefined} disabled={disabled || friend.canSend === false || unavailableIds.includes(friend.userId) || pendingId === friend.userId} onClick={() => onSend(friend)}>
        <span className="main-share-sheet-friend-main">
          <ShareRecipientAvatar friend={friend} />
          <span><strong>{friend.displayName || friend.username}</strong><small>@{friend.username}</small></span>
        </span>
        {pendingId === friend.userId ? <Loader2 size={16} className="main-action-spin" aria-hidden="true" /> : selectedIds ? selectedIds.includes(friend.userId) ? <Check size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
      </button>)}
    </div>
    {hasMore ? <button type="button" className="main-share-recipient-more" onClick={onMore} disabled={loading}>{loading ? 'Loading friends' : 'More friends'}</button> : null}
  </div>;
}
