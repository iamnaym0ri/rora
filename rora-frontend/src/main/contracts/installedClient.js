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

/**
 * The recipe keys those families' Verses are actually stored with.
 *
 * The template compiler persists `manifest.recipe.key` as the short recipe id
 * (`backend-logic/verseArch/templateCompiler/compiler.cjs`: `reader`,
 * `showcase_wall`, `channel_hub`), not as `family.recipe`, so declaring the
 * families alone left every Reader, Showcase and Channel Hub Verse at "Update
 * needed" in the app, with its writes refused (8B Main closure, found by the
 * iMac, confirmed on the A16). Creation-retired recipes (Collection Atlas,
 * Discovery Loop, Hearth, Open Hours) are not declared and stay unsupported.
 */
export const SUPPORTED_RECIPE_KEYS = Object.freeze([
  "reader",
  "showcase_wall",
  "channel_hub",
]);

export const CLIENT_HEADER = "X-Rora-Client";

/**
 * Non-recipe capabilities this build understands. `dm-media-admission-1`: the
 * Messages screen renders `_moderation.admission` (checking / awaiting review
 * / refused) and calls the operation cancel route (media-safety contract).
 * The server matches recipes only against recipe keys, so these extra tokens
 * never make a recipe look supported.
 */
export const CLIENT_FEATURES = Object.freeze(["dm-media-admission-1"]);

export const RECIPE_STATE = Object.freeze({
  SUPPORTED: "supported",
  UPDATE_REQUIRED: "update_required",
});

/** `editorial_journal.reader` → `editorial_journal`. */
function recipeFamily(key) {
  const dot = key.indexOf(".");
  return dot > 0 ? key.slice(0, dot) : key;
}

/**
 * Can THIS build render this recipe?
 *
 * The build is the authority on its own renderers, exactly as it is when it
 * declares them in the header: a bundled app knows what it shipped. On the
 * web nothing is declared and everything is supported — the web client ships
 * with the server. A Verse with no recipe key (predefined, legacy) is always
 * supported, mirroring the server contract.
 *
 * `serverVerdict`, when the server sends one (`compatibility` on the enter
 * payload), wins: it is the same rule evaluated against the same declaration,
 * and the server is the one withholding mutations.
 */
export function recipeCompatibilityForBuild(recipeKey, { declared = false, serverVerdict = null } = {}) {
  const key = String(recipeKey || "").trim().toLowerCase();
  if (serverVerdict && typeof serverVerdict === "object" && typeof serverVerdict.supported === "boolean") {
    return Object.freeze({
      recipeKey: key || null,
      state: serverVerdict.supported ? RECIPE_STATE.SUPPORTED : RECIPE_STATE.UPDATE_REQUIRED,
      supported: serverVerdict.supported,
      mutationsAllowed: serverVerdict.mutationsAllowed === true && serverVerdict.supported,
      source: "server",
    });
  }
  const supported = !declared || !key || SUPPORTED_RECIPE_KEYS.includes(key)
    || SUPPORTED_RECIPE_FAMILIES.includes(key) || SUPPORTED_RECIPE_FAMILIES.includes(recipeFamily(key));
  return Object.freeze({
    recipeKey: key || null,
    state: supported ? RECIPE_STATE.SUPPORTED : RECIPE_STATE.UPDATE_REQUIRED,
    supported,
    mutationsAllowed: supported,
    source: "build",
  });
}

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
  // The server matches a stored key, or its part before a dot, against these
  // (roraArch/contracts/installedClient.js supportsRecipe): families and keys.
  fields.push(`caps=${[...SUPPORTED_RECIPE_FAMILIES, ...SUPPORTED_RECIPE_KEYS, ...CLIENT_FEATURES].join(",")}`);

  const value = fields.join("; ");
  // The server ignores an over-long header outright, which would lose the
  // declaration entirely. Better to send nothing than to send something the
  // server will discard.
  return value.length <= 512 ? value : null;
}
