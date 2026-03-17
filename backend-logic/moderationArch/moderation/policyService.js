/**
 * Moderation Policy Service
 *
 * Loads and caches the active moderation policy version.
 * Exposes thresholds, classifier toggles, and auto-action rules
 * to the decision service.
 *
 * Policy is cached in-memory with a short TTL to avoid
 * hitting the DB on every content write.
 */

import * as repository from "./repository.js";

// ─── In-Memory Cache ────────────────────────────────────────────────

let _cachedPolicy = null;
let _cacheLoadedAt = 0;
const CACHE_TTL_MS = 60_000; // 1 minute

/**
 * Get the active policy config. Cached with short TTL.
 * Returns { id, version, policy_config, ... } or a default fallback.
 */
export async function getActivePolicy() {
  const now = Date.now();

  if (_cachedPolicy && now - _cacheLoadedAt < CACHE_TTL_MS) {
    return _cachedPolicy;
  }

  const policy = await repository.getActivePolicy();

  if (policy) {
    _cachedPolicy = policy;
    _cacheLoadedAt = now;
    return policy;
  }

  // Fallback: return a safe default if no active policy exists
  return {
    id: null,
    version: "0.0.0",
    policy_config: DEFAULT_POLICY_CONFIG,
    is_active: false,
  };
}

/**
 * Invalidate the policy cache (called after Root updates policy).
 */
export function invalidatePolicyCache() {
  _cachedPolicy = null;
  _cacheLoadedAt = 0;
}

/**
 * Get just the policy config object (convenience wrapper).
 */
export async function getPolicyConfig() {
  const policy = await getActivePolicy();
  return policy.policy_config || DEFAULT_POLICY_CONFIG;
}

/**
 * Get the active policy version UUID (for audit records).
 */
export async function getActivePolicyId() {
  const policy = await getActivePolicy();
  return policy.id || null;
}

// ─── Threshold Accessors ────────────────────────────────────────────

/**
 * Get auto-flag thresholds.
 * Returns { reportCount, confidenceScore }.
 */
export async function getAutoFlagThresholds() {
  const config = await getPolicyConfig();
  return config.autoFlagThresholds || DEFAULT_POLICY_CONFIG.autoFlagThresholds;
}

/**
 * Get auto-quarantine thresholds.
 * Returns { reportCount, confidenceScore }.
 */
export async function getAutoQuarantineThresholds() {
  const config = await getPolicyConfig();
  return config.autoQuarantineThresholds || DEFAULT_POLICY_CONFIG.autoQuarantineThresholds;
}

/**
 * Get rate limit config.
 */
export async function getRateLimits() {
  const config = await getPolicyConfig();
  return config.rateLimits || DEFAULT_POLICY_CONFIG.rateLimits;
}

/**
 * Get text blocklist.
 */
export async function getTextBlocklist() {
  const config = await getPolicyConfig();
  return config.textBlocklist || [];
}

/**
 * Get auto-remove patterns (regex strings).
 */
export async function getAutoRemovePatterns() {
  const config = await getPolicyConfig();
  return config.autoRemovePatterns || [];
}

/**
 * Check if a specific classifier is enabled.
 */
export async function isClassifierEnabled(classifierName) {
  const config = await getPolicyConfig();
  const classifiers = config.classifiers || {};
  return classifiers[classifierName] === true;
}

// ─── Default Policy Config ──────────────────────────────────────────

const DEFAULT_POLICY_CONFIG = {
  textBlocklist: [],
  autoRemovePatterns: [],
  autoQuarantineThresholds: {
    reportCount: 5,
    confidenceScore: 0.9,
  },
  autoFlagThresholds: {
    reportCount: 2,
    confidenceScore: 0.6,
  },
  rateLimits: {
    postsPerHour: 30,
    commentsPerHour: 60,
    messagesPerMinute: 20,
  },
  classifiers: {
    textPatternMatching: true,
    mediaScanning: false,
    rateLimitChecks: true,
  },
};
