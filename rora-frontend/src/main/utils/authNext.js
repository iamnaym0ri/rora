import { getSafeNavigationTarget, toClientPath, navigationBaseUrl } from "./safeNavigation.js";

export function getCurrentClientPath() {
  if (typeof window === "undefined") return "/";
  const pathname = String(window.location?.pathname || "/");
  const search = String(window.location?.search || "");
  const hash = String(window.location?.hash || "");
  return `${pathname}${search}${hash}` || "/";
}

export function normalizeNextPath(rawValue, fallback = "") {
  if (typeof window === "undefined") return fallback;

  const raw = String(rawValue || "").trim();
  if (!raw) return fallback;

  const safeTarget = getSafeNavigationTarget(raw, {
    allowExternal: false,
    requireSameOrigin: true,
  });
  if (!safeTarget || safeTarget.sameOrigin !== true) return fallback;

  const nextPath = toClientPath(safeTarget);
  if (!nextPath.startsWith("/")) return fallback;

  return nextPath;
}

export function withNextQuery(pathname = "", nextValue = "") {
  const basePath = String(pathname || "").trim() || "/";
  const normalizedNext = normalizeNextPath(nextValue, "");
  if (!normalizedNext) return basePath;

  if (typeof window === "undefined") {
    const separator = basePath.includes("?") ? "&" : "?";
    return `${basePath}${separator}next=${encodeURIComponent(normalizedNext)}`;
  }

  const target = new URL(basePath, navigationBaseUrl());
  target.searchParams.set("next", normalizedNext);
  return toClientPath(target);
}
