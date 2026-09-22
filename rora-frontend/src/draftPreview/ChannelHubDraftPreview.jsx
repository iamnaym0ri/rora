// Channel Hub, rendered from an outreach draft's configuration alone.
//
// Mounts the REAL `ChannelHubPresentationHost` — the same host and the same
// three layout roots a member sees — fed with the draft's rooms and channels
// in the wall contract's shape and nothing else: no messages, no presence, no
// unread numbers, no people, no composer. Choosing a channel opens its stage
// LOCALLY with an empty, settled conversation that the preview context turns
// into a structural placeholder. No intent ever leaves this component.

import { useCallback, useMemo, useState } from "react";

import ChannelHubPresentationHost from "../blocks/features/channel-hub/presentation/ChannelHubPresentationHost.jsx";
import { channelHubLayoutIdFromProjection } from "../blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js";
import { channelHubPresentationStyle } from "../blocks/features/channel-hub/runtime/channelHubPresentationTokens.js";
import { INTENT } from "../blocks/features/channel-hub/switchboard/switchboardViewModel.js";
import DraftPreviewSurface from "./DraftPreviewSurface.jsx";

const NOOP = () => {};
const READY = Object.freeze({ state: "ready" });

function findChannel(rooms, roomId, channelId) {
  for (const room of rooms || []) {
    if (Number(room.id) !== Number(roomId)) continue;
    for (const channel of room.channels || []) {
      if (channel.access === "readable" && Number(channel.id) === Number(channelId)) return { ...channel, roomId: room.id };
    }
  }
  return null;
}

export default function ChannelHubDraftPreview({ payload }) {
  const structure = payload?.structure || {};
  const verseId = Number(payload?.verse?.id) || 1;
  const [selection, setSelection] = useState({ view: "floor" });

  // Generated once per mount: the wall contract requires it, and it is the
  // moment this structure was read — never an activity time.
  const [generatedAt] = useState(() => new Date().toISOString());
  const wall = useMemo(() => ({
    version: 1,
    kind: "wall",
    verseId,
    generatedAt,
    rooms: Array.isArray(structure.rooms) ? structure.rooms : [],
  }), [generatedAt, structure.rooms, verseId]);

  const domain = useMemo(() => ({
    verseId,
    name: structure.name || payload?.verse?.name || "This Verse",
    descriptor: structure.descriptor || undefined,
  }), [payload?.verse?.name, structure.descriptor, structure.name, verseId]);

  const stageIdentity = selection.view === "channel"
    ? findChannel(wall.rooms, selection.roomId, selection.channelId)
    : null;
  const stage = stageIdentity ? {
    version: 1,
    kind: "stage",
    verseId,
    roomId: stageIdentity.roomId,
    channelId: stageIdentity.id,
    messages: [],
    controls: [],
    nextCursor: null,
    messageState: "ready",
  } : null;

  const onIntent = useCallback((action) => {
    if (action?.intent === INTENT.OPEN_FLOOR) {
      setSelection({ view: "floor" });
      return;
    }
    if (action?.intent !== INTENT.OPEN_CHANNEL) return;
    const roomId = Number(action?.target?.roomId);
    const channelId = Number(action?.target?.channelId);
    if (!findChannel(wall.rooms, roomId, channelId)) return;
    setSelection({ view: "channel", roomId, channelId });
  }, [wall.rooms]);

  const designStyle = useMemo(
    () => channelHubPresentationStyle(payload?.presentation?.surfaces || null),
    [payload?.presentation?.surfaces],
  );

  return (
    <DraftPreviewSurface surface={payload?.surface} variant="switchboard">
      <ChannelHubPresentationHost
        layoutId={channelHubLayoutIdFromProjection(payload?.presentation?.layoutKey)}
        designStyle={designStyle}
        domain={domain}
        wall={wall}
        stage={stage}
        context={null}
        presence={null}
        selection={selection}
        stageIdentity={stageIdentity}
        network={READY}
        composerState={null}
        attachmentAccess={null}
        messageActions={null}
        inviteControl={null}
        createControl={null}
        ownerSetupControl={null}
        selfProfileControl={null}
        onIntent={onIntent}
        onMarkChannelRead={NOOP}
        onOpenCommand={NOOP}
      />
    </DraftPreviewSurface>
  );
}
