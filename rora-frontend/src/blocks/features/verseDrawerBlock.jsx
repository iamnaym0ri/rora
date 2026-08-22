import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import { isLegacyChannelHubDesignRetired } from "../../main/utils/channelHubDesignAuthority.js";
import "../../verse.css";

function defaultIntentForItem(item) {
  switch (item?.type) {
    case "settings":
      return "OPEN_VERSE_SETTINGS";
    case "inbox":
      return "OPEN_ACTIVITY_OVERLAY";
    case "profile":
      return "OPEN_PROFILE";
    case "exit":
      return "EXIT_VERSE";
    default:
      return item?.intent || null;
  }
}

function labelForItem(item) {
  switch (item?.type) {
    case "settings":
      return item?.label || "Settings";
    case "inbox":
      return item?.label || "Inbox";
    case "profile":
      return item?.label || "Profile";
    case "exit":
      return item?.label || "Exit";
    default:
      return item?.label || item?.type || "Item";
  }
}

// PHASE 11UX v2 — Channel Hub drawer item recognition. The compiler
// emits `channelHubHeader`, `channelHubRoom`, `channelHubChannel`,
// `channelHubOwnerAction`, `channelHubEmpty` item types so the drawer
// renders a true rooms+channels navigator on mobile. Satisfies core
// spec contract #8: mobile drawer wired or absent — never empty.
const CHANNEL_HUB_TYPES = new Set([
  "channelHubHeader",
  "channelHubRoom",
  "channelHubChannel",
  "channelHubOwnerAction",
  "channelHubEmpty",
]);

function isChannelHubDrawer(items) {
  return Array.isArray(items) && items.some((i) => i && CHANNEL_HUB_TYPES.has(i.type));
}

