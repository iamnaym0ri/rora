// R5A server-truth descriptor for the existing universal Command setup owner.
// The recipe-state caller supplies only its already-resolved owner authority;
// clients never infer this from a display role.
export function buildChannelHubSetupControl({ isOwner } = {}) {
  if (isOwner !== true) return null;
  return Object.freeze({
    status: "available",
    owner: "command_panel",
    intent: Object.freeze({
      type: "OPEN_COMMAND_PANEL",
      payload: Object.freeze({ initialSection: "setup" }),
    }),
  });
}
