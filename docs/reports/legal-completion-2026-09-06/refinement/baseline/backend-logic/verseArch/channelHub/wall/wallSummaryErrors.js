export const CHANNEL_HUB_WALL_ERROR_CODES = Object.freeze({
  INVALID_REQUEST: "CHANNEL_HUB_WALL_INVALID_REQUEST",
  INVALID_CURSOR: "CHANNEL_HUB_WALL_INVALID_CURSOR",
  TARGET_UNAVAILABLE: "CHAT_TARGET_UNAVAILABLE",
  ACCESS_DENIED: "CHAT_ACCESS_DENIED",
  RECIPE_REQUIRED: "CHANNEL_HUB_RECIPE_REQUIRED",
  CAPACITY_EXCEEDED: "CHANNEL_HUB_WALL_CAPACITY_EXCEEDED",
  CONTRACT_INVALID: "CHANNEL_HUB_WALL_CONTRACT_INVALID",
  UNAVAILABLE: "CHANNEL_HUB_WALL_UNAVAILABLE",
});

export class ChannelHubWallSummaryError extends Error {
  constructor(code, httpStatus, message) {
    super(message);
    this.name = "ChannelHubWallSummaryError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function wallSummaryError(code, httpStatus, message) {
  return new ChannelHubWallSummaryError(code, httpStatus, message);
}
