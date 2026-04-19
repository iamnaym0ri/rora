import axios from "../../axios.jsx";

const SIGNUP_AVAILABILITY_CACHE_KEY = "rora:auth:signup-availability:v1";

export const WAITLIST_URL_FALLBACK =
  String(import.meta.env.VITE_WAITLIST_URL || "").trim() || "https://join.rorasocial.com";

let signupAvailabilityCache = null;
let signupAvailabilityPromise = null;

function normalizeSignupAvailability(payload) {
  return {
    mode: payload?.mode === "waitlist_only" ? "waitlist_only" : "public",
    waitlistUrl: String(payload?.waitlistUrl || "").trim() || WAITLIST_URL_FALLBACK,
  };
}

function readSignupAvailabilityStorage() {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(SIGNUP_AVAILABILITY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return normalizeSignupAvailability(parsed);
  } catch {
    return null;
  }
}

function writeSignupAvailabilityStorage(payload) {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(
      SIGNUP_AVAILABILITY_CACHE_KEY,
      JSON.stringify(normalizeSignupAvailability(payload)),
    );
  } catch {
    // Ignore storage failures.
  }
}

export function getCachedSignupAvailability() {
  if (signupAvailabilityCache) return signupAvailabilityCache;

  const stored = readSignupAvailabilityStorage();
  if (!stored) return null;

  signupAvailabilityCache = stored;
  return stored;
}

export async function loadSignupAvailability({ force = false } = {}) {
  if (!force) {
    const cached = getCachedSignupAvailability();
    if (cached) return cached;
    if (signupAvailabilityPromise) return signupAvailabilityPromise;
  }

  signupAvailabilityPromise = axios
    .get("/rora/main/auth/signup/mode", {
      withCredentials: false,
    })
    .then((response) => normalizeSignupAvailability(response?.data || {}))
    .catch(() => ({
      mode: "public",
      waitlistUrl: WAITLIST_URL_FALLBACK,
    }))
    .then((payload) => {
      signupAvailabilityCache = payload;
      writeSignupAvailabilityStorage(payload);
      return payload;
    })
    .finally(() => {
      signupAvailabilityPromise = null;
    });

  return signupAvailabilityPromise;
}
