// Command Panel V2, Phase 3 — fire-and-forget typed-result observation.
// Phase 4 adds the one read boundary used by every panel section. It returns
// the server's value envelopes without flattening them: `ok: 0`,
// `unavailable`, and `not_applicable` remain observably different values.

export const OPERATIONAL_TELEMETRY_SCOPES = Object.freeze(["analytics", "diagnostics"]);
export const OPERATIONAL_TELEMETRY_WINDOWS = Object.freeze(["24h", "7d", "30d", "all"]);

const READ_ERROR_MESSAGES = Object.freeze({
  permission_denied: "You do not have permission to read this telemetry.",
  no_active_recipe: "This Verse has no active recipe telemetry scope.",
  rate_limited: "Telemetry is being refreshed too often. Try again shortly.",
  invalid_response: "Telemetry returned an invalid response.",
  read_failed: "Telemetry could not be read right now.",
});

export class OperationalTelemetryReadError extends Error {
  constructor(reason = "read_failed", message = null, { status = null, traceId = null } = {}) {
    super(message || READ_ERROR_MESSAGES[reason] || READ_ERROR_MESSAGES.read_failed);
    this.name = "OperationalTelemetryReadError";
    this.reason = reason;
    this.status = status;
    this.traceId = traceId;
  }
}

function telemetryReadReason(error) {
  const status = Number(error?.response?.status || 0);
  if (status === 401 || status === 403) return "permission_denied";
  if (status === 409) return "no_active_recipe";
  if (status === 429) return "rate_limited";
  return "read_failed";
}

export async function readOperationalTelemetry({
  transport,
  verseId,
  scope = "analytics",
  window = "7d",
} = {}) {
  if (!transport?.get || !verseId) {
    throw new OperationalTelemetryReadError("read_failed");
  }
  const resolvedScope = OPERATIONAL_TELEMETRY_SCOPES.includes(scope) ? scope : "analytics";
  const resolvedWindow = OPERATIONAL_TELEMETRY_WINDOWS.includes(window) ? window : "7d";
  try {
    const response = await transport.get(
      `/verses/${encodeURIComponent(String(verseId))}/operational-telemetry`,
      { params: { scope: resolvedScope, window: resolvedWindow } },
    );
    const telemetry = response?.data?.telemetry;
    if (!telemetry || typeof telemetry !== "object" || !Array.isArray(telemetry.rows)) {
      throw new OperationalTelemetryReadError("invalid_response", null, {
        status: response?.status || null,
        traceId: response?.data?.traceId || null,
      });
    }
    return telemetry;
  } catch (error) {
    if (error instanceof OperationalTelemetryReadError) throw error;
    const reason = telemetryReadReason(error);
    const serverMessage = typeof error?.response?.data?.error === "string"
      ? error.response.data.error.trim()
      : "";
    throw new OperationalTelemetryReadError(reason, serverMessage || null, {
      status: error?.response?.status || null,
      traceId: error?.response?.data?.traceId || null,
    });
  }
}
//
// The backend endpoint always responds as an accepted telemetry intake after
// authorization. A network/store failure must never become a second command
// result or alter focus/overlay behavior, so this helper deliberately resolves
// to null on every failure.
export function emitCommandResultTelemetry({ transport, verseId, result, durationMs = null } = {}) {
  if (!transport?.post || !verseId || !result?.commandId || !result?.correlationId || !result?.state) {
    return Promise.resolve(null);
  }
  try {
    return Promise.resolve(transport.post(
      `/verses/${encodeURIComponent(String(verseId))}/operational-telemetry/command-results`,
      {
        commandId: result.commandId,
        intent: result.intent,
        correlationId: result.correlationId,
        state: result.state,
        reason: result.reason || null,
        durationMs: Number.isFinite(Number(durationMs)) ? Math.max(0, Math.round(Number(durationMs))) : undefined,
      },
      { roraQuietTelemetry: true },
    )).catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}
