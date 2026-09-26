// Recipe compatibility gate — the server half of the installed-client contract.
//
// `roraArch/contracts/installedClient.js` decides whether a build that DECLARED
// its renderers can render a persisted recipe. This module is where that
// decision meets a request: every Verse entry carries the verdict, and a
// recipe-specific write from a build that cannot render the recipe is refused
// after authoritative access and before it has any side effect.
//
// The rules it must keep:
//   · recipe identity comes from PERSISTED server state (the compiled
//     manifest of the Verse named by the route), never from anything the
//     client sent;
//   · a client that declares nothing (the web, an older build) keeps exactly
//     the behaviour it had — `UNKNOWN_CLIENT.capabilities` is null, and
//     `supportsRecipe` answers true for null;
//   · an explicit EMPTY declaration is a real declaration and supports nothing;
//   · the gate never grants: authentication, membership, roles and content
//     permissions run exactly as before on every request it lets through, and
//     a refusal names only what the build cannot render.
//
// Reads stay open on purpose, so an old build can still navigate away from a
// Verse it cannot render. Only recipe-specific writes are withheld; leaving a
// Verse, reporting, resources and lifecycle actions are not recipe-specific.

import { recipeCompatibility, RECIPE_STATE, UNKNOWN_CLIENT } from "../../roraArch/contracts/installedClient.js";
import { AsyncLocalStorage } from "node:async_hooks";

export const RECIPE_WRITE_REFUSED_STATUS = 409;

/**
 * The recipe-specific write paths. Everything a renderer family owns and a
 * stale build could corrupt: work and message writes, media, profiles,
 * curator state, design and configuration mutations. `:id`/`:verseId` are the
 * Verse row; the gate resolves the recipe from that row.
 */
export const RECIPE_WRITE_PATHS = Object.freeze([
  /^\/(\d+)\/reader\//,
  /^\/(\d+)\/showcase\//,
  /^\/(\d+)\/channel-hub\//,
  /^\/(\d+)\/design-studio\//,
  /^\/(\d+)\/config-core\//,
]);

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** `editorial_journal.reader` from a compiled payload, or null. */
export function persistedRecipeKey(payload) {
  const key = payload?.manifest?.recipe?.key;
  return typeof key === "string" && key.trim() ? key.trim() : null;
}

/**
 * The verdict for one Verse and one request.
 *
 * @param {object} client — `req.installedClient` (UNKNOWN_CLIENT when absent)
 * @param {object|null} payload — the Verse's persisted `compiled_payload`
 */
export function compatibilityFor(client, payload) {
  return recipeCompatibility(client || UNKNOWN_CLIENT, persistedRecipeKey(payload));
}

/** Which Verse a recipe write names, from the ROUTE, or null for non-recipe paths. */
export function recipeWriteTarget(method, path) {
  if (SAFE_METHODS.has(String(method || "").toUpperCase())) return null;
  const clean = String(path || "");
  for (const pattern of RECIPE_WRITE_PATHS) {
    const match = pattern.exec(clean);
    if (match) return Number(match[1]);
  }
  return null;
}

/** Request scope only: no Verse lookup or compatibility response before access. */
const requestClient = new AsyncLocalStorage();
export class RecipeCompatibilityError extends Error {
  constructor(verdict) {
    super("This version of the app cannot edit this Verse. Update the app to continue.");
    this.code = RECIPE_STATE.UPDATE_REQUIRED;
    this.httpStatus = RECIPE_WRITE_REFUSED_STATUS;
    this.compatibility = verdict;
  }
}

// Call only AFTER the existing authoritative actor/target/permission checks,
// before storage, moderation or mutation. Direct non-HTTP services are unchanged.
export function assertRecipeCompatibility(payload, client = requestClient.getStore()) {
  if (!client?.declared || client.capabilities === null) return;
  const verdict = compatibilityFor(client, payload);
  if (!verdict.supported) throw new RecipeCompatibilityError(verdict);
}

export async function assertPersistedRecipeCompatibility(verseId) {
  const client = requestClient.getStore();
  if (!client?.declared || client.capabilities === null) return;
  const { fetchVersePayload } = await import("../verseModel.js");
  // Lookup failure propagates; an unavailable identity never permits a write.
  const payload = await fetchVersePayload(verseId);
  if (!payload) throw new Error("Authorized recipe identity unavailable");
  assertRecipeCompatibility(payload, client);
}

export function sendRecipeCompatibilityFailure(res, error) {
  if (!(error instanceof RecipeCompatibilityError)) return false;
  res.set("Cache-Control", "private, no-store");
  res.status(RECIPE_WRITE_REFUSED_STATUS).json({
    code: error.code, error: error.message, compatibility: error.compatibility,
  });
  return true;
}

export function recipeCompatibilityGate() {
  return function gate(req, _res, next) {
    const client = req.installedClient || UNKNOWN_CLIENT;
    if (!client.declared || client.capabilities === null || !recipeWriteTarget(req.method, req.path)) return next();
    return requestClient.run(client, next);
  };
}
