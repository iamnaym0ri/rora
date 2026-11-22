import { useEffect, useRef, useSyncExternalStore } from 'react';
import { heldTextDoorbell, HELD_TEXT_FALLBACK_MS, HELD_TEXT_POLL_MS } from '../../main/lib/heldTextDoorbell.js';
import { heldTextReadOptions, listenHeldText } from './heldTextReadOptions.js';

/**
 * Refinement list 03 part 3: a Verse held list's doorbell (heldTextReadOptions.js says when it reads).
 *
 *   const held = useHeldTextDoorbell(enabled);
 *   const list = useHeldText(account, scope, enabled, onRemoved, noun, projection, held.read);
 *   held.ref.current = list;
 *
 * `enabled`: the held list is open; the topic is only listened to while one is (android's shared doorbell subscribes
 * with its first listener and ends with its last).
 */
export default function useHeldTextDoorbell(enabled) {
  const ref = useRef(null);
  // Re-render when the doorbell becomes live or stops being live, so the fallback interval follows it.
  useSyncExternalStore(heldTextDoorbell.subscribeLive, heldTextDoorbell.liveVersion, heldTextDoorbell.liveVersion);
  useEffect(() => (enabled ? listenHeldText(heldTextDoorbell, ref) : undefined), [enabled]);
  return { ref, read: heldTextReadOptions(heldTextDoorbell, { liveMs: HELD_TEXT_FALLBACK_MS, pollMs: HELD_TEXT_POLL_MS }) };
}
