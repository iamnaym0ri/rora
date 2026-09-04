// SELF-VERSE REBUILD — Phase 10B Boundary Banner (refreshed from Phase 2)
// Owner: mixed (predefined-leaning shared hub)
// Policy: `joinVerse`, `leaveVerse`, `setDefaultVerse`, `updatePinnedVerse`,
//   and `toggleFavouriteVerse` are now instance-aware: when a numeric
//   `verseId` is supplied on the request, membership is validated through
//   `findSubaccountByVerseId` (verse_memberships keyed by user_id+verse_id)
//   and the mirror helpers update the specific subaccount instance via
//   subaccount_id rather than versetype. The legacy versetype-keyed branch
//   is preserved for predefined-style callers without a verseId. Settings
//   carry both versetype lists (back-compat) and parallel verseId lists
//   (`defaultVerseId`, `favouriteVerseIds`, `quickSwitchPinnedVerseIds`)
//   so two self-verses sharing a template can be addressed independently.
// Future-phase repair: a follow-up pass may retire the versetype lists once
//   all consumers (recommendation snapshot, frontend settings UI, exports)
//   are migrated onto the verseId lists.
// See: docs/self-verse-rebuild/phase-2/PHASE_2_HUB_AWARENESS_PLAN.md
//      docs/self-verse-rebuild/phase-10/PHASE_10B_CLAUDE_REPAIR_PLAN.md

import * as verseHubModel from "../models/verseHubModel.js";
import * as socialModel from "../models/socialModel.js";
import * as messagingModel from "../models/messagingModel.js";
import * as identityModel from "../models/identityModel.js";
import * as settingsModel from "../models/settingsModel.js";
import {
  buildRecommendationSnapshot,
  recordVerseSignal,
  searchVersesForUser,
  invalidateSnapshotCache,
} from "./recommendationService.js";
import { recordEventSafe } from "./verseEventService.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { refuseIfContained } from "../../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../../verseSupportArch/verseAccessRegistry.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";

function summarizeFriendVerseActivity(friendVerseParticipation = {}) {
  return Object.entries(friendVerseParticipation || {})
    .map(([verseType, friendCount]) => ({
      verseType,
      friendCount: Number(friendCount || 0),
    }))
    .filter((row) => row.friendCount > 0)
    .sort((a, b) => b.friendCount - a.friendCount)
    .slice(0, 6);
}

function compactNotifications(items = []) {
  return (items || [])
    .slice(0, 8)
    .map((item) => ({
      id: item.id,
      type: item.type || null,
      message: item.message || "",
      friendStatus: item.friend_status || null,
      createdAt: item.created_at || null,
      link: item.link || null,
      pfp: item.pfp || null,
    }));
}

function normalizeVerseType(value) {
  return String(value || "").trim().toLowerCase();
}

function compactError(error) {
  return {
    message: error?.message || null,
    code: error?.code || null,
    details: error?.details || null,
    hint: error?.hint || null,
  };
}

function isDuplicateSubaccountError(error) {
  const code = String(error?.code || "").toUpperCase();
  const msg = String(error?.message || "").toLowerCase();
  return (
    code === "23505" ||
    msg.includes("duplicate key") ||
    msg.includes("already exists") ||
    msg.includes("unique")
  );
}

function mergeSettings(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return base || {};
  }

  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      out[key] &&
      typeof out[key] === "object" &&
      !Array.isArray(out[key])
    ) {
      out[key] = mergeSettings(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function listToLower(values) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => normalizeVerseType(value))
        .filter(Boolean)
    )
  );
}

async function updateUserSettings(userId, patch) {
  const row = await settingsModel.getSettingsRow(userId);
  const current = row?.settings && typeof row.settings === "object" ? row.settings : {};
  const merged = mergeSettings(current, patch);
  const saved = await settingsModel.upsertSettingsRow(userId, merged);
  return saved?.settings || merged;
}

function deriveWhatMattersNext({
  snapshot,
  unreadMessageThreads,
  notifications,
  defaultVerse,
}) {
  const list = [];

  if (Number(unreadMessageThreads || 0) > 0) {
    list.push({
      kind: "messages",
      label: `${unreadMessageThreads} unread message thread${unreadMessageThreads > 1 ? "s" : ""}`,
      action: { type: "open_section", target: "messages", label: "Open Messages" },
    });
  }

  if ((snapshot?.recommendedVerses || []).length > 0) {
    const top = snapshot.recommendedVerses[0];
    list.push({
      kind: "recommendation",
      label: `Try ${top.title}`,
      reason: top.reasonSummary || null,
      action: { type: "open_section", target: "verses", label: "Open Verse Hub" },
    });
  }

  if (!defaultVerse && (snapshot?.joinedVerses || []).length > 0) {
    list.push({
      kind: "subaccount",
      label: "Set a default verse for faster switching",
      action: { type: "open_route", target: "/settings", label: "Open Settings" },
    });
  }

  if ((notifications || []).length > 0) {
    list.push({
      kind: "social",
      label: `${notifications.length} notification${notifications.length > 1 ? "s" : ""} need attention`,
      action: { type: "open_route", target: "/activity", label: "Open Activity" },
    });
  }

  return list.slice(0, 6);
}

