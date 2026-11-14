import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";

// The platform-wide block and restrict list. Release 2.2.19 (owner item 19): moved from Verse Settings to Main
// Settings (a block applies across all of Rora), and it loads when its section is shown, not before.
// The lookup is exact: POST /rora/main/pullUser resolves one username (or id), so a miss says so (`notFound`).
export default function useBlockedUsers() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [blocks, setBlocks] = useState([]);
  // Restrictions live in the same table as blocks and come back from the same
  // read. They are listed separately because they are a different promise to
  // the user: a block is visible by its effects, a restriction never is.
  const [restricted, setRestricted] = useState([]);
  const [pendingUserId, setPendingUserId] = useState("");

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [candidate, setCandidate] = useState(null);
  const [notFound, setNotFound] = useState(false);

  const loadBlocks = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await axios.get("/rora/main/settings/blocks");
      setBlocks(Array.isArray(res.data?.blocks) ? res.data.blocks : []);
      setRestricted(Array.isArray(res.data?.restricted) ? res.data.restricted : []);
    } catch (error) {
      setLoadError(error?.response?.data?.message || "Failed to load block list.");
      setBlocks([]);
      setRestricted([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBlocks();
  }, [loadBlocks]);

  useEffect(() => {
    const nextQuery = String(query || "").trim();
    if (!nextQuery) {
      setSearching(false);
      setSearchError("");
      setCandidate(null);
      setNotFound(false);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      setNotFound(false);
      try {
        const res = await axios.post("/rora/main/pullUser", { identifier: nextQuery });
        if (cancelled) return;
        const user = res.data?.fUser || null;
        setCandidate(user ? {
          id: Number(user.id),
          username: String(user.username || "").trim(),
          name: String(user.name || "").trim(),
          pfp: user.pfp || null,
        } : null);
      } catch (error) {
        if (cancelled) return;
        const status = Number(error?.response?.status || 0);
        if (status === 404) {
          setCandidate(null);
          setSearchError("");
          setNotFound(true);
        } else {
          setCandidate(null);
          setSearchError(error?.response?.data?.message || "User search failed.");
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const addBlock = useCallback(async (targetUserId, kind = "block") => {
    const id = Number(targetUserId);
    if (!Number.isFinite(id) || id <= 0) return false;

    setPendingUserId(`${kind}:${id}`);
    try {
      await axios.post("/rora/main/settings/blocks", { targetUserId: id, kind });
      setQuery("");
      setCandidate(null);
      await loadBlocks();
      return true;
    } finally {
      setPendingUserId("");
    }
  }, [loadBlocks]);

  const removeBlock = useCallback(async (targetUserId, kind = null) => {
    const id = Number(targetUserId);
    if (!Number.isFinite(id) || id <= 0) return false;

    setPendingUserId(`unblock:${id}`);
    try {
      await axios.delete(`/rora/main/settings/blocks/${id}${kind ? `?kind=${kind}` : ""}`);
      await loadBlocks();
      return true;
    } finally {
      setPendingUserId("");
    }
  }, [loadBlocks]);

  return {
    loading,
    loadError,
    blocks,
    restricted,
    pendingUserId,
    query,
    setQuery,
    searching,
    searchError,
    notFound,
    candidate,
    addBlock,
    removeBlock,
    reload: loadBlocks,
  };
}
