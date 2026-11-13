import axios from "../../axios.jsx";
import { AUTH_PROVIDER_FLAGS } from "./authProviders.js";
import {
  authProviderButtons as decideButtons,
  decodeRememberedProviders,
  encodeRememberedProviders,
  normalizeProviderAvailability,
  visibleAuthProviders as decide,
} from "../contracts/authProviderVisibility.js";

// Release 2.2.17 (owner item 26): the last answer, so a reload starts with every button in place.
const REMEMBERED_PROVIDERS_KEY = "rora:auth:providers:v1";

let availabilityPromise = null;

/** The last server answer this device saw, or null on a first-ever load (or when storage is off). */
export function getRememberedAuthProviderAvailability() {
  try {
    return decodeRememberedProviders(window.localStorage.getItem(REMEMBERED_PROVIDERS_KEY));
  } catch {
    return null;
  }
}

function rememberAuthProviderAvailability(availability) {
  const encoded = encodeRememberedProviders(availability);
  if (!encoded) return;
  try { window.localStorage.setItem(REMEMBERED_PROVIDERS_KEY, encoded); } catch { /* Storage can be disabled. */ }
}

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
      const result = answered ? { resolved: true, providers: normalizeProviderAvailability(data) } : { resolved: false, providers: null };
      rememberAuthProviderAvailability(result);
      return result;
    })
    .catch(() => ({ resolved: false, providers: null }));
  return availabilityPromise;
}

/** The providers to render, in order, for this build and this server answer. */
export function visibleAuthProviders(availability, flags = AUTH_PROVIDER_FLAGS) {
  return decide(availability, flags);
}

/** The buttons to render and whether they are still a reserved, invisible placeholder (no answer yet). */
export function authProviderButtons(availability, flags = AUTH_PROVIDER_FLAGS) {
  return decideButtons(availability, flags);
}

/** Test seam. */
export function resetAuthProviderAvailability() {
  availabilityPromise = null;
}
