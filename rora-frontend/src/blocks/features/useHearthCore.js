// HYBRID CLUB — Phase 4 Hearth GA data hook (frontend)
//
// Single source of live Hearth-Core state for the lounge block. It reads the
// live ambient mood (+ its bounded `--hc-ambient-*` token overrides), the
// presence/trace summary, Hearth drops/pin state, host steward state, and the
// analytics counters by verseId from /verses/:id/hearth/lounge (NEVER from the
// manifest seed). All calls go through the app's configured axios instance
// (baseURL + credentials).
//
// Updates flow through a refetch after each mutation (polling fallback — no
// realtime dependency), matching supportState.presence = "polling".
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "../../axios.jsx";

const SOFT_CODES = new Set([
  "AMBIENT_TABLE_ABSENT",
  "TRACE_TABLE_ABSENT",
  "HEARTH_GA_TABLES_ABSENT",
]);

export function useHearthCore(verseId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);

  const base = verseId != null ? `/verses/${verseId}/hearth` : null;

  const load = useCallback(async () => {
    if (verseId == null) {
      setLoading(false);
      setError(null);
      setData(null);
      return;
    }
    try {
      setLoading(true);
      const res = await axios.get(`/verses/${verseId}/hearth/lounge`);
      if (!mounted.current) return;
      setData(res.data || null);
      setError(null);
    } catch (err) {
      if (!mounted.current) return;
      const code = err?.response?.data?.code || null;
      setError(SOFT_CODES.has(code)
        ? { soft: true, code }
        : { soft: false, message: err?.response?.data?.error || "Could not load the room" });
      setData(null);
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [verseId]);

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

  const setMood = useCallback((payload) =>
    run(() => axios.post(`${base}/mood`, payload)), [run, base]);

  const acceptSuggestedMood = useCallback((payload) =>
    run(() => axios.post(`${base}/mood/accept-suggested`, payload)), [run, base]);

  const leaveTrace = useCallback((payload) =>
    run(() => axios.post(`${base}/traces`, payload)), [run, base]);

  const editTrace = useCallback((traceId, payload) =>
    run(() => axios.patch(`${base}/traces/${encodeURIComponent(traceId)}`, payload)), [run, base]);

  const deleteTrace = useCallback((traceId) =>
    run(() => axios.delete(`${base}/traces/${encodeURIComponent(traceId)}`)), [run, base]);

  const featureTrace = useCallback((traceId) =>
    run(() => axios.post(`${base}/traces/${traceId}/feature`, {})), [run, base]);

  const hideTrace = useCallback((traceId) =>
    run(() => axios.post(`${base}/traces/${traceId}/hide`, {})), [run, base]);

  const createDrop = useCallback((payload) =>
    run(() => axios.post(`${base}/drops`, payload)), [run, base]);

  const editDrop = useCallback((dropId, payload) =>
    run(() => axios.patch(`${base}/drops/${encodeURIComponent(dropId)}`, payload)), [run, base]);

  const deleteDrop = useCallback((dropId) =>
    run(() => axios.delete(`${base}/drops/${encodeURIComponent(dropId)}`)), [run, base]);

  const acceptSuggestedDrop = useCallback((payload) =>
    run(() => axios.post(`${base}/drops/accept-suggested`, payload)), [run, base]);

  const hideDrop = useCallback((dropId) =>
    run(() => axios.post(`${base}/drops/${encodeURIComponent(dropId)}/hide`, {})), [run, base]);

  const pinTarget = useCallback((payload) =>
    run(() => axios.post(`${base}/pin`, payload)), [run, base]);

  const unpin = useCallback((pinId = null) =>
    run(() => {
      const suffix = pinId ? `/${encodeURIComponent(pinId)}` : "";
      return axios.delete(`${base}/pin${suffix}`);
    }), [run, base]);

  const dismissSuggestion = useCallback((slug) =>
    run(() => axios.post(`/verses/${verseId}/suggestions/${encodeURIComponent(slug)}/dismiss`, {})), [run, verseId]);

  const loadHostSteward = useCallback(async () => {
    if (!base) return null;
    const res = await axios.get(`${base}/host-steward`);
    return res.data || null;
  }, [base]);

  return {
    data,
    loading,
    error,
    busy,
    refetch: load,
    setMood,
    acceptSuggestedMood,
    leaveTrace,
    editTrace,
    deleteTrace,
    featureTrace,
    hideTrace,
    createDrop,
    editDrop,
    deleteDrop,
    acceptSuggestedDrop,
    hideDrop,
    pinTarget,
    unpin,
    dismissSuggestion,
    loadHostSteward,
  };
}

export default useHearthCore;
