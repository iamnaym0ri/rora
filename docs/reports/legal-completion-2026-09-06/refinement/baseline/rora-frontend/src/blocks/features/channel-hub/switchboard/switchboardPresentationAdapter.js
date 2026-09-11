// Channel Hub Switchboard — divergent adapter shape mapping (Phase 4A-R3A).
//
// PURE + PRESENTATION-NEUTRAL. R1B proved People/Presence/Command backend shapes
// diverge from the frontend presentation envelopes the shell consumes
// (acceptanceMatrix ADAPTER_SHAPE_MAP.divergent). This module is the exact R3
// shape obligation, expressed as pure mappers with NO live service, NO HTTP, and
// NO authority. R3B binds these to real transport; R3A uses them only to feed
// backend-shaped fixtures into the frontend-shape shell inside the harness.
//
// It never invents a permission, a signed URL, or presence from membership.

const VERSION = 1;

// Backend people ({ membership:{count, members:[{subaccountId, displayName, role}]},
// activePresence:{activeCount, members?, expiresAt?} }) → frontend people
// envelope. Membership and active presence stay DISTINCT: presenceState is
// derived only from whoever the server reports as actively present, never from
// membership itself. Members not in the active set are "offline" for display —
// R3B may supply richer recent/away truth.
export function adaptPeopleBackendToFrontend(peopleBackend) {
  if (!peopleBackend || peopleBackend.kind !== "people") return null;
  const membership = peopleBackend.membership || {};
  const members = Array.isArray(membership.members) ? membership.members : [];
  const activeIds = new Set(
    (peopleBackend.activePresence?.members || []).map((m) => m.subaccountId),
  );
  return {
    version: VERSION,
    verseId: peopleBackend.verseId,
    members: members.map((m) => ({
      subaccountId: m.subaccountId,
      displayName: m.displayName,
      role: m.role,
      membershipState: m.membershipState || "active",
      presenceState: activeIds.has(m.subaccountId) ? "active" : "offline",
    })),
  };
}

// Backend presence ({ kind:'presence', presence:{ activeCount, members?, expiresAt? } })
// → frontend presence envelope, lifting presence.activeCount to the top level.
export function adaptPresenceBackendToFrontend(presenceBackend) {
  if (!presenceBackend || presenceBackend.kind !== "presence") return null;
  const p = presenceBackend.presence || {};
  const out = { version: VERSION, verseId: presenceBackend.verseId, activeCount: p.activeCount || 0 };
  if (Array.isArray(p.members) && p.members.length) out.members = p.members;
  return out;
}

const BACKEND_TO_FRONTEND_INTENT = Object.freeze({
  open_floor: "open_floor",
  open_channel: "open_channel",
  send_message: "send_message",
  mark_read: "mark_read",
  open_member_profile: "open_profile",
  open_resource: "open_resource",
  open_reference: "open_reference",
  open_command: "open_command",
  report_content: "report_target",
});

// Backend command ({ kind:'command', provider:'universal_command', commands:[{id,label,intent}] })
// → the single frontend Command action ({ version, verseId, action:{ intent, target } }).
// The shell dispatches ONE typed intent to the existing universal Command
// provider; it never renders a Channel-Hub-owned Command panel.
export function adaptCommandBackendToFrontend(commandBackend) {
  if (!commandBackend || commandBackend.kind !== "command") return null;
  const commands = Array.isArray(commandBackend.commands) ? commandBackend.commands : [];
  const openCmd = commands.find((c) => c.intent?.type === "open_command") || commands[0];
  if (!openCmd) return null;
  const intent = BACKEND_TO_FRONTEND_INTENT[openCmd.intent?.type] || "open_command";
  const target = { verseId: commandBackend.verseId };
  return { version: VERSION, verseId: commandBackend.verseId, action: { intent, target } };
}
