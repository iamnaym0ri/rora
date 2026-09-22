/**
 * What this build tells the server about itself.
 *
 * Mirrors `backend-logic/roraArch/contracts/installedClient.js`. The header is
 * a compatibility hint and never a claim of permission: the server decides
 * every account, session and Verse question independently, and declaring a
 * capability only ever means "this binary knows how to render that".
 *
 * A bundled app cannot be updated on demand, so the server has to be able to
 * tell that this build predates a recipe and answer with an update state
 * instead of letting it mangle a payload it does not understand.
 *
 * The web client is served with the server and is always current, so it sends
 * nothing at all — an absent header is the ordinary, fully-supported case.
 */

/** Bumped when the mobile request/response contract changes shape. */
export const MOBILE_CONTRACT_REVISION = 1;

/**
 * Recipe families this build ships renderers for.
 *
 * Declared as families rather than exact recipe ids so a new layout inside a
 * known family does not falsely read as unsupported. Add an entry here only
 * when the renderers actually exist in this bundle.
 */
export const SUPPORTED_RECIPE_FAMILIES = Object.freeze([
  "editorial_journal",
  "gallery_showcase",
  "chat_community",
]);

export const CLIENT_HEADER = "X-Rora-Client";

/**
 * Build the header value, or null when there is nothing worth declaring.
 *
 * Returns null on web so the request goes out exactly as it always has.
 */
export function buildInstalledClientHeader({ platform, appVersion, build } = {}) {
  const safePlatform = ["ios", "android"].includes(String(platform || "").toLowerCase())
    ? String(platform).toLowerCase()
    : null;
  if (!safePlatform) return null;

  const fields = [`platform=${safePlatform}`];
  const version = String(appVersion || "").trim();
  if (/^\d{1,4}(\.\d{1,4}){0,2}$/.test(version)) {
    const stamp = String(build || "").trim();
    fields.push(`app=${version}${/^[a-zA-Z0-9.-]{1,32}$/.test(stamp) ? `+${stamp}` : ""}`);
  }
  fields.push(`contract=${MOBILE_CONTRACT_REVISION}`);
  fields.push(`caps=${SUPPORTED_RECIPE_FAMILIES.join(",")}`);

  const value = fields.join("; ");
  // The server ignores an over-long header outright, which would lose the
  // declaration entirely. Better to send nothing than to send something the
  // server will discard.
  return value.length <= 512 ? value : null;
}
