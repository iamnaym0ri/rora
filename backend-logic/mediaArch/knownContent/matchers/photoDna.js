// PHOTODNA SLOT (Microsoft PhotoDNA; the owner's application is pending)
// ============================================================================
// A registered slot, not an integration: there is NO endpoint code here, and
// none is written until the owner has approval and the official documentation
// (coordinator note §3). The slot conforms to the matcher interface so the
// registry, the aggregation and the contract tests already include it.
//
// It is never `enabled`. If its configuration names are present before an
// adapter exists, the slot reports `configured_not_implemented` in /health and
// still contributes nothing: an unimplemented matcher can neither clear nor
// block an upload, and the stage keeps deciding on the matchers that exist
// (zero real matchers = hold).
import { MATCH_STATUS, KNOWN_CONTENT_ENV } from "../contract.js";

export const PHOTODNA_ID = "photodna";

export function photoDnaSlotState(env = process.env) {
  const named = [KNOWN_CONTENT_ENV.PHOTODNA_SUBSCRIPTION_KEY, KNOWN_CONTENT_ENV.PHOTODNA_ENDPOINT]
    .some((name) => String(env?.[name] || "").trim().length > 0);
  return named ? "configured_not_implemented" : "not_configured";
}

export function createPhotoDnaMatcher({ env = process.env } = {}) {
  const slotState = photoDnaSlotState(env);
  return Object.freeze({
    id: PHOTODNA_ID,
    enabled: false,
    slotState,
    async match() {
      return { status: MATCH_STATUS.ERROR, provider: PHOTODNA_ID, reason: "not_implemented", matchRef: null, attempts: 0, latencyMs: 0 };
    },
  });
}
