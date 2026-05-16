// PHASE 11UX Phase 4 — Adaptive Verse Command Panel registry.
//
// The Command Panel is a global Verse runtime primitive: every Verse
// gets a manifest-aware, permission-aware control surface that exposes
// the actions, navigation, setup, owner controls, and recipe-specific
// capabilities available right now. The panel does not own business
// logic — it routes through existing intents (SELECT_CHANNEL,
// OPEN_INVITE_SHEET, OPEN_DESIGN_CUSTOMIZE_SHEET, …) so it stays a
// command/control layer over the existing action/intent system.
//
// `getVerseCommands` is pure: given the Verse snapshot it returns a
// normalized command list:
//   {
//     id,              // stable command key
//     label,           // user-facing
//     group,           // grouping label (see GROUPS below)
//     keywords,        // extra search tokens
//     intent,          // emitIntent type
//     payload,         // emitIntent payload
//     enabled,         // boolean
//     disabledReason,  // string when !enabled, else null
//     requiredRole,    // 'owner' | 'member' | null
//     source,          // 'global' | 'recipe' | 'context'
//   }
//
// The panel filters by `enabled`/`requiredRole` to surface a coherent
// list per user; commands that are simply not relevant in the current
// context (e.g. "Open pinned" with no active channel) are omitted.

export const COMMAND_GROUPS = Object.freeze({
  NAVIGATION:    "Navigation",
  COMMUNICATION: "Communication",
  OWNER:         "Owner controls",
  SETUP:         "Setup",
  DESIGN:        "Design",
  MODERATION:    "Moderation",
  VERSE:         "Verse",
});

function lowerRole(role) {
  return String(role || "").toLowerCase();
}

function ownerOnly(role) {
  return lowerRole(role) === "owner";
}

function commandHas(enabled, requiredRole, label) {
  return enabled || (requiredRole ? `${label} (${requiredRole} only)` : label);
}

