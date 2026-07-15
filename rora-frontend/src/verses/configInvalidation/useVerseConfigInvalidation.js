// =====================================================================
// Variant Layer — useVerseConfigInvalidation hook (Gate K §16)
// =====================================================================
//
// React lifecycle wrapper around the pure config-invalidation controller. It
// subscribes ONLY while the given verse/account context is active (owner + a
// verse id + enabled), and unsubscribes + cleans up on verse switch, account
// change (isOwner flips), unmount, or when disabled. The broadcast is NEVER
// applied as configuration — a higher revision triggers the consumer's `reload`
// (an authoritative refetch of owner/config/overview state); the hook then reads
// the authoritative current config revision from the OWNER capability endpoint
// (never the broadcast payload) so the controller's dedup stays precise.
//
// Usage (owner runtime host, e.g. verseNav.jsx):
//   useVerseConfigInvalidation({
//     verseId, isOwner, enabled,
//     reload: async () => { await refetchVerse(); },   // authoritative refetch
//   });

import { useEffect, useRef } from "react";
import { createConfigInvalidationController } from "./configInvalidationController.js";
import {
  fetchInvalidationCapability,
  subscribeToInvalidationChannel,
} from "./verseConfigInvalidationAdapter.js";

export function useVerseConfigInvalidation({ verseId, isOwner, enabled = true, reload, onRefetched } = {}) {
  // Keep the latest callbacks in refs so changing them does not tear down the
  // subscription — only verseId / isOwner / enabled do.
  const reloadRef = useRef(reload);
  const onRefetchedRef = useRef(onRefetched);
  reloadRef.current = reload;
  onRefetchedRef.current = onRefetched;

  useEffect(() => {
    if (!enabled || !isOwner || verseId == null || verseId === "") return undefined;

    const controller = createConfigInvalidationController({
      fetchCapability: () => fetchInvalidationCapability(verseId),
      subscribe: (channel, onMessage, onStatus) => subscribeToInvalidationChannel(channel, onMessage, onStatus),
      refetch: async ({ reason }) => {
        // (1) reload authoritative owner/config/overview state. The broadcast
        //     payload is NEVER passed here — only the reason. A failed reload
        //     returns not-ok so the retained revision does NOT advance (retry).
        try {
          if (typeof reloadRef.current === "function") await reloadRef.current({ reason, verseId });
        } catch {
          return { ok: false };
        }
        // (2) read the authoritative current config revision from the OWNER
        //     capability endpoint (never the broadcast) to keep dedup precise.
        //     Best-effort: the reload already succeeded, so a revision-refresh
        //     failure still reports ok (retained simply stays put).
        try {
          const capNow = await fetchInvalidationCapability(verseId);
          const rev = capNow && Number.isFinite(Number(capNow.configRevision)) ? Number(capNow.configRevision) : null;
          return rev == null ? { ok: true } : { ok: true, configRevision: rev };
        } catch {
          return { ok: true };
        }
      },
      onRefetched: (res) => { if (typeof onRefetchedRef.current === "function") onRefetchedRef.current(res); },
    });

    controller.start();
    return () => controller.stop(); // unsubscribe + cleanup on deps change / unmount
  }, [verseId, isOwner, enabled]);
}
