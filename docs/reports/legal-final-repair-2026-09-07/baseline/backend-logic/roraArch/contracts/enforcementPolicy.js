/**
 * Enforcement Policy — Centralized fail-closed/fail-open decision wrapper.
 *
 * Privacy/security controls MUST fail-closed (deny on error).
 * Quality-of-life toggles MAY fail-open (allow on error).
 */

import { logger } from "../../shared/logger.js";

/**
 * Wrap an async function with fail-closed semantics.
 * If fn throws, returns the denied result instead of allowing.
 *
 * @param {Function} fn - Async function that returns a decision
 * @param {object} opts
 * @param {*} opts.deniedResult - What to return on error (the "deny" value)
 * @param {string} [opts.label] - Log label for debugging
 * @returns {Promise<*>}
 */
export async function withFailClosed(fn, { deniedResult, label = "enforcement" } = {}) {
  try {
    return await fn();
  } catch (err) {
    logger.warn({ err, label }, "Settings read failed, denying by policy");
    return deniedResult;
  }
}

/**
 * Wrap an async function with fail-open semantics.
 * Use ONLY for non-privacy, quality-of-life toggles.
 *
 * @param {Function} fn - Async function that returns a decision
 * @param {object} opts
 * @param {*} opts.allowedResult - What to return on error (the "allow" value)
 * @param {string} [opts.label] - Log label for debugging
 * @returns {Promise<*>}
 */
export async function withFailOpen(fn, { allowedResult, label = "enforcement" } = {}) {
  try {
    return await fn();
  } catch (err) {
    logger.warn({ err, label }, "Settings read failed, allowing by policy");
    return allowedResult;
  }
}
