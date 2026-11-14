import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";
import { nativeSessionBoundary as boundary } from "../../../platform/sessionBoundary.js";
import { normalizeVerseKey } from "../lib/validateVerseKey.js";
import { createLazyResource } from "../lib/lazyResource.js";
import { sortVerseHubRows } from "../../utils/verseHubOrder.js";
import { normalizeVerseInstanceRef } from "../../utils/verseInstanceRef.js";
import useLazyResource from "./useLazyResource.js";

// PHASE 3 — instance-native settings isolation. Two self-verses share the
// `aesthetic_club` template key, so default/pin/favourite for a self-verse must
// resolve from the verseId lists, never the shared key. Predefined verses (one
// verse per key) keep legacy key matching.
function toNumericIdSet(values) {
  return new Set(
    (Array.isArray(values) ? values : [])
      .map((v) => Number(v))
      .filter((n) => Number.isFinite(n) && n > 0)
  );
}

// A self-verse row is keyed by its verseId so the priority sort cannot
// re-collapse two same-template self-verses through the shared key.
function instanceKeyOf(row) {
  return row?.verseId ? `self:${row.verseId}` : row?.verseKey;
}

function resolveInstanceFlags(row, ctx) {
  const isSelf = row.isPredefined !== true && Number.isFinite(row.verseId) && row.verseId > 0;
  const backendDefault = row.backendIsDefault === true;
  const backendPinned = row.backendIsPinned === true;
  const backendFavourite = row.backendIsFavourite === true;
  return {
    isDefault: typeof row.projectedIsDefault === 'boolean' ? row.projectedIsDefault : backendDefault || (isSelf
      ? (ctx.defaultVerseId != null && row.verseId === ctx.defaultVerseId)
      : row.verseKey === ctx.defaultVerse),
    isPinned: backendPinned || (isSelf
      ? ctx.pinnedIdSet.has(row.verseId)
      : ctx.pinnedKeySet.has(row.verseKey)),
    isFavourite: typeof row.projectedIsFavourite === 'boolean' ? row.projectedIsFavourite : backendFavourite || (isSelf
      ? ctx.favouriteIdSet.has(row.verseId)
      : ctx.favouriteKeySet.has(row.verseKey)),
  };
}

