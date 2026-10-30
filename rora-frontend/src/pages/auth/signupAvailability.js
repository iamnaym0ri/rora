import axios from "../../axios.jsx";
import { signupCountryUnavailable, signupGateFailure } from './signupGates.js';

export const WAITLIST_URL_FALLBACK =
  String(import.meta.env.VITE_WAITLIST_URL || "").trim() || "https://join.rorasocial.com";

let signupAvailabilityPromise = null;

function normalizeSignupAvailability(payload) {
  return {
    mode: payload?.mode === "waitlist_only" ? "waitlist_only" : "public",
    waitlistUrl: String(payload?.waitlistUrl || "").trim() || WAITLIST_URL_FALLBACK,
    available: !signupCountryUnavailable(payload),
    ...(signupCountryUnavailable(payload) ? { code: 'country_not_available' } : {}),
  };
}

export function getCachedSignupAvailability() {
  return null;
}

export async function loadSignupAvailability() {
  if (signupAvailabilityPromise) return signupAvailabilityPromise;

  signupAvailabilityPromise = axios
    .get("/rora/main/auth/signup/mode", {
      withCredentials: false,
      params: { _: Date.now() },
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    })
    .then((response) => normalizeSignupAvailability(response?.data || {}))
    .catch(error => ({
      mode: "public",
      waitlistUrl: WAITLIST_URL_FALLBACK,
      ...(signupGateFailure(error) === 'country_not_available' ? { available: false, code: 'country_not_available' } : {}),
    }))
    .finally(() => {
      signupAvailabilityPromise = null;
    });

  return signupAvailabilityPromise;
}
