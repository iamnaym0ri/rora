// The "send an invite inside Rora" row, written once.
//
// WHY IT IS SEPARATE FROM `comms:invite`. That row opens the declared invite
// surface: a form that mints a link and hands it back as copyable text. It is
// the EXTERNAL half — a link you paste somewhere else — and it is complete.
//
// What it cannot do is send. Rora already has a send: `ShareSheetModal`, the
// same sheet a post, a board, a profile and an aesthetic tracker are shared
// through, which lists the people you can reach and delivers to them. Adding a
// second, invite-shaped people-picker inside the Command Panel would be a
// parallel implementation of a component that already works — and one that
// would then have to be kept in step with it forever. This row opens the real
// one instead, which is why the sheet grew a declared transport rather than
// this file growing a friends list.
//
// SHARED BY THE THREE RECIPES THAT HAVE INVITES. `INVITE_SURFACE` is declared
// once in the compiler catalog and referenced by channel_hub, hearth and
// open_hours for exactly this reason: three transcriptions is how one copy
// silently loses a field. Its Command Panel companion follows the same rule.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY } from "../verseAuthority.js";

/**
 * @param {object} options
 * @param {boolean} options.isOwner   only the Verse owner may mint an invite —
 *                                    the endpoint enforces it, and the row must
 *                                    not promise what the endpoint will refuse
 * @param {string}  options.recipeKey used only for the telemetry key
 */
export function buildInvitePeopleCommand({ isOwner, recipeKey }) {
  return {
    id:       "comms:invite-people",
    label:    "Send an invite in Rora",
    description: "Opens the Rora share sheet: send this Verse to someone directly, or copy the link.",
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["invite", "send", "share", "people", "friends", "members", "dm"],
    intent:   "SHARE_VERSE_INVITE",
    payload:  {},
    enabled:  isOwner === true,
    disabledReason: isOwner === true ? null : "Only the Verse owner can create invites.",
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.ACCESS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    // Immediately after `comms:invite` (30 in Channel Hub, 20 in the other two),
    // because the link and the send are one decision made twice.
    priority: 31,
    telemetryKey: `command.${String(recipeKey || "verse")}.invite_people`,
  };
}