// channel_hub recipe commands.
function buildChannelHubCommands({
  routeState,
  recipeState,
  verseRooms,
  role,
}) {
  const out = [];
  const isOwner = ownerOnly(role);
  const activeRoom = (Array.isArray(verseRooms) && routeState?.activeRoomId != null)
    ? verseRooms.find((r) => Number(r?.id) === Number(routeState.activeRoomId)) || null
    : null;
  const activeChannelId = routeState?.activeChannelId ?? null;
  const activeChannelSlug = routeState?.activeChannelSlug || null;
  const channelsForActive = activeRoom && Array.isArray(activeRoom.channels)
    ? activeRoom.channels
    : [];

  // Navigation — jump to rooms.
  for (const room of (Array.isArray(verseRooms) ? verseRooms : [])) {
    if (!room || room.status === "archived") continue;
    out.push({
      id: `nav:room:${room.id}`,
      label: `Go to room: ${room.name || room.slug || "room"}`,
      group: COMMAND_GROUPS.NAVIGATION,
      keywords: ["room", "go", "switch", room.name, room.slug].filter(Boolean),
      intent: "ENTER_CHAT_ROOM",
      payload: { room },
      enabled: true,
      requiredRole: null,
      source: "recipe",
    });
  }

  // Navigation — jump to channels in the active room.
  for (const channel of channelsForActive) {
    if (!channel || channel.id == null) continue;
    out.push({
      id: `nav:channel:${channel.id}`,
      label: `Go to channel: #${channel.name || channel.slug}`,
      group: COMMAND_GROUPS.NAVIGATION,
      keywords: ["channel", "go", channel.name, channel.slug].filter(Boolean),
      intent: "SELECT_CHANNEL",
      payload: {
        channelId: Number(channel.id),
        channelKey: `${(activeRoom?.name || "").toLowerCase()}:${channel.slug}`,
        channelSlug: channel.slug,
        chatroomSlug: (activeRoom?.name || "").toLowerCase(),
        channel,
      },
      enabled: true,
      requiredRole: null,
      source: "recipe",
    });
  }

  // Communication.
  out.push({
    id: "comms:focus-composer",
    label: "Focus composer",
    group: COMMAND_GROUPS.COMMUNICATION,
    keywords: ["compose", "write", "type", "message"],
    intent: "FOCUS_COMPOSER",
    payload: {},
    enabled: activeChannelId != null,
    disabledReason: activeChannelId == null ? "Pick a channel first." : null,
    requiredRole: null,
    source: "recipe",
  });
  out.push({
    id: "comms:invite",
    label: "Invite members",
    group: COMMAND_GROUPS.COMMUNICATION,
    keywords: ["invite", "share", "link"],
    intent: "OPEN_INVITE_SHEET",
    payload: {},
    enabled: isOwner,
    disabledReason: isOwner ? null : "Owner only.",
    requiredRole: "owner",
    source: "recipe",
  });
  // Request access — only meaningful when current channel is restricted
  // for this user. We surface it as enabled always; the sheet handles
  // missing channel id gracefully.
  if (!isOwner && activeChannelId != null) {
    out.push({
      id: "comms:request-access",
      label: "Request access to this channel",
      group: COMMAND_GROUPS.COMMUNICATION,
      keywords: ["request", "access", "permission"],
      intent: "REQUEST_CHANNEL_ACCESS",
      payload: {
        channelId: Number(activeChannelId),
        channelSlug: activeChannelSlug,
      },
      enabled: true,
      requiredRole: null,
      source: "recipe",
    });
  }

  // Pinned.
  out.push({
    id: "nav:pinned",
    label: "Open pinned",
    group: COMMAND_GROUPS.NAVIGATION,
    keywords: ["pin", "pinned", "rules"],
    intent: "OPEN_PINNED_PANEL",
    payload: { channelId: activeChannelId, channelSlug: activeChannelSlug },
    enabled: activeChannelId != null,
    disabledReason: activeChannelId == null ? "Pick a channel first." : null,
    requiredRole: null,
    source: "recipe",
  });

  // Owner controls.
  out.push({
    id: "owner:create-room",
    label: "Create room",
    group: COMMAND_GROUPS.OWNER,
    keywords: ["new", "room", "create", "add"],
    intent: "OPEN_CHATROOM_CREATE_SHEET",
    payload: {},
    enabled: isOwner,
    disabledReason: isOwner ? null : "Owner only.",
    requiredRole: "owner",
    source: "recipe",
  });
  out.push({
    id: "owner:create-channel",
    label: "Create channel",
    group: COMMAND_GROUPS.OWNER,
    keywords: ["new", "channel", "create", "add"],
    intent: "OPEN_CHANNEL_CREATE_SHEET",
    payload: { chatroomSlug: (activeRoom?.name || "").toLowerCase() },
    enabled: isOwner && !!activeRoom,
    disabledReason: !isOwner
      ? "Owner only."
      : !activeRoom ? "Pick a room first." : null,
    requiredRole: "owner",
    source: "recipe",
  });
  if (activeRoom) {
    out.push({
      id: "owner:edit-room",
      label: "Edit current room",
      group: COMMAND_GROUPS.OWNER,
      keywords: ["edit", "room", "settings"],
      intent: "OPEN_ROOM_EDIT_SHEET",
      payload: { chatroomSlug: (activeRoom?.name || "").toLowerCase(), room: activeRoom },
      enabled: isOwner,
      disabledReason: isOwner ? null : "Owner only.",
      requiredRole: "owner",
      source: "recipe",
    });
  }
  if (activeChannelId != null) {
    const activeChannel = channelsForActive.find((c) => Number(c?.id) === Number(activeChannelId)) || null;
    if (activeChannel) {
      out.push({
        id: "owner:edit-channel",
        label: "Edit current channel",
        group: COMMAND_GROUPS.OWNER,
        keywords: ["edit", "channel", "settings"],
        intent: "OPEN_CHANNEL_MENU",
        payload: {
          chatroomSlug: (activeRoom?.name || "").toLowerCase(),
          channel: activeChannel,
          channelId: Number(activeChannelId),
        },
        enabled: isOwner,
        disabledReason: isOwner ? null : "Owner only.",
        requiredRole: "owner",
        source: "recipe",
      });
    }
  }

  // Access requests (owner only).
  const pendingAccess = Array.isArray(recipeState?.access_requests)
    ? recipeState.access_requests.filter((r) => String(r?.status || "pending") === "pending").length
    : 0;
  out.push({
    id: "owner:access-requests",
    label: pendingAccess
      ? `Open access requests (${pendingAccess} pending)`
      : "Open access requests",
    group: COMMAND_GROUPS.OWNER,
    keywords: ["access", "requests", "pending", "approve"],
    intent: "OPEN_ACCESS_REQUESTS_SHEET",
    payload: {},
    enabled: isOwner,
    disabledReason: isOwner ? null : "Owner only.",
    requiredRole: "owner",
    source: "recipe",
  });

  // Design.
  out.push({
    id: "design:customize",
    label: "Customize design",
    group: COMMAND_GROUPS.DESIGN,
    keywords: ["design", "theme", "customize", "palette", "appearance"],
    intent: "OPEN_DESIGN_CUSTOMIZE_SHEET",
    payload: {},
    enabled: isOwner,
    disabledReason: isOwner ? null : "Owner only.",
    requiredRole: "owner",
    source: "recipe",
  });
  out.push({
    id: "design:reset",
    label: "Reset design to variant default",
    group: COMMAND_GROUPS.DESIGN,
    keywords: ["reset", "design", "default", "variant"],
    intent: "RESET_DESIGN_TO_DEFAULT",
    payload: {},
    enabled: isOwner,
    disabledReason: isOwner ? null : "Owner only.",
    requiredRole: "owner",
    source: "recipe",
  });

  // Setup.
  out.push({
    id: "setup:open-checklist",
    label: "Open setup checklist",
    group: COMMAND_GROUPS.SETUP,
    keywords: ["setup", "onboarding", "checklist", "tasks"],
    intent: "OPEN_OWNER_SETUP",
    payload: {},
    enabled: isOwner,
    disabledReason: isOwner ? null : "Owner only.",
    requiredRole: "owner",
    source: "recipe",
  });

  return out;
}

