export const DESIGN_STUDIO_MESSAGES = Object.freeze({
  design_studio_unavailable: "Design Studio is not available for this Verse.",
  forbidden: "Only the active Verse owner may use Design Studio.",
  not_found: "Verse not found.",
  invalid_request: "The Design Studio request is invalid.",
  invalid_idempotency_key: "A stable idempotency key (UUID) is required.",
  idempotency_conflict: "This Apply key was already used for different changes.",
  stale_revision: "The design changed elsewhere. Refresh Design Studio and retry.",
  stale_binding: "This Design Studio contract changed. Close and reopen Design Studio.",
  invalid_target: "The selected design target is no longer available.",
  invalid_resource: "The selected image Resource is not available.",
  invalid_presentation_state: "The stored presentation state could not be verified.",
  rate_limited: "Too many Design Studio requests. Please slow down.",
  dependency_unavailable: "Design Studio is temporarily unavailable. Please try again.",
});

const STATUS = Object.freeze({
  design_studio_unavailable: 409,
  forbidden: 403,
  not_found: 404,
  invalid_request: 400,
  invalid_idempotency_key: 400,
  idempotency_conflict: 409,
  stale_revision: 409,
  stale_binding: 409,
  invalid_target: 409,
  invalid_resource: 409,
  invalid_presentation_state: 409,
  rate_limited: 429,
  dependency_unavailable: 503,
});

export class DesignStudioError extends Error {
  constructor(code, message, { detail = null, httpStatus = null } = {}) {
    super(message || DESIGN_STUDIO_MESSAGES[code] || code);
    this.name = "DesignStudioError";
    this.code = code;
    this.detail = detail;
    this.httpStatus = httpStatus || STATUS[code] || 400;
  }

  toPublic() {
    return {
      code: this.code,
      message: DESIGN_STUDIO_MESSAGES[this.code] || this.message,
    };
  }
}
