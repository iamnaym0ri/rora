export function getPortalBasePath() {
  if (typeof window === "undefined") return "";

  const injected = String(window.__RORA_PORTAL_BASE_PATH__ || "").trim();
  if (injected && injected !== "__RORA_PORTAL_BASE_PATH__") {
    return injected.replace(/\/+$/, "");
  }

  const match = String(window.location?.pathname || "").match(/^\/p\/[^/]+/);
  return match ? match[0] : "";
}

export function buildPortalUrl(pathname = "", query = {}) {
  const path = String(pathname || "").trim();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const basePath = getPortalBasePath();
  const url = new URL(`${basePath}${normalizedPath}`, window.location.origin);

  Object.entries(query || {}).forEach(([key, value]) => {
    if (value === null || value === undefined || value === "") return;
    url.searchParams.set(key, String(value));
  });

  return url;
}
