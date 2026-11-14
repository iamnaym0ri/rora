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
import { buildMembershipPayloads } from "./verseMembershipPayloadService.js";
import { MEMBERSHIP_PAYLOAD_VERSION } from "../contracts/verseMembershipPayload.js";
import { getPanel } from "../contracts/statePanelRegistry.js";
import { getCapability, isCapable } from "../contracts/verseCapabilityGate.js";
import { buildBadgeSummary, buildPanelDataSlice, buildPollPayload } from "../contracts/overviewPollingContract.js";
import { countUnreadThreads } from "../models/messagingModel.js";
import { logger } from "../../shared/logger.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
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
 * The badge FOLD, extracted from its transport.
 *
 * Pure on purpose. The queries above are proven by counting requests; the part
 * that can be silently WRONG is this arithmetic — which rows belong to which
 * subaccount, and what counts as unread. Keeping it callable with plain arrays
 * means the contract suite can prove the batched answer matches the per-slot
 * one it replaced, without a database or a stubbed HTTP client.
 *
 * The key is `subaccountId::verse_type`, not the subaccount alone, because the
 * per-slot queries filtered on BOTH. Folding on the id would over-count for any
 * subaccount that has rows under more than one versetype.
 */
export function foldActivityRows(rows) {
  const out = new Map();
  for (const row of rows || []) {
    const id = Number(row?.recipient_sub_acc_id);
    if (!Number.isFinite(id)) continue;
    const key = `${id}::${row?.verse_type || ""}`;
    out.set(key, (out.get(key) || 0) + 1);
  }
  return out;
}

/** Unread means the last thing said in the thread was not said by you. */
export function foldMessageRows(members, threads) {
  const threadById = new Map((threads || []).map((t) => [t.id, t]));
  const out = new Map();
  for (const member of members || []) {
    const subaccountId = Number(member?.subaccount_id);
    const thread = threadById.get(member?.thread_id);
    if (!Number.isFinite(subaccountId) || !thread) continue;
    if (!thread.last_sender_subaccount_id || thread.last_sender_subaccount_id === subaccountId) continue;
    const key = `${subaccountId}::${thread.verse_type || ""}`;
    out.set(key, (out.get(key) || 0) + 1);
  }
  return out;
}

/** Apply the capability gate and shape one summary per slot. */
export function foldBadgeRows({ slots, activityByKey, messageByKey }) {
  const out = new Map();
  for (const slot of slots || []) {
    const key = `${Number(slot.id)}::${slot.verseKey || ""}`;
    if (slot?.isMuted === true) {
      out.set(slot.id, buildBadgeSummary());
      continue;
    }
    out.set(slot.id, buildBadgeSummary({
      activityUnread: isCapable(slot.verseKey, "verse.activity.recent") ? (activityByKey?.get(key) || 0) : 0,
      messageUnread: isCapable(slot.verseKey, "verse.messaging.summary") ? (messageByKey?.get(key) || 0) : 0,
    }));
  }
  return out;
}

/**
 * Badge summaries for EVERY subaccount at once.
 *
 * WHY THIS EXISTS. `computeBadges` below is per-subaccount and costs two to
 * three round trips each. Called across an account's slots that is 2-3 x N
 * requests on every 30-second poll — measured on a live account with 41
 * subaccounts, that is over a hundred, and it was the bulk of a ~6 second poll.
 * They run in parallel, which does not help: the connection pool serialises
 * them and each still pays full request latency.
 *
 * Three queries now, whatever N is. The tables involved are small by nature
 * (unread activity for one user's own subaccounts, that user's own DM
 * memberships), so pulling the rows and folding them here costs less than one
 * of the round trips it replaces.
 *
 * The SEMANTICS are deliberately identical to `computeBadges`, including the
 * `isCapable` gate and the `verse_type` match — this is the same answer,
 * fetched differently. A failure in either block leaves that half of the badge
 * at zero rather than failing the poll, which is what the per-slot version did.
 *
 * @returns {Promise<Map<number, object>>} subaccountId -> badge summary
 */
