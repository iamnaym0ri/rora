/**
 * Backer Ads Preference Service
 *
 * Exposes the permanent ad-toggle privilege for verified backers. Entitlement
 * is enforced against the canonical `is_backer` column, never badge-display
 * booleans. The persisted value lives on `rora.backer_ads_disabled`.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as identityModel from "../models/identityModel.js";
import { buildSessionUser } from "../contracts/sessionUser.js";
import {
  canToggleBackerAds,
  readBackerAdsDisabled,
} from "../contracts/backerAdsPreference.js";

async function loadUserRow(userId) {
  const { data, error } = await supabase
    .from("rora")
    .select("id, username, email, role, name, is_backer, backer_badge_tier, backer_badge_granted_at, backer_badge_source, backer_ads_disabled")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function refreshSessionForUser(req, userRow) {
  try {
    const profile = await identityModel.findUserProfile(userRow.id).catch(() => ({}));
    const sessionUser = buildSessionUser({ userRow, profileRow: profile || {} });
    if (req.session?.user) {
      req.session.user = { ...req.session.user, ...sessionUser };
    }
    return sessionUser;
  } catch (err) {
    logger.warn({ err, context: "backerAdsService.refreshSession" }, "Failed to rebuild session snapshot");
    return null;
  }
}

/**
 * GET /rora/main/ads/preference
 * Returns the current preference + whether this user may toggle it.
 */
export async function getAdsPreference(req, res) {
  const userId = Number(req.user?.id || req.session?.user?.id || 0);
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const userRow = await loadUserRow(userId);
    if (!userRow) return res.status(404).json({ message: "User not found" });

    return res.status(200).json({
      eligible: canToggleBackerAds(userRow),
      backerAdsDisabled: readBackerAdsDisabled(userRow),
    });
  } catch (err) {
    logger.error({ err, context: "backerAdsService.getAdsPreference" }, "Failed to load ads preference");
    return res.status(500).json({ message: "Failed to load ads preference." });
  }
}

/**
 * POST /rora/main/ads/preference
 * Body: { backerAdsDisabled: boolean }
 *
 * Only verified backers may set this. Non-backers get 403 — the column is
 * left untouched so a revoked-then-regranted backer keeps their prior value.
 */
export async function setAdsPreference(req, res) {
  const userId = Number(req.user?.id || req.session?.user?.id || 0);
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const next = req.body?.backerAdsDisabled;
  if (typeof next !== "boolean") {
    return res.status(400).json({
      message: "backerAdsDisabled must be a boolean.",
      code: "invalid_payload",
    });
  }

  try {
    const userRow = await loadUserRow(userId);
    if (!userRow) return res.status(404).json({ message: "User not found" });

    if (!canToggleBackerAds(userRow)) {
      return res.status(403).json({
        message: "Ad toggle is only available to verified Kickstarter backers.",
        code: "backer_privilege_required",
      });
    }

    const { data: updatedRow, error } = await supabase
      .from("rora")
      .update({ backer_ads_disabled: next })
      .eq("id", userId)
      .select("id, username, email, role, name, is_backer, backer_badge_tier, backer_badge_granted_at, backer_badge_source, backer_ads_disabled")
      .single();

    if (error) {
      logger.error({ err: error, context: "backerAdsService.setAdsPreference" }, "Update failed");
      return res.status(500).json({ message: "Failed to update preference." });
    }

    const sessionUser = await refreshSessionForUser(req, updatedRow);

    return res.status(200).json({
      eligible: true,
      backerAdsDisabled: readBackerAdsDisabled(updatedRow),
      ...(sessionUser ? { user: sessionUser } : {}),
    });
  } catch (err) {
    logger.error({ err, context: "backerAdsService.setAdsPreference" }, "Unexpected failure");
    return res.status(500).json({ message: "Failed to update preference." });
  }
}
