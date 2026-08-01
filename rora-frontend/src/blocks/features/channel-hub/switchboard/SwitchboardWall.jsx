// Channel Hub Switchboard — living node wall (Phase 4A-R3A).
//
// "THE FLOOR": room-grouped channel nodes that communicate simultaneous life
// without becoming a Discord permanent channel rail or a dashboard of unrelated
// cards. One aggregate wall envelope in, one selection intent out.
//
// Keyboard: roving tabindex across all readable nodes (Arrow up/down, Home/End,
// Enter/Space). Selection emits a typed OPEN_CHANNEL intent only; R3A updates
// harness-local selected-node visualization but writes no URL/resume/read
// marker and calls no API.

import { useCallback, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import SwitchboardRoomGroup from "./SwitchboardRoomGroup.jsx";
import SwitchboardControl from "./SwitchboardControl.jsx";
import { MonoTag } from "./switchboardBits.jsx";
import { channelIsReadable } from "./switchboardViewModel.js";

export default function SwitchboardWall({
  wall,
  verseId,
  selectedChannelId = null,
  createControl = null,
  nowMs = null,
  onSelectChannel,
  onMarkChannelRead,
  onIntent,
  onOpenCommand,
  hasNextPage = false,
}) {
  const rooms = useMemo(() => (Array.isArray(wall?.rooms) ? wall.rooms : []), [wall]);
  const nodeRefs = useRef(new Map());
  const [collapsed, setCollapsed] = useState(() => new Set());

  // Flat, ordered list of focusable (readable, in an expanded room) channel IDs.
  const orderedIds = useMemo(() => {
    const ids = [];
    for (const room of rooms) {
      if (collapsed.has(room.id)) continue;
      for (const ch of room.channels || []) {
        if (channelIsReadable(ch)) ids.push(ch.id);
      }
    }
    return ids;
  }, [rooms, collapsed]);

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

  const onKeyNav = useCallback(
    (e, channelId) => {
      const idx = orderedIds.indexOf(channelId);
      if (idx === -1) return;
      let next = null;
      if (e.key === "ArrowDown") next = orderedIds[Math.min(idx + 1, orderedIds.length - 1)];
      else if (e.key === "ArrowUp") next = orderedIds[Math.max(idx - 1, 0)];
      else if (e.key === "Home") next = orderedIds[0];
      else if (e.key === "End") next = orderedIds[orderedIds.length - 1];
      if (next != null) {
        e.preventDefault();
        focusId(next);
      }
    },
    [orderedIds, focusId],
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

  return (
    <nav className="sbw-wall" aria-label="The Floor — channels">
      <div className="sbw-wall-head">
        <span className="sbw-wall-title">The Floor</span>
        {createControl && (
          <SwitchboardControl
            control={createControl}
            onIntent={(intent) => {
              if (typeof onOpenCommand === "function") onOpenCommand();
              if (typeof onIntent === "function") onIntent(intent);
            }}
            icon={Plus}
            label="Channel"
            variant="chip"
            className="sbw-wall-create"
            ariaLabel="Create a channel"
          />
        )}
      </div>

      <div className="sbw-wall-scroll">
        {orderedIds.length === 0 && rooms.every((r) => (r.channels || []).every((c) => !channelIsReadable(c))) ? (
          <p className="sbw-wall-empty">No channels to show here yet.</p>
        ) : (
          rooms.map((room) => (
            <SwitchboardRoomGroup
              key={room.id}
              room={room}
              collapsed={collapsed.has(room.id)}
              onToggle={toggleRoom}
              selectedChannelId={selectedChannelId}
              verseId={verseId}
              nowMs={nowMs}
              registerNode={registerNode}
              getTabIndex={getTabIndex}
              onSelect={onSelect}
              onMarkRead={onMarkChannelRead}
              onKeyNav={onKeyNav}
            />
          ))
        )}

        {hasNextPage && (
          <p className="sbw-wall-more">
            <MonoTag tone="mute">more channels below · paged</MonoTag>
          </p>
        )}
      </div>
    </nav>
  );
}
