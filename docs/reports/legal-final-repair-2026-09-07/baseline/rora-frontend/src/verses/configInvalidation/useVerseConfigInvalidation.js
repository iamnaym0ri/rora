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
import { makeConfigReloadRefetch } from "./configReloadAdapter.js";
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
      // Gateway authority comes from the ordinary session and the numeric Verse
      // topic. The legacy browser capability fetch is no longer part of
      // subscription setup; it remains below only as the authoritative revision
      // read after a successful config reload.
      fetchCapability: async () => ({
        enabled: true,
        channel: String(verseId),
        configRevision: null,
        protocolVersion: 1,
      }),
      subscribe: (channel, onMessage, onStatus) => subscribeToInvalidationChannel(channel, onMessage, onStatus),
      // The reload adapter is FACTORED into a pure, unit-tested unit
      // (makeConfigReloadRefetch) so the F-01 success/failure contract is proven
      // against the real semantics. A failed authoritative reload (refetchVerse
      // returns null WITHOUT throwing) now reports { ok:false } so the retained
      // revision does NOT advance while the UI is stale — the same higher-revision
      // signal (or a reconnect) retries. See configReloadAdapter.js (D-030 / F-01).
      refetch: makeConfigReloadRefetch({
        reload: (args) => (typeof reloadRef.current === "function" ? reloadRef.current(args) : undefined),
        fetchCapability: fetchInvalidationCapability,
        verseId,
      }),
      onRefetched: (res) => { if (typeof onRefetchedRef.current === "function") onRefetchedRef.current(res); },
    });

    controller.start();
    return () => controller.stop(); // unsubscribe + cleanup on deps change / unmount
  }, [verseId, isOwner, enabled]);
}
