import { useCallback, useMemo, useState } from "react";

const DEFAULT_FILTERS = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  blur: 0,
  hue: 0,
  grayscale: 0,
  sepia: 0,
};

function createDefaultEdit() {
  return {
    cropRect: { x: 0, y: 0, w: 1, h: 1 },
    rotation: 0,
    filters: { ...DEFAULT_FILTERS },
    overlays: [],
  };
}

export function createDefaultOverlay(seed = "") {
  return {
    id: `overlay-${Date.now()}-${Math.random().toString(16).slice(2)}-${seed}`,
    text: "",
    x: 0.5,
    y: 0.5,
    scale: 1,
    color: "#ffffff",
    weight: 700,
    align: "center",
  };
}

export default function useMediaEdits() {
  const [editsById, setEditsById] = useState({});

  const ensure = useCallback((assetId) => {
    if (!assetId) return;
    setEditsById((prev) => (
      prev[assetId]
        ? prev
        : { ...prev, [assetId]: createDefaultEdit() }
    ));
  }, []);

  const getEdit = useCallback((assetId) => {
    if (!assetId) return createDefaultEdit();
    return editsById[assetId] || createDefaultEdit();
  }, [editsById]);

  const setEdit = useCallback((assetId, updater) => {
    if (!assetId) return;
    setEditsById((prev) => {
      const current = prev[assetId] || createDefaultEdit();
      const next = typeof updater === "function"
        ? updater(current)
        : { ...current, ...(updater || {}) };
      return { ...prev, [assetId]: next };
    });
  }, []);

  const resetEdit = useCallback((assetId) => {
    if (!assetId) return;
    setEditsById((prev) => ({ ...prev, [assetId]: createDefaultEdit() }));
  }, []);

  const clearUnused = useCallback((validIds = []) => {
    const keep = new Set(Array.isArray(validIds) ? validIds : []);
    setEditsById((prev) => {
      const next = {};
      let changed = false;
      Object.entries(prev).forEach(([key, value]) => {
        if (keep.has(key)) {
          next[key] = value;
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  const copyToMany = useCallback((sourceAssetId, targetAssetIds = []) => {
    if (!sourceAssetId || !Array.isArray(targetAssetIds) || targetAssetIds.length === 0) return;
    setEditsById((prev) => {
      const source = prev[sourceAssetId];
      if (!source) return prev;
      const next = { ...prev };
      targetAssetIds.forEach((targetId) => {
        if (!targetId || targetId === sourceAssetId) return;
        next[targetId] = {
          ...source,
          cropRect: { ...(source.cropRect || { x: 0, y: 0, w: 1, h: 1 }) },
          filters: { ...(source.filters || DEFAULT_FILTERS) },
          overlays: Array.isArray(source.overlays)
            ? source.overlays.map((item) => ({ ...item, id: `overlay-copy-${targetId}-${Math.random().toString(16).slice(2)}` }))
            : [],
        };
      });
      return next;
    });
  }, []);

  const addOverlay = useCallback((assetId, partial = {}) => {
    const overlay = { ...createDefaultOverlay(assetId), ...(partial || {}) };
    setEdit(assetId, (current) => ({
      ...current,
      overlays: [...(Array.isArray(current.overlays) ? current.overlays : []), overlay],
    }));
    return overlay.id;
  }, [setEdit]);

  const updateOverlay = useCallback((assetId, overlayId, patch = {}) => {
    if (!assetId || !overlayId) return;
    setEdit(assetId, (current) => ({
      ...current,
      overlays: (Array.isArray(current.overlays) ? current.overlays : []).map((item) => (
        item.id === overlayId ? { ...item, ...(patch || {}) } : item
      )),
    }));
  }, [setEdit]);

  const removeOverlay = useCallback((assetId, overlayId) => {
    if (!assetId || !overlayId) return;
    setEdit(assetId, (current) => ({
      ...current,
      overlays: (Array.isArray(current.overlays) ? current.overlays : []).filter((item) => item.id !== overlayId),
    }));
  }, [setEdit]);

  const api = useMemo(() => ({
    editsById,
    ensure,
    getEdit,
    setEdit,
    resetEdit,
    clearUnused,
    copyToMany,
    addOverlay,
    updateOverlay,
    removeOverlay,
  }), [addOverlay, clearUnused, copyToMany, editsById, ensure, getEdit, removeOverlay, resetEdit, setEdit, updateOverlay]);

  return api;
}
