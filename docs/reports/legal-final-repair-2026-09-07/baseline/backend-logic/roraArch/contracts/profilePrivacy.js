/**
 * Profile Aggregation + Privacy Foundations
 *
 * Defines privacy rules, visibility semantics, and aggregation contracts
 * for the profile redesign. Governs what outsiders, friends, and self
 * can see on a user profile.
 */
import { resolveProfilePicture, resolveProfileVisual } from "./profileDefaults.js";
import { deriveBackerBadgeDisplayState } from "./backerBadge.js";

// --- Visibility Levels ---

export const VISIBILITY = {
  PUBLIC: "public",       // Anyone can see
  FRIENDS: "friends",     // Only friends can see
  SPECIFIC: "specific",   // Only explicitly selected users can see
  SELF: "self",           // Only the user themselves
  HIDDEN: "hidden",       // Never shown
};

// --- Default Privacy Rules ---
// These match the DB default in user_profiles.privacy_settings

export const DEFAULT_PRIVACY = {
  // The legacy fallback for profile visibility. The AUTHORITY is
  // `rora_main_settings.settings.privacy.profileVisibility` — see
  // `contracts/profileVisibility.js`. This key was previously absent from this
  // object while six enforcement paths read it, so every one of them saw
  // `undefined` and fell back to its own hardcoded default. Seeded here so a
  // fresh row is at least self-consistent; never read it directly.
  profileVisibility: VISIBILITY.PUBLIC,
  saved_content_visibility: VISIBILITY.FRIENDS,
  friends_activity_visibility: VISIBILITY.SELF,
  friends_activity_allowed_user_ids: [],
  verse_activity_visibility: VISIBILITY.FRIENDS,
  verse_activity_allowed_user_ids: [],
  // Split from connector_activity_visibility so the two can differ. WHICH
  // accounts you have linked is identity — the point of showing it is that
  // other people see it — so it is public. WHAT those connectors report you
  // doing (Spotify listening history) is behaviour, and stays self.
  linked_accounts_visibility: VISIBILITY.PUBLIC,
  connector_activity_visibility: VISIBILITY.SELF,
  friend_list_visibility: VISIBILITY.FRIENDS,
  online_status_visibility: VISIBILITY.FRIENDS,
  joined_verse_count_visibility: VISIBILITY.PUBLIC,
  subaccount_count_visibility: VISIBILITY.PUBLIC,
  content_count_visibility: VISIBILITY.PUBLIC,
  banner_visibility: VISIBILITY.PUBLIC,
  background_visibility: VISIBILITY.PUBLIC,
};

// --- Viewer Relationship ---

export const VIEWER_RELATION = {
  SELF: "self",
  FRIEND: "friend",
  OUTSIDER: "outsider",
};

/**
 * Determine viewer relationship to profile owner.
 * @param {number} viewerUserId
 * @param {number} profileUserId
 * @param {number[]} profileFriendIds - Friend IDs of the profile owner
 * @returns {string} One of VIEWER_RELATION values
 */
export function getViewerRelation(viewerUserId, profileUserId, profileFriendIds = []) {
  if (viewerUserId === profileUserId) return VIEWER_RELATION.SELF;
  if (profileFriendIds.includes(viewerUserId)) return VIEWER_RELATION.FRIEND;
  return VIEWER_RELATION.OUTSIDER;
}

/**
 * Project the friend rows that may be returned with a profile payload.
 * Owners receive their own list; every other authenticated viewer receives
 * only IDs present in both users' friend lists. Guests receive no friend rows.
 */
export function projectProfileFriendIdsForViewer({
  profileUserId,
  viewerUserId,
  profileFriendIds = [],
  viewerFriendIds = [],
} = {}) {
  const ownerId = Number(profileUserId);
  const viewerId = Number(viewerUserId);
  const profileIds = Array.from(new Set(
    (profileFriendIds || [])
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0)
  ));

  if (Number.isInteger(ownerId) && ownerId > 0 && viewerId === ownerId) {
    return profileIds;
  }
  if (!Number.isInteger(viewerId) || viewerId <= 0) return [];

  const viewerSet = new Set(
    (viewerFriendIds || [])
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0)
  );
  return profileIds.filter((id) => id !== ownerId && id !== viewerId && viewerSet.has(id));
}

