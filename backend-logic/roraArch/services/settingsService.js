import * as settingsModel from "../models/settingsModel.js";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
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
      out[key] = deepMerge(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function defaultSettingsForUser(user) {
  return {
    account: {
      username: user?.username || null,
      email: user?.email || null,
      name: user?.name || null,
    },
    privacy: {
      profileVisibility: "public",
      friendRequestPolicy: "everyone",
      showOnlineStatus: true,
    },
    notifications: {
      friendRequests: true,
      mentions: true,
      verseActivity: true,
      directMessages: true,
    },
    social: {
      prioritizeFriendsInFeed: true,
      includeFriendVerseActivityInOverview: true,
    },
    platform: {
      dashboardDensity: "comfortable",
      quickSwitchPinnedVerses: [],
    },
    verses: {
      defaultVerse: null,
      autoSyncSubaccounts: true,
    },
    intelligence: {
      recommendVerses: true,
      explainRecommendations: true,
    },
  };
}

function sanitizePatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return {};
  return patch;
}

export async function getSettings(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const defaults = defaultSettingsForUser(req.user);
    const row = await settingsModel.getSettingsRow(userId);
    const settings = deepMerge(defaults, clone(row?.settings || {}));

    return res.status(200).json({
      message: "Settings fetched",
      settings,
      meta: {
        source: row?.source || "defaults",
        updatedAt: row?.updatedAt || null,
      },
    });
  } catch (error) {
    console.error("[settings.getSettings] failed:", error);
    return res.status(500).json({ message: "Failed to fetch settings" });
  }
}

export async function updateSettings(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const section = req.body?.section ? String(req.body.section) : null;
  const updates = sanitizePatch(req.body?.updates || req.body?.patch || {});

  if (!section && Object.keys(updates).length === 0) {
    return res.status(400).json({ message: "Missing settings updates" });
  }

  try {
    const defaults = defaultSettingsForUser(req.user);
    const row = await settingsModel.getSettingsRow(userId);
    const existing = deepMerge(defaults, clone(row?.settings || {}));

    const patch = section
      ? { [section]: sanitizePatch(updates) }
      : sanitizePatch(updates);

    const merged = deepMerge(existing, patch);
    const saved = await settingsModel.upsertSettingsRow(userId, merged);

    return res.status(200).json({
      message: "Settings updated",
      settings: saved?.settings || merged,
      meta: {
        source: saved?.source || row?.source || "unknown",
        updatedAt: saved?.updatedAt || null,
      },
    });
  } catch (error) {
    console.error("[settings.updateSettings] failed:", error);
    return res.status(500).json({ message: "Failed to update settings" });
  }
}
