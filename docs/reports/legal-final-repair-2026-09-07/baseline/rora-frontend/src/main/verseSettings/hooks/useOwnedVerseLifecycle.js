import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";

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

export default function useOwnedVerseLifecycle() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ownedRows, setOwnedRows] = useState([]);
  const [archivedRows, setArchivedRows] = useState([]);
  const [busyVerseId, setBusyVerseId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ownedRes, archivedRes] = await Promise.all([
        axios.get("/verses/mine", { params: { scope: "owned" } }),
        axios.get("/verses/archived"),
      ]);
      setOwnedRows(normalizeList(ownedRes?.data?.owned));
      setArchivedRows(normalizeList(archivedRes?.data?.verses));
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load your Verses.");
      setOwnedRows([]);
      setArchivedRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // Both mutations reload both lists rather than moving a row locally: the
  // authority is the server's, and a transition it refused must not leave the
  // page showing a state that never happened.
  const runTransition = useCallback(async (verseId, path) => {
    const id = Number(verseId);
    if (!Number.isFinite(id) || id <= 0) return false;
    setBusyVerseId(id);
    try {
      await axios.post(`/verses/${id}/${path}`);
      await load();
      return true;
    } finally {
      setBusyVerseId(null);
    }
  }, [load]);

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
      await load();
      return true;
    } finally {
      setBusyVerseId(null);
    }
  }, [load]);

  return {
    loading,
    error,
    ownedRows,
    archivedRows,
    busyVerseId,
    archiveVerse,
    restoreVerse,
    updateAuthorDescription,
    reload: load,
  };
}
