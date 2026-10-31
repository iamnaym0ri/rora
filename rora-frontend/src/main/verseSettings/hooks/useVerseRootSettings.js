import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { rememberSettingRefusal, restoreSettingValue, settingRefusal, settingRestriction, settingsPolicyMeta, settingsChanged } from "../../settings/settingRestrictions.js";
import axios from "../../../axios.jsx";
import { nativeSessionBoundary as boundary } from '../../../platform/sessionBoundary.js';
import { parentLinkChanges } from '../../settings/parentLinkRuntime.js';
import { reconcileSettingsDraft } from '../../settings/settingsRefresh.js';
import {
  buildVerseSystemDefaults,
  normalizeJoinedVerses,
  normalizeVerseSystem,
  VERSE_SYSTEM_GROUPS,
} from "../verseSettingsRegistry.js";

const DEFAULT_META = {
  version: null,
  updatedAt: null,
};

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function dedupeErrors(entries) {
  const seen = new Set();
  return entries.filter((entry) => {
    const token = `${entry.section || ""}|${entry.keyPath || ""}|${entry.message || ""}`;
    if (seen.has(token)) return false;
    seen.add(token);
    return true;
  });
}

function normalizeErrorLine(line, fallbackSection = "") {
  if (line && typeof line === "object") {
    return {
      section: String(line.section || fallbackSection || "").trim(),
      keyPath: String(line.keyPath || line.path || "").trim(),
      message: String(line.message || line.error || "Verse settings update failed.").trim(),
    };
  }

  const text = String(line || "").trim() || "Verse settings update failed.";
  let section = fallbackSection;
  let keyPath = "";

  const typedValueMatch = text.match(/^([a-z0-9_.-]+):\s*(.+)$/i);
  if (typedValueMatch) {
    keyPath = typedValueMatch[1];
    section = keyPath.split(".")[0] || fallbackSection;
    return {
      section,
      keyPath,
      message: typedValueMatch[2],
    };
  }

  return {
    section,
    keyPath,
    message: text,
  };
}

function parseApiErrors(error, fallbackSection = "") {
  const data = error?.response?.data || {};
  const messages = [];

  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    for (const line of data.errors) {
      messages.push(normalizeErrorLine(line, fallbackSection));
    }
  } else if (typeof data?.message === "string" && data.message.trim()) {
    messages.push(normalizeErrorLine(data.message, fallbackSection));
  } else if (error?.message) {
    messages.push(normalizeErrorLine(error.message, fallbackSection));
  } else {
    messages.push(normalizeErrorLine("Verse settings update failed.", fallbackSection));
  }

  return dedupeErrors(messages);
}

function shouldFallbackToLegacyShape(error) {
  const status = Number(error?.response?.status || 0);
  const message = String(error?.response?.data?.message || "").trim().toLowerCase();
  return (
    status === 404
    || status === 405
    || (status === 400 && (
      message.includes("missing verse root settings patch")
      || message.includes("unrecognized payload shape")
      || message.includes("missing settings updates")
    ))
  );
}

async function sendVerseRootPatch(payload) {
  try {
    return await axios.patch("/rora/main/verses/settings-root", payload, {headers:{"X-Rora-Privacy-Choice":"v1"}});
  } catch (error) {
    if (!shouldFallbackToLegacyShape(error)) throw error;

    const keys = Object.keys(payload || {});
    if (keys.length !== 1) throw error;
    const sectionKey = keys[0];
    const updates = payload?.[sectionKey];
    if (!updates || typeof updates !== "object" || Array.isArray(updates)) throw error;

    return axios.patch("/rora/main/verses/settings-root", {
      section: sectionKey,
      updates,
    }, {headers:{"X-Rora-Privacy-Choice":"v1"}});
  }
}

