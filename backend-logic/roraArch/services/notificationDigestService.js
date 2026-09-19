/**
 * Sends the email digest.
 *
 * Reads what already survived the emission gate — nothing here re-decides
 * whether a person wanted a notification, only whether to also email them a
 * summary of the ones they have not read yet.
 *
 * Driven by `scripts/sendNotificationDigests.mjs` on a schedule. Safe to run
 * more often than the digest window: `isDigestDue` is the floor, and
 * `lastSentAt` advances only on an actual send.
 */
import { supabase } from "../../shared/db.js";
import * as settingsModel from "../models/settingsModel.js";
import * as identityModel from "../models/identityModel.js";
import { resolveEmail } from "../contracts/protectedFields.js";
import { sendTransactionalEmail } from "./emailSender.js";
import {
  buildDigestGroups,
  isDigestDue,
  normalizeDigestFrequency,
  renderDigest,
} from "../contracts/notificationDigest.js";
import { logger } from "../../shared/logger.js";

const DIGEST_PURPOSE = "notification_digest";

/** Cap per digest — a person with 4,000 unread does not need an exact count. */
const MAX_EVENTS_SCANNED = 500;

function siteOrigin() {
  return String(
    process.env.FRONTEND_URL
    || process.env.PUBLIC_SITE_URL
    || "",
  ).trim().replace(/\/+$/, "");
}

/**
 * Unread, undismissed events since the last digest.
 *
 * Only UNREAD rows count. Someone who already opened Rora and read them does
 * not need an email telling them what they just looked at.
 */
async function fetchDigestableEvents(userId, since) {
  let query = supabase
    .from("inbox_events")
    .select("event_type, created_at")
    .eq("user_id", userId)
    .in("status", ["unread", "actionable"])
    .order("created_at", { ascending: false })
    .limit(MAX_EVENTS_SCANNED);

  if (since) query = query.gt("created_at", since);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Build and send one user's digest.
 *
 * @returns {Promise<{ sent: boolean, reason: string|null, total: number }>}
 */
export async function sendDigestForUser(userId, { now = Date.now(), dryRun = false } = {}) {
  const row = await settingsModel.getSettingsRow(userId);
  const settings = row?.settings || {};
  const digest = settings?.notifications?.emailDigest || {};

  if (digest.enabled !== true) {
    return { sent: false, reason: "not_enabled", total: 0 };
  }

  const frequency = normalizeDigestFrequency(digest.frequency);
  if (!isDigestDue({ frequency, lastSentAt: digest.lastSentAt, now })) {
    return { sent: false, reason: "not_due", total: 0 };
  }

  // The address comes from the account row (sealed there). The settings
  // document no longer keeps a copy, so reading it there would silently stop
  // every digest once the copies are retired.
  const account = await identityModel.findUserById(userId);
  const email = String(resolveEmail({ row: account }) || "").trim().toLowerCase();
  if (!email) {
    return { sent: false, reason: "no_email", total: 0 };
  }

  const events = await fetchDigestableEvents(userId, digest.lastSentAt || null);
  const { groups, total } = buildDigestGroups(events);

  if (total === 0) {
    // Nothing waiting. Do NOT advance lastSentAt — an empty period should not
    // push the next digest a full window away from what it would otherwise be.
    return { sent: false, reason: "nothing_to_send", total: 0 };
  }

  const origin = siteOrigin();
  const { subject, text, html } = renderDigest({
    groups,
    total,
    frequency,
    inboxUrl: `${origin}/main/inbox`,
    settingsUrl: `${origin}/settings`,
  });

  if (dryRun) {
    return { sent: false, reason: "dry_run", total, subject };
  }

  await sendTransactionalEmail({ to: email, subject, text, html, purpose: DIGEST_PURPOSE });

  // Advance the marker only after a successful send. A send that throws leaves
  // it where it was, so the next run retries the same window rather than
  // silently dropping a period's notifications.
  //
  // Only the marker moves, and it moves on the document as it stands NOW: the
  // digest settings read above are minutes old by the time a batch reaches
  // here, and writing them back would switch a digest the person just turned
  // off straight back on.
  await settingsModel.updateSettingsDocument(userId, (current) => {
    const notifications = current.notifications && typeof current.notifications === "object"
      ? current.notifications
      : {};
    const currentDigest = notifications.emailDigest && typeof notifications.emailDigest === "object"
      ? notifications.emailDigest
      : {};
    return {
      ...current,
      notifications: {
        ...notifications,
        emailDigest: {
          ...currentDigest,
          frequency: currentDigest.frequency || frequency,
          lastSentAt: new Date(now).toISOString(),
        },
      },
    };
  });

  logger.info({ userId, total, frequency, context: "notificationDigest" }, "Digest sent");
  return { sent: true, reason: null, total };
}

/**
 * Every user who has opted in. Small table; a full scan is correct here.
 */
export async function listDigestSubscribers() {
  const { data, error } = await supabase
    .from("rora_main_settings")
    .select("user_id, settings");
  if (error) throw error;

  return (data || [])
    .filter((row) => row?.settings?.notifications?.emailDigest?.enabled === true)
    .map((row) => Number(row.user_id))
    .filter((id) => Number.isInteger(id) && id > 0);
}

/**
 * Run the whole sweep.
 */
export async function runDigestSweep({ dryRun = false } = {}) {
  const subscribers = await listDigestSubscribers();
  const summary = { subscribers: subscribers.length, sent: 0, skipped: 0, failed: 0, reasons: {} };

  for (const userId of subscribers) {
    try {
      const result = await sendDigestForUser(userId, { dryRun });
      if (result.sent) {
        summary.sent += 1;
      } else {
        summary.skipped += 1;
        summary.reasons[result.reason] = (summary.reasons[result.reason] || 0) + 1;
      }
    } catch (error) {
      summary.failed += 1;
      // One bad address must not stop the sweep for everyone else.
      logger.error(
        { err: error, userId, context: "notificationDigest.sweep" },
        "Digest failed for one user; continuing",
      );
    }
  }

  return summary;
}
