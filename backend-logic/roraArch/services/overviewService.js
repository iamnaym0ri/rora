/**
 * Overview Service
 *
 * Orchestrates polling data for the Overview section.
 * Combines cockpit state, per-subaccount badge aggregation,
 * and panel-specific data loading into a single poll response.
 *
 * Objectives covered:
 *   1) Polling orchestration foundation
 *   2) Panel-specific data loading pipeline
 *   4) Subaccount activity / notification aggregation
 */

import { supabase } from "../../shared/db.js";
import { buildCockpitData } from "../contracts/subaccountCockpit.js";
import { getPanel } from "../contracts/statePanelRegistry.js";
import { getCapability, isCapable } from "../contracts/verseCapabilityGate.js";
import { buildBadgeSummary, buildPanelDataSlice, buildPollPayload } from "../contracts/overviewPollingContract.js";
import { countUnreadThreads } from "../models/messagingModel.js";
import { logger } from "../../shared/logger.js";
import {
  countUnreadActivities,
  getDmMemberThreadIds,
  getDmThreadsByIds,
  listActivities,
  listSubAccountPosts,
  listPublicBoardsBySubAccIds,
} from "../../verseArch/verseModel.js";

// ─── Badge Aggregation ──────────────────────────────────────────────

/**
 * Compute badge summary for a single subaccount.
 * Activity unread from verse_activity_events.
 * Message unread approximated from DM threads where last sender is not self.
 */
async function computeBadges(verseKey, subaccountId) {
  let activityUnread = 0;
  let messageUnread = 0;

  try {
    if (isCapable(verseKey, "verse.activity.recent")) {
      activityUnread = await countUnreadActivities({
        verseType: verseKey,
        recipientSubAccId: subaccountId,
      });
    }
  } catch (err) {
    logger.error({ err, verseKey, subaccountId, context: "computeBadges.activity" }, "Overview badge activity load failed");
  }

  try {
    if (isCapable(verseKey, "verse.messaging.summary")) {
      const threadIds = await getDmMemberThreadIds({ subAccId: subaccountId });
      if (threadIds.length > 0) {
        const { data: threads } = await supabase
          .from("dm_threads")
          .select("id, last_sender_subaccount_id")
          .in("id", threadIds)
          .eq("verse_type", verseKey);

        for (const t of threads || []) {
          if (t.last_sender_subaccount_id && t.last_sender_subaccount_id !== subaccountId) {
            messageUnread++;
          }
        }
      }
    }
  } catch (err) {
    logger.error({ err, verseKey, subaccountId, context: "computeBadges.message" }, "Overview badge message load failed");
  }

  return buildBadgeSummary({ activityUnread, messageUnread });
}

// ─── Panel Data Resolvers ───────────────────────────────────────────

const PANEL_RESOLVERS = {
  "verse.feed.recent": async (verseKey, subaccountId) => {
    const posts = await listSubAccountPosts({
      verseType: verseKey,
      subAccId: subaccountId,
      limit: 6,
      offset: 0,
    });
    return { posts, count: posts.length };
  },

  "verse.messaging.summary": async (verseKey, subaccountId) => {
    const threadIds = await getDmMemberThreadIds({ subAccId: subaccountId });
    if (!threadIds.length) return { threads: [], count: 0 };
    const threads = await getDmThreadsByIds({
      threadIds: threadIds.slice(0, 8),
      verseType: verseKey,
      selfSubAccId: subaccountId,
    });
    return { threads, count: threads.length, totalThreads: threadIds.length };
  },

  "verse.activity.recent": async (verseKey, subaccountId) => {
    const activities = await listActivities({
      verseType: verseKey,
      recipientSubAccId: subaccountId,
      limit: 8,
    });
    const unreadCount = await countUnreadActivities({
      verseType: verseKey,
      recipientSubAccId: subaccountId,
    });
    return { activities, unreadCount };
  },

  "verse.boards.list": async (verseKey, subaccountId) => {
    const boards = await listPublicBoardsBySubAccIds({
      verseType: verseKey,
      subAccIds: [subaccountId],
      limit: 6,
    });
    return { boards, count: boards.length };
  },
};

/**
 * Load data for a specific panel based on its dataSourceKey.
 */
