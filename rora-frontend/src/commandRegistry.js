// PHASE 11UX command-panel-upgrade — Legacy shim.
//
// The full provider pipeline lives in `./commands/commandRegistry.js`. This
// file remains so existing imports (`from '../commandRegistry.js'`) keep
// resolving and the COMMAND_GROUPS constant continues to be available for
// any test that referenced it directly. New code should import from
// `./commands/commandRegistry.js`.

export {
  getVerseCommands,
  filterCommands,
  groupCommands,
  getGroupConfig,
  getVerseCommandsContext,
  isCommandPanelEnabled,
} from "./commands/commandRegistry.js";

// COMMAND_GROUPS preserves the legacy label-keyed map. The new code uses
// `GROUP_KEYS` (kebab keys) — see ./commands/commandGroups.js.
export const COMMAND_GROUPS = Object.freeze({
  NAVIGATION:    "Navigation",
  COMMUNICATION: "Communication",
  RESOURCES:     "Resources",
  OWNER:         "Owner controls",
  SETUP:         "Setup",
  DESIGN:        "Design",
  MODERATION:    "Moderation",
  VERSE:         "Verse",
});
