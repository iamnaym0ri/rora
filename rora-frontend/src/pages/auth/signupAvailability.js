import axios from "../../axios.jsx";

export const WAITLIST_URL_FALLBACK =
  String(import.meta.env.VITE_WAITLIST_URL || "").trim() || "https://join.rorasocial.com";

let signupAvailabilityPromise = null;

function normalizeSignupAvailability(payload) {
  return {
    mode: payload?.mode === "waitlist_only" ? "waitlist_only" : "public",
    waitlistUrl: String(payload?.waitlistUrl || "").trim() || WAITLIST_URL_FALLBACK,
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
    .catch(() => ({
      mode: "public",
      waitlistUrl: WAITLIST_URL_FALLBACK,
    }))
    .finally(() => {
      signupAvailabilityPromise = null;
    });

  return signupAvailabilityPromise;
}
