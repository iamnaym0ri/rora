// PHASE control-plane/command-panel-final-certification — Member directory provider.
//
// Every self-made Verse (Channel Hub, Hearth, Open Hours, and any future
// recipe) has members. Before this phase the Command Panel's "Members" section
// was a pass-through of the archetype/recipe `comms:*` rows — invite + a
// read-only roster sheet. This provider promotes Members into a first-class
// control surface by emitting recipe-agnostic directory commands that all land
// in the in-panel Members directory (commandPanelMembersSection.jsx), where the
// owner/mod can search the roster, preview a member, and reach the already-wired
// account / moderation / report sheets.
//
// Design choices (parking §6/§7):
//   • All three commands route to OPEN_COMMAND_PANEL { initialSection: "members" }.
//     The directory is where member *selection* happens, so a command run with
//     no selected member honestly opens the directory instead of failing
//     (parking §3 "open the directory/search instead of failing").
//   • members:moderate is owner/mod-gated via requiredRole; the shared
//     filterByRole renders it DISABLED (with reason) for ordinary members, so a
//     member can never execute an owner/mod control from the panel. The target
//     MemberModerationSheet independently re-checks the viewer role.
//   • members:report stays available to everyone — reporting a member is a
//     member-safe action (backend report schema accepts target_type "user").
//
// These ids are unique (`members:*`) and never collide with the recipe/archetype
// `comms:*` invite/view-members rows, so dedupe keeps both. Global command
// search now surfaces "directory / search / moderate / report a member".

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY } from "../verseAuthority.js";

const DIRECTORY_INTENT = "OPEN_COMMAND_PANEL";
const DIRECTORY_PAYLOAD = { initialSection: "members" };

export function buildCommands(ctx) {
  // Only self-made Verses get a member directory. Predefined (aesthetic) verses
  // have no membership roster and never expose this panel section.
  const isSelfVerse = ctx?.isSelfVerse === true || !!ctx?.recipeKey;
  if (!isSelfVerse) return [];

  const out = [];

  out.push({
    id:       "members:open-directory",
    label:    "Open member directory",
    description: "Browse and search everyone in this Verse, then open a member's profile.",
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["members", "directory", "search", "people", "roster", "who", "find member", "subaccount"],
    intent:   DIRECTORY_INTENT,
    payload:  { ...DIRECTORY_PAYLOAD },
    enabled:  true,
    source:   COMMAND_SOURCE.GLOBAL,
    priority: 10,
    // PHASE 1 — the roster read requires canonical ownership or an active
    // membership at `verseService`'s members route. Emitting it for an outsider
    // offered a door that answers 403.
    requiredCapability: VERSE_CAPABILITY.MEMBERS_VIEW,
    telemetryKey: "command.members.open_directory",
  });

  out.push({
    id:       "members:moderate",
    label:    "Moderate a member",
    description: "Open the member directory to pick someone, then mute / kick / ban or change their role.",
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["moderate", "mute", "kick", "ban", "promote", "demote", "member tools", "role"],
    intent:   DIRECTORY_INTENT,
    payload:  { ...DIRECTORY_PAYLOAD },
    enabled:  true,
    requiredRole: "mod",
    requiredCapability: VERSE_CAPABILITY.MEMBERS_MODERATE,
    source:   COMMAND_SOURCE.GLOBAL,
    priority: 50,
    telemetryKey: "command.members.moderate",
  });

  out.push({
    id:       "members:report",
    label:    "Report a member",
    description: "Open the member directory to pick someone to report to the Verse moderators.",
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["report", "flag", "member", "abuse", "safety"],
    intent:   DIRECTORY_INTENT,
    payload:  { ...DIRECTORY_PAYLOAD },
    enabled:  true,
    source:   COMMAND_SOURCE.GLOBAL,
    priority: 60,
    // `verseModerationService.createReport` accepts the canonical owner or an
    // ACTIVE membership, and nothing else.
    requiredCapability: VERSE_CAPABILITY.MODERATION_REPORT,
    telemetryKey: "command.members.report",
  });

  return out;
}