// Aesthetic / predefined verses get a minimal command panel so the
// primitive still attaches to them — just navigation + invite. We
// deliberately omit recipe-only commands so the panel feels appropriate.
function buildGenericVerseCommands({ role }) {
  const out = [];
  const isOwner = ownerOnly(role);
  out.push({
    id: "comms:invite",
    label: "Invite members",
    group: COMMAND_GROUPS.COMMUNICATION,
    keywords: ["invite", "share", "link"],
    intent: "OPEN_INVITE_SHEET",
    payload: {},
    enabled: isOwner,
    disabledReason: isOwner ? null : "Owner only.",
    requiredRole: "owner",
    source: "global",
  });
  return out;
}

// Global commands available everywhere.
function buildGlobalCommands() {
  return [
    {
      id: "verse:info",
      label: "View Verse info",
      group: COMMAND_GROUPS.VERSE,
      keywords: ["info", "about", "verse"],
      intent: "OPEN_VERSE_INFO",
      payload: {},
      enabled: true,
      requiredRole: null,
      source: "global",
    },
    {
      id: "command:help",
      label: "Open command help",
      group: COMMAND_GROUPS.VERSE,
      keywords: ["help", "shortcuts", "panel"],
      intent: "OPEN_COMMAND_HELP",
      payload: {},
      enabled: true,
      requiredRole: null,
      source: "global",
    },
  ];
}

export function getVerseCommands({
  manifest,
  routeState,
  recipeState,
  rawPayload,
  role,
  verseRooms,
}) {
  const recipeKey = manifest?.recipe?.key || rawPayload?.verse?.governance?.recipe || null;
  const commands = [];
  if (recipeKey === "channel_hub") {
    commands.push(...buildChannelHubCommands({
      routeState, recipeState, verseRooms, role,
    }));
  } else {
    commands.push(...buildGenericVerseCommands({ role }));
  }
  commands.push(...buildGlobalCommands());
  return commands;
}

export function filterCommands(commands, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return commands;
  return commands.filter((cmd) => {
    if (!cmd) return false;
    const hay = [
      cmd.label,
      cmd.group,
      ...(Array.isArray(cmd.keywords) ? cmd.keywords : []),
    ].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  });
}

export function groupCommands(commands) {
  const groups = new Map();
  for (const cmd of commands) {
    if (!cmd) continue;
    const key = cmd.group || "Other";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(cmd);
  }
  return Array.from(groups.entries()).map(([label, items]) => ({ label, items }));
}
