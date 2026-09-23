import axios from "../../axios.jsx";
import { AUTH_PROVIDER_FLAGS } from "./authProviders.js";
import { normalizeProviderAvailability, visibleAuthProviders as decide } from "../contracts/authProviderVisibility.js";

let availabilityPromise = null;

/**
 * The server's word on provider readiness, cached per page load. A failed call
 * resolves to "unresolved" rather than throwing: the screen then offers only
 * the providers that are live by default (see the contract).
 */
export async function loadAuthProviderAvailability() {
  if (availabilityPromise) return availabilityPromise;
  availabilityPromise = axios
    .get("/rora/main/auth/providers", { withCredentials: false, headers: { "Cache-Control": "no-cache" } })
    // Only a real projection counts as an answer: a body without `providers`
    // (an older backend, a proxy page) leaves the screen on its defaults.
    .then((response) => {
      const data = response?.data;
      const answered = Boolean(data && typeof data === "object" && data.providers && typeof data.providers === "object");
      return answered ? { resolved: true, providers: normalizeProviderAvailability(data) } : { resolved: false, providers: null };
    })
    .catch(() => ({ resolved: false, providers: null }));
  return availabilityPromise;
}

/** The providers to render, in order, for this build and this server answer. */
export function visibleAuthProviders(availability, flags = AUTH_PROVIDER_FLAGS) {
  return decide(availability, flags);
}

/** Test seam. */
export function resetAuthProviderAvailability() {
  availabilityPromise = null;
}
