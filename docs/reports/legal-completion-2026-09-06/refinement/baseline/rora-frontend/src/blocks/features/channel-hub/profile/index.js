// Channel Hub Profile Overlay V1 — public surface.
//
// The overlay is the CANONICAL Channel Hub member-profile presentation. There
// is no environment variable, no runtime feature switch, and no per-instance
// toggle back to the retired account card: shipping two live presentations
// behind a flag would fork authority and make the certification evidence
// meaningless. Reverting is an ordinary reviewed source rollback.

export { default as ChannelHubProfileHost } from "./ChannelHubProfileHost.jsx";
export { default as ChannelHubProfileOverlay } from "./ChannelHubProfileOverlay.jsx";
export { captureProfileTrigger, clearProfileTrigger } from "./profileTriggerRegistry.js";
export { createProfileController, PROFILE_STATE } from "./profileController.js";
export { createProfileTransport, PROFILE_FAILURE } from "./profileTransport.js";
export {
  ACTION_ID,
  AVAILABILITY,
  BOUNDS,
  EDITABLE_FIELD,
  RELATIONSHIP,
  isTombstone,
  paintToCss,
  toProfileView,
  toSafePaint,
} from "./profileContract.js";
