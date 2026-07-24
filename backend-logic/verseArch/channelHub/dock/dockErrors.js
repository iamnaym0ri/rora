export const CHANNEL_HUB_DOCK_ERROR_CODES = Object.freeze({
  INVALID_REQUEST: "DOCK_REQUEST_INVALID",
  RECIPE_REQUIRED: "DOCK_RECIPE_REQUIRED",
  TARGET_UNAVAILABLE: "DOCK_TARGET_UNAVAILABLE",
  ACCESS_DENIED: "DOCK_ACCESS_DENIED",
  CAPACITY_EXCEEDED: "DOCK_CAPACITY_EXCEEDED",
  CONTRACT_INVALID: "DOCK_CONTRACT_INVALID",
  UNAVAILABLE: "DOCK_UNAVAILABLE",
});

export class ChannelHubDockError extends Error {
  constructor(code, httpStatus, message) {
    super(message);
    this.name = "ChannelHubDockError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function dockError(code, httpStatus, message) {
  return new ChannelHubDockError(code, httpStatus, message);
}