/**
 * Check if a field is visible to the viewer based on privacy settings.
 * @param {string} fieldKey - Key from privacy settings (e.g., "saved_content_visibility")
 * @param {string} viewerRelation - One of VIEWER_RELATION
 * @param {Object} privacySettings - User's privacy settings
 * @returns {boolean}
 */
export function isFieldVisible(fieldKey, viewerRelation, privacySettings = {}, options = {}) {
  const level = privacySettings[fieldKey] || DEFAULT_PRIVACY[fieldKey] || VISIBILITY.PUBLIC;

  switch (level) {
    case VISIBILITY.PUBLIC:
      return true;
    case VISIBILITY.FRIENDS:
      return viewerRelation === VIEWER_RELATION.SELF || viewerRelation === VIEWER_RELATION.FRIEND;
    case VISIBILITY.SPECIFIC: {
      if (viewerRelation === VIEWER_RELATION.SELF) return true;
      const viewerUserId = Number(options?.viewerUserId);
      const allowlistKey = fieldKey.replace(/_visibility$/, "_allowed_user_ids");
      const allowlist = Array.isArray(privacySettings?.[allowlistKey])
        ? privacySettings[allowlistKey].map(Number).filter(Number.isInteger)
        : [];
      return Number.isInteger(viewerUserId) && viewerUserId > 0 && allowlist.includes(viewerUserId);
    }
    case VISIBILITY.SELF:
      return viewerRelation === VIEWER_RELATION.SELF;
    case VISIBILITY.HIDDEN:
      return false;
    default:
      return false;
  }
}

// --- Profile Aggregation Contract ---

/**
 * @typedef {Object} AggregatedProfile
 * @property {CoreProfile} core                   - Always visible basic info
 * @property {PublicCounts} [publicCounts]         - Visible counts (respects privacy)
 * @property {BannerData} [banner]                 - Banner/background (respects privacy)
 * @property {SavedContent} [savedContent]         - Saved content (respects privacy)
 * @property {FriendsWidget} [friends]             - Friends list (respects privacy)
 * @property {ActivityWidgets} [activity]          - Activity widgets (respects privacy)
 * @property {PresenceInfo} [presence]             - Online status (respects privacy)
 */

/**
 * @typedef {Object} CoreProfile
 * @property {number} userId
 * @property {string} username
 * @property {string} [name]
 * @property {string} [bio]
 * @property {string} [profilePicture]
 */

/**
 * @typedef {Object} PublicCounts
 * @property {number} [joinedVerseCount]
 * @property {number} [subaccountCount]
 * @property {number} [contentCount]
 */

/**
 * @typedef {Object} BannerData
 * @property {string} [bannerPicture]
 * @property {string} [backgroundImage]
 */

/**
 * @typedef {Object} SavedContent
 * @property {string} mode                         - "content" | "saved"
 * @property {Array} items                          - Content items
 */

/**
 * @typedef {Object} FriendsWidget
 * @property {Array<FriendEntry>} friends
 * @property {number} totalCount
 */

/**
 * @typedef {Object} FriendEntry
 * @property {number} userId
 * @property {string} username
 * @property {string} [profilePicture]
 * @property {string} [presenceStatus]
 */

/**
 * @typedef {Object} ActivityWidgets
 * @property {VerseActivity} [verseActivity]       - Verse activity summary
 * @property {ConnectorActivity} [connectorActivity] - Connector activity summary
 * @property {FriendsActivity} [friendsActivity]   - Friends activity (audience-gated)
 */

/**
 * @typedef {Object} VerseActivity
 * @property {Array<{verseKey: string, lastEventAt: string, eventCount: number}>} recentActivity
 */

/**
 * @typedef {Object} ConnectorActivity
 * @property {Array<{connectorKey: string, connectorType: string, summary: string, occurredAt: string}>} recentActivity
 */

/**
 * @typedef {Object} FriendsActivity
 * @property {Array<{username: string, action: string, detail: string, occurredAt: string}>} recentActivity
 */

