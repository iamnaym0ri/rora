/**
 * GET/PATCH /rora/main/onboarding — the Rora Main tutorial.
 *
 * Decisions live in contracts/onboarding.js; this file only reads facts and
 * persists the record. See that file's header for the lifecycle rules.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as settingsModel from "../models/settingsModel.js";
import { migrateSettings } from "../contracts/mainSettingsSchema.js";
import { DEFAULT_PROFILE_PICTURE_URL } from "../contracts/profileDefaults.js";
import {
  OWNED_VERSE_STATUSES,
  applyTutorialAction,
  buildOnboardingPayload,
  deriveTaskState,
  hasJoinedVerse,
  isProfileCustomized,
  isTutorialEligible,
  normalizeTutorialRecord,
  readShowFirstSteps,
  resolveAutoStartSince,
  shouldObserveTasks,
} from "../contracts/onboarding.js";

const PREDEFINED_KEYS_TTL_MS = 5 * 60 * 1000;
// Enough rows to find one that counts; nobody's first steps need more.
const FACT_ROW_LIMIT = 100;

let predefinedKeysCache = { at: 0, keys: null };

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Run one read. A failure is logged and answered with `undefined`, which the
 * fact derivation turns into "not measured" — one slow table must not blank
 * the whole list, and must never read as "not done".
 */
async function probe(userId, label, run) {
  try {
    const { data, error } = await run();
    if (error) throw error;
    return data;
  } catch (err) {
    logger.warn({ err, userId, probe: label, context: "onboarding.facts" }, "Onboarding fact could not be read");
    return undefined;
  }
}

function exists(rows) {
  if (rows === undefined) return null;
  return Array.isArray(rows) ? rows.length > 0 : Boolean(rows);
}

async function loadPredefinedKeys(userId) {
  if (predefinedKeysCache.keys && Date.now() - predefinedKeysCache.at < PREDEFINED_KEYS_TTL_MS) {
    return predefinedKeysCache.keys;
  }
  const rows = await probe(userId, "predefined-verses", () => supabase
    .from("verses")
    .select("template_key")
    .eq("is_predefined", true)
    .eq("status", "active"));
  if (!Array.isArray(rows)) return null; // never cache a failed read
  const keys = new Set(rows.map((row) => String(row?.template_key || "").trim().toLowerCase()).filter(Boolean));
  predefinedKeysCache = { at: Date.now(), keys };
  return keys;
}

async function loadTaskFacts(userId) {
  const [
    ownedVerses,
    memberships,
    subaccounts,
    predefinedKeys,
    friends,
    friendRequests,
    invites,
    referrals,
    profile,
  ] = await Promise.all([
    probe(userId, "owned-verse", () => supabase
      .from("verses")
      .select("verse_id")
      .eq("owner_user_id", userId)
      .in("status", OWNED_VERSE_STATUSES)
      .limit(1)),
    probe(userId, "memberships", () => supabase
      .from("verse_memberships")
      .select("verse_id, verse:verses (owner_user_id, is_predefined, template_key, status)")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(FACT_ROW_LIMIT)),
    probe(userId, "subaccounts", () => supabase
      .from("verse_sub_accounts")
      .select("versetype")
      .eq("user_id", userId)
      .is("deactivated_at", null)
      .is("purged_at", null)
      .limit(FACT_ROW_LIMIT)),
    loadPredefinedKeys(userId),
    probe(userId, "friends", () => supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId)
      .limit(1)),
    probe(userId, "friend-requests", () => supabase
      .from("notifications")
      .select("id")
      .eq("sender_id", userId)
      .eq("type", "friend_request")
      .limit(1)),
    probe(userId, "invites", () => supabase
      .from("verse_invites")
      .select("id")
      .eq("created_by", userId)
      .limit(1)),
    probe(userId, "referrals", () => supabase
      .from("verse_referrals")
      .select("id")
      .eq("referrer_user_id", userId)
      .limit(1)),
    probe(userId, "profile", () => supabase
      .from("user_profiles")
      .select("profile_picture, bio")
      .eq("user_id", userId)
      .maybeSingle()),
  ]);

  return {
    ownsVerse: exists(ownedVerses),
    joinedVerse: hasJoinedVerse({ userId, memberships, subaccounts, predefinedKeys }),
    hasFriend: exists(friends),
    sentFriendRequest: exists(friendRequests),
    sentInvite: exists(invites),
    sharedReferral: exists(referrals),
    profileCustomized: profile === undefined ? null : isProfileCustomized(profile, DEFAULT_PROFILE_PICTURE_URL),
  };
}