async function fetchMetadataMap() {
  try {
    const res = await axios.get("/rora/main/verses/metadata");
    const raw = res.data?.metadata;
    const map = new Map();
    if (!raw || typeof raw !== "object") return map;
    for (const [key, row] of Object.entries(raw)) {
      const verseKey = String(row?.verseKey || row?.verseType || key || "").trim().toLowerCase();
      if (!verseKey) continue;
      const label = String(row?.displayName || row?.title || "").trim();
      if (label) map.set(verseKey, label);
    }
    return map;
  } catch {
    return new Map();
  }
}

async function fetchJoinedVersesFallback(metadataMap) {
  try {
    const joinedListRes = await axios.get("/rora/main/verses/joined-list");
    return normalizeJoinedVerses(joinedListRes.data?.joined || [], metadataMap);
  } catch (joinedListError) {
    const status = Number(joinedListError?.response?.status || 0);
    if (status !== 404 && status !== 405) throw joinedListError;
  }

  try {
    const joinedRes = await axios.get("/rora/main/verses/joined");
    return normalizeJoinedVerses(joinedRes.data?.subaccounts || [], metadataMap);
  } catch (joinedError) {
    const status = Number(joinedError?.response?.status || 0);
    if (status !== 404 && status !== 405) throw joinedError;
  }

  const hubRes = await axios.get("/rora/main/verses/hub");
  return normalizeJoinedVerses(hubRes.data?.joined || [], metadataMap);
}

function mergePatchIntoVerseSystem(base, patch) {
  const next = deepClone(base);
  for (const [groupKey, groupPatch] of Object.entries(patch || {})) {
    if (!next[groupKey] || typeof next[groupKey] !== "object") continue;
    for (const [fieldKey, value] of Object.entries(groupPatch || {})) {
      if (typeof value !== "boolean") continue;
      next[groupKey][fieldKey] = value;
    }
  }
  return next;
}

