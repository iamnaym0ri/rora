// Reconciles the account's stored theme onto this device.
//
// The local copy (localStorage, read by themeController before first paint) is
// what makes the interface correct on frame one. It cannot know about a choice
// made on another device, so once a session exists this hook fetches the
// durable value and adopts it.
//
// Ordering is deliberate: local paints first and the server corrects after. The
// reverse — waiting for the network before painting — would put a dark flash in
// front of every light-theme user on every load, which is the exact defect the
// pre-paint install exists to prevent. The correction is only ever visible in
// the case where it is also correct: a device that genuinely disagrees with the
// account.
//
// Runs once per session. Settings changes made in this tab are applied directly
// by the Appearance control, so there is nothing to poll for.

import { useEffect, useRef } from "react";
import axios from "../axios.jsx";
import { applyThemeChoice, getThemeState } from "./themeController.js";
import { normalizeThemeChoice } from "./theme.js";

export default function useAppearanceTheme(user) {
  const syncedFor = useRef(null);

  useEffect(() => {
    const identity = user?.id ?? user?.username ?? null;
    if (!identity) {
      syncedFor.current = null; // signed out: let the next session re-sync
      return undefined;
    }
    if (syncedFor.current === identity) return undefined;
    syncedFor.current = identity;

    let cancelled = false;
    (async () => {
      try {
        const response = await axios.get("/rora/main/settings");
        if (cancelled) return;
        const stored = response?.data?.settings?.appearance?.theme;
        if (stored === undefined || stored === null) return; // pre-appearance account
        const next = normalizeThemeChoice(stored);
        if (next !== getThemeState().choice) applyThemeChoice(next);
      } catch {
        // Offline, 401, or an older backend without the appearance section: the
        // locally stored choice already painted and remains correct. A theme is
        // not worth surfacing an error for.
      }
    })();

    return () => { cancelled = true; };
  }, [user?.id, user?.username]);
}
