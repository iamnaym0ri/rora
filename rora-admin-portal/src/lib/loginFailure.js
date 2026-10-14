export const LOGIN_ATTEMPTS_PAUSED = "Sign-in attempts paused after repeated credential failures.";

// The stage matters: a failed session read after an accepted POST does not
// mean the operator's credentials were rejected. Never display raw provider
// errors at the gate or spend a credential-failure budget on an outage.
export function describeLoginFailure(error, stage = error?.loginStage) {
  if (error?.code === "local_login_limit") {
    return { message: LOGIN_ATTEMPTS_PAUSED, credentialFailure: false };
  }
  if (error?.code === "database_unavailable") {
    return {
      message: stage === "session"
        ? "Sign-in was accepted, but database trouble is preventing session verification. Please try again shortly."
        : "Rora's database is temporarily unavailable. Please try again shortly.",
      credentialFailure: false,
    };
  }
  if (stage === "credentials" && error?.status === 401) {
    return { message: "Invalid credentials.", credentialFailure: true };
  }
  if (error?.code === "csrf_invalid") {
    return { message: "Sign-in verification expired. Please try again.", credentialFailure: false };
  }
  if (error?.status === 429) {
    return { message: "Too many sign-in attempts. Please wait before trying again.", credentialFailure: false };
  }
  if (stage === "session") {
    const message = !Number.isFinite(error?.status)
      ? "Sign-in was accepted, but the connection failed while verifying the session."
      : error.status === 401
        ? "Sign-in was accepted, but the session could not be confirmed."
        : "Sign-in was accepted, but session verification is temporarily unavailable.";
    return { message, credentialFailure: false };
  }
  if (stage === "session-check" && Number.isFinite(error?.status)) {
    return { message: "Session verification is temporarily unavailable. Please try again shortly.", credentialFailure: false };
  }
  if (!Number.isFinite(error?.status)) {
    return { message: "Unable to reach the sign-in service. Please try again shortly.", credentialFailure: false };
  }
  return { message: "Sign-in is temporarily unavailable. Please try again shortly.", credentialFailure: false };
}
