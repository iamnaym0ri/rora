import axios from "../../../../../axios.jsx";
import { DockContractError, parseDockProjection } from "./dockContract.js";

export class DockTransportError extends Error {
  constructor({ status = 0, code = "DOCK_NETWORK_ERROR", aborted = false } = {}) {
    super(aborted ? "Live dock request aborted" : "Live dock request failed");
    this.name = "DockTransportError";
    this.status = status;
    this.code = code;
    this.aborted = aborted;
    this.isNetwork = status === 0 && !aborted;
  }
}

export async function fetchDockProjection({
  verseId,
  roomId,
  channelId,
  signal,
} = {}) {
  try {
    const response = await axios.get(`/verses/${verseId}/channel-hub/dock`, {
      params: { roomId, channelId },
      signal,
    });
    return parseDockProjection(response.data, { verseId, roomId, channelId });
  } catch (error) {
    if (error instanceof DockContractError) {
      throw new DockTransportError({ status: 503, code: error.code });
    }
    const aborted = signal?.aborted === true
      || error?.code === "ERR_CANCELED"
      || error?.name === "CanceledError";
    throw new DockTransportError({
      status: Number(error?.response?.status || 0),
      code: String(error?.response?.data?.code || (aborted ? "DOCK_ABORTED" : "DOCK_NETWORK_ERROR")),
      aborted,
    });
  }
}
