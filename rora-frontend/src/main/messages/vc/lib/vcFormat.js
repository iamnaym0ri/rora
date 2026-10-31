const FRIENDLY_STATUS = {
  idle: "Idle",
  connecting: "Connecting",
  connected: "Connected",
  disconnected: "Disconnected",
  error: "Error",
};

const FRIENDLY_ERROR = {
  call_not_allowed: "This call isn't available.",
  provider_not_configured: "Voice provider not configured.",
  not_participant: "Join the call to get access.",
  membership_failed: "You do not have access to this thread.",
  not_host: "Only the host can end the call.",
  internal_error: "Call service is unavailable right now.",
};

// Only the published policy refusal ends admission. Provider outages and
// unrelated 403s retain their existing recovery behavior.
export function isCallAdmissionRefused(error) {
  return error?.response?.status === 403 && error.response.data?.code === 'call_not_allowed';
}

export function normalizeCallFailure(error, fallbackMessage = "Call request failed.") {
  const payload = error?.response?.data || {};
  const rawCode = payload?.code || payload?.status || "";
  const code = String(rawCode || "").trim().toLowerCase();
  const fallback = String(
    payload?.error || payload?.message || error?.message || fallbackMessage
  ).trim() || fallbackMessage;

  return {
    code,
    message: FRIENDLY_ERROR[code] || fallback,
    raw: payload,
  };
}

export function noticeFromTokenStatus(status, fallbackMessage = "") {
  const key = String(status || "").trim().toLowerCase();
  if (!key) return fallbackMessage;
  if (key === "ready") return "Voice room ready.";
  if (FRIENDLY_ERROR[key]) return FRIENDLY_ERROR[key];
  return fallbackMessage || key;
}

export function formatRoomStatus(status) {
  const key = String(status || "").trim().toLowerCase();
  return FRIENDLY_STATUS[key] || "Unknown";
}

export function formatParticipantIdentity(identity, isLocal = false) {
  if (isLocal) return "You";
  const raw = String(identity || "").trim();
  if (!raw) return "Guest";
  if (raw.startsWith("user:")) return `User ${raw.slice(5)}`;
  if (raw.startsWith("sub:")) return `Verse ${raw.slice(4)}`;
  return raw;
}

