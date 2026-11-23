import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import {
  buildDefaultSettings,
  buildSectionPatch,
  buildVerseToken,
  collectLocalValidationErrors,
  computeDirtySections,
  decomposeVerseTokens,
  getFieldDefinition,
  normalizeSettings,
  sanitizeFieldValue,
  validateFieldValue,
} from "../settingsRegistry.js";
import { rememberSettingRefusal, restoreSettingValue, settingRefusal, settingRestriction, settingsPolicyMeta, settingsChanged } from "../settingRestrictions.js";
import { applyThemeChoice, getThemeState } from "../../../theme/themeController.js";
import { nativeSessionBoundary as boundary } from '../../../platform/sessionBoundary.js';
import { parentLinkChanges } from '../parentLinkRuntime.js';
import { reconcileSettingsDraft } from '../settingsRefresh.js';
import { resourceCache } from '../../../platform/resourceCache.js';

const DEFAULT_META = {
  source: "unknown",
  updatedAt: null,
  version: null,
};

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Overlays the theme that is actually painted onto a settings object.
 *
 * The registry's default for `appearance.theme` is "dark", so any settings
 * object built from defaults claims dark — including the one this hook mounts
 * with, before the network has said anything. Since the draft's theme is
 * applied live, that default would flip a light-theme user to dark the instant
 * they opened Settings, and again whenever the settings request failed.
 *
 * The device already knows which theme is in effect, so that is the honest
 * seed. Only a value the server genuinely stored should override it.
 */
function withActiveTheme(settings) {
  const active = getThemeState().choice;
  if (!active || !settings || typeof settings !== "object") return settings;
  return { ...settings, appearance: { ...(settings.appearance || {}), theme: active } };
}

function titleCaseVerse(value) {
  const clean = String(value || "").trim().toLowerCase();
  if (!clean) return "Verse";
  return clean
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

function dedupeErrors(entries) {
  const seen = new Set();
  return entries.filter((entry) => {
    const token = `${entry.source || "server"}|${entry.section || ""}|${entry.keyPath || ""}|${entry.message || ""}`;
    if (seen.has(token)) return false;
    seen.add(token);
    return true;
  });
}

function normalizeErrorLine(line, fallbackSection = "") {
  if (line && typeof line === "object") {
    return {
      source: "server",
      section: String(line.section || fallbackSection || "").trim(),
      keyPath: String(line.keyPath || line.path || "").trim(),
      message: String(line.message || line.error || "Settings update failed.").trim(),
    };
  }

  const text = String(line || "").trim() || "Settings update failed.";
  let section = fallbackSection;
  let keyPath = "";

  const typedValueMatch = text.match(/^([a-z0-9_]+)\.([a-z0-9_]+):\s*(.+)$/i);
  if (typedValueMatch) {
    section = typedValueMatch[1];
    keyPath = `${typedValueMatch[1]}.${typedValueMatch[2]}`;
    return {
      source: "server",
      section,
      keyPath,
      message: typedValueMatch[3],
    };
  }

  const unknownKeyMatch = text.match(/Unknown key '([^']+)' in section '([^']+)'/i);
  if (unknownKeyMatch) {
    section = unknownKeyMatch[2];
    keyPath = `${section}.${unknownKeyMatch[1]}`;
    return {
      source: "server",
      section,
      keyPath,
      message: text,
    };
  }

  const unknownSectionMatch = text.match(/Unknown settings section: '([^']+)'/i);
  if (unknownSectionMatch) {
    section = unknownSectionMatch[1];
    return {
      source: "server",
      section,
      keyPath,
      message: text,
    };
  }

  return {
    source: "server",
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
    messages.push(normalizeErrorLine("Settings update failed.", fallbackSection));
  }

  return dedupeErrors(messages);
}

function buildMetadataLabelMap(metadataPayload) {
  if (!metadataPayload || typeof metadataPayload !== "object") {
    return new Map();
  }

  const map = new Map();
  for (const [key, row] of Object.entries(metadataPayload)) {
    const verseKey = String(row?.verseKey || row?.verseType || key || "").trim().toLowerCase();
    if (!verseKey) continue;
    const label = String(row?.displayName || row?.title || "").trim();
    map.set(verseKey, label || titleCaseVerse(verseKey));
  }

  return map;
}

/**
 * One option per joined VERSE, not per archetype.
 *
 * The previous build deduped by versetype, so a user's 37 self-verses
 * collapsed into a single option labelled "Aesthetic Club" — and the per-Verse
 * name was thrown away, because it looked for `row.title` while
 * `/verses/joined-list` returns `row.name`.
 */