/**
 * Build an aggregated profile view respecting privacy rules.
 * This is the main function the profile endpoint should use.
 *
 * @param {Object} params
 * @param {Object} params.user              - User row from `rora` table
 * @param {Object} params.profile           - Row from `user_profiles` table
 * @param {string} params.viewerRelation    - One of VIEWER_RELATION
 * @param {Object} params.counts            - { verseCount, subaccountCount, contentCount }
 * @param {Array} [params.friends]          - Friends list
 * @param {Object} [params.presence]        - Presence row
 * @param {Object} [params.verseActivity]   - Verse activity data
 * @param {Object} [params.connectorActivity] - Connector activity data
 * @param {Object} [params.friendsActivity] - Friends activity data
 * @returns {AggregatedProfile}
 */
export function buildAggregatedProfile({
  user,
  profile,
  viewerRelation,
  counts = {},
  friends = [],
  presence = null,
  verseActivity = null,
  connectorActivity = null,
  friendsActivity = null,
  viewerUserId = null,
}) {
  const privacy = profile.privacy_settings || DEFAULT_PRIVACY;
  const visible = (key) => isFieldVisible(key, viewerRelation, privacy, { viewerUserId });
  const backerBadge = deriveBackerBadgeDisplayState({
    userRow: user,
    showBackerBadge: true,
  });

  const result = {
    core: {
      userId: user.id,
      username: user.username,
      name: user.name || null,
      bio: profile.bio || null,
      profilePicture: resolveProfilePicture(profile.profile_picture),
      profileVisibility: privacy?.profileVisibility || "public",
      isBacker: backerBadge.isBacker,
      backerBadgeTier: backerBadge.backerBadgeTier,
      backerBadgeGrantedAt: backerBadge.backerBadgeGrantedAt,
      backerBadgeSource: backerBadge.backerBadgeSource,
      showBackerBadge: backerBadge.showBackerBadge,
      shouldShowBackerBadge: backerBadge.shouldShowBackerBadge,
    },
  };

  // Public counts
  const publicCounts = {};
  if (visible("joined_verse_count_visibility")) publicCounts.joinedVerseCount = counts.verseCount || 0;
  if (visible("subaccount_count_visibility")) publicCounts.subaccountCount = counts.subaccountCount || 0;
  if (visible("content_count_visibility")) publicCounts.contentCount = counts.contentCount || 0;
  if (Object.keys(publicCounts).length > 0) result.publicCounts = publicCounts;

  // Banner / background
  if (visible("banner_visibility") || visible("background_visibility")) {
    result.banner = {};
    if (visible("banner_visibility")) result.banner.bannerPicture = resolveProfileVisual(profile.banner_picture);
    if (visible("background_visibility")) result.banner.backgroundImage = resolveProfileVisual(profile.background_image);
  }

  // Saved content
  if (visible("saved_content_visibility")) {
    result.savedContent = { mode: "content", items: [] }; // Placeholder for actual data
  }

  // Friends widget
  if (visible("friend_list_visibility")) {
    result.friends = {
      friends: friends.map((f) => ({
        userId: f.friend_id || f.userId,
        username: f.username || "Unknown",
        displayName: f.display_name || f.displayName || f.name || f.username || "Unknown",
        profilePicture: resolveProfilePicture(f.profile_picture),
        presenceStatus: f.presence_status || f.presenceStatus || null,
      })),
      totalCount: friends.length,
    };
  }

  // Presence
  if (visible("online_status_visibility") && presence) {
    result.presence = {
      status: presence.status || "offline",
      customStatus: presence.custom_status || null,
      lastActiveAt: presence.last_active_at || null,
    };
  }

  // Activity widgets (each card respects its own privacy gate)
  const activity = {};
  if (visible("verse_activity_visibility") && verseActivity) {
    activity.verseActivity = verseActivity;
  }
  if (visible("connector_activity_visibility") && connectorActivity) {
    activity.connectorActivity = connectorActivity;
  }
  if (visible("friends_activity_visibility") && friendsActivity) {
    activity.friendsActivity = friendsActivity;
  }
  if (Object.keys(activity).length > 0) result.activity = activity;

  return result;
}