export default function useVerseRootSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [errors, setErrors] = useState([]);

  const [serverVerseSystem, setServerVerseSystem] = useState(() => buildVerseSystemDefaults());
  const [draftVerseSystem, setDraftVerseSystem] = useState(() => buildVerseSystemDefaults());
  const [joinedVerses, setJoinedVerses] = useState([]);
  const [meta, setMeta] = useState(DEFAULT_META);
  const latest = useRef(null), loadSequence = useRef(0), saveSequence = useRef(0), initialized = useRef(false), savingRef = useRef(false), queuedRefresh = useRef(false), loader = useRef(null);
  latest.current = { serverVerseSystem, draftVerseSystem, meta };

  const loadSettings = useCallback(async () => {
    if (savingRef.current) { queuedRefresh.current = true; setMeta(previous => ({ ...previous, policyRefresh: 'pending' })); return; }
    const sequence = ++loadSequence.current, generation = boundary.capture();
    const owns = () => sequence === loadSequence.current && boundary.current(generation);
    const quiet = initialized.current;
    if (!quiet) setLoading(true);
    else {
      latest.current = { ...latest.current, meta: { ...latest.current.meta, policyRefresh: 'pending' } };
      setMeta(previous => ({ ...previous, policyRefresh: 'pending' }));
    }
    setLoadError("");
    setUnavailable(false);

    try {
      const metadataMap = await fetchMetadataMap();
      if (!owns()) return;
      const response = await axios.get("/rora/main/verses/settings-root");
      if (!owns()) return;
      const payload = response?.data || {};

      const normalizedSystem = normalizeVerseSystem(payload?.verseSystem);

      const payloadJoined = normalizeJoinedVerses(payload?.joinedVerses || [], metadataMap);
      let fallbackJoined = payloadJoined;
      if (fallbackJoined.length === 0) {
        try {
          fallbackJoined = await fetchJoinedVersesFallback(metadataMap);
        } catch {
          fallbackJoined = [];
        }
      }

      if (!owns()) return;
      const nextMeta = {
        ...settingsPolicyMeta(payload?.meta), preserveDraftOnReload: true,
        version: payload?.meta?.version || payload?.version || null,
        updatedAt: payload?.meta?.updatedAt || null,
      };
      const previous = latest.current;
      const merge = initialized.current ? reconcileSettingsDraft(previous.serverVerseSystem, previous.draftVerseSystem, normalizedSystem, nextMeta, 'verseSystem') : { draft: deepClone(normalizedSystem), adjusted: [] };
      nextMeta.policyAdjusted = merge.adjusted.length > 0;
      initialized.current = true;
      setServerVerseSystem(normalizedSystem);
      setDraftVerseSystem(merge.draft);
      setJoinedVerses(fallbackJoined);
      setErrors([]);
      setMeta(nextMeta);
    } catch (error) {
      if (!owns()) return;
      const status = Number(error?.response?.status || 0);
      if (quiet) setMeta(previous => ({ ...previous, policyRefresh: 'failed' }));
      else if (status === 404 || status === 405) {
        setUnavailable(true);
        setLoadError("Verse settings unavailable on this server.");
      } else {
        setLoadError(error?.response?.data?.message || "Failed to load verse settings.");
      }
    } finally {
      if (owns()) setLoading(false);
    }
  }, []);
  loader.current = loadSettings;

  useEffect(() => {
    let timer;
    const invalidateRead = () => { loadSequence.current++; };
    const invalidateSave = () => { saveSequence.current++; savingRef.current = false; };
    const subscribeChanges = () => parentLinkChanges.subscribe(boundary.account(), () => {
      invalidateRead();
      latest.current = { ...latest.current, meta: { ...latest.current.meta, policyRefresh: 'pending' } };
      setMeta(previous => ({ ...previous, policyRefresh: 'pending' }));
      if (savingRef.current) { queuedRefresh.current = true; return; }
      clearTimeout(timer); timer = setTimeout(() => { void loader.current(); }, 300);
    });
    let unchange = subscribeChanges();
    const unreset = boundary.onReset(() => {
      invalidateRead(); clearTimeout(timer); queuedRefresh.current = false;
      invalidateSave(); setSaving(false);
      unchange(); unchange = subscribeChanges(); initialized.current = false;
      setServerVerseSystem(buildVerseSystemDefaults()); setDraftVerseSystem(buildVerseSystemDefaults());
      setJoinedVerses([]); setErrors([]); setMeta(DEFAULT_META); setLoading(true);
      if (boundary.account()) void loader.current();
    });
    return () => { clearTimeout(timer); unchange(); unreset(); invalidateRead(); invalidateSave(); };
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const setVerseSystemField = useCallback((groupKey, fieldKey, nextValue) => {
    if (loading || saving || !settingRestriction(meta, `verseSystem.${groupKey}.${fieldKey}`).permits(Boolean(nextValue))) return;
    setErrors((prev) => prev.filter((entry) => entry.keyPath !== `verseSystem.${groupKey}.${fieldKey}`));
    setDraftVerseSystem((prev) => ({
      ...(prev || {}),
      [groupKey]: {
        ...(prev?.[groupKey] || {}),
        [fieldKey]: Boolean(nextValue),
      },
    }));
  }, [meta, loading, saving]);

  const discardChanges = useCallback(() => {
    setDraftVerseSystem(deepClone(serverVerseSystem));
    setErrors([]);
  }, [serverVerseSystem]);

  const dirtyVerseSystemGroups = useMemo(() => {
    const dirty = [];
    for (const group of VERSE_SYSTEM_GROUPS) {
      const groupKey = group.key;
      const serverValue = serverVerseSystem?.[groupKey] || {};
      const draftValue = draftVerseSystem?.[groupKey] || {};
      if (JSON.stringify(serverValue) !== JSON.stringify(draftValue)) {
        dirty.push(groupKey);
      }
    }
    return dirty;
  }, [draftVerseSystem, serverVerseSystem]);

  const hasDirty = dirtyVerseSystemGroups.length > 0;

  const saveChanges = useCallback(async () => {
    if (latest.current.meta?.policyRefresh) { toast.error('Refresh account controls before saving. Your edits are kept.'); return false; }
    if (savingRef.current || saving || loading) return false;
    if (!hasDirty) return true;

    const generation = boundary.capture(), save = ++saveSequence.current, owns = () => save === saveSequence.current && boundary.current(generation);
    loadSequence.current++; savingRef.current = true; setSaving(true);
    setErrors([]);

    let nextServerSystem = deepClone(serverVerseSystem);
    let nextDraft = deepClone(draftVerseSystem);
    let nextMeta = { ...meta };
    const apiErrors = [];

    try {
      for (const groupKey of dirtyVerseSystemGroups) {
        if (!owns()) return false;
        if (queuedRefresh.current) break;
        const payload = {
          verseSystem: {
            [groupKey]: draftVerseSystem?.[groupKey] || {},
          },
        };

        try {
          const response = await sendVerseRootPatch(payload);
          if (!owns()) return false;
          const responseSystem = response?.data?.verseSystem;
          nextServerSystem = responseSystem
            ? normalizeVerseSystem(responseSystem)
            : mergePatchIntoVerseSystem(nextServerSystem, payload.verseSystem);
          nextMeta = {
            ...settingsPolicyMeta(response?.data?.meta, nextMeta),
            version: response?.data?.meta?.version || nextMeta.version,
            updatedAt: response?.data?.meta?.updatedAt || nextMeta.updatedAt,
          };

          const groupLabel = VERSE_SYSTEM_GROUPS.find((group) => group.key === groupKey)?.label || groupKey;
          toast.success(`Saved ${groupLabel}`);
        } catch (error) {
          if (!owns()) return false;
          if (settingsChanged(error, true)) {
            queuedRefresh.current = true;
            toast.error('Settings changed. Your edits are kept; review them before saving again.');
            break;
          }
          const refusal = settingRefusal(error, payload);
          if (refusal) {
            nextDraft = restoreSettingValue({ verseSystem: nextDraft }, { verseSystem: nextServerSystem }, refusal.keyPath).verseSystem;
            nextMeta = rememberSettingRefusal(nextMeta, refusal);
            apiErrors.push(refusal);
          } else {
            apiErrors.push(...parseApiErrors(error, `verseSystem.${groupKey}`));
          }
        }
      }

      if (!owns()) return false;
      setMeta({ ...nextMeta, ...(queuedRefresh.current ? { policyRefresh: 'pending' } : {}) });
      setServerVerseSystem(nextServerSystem);
      setDraftVerseSystem(nextDraft);
      latest.current = { ...latest.current, serverVerseSystem: nextServerSystem, draftVerseSystem: nextDraft };

      if (queuedRefresh.current) return false;

      if (apiErrors.length > 0) {
        setErrors(dedupeErrors(apiErrors));
        const genericError = apiErrors.find((entry) => entry.code || (!entry.keyPath && entry.message));
        toast.error(genericError?.message || "Some verse settings were rejected.");
        return false;
      }

      setErrors([]);
      return true;
    } finally {
      if (save === saveSequence.current) savingRef.current = false;
      if (owns()) {
        setSaving(false);
        if (queuedRefresh.current) { queuedRefresh.current = false; void loader.current(); }
      }
    }
  }, [
    dirtyVerseSystemGroups,
    draftVerseSystem,
    hasDirty,
    meta,
    serverVerseSystem,
    saving,
    loading,
  ]);

  return {
    loading,
    saving,
    unavailable,
    loadError,
    errors,
    meta,
    serverVerseSystem,
    draftVerseSystem,
    joinedVerses,
    dirtyVerseSystemGroups,
    hasDirty,
    setVerseSystemField,
    discardChanges,
    saveChanges,
    reload: loadSettings,
  };
}
