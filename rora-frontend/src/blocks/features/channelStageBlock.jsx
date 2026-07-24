// PHASE 11UX — Channel Hub: channel stage. Reads the active room/channel
// from routeState (set by ENTER_CHAT_ROOM / SELECT_CHANNEL in verseNav)
// and overrides the manifest-baked props before forwarding to ChatBlock.
// This is what makes the stage re-render when the user switches channels:
// channel_id / channelKey / room_id flow from routeState → ChatBlock and
// trigger its useEffect deps to refetch.
import { useMemo } from "react";
import ChatBlock from "./chatBlock.jsx";
import ChannelResourceShelf from "./channelResourceShelf.jsx";
import { useVerse } from "../../verseContext.js";

export default function ChannelStageBlock(props) {
  const { routeState, recipeState, emitIntent, currentUserRole, verseManifest } = useVerse();
  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";

  const activeRoomId    = routeState?.activeRoomId    ?? null;
  const activeChannelId = routeState?.activeChannelId ?? null;
  const activeChannelKey = routeState?.activeChannelKey || null;
  const activeChannelSlug = routeState?.activeChannelSlug || null;
  const activeChatroomSlug = routeState?.activeChatroomSlug || null;
  const activeRoom    = routeState?.activeRoom    || null;
  const activeChannel = routeState?.activeChannel || null;

  // PHASE 11UX Phase 3 — Pinned strip data. Filter the verse-wide pin set
  // down to the active channel. Empty pin list → no strip rendered.
  const pinsForChannel = useMemo(() => {
    if (activeChannelId == null) return [];
    const all = Array.isArray(recipeState?.pins) ? recipeState.pins : [];
    return all.filter((p) => Number(p.channel_id) === Number(activeChannelId));
  }, [recipeState?.pins, activeChannelId]);

  const data = useMemo(() => ({
    ...(props.data || {}),
    kind: "room",
    room: activeRoom || props.data?.room || null,
    room_id: activeRoomId ?? props.data?.room_id ?? null,
    channel_id: activeChannelId ?? props.data?.channel_id ?? null,
    channelKey: activeChannelKey || props.data?.channelKey || null,
    chatroomSlug: activeChatroomSlug || props.data?.chatroomSlug || null,
    channelSlug: activeChannelSlug || props.data?.channelSlug || null,
    // PHASE 11UX Phase 2 — Pass the live active channel so ChatBlock can
    // honor its write_policy / read_policy / posting_mode when deciding
    // whether to show a writable composer or the RestrictedComposerBlock.
    activeChannel: activeChannel || props.data?.activeChannel || null,
    channel: activeChannel || props.data?.channel || null,
  }), [props.data, activeRoom, activeRoomId, activeChannelId, activeChannelKey, activeChatroomSlug, activeChannelSlug, activeChannel]);

  const ui = useMemo(() => {
    const baseUi = props.ui || {};
    const title = activeChannel?.name
      ? `#${activeChannel.name}`
      : (activeChannelSlug ? `#${activeChannelSlug}` : baseUi.title);
    const writePolicy = activeChannel?.writePolicy || activeChannel?.write_policy;
    const postingMode = activeChannel?.postingMode  || activeChannel?.posting_mode;
    const announceMode = postingMode === "announcements" || writePolicy === "owner";
    return {
      ...baseUi,
      title: title || baseUi.title,
      atmosphere: announceMode ? "announcement" : (baseUi.atmosphere || "open"),
    };
  }, [props.ui, activeChannel, activeChannelSlug]);

  const behavior = useMemo(() => ({
    ...(props.behavior || {}),
    kind: "room",
    room_id: activeRoomId ?? props.behavior?.room_id ?? null,
    channel_id: activeChannelId ?? props.behavior?.channel_id ?? null,
    channelKey: activeChannelKey || props.behavior?.channelKey || null,
  }), [props.behavior, activeRoomId, activeChannelId, activeChannelKey]);

  const openPinned = () => {
    emitIntent({
      type: "OPEN_PINNED_PANEL",
      from: "ChannelStageBlock",
      payload: { channelId: activeChannelId, channelSlug: activeChannelSlug },
    });
  };

  const variantKey = verseManifest?.recipe?.variantKey || verseManifest?.recipe?.variant?.key || null;
  const showPinnedStrip = variantKey === "study_project_group" && pinsForChannel.length > 0;

  // Phase 4A-R3B — Switchboard reuses ChatBlock as the single selected-stage
  // message/poll/presence owner, but maps its state into the accepted shell.
  // The normal legacy render below is byte-for-byte unchanged.
  if (props.headless === true) {
    return (
      <ChatBlock
        {...props}
        data={data}
        ui={ui}
        behavior={behavior}
        headless
        runtimeObserver={props.runtimeObserver}
      />
    );
  }

  return (
    <div className="v-channel-stage" data-role="channel-stage">
      {showPinnedStrip && (
        <div
          className="v-channel-stage-pins"
          data-role="pinned-strip"
          data-channel-kind={activeChannel?.kind || "text"}
          data-pin-count={pinsForChannel.length}
        >
          <button
            type="button"
            className="v-channel-stage-pins-summary"
            onClick={openPinned}
            data-role="pinned-summary"
            aria-label={`Open pinned items (${pinsForChannel.length})`}
          >
            <span className="v-channel-stage-pins-icon" aria-hidden="true">📌</span>
            <span className="v-channel-stage-pins-label">
              {pinsForChannel.length > 0
                ? `${pinsForChannel.length} pinned`
                : (activeChannel?.kind === "rules" ? "Read rules" : "Pinned")}
            </span>
            {pinsForChannel[0] && (
              <span className="v-channel-stage-pins-preview" title={pinsForChannel[0].title || pinsForChannel[0].body || ""}>
                {String(pinsForChannel[0].title || pinsForChannel[0].body || "").slice(0, 80)}
              </span>
            )}
            <span className="v-channel-stage-pins-chev" aria-hidden="true">›</span>
          </button>
          {isOwner && activeChannelId != null && (
            <button
              type="button"
              className="v-channel-stage-pins-add"
              data-role="pinned-add"
              onClick={() => emitIntent({
                type: "PIN_MESSAGE",
                from: "ChannelStageBlock",
                payload: {
                  channelId: activeChannelId,
                  kind: "note",
                  body: typeof window !== "undefined"
                    ? window.prompt("Pin a note for this channel (members will see it).")
                    : null,
                },
              })}
              title="Pin a note"
              aria-label="Pin a note"
            >
              +
            </button>
          )}
        </div>
      )}
      {/* VERSE RESOURCES R3 — Channel Hub runtime resource shelf. Renders
          "shared materials for this channel" above the chat. Self-hides for
          non-managers when there is nothing to show, and for everyone when
          there is no active channel. */}
      {activeChannelId != null && (
        <ChannelResourceShelf
          channelId={activeChannelId}
          channelName={activeChannel?.name || activeChannelSlug || null}
        />
      )}
      <ChatBlock {...props} data={data} ui={ui} behavior={behavior} />
    </div>
  );
}
