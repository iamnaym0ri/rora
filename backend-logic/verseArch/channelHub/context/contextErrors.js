export const CHANNEL_HUB_CONTEXT_ERROR_CODES = Object.freeze({
  INVALID_REQUEST: "CHANNEL_HUB_CONTEXT_INVALID_REQUEST",
  INVALID_CURSOR: "CHANNEL_HUB_CONTEXT_INVALID_CURSOR",
  ACCESS_DENIED: "CHANNEL_HUB_CONTEXT_ACCESS_DENIED",
  TARGET_UNAVAILABLE: "CHANNEL_HUB_CONTEXT_TARGET_UNAVAILABLE",
  RECIPE_REQUIRED: "CHANNEL_HUB_CONTEXT_RECIPE_REQUIRED",
  CAPACITY_EXCEEDED: "CHANNEL_HUB_CONTEXT_CAPACITY_EXCEEDED",
  MALFORMED_PROJECTION: "CHANNEL_HUB_CONTEXT_MALFORMED_PROJECTION",
  UNAVAILABLE: "CHANNEL_HUB_CONTEXT_UNAVAILABLE",
});

export class ChannelHubContextError extends Error {
  constructor(code, httpStatus, message) {
    super(message);
    this.name = "ChannelHubContextError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function contextError(code, httpStatus, message) {
  return new ChannelHubContextError(code, httpStatus, message);
}
