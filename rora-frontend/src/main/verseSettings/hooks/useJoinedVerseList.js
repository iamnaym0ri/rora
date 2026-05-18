import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";
import { normalizeVerseKey } from "../lib/validateVerseKey.js";
import { sortRowsByMainPriority } from "../../utils/versePriority.js";

function titleCaseVerse(value) {
  const key = normalizeVerseKey(value);
  if (!key) return "Verse";
  return key
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

function normalizeMetadata(raw) {
  const map = new Map();
  if (!raw || typeof raw !== "object") return map;
  for (const [key, row] of Object.entries(raw)) {
    const verseKey = normalizeVerseKey(row?.verseKey || row?.verseType || key);
    if (!verseKey) continue;
    const label = String(row?.displayName || row?.title || "").trim();
    if (label) map.set(verseKey, label);
  }
  return map;
}

function normalizeFromJoinedList(payload, metadataMap) {
  const defaultVerse = normalizeVerseKey(payload?.defaultVerse);
  const pinned = (Array.isArray(payload?.pinned) ? payload.pinned : [])
    .map((value) => normalizeVerseKey(value))
    .filter(Boolean);
  const pinnedSet = new Set(pinned);
  const favourites = (Array.isArray(payload?.favourites) ? payload.favourites : [])
    .map((value) => normalizeVerseKey(value))
    .filter(Boolean);
  const favouritesSet = new Set(favourites);

  return sortRowsByMainPriority((Array.isArray(payload?.joined) ? payload.joined : [])
    .map((row) => {
      const key = normalizeVerseKey(row?.verseKey || row?.verseType || row?.versetype || row?.verse_key);
      if (!key) return null;
      return {
        verseKey: key,
        verseId: Number(row?.verseId || row?.verse_id) || null,
        subaccountId: Number(row?.subaccountId || row?.subaccount_id) || null,
        slug: String(row?.slug || "").trim(),
        isPredefined: row?.isPredefined === true || row?.is_predefined === true,
        defaultSurface: row?.defaultSurface || row?.default_surface || null,
        label: String(metadataMap.get(key) || row?.title || "").trim() || titleCaseVerse(key),
        joinedAt: row?.joinedAt || row?.created_at || row?.createdAt || null,
        isDefault: key === defaultVerse,
        isPinned: pinnedSet.has(key),
        isFavourite: favouritesSet.has(key),
      };
    })
    .filter(Boolean), {
    defaultVerse,
    pinnedVerses: pinned,
    favouriteVerses: favourites,
    keyOf: (row) => row.verseKey,
    fallback: (left, right) => left.label.localeCompare(right.label),
  });
}

function normalizeFromHub(payload, metadataMap) {
  const settings = payload?.settingsContext || {};
  const defaultVerse = normalizeVerseKey(settings?.defaultVerse);
  const pinned = (Array.isArray(settings?.pinnedVerses) ? settings.pinnedVerses : [])
    .map((value) => normalizeVerseKey(value))
    .filter(Boolean);
  const pinnedSet = new Set(pinned);
  const favourites = [
    ...(Array.isArray(settings?.favouriteVerses) ? settings.favouriteVerses : []),
    ...(Array.isArray(settings?.favoriteVerses) ? settings.favoriteVerses : []),
  ]
    .map((value) => normalizeVerseKey(value))
    .filter(Boolean);
  const favouritesSet = new Set(favourites);

  return sortRowsByMainPriority((Array.isArray(payload?.joined) ? payload.joined : [])
    .map((row) => {
      const key = normalizeVerseKey(row?.verseType || row?.versetype || row?.verseKey || row?.verse_key);
      if (!key) return null;
      return {
        verseKey: key,
        verseId: Number(row?.verseId || row?.verse_id) || null,
        subaccountId: Number(row?.subaccountId || row?.subaccount_id) || null,
        slug: String(row?.slug || "").trim(),
        isPredefined: row?.isPredefined === true || row?.is_predefined === true,
        defaultSurface: row?.defaultSurface || row?.default_surface || null,
        label: String(row?.title || metadataMap.get(key) || "").trim() || titleCaseVerse(key),
        joinedAt: row?.joinedAt || row?.created_at || row?.createdAt || null,
        isDefault: row?.isDefault === true || row?.is_default === true || key === defaultVerse,
        isPinned: row?.isPinned === true || row?.is_pinned === true || pinnedSet.has(key),
        isFavourite: row?.isFavourite === true || row?.isFavorite === true || favouritesSet.has(key),
      };
    })
    .filter(Boolean), {
    defaultVerse,
    pinnedVerses: pinned,
    favouriteVerses: favourites,
    keyOf: (row) => row.verseKey,
    fallback: (left, right) => left.label.localeCompare(right.label),
  });
}

async function fetchMetadataMap() {
  try {
    const res = await axios.get("/rora/main/verses/metadata");
    return normalizeMetadata(res.data?.metadata);
  } catch {
    return new Map();
  }
}

export default function useJoinedVerseList() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joinedRows, setJoinedRows] = useState([]);
  const [leavingKey, setLeavingKey] = useState("");

  const loadJoined = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const metadataMap = await fetchMetadataMap();
      try {
        const res = await axios.get("/rora/main/verses/joined-list");
        setJoinedRows(normalizeFromJoinedList(res.data || {}, metadataMap));
        return;
      } catch (joinedListError) {
        const status = Number(joinedListError?.response?.status || 0);
        if (status !== 404 && status !== 405) throw joinedListError;
      }

      const hubRes = await axios.get("/rora/main/verses/hub");
      setJoinedRows(normalizeFromHub(hubRes.data || {}, metadataMap));
    } catch (loadErr) {
      setError(loadErr?.response?.data?.message || "Failed to load joined verses.");
      setJoinedRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJoined();
  }, [loadJoined]);

  const leaveVerse = useCallback(async (verseRef, reason = "") => {
    const row = verseRef && typeof verseRef === "object" && !Array.isArray(verseRef) ? verseRef : null;
    const key = normalizeVerseKey(row?.verseKey || row?.verseType || verseRef);
    if (!key) return false;

    setLeavingKey(key);
    try {
      await axios.post("/rora/main/verses/leave", {
        verseKey: key,
        verseId: Number(row?.verseId || row?.verse_id) || undefined,
        reason: String(reason || "").trim() || undefined,
      });
      await loadJoined();
      return true;
    } finally {
      setLeavingKey("");
    }
  }, [loadJoined]);

  return {
    loading,
    error,
    joinedRows,
    leavingKey,
    leaveVerse,
    reload: loadJoined,
  };
}
