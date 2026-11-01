export const RELIABLE_SEND_DB_CODE = Object.freeze({
  IDEMPOTENCY_CONFLICT: "R4A01",
  AUTHORITY_DENIED: "R4A02",
  INVALID: "R4A03",
  // PLATFORM-SWEEP 25 (review R4): the action was committed and its receipt was later deleted with its message.
  COMMITTED_UNAVAILABLE: "R4A04",
});