function buildQuickActions(snapshot) {
  const actions = [
    { type: "open_section", target: "verses", label: "Open Verse Hub" },
    { type: "open_section", target: "messages", label: "Open Messages" },
    { type: "open_route", target: "/settings", label: "Open Settings" },
  ];

  const defaultVerse = snapshot?.settingsContext?.defaultVerse || null;
  if (defaultVerse) {
    actions.push({
      type: "open_verse",
      target: defaultVerse,
      label: `Enter ${defaultVerse}`,
    });
  }

  const pinned = Array.isArray(snapshot?.settingsContext?.pinnedVerses)
    ? snapshot.settingsContext.pinnedVerses
    : [];
  for (const verseType of pinned.slice(0, 2)) {
    if (verseType === defaultVerse) continue;
    actions.push({
      type: "open_verse",
      target: verseType,
      label: `Quick Switch ${verseType}`,
    });
  }

  return actions.slice(0, 6);
}

export async function getJoinedVerses(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const snapshot = await buildRecommendationSnapshot(userId);
    const subaccounts = snapshot.subaccountPanel.map((row) => ({
      id: row.subaccountId,
      versetype: row.verseType,
      verse_id: row.verseId || null,
      slug: row.slug || null,
      is_predefined: row.isPredefined === true,
      default_surface: row.defaultSurface || null,
      archetype: row.archetype || null,
      profile_data: row.profile || {},
      created_at: row.createdAt || null,
      last_used_at: row.lastUsedAt || null,
      is_default: !!row.isDefault,
      is_pinned: !!row.isPinned,
    }));

    return res.status(200).json(projectMediaDeep({
      message: "Joined verses fetched",
      subaccounts,
      settingsContext: snapshot.settingsContext,
    }));
  } catch (err) {
    logger.error({ err, context: 'getJoinedVerses' }, 'Failed to fetch joined verses');
    return res.status(500).json({ message: "Failed to fetch joined verses" });
  }
}

