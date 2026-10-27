// PHASE 11UX command-panel-upgrade — Global provider.
//
// Commands that should be available in every Verse regardless of recipe or
// archetype: open verse info, open command help. Kept deliberately small —
// global commands set the floor, not the personality.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";

export function buildCommands(/* ctx */) {
  return [
    {
      id:       "verse:info",
      label:    "View Verse info",
      group:    GROUP_KEYS.VERSE,
      keywords: ["info", "about", "verse", "details"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:  { initialSection: 'about' },
      enabled:  true,
      source:   COMMAND_SOURCE.GLOBAL,
      priority: 80,
      telemetryKey: "command.global.verse_info",
    },
    {
      id:       "command:help",
      label:    "Open command help",
      group:    GROUP_KEYS.VERSE,
      keywords: ["help", "shortcuts", "panel", "commands"],
      intent:   "OPEN_COMMAND_HELP",
      payload:  {},
      enabled:  true,
      source:   COMMAND_SOURCE.GLOBAL,
      priority: 90,
      telemetryKey: "command.global.help",
    },
  ];
}
