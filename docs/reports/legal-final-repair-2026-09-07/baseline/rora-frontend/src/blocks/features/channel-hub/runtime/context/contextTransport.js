import axios from "../../../../../axios.jsx";
import {
  ChannelHubContextContractError,
  parseChannelHubContextPayload,
} from "./contextContract.js";

const ENDPOINT = Object.freeze({
  people: "people",
  material: "material",
  reference: "references",
});
const MAX_RETRY_AFTER_MS = 30_000;

function retryAfterMs(value, nowMs = Date.now()) {
  if (value == null || value === "") return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.round(seconds * 1_000));
  }
  const date = Date.parse(String(value));
  return Number.isFinite(date)
    ? Math.min(MAX_RETRY_AFTER_MS, Math.max(0, date - nowMs))
    : null;
}

export class ChannelHubContextTransportError extends Error {
  constructor({
    status = 0,
    code = "CHANNEL_HUB_CONTEXT_NETWORK_ERROR",
    retryAfter = null,
    aborted = false,
  } = {}) {
    super(aborted ? "Channel Hub context request aborted" : "Channel Hub context request failed");
    this.name = "ChannelHubContextTransportError";
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfter;
    this.aborted = aborted;
    this.isNetwork = status === 0 && !aborted;
  }
}

export async function fetchChannelHubContext({
  pane,
  verseId,
  roomId = null,
  channelId = null,
  limit = 40,
  cursor = null,
  signal,
} = {}) {
  const suffix = ENDPOINT[pane];
  if (!suffix) throw new ChannelHubContextTransportError({ status: 400, code: "INVALID_CONTEXT_PANE" });
  try {
    const response = await axios.get(`/verses/${verseId}/channel-hub/context/${suffix}`, {
      params: {
        limit,
        ...(pane === "people" ? {} : { roomId, channelId }),
        ...(cursor != null ? { cursor } : {}),
      },
      signal,
    });
    return parseChannelHubContextPayload(pane, response.data, { verseId, roomId, channelId });
  } catch (error) {
    if (error instanceof ChannelHubContextContractError) {
      throw new ChannelHubContextTransportError({
        status: 503,
        code: error.code,
      });
    }
    if (error instanceof ChannelHubContextTransportError) throw error;
    const aborted = signal?.aborted === true
      || error?.code === "ERR_CANCELED"
      || error?.name === "CanceledError";
    const status = Number(error?.response?.status || 0);
    throw new ChannelHubContextTransportError({
      status,
      code: String(
        error?.response?.data?.code
        || (aborted ? "CHANNEL_HUB_CONTEXT_ABORTED" : "CHANNEL_HUB_CONTEXT_NETWORK_ERROR"),
      ),
      retryAfter: retryAfterMs(error?.response?.headers?.["retry-after"]),
      aborted,
    });
  }
}

export const __test = Object.freeze({ retryAfterMs });