export async function joinVerse(req, res) {
  const user = req.user;
  const userId = user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const verseType = normalizeVerseType(req.body?.verseType);
  if (!verseType) {
    return res.status(400).json({ message: "verseType is required" });
  }
  const verseId = req.body?.verseId != null ? Number(req.body.verseId) : undefined;
  if (verseType === "aesthetic_club" && !(Number.isFinite(verseId) && verseId > 0)) {
    return res.status(400).json({ message: "verseId is required for a self Verse" });
  }

  try {
    // Platform containment, class `join`. Blocks at BOTH states: `restricted`
    // exists precisely to stop new people arriving while existing members keep
    // working, so the admission path is where it bites.
    if (Number.isFinite(verseId) && verseId > 0
      && await refuseIfContained(res, verseId, { blockAt: blockStatesFor(ACCESS_CLASS.JOIN) })) {
      return undefined;
    }

    let resolvedVerse = null;
    if (Number.isFinite(verseId) && verseId > 0) {
      const { data, error } = await supabase
        .from("verses")
        .select("verse_id, template_key, visibility, status, is_predefined")
        .eq("verse_id", verseId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ message: "Verse not found" });
      if (normalizeVerseType(data.template_key) !== verseType) {
        return res.status(400).json({ message: "verseId does not match verseType" });
      }
      if (normalizeVerseType(data.status) !== "active") {
        return res.status(409).json({ message: "Verse is not active" });
      }
      resolvedVerse = data;
    }
    const isSelfVerseJoin = resolvedVerse?.is_predefined === false;
    if (!isSelfVerseJoin) {
      const metadata = await getVerseMetadata(verseType);
      const metadataStatus = normalizeVerseType(metadata?.status);
      if (!metadata || metadata.isEnabled !== true) {
        return res.status(404).json({ message: "Verse not found" });
      }
      if (!metadata.isPublic || !["active", "beta"].includes(metadataStatus)) {
        return res.status(409).json({ message: "Verse is not available to join" });
      }
    }
    const recordSuccessfulJoin = async (surface) => {
      // The legacy settings learner is predefined-keyed. Writing a self Verse
      // there would collapse every instance onto its shared template.
      if (!isSelfVerseJoin) {
        await recordVerseSignal(userId, { verseType, action: "join" });
      }
      await recordEventSafe(userId, {
        verseKey: verseType,
        eventType: "join",
        surface,
        verseId,
        isPredefined: resolvedVerse?.is_predefined,
      });
      invalidateSnapshotCache(userId);
    };

    let existing = null;
    if (Number.isFinite(verseId) && verseId > 0) {
      // Instance-aware: look up by (user_id, verse_id) so two self verses
      // sharing a template do not collide on "already joined".
      existing = await verseHubModel.findSubaccountByVerseId(userId, verseId);
      if (existing && (existing.deactivated_at || existing.purged_at)) {
        existing = null;
      }
    } else {
      const joinedRows = await verseHubModel.getJoinedVerseSubaccounts(userId);
      existing = (joinedRows || []).find(
        (row) => normalizeVerseType(row.versetype) === verseType
      ) || null;
    }

    if (existing) {
      return res.status(200).json({
        message: "Verse already joined",
        subaccount: {
          id: existing.id,
          versetype: existing.versetype,
          profile_data: existing.profiledata || {},
          created_at: existing.created_at || null,
          acc_settings: existing.acc_settings || {},
        },
        alreadyJoined: true,
      });
    }

    // Check for deactivated subaccount (rejoin within 30-day window).
    // Instance-aware when verseId is supplied; falls back to versetype-keyed
    // lookup for the legacy predefined-style call shape.
    const deactivated = Number.isFinite(verseId) && verseId > 0
      ? await verseHubModel.findSubaccountByVerseId(userId, verseId)
      : await verseHubModel.findSubaccount(userId, verseType);
    if (deactivated && deactivated.deactivated_at && !deactivated.purged_at) {
      const reactivated = Number.isFinite(verseId) && verseId > 0
        ? await identityModel.subAccCreation(user, verseType, verseId, "member")
        : await verseHubModel.reactivateSubaccount(deactivated.id);
      if (reactivated) {
        await recordSuccessfulJoin("rejoin");
        return res.status(200).json({
          message: "Verse rejoined — your previous identity has been restored",
          subaccount: {
            id: reactivated.id,
            versetype: reactivated.versetype,
            profile_data: reactivated.profiledata || {},
            created_at: reactivated.created_at || null,
            acc_settings: reactivated.acc_settings || {},
          },
          alreadyJoined: false,
          reactivated: true,
        });
      }
    }

    // New joins through the generic Hub endpoint are public-only. Invite-only
    // and unlisted Verses retain their dedicated invite/role admission paths;
    // a numeric id must not become an access-control bypass.
    if (isSelfVerseJoin && normalizeVerseType(resolvedVerse?.visibility) !== "public") {
      return res.status(403).json({ message: "This Verse requires an invite" });
    }

    let created;
    try {
      created = await identityModel.subAccCreation(user, verseType, verseId, "member");
    } catch (createError) {
      if (isDuplicateSubaccountError(createError)) {
        return res.status(200).json({
          message: "Verse already joined",
          subaccount: {
            id: null,
            versetype: verseType,
            profile_data: {},
            created_at: null,
            acc_settings: {},
          },
          alreadyJoined: true,
          duplicateDetected: true,
        });
      }
      throw createError;
    }

    await recordSuccessfulJoin("joinVerse");
    return res.status(201).json({
      message: "Verse joined",
      subaccount: created,
      alreadyJoined: false,
    });
  } catch (error) {
    logger.error({ err: error, context: 'joinVerse' }, 'Failed to join verse');
    return res.status(500).json({
      message: "Failed to join verse",
      ...(process.env.NODE_ENV === "production"
        ? {}
        : { detail: error?.message || "unknown error", code: error?.code || null }),
    });
  }
}