export async function computeBadgesForSlots(slots) {
  const rows = (Array.isArray(slots) ? slots : []).filter((s) => s && s.id != null);
  const out = new Map();
  if (rows.length === 0) return out;

  const ids = [...new Set(rows.map((s) => Number(s.id)).filter((id) => Number.isFinite(id)))];
  let activityById = new Map();
  let messageById = new Map();

  // ── Activity unread, one grouped read ────────────────────────────────────
  try {
    const { data, error } = await supabase
      .from("verse_activity_events")
      .select("recipient_sub_acc_id, verse_type")
      .in("recipient_sub_acc_id", ids)
      .eq("is_read", false)
      // 2.2.18 item 17: the same answer as countUnreadActivities, which no longer counts Verse DMs as activity
      // (they are the message half of this badge).
      .neq("activity_type", "dm_message");
    if (error) throw error;
    activityById = foldActivityRows(data || []);
  } catch (err) {
    logger.error({ err, context: "computeBadgesForSlots.activity" }, "Batched activity badge load failed");
  }

  // ── Message unread: memberships, then the threads they name ──────────────
  try {
    const { data: members, error: memberError } = await supabase
      .from("dm_members")
      .select("thread_id, subaccount_id")
      .in("subaccount_id", ids);
    if (memberError) throw memberError;

    const threadIds = [...new Set((members || []).map((m) => m?.thread_id).filter((id) => id != null))];
    if (threadIds.length > 0) {
      const { data: threads, error: threadError } = await supabase
        .from("dm_threads")
        .select("id, verse_type, last_sender_subaccount_id")
        .in("id", threadIds);
      if (threadError) throw threadError;

      messageById = foldMessageRows(members || [], threads || []);
    }
  } catch (err) {
    logger.error({ err, context: "computeBadgesForSlots.message" }, "Batched message badge load failed");
  }

  return foldBadgeRows({ slots: rows, activityByKey: activityById, messageByKey: messageById });
}

/**
 * Compute badge summary for a single subaccount.
 * Activity unread from verse_activity_events.
 * Message unread approximated from DM threads where last sender is not self.
 *
 * SUPERSEDED for the poll by `computeBadgesForSlots`, which answers the same
 * question for every subaccount in three queries instead of three per
 * subaccount. Kept because the direct panel-data endpoint still asks about one.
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
  "verse.feed.recent": async (verseKey, subaccountId, { userId } = {}) => {
    const posts = await listSubAccountPosts({
      verseType: verseKey,
      subAccId: subaccountId,
      limit: 6,
      offset: 0,
    });
    // PS-FUNC-API-735 (#286): the owner's own persona posts (both callers check that the subaccount is the
    // viewer's) through the common owner projection: a removed post carries the removal notice with no caption,
    // media or mediaUrl; a held post stays normal. No viewer, no posts (fail closed).
    if (userId == null) return { posts: [], count: 0 };
    const { projectOwnPosts } = await import("../../verseArch/verseService.js");
    const owned = await projectOwnPosts(posts, userId);
    return { posts: owned, count: owned.length };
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
async function loadPanelData(verseKey, panelKey, subaccountId, { userId = null } = {}) {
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
    const data = await resolver(verseKey, subaccountId, { userId });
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

    // These two reads do not depend on the cockpit. Start them before the
    // cockpit projection so poll latency is the slowest branch, not the sum of
    // four sequential branches.
    const unreadCountPromise = countUnreadThreads(userId).catch(() => 0);
    const membershipPayloadPromise = buildMembershipPayloads(userId).catch((err) => {
      logger.error({ err, userId, context: "getOverviewPoll.membershipPayloads" }, "Membership payloads unavailable");
      return [];
    });

    // 1. Build cockpit data (slots)
    const cockpitRaw = await buildCockpitData(userId);

    // 2. Compute the cockpit-dependent branches together.
    const allActive = [...cockpitRaw.visible, ...cockpitRaw.overflow];
    const selectedSlot = selectedSubId && selectedPanelKey
      ? allActive.find((slot) => Number(slot.id) === selectedSubId)
      : null;
    const [badgeMap, activePanelData, mainUnreadCount, membershipPayloadRows] = await Promise.all([
      computeBadgesForSlots(allActive),
      selectedSlot
        ? loadPanelData(selectedSlot.verseKey, selectedPanelKey, selectedSubId, { userId })
        : Promise.resolve(null),
      unreadCountPromise,
      membershipPayloadPromise,
    ]);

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

    // 3. The membership payloads — what each Verse says about this member.
    //
    // Keyed by verseId and shipped ALONGSIDE the cockpit rather than merged
    // into it. The cockpit's slot/default/pinned semantics are about the
    // Overview's own layout; a membership payload is about the Verse. Folding
    // one into the other would make it impossible to tell which of them is
    // wrong when a card renders badly.
    //
    // Failure is contained: an Overview that loses its payloads still renders
    // the cockpit it rendered before this existed.
    const membershipPayloads = Object.fromEntries(
      membershipPayloadRows
        .filter((payload) => payload?.verseId != null)
        .map((payload) => [String(payload.verseId), payload]),
    );

    return res.json(projectMediaDeep({
      ...buildPollPayload({ cockpit, activePanelData, mainUnreadCount }),
      membershipPayloads,
      membershipPayloadVersion: MEMBERSHIP_PAYLOAD_VERSION,
    }));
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

    const panelData = await loadPanelData(verseKey, panelKey, subaccountId, { userId });
    return res.json(projectMediaDeep(panelData));
  } catch (err) {
    logger.error({ err, context: "getPanelDataDirect" }, "Failed to load overview panel data");
    return res.status(500).json({ error: "Failed to load panel data" });
  }
}
