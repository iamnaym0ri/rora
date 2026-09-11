export const DESIGN_STUDIO_BINDING_MESSAGES = Object.freeze({
  invalid_request: "The binding operation is invalid.",
  not_found: "Verse not found.",
  predefined_verse: "Predefined Verses cannot be bound.",
  inactive_verse: "The Verse is not active.",
  pinned_legacy: "The Verse does not have canonical Config Core authority.",
  missing_recipe_instance: "The Verse has no active recipe instance.",
  ambiguous_recipe_instance: "The Verse has more than one active recipe instance.",
  incompatible_recipe_instance: "The active recipe instance is not eligible for this registered contract.",
  unknown_contract: "The requested contract is not an exact production-registered contract.",
  stale_contract: "The expected contract hash does not match the current binding.",
  invalid_binding_state: "The stored Design Studio binding state is invalid.",
  transition_forbidden: "That binding lifecycle transition is forbidden.",
  dormant_overrides_ack_required: "Compatible dormant presentation overrides require explicit acknowledgement.",
  incompatible_presentation_state: "Durable presentation overrides are incompatible with the target contract.",
  mutation_conflict: "The binding changed concurrently; inspect and retry.",
  dependency_unavailable: "The binding authority is temporarily unavailable.",
});

export class DesignStudioBindingError extends Error {
  constructor(code, detail = null) {
    super(DESIGN_STUDIO_BINDING_MESSAGES[code] || code);
    this.name = "DesignStudioBindingError";
    this.code = code;
    this.detail = detail;
  }

  toPublic() {
    return Object.freeze({
      code: this.code,
      message: DESIGN_STUDIO_BINDING_MESSAGES[this.code] || this.message,
    });
  }
}
