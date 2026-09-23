import { assertPersistedRecipeCompatibility, sendRecipeCompatibilityFailure } from "../shared/recipeCompatibilityGate.js";
// =====================================================================
// Variant Layer — Route ↔ Capability Registry + requireCapability (Phase 2)
// =====================================================================
//
// Foundation of the §7.4 route–capability registry. Every verse-scoped Config
// Core route is DECLARED here with its required capability (or an explicit
// public/auth_only classification). Phase 2 does NOT retrofit every existing
// verse route (that is Phase 8) — it registers the NEW Config Core routes and
// provides the CI check that fails when a Config Core route is mounted without
// a registration.
//
// requireCapability(cap) is a SKELETON: Phase 2 resolves NO delegated
// capabilities (D-014 / §7.3). Every Config Core route is hard-coded
// OWNER-ONLY. The resolver-backed capability projection swaps in at Phase 8.

import { ConfigCoreError } from "./configCoreErrors.js";
import { configCoreModel } from "./configCoreModel.js";

// v1 capability vocabulary (blueprint §7.2) — reference only in Phase 2.
export const VERSE_CAPABILITIES = Object.freeze([
  "verse.config.design.manage",
  "verse.config.layout.preview",
  "verse.config.layout.apply",
  "verse.config.policy.manage",
  "verse.config.policy.approve",
  "verse.members.invite",
  "verse.members.roles.manage",
  "verse.moderation.review",
  "verse.resources.manage",
]);

// The owner-only capability Config Core mutation/rollback declare in Phase 2.
export const CONFIG_CORE_CAPABILITY = "verse.config.policy.manage";

// routeKey = "METHOD path"
function routeKey(method, path) {
  return `${String(method).toUpperCase()} ${path}`;
}

// The single registry (module-level Map).
const registry = new Map();

/**
 * Declare a verse-scoped route. Every declaration must carry EITHER a
 * capability OR an explicit classification of 'public' | 'auth_only'.
 * Config Core capability routes must also be ownerOnly in Phase 2.
 */
export function declareRoute({ method, path, capability = null, classification = null, ownerOnly = false }) {
  if (!method || !path) throw new Error("declareRoute requires method + path");
  if (!capability && !classification) {
    throw new Error(`route ${method} ${path} must declare a capability or classification`);
  }
  if (classification && !["public", "auth_only"].includes(classification)) {
    throw new Error(`route ${method} ${path} has invalid classification '${classification}'`);
  }
  const key = routeKey(method, path);
  if (registry.has(key)) throw new Error(`route ${key} already registered`);
  const decl = Object.freeze({ method: String(method).toUpperCase(), path, capability, classification, ownerOnly });
  registry.set(key, decl);
  return decl;
}

export function isRegistered(method, path) {
  return registry.has(routeKey(method, path));
}

export function getDeclaration(method, path) {
  return registry.get(routeKey(method, path)) || null;
}

export function listRegistered() {
  return [...registry.values()];
}

// Enumerate the routes actually mounted on an Express router (Express 5 stack).
export function listMountedRoutes(router) {
  const out = [];
  const stack = (router && router.stack) || [];
  for (const layer of stack) {
    if (layer && layer.route && layer.route.path) {
      const methods = layer.route.methods || {};
      for (const m of Object.keys(methods)) {
        if (methods[m]) out.push({ method: m.toUpperCase(), path: layer.route.path });
      }
    }
  }
  return out;
}

/**
 * CI gate: assert every route mounted on `router` is registered. Returns a
 * report object; throws when `opts.throwOnUnregistered` is set.
 */
export function assertRouterRegistered(router, opts = {}) {
  const mounted = listMountedRoutes(router);
  const unregistered = mounted.filter((r) => !isRegistered(r.method, r.path));
  const notOwnerOnly = mounted
    .map((r) => getDeclaration(r.method, r.path))
    .filter((d) => d && d.capability && !d.ownerOnly);
  const report = { mounted, unregistered, notOwnerOnly, ok: unregistered.length === 0 };
  if (opts.throwOnUnregistered && unregistered.length > 0) {
    throw new Error(
      `Config Core route(s) mounted without registration: ${unregistered.map((r) => routeKey(r.method, r.path)).join(", ")}`
    );
  }
  return report;
}

/**
 * requireCapability(cap) middleware factory — Phase 2 skeleton.
 *
 * Phase 2 behaviour: HARD-CODED OWNER-ONLY. It resolves ownership from current
 * repo truth and rejects everyone who is not the Verse owner (non-owner,
 * moderator, member, anonymous, unrelated authenticated user). It resolves NO
 * delegated capabilities. `model` is injectable for tests.
 */
export function requireCapability(capability, deps = {}) {
  const model = deps.model || configCoreModel;
  return async function requireCapabilityMw(req, res, next) {
    try {
      const actorUserId = req.user && req.user.id;
      if (actorUserId == null) {
        return res.status(401).json({ code: "unauthorized", message: "Authentication required." });
      }
      const verseId = req.params && req.params.id;
      if (verseId == null || verseId === "") {
        return res.status(400).json({ code: "invalid_config", message: "Missing verse id." });
      }
      const own = await model.readVerseOwnership(verseId);
      if (!own.exists) {
        return res.status(404).json({ code: "not_found", message: "Verse not found." });
      }
      if (own.isPredefined) {
        return res.status(403).json({ code: "predefined_not_allowed", message: "Predefined Verses are not configurable." });
      }
      if (Number(own.ownerUserId) !== Number(actorUserId)) {
        // Owner-only: no delegation resolved in Phase 2.
        return res.status(403).json({ code: "forbidden", message: "Only the Verse owner may change configuration." });
      }
      await assertPersistedRecipeCompatibility(verseId);
      // Stash the resolved, TRUSTED context for the controller/service.
      req.configCoreAuth = { verseId, actorUserId, capability, ownership: own };
      return next();
    } catch (err) {
      if (sendRecipeCompatibilityFailure(res, err)) return;
      const mapped = err instanceof ConfigCoreError ? err : null;
      if (mapped) return res.status(mapped.httpStatus).json(mapped.toPublic());
      return next(err);
    }
  };
}

// Test hook: clear the registry (used by contract tests that re-import fresh).
export function _resetRegistryForTests() {
  registry.clear();
}
