import { useId, useLayoutEffect, useRef } from 'react';
import { Check, Circle, Loader2, Search, ArrowUp, X } from 'lucide-react';
import ShareRecipientAvatar from './ShareRecipientAvatar.jsx';

// Rows arrive in the server's eligible/search/rank order. This component never
// turns a partial page into an allegedly complete local search or ranking.
export default function ShareRecipientPicker({ friends, query, onQueryChange, loading, error, hasMore, onMore, onRetry, onSend, pendingId, disabled = false, selectedIds, unavailableIds = [], profile = false, delivery = {}, onRetryRecipient }) {
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const id = useId();
  useLayoutEffect(() => {
    const input = inputRef.current, scroller = input?.closest('.main-share-sheet-body');
    if (!input || !scroller) return undefined;
    let retired = false, frame = 0;
    const reveal = () => {
      frame = 0;
      if (retired || !input.isConnected || document.activeElement !== input || input.closest('[data-field-reveal=contained]')) return;
      const bounds = scroller.getBoundingClientRect(), field = input.getBoundingClientRect();
      const inset = profile ? 0 : 8;
      const top = bounds.top + inset, bottom = bounds.bottom - inset;
      const first = listRef.current?.firstElementChild?.getBoundingClientRect();
      const end = profile ? input.closest('.main-share-sheet-profile-section')?.querySelector('.main-share-send-island')?.getBoundingClientRect() : first;
      const targetBottom = end && end.bottom - field.top <= bottom - top ? end.bottom : field.bottom;
      if (targetBottom > bottom) scroller.scrollTop += targetBottom - bottom;
      else if (field.top < top) scroller.scrollTop += field.top - top;
    };
    const schedule = () => { if (!retired && !frame) frame = requestAnimationFrame(reveal); };
    const focus = () => { retired = false; reveal(); };
    const stop = () => { retired = true; cancelAnimationFrame(frame); frame = 0; };
    const resize = new ResizeObserver(schedule); resize.observe(scroller); resize.observe(input);
    if (listRef.current) resize.observe(listRef.current);
    input.addEventListener('focus', focus);
    scroller.addEventListener('wheel', stop, { passive: true }); scroller.addEventListener('touchmove', stop, { passive: true });
    window.visualViewport?.addEventListener('resize', schedule);
    return () => { stop(); resize.disconnect(); input.removeEventListener('focus', focus); scroller.removeEventListener('wheel', stop); scroller.removeEventListener('touchmove', stop); window.visualViewport?.removeEventListener('resize', schedule); };
  }, [profile]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    let retired = false;
    const rows = [...list.querySelectorAll('.main-share-sheet-friend')];
    const measure = () => {
      if (retired || !list.isConnected || list !== listRef.current || !list.clientWidth) return;
      if (rows.length < (profile ? 3 : 4)) { list.style.removeProperty('--recipient-visible-rows'); return; }
      const first = rows[0].getBoundingClientRect(), last = rows[(profile ? 3 : 4) - 1].getBoundingClientRect();
      const css = getComputedStyle(list);
      const edges = [css.borderTopWidth, css.borderBottomWidth, css.paddingTop, css.paddingBottom].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
      const dpr = window.devicePixelRatio || 1;
      list.style.setProperty('--recipient-visible-rows', `${Math.ceil((last.bottom - first.top + edges) * dpr) / dpr}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(list); rows.slice(0, profile ? 3 : 4).forEach(row => observer.observe(row));
    measure();
    return () => { retired = true; observer.disconnect(); };
  }, [friends, profile]);
  return <div className={`main-share-recipient-picker${profile ? " is-profile-picker" : ""}`}>
    <label htmlFor={id} className="rora-sr-only">{profile ? 'Search Rora by username' : 'Search friends by username'}</label>
    <div className="main-share-recipient-search"><Search size={17} aria-hidden="true" /><input ref={inputRef} id={id} type="search" value={query} onChange={event => onQueryChange(event.target.value)} placeholder={profile ? 'Search by username' : 'Search friends'} autoComplete="off" spellCheck={false} /></div>
    <div role="status" className="rora-sr-only">{loading ? 'Loading friends' : `${friends.length} friends shown${hasMore ? ', more available' : ''}`}</div>
    {error ? <p className="main-share-recipient-error" role="alert">{error} <button type="button" disabled={loading} onClick={onRetry}>Try again</button></p> : null}
    <div ref={listRef} className="main-share-sheet-friends main-share-recipient-list" aria-label={profile ? "Rora users" : "Eligible friends"}>
      {!friends.length ? <div className="main-share-recipient-empty">{loading ? <Loader2 size={20} className="main-action-spin" aria-hidden="true" /> : !error ? <p>{query.trim() ? profile ? 'No matching users.' : 'No matching friends.' : profile ? 'Search by username to choose recipients.' : 'No friends available to share with.'}</p> : null}</div> : null}
      {friends.map(friend => {
        const state = delivery[friend.userId], retryable = state?.status === 'failed' && state.retry;
        const selected = selectedIds?.includes(friend.userId);
        return <button key={friend.userId} type="button" className="main-share-sheet-friend" data-delivery={state?.status}
          aria-pressed={selectedIds ? selected : undefined}
          aria-label={state ? `${friend.displayName || friend.username}: ${state.status === 'sending' ? 'Sending' : state.label}${retryable ? ' Tap to retry.' : ''}` : undefined}
          title={state?.label}
          disabled={disabled || (state ? !retryable : friend.canSend === false || unavailableIds.includes(friend.userId) || pendingId === friend.userId)}
          onClick={() => retryable ? onRetryRecipient?.(friend) : onSend(friend)}>
          <span className="main-share-sheet-friend-main">
            <ShareRecipientAvatar friend={friend} />
            <span><strong>{friend.displayName || friend.username}</strong><small>@{friend.username}</small>{friend.canSend === false ? <small className="main-share-cannot-receive">Can't receive</small> : null}</span>
          </span>
          <span className="main-share-recipient-state" role={state ? 'status' : undefined}>
            {state?.status === 'sending' || pendingId === friend.userId ? <Loader2 size={16} className="main-action-spin" aria-hidden="true" />
              : state?.status === 'failed' ? <X size={18} aria-hidden="true" />
              : state?.status === 'sent' || selected ? <Check size={18} aria-hidden="true" />
              : selectedIds ? <Circle size={16} aria-hidden="true" /> : <ArrowUp size={16} aria-hidden="true" />}
          </span>
        </button>;
      })}
    </div>
    {hasMore ? <button type="button" className="main-share-recipient-more" onClick={onMore} disabled={loading}>{loading ? 'Loading friends' : 'More friends'}</button> : null}
  </div>;
}
