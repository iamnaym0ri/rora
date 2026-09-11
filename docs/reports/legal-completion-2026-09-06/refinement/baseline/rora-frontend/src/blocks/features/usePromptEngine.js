// HYBRID CLUB — Phase 2 Prompt Engine data hook (frontend)
//
// Single source of live Prompt-Engine state for the lounge block. It reads the
// live prompt + responses by verseId from /verses/:id/prompts/lounge (never from
// manifest seed) and exposes the member/owner mutations. All calls go through
// the app's configured axios instance (baseURL + credentials).
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "../../axios.jsx";

export function usePromptEngine(verseId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);

  const base = verseId != null ? `/verses/${verseId}/prompts` : null;

  const load = useCallback(async () => {
    if (verseId == null) {
      setLoading(false);
      setError(null);
      setData(null);
      return;
    }
    try {
      setLoading(true);
      const res = await axios.get(`/verses/${verseId}/prompts/lounge`);
      if (!mounted.current) return;
      setData(res.data || null);
      setError(null);
    } catch (err) {
      if (!mounted.current) return;
      const code = err?.response?.data?.code || null;
      // The Prompt-Engine tables not being applied yet is an honest "not ready"
      // state, not a hard error — render the empty state, not a red error.
      setError(code === "PROMPT_TABLES_ABSENT" ? { soft: true, code } : { soft: false, message: err?.response?.data?.error || "Could not load the prompt" });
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

  const respond = useCallback((promptId, value) =>
    run(() => axios.post(`${base}/${promptId}/responses`, { value })), [run, base]);

  const react = useCallback((responseId) =>
    run(() => axios.post(`/verses/${verseId}/prompt-responses/${responseId}/react`, {})), [run, verseId]);

  const deleteResponse = useCallback((responseId) =>
    run(() => axios.delete(`/verses/${verseId}/prompt-responses/${encodeURIComponent(responseId)}`)), [run, verseId]);

  const createPrompt = useCallback((payload) =>
    run(() => axios.post(`${base}`, payload)), [run, base]);

  const acceptSuggested = useCallback((payload) =>
    run(() => axios.post(`${base}/accept-suggested`, payload)), [run, base]);

  const closePrompt = useCallback((promptId) =>
    run(() => axios.post(`${base}/${promptId}/close`, {})), [run, base]);

  return { data, loading, error, busy, refetch: load, respond, react, deleteResponse, createPrompt, acceptSuggested, closePrompt };
}

export default usePromptEngine;