// A failed read answers null, which closes auto-start (never opens it) while
// the record and the first steps still load.
async function readAccountCreatedAt(userId) {
  const row = await probe(userId, "account-created", () => supabase
    .from("rora")
    .select("created_at")
    .eq("id", userId)
    .maybeSingle());
  return row?.created_at || null;
}

/**
 * Apply one action to the stored record through the shared conflict-safe
 * settings update (`settingsModel.updateSettingsDocument`): a Settings save
 * landing between our read and write costs a re-read, not the other write —
 * and no other settings writer can write back a stale copy of this record.
 */
async function writeTutorialRecord(userId, action, now = new Date()) {
  let record = null;
  let showFirstSteps = true;
  await settingsModel.updateSettingsDocument(userId, (current) => {
    const stored = migrateSettings(current);
    const result = applyTutorialAction(stored?.onboarding?.tutorial, action, now);
    record = result.record;
    showFirstSteps = readShowFirstSteps(stored);
    if (!result.changed) return null;
    return {
      ...stored,
      onboarding: {
        ...(isPlainObject(stored.onboarding) ? stored.onboarding : {}),
        tutorial: result.record,
      },
    };
  });
  return { record, showFirstSteps };
}

export async function getOnboarding(req, res) {
  const userId = Number(req.user?.id);
  if (!Number.isInteger(userId) || userId <= 0) return res.status(401).json({ message: "Unauthorized" });

  try {
    const [row, createdAt] = await Promise.all([
      settingsModel.getSettingsRow(userId),
      readAccountCreatedAt(userId),
    ]);
    const record = normalizeTutorialRecord(row?.settings?.onboarding?.tutorial);
    const eligible = isTutorialEligible(record, createdAt, resolveAutoStartSince());
    const requested = String(req.query?.include || "") === "tasks";
    const showFirstSteps = readShowFirstSteps(row?.settings);
    const tasks = shouldObserveTasks(record, eligible, requested, showFirstSteps)
      ? deriveTaskState(await loadTaskFacts(userId))
      : null;
    return res.status(200).json(buildOnboardingPayload({ record, eligible, tasks, showFirstSteps }));
  } catch (error) {
    // The client treats any failure as "unknown" and keeps the tour closed.
    logger.error({ err: error, userId, context: "getOnboarding" }, "Failed to load onboarding");
    return res.status(500).json({ message: "Failed to load onboarding" });
  }
}

export async function updateOnboarding(req, res) {
  const userId = Number(req.user?.id);
  if (!Number.isInteger(userId) || userId <= 0) return res.status(401).json({ message: "Unauthorized" });

  try {
    const { record, showFirstSteps } = await writeTutorialRecord(userId, req.body);
    return res.status(200).json(buildOnboardingPayload({
      record,
      eligible: record.status === "active",
      showFirstSteps,
    }));
  } catch (error) {
    if (error?.code === "40001") {
      return res.status(409).json({ code: "onboarding_busy", message: "Your settings are being saved elsewhere. Try again." });
    }
    logger.error({ err: error, userId, context: "updateOnboarding" }, "Failed to update onboarding");
    return res.status(500).json({ message: "Failed to update onboarding" });
  }
}
