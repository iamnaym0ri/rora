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
import { declaresControl } from '../governanceDeclaration.js';

export function buildDeclaredInviteCommands(ctx) {
  const permitted = ctx.actorCapabilities?.includes?.(VERSE_CAPABILITY.ACCESS_MANAGE)
    || ctx.actorCapabilities?.has?.(VERSE_CAPABILITY.ACCESS_MANAGE);
  if (!permitted) return [];
  const commands = [
    { ...buildInviteLinksCommand({ canManageAccess: true, recipeKey: ctx.recipeKey }),
      id: 'comms:invite', label: 'Create invite link', priority: 30,
      payload: { initialSection: 'members', focusCommandId: 'comms:invite' },
      description: 'Create a link to share with someone you want to invite.',
      telemetryKey: `command.${ctx.recipeKey}.invite` },
    buildInviteLinksCommand({ canManageAccess: true, recipeKey: ctx.recipeKey }),
  ];
  return commands.filter(command => declaresControl(ctx.capabilities, command.id));
}

/**
 * @param {object} options
 * @param {boolean} options.canManageAccess whoever holds `verse.access.manage`
 *                                    may mint an invite — the endpoint resolves
 *                                    the same capability, and the row must not
 *                                    promise what the endpoint will refuse
 * @param {string}  options.recipeKey used only for the telemetry key
 */
export function buildInvitePeopleCommand({ canManageAccess, recipeKey }) {
  return {
    id:       "comms:invite-people",
    label:    "Send an invite in Rora",
    description: "Opens the Rora share sheet: send this Verse to someone directly, or copy the link.",
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["invite", "send", "share", "people", "friends", "members", "dm"],
    intent:   "SHARE_VERSE_INVITE",
    payload:  {},
    enabled:  canManageAccess === true,
    disabledReason: canManageAccess === true ? null : "You cannot create invites for this Verse.",
    // `requiredRole` is deliberately absent. `requiredCapability` is the exact
    // gate and `filterByRole` prefers it; naming a role beside it would be a
    // second answer to the same question, and the one that goes stale.
    requiredCapability: VERSE_CAPABILITY.ACCESS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    // Immediately after `comms:invite` (30 in Channel Hub, 20 in the other two),
    // because the link and the send are one decision made twice.
    priority: 31,
    telemetryKey: `command.${String(recipeKey || "verse")}.invite_people`,
  };
}


/**
 * The ledger half: every link this Verse has minted, and the revoke that goes
 * with it.
 *
 * A revoke endpoint existed from the start and nothing could enumerate what
 * there was to revoke — so an owner who had shared a link and wanted it dead
 * had to still be holding the link. The panel surface is declared once in
 * `diversityCatalog.cjs` as `INVITE_LINKS_SURFACE`; this is its row.
 */
export function buildInviteLinksCommand({ canManageAccess, recipeKey }) {
  return {
    id:       "access:invite-links",
    label:    "Active invite links",
    description: "See every invite link this Verse has created, when it expires, and revoke any of them.",
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["invite", "links", "active", "revoke", "expire", "access", "manage"],
    intent:   "OPEN_COMMAND_PANEL",
    payload:  { initialSection: "members", focusCommandId: "access:invite-links" },
    enabled:  canManageAccess === true,
    disabledReason: canManageAccess === true ? null : "You cannot manage invites for this Verse.",
    requiredCapability: VERSE_CAPABILITY.ACCESS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    // Directly after the send (31), completing the create / send / audit trio
    // in the order the decisions are actually made.
    priority: 32,
    telemetryKey: `command.${String(recipeKey || "verse")}.invite_links`,
  };
}
