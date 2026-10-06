/**
 * Inbox requests (8B Main acceptance §2A), for one signed-in account.
 *
 * v2 (docs/mobile/main-inbox-v2-contract-2026-10-05.md):
 *   GET  /rora/main/inbox/v2?filter=&limit=&cursor=   rows, counts, nextCursor, snapshotToken
 *   GET  /rora/main/inbox/v2/unread-count             { account, activity, messages, count }
 *   POST /rora/main/inbox/v2/{ack|read|dismiss}       { snapshotToken, itemIds }
 *   POST /rora/main/inbox/v2/read-all                 { snapshotToken }
 * Loading never acknowledges or reads anything. Acknowledge (a tap) never moves
 * a DM's read position; explicit Mark read / Mark all read move it only up to
 * the message the snapshot observed; Dismiss hides without reading.
 *
 * A server without v2 answers 404: this account then reads the legacy routes
 * for the rest of the session, with their event-only meanings (no grouping,
 * nothing reads a conversation), instead of losing the inbox.
 *
 * Pure apart from the injected `http` (axios-like `get(url, { params })` and
 * `post(url, body)`), so node --test can drive it.
 */
import {
  INBOX_V2_BASE,
  inboxCounts,
  legacyEventId,
  normalizeInboxPage,
  normalizeLegacyPage,
} from "./inboxRows.js";

const LEGACY_BASE = "/rora/main/inbox";
const V2_ACTIONS = new Set(["ack", "read", "read-all", "dismiss"]);

const isMissingRoute = (err) => Number(err?.response?.status) === 404;

export function createInboxApi(http, { account } = {}) {
  const owner = Number(account) || null;
  let mode = "v2";

  async function list({ filter = "all", cursor = null, limit = 50 } = {}) {
    let cursorFits = true;
    if (mode === "v2") {
      try {
        const res = await http.get(INBOX_V2_BASE, { params: { filter, limit, ...(cursor ? { cursor } : {}) } });
        return normalizeInboxPage(res?.data, { account: owner });
      } catch (err) {
        if (!isMissingRoute(err)) throw err;
        mode = "legacy";
        // A v2 cursor means nothing to the legacy route: start it from the top.
        cursorFits = false;
      }
    }
    const res = await http.get(LEGACY_BASE, { params: { filter, limit, ...(cursor && cursorFits ? { cursor } : {}) } });
    return normalizeLegacyPage(res?.data);
  }

  async function counts() {
    if (mode === "v2") {
      try {
        const res = await http.get(`${INBOX_V2_BASE}/unread-count`);
        const data = res?.data || {};
        if (Number(data.version) !== 2 || Number(data.account) !== owner) return { stale: true, counts: null };
        return { stale: false, counts: inboxCounts(data) };
      } catch (err) {
        if (!isMissingRoute(err)) throw err;
        mode = "legacy";
      }
    }
    const res = await http.get(`${LEGACY_BASE}/unread-count`);
    const count = Math.max(0, Math.floor(Number(res?.data?.count) || 0));
    return { stale: false, counts: { activity: count, messages: 0, count } };
  }

  /**
   * One explicit action on the rows the user acted on (`read-all` covers the
   * whole snapshot). v2 needs the snapshot token of a recent list answer.
   */
  async function act(action, { snapshotToken = null, rows = [] } = {}) {
    if (!V2_ACTIONS.has(action)) throw new Error(`unknown inbox action ${action}`);
    if (mode === "v2") {
      const body = action === "read-all"
        ? { snapshotToken }
        : { snapshotToken, itemIds: rows.map((row) => String(row.id)) };
      const res = await http.post(`${INBOX_V2_BASE}/${action}`, body);
      return res?.data || { updated: true };
    }
    if (action === "read-all") return (await http.post(`${LEGACY_BASE}/read-all`))?.data || { updated: true };
    const ids = rows.map(legacyEventId).filter(Boolean);
    if (!ids.length) return { updated: false };
    if (action === "dismiss") {
      if (ids.length === 1) return (await http.post(`${LEGACY_BASE}/dismiss`, { eventId: ids[0] }))?.data || { updated: true };
      return (await http.post(`${LEGACY_BASE}/dismiss-batch`, { eventIds: ids }))?.data || { updated: true };
    }
    // Acknowledge and Mark read are the legacy event read.
    for (const eventId of ids) await http.post(`${LEGACY_BASE}/read`, { eventId });
    return { updated: true };
  }

  return {
    account: owner,
    get mode() { return mode; },
    list,
    counts,
    act,
  };
}
