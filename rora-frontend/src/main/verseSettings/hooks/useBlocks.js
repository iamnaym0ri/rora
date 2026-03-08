import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";

export default function useBlocks() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [blocks, setBlocks] = useState([]);
  const [pendingUserId, setPendingUserId] = useState("");

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [candidate, setCandidate] = useState(null);

  const loadBlocks = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await axios.get("/rora/main/settings/blocks");
      setBlocks(Array.isArray(res.data?.blocks) ? res.data.blocks : []);
    } catch (error) {
      setLoadError(error?.response?.data?.message || "Failed to load block list.");
      setBlocks([]);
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
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError("");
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

  const addBlock = useCallback(async (targetUserId) => {
    const id = Number(targetUserId);
    if (!Number.isFinite(id) || id <= 0) return false;

    setPendingUserId(`block:${id}`);
    try {
      await axios.post("/rora/main/settings/blocks", { targetUserId: id });
      setQuery("");
      setCandidate(null);
      await loadBlocks();
      return true;
    } finally {
      setPendingUserId("");
    }
  }, [loadBlocks]);

  const removeBlock = useCallback(async (targetUserId) => {
    const id = Number(targetUserId);
    if (!Number.isFinite(id) || id <= 0) return false;

    setPendingUserId(`unblock:${id}`);
    try {
      await axios.delete(`/rora/main/settings/blocks/${id}`);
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
    pendingUserId,
    query,
    setQuery,
    searching,
    searchError,
    candidate,
    addBlock,
    removeBlock,
    reload: loadBlocks,
  };
}
