/**
 * Overview Polling Contract (Frontend Mirror)
 *
 * Polling constants and helper functions for the Overview section.
 * Mirrors backend overviewPollingContract.js shapes.
 */

// --- Polling Intervals ---

export const POLL_INTERVAL_MS = 30000;       // 30 seconds — active polling
export const POLL_INTERVAL_IDLE_MS = 90000;  // 90 seconds — background/idle

// --- Badge Helpers ---

/**
 * Extract total badge count from a cockpit slot.
 * @param {Object} slot - Slot with badges property
 * @returns {number}
 */
export function extractBadgeTotal(slot) {
  return slot?.badges?.total || 0;
}

/**
 * Get signal hint for a slot's badges.
 * @param {Object} slot
 * @returns {"dot"|"count"|"none"}
 */
export function getBadgeSignal(slot) {
  return slot?.badges?.signalHint || "none";
}

/**
 * Check if any slot in a list has badges.
 * @param {Object[]} slots
 * @returns {boolean}
 */
export function hasAnyBadges(slots) {
  return (slots || []).some((s) => extractBadgeTotal(s) > 0);
}

// --- Panel Data Helpers ---

/**
 * Check if a panel data slice has real loaded data.
 * @param {Object} slice - PanelDataSlice from poll response
 * @returns {boolean}
 */
export function isPanelLoaded(slice) {
  return slice?.loaded === true;
}

/**
 * Get capability level from a panel data slice.
 * @param {Object} slice
 * @returns {"full"|"partial"|"unavailable"}
 */
export function getPanelCapability(slice) {
  return slice?.capability || "unavailable";
}

/**
 * Check if a panel data slice indicates the feature is unavailable.
 * @param {Object} slice
 * @returns {boolean}
 */
export function isPanelUnavailable(slice) {
  return slice?.capability === "unavailable";
}
