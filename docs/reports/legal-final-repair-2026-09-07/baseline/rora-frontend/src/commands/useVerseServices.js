import { useCallback, useEffect, useState } from "react";

import { readVerseServices } from "./serviceBindings.js";

const INITIAL_STATE = Object.freeze({
  status: "loading",
  services: null,
  error: null,
});

// Command Panel V2, Phase 5d. The one lifecycle over the attached-services
// read, shaped exactly like `useOperationalTelemetry`: a rejected HTTP read is a
// section-level unavailable state; a successful read keeps the server's object
// — its top-level three-state `state`/`reason` and every result envelope —
// untouched. Nothing here names a service.
export function useVerseServices({ transport, verseId, enabled = true }) {
  const [state, setState] = useState(INITIAL_STATE);

  const reload = useCallback(async () => {
    if (!enabled) {
      setState({ status: "idle", services: null, error: null });
      return null;
    }
    if (!verseId) {
      setState({
        status: "error",
        services: null,
        error: { reason: "read_failed", message: "No Verse is available in this context." },
      });
      return null;
    }
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const services = await readVerseServices({ transport, verseId });
      setState({ status: "ready", services, error: null });
      return services;
    } catch (error) {
      setState({
        status: "error",
        services: null,
        error: {
          reason: error?.reason || "read_failed",
          message: error?.message || "Attached services could not be read right now.",
          traceId: error?.traceId || null,
        },
      });
      return null;
    }
  }, [transport, verseId, enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}