export async function recordFeedback(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const verseType = normalizeVerseType(req.body?.verseType);
  const action = String(req.body?.action || "").trim().toLowerCase();
  if (!verseType || !["dismiss", "undismiss"].includes(action)) {
    return res.status(400).json({ message: "verseType and action are required" });
  }
  const rawVerseId = req.body?.verseId;
  const verseId = rawVerseId == null ? null : Number(rawVerseId);
  if (verseType === "aesthetic_club" && !(Number.isFinite(verseId) && verseId > 0)) {
    return res.status(400).json({ message: "verseId is required for self-Verse feedback" });
  }

  try {
    let resolvedVerse = null;
    if (Number.isFinite(verseId) && verseId > 0) {
      const { data, error } = await supabase
        .from("verses")
        .select("verse_id, template_key, is_predefined")
        .eq("verse_id", verseId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ message: "Verse not found" });
      if (normalizeVerseType(data.template_key) !== verseType) {
        return res.status(400).json({ message: "verseId does not match verseType" });
      }
      resolvedVerse = data;
    }
    const isSelfVerse = resolvedVerse?.is_predefined === false;
    const event = await recordEventSafe(userId, {
      verseKey: verseType,
      eventType: action,
      surface: "feedback",
      verseId: Number.isFinite(verseId) && verseId > 0 ? verseId : undefined,
      isPredefined: resolvedVerse?.is_predefined,
    });
    if (!event.ok) throw new Error(event.error || "Recommendation event was rejected");
    let signal = null;
    if (!isSelfVerse) {
      signal = await recordVerseSignal(userId, { verseType, action });
    }
    invalidateSnapshotCache(userId);
    return res.status(200).json({
      message: "Feedback recorded",
      signal: {
        candidateId: event.verseContext?.isPredefined === true
          ? `predefined:${verseType}`
          : `verse:${Number(event.verseContext?.verseId)}`,
        verseType: signal?.verseType || verseType,
        action: signal?.action || action,
        lastUpdatedAt: signal?.state?.lastUpdatedAt || new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error({ err: error, context: 'recordFeedback' }, 'Failed to record feedback');
    if (String(error?.message || "").toLowerCase().includes("unsupported")) {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Failed to record recommendation feedback" });
  }
}

export async function setDefaultVerse(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const verseType = normalizeVerseType(req.body?.verseType);
  if (!verseType) return res.status(400).json({ message: "verseType is required" });
  // PHASE-10B Task 7: instance-aware default verse. When verseId is supplied,
  // membership is validated via verse_memberships and the settings carry both
  // versetype (back-compat) and verseId.
  const rawVerseId = req.body?.verseId;
  const parsedVerseId = rawVerseId != null ? Number(rawVerseId) : null;
  const numericVerseId = Number.isFinite(parsedVerseId) && parsedVerseId > 0 ? parsedVerseId : null;

  try {
    if (numericVerseId) {
      const sub = await verseHubModel.findSubaccountByVerseId(userId, numericVerseId);
      if (!sub || sub.deactivated_at) {
        return res.status(400).json({ message: "Default verse must be one of your joined verses" });
      }
    } else {
      const joinedRows = await verseHubModel.getJoinedVerseSubaccounts(userId);
      const joined = (joinedRows || []).some((row) => normalizeVerseType(row.versetype) === verseType);
      if (!joined) {
        return res.status(400).json({ message: "Default verse must be one of your joined verses" });
      }
    }

    const settings = await updateUserSettings(userId, {
      verses: {
        defaultVerse: verseType,
        defaultVerseId: numericVerseId,
      },
    });
    await verseHubModel.mirrorDefaultVerseFlag(userId, verseType, numericVerseId);

    // Invalidate recommendation cache immediately
    invalidateSnapshotCache(userId);

    await recordVerseSignal(userId, { verseType, action: "enter" });
    recordEventSafe(userId, { verseKey: verseType, eventType: "enter", surface: "setDefault", verseId: numericVerseId });
    return res.status(200).json({
      message: "Default verse updated",
      defaultVerse: settings?.verses?.defaultVerse || verseType,
      defaultVerseId: settings?.verses?.defaultVerseId ?? numericVerseId,
    });
  } catch (error) {
    logger.error({ err: error, context: 'setDefaultVerse' }, 'Failed to set default verse');
    return res.status(500).json({ message: "Failed to update default verse" });
  }
}

function dedupeNumericIds(values) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((v) => Number(v))
        .filter((n) => Number.isFinite(n) && n > 0)
    )
  );
}

function favouriteOrderToken(verseType, verseId = null) {
  const numericVerseId = Number(verseId);
  if (Number.isFinite(numericVerseId) && numericVerseId > 0) return `verse:${numericVerseId}`;
  const key = normalizeVerseType(verseType);
  return key ? `predefined:${key}` : "";
}

function normalizeFavouriteOrder(values, favouriteVerses = [], favouriteVerseIds = []) {
  const validTokens = new Set([
    ...listToLower(favouriteVerses).map((key) => favouriteOrderToken(key)),
    ...dedupeNumericIds(favouriteVerseIds).map((verseId) => favouriteOrderToken("", verseId)),
  ]);
  const ordered = [];
  const seen = new Set();
  for (const value of Array.isArray(values) ? values : []) {
    const raw = String(value || "").trim().toLowerCase();
    const verseId = raw.match(/^(?:verse|self):(\d+)$/)?.[1];
    const token = verseId
      ? favouriteOrderToken("", Number(verseId))
      : favouriteOrderToken(raw.replace(/^predefined:/, ""));
    if (!token || !validTokens.has(token) || seen.has(token)) continue;
    seen.add(token);
    ordered.push(token);
  }

  // Backfill settings written before the unified order existed. The legacy
  // arrays append new favourites, so reversing each yields newest-first.
  const legacyNewestFirst = [
    ...dedupeNumericIds(favouriteVerseIds).map((verseId) => favouriteOrderToken("", verseId)).reverse(),
    ...listToLower(favouriteVerses).map((key) => favouriteOrderToken(key)).reverse(),
  ];
  for (const token of legacyNewestFirst) {
    if (!token || seen.has(token)) continue;
    seen.add(token);
    ordered.push(token);
  }
  return ordered;
}

