import { useCallback, useEffect, useRef, useState } from "react";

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
  const request = useRef(0);
  const scopeKey = `${verseId}:${scope}:${window}:${enabled}`;
  const currentScope = useRef(scopeKey); currentScope.current = scopeKey;

  const reload = useCallback(async () => {
    const generation = ++request.current;
    const live = () => generation === request.current && scopeKey === currentScope.current;
    if (!enabled) {
      setState({ status: "idle", telemetry: null, error: null });
      return null;
    }
    if (!verseId) {
      setState({
        status: "error",
        scopeKey,
        telemetry: null,
        error: { reason: "read_failed", message: "No Verse is available in this context." },
      });
      return null;
    }
    setState((current) => ({ ...current, status: "loading", error: null, scopeKey }));
    try {
      const telemetry = await readOperationalTelemetry({ transport, verseId, scope, window });
      if (!live()) return null;
      setState({ status: "ready", telemetry, error: null, scopeKey });
      return telemetry;
    } catch (error) {
      if (!live()) return null;
      setState({
        status: "error",
        scopeKey,
        telemetry: null,
        error: {
          reason: error?.reason || "read_failed",
          message: error?.message || "Telemetry could not be read right now.",
          traceId: error?.traceId || null,
        },
      });
      return null;
    }
  }, [transport, verseId, scope, window, enabled, scopeKey]);

  useEffect(() => {
    void reload();
    const counter = request;
    return () => { counter.current++; };
  }, [reload]);

  return { ...(enabled && (!state.scopeKey || state.scopeKey === scopeKey) ? state : { status: enabled ? "loading" : "idle", telemetry: null, error: null }), reload };
}
