import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { conversationMemory } from '../lib/conversationMemory.js';
import { anchoredScrollTop, pickReadingAnchor } from '../lib/readingAnchor.js';

function* rows(node) {
  for (const row of node.querySelectorAll('[data-message-list-id]')) {
    const rect = row.getBoundingClientRect();
    yield { id: row.getAttribute('data-message-list-id'), top: rect.top, bottom: rect.bottom };
  }
}

// A tab owns its list position separately from the open conversation's anchor.
// Restore once when mounted/revealed and ready; later user scrolling owns it.
export default function useMessageListPosition({ accountId, tab, ready, visible }) {
  const nodeRef = useRef(null);
  const pendingRef = useRef(true);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const version = useMemo(() => accountId == null ? null : nativeSessionBoundary.capture(), [accountId]);
  const owned = useCallback(() => accountId != null && nativeSessionBoundary.current(version)
    && String(nativeSessionBoundary.account()) === String(accountId), [accountId, version]);
  const save = useCallback(() => {
    const node = nodeRef.current;
    // Hidden/unloaded lists have zero or placeholder geometry, not a new place.
    if (!owned() || pendingRef.current || !readyRef.current || !node?.clientHeight) return;
    conversationMemory.rememberListPosition(accountId, tab, {
      scrollTop: node.scrollTop,
      anchor: pickReadingAnchor(rows(node), node.getBoundingClientRect().top),
    });
  }, [accountId, owned, tab]);
  const ref = useCallback(node => {
    if (nodeRef.current) save();
    nodeRef.current = node;
    pendingRef.current = true;
  }, [save]);

  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (!visible || !ready) { pendingRef.current = true; return; }
    if (!pendingRef.current || !node?.clientHeight || !owned()) return;
    const saved = conversationMemory.listPosition(accountId, tab);
    if (saved) {
      const row = saved.anchor && Array.from(rows(node)).find(item => item.id === saved.anchor.messageId);
      const top = row ? anchoredScrollTop({ scrollTop: node.scrollTop, rowTop: row.top,
        viewTop: node.getBoundingClientRect().top, offset: saved.anchor.offset }) : saved.scrollTop;
      node.scrollTop = Math.min(Math.max(0, node.scrollHeight - node.clientHeight), top);
    }
    pendingRef.current = false;
  });
  return { ref, onScroll: save };
}