export async function updatePinnedVerse(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const verseType = normalizeVerseType(req.body?.verseType);
  if (!verseType) return res.status(400).json({ message: "verseType is required" });
  // PHASE-10B Task 7: instance-aware pinned verse. When verseId is supplied,
  // membership is validated at the instance level and the settings carry an
  // additional `quickSwitchPinnedVerseIds` list alongside the versetype list
  // for back-compat.
  const rawVerseId = req.body?.verseId;
  const parsedVerseId = rawVerseId != null ? Number(rawVerseId) : null;
  const numericVerseId = Number.isFinite(parsedVerseId) && parsedVerseId > 0 ? parsedVerseId : null;

  const pinnedFlag = req.body?.pinned;

  try {
    if (numericVerseId) {
      const sub = await verseHubModel.findSubaccountByVerseId(userId, numericVerseId);
      if (!sub || sub.deactivated_at) {
        return res.status(400).json({ message: "Pinned verse must be one of your joined verses" });
      }
    } else {
      const joinedRows = await verseHubModel.getJoinedVerseSubaccounts(userId);
      const joined = (joinedRows || []).some((row) => normalizeVerseType(row.versetype) === verseType);
      if (!joined) {
        return res.status(400).json({ message: "Pinned verse must be one of your joined verses" });
      }
    }

    const row = await settingsModel.getSettingsRow(userId);
    const settings = row?.settings && typeof row.settings === "object" ? row.settings : {};
    const existing = listToLower(settings?.platform?.quickSwitchPinnedVerses || []);
    const existingIds = dedupeNumericIds(settings?.platform?.quickSwitchPinnedVerseIds || []);
    const verseTypeSet = new Set(existing);
    const verseIdSet = new Set(existingIds);

    const shouldPin = typeof pinnedFlag === "boolean"
      ? pinnedFlag
      : (numericVerseId ? !verseIdSet.has(numericVerseId) : !verseTypeSet.has(verseType));

    if (shouldPin) {
      verseTypeSet.add(verseType);
      if (numericVerseId) verseIdSet.add(numericVerseId);
    } else {
      verseTypeSet.delete(verseType);
      if (numericVerseId) verseIdSet.delete(numericVerseId);
    }

    const platformPatch = { quickSwitchPinnedVerses: [...verseTypeSet] };
    if (numericVerseId || existingIds.length > 0) {
      platformPatch.quickSwitchPinnedVerseIds = [...verseIdSet];
    }

    const saved = await updateUserSettings(userId, { platform: platformPatch });
    await verseHubModel.mirrorPinnedVerseFlag(userId, verseType, shouldPin, numericVerseId);

    // Invalidate recommendation cache immediately
    invalidateSnapshotCache(userId);

    return res.status(200).json({
      message: shouldPin ? "Verse pinned for quick switch" : "Verse unpinned",
      pinnedVerses: listToLower(saved?.platform?.quickSwitchPinnedVerses || []),
      pinnedVerseIds: dedupeNumericIds(saved?.platform?.quickSwitchPinnedVerseIds || []),
    });
  } catch (error) {
    logger.error({ err: error, context: 'updatePinnedVerse' }, 'Failed to update pinned verses');
    return res.status(500).json({ message: "Failed to update pinned verses" });
  }
}