function buildVerseOptions(joinedRows, metadataMap) {
  const rows = Array.isArray(joinedRows) ? joinedRows : [];
  const options = [];
  const seenTokens = new Set();

  for (const row of rows) {
    const verseKey = String(
      row?.verseKey
      || row?.verseType
      || row?.versetype
      || row?.verse_key
      || ""
    ).trim().toLowerCase();
    const verseIdRaw = Number(row?.verseId ?? row?.verse_id);
    const verseId = Number.isInteger(verseIdRaw) && verseIdRaw > 0 ? verseIdRaw : null;
    const isPredefined = row?.isPredefined === true;
    if (!verseKey && !verseId) continue;

    const token = buildVerseToken({ verseKey, verseId, isPredefined });
    if (!token || seenTokens.has(token)) continue;
    seenTokens.add(token);

    const label = String(row?.name || row?.title || "").trim()
      || metadataMap.get(verseKey)
      || titleCaseVerse(verseKey);

    options.push({
      token,
      value: token,
      label,
      verseKey,
      verseId,
      isPredefined,
      slug: String(row?.slug || "").trim() || null,
    });
  }

  options.sort((left, right) => left.label.localeCompare(right.label));
  return options;
}

// List 04 item 2: the account's own change makes the kept settings (the DM island reads them every 5 minutes) due at
// once, saved or not (a refused save may still have changed part of them).
async function sendSectionPatch(sectionKey, patch) {
  try {
    return await sendSectionPatchRequest(sectionKey, patch);
  } finally {
    resourceCache.invalidate("main.settings");
  }
}

async function sendSectionPatchRequest(sectionKey, patch) {
  const payloadLegacy = { section: sectionKey, updates: patch };
  const payloadObject = { [sectionKey]: patch };

  const shouldTryObjectShape = (error) => {
    const status = Number(error?.response?.status || 0);
    const message = String(error?.response?.data?.message || "").trim().toLowerCase();
    return (
      status === 404
      || status === 405
      || (status === 400 && message.includes("missing settings updates"))
    );
  };

  const shouldTryPost = (error) => {
    const status = Number(error?.response?.status || 0);
    return status === 404 || status === 405;
  };

  try {
    return await axios.patch("/rora/main/settings", payloadLegacy, {headers:{"X-Rora-Privacy-Choice":"v1"}});
  } catch (legacyError) {
    if (shouldTryObjectShape(legacyError)) {
      try {
        return await axios.patch("/rora/main/settings", payloadObject, {headers:{"X-Rora-Privacy-Choice":"v1"}});
      } catch (objectError) {
        if (shouldTryPost(objectError)) {
          return axios.post("/rora/main/settings", payloadObject, {headers:{"X-Rora-Privacy-Choice":"v1"}});
        }
        throw objectError;
      }
    }

    if (shouldTryPost(legacyError)) {
      try {
        return await axios.post("/rora/main/settings", payloadLegacy, {headers:{"X-Rora-Privacy-Choice":"v1"}});
      } catch (legacyPostError) {
        if (shouldTryObjectShape(legacyPostError)) {
          return axios.post("/rora/main/settings", payloadObject, {headers:{"X-Rora-Privacy-Choice":"v1"}});
        }
        throw legacyPostError;
      }
    }

    throw legacyError;
  }
}

async function fetchJoinedVerseRows() {
  try {
    const joinedListRes = await axios.get("/rora/main/verses/joined-list");
    if (Array.isArray(joinedListRes.data?.joined)) return joinedListRes.data.joined;
  } catch (joinedListError) {
    const status = Number(joinedListError?.response?.status || 0);
    if (status !== 404 && status !== 405) {
      throw joinedListError;
    }
  }

  try {
    const joinedRes = await axios.get("/rora/main/verses/joined");
    return Array.isArray(joinedRes.data?.subaccounts) ? joinedRes.data.subaccounts : [];
  } catch (joinedError) {
    const status = Number(joinedError?.response?.status || 0);
    if (status !== 404 && status !== 405) {
      throw joinedError;
    }
  }

  const hubRes = await axios.get("/rora/main/verses/hub");
  return Array.isArray(hubRes.data?.joined) ? hubRes.data.joined : [];
}

