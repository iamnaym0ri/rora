// Channel Hub — the ONE wall / selection model (alternative layouts).
//
// Every navigator in every layout reads this hook: the canonical Switchboard
// wall, Stage rail's compact rail + summoned drawer, and Community map's room
// terraces, map column, room-map dialog and channel strip.
//
// It owns exactly what a navigator must not re-invent: which channels are
// readable, their order, roving focus custody, per-room collapse, the selection
// intent, and whether another wall page exists. It owns NO transport, NO
// pagination request and NO authority — `hasNextPage` is read from the envelope
// the runtime already fetched, and selection is emitted as a typed intent.
//
// Because there is one model, a layout switch can not produce a second wall
// state, and no navigator can disagree with another about what is readable.

import { useCallback, useMemo, useRef, useState } from "react";

import { channelIsReadable } from "../switchboard/switchboardViewModel.js";

// Which arrow keys move the roving focus. `vertical` is the canonical wall
// (Up/Down only — unchanged); `both` is used by the layouts whose navigator is a
// horizontal strip or a card grid, where Left/Right is the expected gesture.
const ARROW_SETS = Object.freeze({
  vertical: { next: ["ArrowDown"], prev: ["ArrowUp"] },
  both: { next: ["ArrowDown", "ArrowRight"], prev: ["ArrowUp", "ArrowLeft"] },
});

/**
 * A purely local, presentational narrowing of an ALREADY-LOADED wall page. It
 * issues no request, changes no authority and cannot reveal a channel the
 * envelope did not already contain — a locked placeholder stays a locked
 * placeholder. It exists so a dense rail stays navigable; when the text is
 * empty the model is byte-identical to the unfiltered one.
 */
function matchesFilter(channel, needle) {
  if (!needle) return true;
  if (!channelIsReadable(channel)) return false;
  const haystack = `${channel.name || ""} ${channel.topic || ""}`.toLowerCase();
  return haystack.includes(needle);
}

export function useChannelWallModel({
  wall,
  selectedChannelId = null,
  onSelectChannel = null,
  arrows = "vertical",
  filterText = "",
  /**
   * Restrict the ROVING ORDER to these room ids. A layout whose active
   * navigator shows one room at a time (Community map's map column, its
   * room-map dialog, its channel strip) must not let Arrow keys walk to a node
   * it is not currently rendering — the focus would land nowhere and the
   * navigator would lose its only tab stop. `null` means "every room", which is
   * what the canonical wall and Stage rail's full rail use.
   */
  scopeRoomIds = null,
}) {
  const allRooms = useMemo(() => (Array.isArray(wall?.rooms) ? wall.rooms : []), [wall]);
  const needle = typeof filterText === "string" ? filterText.trim().toLowerCase() : "";
  const rooms = useMemo(() => {
    if (!needle) return allRooms;
    return allRooms
      .map((room) => ({ ...room, channels: (room.channels || []).filter((ch) => matchesFilter(ch, needle)) }))
      .filter((room) => room.channels.length > 0);
  }, [allRooms, needle]);
  const nodeRefs = useRef(new Map());
  const [collapsed, setCollapsed] = useState(() => new Set());

  // Flat, ordered list of focusable (readable, in an expanded, in-scope room)
  // channel IDs.
  const scopeKey = Array.isArray(scopeRoomIds) ? scopeRoomIds.join("|") : null;
  const orderedIds = useMemo(() => {
    const scope = scopeKey == null ? null : new Set(scopeKey === "" ? [] : scopeKey.split("|"));
    const ids = [];
    for (const room of rooms) {
      if (collapsed.has(room.id)) continue;
      if (scope && !scope.has(String(room.id))) continue;
      for (const ch of room.channels || []) {
        if (channelIsReadable(ch)) ids.push(ch.id);
      }
    }
    return ids;
  }, [rooms, collapsed, scopeKey]);

  const [rovingId, setRovingId] = useState(null);
  const effectiveRoving = useMemo(() => {
    if (rovingId != null && orderedIds.includes(rovingId)) return rovingId;
    if (selectedChannelId != null && orderedIds.includes(selectedChannelId)) return selectedChannelId;
    return orderedIds[0] ?? null;
  }, [rovingId, orderedIds, selectedChannelId]);

  const registerNode = useCallback((id, el) => {
    if (el) nodeRefs.current.set(id, el);
    else nodeRefs.current.delete(id);
  }, []);

  const getTabIndex = useCallback((id) => (id === effectiveRoving ? 0 : -1), [effectiveRoving]);

  const focusId = useCallback((id) => {
    setRovingId(id);
    const el = nodeRefs.current.get(id);
    if (el) el.focus();
  }, []);

  const keys = ARROW_SETS[arrows] || ARROW_SETS.vertical;
  const onKeyNav = useCallback(
    (e, channelId) => {
      const idx = orderedIds.indexOf(channelId);
      if (idx === -1) return;
      let next = null;
      if (keys.next.includes(e.key)) next = orderedIds[Math.min(idx + 1, orderedIds.length - 1)];
      else if (keys.prev.includes(e.key)) next = orderedIds[Math.max(idx - 1, 0)];
      else if (e.key === "Home") next = orderedIds[0];
      else if (e.key === "End") next = orderedIds[orderedIds.length - 1];
      if (next != null) {
        e.preventDefault();
        focusId(next);
      }
    },
    [orderedIds, focusId, keys],
  );

  const onSelect = useCallback(
    (intent, channelId) => {
      setRovingId(channelId);
      if (typeof onSelectChannel === "function") onSelectChannel(intent, channelId);
    },
    [onSelectChannel],
  );

  const toggleRoom = useCallback((roomId) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(roomId)) next.delete(roomId);
      else next.add(roomId);
      return next;
    });
  }, []);

  const isEmpty = orderedIds.length === 0
    && rooms.every((room) => (room.channels || []).every((ch) => !channelIsReadable(ch)));

  return {
    rooms,
    allRooms,
    filtered: !!needle,
    orderedIds,
    collapsed,
    toggleRoom,
    registerNode,
    getTabIndex,
    onKeyNav,
    onSelect,
    isEmpty,
    hasNextPage: !!wall?.nextCursor,
  };
}

export default useChannelWallModel;