async function loadPanelData(verseKey, panelKey, subaccountId) {
  const panel = getPanel(verseKey, panelKey);
  if (!panel) {
    return buildPanelDataSlice({
      panelKey,
      dataSourceKey: "unknown",
      capability: "unavailable",
      error: "Panel not found in registry",
    });
  }

  const { dataSourceKey } = panel;
  const capability = getCapability(verseKey, dataSourceKey);

  if (capability === "unavailable") {
    return buildPanelDataSlice({ panelKey, dataSourceKey, capability });
  }

  const resolver = PANEL_RESOLVERS[dataSourceKey];
  if (!resolver) {
    return buildPanelDataSlice({
      panelKey,
      dataSourceKey,
      capability: "unavailable",
      error: "No resolver for this data source",
    });
  }

  try {
    const data = await resolver(verseKey, subaccountId);
    return buildPanelDataSlice({ panelKey, dataSourceKey, capability, data });
  } catch (err) {
    logger.error({ err, verseKey, panelKey, subaccountId, context: "loadPanelData" }, "Overview panel data load failed");
    return buildPanelDataSlice({
      panelKey,
      dataSourceKey,
      capability,
      error: "Failed to load panel data",
    });
  }
}

// ─── Express Handlers ───────────────────────────────────────────────

/**
 * GET /rora/main/overview/poll
 *
 * Aggregated polling endpoint for Overview.
 * Query params:
 *   selectedSubId  - Currently selected subaccount ID (optional)
 *   selectedPanelKey - Currently active panel key (optional)
 */
export async function getOverviewPoll(req, res) {
  try {
    const userId = req.session.user.id;
    const selectedSubId = req.query.selectedSubId ? Number(req.query.selectedSubId) : null;
    const selectedPanelKey = req.query.selectedPanelKey || null;

    // 1. Build cockpit data (slots)
    const cockpitRaw = await buildCockpitData(userId);

    // 2. Compute badges for all active subaccounts (visible + overflow)
    const allActive = [...cockpitRaw.visible, ...cockpitRaw.overflow];
    const badgePromises = allActive.map(async (slot) => {
      const badges = await computeBadges(slot.verseKey, slot.id);
      return { id: slot.id, badges };
    });
    const badgeResults = await Promise.allSettled(badgePromises);

    const badgeMap = new Map();
    for (const result of badgeResults) {
      if (result.status === "fulfilled") {
        badgeMap.set(result.value.id, result.value.badges);
      }
    }

    // Attach badges to slots
    const attachBadges = (slots) =>
      slots.map((s) => ({
        ...s,
        badges: badgeMap.get(s.id) || buildBadgeSummary(),
      }));

    const cockpit = {
      visible: attachBadges(cockpitRaw.visible),
      overflow: attachBadges(cockpitRaw.overflow),
      deactivated: cockpitRaw.deactivated.map((s) => ({
        ...s,
        badges: buildBadgeSummary(),
      })),
    };

    // 3. Load active panel data if selected
    let activePanelData = null;
    if (selectedSubId && selectedPanelKey) {
      const selectedSlot = allActive.find((s) => s.id === selectedSubId);
      if (selectedSlot) {
        activePanelData = await loadPanelData(
          selectedSlot.verseKey,
          selectedPanelKey,
          selectedSubId,
        );
      }
    }

    // 4. Main unread count
    let mainUnreadCount = 0;
    try {
      mainUnreadCount = await countUnreadThreads(userId);
    } catch {
      // silent — main messaging may be in file mode
    }

    return res.json(buildPollPayload({ cockpit, activePanelData, mainUnreadCount }));
  } catch (err) {
    logger.error({ err, context: "getOverviewPoll" }, "Failed to fetch overview poll data");
    return res.status(500).json({ error: "Failed to fetch overview poll data" });
  }
}

/**
 * GET /rora/main/overview/panel-data/:verseKey/:panelKey
 *
 * Direct panel data loading endpoint.
 * Used for standalone panel switching without a full poll cycle.
 *
 * Query params:
 *   subaccountId - The subaccount to load panel data for (required)
 */
export async function getPanelDataDirect(req, res) {
  try {
    const userId = req.session.user.id;
    const { verseKey, panelKey } = req.params;
    const subaccountId = req.query.subaccountId ? Number(req.query.subaccountId) : null;

    if (!subaccountId) {
      return res.status(400).json({ error: "subaccountId query param is required" });
    }

    // Validate ownership
    const { data: sa, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, versetype")
      .eq("id", subaccountId)
      .eq("user_id", userId)
      .is("deactivated_at", null)
      .maybeSingle();

    if (saErr) throw saErr;
    if (!sa) {
      return res.status(403).json({ error: "Subaccount not found or not owned" });
    }

    if (sa.versetype !== verseKey) {
      return res.status(400).json({ error: "Verse key mismatch with subaccount" });
    }

    const panelData = await loadPanelData(verseKey, panelKey, subaccountId);
    return res.json(panelData);
  } catch (err) {
    logger.error({ err, context: "getPanelDataDirect" }, "Failed to load overview panel data");
    return res.status(500).json({ error: "Failed to load panel data" });
  }
}
