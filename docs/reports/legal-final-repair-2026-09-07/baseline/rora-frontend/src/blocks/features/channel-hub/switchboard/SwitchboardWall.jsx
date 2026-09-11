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

import { Plus } from "lucide-react";
import SwitchboardRoomGroup from "./SwitchboardRoomGroup.jsx";
import SwitchboardControl from "./SwitchboardControl.jsx";
import { MonoTag } from "./switchboardBits.jsx";
import { useChannelWallModel } from "../presentation/useChannelWallModel.js";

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
  suggestedStructure = false,
}) {
  // The ONE wall/selection model, shared with every alternative layout's
  // navigator. Ordering, roving focus, collapse and the selection intent live
  // there so no presentation can hold a second copy of them.
  const {
    rooms,
    collapsed,
    toggleRoom,
    registerNode,
    getTabIndex,
    onKeyNav,
    onSelect,
    isEmpty,
  } = useChannelWallModel({ wall, selectedChannelId, onSelectChannel });

  return (
    <nav className="sbw-wall" aria-label="The Floor — channels">
      <div className="sbw-wall-head">
        <span className="sbw-wall-title">{suggestedStructure ? "Suggested Floor" : "The Floor"}</span>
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

      {suggestedStructure ? (
        <p className="sbw-wall-suggestion">Generated structure · rename or ignore</p>
      ) : null}

      <div className="sbw-wall-scroll">
        {isEmpty ? (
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
