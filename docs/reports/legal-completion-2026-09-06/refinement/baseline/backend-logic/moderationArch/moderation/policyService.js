/**
 * Moderation Policy Service
 *
 * Loads the active moderation policy version.
 * Exposes thresholds, classifier toggles, and auto-action rules
 * to the decision service.
 *
 * Reads intentionally hit the database on every call so Root/admin policy
 * activation takes effect on the next moderation decision in every backend
 * process.
 */

import * as repository from "./repository.js";

/**
 * Get the active policy config.
 * Returns { id, version, policy_config, ... } or a default fallback.
 */
export async function getActivePolicy() {
  const policy = await repository.getActivePolicy();

  if (policy) {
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
  // Kept as a compatibility hook for callers from the previous cached
  // implementation. Active policy now reads DB-first on every decision.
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
    // Enabled 2026-08-30. It sat false while three other pieces of the media
    // path were also broken — the normalizer dropped verse-chat media, the
    // enqueue was a no-op placeholder, and nothing called it — so flipping this
    // alone would have changed nothing. All four are now closed together.
    mediaScanning: true,
    rateLimitChecks: true,
  },
};
