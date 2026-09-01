import { api } from "./api.js";

// Exchange password + TOTP for a short-lived step-up token. This token is an
// input to execution-intent issuance, never direct mutation authorization. It
// is single-use; a fresh step-up is required for each protected action.
export async function obtainStepUpToken({ password, totpCode }) {
  const response = await api.post(
    "/auth/step-up",
    { password, totpCode },
    { suppressUnauthorized: true },
  );
  if (!response?.stepUpToken) {
    throw new Error("Step-up verification failed");
  }
  return response.stepUpToken;
}

// Exchange a fresh password+TOTP proof for a one-use authorization bound to
// the exact destructive action, target, and scope the operator reviewed.
export async function obtainExecutionIntent({
  password,
  totpCode,
  action,
  targetType = null,
  targetId = null,
  scope = {},
  previewPayload,
}) {
  const stepUpToken = await obtainStepUpToken({ password, totpCode });
  const response = await api.post("/auth/execution-intent/issue", {
    stepUpToken,
    action,
    targetType,
    targetId,
    scope,
    previewPayload,
  });
  if (!response?.intentToken) throw new Error("Execution intent issuance failed");
  return response.intentToken;
}
