import { useCallback, useEffect, useMemo, useState } from "react";

// Shared "your aesthetic shifted" signal for the Aesthetic Tracker entry point.
// Desktop, tablet, and mobile all derive the indicator from the same cached
// snapshot (acc_settings.aesthetic_tracker) and the same localStorage seen
// marker, so the three UIs agree on what counts as a change and seeing it on
// one surface clears it on the others (same browser profile).

function asText(value) {
  return String(value == null ? "" : value).trim();
}

export function readCachedTrackerSnapshot(userSubAccount) {
  const acc = userSubAccount?.acc_settings || {};
  return acc.aesthetic_tracker || acc.aestheticTracker || null;
}

// Stable signature of the user's current core aesthetic identity. Two snapshots
// with the same core identity + evolution status hash to the same string, so a
// difference means the aesthetic actually moved. Lately (short-term) is
// intentionally excluded — it churns too fast to be a meaningful signal.
export function trackerChangeSignature(snapshot) {
  const core = snapshot?.layers?.core || null;
  if (!core) return "";
  const corePrimary = asText(
    core?.identity?.primaryAestheticId || core?.identity?.id || core?.identity?.label || ""
  ).toLowerCase();
  const evolution = asText(core?.signals?.evolutionStatus || "").toLowerCase();
  if (!corePrimary) return "";
  return `${corePrimary}|${evolution}`;
}

// Core-layer evolution status: "forming" | "stable" | "evolving" | "changed".
export function trackerEvolutionStatus(snapshot) {
  return asText(snapshot?.layers?.core?.signals?.evolutionStatus || "").toLowerCase();
}

function seenStorageKey({ verseType, verseId, subAccId }) {
  return `aesthetic:tracker-seen:${verseType || "aesthetics"}:${verseId ?? "global"}:${subAccId ?? "self"}`;
}

/**
 * Returns `{ hasChange, markSeen }` for the tracker entry point.
 *  - hasChange: show the indicator now.
 *  - markSeen(): call when the user opens the tracker (clears + persists).
 *
 * First-run rule: if there is no stored baseline we only light up when the
 * aesthetic is actively moving (evolving/changed); a long-stable identity seeds
 * a silent baseline instead of showing a permanent "new" pulse.
 */
export function useTrackerChangeIndicator({ userSubAccount, verseType, verseId, enabled = true }) {
  const subAccId = userSubAccount?.id ?? null;
  const seenKey = useMemo(
    () => seenStorageKey({ verseType, verseId, subAccId }),
    [verseType, verseId, subAccId]
  );
  const snapshot = useMemo(() => readCachedTrackerSnapshot(userSubAccount), [userSubAccount]);
  const signature = useMemo(() => trackerChangeSignature(snapshot), [snapshot]);
  const [hasChange, setHasChange] = useState(false);

  useEffect(() => {
    if (!enabled || !signature) {
      setHasChange(false);
      return;
    }
    let lastSeen = null;
    try {
      lastSeen = window.localStorage?.getItem(seenKey);
    } catch {
      lastSeen = null;
    }
    if (lastSeen == null) {
      const evolution = trackerEvolutionStatus(snapshot);
      if (evolution === "changed" || evolution === "evolving") {
        setHasChange(true);
      } else {
        try {
          window.localStorage?.setItem(seenKey, signature);
        } catch {
          // Convenience-only; re-evaluates next render.
        }
        setHasChange(false);
      }
      return;
    }
    setHasChange(lastSeen !== signature);
  }, [enabled, signature, seenKey, snapshot]);

  const markSeen = useCallback(() => {
    setHasChange(false);
    try {
      window.localStorage?.setItem(seenKey, signature || "seen");
    } catch {
      // Convenience-only.
    }
  }, [seenKey, signature]);

  return { hasChange, markSeen };
}
