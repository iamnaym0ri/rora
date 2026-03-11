export function getBackendBaseUrl() {
  const envBase = String(import.meta.env.VITE_BACKEND_URL || "").trim();
  if (envBase) return envBase.replace(/\/+$/, "");

  if (typeof window !== "undefined" && window.location?.origin) {
    return String(window.location.origin).replace(/\/+$/, "");
  }

  return "";
}

export function buildBackendUrl(pathname = "") {
  const path = String(pathname || "").trim();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getBackendBaseUrl();
  if (!base) return normalizedPath;
  return `${base}${normalizedPath}`;
}
