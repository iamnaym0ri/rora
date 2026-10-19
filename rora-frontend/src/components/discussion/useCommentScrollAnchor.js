import { useLayoutEffect, useRef } from 'react';

export default function useCommentScrollAnchor(listRef, model) {
  const saved = useRef(null);
  useLayoutEffect(() => {
    const capture = () => {
      const list = listRef.current;
      if (!list?.getClientRects().length) return;
      let scroller = list;
      while (scroller && scroller !== document.body && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      if (!scroller || scroller === document.body || !scroller.scrollTop) return;
      const top = scroller.getBoundingClientRect().top;
      saved.current = { scroller, rows: [...list.querySelectorAll('[data-comment-id]')]
        .filter(row => row.getClientRects().length && row.getBoundingClientRect().bottom > top)
        .map(row => ({ id: row.dataset.commentId, top: row.getBoundingClientRect().top })) };
    };
    const callbacks = model.beforeRefresh.current;
    callbacks.add(capture);
    return () => callbacks.delete(capture);
  }, [listRef, model.beforeRefresh]);
  useLayoutEffect(() => {
    const anchor = saved.current; saved.current = null;
    if (!anchor?.scroller.isConnected) return;
    const rows = [...(listRef.current?.querySelectorAll('[data-comment-id]') || [])];
    for (const old of anchor.rows) {
      const row = rows.find(item => item.dataset.commentId === old.id);
      if (row) { anchor.scroller.scrollTop += row.getBoundingClientRect().top - old.top; break; }
    }
  }, [listRef, model.rows]);
}