export async function toggleFavouriteVerse(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const verseType = normalizeVerseType(req.body?.verseType);
  if (!verseType) return res.status(400).json({ message: "verseType is required" });
  // PHASE-10B Task 7: instance-aware favourite verse. When verseId is supplied,
  // the favourite is keyed by verseId instead of (or alongside) versetype so
  // two self-verses sharing a template can be favourited independently.
  const rawVerseId = req.body?.verseId;
  const parsedVerseId = rawVerseId != null ? Number(rawVerseId) : null;
  const numericVerseId = Number.isFinite(parsedVerseId) && parsedVerseId > 0 ? parsedVerseId : null;

  try {
    if (numericVerseId) {
      const sub = await verseHubModel.findSubaccountByVerseId(userId, numericVerseId);
      if (!sub || sub.deactivated_at) {
        return res.status(400).json({ message: "Favourite verse must be one of your joined verses" });
      }
    } else {
      const joinedRows = await verseHubModel.getJoinedVerseSubaccounts(userId);
      const joined = (joinedRows || []).some((row) => normalizeVerseType(row.versetype) === verseType);
      if (!joined) {
        return res.status(400).json({ message: "Favourite verse must be one of your joined verses" });
      }
    }

    const row = await settingsModel.getSettingsRow(userId);
    const settings = row?.settings && typeof row.settings === "object" ? row.settings : {};
    const existing = listToLower(settings?.verses?.favouriteVerses || []);
    const existingIds = dedupeNumericIds(settings?.verses?.favouriteVerseIds || []);
    const existingOrder = normalizeFavouriteOrder(
      settings?.verses?.favouriteVerseOrder,
      existing,
      existingIds,
    );
    const verseTypeSet = new Set(existing);
    const verseIdSet = new Set(existingIds);

    const favourited = numericVerseId
      ? !verseIdSet.has(numericVerseId)
      : !verseTypeSet.has(verseType);
    const orderToken = favouriteOrderToken(verseType, numericVerseId);

    if (favourited) {
      verseTypeSet.add(verseType);
      if (numericVerseId) verseIdSet.add(numericVerseId);
    } else {
      verseTypeSet.delete(verseType);
      if (numericVerseId) verseIdSet.delete(numericVerseId);
    }

    const favouriteVerseOrder = favourited
      ? [orderToken, ...existingOrder.filter((token) => token !== orderToken)]
      : existingOrder.filter((token) => token !== orderToken);
    const versesPatch = { favouriteVerses: [...verseTypeSet], favouriteVerseOrder };
    if (numericVerseId || existingIds.length > 0) {
      versesPatch.favouriteVerseIds = [...verseIdSet];
    }

    const saved = await updateUserSettings(userId, { verses: versesPatch });

    // Invalidate recommendation cache immediately
    invalidateSnapshotCache(userId);

    // V1: emit favourite signal
    recordEventSafe(userId, {
      verseKey: verseType,
      eventType: favourited ? "like" : "unlike",
      surface: "favourite",
    });

    return res.status(200).json({
      message: favourited ? "Verse favourited" : "Verse unfavourited",
      favourited,
      favouriteVerses: listToLower(saved?.verses?.favouriteVerses || []),
      favouriteVerseIds: dedupeNumericIds(saved?.verses?.favouriteVerseIds || []),
      favouriteVerseOrder: normalizeFavouriteOrder(
        saved?.verses?.favouriteVerseOrder,
        saved?.verses?.favouriteVerses,
        saved?.verses?.favouriteVerseIds,
      ),
    });
  } catch (error) {
    logger.error({ err: error, context: 'toggleFavouriteVerse' }, 'Failed to toggle favourite verse');
    return res.status(500).json({ message: "Failed to update favourite verses" });
  }
}

export async function getSubaccountPanel(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const snapshot = await buildRecommendationSnapshot(userId);
    return res.status(200).json(projectMediaDeep({
      message: "Subaccount panel fetched",
      subaccounts: snapshot.subaccountPanel,
      settingsContext: snapshot.settingsContext,
    }));
  } catch (error) {
    logger.error({ err: error, context: 'getSubaccountPanel' }, 'Failed to fetch subaccount panel');
    return res.status(500).json({ message: "Failed to fetch subaccount panel" });
  }
}

export async function getVerseDirectory(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const snapshot = await buildRecommendationSnapshot(userId);
    return res.status(200).json(projectMediaDeep({
      message: "Verse directory fetched",
      verses: snapshot.directory,
      hiddenRecommendations: snapshot.hiddenRecommendations,
      signals: snapshot.signals,
    }));
  } catch (err) {
    logger.error({ err, context: 'getVerseDirectory' }, 'Failed to fetch verse directory');
    return res.status(500).json({ message: "Failed to fetch verse directory" });
  }
}

export async function getRecommendations(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const limit = Math.max(1, Math.min(Number(req.query.limit) || 5, 5));

  try {
    const snapshot = await buildRecommendationSnapshot(userId);
    return res.status(200).json(projectMediaDeep({
      message: "Verse recommendations fetched",
      recommendations: snapshot.recommendedVerses.slice(0, limit),
      buckets: {
        likelyNext: snapshot.recommendedBuckets?.likelyNext?.slice(0, limit) || [],
        friendRelevant: snapshot.recommendedBuckets?.friendRelevant?.slice(0, limit) || [],
        trending: snapshot.recommendedBuckets?.trending?.slice(0, limit) || [],
      },
      hiddenRecommendations: snapshot.hiddenRecommendations || [],
      settingsContext: snapshot.settingsContext,
      signals: snapshot.signals,
      v2: snapshot.v2 || null,
    }));
  } catch (err) {
    logger.error({ err, context: 'getRecommendations' }, 'Failed to fetch recommendations');
    return res.status(500).json({ message: "Failed to fetch recommendations" });
  }
}

export async function getVerseHub(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const snapshot = await buildRecommendationSnapshot(userId);
    return res.status(200).json(projectMediaDeep({
      message: "Verse hub fetched",
      joined: snapshot.joinedVerses,
      recommended: snapshot.recommendedVerses,
      directory: snapshot.directory,
      buckets: snapshot.recommendedBuckets,
      hiddenRecommendations: snapshot.hiddenRecommendations,
      subaccounts: snapshot.subaccountPanel,
      settingsContext: snapshot.settingsContext,
      signals: snapshot.signals,
      v1: snapshot.v1 || null,
      v2: snapshot.v2 || null,
    }));
  } catch (err) {
    logger.error({ err, context: 'getVerseHub' }, 'Failed to fetch verse hub');
    return res.status(500).json({
      message: "Failed to fetch verse hub",
      ...(process.env.NODE_ENV === "production"
        ? {}
        : { detail: err?.message || "unknown error" }),
    });
  }
}

