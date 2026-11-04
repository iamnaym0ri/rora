import { roomCreationAllowed } from "../../verses/roomCreationCapability.js";
// PHASE 11UX command-panel-upgrade — channel_hub recipe provider.
//
// The Channel Hub recipe is the first recipe to fully exercise the panel
// surface. This provider preserves every command the legacy registry shipped
// and adds the parking2 §4.2 "Add next" set (stats, moderation, support,
// diagnostics) behind honest unavailable/deferred copy when the underlying
// routes are not wired yet. The recipe never lies about working
// moderation/stats — parking2 §6 explicitly forbids that.

import { COMMAND_SOURCE, COMMAND_STATUS } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import {
  VERSE_CAPABILITY,
  VERSE_ROLE,
  can,
  resolveVerseActor,
} from "../verseAuthority.js";
import { isLegacyChannelHubDesignRetired } from "../../main/utils/channelHubDesignAuthority.js";
import { buildInviteLinksCommand, buildInvitePeopleCommand } from "./inviteCommands.js";

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

export function buildCommands(ctx) {
  const {
    role,
    verseRooms,
    routeState,
    recipeState,
    verseId,
    capabilities = {},
    activeRoom,
    activeChannel,
  } = ctx || {};

  // PHASE 1 — literal `owner` / `mod` | `moderator` string tests lived here and
  // deliberately did not honour the normalizer's rank model, which is why an
  // `admin` was rank 3 in the panel and disabled in this provider. Both sides now
  // read one answer; `moderator` is resolved to `mod` inside the authority.
  const actor     = ctx?.actor || resolveVerseActor({ role: role ?? null });
  const isOwner   = actor.role === VERSE_ROLE.OWNER;
  const isMod     = can(actor, VERSE_CAPABILITY.MODERATION_REVIEW);
  const canViewAnalytics = can(actor, VERSE_CAPABILITY.ANALYTICS_VIEW);
  // Every invite control resolves ONE capability, the same one the endpoint
  // resolves. While `verse.access.manage` is owner-exclusive this is exactly
  // `isOwner`; when the descriptor widens, these rows widen with it and no
  // provider has to be found and edited again.
  const canManageAccess = can(actor, VERSE_CAPABILITY.ACCESS_MANAGE);
  const out = [];

  // Navigation — rooms.
  if (Array.isArray(verseRooms)) {
    for (const room of verseRooms) {
      if (!room || room.status === "archived") continue;
      out.push({
        id:       `nav:room:${room.id}`,
        label:    `Go to room: ${room.name || room.slug || "room"}`,
        group:    GROUP_KEYS.NAVIGATION,
        keywords: ["room", "go", "switch", room.name, room.slug].filter(Boolean),
        intent:   "ENTER_CHAT_ROOM",
        payload:  { room },
        source:   COMMAND_SOURCE.RECIPE,
        priority: 10,
        telemetryKey: "command.channel_hub.go_to_room",
      });
    }
  }

  // Navigation — every live channel in the Verse. The terminal's `#` namespace
  // is built from these rows, so limiting them to the active room made channel
  // discovery impossible before a room had already been selected.
  const liveRooms = Array.isArray(verseRooms)
    ? verseRooms.filter((room) => room && room.status !== "archived")
    : [];
  const liveChannels = liveRooms.flatMap((room) => (
    Array.isArray(room.channels)
      ? room.channels.filter((channel) => channel && channel.status !== "archived")
      : []
  ));
  for (const room of liveRooms) {
    for (const channel of Array.isArray(room.channels) ? room.channels : []) {
      if (!channel || channel.id == null || channel.status === "archived") continue;
      const roomSlug = lower(room.slug || room.name);
      out.push({
        id:       `nav:channel:${channel.id}`,
        label:    `Go to channel: #${channel.name || channel.slug}`,
        group:    GROUP_KEYS.NAVIGATION,
        keywords: ["channel", "go", room.name, room.slug, channel.name, channel.slug].filter(Boolean),
        intent:   "SELECT_CHANNEL",
        payload:  {
          roomId:       Number(room.id),
          roomKey:      roomSlug,
          roomLabel:    room.name || room.slug || "Room",
          room,
          channelId:    Number(channel.id),
          channelKey:   `${roomSlug}:${channel.slug}`,
          channelSlug:  channel.slug,
          chatroomSlug: roomSlug,
          channel,
        },
        source:   COMMAND_SOURCE.RECIPE,
        priority: 12,
        telemetryKey: "command.channel_hub.go_to_channel",
      });
    }
  }

  // Channel Hub owns invitations in the Members section. Emitting this row
  // after the archetype provider intentionally replaces its legacy sheet
  // destination while preserving the public command id.
  out.push({
    id:       "comms:invite",
    label:    "Invite members",
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["invite", "share", "link", "members"],
    intent:   "OPEN_COMMAND_PANEL",
    payload:  { initialSection: "members", focusCommandId: "comms:invite" },
    enabled:  canManageAccess,
    disabledReason: canManageAccess ? null : "You cannot manage invites for this Verse.",
    requiredCapability: VERSE_CAPABILITY.ACCESS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 30,
    telemetryKey: "command.channel_hub.invite",
  });
  // The send half of the same decision. `comms:invite` mints a link to paste
  // somewhere else; this opens Rora's own share sheet so the owner can reach
  // someone inside the platform without leaving the Verse.
  out.push(buildInvitePeopleCommand({ canManageAccess, recipeKey: "channel_hub" }));
  out.push(buildInviteLinksCommand({ canManageAccess, recipeKey: "channel_hub" }));

  // Communication — request access when relevant.
  const activeChannelId = activeChannel?.id ?? routeState?.activeChannelId ?? null;
  if (!isOwner && activeChannelId != null) {
    out.push({
      id:       "comms:request-access",
      label:    "Request access to this channel",
      group:    GROUP_KEYS.COMMUNICATION,
      keywords: ["request", "access", "permission"],
      intent:   "REQUEST_CHANNEL_ACCESS",
      payload:  {
        channelId:   Number(activeChannelId),
        channelSlug: activeChannel?.slug || routeState?.activeChannelSlug || null,
      },
      source:   COMMAND_SOURCE.RECIPE,
      priority: 35,
      telemetryKey: "command.channel_hub.request_access",
    });
  }

  // parking2 §8.1 — Always-available report commands. Any member can
  // report the active channel or the verse itself; per-message reports
  // come from the message-row "Report" affordance in chatBlock.
  if (activeChannelId != null) {
    out.push({
      id:       "moderation:report-channel",
      label:    "Report this channel",
      group:    GROUP_KEYS.MODERATION,
      keywords: ["report", "channel", "flag"],
      intent:   "OPEN_REPORT_TARGET_SHEET",
      payload:  {
        target_type: "channel",
        channel_id:  Number(activeChannelId),
        contextLabel: activeChannel?.name
          ? `channel #${activeChannel.name}`
          : `channel ${activeChannelId}`,
      },
      source:   COMMAND_SOURCE.RECIPE,
      priority: 40,
      telemetryKey: "command.channel_hub.report_channel",
    });
  }
  out.push({
    id:       "moderation:report-verse",
    label:    "Report this verse",
    group:    GROUP_KEYS.MODERATION,
    keywords: ["report", "verse", "flag"],
    intent:   "OPEN_REPORT_TARGET_SHEET",
    payload:  {
      target_type: "verse",
      contextLabel: "this verse",
    },
    source:   COMMAND_SOURCE.RECIPE,
    priority: 41,
    telemetryKey: "command.channel_hub.report_verse",
  });

  // Owner controls.
  if (roomCreationAllowed(ctx?.rawPayload?.verse?.capabilities, recipeState?.capabilities)) out.push({
    id:       "owner:create-room",
    label:    "Create room",
    group:    GROUP_KEYS.OWNER,
    keywords: ["new", "room", "create", "add"],
    intent:   "OPEN_CHATROOM_CREATE_SHEET",
    payload:  {},
    enabled:  isOwner,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.ROOMS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.channel_hub.create_room",
  });
  out.push({
    id:       "owner:create-channel",
    label:    "Create channel",
    group:    GROUP_KEYS.OWNER,
    keywords: ["new", "channel", "create", "add"],
    intent:   "OPEN_CHANNEL_CREATE_SHEET",
    payload:  { chatroomSlug: lower(activeRoom?.name) },
    enabled:  isOwner && liveRooms.length > 0,
    disabledReason: !isOwner
      ? "Owner only."
      : liveRooms.length === 0 ? "Create a room first." : null,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.ROOMS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.channel_hub.create_channel",
  });
  out.push({
    id:       "owner:edit-room",
    label:    "Edit room",
    group:    GROUP_KEYS.OWNER,
    keywords: ["edit", "room", "settings"],
    intent:   "OPEN_ROOM_EDIT_SHEET",
    payload:  activeRoom
      ? { chatroomSlug: lower(activeRoom.name), room: activeRoom }
      : {},
    enabled:  isOwner && liveRooms.length > 0,
    disabledReason: !isOwner
      ? "Owner only."
      : liveRooms.length === 0 ? "Create a room first." : null,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.ROOMS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 30,
    telemetryKey: "command.channel_hub.edit_room",
  });
  const selectedChannel = activeChannelId != null
    ? (liveChannels.find((candidate) => Number(candidate?.id) === Number(activeChannelId)) || activeChannel)
    : null;
  out.push({
    id:       "owner:edit-channel",
    label:    "Edit channel",
    group:    GROUP_KEYS.OWNER,
    keywords: ["edit", "channel", "settings"],
    intent:   "OPEN_CHANNEL_MENU",
    payload:  selectedChannel
      ? {
          chatroomSlug: lower(activeRoom?.name),
          channel: selectedChannel,
          channelId: Number(selectedChannel.id),
        }
      : {},
    enabled:  isOwner && liveChannels.length > 0,
    disabledReason: !isOwner
      ? "Owner only."
      : liveChannels.length === 0 ? "Create a channel first." : null,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.ROOMS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.channel_hub.edit_channel",
  });

  // Owner — access requests (with live count badge).
  const pendingAccess = Array.isArray(recipeState?.access_requests)
    ? recipeState.access_requests.filter((r) => lower(r?.status || "pending") === "pending").length
    : 0;
  out.push({
    id:       "owner:access-requests",
    label:    pendingAccess
      ? `Open access requests (${pendingAccess} pending)`
      : "Open access requests",
    group:    GROUP_KEYS.OWNER,
    keywords: ["access", "requests", "pending", "approve"],
    intent:   "OPEN_COMMAND_PANEL",
    payload:  { initialSection: "moderation", moderationPage: "access" },
    enabled:  isOwner,
    requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
    badge:    pendingAccess > 0 ? pendingAccess : null,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 50,
    telemetryKey: "command.channel_hub.access_requests",
  });

  // Design. Exact server-issued Studio eligibility retires both legacy
  // authorities for Channel Hub. Unbound/ineligible instances retain the
  // rollout fallback until a later global retirement decision.
  const legacyDesignRetired = isLegacyChannelHubDesignRetired({
    recipeKey: "channel_hub",
    descriptor: recipeState?.design_studio,
    verseId,
  });
  if (!legacyDesignRetired) {
    out.push({
      id:       "design:customize",
      label:    "Customize design",
      group:    GROUP_KEYS.DESIGN,
      keywords: ["design", "theme", "customize", "palette", "appearance"],
      intent:   "OPEN_DESIGN_CUSTOMIZE_SHEET",
      payload:  { recipe: "channel_hub", designControls: ["accent"], iconUtilities: true },
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.channel_hub.design_customize",
    });
    out.push({
      id:       "design:reset",
      label:    "Reset design to variant default",
      group:    GROUP_KEYS.DESIGN,
      keywords: ["reset", "design", "default", "variant"],
      intent:   "RESET_DESIGN_TO_DEFAULT",
      payload:  {},
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 20,
      telemetryKey: "command.channel_hub.design_reset",
    });
  }

  // Setup. The row now leaves the panel instead of re-entering it.
  //
  // It used to be `OPEN_COMMAND_PANEL{ initialSection: "setup" }`, which is a
  // no-op from inside the Setup section the row is listed in: the operator
  // clicked "Open setup checklist" and the panel showed them the section they
  // were already reading. `OPEN_OWNER_SETUP` clears the overlay and reveals the
  // Verse's own floating checklist — the same destination the Showcase row has
  // always had — and it VERIFIES the reveal in the DOM, so a Verse with nothing
  // left to set up reports `unavailable` rather than closing onto nothing.
  out.push({
    id:       "setup:open-checklist",
    label:    "Open setup checklist",
    description: "Closes the panel and opens the checklist on the Verse.",
    group:    GROUP_KEYS.SETUP,
    keywords: ["setup", "onboarding", "checklist", "tasks"],
    intent:   "OPEN_OWNER_SETUP",
    payload:  {},
    enabled:  isOwner,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.channel_hub.setup_checklist",
  });

  // parking2 §6 / §8 — Live Channel Hub destinations. Stats commands now
  // fetch /verses/:id/analytics/summary; the moderation queue command
  // fetches /verses/:id/moderation/reports. Both sheets stay honest
  // when the backend tables aren't migrated (`available:false`) — the
  // command status only flips to DEGRADED when the recipeState has
  // explicitly told us the moderation backend is unavailable.
  const moderationSummary = recipeState?.moderation_summary || null;
  const moderationAvailable = moderationSummary
    ? moderationSummary.available !== false
    : true; // default optimistic; sheet itself reports availability
  const openReports = Number(moderationSummary?.open_reports || 0);
  const escalatedReports = Number(moderationSummary?.escalated_reports || 0);

  if (capabilities.stats !== false) {
    out.push({
      id:       "stats:channel-activity",
      label:    "View channel activity",
      group:    GROUP_KEYS.STATS,
      keywords: ["stats", "activity", "channel", "metrics"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "analytics", channelId: activeChannelId },
      enabled:  activeChannelId != null && canViewAnalytics,
      disabledReason: activeChannelId == null ? "Pick a channel first." : !canViewAnalytics ? "Needs permission to view this Verse's activity." : null,
      status:   COMMAND_STATUS.LIVE,
      description: "Activity in the selected channel, with a window selector.",
      source:   COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.channel_hub.channel_stats",
    });
    out.push({
      id:       "stats:verse-overview",
      label:    "View Verse activity overview",
      group:    GROUP_KEYS.STATS,
      keywords: ["stats", "verse", "overview", "metrics"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "analytics" },
      enabled:  canViewAnalytics,
      disabledReason: !canViewAnalytics ? "Needs permission to view this Verse's activity." : null,
      status:   COMMAND_STATUS.LIVE,
      description: "Live analytics summary with window selector.",
      source:   COMMAND_SOURCE.RECIPE,
      priority: 20,
      telemetryKey: "command.channel_hub.verse_stats",
    });
  }

  if (capabilities.moderation !== false) {
    const badge = openReports > 0
      ? (escalatedReports > 0 ? `${openReports}!` : String(openReports))
      : null;
    out.push({
      id:       "moderation:queue",
      label:    "Open moderation queue",
      group:    GROUP_KEYS.MODERATION,
      keywords: ["moderation", "queue", "reports"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "moderation", moderationPage: "reports" },
      enabled:  isOwner || isMod,
      requiredRole: "mod",
      requiredCapability: VERSE_CAPABILITY.MODERATION_REVIEW,
      status:   moderationAvailable ? COMMAND_STATUS.LIVE : COMMAND_STATUS.DEGRADED,
      badge,
      description: moderationAvailable
        ? "Live queue: review, resolve, dismiss, escalate."
        : "Reports are temporarily unavailable.",
      source:   COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.channel_hub.moderation_queue",
    });
    out.push({
      id:       "moderation:restricted-channels",
      label:    "Review restricted channels",
      group:    GROUP_KEYS.MODERATION,
      keywords: ["restricted", "private", "channels", "audit"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "moderation", moderationPage: "restricted" },
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.ROOMS_MANAGE,
      status:   COMMAND_STATUS.LIVE,
      description: "Channels whose reading or posting is limited to owners or moderators.",
      source:   COMMAND_SOURCE.RECIPE,
      priority: 20,
      telemetryKey: "command.channel_hub.restricted_channels",
    });
  }

  if (capabilities.support !== false) {
    // SHEET ELIMINATION — REMOVED. `support` is `not_applicable` in all
    // seven recipes by declaration, so this row was emitted in none of the
    // 194 frozen cases, and its destination sheet is deleted. Leaving the
    // definition behind would be the registered-but-unreachable defect
    // Phase 0a found, pointed at a handler that no longer exists.
  }

  out.push({
    id:       "diagnostics:recipe",
    label:    "Open recipe diagnostics",
    group:    GROUP_KEYS.DIAGNOSTICS,
    keywords: ["diagnostics", "recipe", "debug"],
    intent:   "OPEN_COMMAND_PANEL",
    payload:   { initialSection: "diagnostics" },
    enabled:  isOwner,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.DIAGNOSTICS_VIEW,
    status:   COMMAND_STATUS.LIVE,
    description: "Read-only snapshot of client recipe runtime (no secrets).",
    source:   COMMAND_SOURCE.RECIPE,
    priority: 90,
    telemetryKey: "command.channel_hub.recipe_diagnostics",
  });

  // parking2 §8.3 — Owner audit history. Backend returns
  // `available:false` until migration 062 is applied; the sheet says so.
  out.push({
    id:       "audit:history",
    label:    "Open audit history",
    group:    GROUP_KEYS.DIAGNOSTICS,
    keywords: ["audit", "history", "events", "trail"],
    intent:   "OPEN_COMMAND_PANEL",
    payload:   { initialSection: "diagnostics" },
    enabled:  isOwner,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.DIAGNOSTICS_VIEW,
    status:   COMMAND_STATUS.LIVE,
    description: "Recent verse-scoped audit events (moderation actions + more).",
    source:   COMMAND_SOURCE.RECIPE,
    priority: 95,
    telemetryKey: "command.channel_hub.audit_history",
  });

  return out;
}