function titleCaseVerse(value) {
  const key = normalizeVerseKey(value);
  if (!key) return "Verse";
  return key
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

// Release 2.2.19 (owner item 19): the Join Manager listed "Name — template_key", and a self-made Verse's name was
// its archetype's (every `aesthetic_club` Verse read "Aesthetic Club"), because the metadata label, which is keyed by
// versetype, won over the row's own name. A self-made Verse is named by its row; a predefined one keeps its
// registry name (the same rule as Main Settings' Verse pickers, useMainSettings.buildVerseOptions).
export function joinedVerseLabel(row, key, metadataMap) {
  const own = String(row?.name || row?.title || "").trim();
  const registry = String(metadataMap.get(key) || "").trim();
  const predefined = row?.isPredefined === true || row?.is_predefined === true;
  return (predefined ? registry || own : own || registry) || titleCaseVerse(key);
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
  const defaultVerseIdRaw = Number(payload?.defaultVerseId);
  const ctx = {
    defaultVerse,
    defaultVerseId: Number.isFinite(defaultVerseIdRaw) && defaultVerseIdRaw > 0 ? defaultVerseIdRaw : null,
    pinnedKeySet: pinnedSet,
    favouriteKeySet: favouritesSet,
    pinnedIdSet: toNumericIdSet(payload?.pinnedVerseIds),
    favouriteIdSet: toNumericIdSet(payload?.favouriteVerseIds),
  };

  return sortVerseHubRows((Array.isArray(payload?.joined) ? payload.joined : [])
    .map((row) => {
      const ref = normalizeVerseInstanceRef(row, { source: "joined_list" });
      const key = normalizeVerseKey(row?.verseKey || row?.verseType || row?.versetype || row?.verse_key);
      if (!key) return null;
      const base = {
        verseKey: key,
        verseId: Number(row?.verseId || row?.verse_id) || null,
        subaccountId: Number(row?.subaccountId || row?.subaccount_id) || null,
        slug: String(row?.slug || ref.slug || "").trim(),
        isPredefined: row?.isPredefined === true || row?.is_predefined === true,
        defaultSurface: row?.defaultSurface || row?.default_surface || null,
        recipeKey: row?.recipeKey || ref.recipeKey || null,
        route: ref.route?.safe ? ref.route : null,
        label: joinedVerseLabel(row, key, metadataMap),
        name: row?.name || row?.title || row?.slug || '',
        favouritedAt: row?.favouritedAt ?? null,
        projectedIsDefault: row?.isDefault,
        projectedIsFavourite: row?.isFavourite,
        joinedAt: row?.joinedAt || row?.created_at || row?.createdAt || null,
        backendIsDefault: row?.isDefault === true || row?.is_default === true,
        backendIsPinned: row?.isPinned === true || row?.is_pinned === true,
        backendIsFavourite: row?.isFavourite === true || row?.isFavorite === true,
      };
      return { ...base, ...resolveInstanceFlags(base, ctx) };
    })
    .filter(Boolean), {
    defaultVerse,
    pinnedVerses: pinned,
    favouriteVerses: favourites,
    keyOf: instanceKeyOf,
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
  const defaultVerseIdRaw = Number(settings?.defaultVerseId);
  const ctx = {
    defaultVerse,
    defaultVerseId: Number.isFinite(defaultVerseIdRaw) && defaultVerseIdRaw > 0 ? defaultVerseIdRaw : null,
    pinnedKeySet: pinnedSet,
    favouriteKeySet: favouritesSet,
    pinnedIdSet: toNumericIdSet(settings?.quickSwitchPinnedVerseIds || settings?.pinnedVerseIds),
    favouriteIdSet: toNumericIdSet(settings?.favouriteVerseIds || settings?.favoriteVerseIds),
  };

  return sortVerseHubRows((Array.isArray(payload?.joined) ? payload.joined : [])
    .map((row) => {
      const ref = normalizeVerseInstanceRef(row, { source: "joined_list" });
      const key = normalizeVerseKey(row?.verseType || row?.versetype || row?.verseKey || row?.verse_key);
      if (!key) return null;
      const base = {
        verseKey: key,
        verseId: Number(row?.verseId || row?.verse_id) || null,
        subaccountId: Number(row?.subaccountId || row?.subaccount_id) || null,
        slug: String(row?.slug || ref.slug || "").trim(),
        isPredefined: row?.isPredefined === true || row?.is_predefined === true,
        defaultSurface: row?.defaultSurface || row?.default_surface || null,
        recipeKey: row?.recipeKey || ref.recipeKey || null,
        route: ref.route?.safe ? ref.route : null,
        label: joinedVerseLabel(row, key, metadataMap),
        name: row?.name || row?.title || row?.slug || '',
        favouritedAt: row?.favouritedAt ?? null,
        projectedIsDefault: row?.isDefault,
        projectedIsFavourite: row?.isFavourite,
        joinedAt: row?.joinedAt || row?.created_at || row?.createdAt || null,
        backendIsDefault: row?.isDefault === true || row?.is_default === true,
        backendIsPinned: row?.isPinned === true || row?.is_pinned === true,
        backendIsFavourite: row?.isFavourite === true || row?.isFavorite === true,
      };
      return { ...base, ...resolveInstanceFlags(base, ctx) };
    })
    .filter(Boolean), {
    defaultVerse,
    pinnedVerses: pinned,
    favouriteVerses: favourites,
    keyOf: instanceKeyOf,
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

async function loadJoinedRows() {
  const metadataMap = await fetchMetadataMap();
  try {
    const res = await axios.get("/rora/main/verses/joined-list");
    return normalizeFromJoinedList(res.data || {}, metadataMap);
  } catch (joinedListError) {
    const status = Number(joinedListError?.response?.status || 0);
    if (status !== 404 && status !== 405) throw joinedListError;
  }

  const hubRes = await axios.get("/rora/main/verses/hub");
  return normalizeFromHub(hubRes.data || {}, metadataMap);
}

const EMPTY = [];

// Release 2.2.19 (owner item 19): loads when Join Manager opens, not with the page.
export default function useJoinedVerseList(enabled = true) {
  const [resource] = useState(() => createLazyResource(loadJoinedRows, {
    errorMessage: (err) => err?.response?.data?.message || "Failed to load joined verses.",
  }));
  const state = useLazyResource(resource, enabled);
  const [leavingKey, setLeavingKey] = useState("");

  useEffect(() => boundary.onReset(() => { resource.reset(); setLeavingKey(""); }), [resource]);

  const reload = useCallback(() => resource.reload(), [resource]);

  const leaveVerse = useCallback(async (verseRef, reason = "") => {
    const row = verseRef && typeof verseRef === "object" && !Array.isArray(verseRef) ? verseRef : null;
    const key = normalizeVerseKey(row?.verseKey || row?.verseType || verseRef);
    if (!key) return false;

    // Key the busy state on the INSTANCE. Keying it on the versetype put all 37
    // of a user's `aesthetic_club` rows into the leaving state at once, because
    // every self-verse of an archetype shares one key. The request below was
    // already instance-correct; only the spinner lied.
    const busyKey = Number(row?.verseId || row?.verse_id) > 0
      ? `id:${Number(row?.verseId || row?.verse_id)}`
      : key;
    setLeavingKey(busyKey);
    try {
      await axios.post("/rora/main/verses/leave", {
        verseKey: key,
        verseId: Number(row?.verseId || row?.verse_id) || undefined,
        reason: String(reason || "").trim() || undefined,
      });
      await resource.reload();
      return true;
    } finally {
      setLeavingKey("");
    }
  }, [resource]);

  return {
    state,
    loading: state.status === "loading" || state.status === "idle",
    error: state.status === "error" ? state.error : "",
    joinedRows: state.data || EMPTY,
    // Wanted only once loaded: a Verse you archived leaves this list, so Your Verses refreshes it after Archive or
    // Restore, but never starts it.
    loaded: state.status === "ready",
    leavingKey,
    leaveVerse,
    reload,
  };
}
