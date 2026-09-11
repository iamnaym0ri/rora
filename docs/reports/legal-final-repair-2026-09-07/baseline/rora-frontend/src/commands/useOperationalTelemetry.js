import { useCallback, useEffect, useState } from "react";

import { readOperationalTelemetry } from "./operationalTelemetry.js";

const INITIAL_STATE = Object.freeze({
  status: "loading",
  telemetry: null,
  error: null,
});

// Sections share this lifecycle as well as the transport boundary. A rejected
// HTTP read is a section-level unavailable state; successful reads retain the
// server's per-value three-state envelopes untouched.
export function useOperationalTelemetry({ transport, verseId, scope = "analytics", window = "7d", enabled = true }) {
  const [state, setState] = useState(INITIAL_STATE);

  const reload = useCallback(async () => {
    if (!enabled) {
      setState({ status: "idle", telemetry: null, error: null });
      return null;
    }
    if (!verseId) {
      setState({
        status: "error",
        telemetry: null,
        error: { reason: "read_failed", message: "No Verse is available in this context." },
      });
      return null;
    }
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const telemetry = await readOperationalTelemetry({ transport, verseId, scope, window });
      setState({ status: "ready", telemetry, error: null });
      return telemetry;
    } catch (error) {
      setState({
        status: "error",
        telemetry: null,
        error: {
          reason: error?.reason || "read_failed",
          message: error?.message || "Telemetry could not be read right now.",
          traceId: error?.traceId || null,
        },
      });
      return null;
    }
  }, [transport, verseId, scope, window, enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}