export async function searchVerses(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const query = String(req.query.q || "");

  try {
    const matches = await searchVersesForUser(userId, query);
    return res.status(200).json(projectMediaDeep({
      message: "Verse search complete",
      matches,
    }));
  } catch (err) {
    logger.error({ err, context: 'searchVerses' }, 'Failed to search verses');
    return res.status(500).json({ message: "Failed to search verses" });
  }
}

export async function leaveVerse(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  let verseType = normalizeVerseType(req.body?.verseKey || req.body?.verseType);
  const verseId = req.body?.verseId != null ? Number(req.body.verseId) : undefined;
  const scopedVerseId = Number.isFinite(verseId) && verseId > 0 ? verseId : null;
  if (!verseType && scopedVerseId == null) {
    return res.status(400).json({ message: "verseKey or verseId is required" });
  }

  const reason = req.body?.reason ? String(req.body.reason).trim().slice(0, 500) : null;

  try {
    let resolvedVerse = null;
    if (scopedVerseId != null) {
      const { data: verseRow, error: verseErr } = await supabase
        .from("verses")
        .select("verse_id, owner_user_id, slug, template_key, is_predefined")
        .eq("verse_id", scopedVerseId)
        .maybeSingle();
      if (verseErr) throw verseErr;
      if (!verseRow) return res.status(404).json({ message: "Verse not found" });
      if (verseRow?.owner_user_id != null && Number(verseRow.owner_user_id) === Number(userId)) {
        return res.status(403).json({
          message: "Verse owners cannot leave their own verse.",
          code: "VERSE_OWNER_CANNOT_LEAVE",
        });
      }
      resolvedVerse = verseRow;
      verseType = normalizeVerseType(verseRow.template_key);
    }

    // Prefer membership-aware lookup when verseId is supplied so user-created
    // instances do not collapse onto template-level verseType identity.
    const subaccount = scopedVerseId != null
      ? await verseHubModel.findSubaccountByVerseId(userId, scopedVerseId)
      : await verseHubModel.findSubaccount(userId, verseType);
    if (!subaccount) {
      return res.status(404).json({ message: "You are not a member of this verse" });
    }
    if (subaccount.deactivated_at) {
      return res.status(400).json({ message: "This verse is already deactivated" });
    }

    // Self Verse membership and subaccount are one transactional lifecycle
    // unit. Predefined legacy callers keep the established subaccount path.
    const result = scopedVerseId != null
      ? await verseHubModel.deactivateSelfVerseIdentity(userId, scopedVerseId, reason)
      : await verseHubModel.deactivateSubaccount(subaccount.id, reason);
    if (!result) {
      return res.status(500).json({ message: "Failed to deactivate subaccount" });
    }

    // Clean settings references
    const row = await settingsModel.getSettingsRow(userId);
    const settings = row?.settings && typeof row.settings === "object" ? row.settings : {};
    const patch = {};

    const settingsDefaultVerseId = Number(settings?.verses?.defaultVerseId);
    if (
      scopedVerseId != null
      && Number.isFinite(settingsDefaultVerseId)
      && settingsDefaultVerseId === scopedVerseId
    ) {
      patch.verses = { ...(patch.verses || {}), defaultVerseId: null };
    }

    // Remove from defaultVerse. For instance-aware leaves, keep the legacy
    // versetype key intact so sibling self-verses sharing a recipe are not
    // affected.
    if (scopedVerseId == null && normalizeVerseType(settings?.verses?.defaultVerse) === verseType) {
      patch.verses = { defaultVerse: null };
    }

    const favouriteIds = dedupeNumericIds(settings?.verses?.favouriteVerseIds || []);
    if (scopedVerseId != null && favouriteIds.includes(scopedVerseId)) {
      patch.verses = {
        ...(patch.verses || {}),
        favouriteVerseIds: favouriteIds.filter((id) => id !== scopedVerseId),
      };
    }

    // Remove from favouriteVerses
    const favs = listToLower(settings?.verses?.favouriteVerses || []);
    if (scopedVerseId == null && favs.includes(verseType)) {
      const filtered = favs.filter((v) => v !== verseType);
      patch.verses = { ...(patch.verses || {}), favouriteVerses: filtered };
    }

    const favouriteOrder = normalizeFavouriteOrder(
      settings?.verses?.favouriteVerseOrder,
      settings?.verses?.favouriteVerses,
      settings?.verses?.favouriteVerseIds,
    );
    const leavingFavouriteToken = favouriteOrderToken(verseType, scopedVerseId);
    if (favouriteOrder.includes(leavingFavouriteToken)) {
      patch.verses = {
        ...(patch.verses || {}),
        favouriteVerseOrder: favouriteOrder.filter((token) => token !== leavingFavouriteToken),
      };
    }

    const pinnedIds = dedupeNumericIds(settings?.platform?.quickSwitchPinnedVerseIds || []);
    if (scopedVerseId != null && pinnedIds.includes(scopedVerseId)) {
      patch.platform = {
        ...(patch.platform || {}),
        quickSwitchPinnedVerseIds: pinnedIds.filter((id) => id !== scopedVerseId),
      };
    }

    // Remove from quickSwitchPinnedVerses
    const pins = listToLower(settings?.platform?.quickSwitchPinnedVerses || []);
    if (scopedVerseId == null && pins.includes(verseType)) {
      const filtered = pins.filter((v) => v !== verseType);
      patch.platform = { ...(patch.platform || {}), quickSwitchPinnedVerses: filtered };
    }

    // Remove from verseOverrides
    if (scopedVerseId == null && settings?.verseOverrides?.[verseType]) {
      const overrides = { ...settings.verseOverrides };
      delete overrides[verseType];
      patch.verseOverrides = overrides;
    }

    if (Object.keys(patch).length > 0) {
      await updateUserSettings(userId, patch);
    }

    // Invalidate cache
    invalidateSnapshotCache(userId);

    // A leave removes the active membership exclusion, so persist the canonical
    // transition before returning. Recommendation V2 treats it as a temporary
    // candidate-specific hide and a modest negative taste change, while keeping
    // the semantic distinction from an explicit dismiss in durable history.
    const leaveEvent = await recordEventSafe(userId, {
      verseKey: normalizeVerseType(resolvedVerse?.template_key) || verseType,
      eventType: "leave",
      surface: "leaveVerse",
      verseId: scopedVerseId || undefined,
      slug: resolvedVerse?.slug || undefined,
      isPredefined: resolvedVerse?.is_predefined,
      context: { reason },
    });
    if (!leaveEvent.ok) {
      logger.warn({ userId, verseId: scopedVerseId, verseType }, "Verse leave recommendation signal was not recorded");
    }

    return res.status(200).json({
      message: "Verse left successfully",
      verseKey: verseType,
      deactivatedAt: result.deactivated_at,
      purgeAfter: result.purge_after,
      canRejoinBefore: result.purge_after,
    });
  } catch (error) {
    logger.error({ err: error, context: 'leaveVerse' }, 'Failed to leave verse');
    return res.status(500).json({ message: "Failed to leave verse" });
  }
}

