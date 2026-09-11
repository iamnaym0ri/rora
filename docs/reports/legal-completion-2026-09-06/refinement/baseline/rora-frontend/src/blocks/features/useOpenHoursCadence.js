// HYBRID CLUB — Phase 5 Open Hours Cadence data hook (frontend)
//
// Single source of live Open-Hours state for the lounge block. It reads the
// live RITUAL + countdown + This-Week schedule + active cadence by verseId from
// /verses/:id/open-hours/today (NEVER from the manifest seed) and exposes the
// owner cadence controls. The ritual's RESPONSE composer/stream is rendered by
// the Prompt Engine (usePromptEngine) against the same live ritual prompt — the
// cadence layer owns scheduling, the Prompt Engine owns responses.
//
// Updates flow through a refetch after each mutation (polling fallback — no
// realtime dependency), matching supportState.scheduler = "callable".
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "../../axios.jsx";

const SOFT_CODES = new Set(["CADENCE_TABLES_ABSENT", "PROMPT_TABLES_ABSENT"]);

export function useOpenHoursCadence(verseId, { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);

  const base = verseId != null ? `/verses/${verseId}/open-hours` : null;

  const load = useCallback(async () => {
    if (verseId == null || !enabled) {
      setLoading(false);
      setError(null);
      setData(null);
      return;
    }
    try {
      setLoading(true);
      const res = await axios.get(`/verses/${verseId}/open-hours/today`);
      if (!mounted.current) return;
      setData(res.data || null);
      setError(null);
    } catch (err) {
      if (!mounted.current) return;
      const code = err?.response?.data?.code || null;
      // The Cadence tables not being applied yet is an honest "not ready"
      // state, not a hard error — render the empty state, not a red error.
      setError(SOFT_CODES.has(code)
        ? { soft: true, code }
        : { soft: false, message: err?.response?.data?.error || "Could not load Open Hours" });
      setData(null);
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [verseId, enabled]);

  useEffect(() => {
    mounted.current = true;
    load();
    return () => { mounted.current = false; };
  }, [load]);

  const run = useCallback(async (fn) => {
    setBusy(true);
    try {
      const out = await fn();
      await load();
      return out;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [load]);

  const createCadence = useCallback((config) =>
    run(() => axios.post(`${base}/cadences`, config)), [run, base]);

  const updateCadence = useCallback((cadenceId, patch) =>
    run(() => axios.patch(`${base}/cadences/${encodeURIComponent(cadenceId)}`, patch)), [run, base]);

  const pauseCadence = useCallback((cadenceId) =>
    run(() => axios.post(`${base}/cadences/${encodeURIComponent(cadenceId)}/pause`, {})), [run, base]);

  const resumeCadence = useCallback((cadenceId) =>
    run(() => axios.post(`${base}/cadences/${encodeURIComponent(cadenceId)}/resume`, {})), [run, base]);

  const skipCadence = useCallback((cadenceId) =>
    run(() => axios.post(`${base}/cadences/${encodeURIComponent(cadenceId)}/skip`, {})), [run, base]);

  const forceOpen = useCallback((cadenceId) =>
    run(() => axios.post(`${base}/cadences/${encodeURIComponent(cadenceId)}/force-open`, {})), [run, base]);

  const featureResponse = useCallback((responseId, note = null) =>
    run(() => axios.post(`${base}/responses/${encodeURIComponent(responseId)}/feature`, { note })), [run, base]);

  const clearFeaturedResponse = useCallback((featureId) =>
    run(() => axios.delete(`${base}/featured/${encodeURIComponent(featureId)}`)), [run, base]);

  return {
    data, loading, error, busy, refetch: load,
    createCadence, updateCadence, pauseCadence, resumeCadence, skipCadence, forceOpen,
    featureResponse, clearFeaturedResponse,
  };
}

export default useOpenHoursCadence;
