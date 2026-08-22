// PHASE 11UX command-panel-upgrade — Archetype provider.
//
// Archetypes ship the "family-shape" commands that every recipe in that
// family should understand. Recipe providers run after archetype ones and
// dedupe by id, so a recipe can override an archetype baseline by emitting
// the same id with a richer payload.
//
// Today only `chat_community` ships a meaningful archetype set. Other
// archetypes return an empty list — additive design, no negative space.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY } from "../verseAuthority.js";

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

function chatCommunityCommands({ role, activeRoom, activeChannel }) {
  const isOwner  = lower(role) === "owner";
  const hasRoom  = !!activeRoom;
  const hasChan  = !!activeChannel;

  return [
    {
      id:       "comms:focus-composer",
      label:    "Focus composer",
      group:    GROUP_KEYS.COMMUNICATION,
      keywords: ["compose", "write", "type", "message", "post"],
      intent:   "FOCUS_COMPOSER",
      payload:  {},
      enabled:  hasChan,
      disabledReason: hasChan ? null : "Pick a channel first.",
      source:   COMMAND_SOURCE.ARCHETYPE,
      priority: 20,
      telemetryKey: "command.chat_community.focus_composer",
    },
    {
      id:       "comms:invite",
      label:    "Invite members",
      group:    GROUP_KEYS.COMMUNICATION,
      keywords: ["invite", "share", "link", "members"],
      intent:   "OPEN_INVITE_SHEET",
      payload:  {},
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.ACCESS_MANAGE,
      source:   COMMAND_SOURCE.ARCHETYPE,
      priority: 30,
      telemetryKey: "command.chat_community.invite",
    },
    {
      id:       "comms:view-members",
      label:    "View members",
      group:    GROUP_KEYS.COMMUNICATION,
      keywords: ["members", "people", "roster"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "members" },
      enabled:  true,
      source:   COMMAND_SOURCE.ARCHETYPE,
      priority: 40,
      telemetryKey: "command.chat_community.view_members",
    },
    {
      id:       "nav:open-rules",
      label:    "Open rules / pinned",
      group:    GROUP_KEYS.NAVIGATION,
      keywords: ["rules", "pinned", "guidelines"],
      intent:   "OPEN_PINNED_PANEL",
      payload:  hasChan
        ? { channelId: activeChannel?.id ?? null, channelSlug: activeChannel?.slug || null }
        : {},
      enabled:  hasChan || hasRoom,
      disabledReason: hasChan || hasRoom ? null : "Pick a room first.",
      source:   COMMAND_SOURCE.ARCHETYPE,
      priority: 50,
      telemetryKey: "command.chat_community.open_pinned",
    },
  ];
}

export function buildCommands(ctx) {
  const archetype = lower(ctx?.archetype);
  if (archetype === "chat_community") {
    return chatCommunityCommands(ctx);
  }
  return [];
}