export default function VerseDrawerBlock({ ui, items }) {
  const {
    emitIntent,
    rawPayload,
    routeState,
    currentUserRole,
    verseRooms,
    verseId,
    recipeState,
    verseManifest,
  } = useVerse();

  const inline = ui?.forceVisible === true;
  const isOverlay = routeState?.overlayOverride?.type === "verseDrawer";
  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";

  // PHASE 11UX v2 — fallback resolution now scans ALL routes for a
  // `verseDrawer` feature, not just /feed. The Channel Hub recipe emits
  // its drawer config inside the /messages route so the rooms+channels
  // navigator is available wherever the user opens the drawer from.
  const resolvedItems = useMemo(() => {
    if (Array.isArray(items) && items.length) return items;
    const allRoutes = rawPayload?.verse?.routes || {};
    for (const routeKey of Object.keys(allRoutes)) {
      const features = Array.isArray(allRoutes[routeKey]?.features) ? allRoutes[routeKey].features : [];
      const drawerFeature = features.find((feature) => feature?.type === "verseDrawer");
      if (drawerFeature && Array.isArray(drawerFeature.props?.items) && drawerFeature.props.items.length) {
        return drawerFeature.props.items;
      }
    }
    return [];
  }, [items, rawPayload?.verse?.routes]);

  // PHASE 11UX v2 — If the drawer is from `four_region_chat`, render the
  // recipe-aware shape (header + rooms + channels). Otherwise fall back
  // to the generic intent list.
  const channelHubMode = useMemo(() => isChannelHubDrawer(resolvedItems), [resolvedItems]);
  const legacyDesignRetired = channelHubMode && isLegacyChannelHubDesignRetired({
    recipeKey: verseManifest?.recipe?.key || "channel_hub",
    descriptor: recipeState?.design_studio,
    verseId,
  });

  // Active room/channel from routeState — drives selected styling.
  const activeRoomSlug = useMemo(() => {
    if (routeState?.activeChatroomSlug) return String(routeState.activeChatroomSlug);
    if (routeState?.activeRoomKey) return String(routeState.activeRoomKey).toLowerCase();
    if (routeState?.activeRoom?.name) return String(routeState.activeRoom.name).toLowerCase();
    return null;
  }, [routeState]);
  const activeChannelSlug = useMemo(() => {
    if (routeState?.activeChannelSlug) return String(routeState.activeChannelSlug);
    if (routeState?.activeChannelKey) {
      const k = String(routeState.activeChannelKey);
      const idx = k.indexOf(":");
      return idx >= 0 ? k.slice(idx + 1) : k;
    }
    return null;
  }, [routeState]);

  if (!inline && !isOverlay) return null;

  if (!resolvedItems.length) {
    return (
      <div className="v-drawer" data-role="verse-drawer" data-state="empty">
        <div className="v-drawer-head">
          <div className="v-drawer-title">{ui?.title || "Drawer"}</div>
        </div>
        <div className="v-drawer-empty">No items here yet — check back as your community grows.</div>
      </div>
    );
  }

  const closeDrawer = () => {
    emitIntent({ type: "CLOSE_OVERLAY", from: "VerseDrawerBlock" });
  };

  const fireGenericIntent = (item) => {
    const intent = defaultIntentForItem(item);
    if (!intent) return;
    emitIntent({ type: intent, from: "VerseDrawerBlock", payload: item?.payload || {} });
    closeDrawer();
  };

  // PHASE 11UX Phase 1 — Resolve a manifest-starter drawer item back to
  // the live `verse_chat_rooms` row so SELECT_CHANNEL / ENTER_CHAT_ROOM
  // carry the real numeric IDs the backend chat path needs. Without this
  // the drawer falls back to slug-only payloads and `activeChannelId`
  // stays null.
  const liveRoomBySlug = (slug) => {
    if (!slug || !Array.isArray(verseRooms)) return null;
    const norm = String(slug).toLowerCase();
    return verseRooms.find((r) => String(r?.name || "").toLowerCase() === norm) || null;
  };

  const liveChannelInRoom = (room, channelSlug) => {
    if (!room || !channelSlug || !Array.isArray(room.channels)) return null;
    const norm = String(channelSlug).toLowerCase();
    return room.channels.find((c) => String(c?.slug || "").toLowerCase() === norm) || null;
  };

  const selectRoom = (item) => {
    const liveRoom = liveRoomBySlug(item.payload?.roomSlug);
    emitIntent({
      type: "ENTER_CHAT_ROOM",
      from: "VerseDrawerBlock",
      payload: {
        room: liveRoom || {
          slug: item.payload?.roomSlug,
          name: item.payload?.roomName,
          glyph: item.payload?.glyph,
        },
      },
    });
  };

  const selectChannel = (item) => {
    const liveRoom = liveRoomBySlug(item.payload?.roomSlug);
    const liveChannel = liveChannelInRoom(liveRoom, item.payload?.channelSlug);
    emitIntent({
      type: "SELECT_CHANNEL",
      from: "VerseDrawerBlock",
      payload: {
        channelId: liveChannel?.id != null ? Number(liveChannel.id) : null,
        channelKey: `${item.payload?.roomSlug}:${item.payload?.channelSlug}`,
        chatroomSlug: item.payload?.roomSlug,
        channelSlug:  item.payload?.channelSlug,
        channel: liveChannel || {
          slug: item.payload?.channelSlug,
          name: item.payload?.channelName,
          kind: item.payload?.kind,
          writePolicy: item.payload?.writePolicy,
          readPolicy:  item.payload?.readPolicy,
          postingMode: item.payload?.postingMode,
        },
      },
    });
    closeDrawer();
  };

  const fireOwnerAction = (item) => {
    if (!item.payload?.intent) return;
    emitIntent({ type: item.payload.intent, from: "VerseDrawerBlock", payload: {} });
    closeDrawer();
  };

  // parking3 — Phone parity. On phone (<=640px) the member rail
  // (region-right), command panel, design, and owner-settings strip
  // controls are CSS-hidden, leaving the drawer as the only phone-reachable
  // hub surface. These entries restore access by firing the SAME existing
  // intents desktop/tablet use. We deliberately do NOT call closeDrawer():
  // each of these intents replaces overlayOverride (member list / command
  // panel / design sheet) or navigates (verse settings), so the new surface
  // supersedes the drawer. emitIntent runs synchronously, so a trailing
  // CLOSE_OVERLAY would tear the freshly-opened surface back down.
  const openHubUtility = (intentType, payload = {}) => {
    emitIntent({ type: intentType, from: "VerseDrawerBlock", payload });
  };

  if (!channelHubMode) {
    return (
      <div className="v-drawer" data-role="verse-drawer">
        <div className="v-drawer-head">
          <div className="v-drawer-title">{ui?.title || "Verse Drawer"}</div>
        </div>

        <div className="v-drawer-list">
          {resolvedItems.map((item, index) => (
            <button
              key={`${item?.type || "item"}-${index}`}
              type="button"
              className="v-drawer-item"
              onClick={() => fireGenericIntent(item)}
            >
              <span>{labelForItem(item)}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="v-drawer" data-role="verse-drawer" data-mode="channel-hub">
      <div className="v-drawer-head">
        <div className="v-drawer-title">{ui?.title || "Rooms & channels"}</div>
        <button
          type="button"
          className="v-drawer-close"
          onClick={closeDrawer}
          aria-label="Close drawer"
        >
          ×
        </button>
      </div>

      <div className="v-drawer-rooms" data-role="drawer-rooms">
        {resolvedItems
          .filter((i) => i.type === "channelHubRoom")
          .map((room) => {
            const active = activeRoomSlug && String(room.payload?.roomSlug || "").toLowerCase() === activeRoomSlug;
            return (
              <button
                key={room.payload?.roomSlug || room.label}
                type="button"
                className={`v-drawer-room ${active ? "is-active" : ""}`}
                data-role="drawer-room"
                onClick={() => selectRoom(room)}
                title={room.payload?.topic || room.label}
                style={room.payload?.accent ? { "--rail-accent": room.payload.accent } : null}
              >
                <span className="v-drawer-room-glyph">{room.payload?.glyph}</span>
                <span className="v-drawer-room-name">{room.label}</span>
              </button>
            );
          })}
      </div>

      <div className="v-drawer-channels" data-role="drawer-channels">
        <div className="v-drawer-section-label">CHANNELS</div>
        {resolvedItems
          .filter((i) => i.type === "channelHubChannel")
          .filter((i) => {
            if (!activeRoomSlug) return true;
            return String(i.payload?.roomSlug || "").toLowerCase() === activeRoomSlug;
          })
          .map((ch) => {
            const active = activeChannelSlug && String(ch.payload?.channelSlug || "").toLowerCase() === activeChannelSlug.toLowerCase();
            return (
              <button
                key={`${ch.payload?.roomSlug}-${ch.payload?.channelSlug}`}
                type="button"
                className={`v-drawer-channel ${active ? "is-active" : ""}`}
                data-role="drawer-channel"
                onClick={() => selectChannel(ch)}
              >
                <span className="v-drawer-channel-glyph">
                  {ch.payload?.kind === "announcements" ? "⌁" : ch.payload?.kind === "rules" ? "§" : ch.payload?.kind === "media" ? "◇" : "#"}
                </span>
                <span className="v-drawer-channel-name">{ch.payload?.channelName || ch.payload?.channelSlug}</span>
                {ch.payload?.writePolicy && ch.payload?.writePolicy !== "members" && (
                  <span className="v-drawer-channel-restriction">
                    {ch.payload.writePolicy === "owner" ? "owner-only" : ch.payload.writePolicy}
                  </span>
                )}
              </button>
            );
          })}
      </div>

      <div className="v-drawer-mobile-utilities" data-role="drawer-mobile-utilities">
        <div className="v-drawer-section-label">MORE</div>
        <button
          type="button"
          className="v-drawer-utility"
          data-role="drawer-members"
          // SHEET ELIMINATION — the member roster IS the panel's Members
          // section now: searchable, with history and inline member controls.
          // The read-only sheet it used to open was a strictly smaller copy.
          onClick={() => openHubUtility("OPEN_COMMAND_PANEL", { initialSection: "members" })}
        >
          <span className="v-drawer-utility-glyph" aria-hidden="true">◉</span>
          <span className="v-drawer-utility-name">Members</span>
        </button>
        <button
          type="button"
          className="v-drawer-utility"
          data-role="drawer-command"
          onClick={() => openHubUtility("OPEN_COMMAND_PANEL")}
        >
          <span className="v-drawer-utility-glyph" aria-hidden="true">⌘</span>
          <span className="v-drawer-utility-name">Command Center</span>
        </button>
        {isOwner && (
          <>
            {!legacyDesignRetired && (
              <button
                type="button"
                className="v-drawer-utility"
                data-role="drawer-design"
                onClick={() => openHubUtility("OPEN_DESIGN_CUSTOMIZE_SHEET")}
              >
                <span className="v-drawer-utility-glyph" aria-hidden="true">✎</span>
                <span className="v-drawer-utility-name">Design</span>
              </button>
            )}
            <button
              type="button"
              className="v-drawer-utility"
              data-role="drawer-settings"
              onClick={() => openHubUtility("OPEN_VERSE_SETTINGS")}
            >
              <span className="v-drawer-utility-glyph" aria-hidden="true">⚙</span>
              <span className="v-drawer-utility-name">Verse settings</span>
            </button>
          </>
        )}
      </div>

      {resolvedItems.some((i) => i.type === "channelHubOwnerAction") && (
        <div className="v-drawer-foot">
          {resolvedItems
            .filter((i) => i.type === "channelHubOwnerAction")
            // PHASE 11UX Phase 3 — Owner-create actions are hidden from
            // non-owners; settings is universally reachable; invite stays
            // visible so the sheet's own permission gate can show the
            // "owner-only" locked variant honestly (instead of the action
            // looking totally absent on a non-owner's mobile drawer).
            .filter((i) => {
              const intent = String(i.payload?.intent || "");
              if (intent === "OPEN_VERSE_SETTINGS") return true;
              if (intent === "OPEN_INVITE_SHEET")   return true;
              return isOwner;
            })
            .map((action, index) => (
              <button
                key={`owner-action-${index}`}
                type="button"
                className="v-drawer-owner-action"
                onClick={() => fireOwnerAction(action)}
              >
                {action.label}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
