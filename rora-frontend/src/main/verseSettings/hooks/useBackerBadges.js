import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import { resolveBackerBadgeState } from "../../../components/BackerBadge.jsx";
import { nativeSessionBoundary as boundary } from "../../../platform/sessionBoundary.js";
import { createLazyResource } from "../lib/lazyResource.js";
import { toastApiError } from "../components/SettingsToastErrors.jsx";
import useLazyResource from "./useLazyResource.js";

// The per-Verse backer badge switch in Join Manager. Release 2.2.19 (owner item 19): the whole Main cockpit was read
// on every Verse Settings visit just to find these rows. It is read now only when Join Manager opens, and only for a
// backer (the rows' `isBacker` is the account's entitlement, the same one the session user carries), so nobody else
// sees "Loading badge…" or a cockpit error.

function normalizeVerseKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

function normalizeBackerBadgeRows(payload) {
  const seen = new Set();
  const activeRows = [
    ...(Array.isArray(payload?.visible) ? payload.visible : []),
    ...(Array.isArray(payload?.overflow) ? payload.overflow : []),
  ];

  return activeRows
    .map((row) => {
      const subaccountId = Number(row?.id);
      const verseKey = normalizeVerseKey(row?.verseKey || row?.verseName || row?.verse_type);
      if (!Number.isFinite(subaccountId) || subaccountId <= 0 || !verseKey) return null;
      if (seen.has(subaccountId)) return null;
      seen.add(subaccountId);

      const badgeState = resolveBackerBadgeState(row);
      return {
        id: subaccountId,
        verseId: Number(row?.verseId || row?.verse_id) || null,
        verseKey,
        isBacker: badgeState.isBacker,
        backerBadgeTier: badgeState.backerBadgeTier,
        showBackerBadge: badgeState.showBackerBadge,
        shouldShowBackerBadge: badgeState.shouldShowBackerBadge,
      };
    })
    .filter(Boolean);
}

async function loadBackerBadgeRows() {
  const response = await axios.get("/rora/main/cockpit");
  return normalizeBackerBadgeRows(response?.data || {});
}

const EMPTY = [];

export default function useBackerBadges(enabled = false) {
  const [resource] = useState(() => createLazyResource(loadBackerBadgeRows, {
    errorMessage: (error) => error?.response?.data?.error || "Failed to load backer badge settings.",
  }));
  const state = useLazyResource(resource, enabled);
  const [saving, setSaving] = useState(false);

  useEffect(() => boundary.onReset(() => { resource.reset(); setSaving(false); }), [resource]);

  const toggle = useCallback(async (targetRow) => {
    if (!targetRow?.id || saving) return;
    setSaving(true);
    try {
      const response = await axios.post("/rora/main/cockpit/backer-badge", {
        subaccountId: targetRow.id,
        showBackerBadge: !(targetRow.showBackerBadge !== false),
      });
      const badgeState = resolveBackerBadgeState(response?.data);
      resource.update((rows) => (rows || []).map((row) => (
        String(row.id) === String(targetRow.id)
          ? {
              ...row,
              isBacker: badgeState.isBacker,
              backerBadgeTier: badgeState.backerBadgeTier,
              showBackerBadge: badgeState.showBackerBadge,
              shouldShowBackerBadge: badgeState.shouldShowBackerBadge,
            }
          : row
      )));
      toast.success(badgeState.showBackerBadge ? "Backer badge shown on this verse profile." : "Backer badge hidden on this verse profile.");
    } catch (error) {
      toastApiError(error, "Failed to update backer badge visibility.");
    } finally {
      setSaving(false);
    }
  }, [resource, saving]);

  const reload = useCallback(() => resource.reload(), [resource]);

  return {
    enabled,
    loading: enabled && (state.status === "loading" || state.status === "idle"),
    error: enabled && state.status === "error" ? state.error : "",
    rows: state.data || EMPTY,
    saving,
    toggle,
    reload,
  };
}
