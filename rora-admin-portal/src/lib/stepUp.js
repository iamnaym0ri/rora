import { api } from "./api.js";

// Exchange password + TOTP for a short-lived step-up token. The caller is
// responsible for attaching `stepUpToken` to the follow-up request body. The
// token is single-use; a fresh step-up is required for each protected action.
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
