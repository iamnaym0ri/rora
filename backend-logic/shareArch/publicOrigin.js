/**
 * Where a link Rora hands to a human points.
 *
 * WHY THIS IS ITS OWN MODULE. The same eight-line env chain was written three
 * times — `shareService.publicSiteOrigin`, `shareController.frontendOrigin`,
 * and, in a shorter and DIFFERENT form, the Verse invite endpoint, which read
 * `FRONTEND_URL` alone. An environment that sets `PUBLIC_SITE_URL` but not
 * `FRONTEND_URL` therefore produced absolute share links and RELATIVE invite
 * links: `/join/<token>`, which is a working route and a useless thing to paste
 * into a message.
 *
 * The chain itself is unchanged; only the number of copies is.
 */

const ENV_KEYS = [
  "PUBLIC_SHARE_BASE_URL",
  "PUBLIC_SITE_URL",
  "FRONTEND_ORIGIN",
  "FRONTEND_URL",
];

/** The configured public origin, or `""` when none is set. */
export function publicSiteOrigin() {
  for (const key of ENV_KEYS) {
    const raw = String(process.env[key] || "").trim();
    if (raw) return raw.replace(/\/+$/, "");
  }
  return "";
}

/**
 * The origin for a link built while serving `req`.
 *
 * Falls back to the REQUEST's own origin when nothing is configured, because a
 * relative link is not a link anyone can send. The fallback is deliberately
 * narrow — the `Origin` header only, never `Referer`, never `Host` — and it is
 * only reached when every configured variable is empty, which in a deployed
 * environment means a misconfiguration rather than a request Rora should trust.
 *
 * @param {import("express").Request} [req]
 */
export function linkOriginForRequest(req) {
  const configured = publicSiteOrigin();
  if (configured) return configured;

  const origin = String(req?.headers?.origin || "").trim();
  if (!origin) return "";
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return "";
  }
}

/**
 * Join an origin and an absolute path. Returns the bare path when no origin is
 * resolvable, which is the old behaviour and still better than a mangled URL.
 */
export function absoluteLink(origin, path) {
  const cleanPath = String(path || "");
  if (!origin) return cleanPath;
  return `${String(origin).replace(/\/+$/, "")}${cleanPath.startsWith("/") ? "" : "/"}${cleanPath}`;
}
