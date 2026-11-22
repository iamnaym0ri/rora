import { useCallback, useContext, useRef, useSyncExternalStore } from 'react';
import { storeFor } from './versePostCountClient.js';
import { AuthContext } from '../authContext.js';
import useBackgroundRefresh from '../components/discussion/useBackgroundRefresh.js';
import { visibleVerseEngagement } from '../main/engagement/visibleVerseEngagement.js';
import { POST_COUNTS_RELEASE } from '../main/feed/postCounts.js';
import { versePostCountId } from './postCountsStore.js';

export default function VersePostCount({ item, field, value, format = value => value }) {
  const account = useContext(AuthContext)?.user?.id;
  const id = versePostCountId(item), ref = useRef(null), store = storeFor(account);
  const baseline = useRef(value); baseline.current = value;
  const subscribe = useCallback(listener => account != null && id
    ? store.subscribe(id, field, baseline.current, listener, () => document.visibilityState !== 'hidden' && visibleVerseEngagement(ref.current))
    : () => {}, [account, id, field, store]);
  const snapshot = useCallback(() => store.snapshot(id)?.[field], [store, id, field]);
  const total = useSyncExternalStore(subscribe, snapshot, snapshot);
  useBackgroundRefresh(({ reason } = {}) => store.read(Date.now(), { reason }), POST_COUNTS_RELEASE.enabled && account != null && Boolean(id));
  return <span ref={ref} style={{ all: 'unset' }} data-verse-post-count={id || undefined} data-count-field={field}>{format(total ?? value)}</span>;
}
