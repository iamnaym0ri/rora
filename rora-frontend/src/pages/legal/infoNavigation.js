import { normalizeNextPath } from "../../main/utils/authNext.js";

export function isInfoPath(path = "") {
  return /^\/(?:terms|privacy|contact|community-guidelines|child-safety|takedown-request|delete-account|legal\/(?:history|upcoming))\/?$/.test(path);
}

export function infoOrigin(location) {
  const origin = location.state?.infoOrigin;
  if (!origin || typeof origin.pathname !== "string" || isInfoPath(origin.pathname)) return null;
  const path = `${origin.pathname}${origin.search || ""}${origin.hash || ""}`;
  return normalizeNextPath(path) === path ? { ...origin, search: origin.search || "", hash: origin.hash || "" } : null;
}

export function infoFallback(location, fallback = "/login") {
  const legacy = new URLSearchParams(location.search).get("from");
  return normalizeNextPath(location.state?.infoFallback)
    || ({ register: "/register", "register-complete": "/register/complete", settings: "/settings" })[legacy]
    || fallback;
}
