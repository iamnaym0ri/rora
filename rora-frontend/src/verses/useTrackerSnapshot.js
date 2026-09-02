/**
 * React binding for the shared tracker store.
 *
 * Every tracker surface reads through this, so all of them observe the same
 * snapshot revision. Before this, each surface held its own endpoint state and
 * could disagree with the cached-context surfaces indefinitely: a fetch in the
 * overlay did not update the profile tag, so two views of one snapshot showed
 * different identities.
 *
 * Usage:
 *
 *     const tracker = useTrackerSnapshot({ subaccountId, verseType });
 *     if (!tracker.mayDisplayIdentity) return <Forming label={tracker.headline} />;
 *     return <Trust value={tracker.metrics.displayed} />;
 *
 * A surface should not compute `mayDisplayIdentity`, a headline, a priority or
 * a percentage of its own — those are authored by the backend and projected
 * once by the store.
 */

import { useSyncExternalStore, useCallback } from "react";
import {
  getTrackerSnapshot,
  subscribeTracker,
  setTrackerSnapshot,
} from "./trackerStore.js";

export function useTrackerSnapshot({ subaccountId = null, verseType = "aesthetics" } = {}) {
  const subscribe = useCallback((onChange) => subscribeTracker(onChange), []);
  const getSnapshot = useCallback(
    () => getTrackerSnapshot({ subaccountId, verseType }),
    [subaccountId, verseType],
  );
  // useSyncExternalStore is the correct primitive here: it keeps every
  // subscribed surface consistent within a render pass, which is precisely the
  // guarantee that was missing.
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Publish a snapshot a component fetched itself.
 *
 * Component-local fetches MUST route through this rather than into local state,
 * or the shared surfaces go stale again. Older revisions are ignored by the
 * store, so an out-of-order response cannot overwrite a newer one.
 */
export function publishTrackerSnapshot({ subaccountId = null, verseType = "aesthetics", snapshot }) {
  return setTrackerSnapshot({ subaccountId, verseType, snapshot });
}
