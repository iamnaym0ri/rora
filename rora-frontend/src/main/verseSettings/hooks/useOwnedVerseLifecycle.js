import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";
import { nativeSessionBoundary as boundary } from "../../../platform/sessionBoundary.js";
import { createLazyResource } from "../lib/lazyResource.js";
import useLazyResource from "./useLazyResource.js";

// Translation Layer V2 / A4 — the owner-facing half of the Verse lifecycle
// authority. Two lists, one distinction:
//
//   active   → `/verses/mine?scope=owned`, the same read the Verses hub uses.
//              These are what "Archive" can act on.
//   archived → `/verses/archived`, the new owner-scoped read. These are what
//              "Restore" can act on.
//
// A DISCARDED Verse appears in neither, by design: the server never lists it and
// the word is never shown here. A failed generation and a rerolled Verse are the
// platform's litter, not something the owner chose to put away.
//
// Only self-made Verses have an owner: a predefined Verse (Aesthetic) is never in either list.
//
// Release 2.2.19 (owner item 19): the lists load when a section that needs them opens (Your Verses, Rora Support
// Access, or Join Manager to hide Leave on a Verse you own), not with the page, and a reload keeps them on screen.

function normalizeOwnedRow(row) {
  const verseId = Number(row?.verse_id ?? row?.verseId);
  if (!Number.isFinite(verseId) || verseId <= 0) return null;
  return {
    verseId,
    slug: String(row?.slug || "").trim(),
    name: String(row?.name || row?.slug || "").trim() || `Verse ${verseId}`,
    templateKey: row?.template_key || row?.templateKey || null,
    recipeKey: row?.recipe_key || row?.recipeKey || null,
    visibility: row?.visibility || null,
    status: row?.status || "active",
    authorDescription: String(row?.author_description || row?.authorDescription || "").trim(),
  };
}

function normalizeList(rows) {
  return (Array.isArray(rows) ? rows : []).map(normalizeOwnedRow).filter(Boolean);
}

async function loadOwnedLists() {
  const [ownedRes, archivedRes] = await Promise.all([
    axios.get("/verses/mine", { params: { scope: "owned" } }),
    axios.get("/verses/archived"),
  ]);
  return {
    owned: normalizeList(ownedRes?.data?.owned),
    archived: normalizeList(archivedRes?.data?.verses),
  };
}

const EMPTY = [];

export default function useOwnedVerseLifecycle(enabled = true) {
  const [resource] = useState(() => createLazyResource(loadOwnedLists, {
    errorMessage: (err) => err?.response?.data?.error || "Failed to load your Verses.",
  }));
  const state = useLazyResource(resource, enabled);
  const [busyVerseId, setBusyVerseId] = useState(null);

  useEffect(() => boundary.onReset(() => { resource.reset(); setBusyVerseId(null); }), [resource]);

  // Both mutations reload both lists rather than moving a row locally: the
  // authority is the server's, and a transition it refused must not leave the
  // page showing a state that never happened.
  const runTransition = useCallback(async (verseId, path) => {
    const id = Number(verseId);
    if (!Number.isFinite(id) || id <= 0) return false;
    setBusyVerseId(id);
    try {
      await axios.post(`/verses/${id}/${path}`);
      await resource.reload();
      return true;
    } finally {
      setBusyVerseId(null);
    }
  }, [resource]);

  const archiveVerse = useCallback((verseId) => runTransition(verseId, "archive"), [runTransition]);
  const restoreVerse = useCallback((verseId) => runTransition(verseId, "restore"), [runTransition]);
  const updateAuthorDescription = useCallback(async (verseId, authorDescription) => {
    const id = Number(verseId);
    if (!Number.isFinite(id) || id <= 0) return false;
    setBusyVerseId(id);
    try {
      await axios.patch(`/verses/${id}/admin/config`, {
        builder_config: { authorDescription: String(authorDescription || "").trim() },
      });
      await resource.reload();
      return true;
    } finally {
      setBusyVerseId(null);
    }
  }, [resource]);

  const reload = useCallback(() => resource.reload(), [resource]);

  return {
    state,
    loading: state.status === "loading" || state.status === "idle",
    // A first load that failed; a failed refresh of lists already shown is `refreshError` instead.
    error: state.status === "error" ? state.error : "",
    refreshError: state.status === "ready" ? state.error : "",
    ownedRows: state.data?.owned || EMPTY,
    archivedRows: state.data?.archived || EMPTY,
    busyVerseId,
    archiveVerse,
    restoreVerse,
    updateAuthorDescription,
    reload,
  };
}
