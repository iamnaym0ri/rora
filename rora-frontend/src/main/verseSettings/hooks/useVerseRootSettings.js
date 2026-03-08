import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import {
  buildOverridePatch,
  buildVerseSystemDefaults,
  normalizeJoinedVerses,
  normalizeVerseOverrides,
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
    return await axios.patch("/rora/main/verses/settings-root", payload);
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
    });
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
  const [serverOverrides, setServerOverrides] = useState({});
  const [draftVerseSystem, setDraftVerseSystem] = useState(() => buildVerseSystemDefaults());
  const [draftOverrides, setDraftOverrides] = useState({});
  const [joinedVerses, setJoinedVerses] = useState([]);
  const [meta, setMeta] = useState(DEFAULT_META);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    setUnavailable(false);

    try {
      const metadataMap = await fetchMetadataMap();
      const response = await axios.get("/rora/main/verses/settings-root");
      const payload = response?.data || {};

      const normalizedSystem = normalizeVerseSystem(payload?.verseSystem);
      const normalizedOverrides = normalizeVerseOverrides(payload?.verseOverrides);

      const payloadJoined = normalizeJoinedVerses(payload?.joinedVerses || [], metadataMap);
      let fallbackJoined = payloadJoined;
      if (fallbackJoined.length === 0) {
        try {
          fallbackJoined = await fetchJoinedVersesFallback(metadataMap);
        } catch {
          fallbackJoined = [];
        }
      }

      setServerVerseSystem(normalizedSystem);
      setDraftVerseSystem(deepClone(normalizedSystem));
      setServerOverrides(normalizedOverrides);
      setDraftOverrides(deepClone(normalizedOverrides));
      setJoinedVerses(fallbackJoined);
      setErrors([]);
      setMeta({
        version: payload?.meta?.version || payload?.version || null,
        updatedAt: payload?.meta?.updatedAt || null,
      });
    } catch (error) {
      const status = Number(error?.response?.status || 0);
      if (status === 404 || status === 405) {
        setUnavailable(true);
        setLoadError("Verse settings unavailable on this server.");
      } else {
        setLoadError(error?.response?.data?.message || "Failed to load verse settings.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const setVerseSystemField = useCallback((groupKey, fieldKey, nextValue) => {
    setErrors((prev) => prev.filter((entry) => entry.keyPath !== `verseSystem.${groupKey}.${fieldKey}`));
    setDraftVerseSystem((prev) => ({
      ...(prev || {}),
      [groupKey]: {
        ...(prev?.[groupKey] || {}),
        [fieldKey]: Boolean(nextValue),
      },
    }));
  }, []);

  const setVerseOverride = useCallback((verseKey, overrideValue) => {
    const key = String(verseKey || "").trim().toLowerCase();
    if (!key) return;
    setErrors((prev) => prev.filter((entry) => !String(entry.keyPath || "").startsWith(`verseOverrides.${key}`)));
    setDraftOverrides((prev) => ({
      ...(prev || {}),
      [key]: normalizeVerseOverrides({ [key]: overrideValue })[key] || {},
    }));
  }, []);

  const saveOverrideForVerse = useCallback(async (verseKey, overrideValue) => {
    const key = String(verseKey || "").trim().toLowerCase();
    if (!key) return false;

    const normalized = normalizeVerseOverrides({ [key]: overrideValue })[key] || {};

    setSaving(true);
    setErrors((prev) => prev.filter((entry) => !String(entry.keyPath || "").startsWith(`verseOverrides.${key}`)));

    try {
      const response = await sendVerseRootPatch({ verseOverrides: { [key]: normalized } });
      const responseOverrides = response?.data?.verseOverrides;
      const nextServerOverrides = responseOverrides
        ? normalizeVerseOverrides(responseOverrides)
        : normalizeVerseOverrides({ ...serverOverrides, [key]: normalized });

      setServerOverrides(nextServerOverrides);
      setDraftOverrides(deepClone(nextServerOverrides));
      setMeta((prev) => ({
        version: response?.data?.meta?.version || prev.version,
        updatedAt: response?.data?.meta?.updatedAt || prev.updatedAt,
      }));
      toast.success("Saved Overrides");
      return true;
    } catch (error) {
      const apiErrors = parseApiErrors(error, `verseOverrides.${key}`);
      setErrors((prev) => dedupeErrors([...prev, ...apiErrors]));
      const genericError = apiErrors.find((entry) => !entry.keyPath && entry.message);
      toast.error(genericError?.message || "Could not save overrides.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [serverOverrides]);

  const resetOverrideForVerse = useCallback(async (verseKey) => {
    const key = String(verseKey || "").trim().toLowerCase();
    if (!key) return false;

    setSaving(true);
    setErrors((prev) => prev.filter((entry) => !String(entry.keyPath || "").startsWith(`verseOverrides.${key}`)));

    const applyResponse = (response) => {
      const responseOverrides = response?.data?.verseOverrides;
      const nextServerOverrides = responseOverrides
        ? normalizeVerseOverrides(responseOverrides)
        : normalizeVerseOverrides({ ...serverOverrides, [key]: {} });

      setServerOverrides(nextServerOverrides);
      setDraftOverrides(deepClone(nextServerOverrides));
      setMeta((prev) => ({
        version: response?.data?.meta?.version || prev.version,
        updatedAt: response?.data?.meta?.updatedAt || prev.updatedAt,
      }));
    };

    try {
      const response = await sendVerseRootPatch({ verseOverrides: { [key]: null } });
      applyResponse(response);
      toast.success("Reset overrides");
      return true;
    } catch (error) {
      const apiErrors = parseApiErrors(error, `verseOverrides.${key}`);
      setErrors((prev) => dedupeErrors([...prev, ...apiErrors]));
      const genericError = apiErrors.find((entry) => !entry.keyPath && entry.message);
      toast.error(genericError?.message || "Could not reset overrides.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [serverOverrides]);

  const resetOverrideField = useCallback(async (verseKey, fieldKey) => {
    const key = String(verseKey || "").trim().toLowerCase();
    const leaf = String(fieldKey || "").trim();
    if (!key || !leaf) return false;

    setSaving(true);
    const keyPath = `verseOverrides.${key}.${leaf}`;
    setErrors((prev) => prev.filter((entry) => String(entry.keyPath || "") !== keyPath));

    try {
      const response = await sendVerseRootPatch({
        verseOverrides: {
          [key]: {
            [leaf]: null,
          },
        },
      });

      const responseOverrides = response?.data?.verseOverrides;
      const nextServerOverrides = responseOverrides
        ? normalizeVerseOverrides(responseOverrides)
        : (() => {
          const existingOverride = normalizeVerseOverrides({ [key]: serverOverrides?.[key] })?.[key] || {};
          const nextOverride = { ...existingOverride };
          delete nextOverride[leaf];

          const merged = { ...(serverOverrides || {}) };
          if (Object.keys(nextOverride).length === 0) delete merged[key];
          else merged[key] = nextOverride;
          return normalizeVerseOverrides(merged);
        })();

      setServerOverrides(nextServerOverrides);
      setDraftOverrides(deepClone(nextServerOverrides));
      setMeta((prev) => ({
        version: response?.data?.meta?.version || prev.version,
        updatedAt: response?.data?.meta?.updatedAt || prev.updatedAt,
      }));
      toast.success("Reset override");
      return true;
    } catch (error) {
      const apiErrors = parseApiErrors(error, keyPath);
      setErrors((prev) => dedupeErrors([...prev, ...apiErrors]));
      const genericError = apiErrors.find((entry) => !entry.keyPath && entry.message);
      toast.error(genericError?.message || "Could not reset override.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [serverOverrides]);

  const discardChanges = useCallback(() => {
    setDraftVerseSystem(deepClone(serverVerseSystem));
    setDraftOverrides(deepClone(serverOverrides));
    setErrors([]);
  }, [serverOverrides, serverVerseSystem]);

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

  const dirtyOverridePatch = useMemo(
    () => buildOverridePatch(draftOverrides, serverOverrides),
    [draftOverrides, serverOverrides]
  );

  const hasDirty = dirtyVerseSystemGroups.length > 0 || Object.keys(dirtyOverridePatch).length > 0;

  const saveChanges = useCallback(async () => {
    if (!hasDirty) return true;

    setSaving(true);
    setErrors([]);

    let nextServerSystem = deepClone(serverVerseSystem);
    let nextServerOverrides = deepClone(serverOverrides);
    let nextMeta = { ...meta };
    const apiErrors = [];

    try {
      for (const groupKey of dirtyVerseSystemGroups) {
        const payload = {
          verseSystem: {
            [groupKey]: draftVerseSystem?.[groupKey] || {},
          },
        };

        try {
          const response = await sendVerseRootPatch(payload);
          const responseSystem = response?.data?.verseSystem;
          nextServerSystem = responseSystem
            ? normalizeVerseSystem(responseSystem)
            : mergePatchIntoVerseSystem(nextServerSystem, payload.verseSystem);
          nextMeta = {
            version: response?.data?.meta?.version || nextMeta.version,
            updatedAt: response?.data?.meta?.updatedAt || nextMeta.updatedAt,
          };

          const groupLabel = VERSE_SYSTEM_GROUPS.find((group) => group.key === groupKey)?.label || groupKey;
          toast.success(`Saved ${groupLabel}`);
        } catch (error) {
          apiErrors.push(...parseApiErrors(error, `verseSystem.${groupKey}`));
        }
      }

      const nextOverridePatch = buildOverridePatch(draftOverrides, nextServerOverrides);
      if (Object.keys(nextOverridePatch).length > 0) {
        try {
          const response = await sendVerseRootPatch({ verseOverrides: nextOverridePatch });
          const responseOverrides = response?.data?.verseOverrides;
          nextServerOverrides = responseOverrides
            ? normalizeVerseOverrides(responseOverrides)
            : normalizeVerseOverrides({ ...nextServerOverrides, ...nextOverridePatch });
          nextMeta = {
            version: response?.data?.meta?.version || nextMeta.version,
            updatedAt: response?.data?.meta?.updatedAt || nextMeta.updatedAt,
          };
          toast.success("Saved Overrides");
        } catch (error) {
          apiErrors.push(...parseApiErrors(error, "verseOverrides"));
        }
      }

      setServerVerseSystem(nextServerSystem);
      setServerOverrides(nextServerOverrides);
      setMeta(nextMeta);

      if (apiErrors.length > 0) {
        setErrors(dedupeErrors(apiErrors));
        const genericError = apiErrors.find((entry) => !entry.keyPath && entry.message);
        toast.error(genericError?.message || "Some verse settings were rejected.");
        return false;
      }

      setErrors([]);
      return true;
    } finally {
      setSaving(false);
    }
  }, [
    dirtyVerseSystemGroups,
    draftOverrides,
    draftVerseSystem,
    hasDirty,
    meta,
    serverOverrides,
    serverVerseSystem,
  ]);

  return {
    loading,
    saving,
    unavailable,
    loadError,
    errors,
    meta,
    serverVerseSystem,
    serverOverrides,
    draftVerseSystem,
    draftOverrides,
    joinedVerses,
    dirtyVerseSystemGroups,
    dirtyOverridePatch,
    hasDirty,
    setVerseSystemField,
    setVerseOverride,
    saveOverrideForVerse,
    resetOverrideField,
    resetOverrideForVerse,
    discardChanges,
    saveChanges,
    reload: loadSettings,
  };
}