export async function getOverview(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const snapshot = await buildRecommendationSnapshot(userId);
    const friendIds = await verseHubModel.getFriendIds(userId);
    const notifications = await socialModel.getNotifications(userId);
    const unreadMessageThreads = await messagingModel.countUnreadThreads(userId);

    const friendsByVerse = summarizeFriendVerseActivity(
      snapshot.signals?.friendVerseParticipation || {}
    );

    const recentFriendEvents = snapshot.signals?.friendActivityByVerse || {};
    const friendEventHighlights = Object.entries(recentFriendEvents)
      .map(([verseType, count]) => ({
        verseType,
        eventCount: Number(count || 0),
      }))
      .filter((row) => row.eventCount > 0)
      .sort((a, b) => b.eventCount - a.eventCount)
      .slice(0, 6);

    const whatMattersNext = deriveWhatMattersNext({
      snapshot,
      unreadMessageThreads,
      notifications,
      defaultVerse: snapshot.settingsContext?.defaultVerse || null,
    });

    return res.status(200).json({
      message: "Overview fetched",
      account: {
        id: userId,
        username: req.user?.username || null,
        email: req.user?.email || null,
        name: req.user?.name || null,
      },
      metrics: {
        joinedVerses: snapshot.joinedVerses.length,
        recommendedVerses: snapshot.recommendedVerses.length,
        friends: friendIds.length,
        unreadMessageThreads,
        notifications: (notifications || []).length,
      },
      joinedVerses: snapshot.joinedVerses,
      recommendations: snapshot.recommendedVerses.slice(0, 6),
      recommendationBuckets: snapshot.recommendedBuckets,
      hiddenRecommendations: snapshot.hiddenRecommendations,
      subaccounts: {
        items: snapshot.subaccountPanel,
        defaultVerse: snapshot.settingsContext?.defaultVerse || null,
        pinnedVerses: snapshot.settingsContext?.pinnedVerses || [],
      },
      social: {
        friendsByVerse,
        friendEventHighlights,
        recentNotifications: compactNotifications(notifications),
      },
      whatMattersNext,
      quickActions: buildQuickActions(snapshot),
      settingsContext: snapshot.settingsContext,
    });
  } catch (error) {
    logger.error({ err: error, context: 'getOverview' }, 'Failed to fetch overview');
    return res.status(500).json({ message: "Failed to fetch overview" });
  }
}
