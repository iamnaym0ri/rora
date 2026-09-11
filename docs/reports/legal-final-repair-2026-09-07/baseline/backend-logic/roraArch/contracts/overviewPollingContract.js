/**
 * Overview Polling Contract
 *
 * Defines the aggregated polling response shape for Overview.
 * The frontend polls one endpoint and gets everything it needs:
 * cockpit slots with badges, active panel data, and main unread count.
 *
 * Polling is interval-based, not websocket-based.
 */

/**
 * @typedef {Object} OverviewPollPayload
 * @property {string} timestamp              - Server timestamp (ISO)
 * @property {CockpitLiveState} cockpit      - Slot snapshots with badges
 * @property {PanelDataSlice|null} activePanelData - Data for selected panel (null if none selected)
 * @property {number} mainUnreadCount        - Main DM unread total
 */

/**
 * @typedef {Object} CockpitLiveState
 * @property {SubaccountSlotWithBadge[]} visible
 * @property {SubaccountSlotWithBadge[]} overflow
 * @property {SubaccountSlotWithBadge[]} deactivated
 */

/**
 * @typedef {Object} BadgeSummary
 * @property {number} activityUnread   - Unread activity events count
 * @property {number} messageUnread    - Unread DM thread count (verse-level)
 * @property {number} total            - Combined badge count
 * @property {string} signalHint       - "dot" | "count" | "none" — UI hint for rendering
 */

/**
 * @typedef {Object} PanelDataSlice
 * @property {string} panelKey         - Panel identifier
 * @property {string} dataSourceKey    - Data source used
 * @property {boolean} loaded          - Whether real data was resolved
 * @property {string} capability       - "full" | "partial" | "unavailable"
 * @property {Object|Array|null} data  - Panel-specific payload (varies by dataSourceKey)
 * @property {string|null} error       - Error message if load failed
 */

// --- Builder Helpers ---

/**
 * Build a badge summary for a subaccount.
 * @param {Object} counts
 * @param {number} counts.activityUnread
 * @param {number} counts.messageUnread
 * @returns {BadgeSummary}
 */
export function buildBadgeSummary({ activityUnread = 0, messageUnread = 0 } = {}) {
  const total = activityUnread + messageUnread;
  let signalHint = "none";
  if (total > 0) signalHint = total <= 3 ? "dot" : "count";
  return { activityUnread, messageUnread, total, signalHint };
}

/**
 * Build a panel data slice response.
 * @param {Object} opts
 * @param {string} opts.panelKey
 * @param {string} opts.dataSourceKey
 * @param {string} opts.capability
 * @param {Object|Array|null} [opts.data]
 * @param {string|null} [opts.error]
 * @returns {PanelDataSlice}
 */
export function buildPanelDataSlice({ panelKey, dataSourceKey, capability, data = null, error = null }) {
  return {
    panelKey,
    dataSourceKey,
    loaded: capability !== "unavailable" && data !== null && !error,
    capability,
    data,
    error,
  };
}

/**
 * Build the full poll payload envelope.
 * @param {Object} opts
 * @param {CockpitLiveState} opts.cockpit
 * @param {PanelDataSlice|null} opts.activePanelData
 * @param {number} opts.mainUnreadCount
 * @returns {OverviewPollPayload}
 */
export function buildPollPayload({ cockpit, activePanelData = null, mainUnreadCount = 0 }) {
  return {
    timestamp: new Date().toISOString(),
    cockpit,
    activePanelData,
    mainUnreadCount,
  };
}
