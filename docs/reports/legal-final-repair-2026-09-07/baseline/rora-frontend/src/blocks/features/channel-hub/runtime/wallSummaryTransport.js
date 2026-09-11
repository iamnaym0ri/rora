import axios from "../../../../axios.jsx";
import { parseWallSummaryPayload, WallSummaryContractError } from "./wallSummaryContract.js";

const RETRY_AFTER_MAX_MS = 30_000;

function retryAfterMs(value, nowMs = Date.now()) {
  if (value == null || value === "") return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(RETRY_AFTER_MAX_MS, Math.round(seconds * 1000));
  }
  const dateMs = Date.parse(String(value));
  if (!Number.isFinite(dateMs)) return null;
  return Math.min(RETRY_AFTER_MAX_MS, Math.max(0, dateMs - nowMs));
}

export class WallSummaryTransportError extends Error {
  constructor({ status = 0, code = "WALL_SUMMARY_NETWORK_ERROR", retryAfter = null, aborted = false } = {}) {
    super(aborted ? "Wall summary request aborted" : "Wall summary request failed");
    this.name = "WallSummaryTransportError";
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfter;
    this.aborted = aborted;
    this.isNetwork = status === 0 && !aborted;
  }
}

export async function fetchWallSummary({ verseId, limit = 30, cursor = null, signal } = {}) {
  try {
    const response = await axios.get(`/verses/${verseId}/channel-hub/wall-summary`, {
      params: {
        limit,
        ...(cursor != null ? { cursor } : {}),
      },
      signal,
    });
    return parseWallSummaryPayload(response.data, { verseId });
  } catch (error) {
    if (error instanceof WallSummaryContractError) {
      throw new WallSummaryTransportError({ status: 503, code: error.code });
    }
    const aborted = signal?.aborted === true || error?.code === "ERR_CANCELED" || error?.name === "CanceledError";
    const status = Number(error?.response?.status || 0);
    throw new WallSummaryTransportError({
      status,
      code: String(error?.response?.data?.code || (aborted ? "WALL_SUMMARY_ABORTED" : "WALL_SUMMARY_NETWORK_ERROR")),
      retryAfter: retryAfterMs(error?.response?.headers?.["retry-after"]),
      aborted,
    });
  }
}

export const __test = Object.freeze({ retryAfterMs });