export default function useMainSettings({ user } = {}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [serverSettings, setServerSettings] = useState(() => withActiveTheme(buildDefaultSettings(user)));
  const [draftSettings, setDraftSettings] = useState(() => withActiveTheme(buildDefaultSettings(user)));
  const [dirtySections, setDirtySections] = useState(() => new Set());
  const [errors, setErrors] = useState([]);
  const [meta, setMeta] = useState(DEFAULT_META);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [verseOptions, setVerseOptions] = useState([]);
  const latest = useRef(null), loadSequence = useRef(0), saveSequence = useRef(0), initialized = useRef(false), savingRef = useRef(false), queuedRefresh = useRef(false), loader = useRef(null);
  latest.current = { serverSettings, draftSettings, meta, user };

  const loadSettings = useCallback(async () => {
    if (savingRef.current) { queuedRefresh.current = true; setMeta(previous => ({ ...previous, policyRefresh: 'pending' })); return; }
    const sequence = ++loadSequence.current, generation = boundary.capture(), account = user?.id;
    const owns = () => sequence === loadSequence.current && boundary.current(generation) && String(boundary.account()) === String(account);
    const quiet = initialized.current;
    if (!quiet) setLoading(true);
    else {
      latest.current = { ...latest.current, meta: { ...latest.current.meta, policyRefresh: 'pending' } };
      setMeta(previous => ({ ...previous, policyRefresh: 'pending' }));
    }
    setLoadError("");

    try {
      const [settingsResult, joinedResult, metadataResult] = await Promise.allSettled([
        axios.get("/rora/main/settings"),
        fetchJoinedVerseRows(),
        axios.get("/rora/main/verses/metadata"),
      ]);
      if (!owns()) return;

      if (settingsResult.status !== "fulfilled") {
        throw settingsResult.reason;
      }

      const responseSettings = settingsResult.value?.data?.settings || {};
      const normalized = normalizeSettings(responseSettings, user);

      // Only a theme the server genuinely stored may override what this device
      // is painting; a default-filled one must not. See withActiveTheme.
      const resolved = responseSettings?.appearance?.theme === undefined
        ? withActiveTheme(normalized)
        : normalized;

      const nextMeta = {
        ...settingsPolicyMeta(settingsResult.value?.data?.meta),
        preserveDraftOnReload: true,
        source: settingsResult.value?.data?.meta?.source || DEFAULT_META.source,
        updatedAt: settingsResult.value?.data?.meta?.updatedAt || null,
        version:
          settingsResult.value?.data?.meta?.version
          || responseSettings?.settings_version
          || normalized?.settings_version
          || null,
      };
      const previous = latest.current;
      const merge = initialized.current ? reconcileSettingsDraft(previous.serverSettings, previous.draftSettings, resolved, nextMeta) : { draft: deepClone(resolved), adjusted: [] };
      nextMeta.policyAdjusted = merge.adjusted.length > 0;
      initialized.current = true;
      setServerSettings(resolved);
      setDraftSettings(merge.draft);
      const dirtyAfterLoad = [...computeDirtySections(merge.draft, resolved)];
      setDirtySections(computeDirtySections(merge.draft, resolved));
      // Release 2.2.16 (owner brief 3): only EDITED sections are checked here. With none edited, the empty list meant
      // "every section", so a stored value the page's own pattern disliked raised "Some settings were rejected" on
      // every open of Settings, though nothing was rejected and nothing had changed. Saving still checks what it saves.
      setErrors(dirtyAfterLoad.length > 0 ? collectLocalValidationErrors(merge.draft, dirtyAfterLoad) : []);
      setMeta(nextMeta);
      setLastSavedAt(nextMeta.updatedAt || null);

      const metadataMap = metadataResult.status === "fulfilled"
        ? buildMetadataLabelMap(metadataResult.value?.data?.metadata)
        : new Map();

      const options = joinedResult.status === "fulfilled"
        ? buildVerseOptions(joinedResult.value || [], metadataMap)
        : [];

      setVerseOptions(options);
    } catch (error) {
      if (!owns()) return;
      if (quiet) setMeta(previous => ({ ...previous, policyRefresh: 'failed' }));
      else setLoadError(error?.response?.data?.message || "Failed to load settings.");
    } finally {
      if (owns()) setLoading(false);
    }
  }, [user]);
  loader.current = loadSettings;

  useEffect(() => {
    let timer;
    const invalidateRead = () => { loadSequence.current++; };
    const invalidateSave = () => { saveSequence.current++; savingRef.current = false; };
    const subscribeChanges = () => parentLinkChanges.subscribe(user?.id, () => {
      invalidateRead(); // reject an older read immediately, before coalescing
      latest.current = { ...latest.current, meta: { ...latest.current.meta, policyRefresh: 'pending' } };
      setMeta(previous => ({ ...previous, policyRefresh: 'pending' }));
      if (savingRef.current) { queuedRefresh.current = true; return; }
      clearTimeout(timer); timer = setTimeout(() => { void loader.current(); }, 300);
    });
    let unchange = subscribeChanges();
    const unreset = boundary.onReset(() => {
      invalidateRead(); clearTimeout(timer); queuedRefresh.current = false;
      invalidateSave(); setSaving(false);
      unchange(); unchange = subscribeChanges();
      initialized.current = false;
      setServerSettings(withActiveTheme(buildDefaultSettings())); setDraftSettings(withActiveTheme(buildDefaultSettings()));
      setDirtySections(new Set()); setErrors([]); setMeta(DEFAULT_META); setLoading(true);
      if (String(boundary.account()) === String(latest.current.user?.id)) void loader.current();
    });
    return () => { clearTimeout(timer); unchange(); unreset(); invalidateRead(); invalidateSave(); };
  }, [user?.id]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const setFieldValue = useCallback((sectionKey, fieldKey, nextValue) => {
    const field = getFieldDefinition(sectionKey, fieldKey);
    if (!field || loading || saving) return;

    const keyPath = `${sectionKey}.${fieldKey}`;
    const normalizedValue = sanitizeFieldValue(field, nextValue);
    if (!settingRestriction(meta, keyPath).permits(normalizedValue)) return;
    const message = validateFieldValue(field, normalizedValue);

    setErrors((prev) => {
      const next = prev.filter((entry) => entry.keyPath !== keyPath);
      if (!message) return next;
      return [...next, { source: "local", section: sectionKey, keyPath, message }];
    });

    setDraftSettings((prev) => {
      const nextDraft = {
        ...(prev || {}),
        [sectionKey]: {
          ...(prev?.[sectionKey] || {}),
          [fieldKey]: normalizedValue,
        },
      };

      setDirtySections(computeDirtySections(nextDraft, serverSettings));
      return nextDraft;
    });
  }, [serverSettings, meta, loading, saving]);

  /**
   * Write a verse setting's BOTH coordinates from one control.
   *
   * `keyField` holds versetype keys (what governs a predefined verse);
   * `idField` holds verse ids (what governs a self-verse). Writing only one of
   * them is what made Default/Pinned/Favourite Verse inert for every
   * self-verse, and what let the archetype chip stand in for 36 siblings.
   */
  const setVerseSelection = useCallback((sectionKey, keyField, tokens) => {
    if (loading || saving || latest.current.meta?.policyRefresh) return;
    const field = getFieldDefinition(sectionKey, keyField);
    const idField = field?.idCompanion;
    if (!field || !idField) return;

    const isSingle = field.type !== "array";
    const tokenList = Array.isArray(tokens) ? tokens : (tokens ? [tokens] : []);
    const { keys, ids } = decomposeVerseTokens(tokenList, verseOptions);

    const nextKey = isSingle ? (keys[0] ?? null) : keys;
    const nextId = isSingle ? (ids[0] ?? null) : ids;

    setErrors((prev) => prev.filter(
      (entry) => entry.keyPath !== `${sectionKey}.${keyField}` && entry.keyPath !== `${sectionKey}.${idField}`,
    ));

    setDraftSettings((prev) => {
      const nextDraft = {
        ...(prev || {}),
        [sectionKey]: {
          ...(prev?.[sectionKey] || {}),
          [keyField]: nextKey,
          [idField]: nextId,
        },
      };
      setDirtySections(computeDirtySections(nextDraft, serverSettings));
      return nextDraft;
    });
  }, [serverSettings, verseOptions, loading, saving]);

  const discardChanges = useCallback(() => {
    setDraftSettings(deepClone(serverSettings));
    setDirtySections(new Set());
    setErrors([]);
  }, [serverSettings]);

  // Appearance applies as you pick it, not on save. A theme is judged by
  // looking at it, so making someone commit before they can see it is the wrong
  // trade — and it is instantly reversible either way.
  //
  // Watching the draft value (rather than patching the change/discard/load call
  // sites) means all three routes are covered by construction: picking a theme
  // previews it, discarding restores the saved one, and a reload applies
  // whatever the server returned.
  const draftTheme = draftSettings?.appearance?.theme;
  useEffect(() => {
    if (draftTheme === undefined || draftTheme === null) return;
    applyThemeChoice(draftTheme);
  }, [draftTheme]);

  // `quiet`: Verse Settings confirms once for a save that spans both settings documents (2.2.19 item 19).
  const saveChanges = useCallback(async ({ quiet = false } = {}) => {
    if (latest.current.meta?.policyRefresh) { toast.error('Refresh account controls before saving. Your edits are kept.'); return false; }
    if (savingRef.current || saving || loading) return false;
    if (!draftSettings || dirtySections.size === 0) {
      return true;
    }

    const dirtyList = [...dirtySections];
    const localValidationErrors = collectLocalValidationErrors(draftSettings, dirtyList);
    if (localValidationErrors.length > 0) {
      setErrors((prev) => {
        const serverOnly = prev.filter((entry) => entry.source === "server");
        return dedupeErrors([...serverOnly, ...localValidationErrors]);
      });
      toast.error("Fix highlighted settings before saving.");
      return false;
    }

    const generation = boundary.capture(), account = user?.id, save = ++saveSequence.current;
    const owns = () => save === saveSequence.current && boundary.current(generation) && String(boundary.account()) === String(account);
    loadSequence.current++;
    savingRef.current = true; setSaving(true);
    setErrors((prev) => prev.filter((entry) => entry.source === "local"));

    let nextServer = deepClone(serverSettings);
    let nextDraft = deepClone(draftSettings);
    let nextMeta = { ...meta };
    const apiErrors = [];

    try {
      for (const sectionKey of dirtyList) {
        if (!owns()) return false;
        if (queuedRefresh.current) break; // recheck changed policy before sending another section
        const sectionPatch = buildSectionPatch(sectionKey, draftSettings, nextServer);
        if (Object.keys(sectionPatch).length === 0) continue;

        try {
          const response = await sendSectionPatch(sectionKey, sectionPatch);
          if (!owns()) return false;
          const responseSettings = response?.data?.settings || nextServer;
          nextServer = normalizeSettings(responseSettings, user);

          nextMeta = {
            ...settingsPolicyMeta(response?.data?.meta, nextMeta),
            source: response?.data?.meta?.source || nextMeta.source,
            updatedAt: response?.data?.meta?.updatedAt || nextMeta.updatedAt,
            version: response?.data?.meta?.version || nextServer?.settings_version || nextMeta.version,
          };
        } catch (error) {
          if (!owns()) return false;
          if (settingsChanged(error)) {
            queuedRefresh.current = true;
            toast.error('Settings changed. Your edits are kept; review them before saving again.');
            break;
          }
          const refusal = settingRefusal(error, { [sectionKey]: sectionPatch });
          if (refusal) {
            nextDraft = restoreSettingValue(nextDraft, nextServer, refusal.keyPath);
            nextMeta = rememberSettingRefusal(nextMeta, refusal);
            apiErrors.push(refusal);
          } else {
            apiErrors.push(...parseApiErrors(error, sectionKey));
          }
        }
      }

      if (!owns()) return false;

      setServerSettings(nextServer);
      setMeta({ ...nextMeta, ...(queuedRefresh.current ? { policyRefresh: 'pending' } : {}) });
      if (nextMeta.updatedAt) {
        setLastSavedAt(nextMeta.updatedAt);
      }

      setDraftSettings(nextDraft);
      setDirtySections(computeDirtySections(nextDraft, nextServer));
      latest.current = { ...latest.current, serverSettings: nextServer, draftSettings: nextDraft };

      if (queuedRefresh.current) return false;

      if (apiErrors.length > 0) {
        setErrors((prev) => {
          const local = prev.filter((entry) => entry.source === "local");
          return dedupeErrors([...local, ...apiErrors]);
        });
        const genericServerError = apiErrors.find((entry) => entry.code || (!entry?.keyPath && entry?.message));
        toast.error(genericServerError?.message || "Some settings were rejected.");
        return false;
      }

      setErrors([]);
      if (!quiet) toast.success("Saved");
      return true;
    } finally {
      if (save === saveSequence.current) savingRef.current = false;
      if (owns()) {
        setSaving(false);
        if (queuedRefresh.current) { queuedRefresh.current = false; void loader.current(); }
      }
    }
  }, [dirtySections, draftSettings, meta, serverSettings, user, saving, loading]);

  const hasDirty = useMemo(() => dirtySections.size > 0, [dirtySections]);

  return {
    loading,
    saving,
    loadError,
    errors,
    meta,
    lastSavedAt,
    serverSettings,
    draftSettings,
    dirtySections,
    hasDirty,
    verseOptions,
    setFieldValue,
    setVerseSelection,
    discardChanges,
    saveChanges,
    reload: loadSettings,
  };
}
