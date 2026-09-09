// Restricted legacy-record preservation and minimized session projection.
// Ordinary analytics uses the protected snapshot RPCs at the end of this file.
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { dayKey } from "../contracts/audienceMetrics.js";
import { assertAudienceProcessingApproved } from "../contracts/audiencePrivacy.js";
import { assertLegalReleaseReady } from "../../../shared/legal/releaseGuard.mjs";

export const AUDIENCE_TABLE = "platform_audience_daily";
const SESSION_TABLE = "session";

/** PostgREST's exact-count ceiling per request; used to page the account scan. */
const SCAN_PAGE = 1000;

// ─── The accumulated daily record ───────────────────────────────────────────

export async function readDailyRange() {
  assertLegalReleaseReady();
  throw Object.assign(new Error("Legacy audience records require a restricted privacy/retention assessment."), { code: "legacy_audience_review_required" });
}

// Retained migration/review helper: callers must provide reviewed private
// adapters. Default reads/writes are deliberately closed to product use.
export async function upsertDailyPreservingActivity(row, {
  // Injected so the rule can be tested without a database. A module's internal
  // calls do not go through its own exports, so spying on them is not an
  // option — and this rule is too consequential to leave untested.
  read = readDailyRange,
  write = upsertDaily,
} = {}) {
  if (row.activity_recorded) return write(row);

  const existing = await read(row.day, row.day);
  const measured = existing?.rows?.[0];
  if (!measured?.activity_recorded) return write(row);

  return write({
    ...row,
    active_users: measured.active_users,
    returning_users: measured.returning_users,
    inactive_users: measured.inactive_users,
    inactive_window_days: measured.inactive_window_days,
    activity_recorded: true,
  });
}

export async function upsertDaily() {
  assertLegalReleaseReady();
  throw Object.assign(new Error("Exact daily audience writes are closed; use the protected snapshot authority."), { code: "legacy_audience_writes_closed" });
}

// ─── Activity, from the session store ───────────────────────────────────────

/**
 * User ids with a live session, and when each was last active.
 *
 * The store writes `sess` as `json` (not `jsonb`), which has no containment
 * operator, so the shape has to be read here — the same constraint
 * `roraArch/models/sessionModel.js` documents. The table is small by design:
 * it prunes every 15 minutes and holds live sessions only.
 *
 * @returns {Promise<{ lastActivityByUser: Map<number, number>|null, sessions: number }>}
 */
export async function readLiveSessionActivity() {
  assertAudienceProcessingApproved();
  const data = [];
  // JSON path projection works for json as well as jsonb. Never pull the
  // cookie, OAuth/pending state, CSRF material or the full serialized user.
  for (let offset = 0; ; offset += SCAN_PAGE) {
    const { data: page, error } = await supabase.from(SESSION_TABLE)
      .select("userId:sess->user->>id,lastActivity:sess->>lastActivity")
      .gt("expire", new Date().toISOString()).order("sid")
      .range(offset, offset + SCAN_PAGE - 1);
    if (error) {
      logger.warn({ code: error.code, context: "audienceDailyModel" }, "Session activity read failed");
      return { lastActivityByUser: null, sessions: 0 };
    }
    data.push(...(page || []));
    if (!page || page.length < SCAN_PAGE) break;
  }

  const lastActivityByUser = new Map();
  for (const row of data || []) {
    const userId = Number(row?.userId);
    if (!Number.isFinite(userId) || userId <= 0) continue;

    // `lastActivity` is written by the session layer as epoch ms. Where it is
    // absent the session's own expiry is the only evidence, and an expiry is
    // not an activity time — such a row counts toward "has a live session"
    // and not toward any particular day.
    const raw = Number(row?.lastActivity);
    const at = Number.isFinite(raw) && raw > 0 ? raw : null;
    const known = lastActivityByUser.get(userId);
    if (at !== null && (known === undefined || known === null || at > known)) {
      lastActivityByUser.set(userId, at);
    } else if (!lastActivityByUser.has(userId)) {
      lastActivityByUser.set(userId, at);
    }
  }

  return { lastActivityByUser, sessions: (data || []).length };
}

/** The subset of `lastActivityByUser` whose activity falls on `day`. */
export function activeOn(lastActivityByUser, day) {
  if (!lastActivityByUser) return null;
  const start = Date.parse(`${day}T00:00:00.000Z`);
  const end = Date.parse(`${nextDay(day)}T00:00:00.000Z`);
  const active = new Set();

  for (const [userId, at] of lastActivityByUser) {
    if (at === null) continue;
    if (at >= start && at < end) active.add(userId);
  }
  return active;
}

/** Accounts whose last activity is older than the window, or absent entirely. */
export function inactiveCount({ totalAccounts, lastActivityByUser, asOf, windowDays }) {
  if (!lastActivityByUser || typeof totalAccounts !== "number") return null;
  const cutoff = Date.parse(`${dayKey(asOf)}T00:00:00.000Z`) - windowDays * 86_400_000;

  let recentlyActive = 0;
  for (const at of lastActivityByUser.values()) {
    if (at !== null && at >= cutoff) recentlyActive += 1;
  }
  // Everything the session window cannot vouch for is inactive by this
  // definition, which is only sound because the window (30 days) is at least
  // as long as the inactivity threshold. The service enforces that.
  return Math.max(0, totalAccounts - recentlyActive);
}

function nextDay(day) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export const __test = Object.freeze({ nextDay });

// Production paths return only frozen, disclosure-controlled SQL outputs.
export async function readProtectedSnapshots(from, to) {
  const { data, error } = await supabase.rpc("read_audience_snapshots_v1", { p_from: from, p_to: to });
  if (error) throw error;
  return data || [];
}
export async function releaseProtectedSnapshot(day) {
  assertAudienceProcessingApproved();
  const { data, error } = await supabase.rpc("release_audience_snapshot_v1", { p_day: day });
  if (error) throw error;
  return data;
}
