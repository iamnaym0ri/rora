import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Car,
  Circle,
  CircleUserRound,
  Code,
  Compass,
  Heart,
  FolderGit2,
  Grid,
  Image,
  LayoutGrid,
  List,
  Maximize2,
  MessageCircle,
  MessagesSquare,
  MoreHorizontal,
  Palette,
  Pin,
  Search,
  Settings,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Star,
  SquarePen,
  Tv,
  UserCheck,
  UserX,
  Users,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import { announceFirstStepProgress, requestFirstStepHint } from "../tutorial/tutorialEvents.js";
import axios from "../../axios.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import { UsernameWithBadge, resolveBackerBadgeState } from "../../components/BackerBadge.jsx";
import { CrownI } from "../../assets/svg.jsx";
import {
  POLL_INTERVAL_IDLE_MS,
  POLL_INTERVAL_MS,
  extractBadgeTotal,
  getBadgeSignal,
  getPanelCapability,
  isPanelLoaded,
  isPanelUnavailable,
} from "../contracts/overviewPolling.js";
import { resolveCockpitDetailRenderer } from "../contracts/rendererRegistry.js";
import VerseMembershipWidget, { VerseMembershipPreview } from "../components/renderers/VerseMembershipWidget.jsx";
import VerseOrbitCard from "../components/renderers/VerseOrbitCard.jsx";
import ShareSheetModal from "../components/ShareSheetModal.jsx";
import { verseFactRows, verseNameOf, verseTitlePresentation } from "../utils/verseCardData.js";
import { MAIN_TABLET_MEDIA_QUERY, buildTabletLikeMediaQuery } from "../utils/tabletMedia.js";
import {
  formatShortDate,
  getVerseMeta,
  mergeVerseMetadata,
  normalizeVerseKey,
  resolveBrowseAnimationAsset,
  resolveBrowseHeroAsset,
} from "../utils/verseVisuals.js";
import { sortRowsByMainPriority } from "../utils/versePriority.js";
import { emitVerseEnter } from "../verses/verseEvents.js";
import { useMain } from "../useMain.js";
import { normalizeAvatarSource, normalizeBioText, normalizeImageSource } from "../utils/profileDefaults.js";
import SupportQuickActionButtons from "../support/SupportQuickActionButtons.jsx";
import useMobileViewport from "../mobile/useMobileViewport.js";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import { MobileActionSheet, MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";

function encodeRouteSegment(value) {
  return encodeURIComponent(String(value || "").trim());
}

function normalizeVerseId(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function overviewVerseStateIdentity(row = {}) {
  const verseId = normalizeVerseId(row?.verseId ?? row?.verse_id);
  const kind = String(row?.kind || "").trim().toLowerCase();
  const isPredefined = row?.isPredefined === true || row?.is_predefined === true || kind === "predefined";
  if (verseId && !isPredefined) return `verse:${verseId}`;
  return normalizeVerseKey(
    row?.verseKey
    || row?.verse_key
    || row?.verseType
    || row?.versetype
    || row?.templateKey
    || row?.template_key
  );
}

function buildOverviewVerseEntryPath(prompt, { tablet = false } = {}) {
  const key = normalizeVerseKey(prompt?.verseKey);
  const slug = String(prompt?.slug || "").trim();
  const isSelfVerse = slug && prompt?.isPredefined !== true;
  const routeKey = isSelfVerse ? slug : key;
  if (!routeKey) return "";

  const surface = String(prompt?.deepLink?.surface || "").trim();
  if (surface === "boards") {
    return tablet
      ? `/verse/${encodeRouteSegment(routeKey)}/board`
      : `/verse/${encodeRouteSegment(routeKey)}?surface=profile-boards`;
  }

  const defaultSurface = String(prompt?.defaultSurface || "").trim();
  if (isSelfVerse && defaultSurface) {
    return `/verse/${encodeRouteSegment(routeKey)}/${encodeRouteSegment(defaultSurface)}`;
  }

  return `/verse/${encodeRouteSegment(routeKey)}?surface=activity`;
}

function buildOverviewVerseInviteTarget({ verseId, payload, invite }) {
  const inviteUrl = String(invite?.invite_url || "").trim();
  if (!verseId || !inviteUrl) return null;

  const verseName = String(payload?.identity?.name || "this Verse").trim() || "this Verse";
  const memberCountRow = (Array.isArray(payload?.details) ? payload.details : [])
    .find((row) => String(row?.key || "").toLowerCase() === "members");
  const memberCount = Number(memberCountRow?.value);

  return {
    type: "verse-invite",
    id: String(verseId),
    title: `Join ${verseName} on Rora`,
    shareHeading: "Invite people to this Verse",
    description: "Anyone with this link can join. It expires in 7 days, and the Verse owner can revoke it.",
    canonicalUrl: inviteUrl,
    invitePreview: {
      verseName,
      memberCount: Number.isFinite(memberCount) && memberCount >= 0 ? memberCount : null,
      expiresInDays: 7,
    },
    internalShare: {
      mode: "verse-invite",
      verseId,
      expiresInDays: 7,
    },
  };
}

/**
 * The REFERRAL share target — a link to a public Verse, carrying credit.
 *
 * Deliberately not `type: "verse-invite"`. The two look alike on screen and
 * are different things: an invite is a revocable credential with an expiry
 * that the owner can kill, and a referral is a permanent link to a door that
 * is already open. Giving them one type would put an invite's copy ("expires
 * in 7 days, the owner can revoke it") on something that does neither.
 */
function buildOverviewVerseReferralTarget({ verseId, payload, referral }) {
  const referralUrl = String(referral?.referral_url || "").trim();
  if (!verseId || !referralUrl) return null;

  const verseName = String(payload?.identity?.name || "this Verse").trim() || "this Verse";
  const conversions = Number(referral?.conversions);

  return {
    type: "verse-referral",
    id: String(verseId),
    title: `${verseName} on Rora`,
    shareHeading: "Share this Verse",
    description: conversions > 0
      ? `Anyone can join from this link. ${conversions} ${conversions === 1 ? "person has" : "people have"} joined through yours.`
      : "Anyone can join from this link — it's a public Verse. You'll be credited for whoever joins through it.",
    canonicalUrl: referralUrl,
    internalShare: {
      mode: "verse-referral",
      verseId,
      referralUrl,
      verseName,
    },
  };
}

const PANEL_ICON_MAP = {
  Bell,
  Car,
  Circle,
  CircleUserRound,
  Code,
  Compass,
  FolderGit2,
  Grid,
  Image,
  LayoutGrid,
  List,
  MessageCircle,
  MessagesSquare,
  Palette,
  Sparkles,
  Star,
  Tv,
};

const ORBIT_POSITION_ORDER = [
  {
    className: "bottom-left",
  },
  {
    className: "top-left",
  },
  {
    className: "top-center",
  },
  {
    className: "top-right",
  },
  {
    className: "bottom-right",
  },
];

// Each line runs from the slot's centre to the core. Slot cards paint an opaque
// surface above this SVG, so the covered segment terminates visually at the
// card edge instead of showing through its content.
const ORBIT_CONNECTOR_LINES = [
  "55,9 55,45",    // top-center slot → core
  "16,37 45,50",   // top-left slot → core
  "92,37 65,50",   // top-right slot → core
  "16,80 45,62",   // bottom-left slot → core
  "92,80 65,62",   // bottom-right slot → core
];

const TABLET_ORBIT_POSITIONS = [
  { className: "bottom-left" },
  { className: "top-left" },
  { className: "top-center" },
  { className: "top-right" },
  { className: "bottom-right" },
];
// Connector endpoints correspond to slot CSS positions per height range.
// Format: "slot_x,slot_y core_x,core_y"
// Core anchor varies per range to match the core's CSS top% offset.

const TABLET_ORBIT_CONNECTORS_R3 = [
  "50,10 50,58",    // core top: 58%
  "18,33 50,58",
  "82,33 50,58",
  "18,80 50,58",
  "82,80 50,58",
];

const TABLET_ORBIT_CONNECTORS_R4 = [
  "50,10 50,60",    // current working values
  "18,35 50,60",
  "82,35 50,60",
  "18,85 50,60",
  "82,85 50,60",
];

const TABLET_ORBIT_CONNECTORS_R5 = [
  "50,10 50,60",    // same as R4, spacious screen
  "18,35 50,60",
  "82,35 50,60",
  "18,85 50,60",
  "82,85 50,60",
];

const TABLET_CONNECTOR_MAP = {
  3: TABLET_ORBIT_CONNECTORS_R3,
  4: TABLET_ORBIT_CONNECTORS_R4,
  5: TABLET_ORBIT_CONNECTORS_R5,
};

const SLOT_POSITION_LABELS = [
  "Bottom Left",
  "Top Left",
  "Top Center",
  "Top Right",
  "Bottom Right",
];

const AESTHETIC_PANELS = [
  {
    panelKey: "profile",
    label: "Profile",
    icon: "CircleUserRound",
    dataSourceKey: "overview.subaccount.profile",
    capability: "full",
    localOnly: true,
  },
  {
    panelKey: "activity",
    label: "Activity",
    icon: "Bell",
    dataSourceKey: "verse.activity.recent",
    capability: "full",
  },
];

const PROFILE_PANEL = {
  panelKey: "profile",
  label: "Profile",
  icon: "CircleUserRound",
  dataSourceKey: "overview.subaccount.profile",
  capability: "full",
  localOnly: true,
};

const DEFAULT_PROFILE_CONTENT_OPTIONS = [
  { key: "posts", label: "Posts" },
  { key: "activity", label: "Activity" },
];

const PHONE_PANEL_LOAD_DELAY_MS = 120;

const AESTHETIC_PROFILE_TABS = [
  { key: "posts", label: "Posts" },
  { key: "media", label: "Media" },
  { key: "tagged", label: "Tagged" },
];

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

function _panelIcon(panelName) {
  const Icon = PANEL_ICON_MAP[panelName] || Circle;
  return Icon;
}

function normalizeCockpit(data) {
  const visible = Array.isArray(data?.visible) ? data.visible : [];
  const overflow = Array.isArray(data?.overflow) ? data.overflow : [];
  const deactivated = Array.isArray(data?.deactivated) ? data.deactivated : [];
  return { visible, overflow, deactivated };
}

function flattenCockpit(cockpit) {
  return [
    ...(Array.isArray(cockpit?.visible) ? cockpit.visible : []),
    ...(Array.isArray(cockpit?.overflow) ? cockpit.overflow : []),
    ...(Array.isArray(cockpit?.deactivated) ? cockpit.deactivated : []),
  ];
}

function pickInitialSelection(cockpit, priority = {}) {
  const allRows = flattenCockpit(cockpit);
  if (allRows.length === 0) return null;

  const defaultVerseId = normalizeVerseId(priority?.defaultVerseId);
  if (defaultVerseId) {
    const exactDefault = allRows.find((row) => normalizeVerseId(row?.verseId) === defaultVerseId);
    if (exactDefault) return exactDefault.id;
  }

  const storedDefault = allRows.find((row) => row?.isDefault === true || row?.is_default === true);
  if (storedDefault) return storedDefault.id;

  for (const pinnedId of Array.isArray(priority?.pinnedVerseIds) ? priority.pinnedVerseIds : []) {
    const exactPinned = allRows.find((row) => normalizeVerseId(row?.verseId) === normalizeVerseId(pinnedId));
    if (exactPinned) return exactPinned.id;
  }

  const storedPinned = allRows.find((row) => row?.isPinned === true || row?.is_pinned === true);
  if (storedPinned) return storedPinned.id;

  for (const favouriteId of Array.isArray(priority?.favouriteVerseIds) ? priority.favouriteVerseIds : []) {
    const exactFavourite = allRows.find((row) => normalizeVerseId(row?.verseId) === normalizeVerseId(favouriteId));
    if (exactFavourite) return exactFavourite.id;
  }

  const ordered = sortRowsByMainPriority(allRows, {
    defaultVerse: normalizeVerseKey(priority?.defaultVerse),
    pinnedVerses: Array.isArray(priority?.pinnedVerses) ? priority.pinnedVerses : [],
    favouriteVerses: Array.isArray(priority?.favouriteVerses) ? priority.favouriteVerses : [],
    keyOf: (row) => normalizeVerseKey(row?.verseKey),
    // Preserve existing cockpit order inside equal-priority buckets.
    fallback: () => 0,
  });
  return ordered[0]?.id || null;
}

/**
 * A `displaySlot` as a POSITION, or null for "not assigned".
 *
 * READ THE NULL CHECK FIRST. `Number(null)` is **0**, and `Number.isInteger(0)`
 * is true — so the obvious `Number(row.displaySlot)` reads every UNASSIGNED
 * card as one claiming position 0. Both the orbit and the editor did exactly
 * that, which is why the first unassigned card in the sort quietly took Bottom
 * Left from whatever the user had put there. Mirrors `normalizeDisplaySlot` in
 * `subaccountCockpit.js`; the same trap caught the backend three times.
 */
function slotPosition(value, maxSlots = 5) {
  if (value === null || value === undefined || value === "") return null;
  const slot = Number(value);
  if (!Number.isInteger(slot) || slot < 0 || slot >= maxSlots) return null;
  return slot;
}

/**
 * The slot editor's starting state — BY POSITION, and only by position.
 *
 * THE DEFECT THIS FIXES, and it is the one the user actually saw. The editor
 * used to seed itself with `cockpit.visible.slice(0, 5)` mapped by ARRAY INDEX,
 * while the orbit placed the same cards by `displaySlot`. Those two agree only
 * when all five positions happen to be filled in ascending order. Assign three
 * of five and the third card is at index 2 but at position 4, so the row
 * labelled "Slot 3 · Top Center" was editing the card sitting at Bottom Right:
 * change it, save, and a DIFFERENT slot moved — and the one you picked turned
 * up somewhere you did not put it.
 *
 * A position with nothing in it seeds as "" and stays "" until the user says
 * otherwise. Nothing is walked in to fill it.
 */
function seedSlotDraft(cockpit) {
  const draft = ["", "", "", "", ""];
  for (const row of cockpit?.visible || []) {
    const declared = slotPosition(row?.displaySlot, draft.length);
    if (declared === null || draft[declared]) continue;
    draft[declared] = String(row.id);
  }
  return draft;
}

function pickDefaultPanel(subaccount) {
  if (!subaccount) return "";
  return "profile";
}

function normalizeProfileData(profileData) {
  if (profileData && typeof profileData === "object" && !Array.isArray(profileData)) {
    return profileData;
  }
  return {};
}

function resolveAssetUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return "";
  if (/^(https?:)?\/\//i.test(value)) return value;
  if (value.startsWith("data:") || value.startsWith("blob:")) return value;
  if (!API_BASE) return value;
  const base = API_BASE.endsWith("/") ? API_BASE.slice(0, -1) : API_BASE;
  const path = value.startsWith("/") ? value : `/${value}`;
  return `${base}${path}`;
}

function avatarFromProfile(profile = {}, meta = null, user = null) {
  return normalizeAvatarSource(resolveAssetUrl(
    profile.profile_picture ||
    profile.profilePicture ||
    profile.pfp ||
    profile.avatar ||
    user?.pfp ||
    user?.profile_picture ||
    user?.profilePicture ||
    user?.avatar ||
    meta?.iconUrl ||
    ""
  ));
}

function bannerFromProfile(profile = {}, meta = null, user = null, options = {}) {
  const allowMetaFallback = options?.allowMetaFallback !== false;
  return normalizeImageSource(resolveAssetUrl(
    profile.banner ||
    profile.bannerUrl ||
    profile.cover ||
    profile.coverImage ||
    profile.banner_picture ||
    user?.banner ||
    user?.banner_picture ||
    user?.bannerPicture ||
    (allowMetaFallback ? meta?.heroImageUrl : "") ||
    (allowMetaFallback ? meta?.fallbackConfig?.hero_image : "") ||
    ""
  ));
}

function profileDisplayName(profile = {}, slot = null, user = null) {
  return (
    profile.displayName ||
    profile.display_name ||
    profile.name ||
    slot?.profileData?.displayName ||
    slot?.profileData?.name ||
    user?.displayName ||
    user?.name ||
    user?.username ||
    "Unnamed"
  );
}

function profileUsername(profile = {}, slot = null, user = null) {
  const raw =
    profile.username ||
    profile.handle ||
    profile.userName ||
    slot?.profileData?.username ||
    slot?.profileData?.handle ||
    user?.username ||
    "";
  return String(raw || "").replace(/^@/, "");
}

function countFromSources(sources = [], keys = []) {
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    for (const key of keys) {
      const value = source?.[key];
      if (value == null || value === "") continue;
      if (Array.isArray(value)) return value.length;
      if (Number.isFinite(Number(value))) return Math.max(0, Number(value));
    }
  }
  return null;
}

const OVERVIEW_RECIPE_CONTENT = Object.freeze({
  channel_hub: Object.freeze({ key: "channels", label: "Channels", keys: ["channels", "channelCount", "channel_count"] }),
  hearth: Object.freeze({ key: "drops", label: "Drops", keys: ["drops", "dropCount", "drop_count", "posts", "postCount", "post_count"] }),
  open_hours: Object.freeze({ key: "posts", label: "Posts", keys: ["posts", "postCount", "post_count"] }),
  reader: Object.freeze({ key: "works", label: "Works", keys: ["works", "workCount", "work_count", "posts", "postCount", "post_count"] }),
  showcase_wall: Object.freeze({ key: "works", label: "Works", keys: ["works", "workCount", "work_count", "posts", "postCount", "post_count"] }),
  collection_atlas: Object.freeze({ key: "entries", label: "Entries", keys: ["entries", "entryCount", "entry_count", "posts", "postCount", "post_count"] }),
  discovery_loop: Object.freeze({ key: "posts", label: "Posts", keys: ["posts", "postCount", "post_count"] }),
});

/**
 * Compatibility-only Verse facts for a sparse/rolling poll response.
 *
 * These sources are deliberately Verse-wide fields. Profile social counts are
 * excluded so an unknown self Verse cannot inherit Followers/Following/Posts
 * from the selected member and present them as facts about the Verse.
 */
function membershipSummaryFromRow(row = {}, meta = {}) {
  const declaredHeadline = row?.headline && typeof row.headline === "object"
    ? row.headline
    : row?.membershipHeadline && typeof row.membershipHeadline === "object"
      ? row.membershipHeadline
      : {};
  const recipeKey = String(
    row?.recipeKey
    || row?.recipe_key
    || row?.recipe?.key
    || meta?.recipeKey
    || meta?.recipe_key
    || ""
  ).trim().toLowerCase();
  const profile = OVERVIEW_RECIPE_CONTENT[recipeKey] || {
    key: "posts",
    label: "Posts",
    keys: ["content", "contentCount", "content_count", "posts", "postCount", "post_count"],
  };
  const countSources = [
    row?.verseCounts,
    row?.verse_counts,
    row?.counts,
    row?.stats,
    meta?.verseCounts,
    meta?.verse_counts,
    row,
  ];
  const members = declaredHeadline.members != null
    ? countFromSources([declaredHeadline], ["members"])
    : countFromSources(countSources, ["members", "memberCount", "member_count"]);
  const declaredContent = declaredHeadline.content && typeof declaredHeadline.content === "object"
    ? declaredHeadline.content
    : null;
  const declaredContentValue = declaredContent?.value != null
    ? countFromSources([declaredContent], ["value"])
    : null;
  const contentValue = declaredContentValue != null
    ? declaredContentValue
    : countFromSources(countSources, profile.keys);
  const content = contentValue == null ? null : {
    key: String(declaredContent?.key || profile.key || "content"),
    label: String(declaredContent?.label || profile.label || "Content"),
    value: contentValue,
  };

  return {
    recipeKey,
    headline: { members, content },
    facts: [
      ...(members == null ? [] : [{ key: "members", label: "Members", value: members }]),
      ...(content ? [content] : []),
    ],
  };
}

function slotBadgeConfig(slot) {
  const signal = getBadgeSignal(slot);
  const total = extractBadgeTotal(slot);

  if (slot?.state === "deactivated" || signal === "none") {
    return null;
  }

  if (signal === "dot") {
    return { type: "dot", label: "Unread signal" };
  }

  if (total <= 0) {
    return null;
  }

  return { type: "count", value: total, label: `${total} unread signals` };
}

function dataSourceForContentType(contentType) {
  if (contentType === "posts") return "verse.feed.recent";
  if (contentType === "boards") return "verse.boards.list";
  if (contentType === "activity") return "verse.activity.recent";
  return "unknown";
}

function activityTitle(activity) {
  const type = String(activity?.activity_type || activity?.activityType || "activity").replace(/_/g, " ");
  const payload = activity?.payload || {};
  const actorName = payload?.actor?.displayName || payload?.actor?.username || payload?.actor?.name || "Someone";
  return `${actorName} ${type}`;
}

function activityBody(activity) {
  const payload = activity?.payload || {};
  const preview =
    payload?.commentPreview ||
    payload?.messagePreview ||
    payload?.intent ||
    payload?.summary ||
    "Activity update";
  return String(preview || "Activity update");
}

function panelCapabilityCopy(panelData) {
  const capability = getPanelCapability(panelData);
  if (capability === "full") return "Live";
  if (capability === "partial") return "Partial";
  return "Unavailable";
}

function postCoverFromItem(item) {
  if (item?.mediaUrl) return resolveAssetUrl(item.mediaUrl);
  const media = Array.isArray(item?.media) ? item.media : [];
  if (media.length === 0) return "";
  const first = media[0];
  if (typeof first === "string") return resolveAssetUrl(first);
  if (first && typeof first === "object") {
    return resolveAssetUrl(first.url || first.src || first.href || first.fileUrl || first.publicUrl || first.path || "");
  }
  return "";
}

function boardCoverFromItem(item) {
  const direct = resolveAssetUrl(
    item?.displayImageUrl ||
    item?.coverImageUrl ||
    item?.cover_image_url ||
    item?.coverUrl ||
    item?.cover ||
    ""
  );
  if (direct) return direct;

  const first = Array.isArray(item?.items) ? item.items[0] : null;
  const fallback = resolveAssetUrl(
    first?.coverUrl ||
    first?.thumb ||
    first?.mediaUrl ||
    first?.media_url ||
    (Array.isArray(first?.media) ? first.media[0]?.url || first.media[0] : first?.media) ||
    ""
  );
  return fallback;
}

function boardItemCount(item) {
  if (Number.isFinite(Number(item?.itemCount))) return Number(item.itemCount);
  if (Number.isFinite(Number(item?.count))) return Number(item.count);
  if (Array.isArray(item?.items)) return item.items.length;
  return 0;
}

function isBoardPrivate(item) {
  const value = item?.isPrivate ?? item?.is_private ?? item?.private;
  if (value === true) return true;
  if (typeof value === "string") return value.toLowerCase() === "true";
  return false;
}

function compactCount(value) {
  if (!Number.isFinite(Number(value))) return "0";
  const n = Math.max(0, Number(value));
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(".0", "")}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(".0", "")}K`;
  return String(n);
}

function commentDepth(comment) {
  if (Number.isFinite(Number(comment?.depth))) return Number(comment.depth);
  if (Number.isFinite(Number(comment?.level))) return Number(comment.level);
  if (comment?.parent_comment_id || comment?.parentId) return 1;
  return 0;
}

function commentProfile(comment = {}) {
  return (
    comment?.user_profile ||
    comment?.userProfile ||
    comment?.user ||
    comment?.actor ||
    comment?.author ||
    {}
  );
}

function commentUsername(comment = {}) {
  const profile = commentProfile(comment);
  const raw = profile?.username || comment?.username || comment?.handle || "user";
  return String(raw || "user").replace(/^@/, "");
}

function commentDisplayName(comment = {}) {
  const profile = commentProfile(comment);
  return (
    profile?.displayName ||
    profile?.display_name ||
    profile?.name ||
    commentUsername(comment) ||
    "User"
  );
}

function commentAvatar(comment = {}) {
  const profile = commentProfile(comment);
  return resolveAssetUrl(
    profile?.pfp ||
    profile?.profile_picture ||
    profile?.profilePicture ||
    profile?.avatar ||
    comment?.avatar ||
    ""
  );
}

function commentSubaccountId(comment = {}) {
  const profile = commentProfile(comment);
  return (
    comment?.subAccId ??
    comment?.sub_acc_id ??
    comment?.verse_subaccount_id ??
    profile?.id ??
    comment?.user_id ??
    comment?.userId ??
    null
  );
}

function commentParentId(comment = {}) {
  const parent =
    comment?.parent_comment_id ??
    comment?.parentId ??
    comment?.parent_comment?.id ??
    null;
  if (parent == null || parent === "") return null;
  return String(parent);
}

function splitCommentThreads(rows = []) {
  const parents = [];
  const repliesByParent = new Map();
  const seenReplyIds = new Set();

  const attachReply = (parentKey, reply) => {
    if (!parentKey || !reply || typeof reply !== "object") return;
    const dedupeKey = String(reply?.id || `${parentKey}-${reply?.created_at || reply?.createdAt || Math.random()}`);
    if (seenReplyIds.has(dedupeKey)) return;
    seenReplyIds.add(dedupeKey);
    if (!repliesByParent.has(parentKey)) repliesByParent.set(parentKey, []);
    repliesByParent.get(parentKey).push(reply);
  };

  for (const comment of Array.isArray(rows) ? rows : []) {
    if (!comment || typeof comment !== "object") continue;
    const parentKey = commentParentId(comment);
    if (!parentKey) {
      parents.push(comment);
    } else {
      attachReply(parentKey, comment);
    }

    if (Array.isArray(comment?.replies)) {
      const ownKey = String(comment?.id || "");
      for (const reply of comment.replies) {
        attachReply(ownKey, {
          ...reply,
          parent_comment_id: reply?.parent_comment_id ?? comment?.id ?? null,
        });
      }
    }
  }

  const byCreatedAt = (a, b) => {
    const aTime = new Date(a?.created_at || a?.createdAt || 0).getTime();
    const bTime = new Date(b?.created_at || b?.createdAt || 0).getTime();
    return aTime - bTime;
  };

  parents.sort(byCreatedAt);
  for (const [key, list] of repliesByParent.entries()) {
    repliesByParent.set(key, [...list].sort(byCreatedAt));
  }

  return { parents, repliesByParent };
}

function isAestheticVerse(verseKey, verseName = "") {
  const key = normalizeVerseKey(verseKey);
  if (key === "aesthetics") return true;
  return String(verseName || "").toLowerCase().includes("aesthetic");
}

function formatVerseLabel(verseKey, verseName, { full = false } = {}) {
  const fallback = verseName || "Verse";
  if (!isAestheticVerse(verseKey, fallback)) return fallback;
  return full ? "✨ Aesthetics Verse ✨" : "Aesthetics Verse";
}

function subaccountVerseLabel(row, meta = null, options = {}) {
  // Predefined verses always render their canonical display name
  // ("Aesthetics Verse", etc.) — the shared `verses.name` (which might be
  // a bare slug like "Aesthetics") is not used here, so each card stays
  // recognizable regardless of any per-instance label data.
  if (row?.isPredefined === true) {
    return formatVerseLabel(row?.verseKey, row?.verseName || meta?.displayName, options);
  }
  // Self-verses render their owner-chosen instance name (e.g. "My Anime
  // Club"). Fall back to the template display name if no instance name
  // is present yet.
  const instanceName = String(row?.instanceName || "").trim();
  return instanceName || formatVerseLabel(row?.verseKey, row?.verseName || meta?.displayName, options);
}

function mediaTypeFromUrl(url = "", explicitType = "") {
  const source = String(explicitType || "").toLowerCase();
  if (source.includes("video")) return "video";
  const normalized = String(url || "").toLowerCase();
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(normalized)) return "video";
  return "image";
}

function normalizePostMedia(item) {
  const source = Array.isArray(item?.media) ? item.media : [];
  const normalized = source
    .map((entry) => {
      if (typeof entry === "string") {
        const resolved = resolveAssetUrl(entry);
        return { url: resolved, type: mediaTypeFromUrl(resolved) };
      }
      if (!entry || typeof entry !== "object") return null;
      const url = entry.url || entry.src || entry.href || entry.fileUrl || entry.mediaUrl || entry.media_url || entry.publicUrl || entry.path || "";
      if (!url) return null;
      const resolved = resolveAssetUrl(url);
      return { url: resolved, type: mediaTypeFromUrl(resolved, entry.type || entry.media_type || entry.mime_type) };
    })
    .filter(Boolean);
  if (normalized.length > 0) return normalized;

  const fallbackUrl = item?.mediaUrl || item?.media_url || item?.image || item?.image_url || "";
  if (!fallbackUrl) return [];
  const resolvedFallback = resolveAssetUrl(fallbackUrl);
  return [{ url: resolvedFallback, type: mediaTypeFromUrl(resolvedFallback, item?.mediaType || item?.type) }];
}

function postBodyText(item) {
  return item?.caption || item?.text || item?.text_content || "";
}

function numberFromKeys(item, keys = [], fallback = 0) {
  for (const key of keys) {
    const value = item?.[key];
    if (Number.isFinite(Number(value))) return Math.max(0, Number(value));
  }
  return fallback;
}

function activityActors(activity) {
  const payload = activity?.payload || {};
  if (Array.isArray(payload?.actors) && payload.actors.length > 0) return payload.actors.filter(Boolean);
  if (payload?.actor && typeof payload.actor === "object") return [payload.actor];
  return [];
}

function activityActorName(actor) {
  return actor?.name || actor?.displayName || actor?.username || "Someone";
}

function activityActorAvatar(actor) {
  return resolveAssetUrl(actor?.pfp || actor?.profile_picture || actor?.profilePicture || actor?.avatar || "");
}

function activityHeadline(activity) {
  const type = String(activity?.activity_type || activity?.activityType || "").toLowerCase();
  const actors = activityActors(activity);
  const firstName = activityActorName(actors[0]);
  const rollupCount = Number(activity?.rollup_count || actors.length || 1);
  const othersCount = Math.max(0, rollupCount - 1);
  const othersLabel = othersCount > 0 ? ` and ${othersCount} other${othersCount === 1 ? "" : "s"}` : "";

  if (type === "follow" || type === "follow_user") return `${firstName}${othersLabel} started following you`;
  if (type === "follow_request") return `${firstName}${othersLabel} requested to follow you`;
  if (type === "follow_request_result") return "Follow request update";
  if (type === "like_post") return `${firstName}${othersLabel} liked your post`;
  if (type === "comment_post") return `${firstName}${othersLabel} commented on your post`;
  if (type === "board_save") return `${firstName}${othersLabel} saved your post`;
  return activityTitle(activity);
}

function activitySubtitle(activity) {
  const payload = activity?.payload || {};
  return (
    payload?.commentPreview ||
    payload?.messagePreview ||
    payload?.body ||
    payload?.summary ||
    activityBody(activity)
  );
}

function countByState(cockpit) {
  const active = Number(cockpit?.visible?.length || 0) + Number(cockpit?.overflow?.length || 0);
  const deactivated = Number(cockpit?.deactivated?.length || 0);
  return {
    active,
    deactivated,
    total: active + deactivated,
  };
}

function OverviewEmpty({ text }) {
  return (
    <div className="main-empty-state main-overview-empty">
      <p>{text}</p>
    </div>
  );
}

function SlotBadge({ badge, verseKey }) {
  if (!badge) return null;
  const verse = normalizeVerseKey(verseKey) || "generic";
  if (badge.type === "dot") {
    return <span className="main-slot-badge-dot" data-verse={verse} aria-label={badge.label} />;
  }
  return <span className="main-slot-badge-count" data-verse={verse} aria-label={badge.label}>{badge.value > 99 ? "99+" : badge.value}</span>;
}

function OverviewPostDetail({ post, comments, loadingComments, commentsExpanded, onToggleComments }) {
  if (!post) return null;
  const cover = postCoverFromItem(post);
  return (
    <article className="main-overview-post-detail">
      <header>
        <h4>Post Detail</h4>
        <span>{formatShortDate(post?.createdAt || post?.created_at)}</span>
      </header>
      {cover ? <img src={cover} alt="Selected post" className="main-overview-post-detail-cover" /> : null}
      {post?.text ? <p className="main-overview-post-detail-text">{post.text}</p> : null}
      <div className="main-overview-post-detail-metrics">
        <span>{Number(post?.likeCount || 0)} likes</span>
        <span>{Number(post?.commentCount || 0)} comments</span>
        <span>{Number(post?.viewCount || 0)} views</span>
      </div>
      <button
        type="button"
        className="main-inline-btn"
        onClick={onToggleComments}
      >
        {commentsExpanded ? "Hide comments" : "Show comments"}
      </button>
      {commentsExpanded ? (
        <div className="main-overview-comments-list">
          {loadingComments ? (
            <LoadingState compact className="main-muted-copy" />
          ) : comments.length === 0 ? (
            <p className="main-muted-copy">No comment preview available for this post yet.</p>
          ) : (
            comments.map((comment) => (
              <div key={`comment-${comment.id}`} className="main-overview-comment" style={{ "--depth": commentDepth(comment) }}>
                <p>{comment?.text_content || comment?.text || "Comment"}</p>
                <span>{formatShortDate(comment?.created_at || comment?.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      ) : null}
    </article>
  );
}

function AestheticNativeProfileSurface({
  displayName,
  username,
  bio,
  avatar,
  banner,
  badgeState,
  postsCount,
  followersCount,
  followingCount,
  boards,
  posts,
  activeTab,
  onTabChange,
  onCreateBoard,
  onEnterVerse,
  onSelectPost,
  selectedPostId,
  loading,
}) {
  const normalizedBio = normalizeBioText(bio);
  const normalizedAvatar = normalizeAvatarSource(avatar);
  const normalizedBanner = normalizeImageSource(banner);
  const timeline = activeTab === "media"
    ? posts.filter((item) => !!postCoverFromItem(item))
    : activeTab === "tagged"
    ? []
    : posts;

  return (
    <div className="aprof main-overview-native-aesthetic">
      <div className="aprof__scroll">
        <div
          className="aprof__banner"
          style={normalizedBanner ? { backgroundImage: `url(${normalizedBanner})` } : { backgroundColor: "#000000" }}
        >
          <div className="aprof__bannerShade" />
          <div className="aprof__pfpRing">
            <div className="aprof__pfp">
              {normalizedAvatar ? (
                <img src={normalizedAvatar} alt={displayName || "Profile"} />
              ) : (
                <span className="aprof__pfpFallback" aria-label="Default avatar">
                  {String(displayName || username || "U").charAt(0).toUpperCase()}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="aprof__meta">
            <div className="aprof__names">
              <div className="aprof__display">{displayName || "Unnamed"}</div>
              <div className="aprof__user">
                <UsernameWithBadge username={username || "subaccount"} badgeState={badgeState} badgeSize={22} />
              </div>
            </div>
          {normalizedBio ? <div className="aprof__bio">{normalizedBio}</div> : null}
          <div className="aprof__stats">
            <button type="button" className="aprof__stat">
              <span className="aprof__statNum">{postsCount == null ? "-" : compactCount(postsCount)}</span>
              <span className="aprof__statLbl">Posts</span>
            </button>
            <button type="button" className="aprof__stat">
              <span className="aprof__statNum">{followersCount == null ? "-" : compactCount(followersCount)}</span>
              <span className="aprof__statLbl">Followers</span>
            </button>
            <button type="button" className="aprof__stat">
              <span className="aprof__statNum">{followingCount == null ? "-" : compactCount(followingCount)}</span>
              <span className="aprof__statLbl">Following</span>
            </button>
          </div>
        </div>

        <div className="aprof__section">
          <div className="aprof__sectionHead">
            <div className="aprof__sectionTitle">Boards</div>
            <div className="aprof__sectionHeadActions">
              <button type="button" className="aprof__linkBtn" onClick={onEnterVerse}>View all</button>
            </div>
          </div>
          <div className="aprof__carousel">
            <div className="aprof__boardCardWrap aprof__boardCardWrap--create">
              <button type="button" className="aprof__boardCard aprof__boardCard--create" onClick={onCreateBoard}>
                <div className="aprof__boardShade" />
                <div className="aprof__createBoardInner">
                  <div className="aprof__createBoardPlus">+</div>
                  <div className="aprof__createBoardText">Create a board</div>
                </div>
              </button>
            </div>
            {(boards || []).slice(0, 8).map((item) => {
              const cover = boardCoverFromItem(item);
              return (
                <div key={`native-board-${item.id}`} className="aprof__boardCardWrap">
                  <button
                    type="button"
                    className="aprof__boardCard"
                    style={cover ? { backgroundImage: `url(${cover})` } : undefined}
                    onClick={onEnterVerse}
                  >
                    <div className="aprof__boardShade" />
                    {isBoardPrivate(item) ? <span className="aprof__boardPrivateBadge">🔒</span> : null}
                    <div className="aprof__boardMeta">
                      <div className="aprof__boardName">{item?.name || "Untitled board"}</div>
                      <div className="aprof__boardCount">{boardItemCount(item)}</div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="aprof__tabs">
          {AESTHETIC_PROFILE_TABS.map((tab) => (
            <button
              key={`native-tab-${tab.key}`}
              type="button"
              className={`aprof__tab${activeTab === tab.key ? " is-active" : ""}`}
              onClick={() => onTabChange(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="aprof__feed">
          {loading ? <LoadingState compact className="main-muted-copy" /> : null}
          {!loading && timeline.length === 0 ? <p className="main-muted-copy">No {activeTab} yet.</p> : null}
          {!loading && timeline.map((item) => {
            const cover = postCoverFromItem(item);
            if (cover) {
              return (
                <button
                  key={`native-post-${item.id}`}
                  type="button"
                  className={`aprof__card main-overview-native-post${String(selectedPostId) === String(item.id) ? " is-selected" : ""}`}
                  onClick={() => onSelectPost(item)}
                >
                  <div className="aprof__media">
                    <img className="aprof__mediaImg" src={cover} alt={item?.caption || item?.text || "Post"} />
                    <div className="aprof__mediaShade" />
                  </div>
                </button>
              );
            }

            return (
              <button
                key={`native-post-${item.id}`}
                type="button"
                className={`aprof__tweet main-overview-native-post${String(selectedPostId) === String(item.id) ? " is-selected" : ""}`}
                onClick={() => onSelectPost(item)}
              >
                <div className="aprof__tweetText">{item?.caption || item?.text || "Post"}</div>
                <div className="aprof__tweetRow">
                  <span>{formatShortDate(item?.createdAt || item?.created_at)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MediaCarousel({ media, postId, altText }) {
  const [current, setCurrent] = useState(0);
  const viewportRef = useRef(null);
  const pointerStateRef = useRef(null);
  const touchStateRef = useRef(null);
  const total = media.length;

  const scrollToIndex = useCallback((next, behavior = "smooth") => {
    if (total <= 1) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const bounded = Math.max(0, Math.min(total - 1, Number(next)));
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    viewport.scrollTo({ left: bounded * width, behavior });
    setCurrent((prev) => (prev === bounded ? prev : bounded));
  }, [total]);

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    scrollToIndex(Math.max(0, current - 1));
  }, [current, scrollToIndex, total]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    scrollToIndex(Math.min(total - 1, current + 1));
  }, [current, scrollToIndex, total]);

  const onCarouselScroll = useCallback((event) => {
    if (total <= 1) return;
    const viewport = event.currentTarget;
    const width = viewport.clientWidth || viewport.getBoundingClientRect().width || 1;
    const maxIndex = total - 1;
    const next = Math.max(0, Math.min(maxIndex, Math.round(viewport.scrollLeft / width)));
    setCurrent((prev) => (prev === next ? prev : next));
  }, [total]);

  const finishSwipe = useCallback((state) => {
    if (!state || state.axis !== "x") return;
    const delta = state.lastX - state.startX;
    const threshold = 40;
    if (delta <= -threshold) {
      goNext();
    } else if (delta >= threshold) {
      goPrev();
    } else {
      scrollToIndex(current);
    }
  }, [current, goNext, goPrev, scrollToIndex]);

  const onPointerDown = useCallback((event) => {
    if (total <= 1 || event.pointerType === "mouse" || event.button !== 0) return;
    pointerStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      axis: null,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, [total]);

  const onPointerMove = useCallback((event) => {
    const state = pointerStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    state.lastX = event.clientX;
    if (state.axis === null) {
      const dx = Math.abs(event.clientX - state.startX);
      const dy = Math.abs(event.clientY - state.startY);
      if (dx > 8 || dy > 8) {
        state.axis = dx > dy ? "x" : "y";
      }
    }
    if (state.axis === "x") {
      event.preventDefault();
    }
  }, []);

  const onPointerEnd = useCallback((event) => {
    const state = pointerStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    pointerStateRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    finishSwipe(state);
  }, [finishSwipe]);

  const onTouchStart = useCallback((event) => {
    if (typeof window !== "undefined" && "PointerEvent" in window) return;
    if (total <= 1) return;
    const touch = event.touches?.[0];
    if (!touch) return;
    touchStateRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      axis: null,
    };
  }, [total]);

  const onTouchMove = useCallback((event) => {
    if (typeof window !== "undefined" && "PointerEvent" in window) return;
    const state = touchStateRef.current;
    if (!state) return;
    const touch = event.touches?.[0];
    if (!touch) return;
    state.lastX = touch.clientX;
    if (state.axis === null) {
      const dx = Math.abs(touch.clientX - state.startX);
      const dy = Math.abs(touch.clientY - state.startY);
      if (dx > 8 || dy > 8) {
        state.axis = dx > dy ? "x" : "y";
      }
    }
    if (state.axis === "x") {
      event.preventDefault();
    }
  }, []);

  const onTouchEnd = useCallback(() => {
    if (typeof window !== "undefined" && "PointerEvent" in window) return;
    const state = touchStateRef.current;
    touchStateRef.current = null;
    finishSwipe(state);
  }, [finishSwipe]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scrollTo({ left: 0, behavior: "auto" });
    setCurrent(0);
  }, [postId, total]);

  if (total <= 1) {
    const entry = media[0];
    return (
      <div className="main-aesthetic-focus-media">
        <div className="main-aesthetic-focus-media-frame">
          {entry.type === "video" ? (
            <ProtectedVideo src={entry.url} controls preload="metadata" playsInline />
          ) : (
            <img src={entry.url} alt={altText || "Post media"} loading="lazy" />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="main-aesthetic-focus-media main-carousel">
      <div className="main-carousel-counter">{current + 1} / {total}</div>
      <div
        ref={viewportRef}
        className="main-carousel-viewport"
        onScroll={onCarouselScroll}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <div className="main-carousel-track">
          {media.map((entry, i) => (
            <div key={`carousel-${postId}-${i}`} className="main-aesthetic-focus-media-frame">
              {entry.type === "video" ? (
                <ProtectedVideo src={entry.url} controls preload="metadata" playsInline />
              ) : (
                <img src={entry.url} alt={altText || `Slide ${i + 1}`} loading="lazy" />
              )}
            </div>
          ))}
        </div>
      </div>
      <button type="button" className="main-carousel-btn main-carousel-prev" onClick={goPrev} aria-label="Previous">
        <ChevronLeft size={20} />
      </button>
      <button type="button" className="main-carousel-btn main-carousel-next" onClick={goNext} aria-label="Next">
        <ChevronRight size={20} />
      </button>
      <div className="main-carousel-dots">
        {media.map((_, i) => (
          <span
            key={`dot-${postId}-${i}`}
            className={`main-carousel-dot${i === current ? " is-active" : ""}`}
            onClick={() => scrollToIndex(i)}
          />
        ))}
      </div>
    </div>
  );
}

function AestheticPostFocusSurface({
  posts,
  avatar,
  displayName,
  username,
  commentsByPostId,
  commentsOpenByPostId,
  commentsLoadingByPostId,
  commentsErrorByPostId,
  onToggleComments,
  onBack,
}) {
  const [openRepliesByCommentKey, setOpenRepliesByCommentKey] = useState({});

  useEffect(() => {
    setOpenRepliesByCommentKey({});
  }, [posts]);

  const toggleReplies = useCallback((postId, parentId) => {
    const key = `${postId}:${parentId}`;
    setOpenRepliesByCommentKey((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }, []);

  return (
    <div className="main-aesthetic-focus">
      <div className="main-aesthetic-focus-head">
        <button type="button" className="main-inline-btn" onClick={onBack}>Back to profile</button>
        <p>{posts.length} focused post{posts.length === 1 ? "" : "s"}</p>
      </div>
      <div className="main-aesthetic-focus-scroll">
        {posts.map((item, index) => {
          const postId = String(item?.id || `focused-${index}`);
          const media = normalizePostMedia(item);
          const text = postBodyText(item);
          const likes = numberFromKeys(item, ["likeCount", "like_count", "likes"], 0);
          const comments = numberFromKeys(item, ["commentCount", "comment_count", "comments"], 0);
          const views = numberFromKeys(item, ["viewCount", "view_count", "views"], 0);
          const saves = numberFromKeys(item, ["saveCount", "save_count", "saves"], 0);
          const commentsOpen = !!commentsOpenByPostId[postId];
          const loadingComments = !!commentsLoadingByPostId[postId];
          const commentsError = commentsErrorByPostId[postId] || "";
          const commentRows = Array.isArray(commentsByPostId[postId]) ? commentsByPostId[postId] : [];
          const { parents, repliesByParent } = splitCommentThreads(commentRows);
          const topLevelComments = parents.length > 0 ? parents : commentRows;
          const ownerUsername = String(username || "").toLowerCase();
          const ownerSubaccountId =
            item?.verse_subaccount_id ??
            item?.verseSubaccountId ??
            item?.subAccId ??
            item?.sub_acc_id ??
            null;
          const commentLabelCount = Math.max(comments, commentRows.length);

          const renderComment = (comment, { isReply = false, rowKey = "" } = {}) => {
            const commenterHandle = commentUsername(comment);
            const commenterDisplay = commentDisplayName(comment);
            const commenterAvatar = commentAvatar(comment);
            const commenterSubaccountId = commentSubaccountId(comment);
            const commentText = comment?.text_content || comment?.text || "Comment";
            const ownerById =
              ownerSubaccountId != null &&
              commenterSubaccountId != null &&
              String(commenterSubaccountId) === String(ownerSubaccountId);
            const ownerByUsername =
              !ownerById &&
              ownerUsername &&
              commenterHandle &&
              String(commenterHandle).toLowerCase() === ownerUsername;
            const isOwnerComment = ownerById || ownerByUsername;

            return (
              <article
                key={`focused-comment-${postId}-${comment?.id || rowKey || (isReply ? "reply" : "comment")}`}
                className={`main-aesthetic-focus-comment${isReply ? " is-reply" : ""}`}
              >
                <div className="main-aesthetic-focus-comment-head">
                  {commenterAvatar ? (
                    <img src={commenterAvatar} alt={commenterDisplay || commenterHandle || "User"} />
                  ) : (
                    <span>{String(commenterDisplay || commenterHandle || "U").charAt(0).toUpperCase()}</span>
                  )}
                  <div className="main-aesthetic-focus-comment-body">
                    <div className="main-aesthetic-focus-comment-meta">
                      <span className="main-aesthetic-focus-comment-name">{commenterDisplay || "User"}</span>
                      {isOwnerComment ? (
                        <span className="main-aesthetic-focus-comment-ownerBadge" title="Post owner">
                          <CrownI size={10} />
                        </span>
                      ) : null}
                      <span className="main-aesthetic-focus-comment-handle">@{commenterHandle || "user"}</span>
                    </div>
                    <p className="main-aesthetic-focus-comment-text">{commentText}</p>
                    <span className="main-aesthetic-focus-comment-time">{formatShortDate(comment?.created_at || comment?.createdAt)}</span>
                  </div>
                </div>
              </article>
            );
          };

          return (
            <article key={`focused-post-${postId}`} className="main-aesthetic-focus-post">
              <header className="main-aesthetic-focus-post-head">
                <div className="main-aesthetic-focus-author">
                  {avatar ? <img src={avatar} alt={displayName || "Author"} /> : <span />}
                  <div>
                    <p>{displayName || "Subaccount"}</p>
                    <span>@{username || "subaccount"} · {formatShortDate(item?.createdAt || item?.created_at)}</span>
                  </div>
                </div>
              </header>

              {media.length > 0 ? (
                <MediaCarousel media={media} postId={postId} altText={text} />
              ) : null}

              <p className="main-aesthetic-focus-copy">{text || (media.length === 0 ? "No caption" : "")}</p>

              <div className="main-aesthetic-focus-stats">
                <span>{compactCount(likes)} likes</span>
                <span>{compactCount(commentLabelCount)} comments</span>
                <span>{compactCount(views)} views</span>
                <span>{compactCount(saves)} saves</span>
              </div>

              <button
                type="button"
                className={`main-aesthetic-focus-comment-toggle${commentsOpen ? " is-open" : ""}`}
                onClick={() => onToggleComments(item)}
              >
                {commentsOpen ? "Hide comments" : "View comments"}
              </button>

              {commentsOpen ? (
                <div className="main-aesthetic-focus-comments">
                  {loadingComments ? (
                    <LoadingState compact className="main-muted-copy" />
                  ) : commentsError ? (
                    <p className="main-muted-copy">{commentsError}</p>
                  ) : commentRows.length === 0 ? (
                    <p className="main-muted-copy">No comments yet.</p>
                  ) : (
                    topLevelComments.map((comment, commentIndex) => {
                      const commentId = String(comment?.id || `comment-${commentIndex}`);
                      const replies = repliesByParent.get(commentId) || [];
                      const replyStateKey = `${postId}:${commentId}`;
                      const showReplies = !!openRepliesByCommentKey[replyStateKey];
                      return (
                        <div key={`focused-thread-${postId}-${commentId}`} className="main-aesthetic-focus-comment-thread">
                          {renderComment(comment, { rowKey: `comment-${commentIndex}` })}
                          {replies.length > 0 ? (
                            <button
                              type="button"
                              className="main-aesthetic-focus-replies-toggle"
                              onClick={() => toggleReplies(postId, commentId)}
                            >
                              {showReplies ? "Hide replies" : `Show ${replies.length} repl${replies.length === 1 ? "y" : "ies"}`}
                            </button>
                          ) : null}
                          {showReplies && replies.length > 0 ? (
                            <div className="main-aesthetic-focus-comment-replies">
                              {replies.map((reply, replyIndex) => (
                                <div key={`focused-reply-${postId}-${commentId}-${reply?.id || replyIndex}`}>
                                  {renderComment(reply, { isReply: true, rowKey: `reply-${replyIndex}` })}
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function AestheticActivitySurface({
  rows,
  loading,
  tab,
  onTabChange,
  onMarkAllRead,
  onMarkRead,
  onEnterVerse,
}) {
  const unreadCount = rows.reduce((count, item) => count + (item?.is_read ? 0 : 1), 0);
  return (
    <div className="main-overview-activity-native">
      <div className="activity-pop">
        <div className="activity-top">
          <h4 className="activity-title">Activity</h4>
          <div className="activity-actions">
            <button type="button" className="activity-btn" onClick={onMarkAllRead} disabled={unreadCount === 0}>
              Mark all read
            </button>
          </div>
        </div>
        <div className="activity-tabs">
          <button
            type="button"
            className={`activity-tab${tab === "forYou" ? " active" : ""}`}
            onClick={() => onTabChange("forYou")}
          >
            For You
          </button>
          <button
            type="button"
            className={`activity-tab${tab === "unread" ? " active" : ""}`}
            onClick={() => onTabChange("unread")}
          >
            Unread
          </button>
        </div>
        <div className="activity-list">
          {loading ? (
            <LoadingState compact className="activity-empty" />
          ) : rows.length === 0 ? (
            <p className="activity-empty">No activity yet.</p>
          ) : (
            rows.map((activity) => {
              const actors = activityActors(activity).slice(0, 3);
              const firstActor = actors[0] || null;
              const primaryAvatar = activityActorAvatar(firstActor);
              return (
                <article
                  key={`aesthetic-activity-${activity.id}`}
                  className={`activity-item${activity?.is_read ? "" : " unread"}`}
                >
                  <div className="activity-left">
                    {actors.length > 1 ? (
                      <div className="activity-avatarStack" aria-hidden="true">
                        {actors.map((actor, idx) => {
                          const avatar = activityActorAvatar(actor);
                          return (
                            <span key={`act-actor-${activity.id}-${idx}`} className={`activity-avatarMini i-${idx}`}>
                              {avatar ? <img src={avatar} alt={activityActorName(actor)} /> : null}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="activity-avatar">
                        {primaryAvatar ? <img src={primaryAvatar} alt={activityActorName(firstActor)} /> : <span className="activity-avatar-fallback" />}
                      </div>
                    )}
                  </div>
                  <div className="activity-mid">
                    <div className="activity-line1">
                      <span className="activity-text">{activityHeadline(activity)}</span>
                      <span className="activity-time">{formatShortDate(activity?.created_at || activity?.createdAt)}</span>
                    </div>
                    <div className="activity-line2">{activitySubtitle(activity)}</div>
                    <div className="activity-inlineActions">
                      {!activity?.is_read ? (
                        <button type="button" className="activity-inlineBtn" onClick={() => onMarkRead(activity.id)}>
                          Mark read
                        </button>
                      ) : null}
                      <button type="button" className="activity-inlineBtn" onClick={onEnterVerse}>
                        Open verse
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function PanelDataSurface({ selectedSubaccount, selectedPanel, panelData, loadingPanelData }) {
  const DetailRenderer = resolveCockpitDetailRenderer(selectedSubaccount?.verseKey);

  if (!selectedPanel) {
    return <OverviewEmpty text="No panel available for this subaccount." />;
  }

  if (loadingPanelData && !panelData) {
    return (
      <LoadingState compact className="main-inline-loader main-overview-inline-loader" />
    );
  }

  if (!panelData) {
    return (
      <div className="main-overview-panel-fallback">
        <p className="main-muted-copy">Panel data has not loaded yet.</p>
      </div>
    );
  }

  if (isPanelUnavailable(panelData)) {
    return (
      <div className="main-overview-panel-fallback is-unavailable">
        <p>
          This panel is currently unavailable for{" "}
          {selectedSubaccount ? subaccountVerseLabel(selectedSubaccount, null, { full: true }) : "this verse"}.
        </p>
      </div>
    );
  }

  const payload = panelData?.data;

  if (selectedPanel?.panelKey === "activity") {
    const rows = Array.isArray(payload?.activities) ? payload.activities : [];
    const unreadCount = Number(payload?.unreadCount || 0);
    return (
      <div className="main-overview-activity-surface">
        <div className="main-overview-surface-topline">
          <p>{rows.length} items</p>
          <span>{unreadCount} unread</span>
        </div>
        <div className="main-overview-activity-list">
          {rows.length === 0 ? (
            <p className="main-muted-copy">No recent activity.</p>
          ) : (
            rows.map((row) => (
              <article key={`activity-${row.id}`} className={`main-overview-activity-row${row.is_read ? "" : " is-unread"}`}>
                <p>{activityTitle(row)}</p>
                <span>{activityBody(row)}</span>
                <time>{formatShortDate(row?.created_at || row?.createdAt)}</time>
              </article>
            ))
          )}
        </div>
      </div>
    );
  }

  if (selectedPanel?.panelKey === "feed") {
    const rows = Array.isArray(payload?.posts) ? payload.posts : [];
    return (
      <div className="main-overview-list-surface">
        {rows.length === 0 ? (
          <p className="main-muted-copy">No feed items available.</p>
        ) : rows.map((row) => {
          const cover = postCoverFromItem(row);
          return (
            <article key={`feed-${row.id}`} className="main-overview-content-row">
              <div>
                <p>{row?.text || "Verse post"}</p>
                <span>{formatShortDate(row?.createdAt || row?.created_at)}</span>
              </div>
              {cover ? <img src={cover} alt="feed" /> : null}
            </article>
          );
        })}
      </div>
    );
  }

  if (selectedPanel?.panelKey === "boards") {
    const rows = Array.isArray(payload?.boards) ? payload.boards : [];
    return (
      <div className="main-overview-list-surface">
        {rows.length === 0 ? (
          <p className="main-muted-copy">No boards available.</p>
        ) : rows.map((row) => (
          <article key={`board-${row.id}`} className="main-overview-content-row is-board">
            <div>
              <p>{row?.name || "Untitled board"}</p>
              <span>{row?.description || "No description"}</span>
            </div>
            {row?.displayImageUrl ? <img src={row.displayImageUrl} alt={row?.name || "board"} /> : null}
          </article>
        ))}
      </div>
    );
  }

  const isVerseSpecific = DetailRenderer && DetailRenderer.name !== "CockpitDetailPanel";
  if (isVerseSpecific) {
    return <DetailRenderer slot={selectedSubaccount} panel={selectedPanel} panelData={panelData} />;
  }

  return (
    <div className="main-overview-panel-fallback">
      <div className="main-overview-panel-capability">
        <span>{panelCapabilityCopy(panelData)}</span>
        {isPanelLoaded(panelData) ? <span>Loaded</span> : <span>No payload</span>}
      </div>
      <DetailRenderer slot={selectedSubaccount} panel={selectedPanel} panelData={panelData} />
    </div>
  );
}

export default function OverviewSection({ versePriorityContext = null, refreshVersePriorityContext = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, setComposerOpen, setVerseSettingsOpen } = useMain();
  const { isPhone } = useMobileViewport();
  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [cockpit, setCockpit] = useState({ visible: [], overflow: [], deactivated: [] });
  // What each Verse says about this member, keyed by verseId. Kept BESIDE the
  // cockpit rather than merged into it: the cockpit owns the Overview's own
  // layout (slots, pins, default) and a payload owns the Verse's answer, so a
  // card that renders wrong points at exactly one of them.
  const [membershipPayloads, setMembershipPayloads] = useState({});
  const [busyControl, setBusyControl] = useState("");
  const [inviteShareTarget, setInviteShareTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedSubId, setSelectedSubId] = useState(null);
  const [selectedPanelKey, setSelectedPanelKey] = useState("");
  const [activePanelData, setActivePanelData] = useState(null);
  const [loadingPanelData, setLoadingPanelData] = useState(false);
  const [showOverflow, setShowOverflow] = useState(false);
  // When the overflow browser is open, this holds the overflow subaccount the
  // user drilled into (null = full-panel list). The detail panel then shows
  // that subaccount full-bleed with a "back to list" control.
  const [overflowSelectedId, setOverflowSelectedId] = useState(null);
  const [overflowSearch, setOverflowSearch] = useState("");

  const [editMode, setEditMode] = useState(false);
  const [slotDraft, setSlotDraft] = useState(["", "", "", "", ""]);
  const [savingSlots, setSavingSlots] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deactivatePrompt, setDeactivatePrompt] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState("");
  const [deactivateDuration, setDeactivateDuration] = useState("7 days");
  const [enterVersePrompt, setEnterVersePrompt] = useState({
    open: false,
    verseKey: "",
    verseName: "",
    verseId: null,
    slug: "",
    isPredefined: true,
    defaultSurface: "",
    deepLink: null,
  });

  const [profilePayload, setProfilePayload] = useState(null);
  const [contentType, setContentType] = useState("posts");
  const [aestheticFeedTab, setAestheticFeedTab] = useState("posts");
  const [aestheticConnectionCounts, setAestheticConnectionCounts] = useState({ followers: null, following: null });
  const [contentSlices, setContentSlices] = useState({
    posts: { items: [], hasMore: false, capability: "unavailable" },
    boards: { items: [], hasMore: false, capability: "unavailable" },
    activity: { items: [], hasMore: false, capability: "unavailable" },
  });
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingContent, setLoadingContent] = useState(false);

  const [selectedPost, setSelectedPost] = useState(null);
  const [postComments, setPostComments] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentsExpanded, setCommentsExpanded] = useState(false);
  const [aestheticFocusPostId, setAestheticFocusPostId] = useState(null);
  const [aestheticCommentsByPostId, setAestheticCommentsByPostId] = useState({});
  const [aestheticCommentsOpenByPostId, setAestheticCommentsOpenByPostId] = useState({});
  const [aestheticCommentsLoadingByPostId, setAestheticCommentsLoadingByPostId] = useState({});
  const [aestheticCommentsErrorByPostId, setAestheticCommentsErrorByPostId] = useState({});
  const [aestheticActivityTab, setAestheticActivityTab] = useState("forYou");
  const [aestheticActivityRows, setAestheticActivityRows] = useState([]);
  const [loadingAestheticActivity, setLoadingAestheticActivity] = useState(false);

  const [mainUnreadCount, setMainUnreadCount] = useState(0);
  const [isTabletOverviewLayout, setIsTabletOverviewLayout] = useState(false);
  const [tabletHeightRange, setTabletHeightRange] = useState(null);
  const [tabletDetailOpen, setTabletDetailOpen] = useState(false);
  const [tabletActionsOpen, setTabletActionsOpen] = useState(false);

  // Phone cockpit action sheet. The canonical membership widget opens at a
  // half-height snap and can expand upward; it is never always-open inline.
  const [phoneActionsOpen, setPhoneActionsOpen] = useState(false);
  const [phonePanelOpen, setPhonePanelOpen] = useState(false);
  const [phonePanelExpanded, setPhonePanelExpanded] = useState(false);
  const [overviewPhoneSearch, setOverviewPhoneSearch] = useState("");
  const [overviewLikedVerses, setOverviewLikedVerses] = useState(new Set());

  // Phone: the subaccount rail shows one card at a time, and the card below it
  // follows the rail. Swiping to another subaccount selects it (it used to take
  // a tap as well), and the selected membership slides in from the side it came
  // from instead of swapping in place (owner: "improve the switch animation").
  const phoneRailRef = useRef(null);
  // The rail's rows in order, as rendered (renderPhoneOverview keeps it), so a
  // chip's id maps back to the row's own id value.
  const phoneRailIdsRef = useRef([]);
  const currentSubIdRef = useRef(selectedSubId);
  currentSubIdRef.current = selectedSubId;
  const [phoneSwitchDirection, setPhoneSwitchDirection] = useState("none");
  const selectPhoneSlot = useCallback((rawId) => {
    const ids = phoneRailIdsRef.current;
    const to = ids.findIndex((id) => String(id) === String(rawId));
    if (to < 0 || String(currentSubIdRef.current) === String(rawId)) return;
    const from = ids.findIndex((id) => String(id) === String(currentSubIdRef.current));
    setPhoneSwitchDirection(from < 0 ? "none" : to > from ? "next" : "prev");
    setSelectedSubId(ids[to]);
  }, []);
  // The chip nearest the rail's centre once a swipe settles is the selection.
  const onPhoneRailSettled = useCallback(() => {
    const rail = phoneRailRef.current;
    if (!rail) return;
    const centre = rail.getBoundingClientRect().left + rail.clientWidth / 2;
    let nearest = null;
    let distance = Infinity;
    for (const chip of rail.querySelectorAll("[data-sub-id]")) {
      const box = chip.getBoundingClientRect();
      const gap = Math.abs(box.left + box.width / 2 - centre);
      if (gap < distance) { distance = gap; nearest = chip; }
    }
    if (nearest) selectPhoneSlot(nearest.getAttribute("data-sub-id"));
  }, [selectPhoneSlot]);
  useEffect(() => {
    const rail = phoneRailRef.current;
    if (!rail) return undefined;
    let timer = 0;
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(onPhoneRailSettled, 140);
    };
    rail.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.clearTimeout(timer); rail.removeEventListener("scroll", onScroll); };
  });
  // A selection made anywhere else (a tap, the first load) brings its card into
  // the rail, so the rail and the card below never disagree.
  useEffect(() => {
    const rail = phoneRailRef.current;
    if (!rail || selectedSubId == null) return;
    const chip = [...rail.querySelectorAll("[data-sub-id]")].find((node) => node.getAttribute("data-sub-id") === String(selectedSubId));
    if (!chip) return;
    const left = chip.offsetLeft - (rail.clientWidth - chip.offsetWidth) / 2;
    if (Math.abs(rail.scrollLeft - left) > 4) rail.scrollTo({ left, behavior: "smooth" });
  }, [selectedSubId]);

  const pollingRef = useRef({ timer: null });
  // Overlapping polls, and which of their answers is still current.
  const pollSequenceRef = useRef(0);
  const appliedPollRef = useRef(0);
  const selectedSubIdRef = useRef(selectedSubId);
  const selectedPanelKeyRef = useRef(selectedPanelKey);
  const phonePanelOpenRef = useRef(phonePanelOpen);
  const overviewTabletActionsRef = useRef(null);

  useEffect(() => { selectedSubIdRef.current = selectedSubId; }, [selectedSubId]);
  useEffect(() => { selectedPanelKeyRef.current = selectedPanelKey; }, [selectedPanelKey]);
  useEffect(() => { phonePanelOpenRef.current = phonePanelOpen; }, [phonePanelOpen]);

  const closePhonePanel = useCallback(() => {
    setPhonePanelExpanded(false);
    setPhonePanelOpen(false);
  }, []);

  const switchAestheticFeedTab = useCallback((nextTab) => {
    const tab = String(nextTab || "").trim();
    if (!tab || tab === aestheticFeedTab) return;
    startTransition(() => {
      setAestheticFeedTab(tab);
    });
  }, [aestheticFeedTab]);

  const switchAestheticActivityTab = useCallback((nextTab) => {
    const tab = String(nextTab || "").trim();
    if (!tab || tab === aestheticActivityTab) return;
    startTransition(() => {
      setAestheticActivityTab(tab);
    });
  }, [aestheticActivityTab]);

  const switchProfileContentType = useCallback((nextContentType) => {
    const panelType = String(nextContentType || "").trim();
    if (!panelType || panelType === contentType) return;
    startTransition(() => {
      setContentType(panelType);
    });
  }, [contentType]);

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const loadOverviewLikes = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/likes");
      const identities = (Array.isArray(res.data?.likes) ? res.data.likes : [])
        .map(overviewVerseStateIdentity)
        .filter(Boolean);
      setOverviewLikedVerses(new Set(identities));
    } catch {
      // The cockpit can still use any viewer-liked flag embedded in its rows.
    }
  }, []);

  const selectionPriority = useMemo(() => ({
    defaultVerse: normalizeVerseKey(versePriorityContext?.defaultVerse),
    defaultVerseId: normalizeVerseId(versePriorityContext?.defaultVerseId),
    pinnedVerses: Array.isArray(versePriorityContext?.pinnedVerses) ? versePriorityContext.pinnedVerses : [],
    pinnedVerseIds: Array.isArray(versePriorityContext?.pinnedVerseIds) ? versePriorityContext.pinnedVerseIds : [],
    favouriteVerses: Array.isArray(versePriorityContext?.favouriteVerses) ? versePriorityContext.favouriteVerses : [],
    favouriteVerseIds: Array.isArray(versePriorityContext?.favouriteVerseIds) ? versePriorityContext.favouriteVerseIds : [],
  }), [
    versePriorityContext?.defaultVerse,
    versePriorityContext?.defaultVerseId,
    versePriorityContext?.favouriteVerseIds,
    versePriorityContext?.favouriteVerses,
    versePriorityContext?.pinnedVerseIds,
    versePriorityContext?.pinnedVerses,
  ]);

  const applySelectionFromCockpit = useCallback((nextCockpit, desiredSelectedId = null) => {
    const flattened = flattenCockpit(nextCockpit);
    const desiredId = desiredSelectedId ?? selectedSubId;
    const stillExists = flattened.some((row) => String(row.id) === String(desiredId));
    const resolvedId = stillExists ? desiredId : pickInitialSelection(nextCockpit, selectionPriority);

    setSelectedSubId(resolvedId);
    if (!resolvedId) {
      setSelectedPanelKey("");
      return;
    }

    const selected = flattened.find((row) => String(row.id) === String(resolvedId));
    if (!selected) {
      setSelectedPanelKey("");
      return;
    }

    const verseKey = normalizeVerseKey(selected.verseKey);
    if (verseKey === "aesthetics") {
      if (!["profile", "activity"].includes(selectedPanelKey)) {
        setSelectedPanelKey("profile");
      }
      return;
    }

    if (selectedPanelKey !== "profile") {
      const selectedPanels = Array.isArray(selected.panels) ? selected.panels : [];
      const hasPanel = selectedPanels.some((panel) => panel.panelKey === selectedPanelKey);
      if (!hasPanel) {
        setSelectedPanelKey("profile");
      }
    }
  }, [selectedPanelKey, selectedSubId, selectionPriority]);

  const syncPoll = useCallback(async ({ initial = false } = {}) => {
    // A SEQUENCE NUMBER, because polls overlap and the network does not
    // preserve order. Saving a slot layout fires a poll immediately, and a
    // 30-second tick already in flight — carrying the state from BEFORE the
    // save — would land after it and overwrite the answer. Measured: the orbit
    // showed the previous layout after every save and only caught up on the
    // next tick, which reads exactly like the save not working.
    const seq = pollSequenceRef.current + 1;
    pollSequenceRef.current = seq;
    try {
      const params = {};
      if (selectedSubIdRef.current) params.selectedSubId = selectedSubIdRef.current;
      if (selectedPanelKeyRef.current) params.selectedPanelKey = selectedPanelKeyRef.current;

      const res = await axios.get("/rora/main/overview/poll", { params });
      // A response older than one already applied is stale by definition.
      if (seq < appliedPollRef.current) return;
      appliedPollRef.current = seq;
      const pollPayload = res.data || {};
      const nextCockpit = normalizeCockpit(pollPayload?.cockpit);
      setCockpit(nextCockpit);
      setMainUnreadCount(Number(pollPayload?.mainUnreadCount || 0));
      // Absent (an older backend, or the payload builder failing) leaves the
      // previous map in place rather than blanking every widget: a stale fact
      // is better than a card that empties itself on one bad poll.
      if (pollPayload?.membershipPayloads && typeof pollPayload.membershipPayloads === "object") {
        setMembershipPayloads(pollPayload.membershipPayloads);
      }
      applySelectionFromCockpit(nextCockpit);

      if (pollPayload?.activePanelData) {
        setActivePanelData(pollPayload.activePanelData);
      }

      if (initial) setSlotDraft(seedSlotDraft(nextCockpit));
      setError("");
    } catch (err) {
      if (initial) {
        setError(err?.response?.data?.error || "Failed to load overview cockpit.");
      }
    } finally {
      if (initial) {
        setLoading(false);
      }
    }
  }, [applySelectionFromCockpit]);

  const loadCockpit = useCallback(async () => {
    setLoading(true);
    setError("");
    await syncPoll({ initial: true });
  }, [syncPoll]);

  /**
   * The FIRST load, and only the first.
   *
   * THE DEFECT THIS FIXES. `loadCockpit` is a `useCallback` over `syncPoll`,
   * which is a `useCallback` over `applySelectionFromCockpit`, which closes over
   * `selectedSubId`. So picking a different Verse re-created all three, this
   * effect re-ran, and `loadCockpit` set `loading = true` — which blanks the
   * ENTIRE Overview to a spinner for the length of a poll. Selecting a card is
   * the single most common thing anyone does here, and it wiped the screen every
   * time.
   *
   * The dependency list stays honest (the callbacks really are used); the guard
   * makes re-running it a no-op. Selection changes still reach the server on the
   * next poll tick, which is what they always did.
   */
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    loadMetadata();
    loadOverviewLikes();
    loadCockpit();
  }, [loadCockpit, loadMetadata, loadOverviewLikes]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mediaQueryList = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
    const syncLayout = () => setIsTabletOverviewLayout(mediaQueryList.matches);

    syncLayout();

    if (typeof mediaQueryList.addEventListener === "function") {
      mediaQueryList.addEventListener("change", syncLayout);
      return () => mediaQueryList.removeEventListener("change", syncLayout);
    }

    mediaQueryList.addListener(syncLayout);
    return () => mediaQueryList.removeListener(syncLayout);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;

    const ranges = [
      {
        range: 3,
        mq: window.matchMedia(
          buildTabletLikeMediaQuery("(min-width: 810px) and (max-width: 1032px) and (min-height: 1000px) and (max-height: 1079px)")
        ),
      },
      {
        range: 4,
        mq: window.matchMedia(
          buildTabletLikeMediaQuery("(min-width: 810px) and (max-width: 1032px) and (min-height: 1080px) and (max-height: 1199px)")
        ),
      },
      {
        range: 5,
        mq: window.matchMedia(
          buildTabletLikeMediaQuery("(min-width: 810px) and (max-width: 1032px) and (min-height: 1200px) and (max-height: 1400px)")
        ),
      },
    ];

    const sync = () => {
      const active = ranges.find(r => r.mq.matches);
      setTabletHeightRange(active ? active.range : null);
    };

    sync();

    const cleanup = ranges.map(({ mq }) => {
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", sync);
        return () => mq.removeEventListener("change", sync);
      }
      mq.addListener(sync);
      return () => mq.removeListener(sync);
    });

    return () => cleanup.forEach(fn => fn());
  }, []);

  useEffect(() => {
    if (isTabletOverviewLayout) return;
    setTabletDetailOpen(false);
    setTabletActionsOpen(false);
  }, [isTabletOverviewLayout]);

  // Reset phone-only overlays when the viewport leaves phone mode so they never
  // linger behind the desktop/tablet cockpit.
  useEffect(() => {
    if (isPhone) return;
    setPhoneActionsOpen(false);
    setPhonePanelExpanded(false);
    setPhonePanelOpen(false);
  }, [isPhone]);

  // Close the cockpit panel sheet whenever the selected subaccount clears.
  useEffect(() => {
    if (!selectedSubId) {
      setPhonePanelExpanded(false);
      setPhonePanelOpen(false);
    }
  }, [selectedSubId]);

  // Lock body scroll while any phone cockpit overlay is open (matches Phase 2–5).
  useBodyScrollLock(
    isPhone && (phoneActionsOpen || phonePanelOpen || menuOpen || deactivatePrompt || enterVersePrompt.open || editMode)
  );

  useEffect(() => {
    if (!tabletActionsOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (overviewTabletActionsRef.current?.contains(target)) return;
      setTabletActionsOpen(false);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [tabletActionsOpen]);

  useEffect(() => {
    const pollingState = pollingRef.current;
    let disposed = false;
    let timerId = null;

    const scheduleNext = (delay) => {
      if (timerId) {
        clearTimeout(timerId);
      }
      timerId = setTimeout(schedule, delay);
      pollingState.timer = timerId;
    };

    const schedule = async () => {
      if (disposed) return;
      await syncPoll();
      if (disposed) return;
      const isVisible = typeof document !== "undefined" ? document.visibilityState === "visible" : true;
      const wait = isVisible ? POLL_INTERVAL_MS : POLL_INTERVAL_IDLE_MS;
      scheduleNext(wait);
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      schedule();
    };

    const initialDelay = typeof document !== "undefined" && document.visibilityState !== "visible"
      ? POLL_INTERVAL_IDLE_MS
      : POLL_INTERVAL_MS;
    scheduleNext(initialDelay);

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      disposed = true;
      const activeTimerId = timerId;
      pollingState.timer = null;
      if (activeTimerId) {
        clearTimeout(activeTimerId);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, [syncPoll]);

  const activeAccounts = useMemo(
    () => [...(cockpit.visible || []), ...(cockpit.overflow || [])],
    [cockpit]
  );

  /**
   * The five orbit positions, each holding exactly what claims it.
   *
   * `displaySlot` is the position and the ONLY thing that puts a card in one.
   * The backend already refuses to hand back an unclaimed card as "visible"
   * (`splitByLayout`), so this is a straight placement — but it is written
   * defensively rather than by array index, because array index is precisely
   * the bug: a card dropped into "Bottom Right" used to render wherever it
   * happened to sort, and any position the user emptied was refilled by the
   * next card in that sort.
   */
  const slotsByPosition = useMemo(() => {
    const byPosition = new Array(5).fill(null);
    for (const row of cockpit.visible || []) {
      const declared = slotPosition(row?.displaySlot, byPosition.length);
      if (declared === null || byPosition[declared]) continue;
      byPosition[declared] = row;
    }
    return byPosition;
  }, [cockpit.visible]);

  const totalUnreadCount = useMemo(() => {
    const slotTotal = activeAccounts.reduce((sum, s) => sum + (extractBadgeTotal(s) || 0), 0);
    return slotTotal + mainUnreadCount;
  }, [activeAccounts, mainUnreadCount]);

  /**
   * How many Verses the "+N" button is hiding.
   *
   * Counted against what is ACTUALLY on the orbit, not against `cockpit.visible`.
   * Now that a position can be deliberately empty, the two differ: leave two
   * slots empty and three cards are on screen, so the button is hiding N-3, and
   * a count taken from the visible bucket would quietly under-report by two.
   */
  const overflowCount = useMemo(() => {
    const onOrbit = new Set(slotsByPosition.filter(Boolean).map((row) => String(row.id)));
    return activeAccounts.filter((row) => !onOrbit.has(String(row.id))).length;
  }, [activeAccounts, slotsByPosition]);

  /** The payload for one cockpit row, or null. Keyed on verseId throughout. */
  const payloadFor = useCallback((row) => {
    const verseId = normalizeVerseId(row?.verseId);
    return verseId ? (membershipPayloads[String(verseId)] || null) : null;
  }, [membershipPayloads]);

  /**
   * The Verses that may be assigned to a slot.
   *
   * SYNTHETIC ROWS ARE EXCLUDED. A Verse you joined that never minted you a
   * subaccount carries a negative id derived from its verse id, and
   * `display_slot` is a column on `verse_sub_accounts` — there is no row to
   * write it on. Offering one in this list produced a save that matched nothing,
   * silently: the position came back empty and the user's choice vanished. It
   * still reaches the panel through the "All subaccounts" browser.
   */
  const slotEditOptions = useMemo(() => (
    activeAccounts
      .filter((row) => Number.isFinite(Number(row?.id)) && Number(row.id) > 0)
      .map((row) => {
        const payload = payloadFor(row);
        const name = verseNameOf(row, payload);
        const handle = payload?.viewer?.subaccount?.username
          || profileUsername(row?.profileData || {}, row)
          || "";
        return {
          ...row,
          sortName: name.toLowerCase(),
          isOwner: payload?.viewer?.role === "owner",
          optionLabel: `${name}${payload?.viewer?.role === "owner" ? " · Owner" : ""}${handle ? ` · @${handle}` : ""}`,
        };
      })
      .sort((a, b) => (a.isOwner === b.isOwner
        ? a.sortName.localeCompare(b.sortName)
        : (a.isOwner ? -1 : 1)))
  ), [activeAccounts, payloadFor]);

  const selectedSubaccount = useMemo(() => (
    [...activeAccounts, ...(cockpit.deactivated || [])].find((row) => String(row.id) === String(selectedSubId)) || null
  ), [activeAccounts, cockpit.deactivated, selectedSubId]);

  // Keyed on Verse id rather than subaccount id so membership-only rows resolve
  // the same native Verse identity as rows with a profile facet.
  const selectedPayload = useMemo(() => {
    const verseId = normalizeVerseId(selectedSubaccount?.verseId);
    return verseId ? (membershipPayloads[String(verseId)] || null) : null;
  }, [membershipPayloads, selectedSubaccount?.verseId]);

  /**
   * The detail panels beneath the membership widget.
   *
   * THE REGISTRY THIS OVERRIDES was keyed on the verse TEMPLATE and said so in
   * its own comment: "user-created verses will use the default panel set". So
   * every self-verse got Feed + Messages + Activity whether or not it had any
   * of them — a Reader archive was offered a Messages panel for messaging it
   * does not have, and a Channel Hub a Feed panel for a feed it does not keep.
   *
   * The Verse now answers instead: `payload.surfaces` is declared per recipe.
   * A Verse with no payload yet keeps the old list unchanged, so this is
   * additive rather than a cutover.
   */
  const selectedPayloadSurfaces = selectedPayload?.surfaces || null;

  const selectedPanels = useMemo(() => {
    if (!selectedSubaccount) return [];
    const verseKey = normalizeVerseKey(selectedSubaccount.verseKey);
    if (verseKey === "aesthetics") return AESTHETIC_PANELS;
    const source = Array.isArray(selectedSubaccount?.panels) ? selectedSubaccount.panels : [];
    const surfaces = selectedPayloadSurfaces;
    const allowed = source.filter((panel) => {
      if (!panel?.panelKey || panel.panelKey === "messages") return false;
      if (!surfaces) return true;
      // Only keys the recipe actually declares an opinion about are gated; an
      // unlisted panel is left alone rather than silently dropped.
      if (panel.panelKey === "feed") return surfaces.feed !== false;
      if (panel.panelKey === "activity") return surfaces.activity !== false;
      return true;
    });
    // The profile panel goes with the subaccount facet: where the recipe says
    // a member has no public face, a "Profile" tab is a tab onto nothing.
    return surfaces && surfaces.profile === false ? allowed : [PROFILE_PANEL, ...allowed];
  }, [selectedPayloadSurfaces, selectedSubaccount]);

  useEffect(() => {
    if (!selectedSubaccount || !selectedPanels.length) {
      setSelectedPanelKey("");
      return;
    }
    if (!selectedPanels.some((panel) => panel.panelKey === selectedPanelKey)) {
      setSelectedPanelKey(pickDefaultPanel(selectedSubaccount));
    }
  }, [selectedPanelKey, selectedPanels, selectedSubaccount]);

  const selectedPanel = selectedPanels.find((panel) => panel.panelKey === selectedPanelKey) || null;
  const orbitPositionOrder = isTabletOverviewLayout ? TABLET_ORBIT_POSITIONS : ORBIT_POSITION_ORDER;
  const orbitConnectorLines = isTabletOverviewLayout
    ? (TABLET_CONNECTOR_MAP[tabletHeightRange] ?? TABLET_ORBIT_CONNECTORS_R4)
    : ORBIT_CONNECTOR_LINES;

  /**
   * The orbit, position by position.
   *
   * NOTHING FLOWS IN. A position with no claimant renders as an empty slot and
   * stays that way — that is the whole of the "no subaccount should rush in to
   * fill the slot" rule, and it is enforced by the ABSENCE of a fill pass here
   * rather than by a flag somewhere. The previous version ended with a loop
   * that walked the unassigned cards into whatever holes were left, which is
   * why emptying a slot never took and why the editor's indexes drifted out of
   * step with the positions it was labelling.
   */
  const slotSummaries = useMemo(() => (
    orbitPositionOrder.map((position, index) => ({
      slot: slotsByPosition[index] || null,
      index,
      position,
    }))
  ), [orbitPositionOrder, slotsByPosition]);

  const fetchPanelData = useCallback(async (subaccount, panelKey) => {
    if (!subaccount || !panelKey || panelKey === "profile") {
      setActivePanelData(null);
      return;
    }

    setLoadingPanelData(true);
    try {
      const verseKey = normalizeVerseKey(subaccount.verseKey);
      const res = await axios.get(`/rora/main/overview/panel-data/${verseKey}/${panelKey}`, {
        params: { subaccountId: subaccount.id },
      });
      setActivePanelData(res.data || null);
    } catch (err) {
      setActivePanelData({
        panelKey,
        dataSourceKey: selectedPanel?.dataSourceKey || "unknown",
        loaded: false,
        capability: "unavailable",
        data: null,
        error: err?.response?.data?.error || "Failed to load panel data",
      });
    } finally {
      setLoadingPanelData(false);
    }
  }, [selectedPanel?.dataSourceKey]);

  const fetchProfile = useCallback(async (subaccountId) => {
    if (!subaccountId) {
      setProfilePayload(null);
      return;
    }

    setLoadingProfile(true);
    try {
      const res = await axios.get(`/rora/main/overview/subaccount/${subaccountId}/profile`);
      setProfilePayload(res.data || null);
    } catch {
      setProfilePayload(null);
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  const fetchContentSlice = useCallback(async (subaccountId, nextContentType, verseKeyHint = "") => {
    if (!subaccountId || !nextContentType) return;
    const verseKey = normalizeVerseKey(verseKeyHint);
    setLoadingContent(true);
    try {
      if (verseKey === "aesthetics" && nextContentType === "posts") {
        const pageSize = 40;
        const maxItems = 240;
        let offset = 0;
        let capability = "unavailable";
        let hasMore = false;
        let items = [];

        while (true) {
          const res = await axios.get(`/rora/main/overview/subaccount/${subaccountId}/content`, {
            params: {
              contentType: nextContentType,
              limit: pageSize,
              offset,
            },
          });
          if (offset === 0) {
            capability = res.data?.capability || "unavailable";
          }
          const pageItems = Array.isArray(res.data?.items) ? res.data.items : [];
          items = [...items, ...pageItems];
          hasMore = !!res.data?.hasMore;

          if (!hasMore || pageItems.length === 0 || items.length >= maxItems) break;
          offset += pageItems.length;
        }

        const payload = {
          items: items.slice(0, maxItems),
          hasMore,
          capability,
          dataSourceKey: dataSourceForContentType(nextContentType),
        };
        setContentSlices((prev) => ({ ...prev, [nextContentType]: payload }));
      } else {
        const res = await axios.get(`/rora/main/overview/subaccount/${subaccountId}/content`, {
          params: {
            contentType: nextContentType,
            limit: 60,
            offset: 0,
          },
        });
        const payload = {
          items: Array.isArray(res.data?.items) ? res.data.items : [],
          hasMore: !!res.data?.hasMore,
          capability: res.data?.capability || "unavailable",
          dataSourceKey: dataSourceForContentType(nextContentType),
        };
        setContentSlices((prev) => ({ ...prev, [nextContentType]: payload }));
      }
    } catch {
      setContentSlices((prev) => ({
        ...prev,
        [nextContentType]: {
          items: [],
          hasMore: false,
          capability: "unavailable",
          dataSourceKey: dataSourceForContentType(nextContentType),
        },
      }));
    } finally {
      setLoadingContent(false);
    }
  }, []);

  const fetchAestheticConnections = useCallback(async (subaccountId, verseKey) => {
    const normalizedVerse = normalizeVerseKey(verseKey);
    if (!subaccountId || normalizedVerse !== "aesthetics") {
      setAestheticConnectionCounts({ followers: null, following: null });
      return;
    }
    try {
      const res = await axios.get(`/verses/users/subacc/${subaccountId}/connections`, {
        params: { verseType: normalizedVerse },
      });
      const followers = Array.isArray(res.data?.followers) ? res.data.followers.length : null;
      const following = Array.isArray(res.data?.following) ? res.data.following.length : null;
      setAestheticConnectionCounts({ followers, following });
    } catch {
      setAestheticConnectionCounts({ followers: null, following: null });
    }
  }, []);

  const loadCommentsForPost = useCallback(async (post) => {
    const postId = Number(post?.id);
    if (!Number.isFinite(postId) || !selectedSubaccount?.verseKey) {
      setPostComments([]);
      return;
    }
    setLoadingComments(true);
    try {
      const res = await axios.get(`/verses/posts/${postId}/comments`, {
        params: {
          verseType: normalizeVerseKey(selectedSubaccount.verseKey),
        },
      });
      setPostComments(Array.isArray(res.data?.comments) ? res.data.comments : []);
    } catch {
      setPostComments([]);
    } finally {
      setLoadingComments(false);
    }
  }, [selectedSubaccount?.verseKey]);

  const loadAestheticCommentsForPost = useCallback(async (postId) => {
    const numericPostId = Number(postId);
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!Number.isFinite(numericPostId) || !verseType) return;

    const idKey = String(numericPostId);
    setAestheticCommentsLoadingByPostId((prev) => ({ ...prev, [idKey]: true }));
    setAestheticCommentsErrorByPostId((prev) => ({ ...prev, [idKey]: "" }));
    try {
      const res = await axios.get(`/verses/posts/${numericPostId}/comments`, {
        params: { verseType },
      });
      const rows = Array.isArray(res.data?.comments) ? res.data.comments : [];
      setAestheticCommentsByPostId((prev) => ({ ...prev, [idKey]: rows }));
    } catch {
      setAestheticCommentsByPostId((prev) => ({ ...prev, [idKey]: [] }));
      setAestheticCommentsErrorByPostId((prev) => ({ ...prev, [idKey]: "Could not load comments." }));
    } finally {
      setAestheticCommentsLoadingByPostId((prev) => ({ ...prev, [idKey]: false }));
    }
  }, [selectedSubaccount?.verseKey]);

  const toggleAestheticCommentsForPost = useCallback(async (post) => {
    const postId = Number(post?.id);
    if (!Number.isFinite(postId)) return;
    const idKey = String(postId);
    const nextOpenState = !aestheticCommentsOpenByPostId[idKey];
    setAestheticCommentsOpenByPostId((prev) => ({ ...prev, [idKey]: nextOpenState }));
    if (!nextOpenState) return;
    if ((aestheticCommentsByPostId[idKey] && !aestheticCommentsErrorByPostId[idKey]) || aestheticCommentsLoadingByPostId[idKey]) return;
    await loadAestheticCommentsForPost(postId);
  }, [
    aestheticCommentsByPostId,
    aestheticCommentsErrorByPostId,
    aestheticCommentsLoadingByPostId,
    aestheticCommentsOpenByPostId,
    loadAestheticCommentsForPost,
  ]);

  const loadAestheticActivity = useCallback(async (nextTab = "forYou") => {
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!selectedSubaccount?.id || verseType !== "aesthetics") {
      setAestheticActivityRows([]);
      return;
    }

    setLoadingAestheticActivity(true);
    try {
      const unreadOnly = nextTab === "unread" ? "1" : "0";
      const res = await axios.get("/verses/activity", {
        params: {
          verseType,
          unreadOnly,
          limit: 60,
        },
      });
      setAestheticActivityRows(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch {
      setAestheticActivityRows([]);
    } finally {
      setLoadingAestheticActivity(false);
    }
  }, [selectedSubaccount?.id, selectedSubaccount?.verseKey]);

  const promptEnterVerse = useCallback((verseRef, verseName = "", deepLink = null) => {
    const row = verseRef && typeof verseRef === "object" && !Array.isArray(verseRef) ? verseRef : null;
    const nextDeepLink = row && verseName && typeof verseName === "object" && !Array.isArray(verseName)
      ? verseName
      : deepLink;
    const key = normalizeVerseKey(row?.verseKey || row?.verseType || verseRef);
    if (!key) return;
    setEnterVersePrompt({
      open: true,
      verseKey: key,
      verseName: String(row?.instanceName || row?.verseName || (!row ? verseName : "") || ""),
      verseId: normalizeVerseId(row?.verseId || row?.verse_id),
      slug: String(row?.slug || "").trim(),
      isPredefined: row?.isPredefined === true || row?.is_predefined === true,
      defaultSurface: String(row?.defaultSurface || row?.default_surface || "").trim(),
      deepLink: nextDeepLink,
    });
  }, []);

  const closeEnterVersePrompt = useCallback(() => {
    setEnterVersePrompt({
      open: false,
      verseKey: "",
      verseName: "",
      verseId: null,
      slug: "",
      isPredefined: true,
      defaultSurface: "",
      deepLink: null,
    });
  }, []);

  const confirmEnterVersePrompt = useCallback(async () => {
    const key = normalizeVerseKey(enterVersePrompt.verseKey);
    const deepLink = enterVersePrompt.deepLink;
    if (!key) {
      closeEnterVersePrompt();
      return;
    }
    closeEnterVersePrompt();
    try {
      await Promise.race([
        emitVerseEnter({
          verseKey: key,
          surface: "overview",
          context: {
            sourcePanel: selectedPanelKey || "activity",
            surfaceHint: deepLink?.surface || "activityPrompt",
            subaccountId: selectedSubaccount?.id || undefined,
          },
        }),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
    } catch {
      // Best effort; never block navigation.
    }

    const targetPath = buildOverviewVerseEntryPath(enterVersePrompt, { tablet: isTabletOverviewLayout });
    if (targetPath) {
      const verseId = normalizeVerseId(enterVersePrompt.verseId);
      navigate(targetPath, verseId ? { state: { verseId } } : undefined);
    }
  }, [closeEnterVersePrompt, enterVersePrompt, isTabletOverviewLayout, navigate, selectedPanelKey, selectedSubaccount?.id]);

  useEffect(() => {
    if (!selectedSubaccount?.id) {
      setProfilePayload(null);
      setContentSlices({
        posts: { items: [], hasMore: false, capability: "unavailable" },
        boards: { items: [], hasMore: false, capability: "unavailable" },
        activity: { items: [], hasMore: false, capability: "unavailable" },
      });
      return;
    }

    const verseKey = normalizeVerseKey(selectedSubaccount.verseKey);
    fetchProfile(selectedSubaccount.id);
    fetchContentSlice(selectedSubaccount.id, contentType, verseKey);

    // Aesthetic profile surface needs both boards + posts loaded together.
    if (verseKey === "aesthetics") {
      if (contentType !== "posts") fetchContentSlice(selectedSubaccount.id, "posts", verseKey);
      if (contentType !== "boards") fetchContentSlice(selectedSubaccount.id, "boards", verseKey);
    }
  }, [contentType, fetchContentSlice, fetchProfile, selectedSubaccount?.id, selectedSubaccount?.verseKey]);

  useEffect(() => {
    if (!selectedSubaccount?.id) {
      setAestheticConnectionCounts({ followers: null, following: null });
      return;
    }
    fetchAestheticConnections(selectedSubaccount.id, selectedSubaccount.verseKey);
  }, [fetchAestheticConnections, selectedSubaccount?.id, selectedSubaccount?.verseKey]);

  useEffect(() => {
    setSelectedPost(null);
    setPostComments([]);
    setCommentsExpanded(false);
    setAestheticFeedTab("posts");
    setAestheticFocusPostId(null);
    setAestheticCommentsByPostId({});
    setAestheticCommentsOpenByPostId({});
    setAestheticCommentsLoadingByPostId({});
    setAestheticCommentsErrorByPostId({});
    setAestheticActivityTab("forYou");
    setAestheticActivityRows([]);
  }, [selectedSubaccount?.id, selectedPanelKey, contentType]);

  useEffect(() => {
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!selectedSubaccount?.id || verseType !== "aesthetics" || selectedPanelKey !== "activity") {
      return;
    }
    const delay = isPhone && phonePanelOpenRef.current ? PHONE_PANEL_LOAD_DELAY_MS : 0;
    const timerId = setTimeout(() => {
      loadAestheticActivity(aestheticActivityTab);
    }, delay);
    return () => clearTimeout(timerId);
  }, [aestheticActivityTab, isPhone, loadAestheticActivity, selectedPanelKey, selectedSubaccount?.id, selectedSubaccount?.verseKey]);

  // Refetch panel data ONLY when the user actually changes subaccount or panel —
  // not on every poll. Previously this effect depended on the `selectedSubaccount`
  // object, whose identity changes on every cockpit poll, causing the panel area
  // to flash a loader every 30s. The poll already updates panel data inline via
  // syncPoll's `activePanelData` payload, so refetching here on a poll was double
  // work and the source of the visible loading "spam".
  useEffect(() => {
    if (!selectedSubaccount?.id || !selectedPanelKey || selectedPanelKey === "profile") {
      setActivePanelData(null);
      return;
    }
    setActivePanelData(null);
    const delay = isPhone && phonePanelOpenRef.current ? PHONE_PANEL_LOAD_DELAY_MS : 0;
    const timerId = setTimeout(() => {
      fetchPanelData(selectedSubaccount, selectedPanelKey);
    }, delay);
    return () => clearTimeout(timerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchPanelData, isPhone, selectedPanelKey, selectedSubaccount?.id, selectedSubaccount?.verseKey]);

  /** Edit ONE position. The other four draft positions are never mutated. */
  const updateSlotDraft = useCallback((slotIndex, subId) => {
    setSlotDraft((prev) => {
      const next = [...prev];
      next[slotIndex] = subId;
      return next;
    });
  }, []);

  /**
   * Save the WHOLE layout, empties included.
   *
   * The map carries only the filled positions. The endpoint writes those
   * assignments first, then clears rows omitted from the complete map, so a
   * position left out is deliberately emptied and stays empty.
   */
  const saveSlotOrder = useCallback(async () => {
    const slotMap = slotDraft
      .map((id, idx) => ({ subaccountId: Number(id), slot: idx }))
      .filter((row) => Number.isInteger(row.subaccountId) && row.subaccountId > 0);
    setSavingSlots(true);
    try {
      await axios.post("/rora/main/cockpit/slots", { slotMap });
      const before = seedSlotDraft(cockpit);
      const changes = slotDraft.flatMap((id, index) => {
        if (String(before[index] || "") === String(id || "")) return [];
        const selected = slotEditOptions.find((row) => String(row.id) === String(id));
        const verseName = selected ? verseNameOf(selected, payloadFor(selected)) : "Empty";
        return [`Slot ${index + 1} changed to ${verseName}`];
      });
      toast.success(changes.length === 1
        ? `${changes[0]}.`
        : changes.length > 1
          ? `${changes.join("; ")}.`
          : "Slot layout saved.");
      setEditMode(false);
      await syncPoll();
    } catch {
      toast.error("Failed to update slots.");
    } finally {
      setSavingSlots(false);
    }
  }, [cockpit, payloadFor, slotDraft, slotEditOptions, syncPoll]);

  const setDefault = useCallback(async () => {
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!verseType) return;
    const verseId = normalizeVerseId(selectedSubaccount?.verseId);
    try {
      await axios.post("/rora/main/verses/subaccounts/default", {
        verseType,
        verseId: verseId || undefined,
      });
      toast.success("Default subaccount updated.");
      await syncPoll();
      if (typeof refreshVersePriorityContext === "function") {
        await refreshVersePriorityContext();
      }
    } catch {
      toast.error("Failed to set default.");
    }
  }, [syncPoll, refreshVersePriorityContext, selectedSubaccount?.verseId, selectedSubaccount?.verseKey]);

  const togglePin = useCallback(async () => {
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!verseType) return;
    const verseId = normalizeVerseId(selectedSubaccount?.verseId);
    try {
      await axios.post("/rora/main/verses/subaccounts/pin", {
        verseType,
        verseId: verseId || undefined,
        pinned: !selectedSubaccount?.isPinned,
      });
      toast.success(selectedSubaccount?.isPinned ? "Unpinned." : "Pinned.");
      await syncPoll();
      if (typeof refreshVersePriorityContext === "function") {
        await refreshVersePriorityContext();
      }
    } catch {
      toast.error("Failed to update pin.");
    }
  }, [syncPoll, refreshVersePriorityContext, selectedSubaccount?.isPinned, selectedSubaccount?.verseId, selectedSubaccount?.verseKey]);

  const deactivateSubaccount = useCallback(async () => {
    if (!selectedSubaccount?.id) return;
    try {
      await axios.post("/rora/main/cockpit/deactivate", {
        subaccountId: selectedSubaccount.id,
        duration: deactivateDuration,
        reason: deactivateReason,
      });
      toast.success("Subaccount deactivated.");
      setDeactivatePrompt(false);
      setDeactivateReason("");
      setDeactivateDuration("7 days");
      await syncPoll();
    } catch {
      toast.error("Failed to deactivate subaccount.");
    }
  }, [deactivateDuration, deactivateReason, syncPoll, selectedSubaccount?.id]);

  const markActivityRead = useCallback(async (activityIds = []) => {
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!verseType || !activityIds.length) return;
    try {
      await axios.post("/verses/activity/read", { verseType, ids: activityIds });
      await fetchPanelData(selectedSubaccount, "activity");
      await syncPoll();
      if (verseType === "aesthetics") {
        await loadAestheticActivity(aestheticActivityTab);
      }
    } catch {
      toast.error("Could not mark activity as read.");
    }
  }, [aestheticActivityTab, fetchPanelData, loadAestheticActivity, selectedSubaccount, syncPoll]);

  const markAllActivityRead = useCallback(async () => {
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!verseType) return;
    try {
      await axios.post("/verses/activity/read-all", { verseType });
      await fetchPanelData(selectedSubaccount, "activity");
      await syncPoll();
      if (verseType === "aesthetics") {
        await loadAestheticActivity(aestheticActivityTab);
      }
    } catch {
      toast.error("Could not mark all activity as read.");
    }
  }, [aestheticActivityTab, fetchPanelData, loadAestheticActivity, selectedSubaccount, syncPoll]);

  const contentSlice = useMemo(() => (
    contentSlices[contentType] || { items: [], hasMore: false, capability: "unavailable" }
  ), [contentSlices, contentType]);

  const selectedMeta = useMemo(
    () => getVerseMeta(selectedSubaccount?.verseKey, metaMap),
    [metaMap, selectedSubaccount?.verseKey]
  );

  const aggregateCounts = useMemo(() => countByState(cockpit), [cockpit]);
  const isAesthetic = normalizeVerseKey(selectedSubaccount?.verseKey) === "aesthetics";
  const showAestheticNativeProfile = isAesthetic && selectedPanelKey === "profile";
  const showProfilePanel = selectedPanelKey === "profile" && !isAesthetic;
  const showAestheticActivity = isAesthetic && selectedPanelKey === "activity";
  const phoneOverviewView = phonePanelOpen && selectedSubaccount ? "panel" : "cockpit";

  const selectedProfileData = normalizeProfileData(profilePayload?.profileData || selectedSubaccount?.profileData || {});
  const selectedSocialCounts = profilePayload?.socialCounts || selectedSubaccount?.socialCounts || {};
  const resolvedFollowersCount = countFromSources(
    [
      aestheticConnectionCounts,
      selectedSocialCounts,
      selectedProfileData,
      selectedSubaccount?.profileData,
      selectedSubaccount?.socialCounts,
    ],
    ["followers", "followersCount", "followers_count"]
  );
  const resolvedFollowingCount = countFromSources(
    [
      aestheticConnectionCounts,
      selectedSocialCounts,
      selectedProfileData,
      selectedSubaccount?.profileData,
      selectedSubaccount?.socialCounts,
    ],
    ["following", "followingCount", "following_count"]
  );
  const profileAvatar = avatarFromProfile(selectedProfileData, selectedMeta, user);
  const profileBanner = bannerFromProfile(
    selectedProfileData,
    selectedMeta,
    user,
    { allowMetaFallback: !isAestheticVerse(selectedSubaccount?.verseKey, selectedSubaccount?.verseName) }
  );
  // The verse's hero artwork (NOT the main user's banner).
  const verseHeroImage = useMemo(() => normalizeImageSource(resolveAssetUrl(
    selectedPayload?.identity?.heroImageUrl ||
    selectedSubaccount?.heroImageUrl ||
    selectedSubaccount?.hero_image_url ||
    selectedSubaccount?.showcase?.heroImageUrl ||
    selectedMeta?.heroImageUrl ||
    selectedMeta?.fallbackConfig?.hero_image ||
    ""
  )), [selectedMeta, selectedPayload?.identity?.heroImageUrl, selectedSubaccount]);
  const selectedDisplayName = profileDisplayName(selectedProfileData, selectedSubaccount, user);
  const selectedUsername = profileUsername(selectedProfileData, selectedSubaccount, user);
  const selectedBackerBadge = useMemo(
    () => resolveBackerBadgeState(profilePayload, selectedSubaccount),
    [profilePayload, selectedSubaccount]
  );
  const selectedBio = normalizeBioText(selectedProfileData?.bio || user?.bio || "");
  const aestheticBoards = Array.isArray(contentSlices?.boards?.items) ? contentSlices.boards.items : [];
  const aestheticPosts = Array.isArray(contentSlices?.posts?.items) ? contentSlices.posts.items : [];
  const aestheticTabLoading = loadingContent && (aestheticFeedTab === "posts" || aestheticFeedTab === "media");
  const focusedAestheticIndex = aestheticFocusPostId == null
    ? -1
    : aestheticPosts.findIndex((item) => String(item?.id) === String(aestheticFocusPostId));
  const focusedAestheticPosts = focusedAestheticIndex >= 0 ? aestheticPosts.slice(focusedAestheticIndex) : [];
  const showAestheticPostFocus = showAestheticNativeProfile && focusedAestheticPosts.length > 0;
  const selectedVerseTitle = selectedSubaccount
    ? verseNameOf(selectedSubaccount, selectedPayload)
    : "Select a subaccount";
  const selectedVerseTitlePresentation = verseTitlePresentation({
    slot: selectedSubaccount,
    payload: selectedPayload,
    meta: selectedMeta,
  });
  const selectedIsDefault = !!selectedSubaccount && (
    selectedSubaccount?.isDefault === true
    || selectedSubaccount?.is_default === true
  );
  const enterPromptMeta = useMemo(
    () => getVerseMeta(enterVersePrompt.verseKey, metaMap),
    [enterVersePrompt.verseKey, metaMap]
  );
  const enterPromptPayload = useMemo(() => {
    const verseId = normalizeVerseId(enterVersePrompt.verseId);
    return verseId ? (membershipPayloads[String(verseId)] || null) : null;
  }, [enterVersePrompt.verseId, membershipPayloads]);
  const enterPromptTitle = verseNameOf(enterVersePrompt, enterPromptPayload);
  const enterPromptTitlePresentation = verseTitlePresentation({
    slot: enterVersePrompt,
    payload: enterPromptPayload,
    meta: enterPromptMeta,
  });
  const mainAccountAvatar = normalizeAvatarSource(
    user?.pfp ||
    user?.profile_picture ||
    user?.profilePicture ||
    user?.avatar ||
    ""
  );
  const assignedSlotCount = slotDraft.filter((id) => String(id || "").trim()).length;
  const selectedBadge = slotBadgeConfig(selectedSubaccount);
  const selectedBadgeCount = Number(extractBadgeTotal(selectedBadge) || 0);
  // Prefer the authoritative DB count from the profile payload; fall back to the
  // number of loaded items only when the count isn't available yet.
  const resolvedPostsCount = countFromSources(
    [selectedSocialCounts, selectedProfileData, selectedSubaccount?.socialCounts],
    ["posts", "postsCount", "posts_count"]
  );
  const selectedPostsCount = resolvedPostsCount != null
    ? resolvedPostsCount
    : isAesthetic
    ? aestheticPosts.length
    : Array.isArray(contentSlices?.posts?.items)
    ? contentSlices.posts.items.length
    : 0;

  // The production poll supplies the same membership payload rendered by the
  // desktop/tablet widget. Keep a read-only compatibility payload for a rolling
  // backend or sparse fixture so the phone sheet still presents the selected
  // subaccount instead of falling back to the retired profile-panel design.
  const fallbackMembershipSummary = membershipSummaryFromRow(selectedSubaccount, selectedMeta);
  const phoneMembershipPayload = selectedPayload || (selectedSubaccount ? {
    available: true,
    verseId: normalizeVerseId(selectedSubaccount?.verseId) || selectedSubaccount.id,
    slug: selectedSubaccount?.slug || "",
    isPredefined: selectedSubaccount?.isPredefined !== false,
    recipeKey: fallbackMembershipSummary.recipeKey,
    recipeLabel: selectedSubaccount?.recipeLabel || selectedMeta?.recipeLabel || "Verse membership",
    identityMetricKeys: [],
    identity: {
      name: selectedVerseTitle,
      tagline: selectedMeta?.description || "",
      accentColor: selectedMeta?.accentColor || "#ffffff",
      heroImageUrl: verseHeroImage || "",
      visibility: selectedSubaccount?.visibility || "public",
      defaultSurface: selectedSubaccount?.defaultSurface || "",
    },
    viewer: {
      role: selectedSubaccount?.role || "member",
      standing: selectedSubaccount?.state === "deactivated" ? "dormant" : "active",
      isDefault: selectedIsDefault,
      isPinned: selectedSubaccount?.isPinned === true,
      subaccount: {
        hasIdentity: true,
        isPublicFace: true,
        avatarUrl: profileAvatar || "",
        displayName: selectedDisplayName,
        username: selectedUsername,
        bio: selectedBio,
      },
    },
    headline: fallbackMembershipSummary.headline,
    facts: fallbackMembershipSummary.facts,
    details: [],
    attention: [],
    controls: [],
    surfaces: { profile: true },
  } : null);

  const toggleEditMode = useCallback(() => {
    setEditMode((prev) => {
      // Re-seeded from the live layout every time the editor opens, so it can
      // never show a stale draft from before the last save.
      if (!prev) setSlotDraft(seedSlotDraft(cockpit));
      return !prev;
    });
  }, [cockpit]);

  useEffect(() => {
    if (!showProfilePanel) return;
    const isSupported = DEFAULT_PROFILE_CONTENT_OPTIONS.some((option) => option.key === contentType);
    if (!isSupported) {
      setContentType("posts");
    }
  }, [contentType, showProfilePanel]);

  const tabletWidgetHeroBackground = normalizeImageSource(resolveAssetUrl(
    selectedMeta?.heroImageUrl ||
    selectedMeta?.fallbackConfig?.hero_image ||
    ""
  ));
  const tabletWidgetBackgroundStyle = tabletWidgetHeroBackground
    ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.24), rgba(0,0,0,.76)), url(${tabletWidgetHeroBackground})` }
    : { background: "linear-gradient(180deg, rgba(255,255,255,.06), rgba(0,0,0,.82))" };

  const overviewSummaryRow = (
    <div className={`main-overview-top-row${isTabletOverviewLayout ? " is-tablet-widget-row" : ""}`} data-tutorial-group="overview-page">
      <div className="main-overview-top-pill">
        <span className="main-overview-stat">
          <Users size={13} />
          <span>Total <strong>{aggregateCounts.total}</strong></span>
        </span>
        <span className="main-overview-stat">
          <UserCheck size={13} />
          <span>Active <strong>{aggregateCounts.active}</strong></span>
        </span>
        <span className="main-overview-stat">
          <UserX size={13} />
          <span>Deactivated <strong>{aggregateCounts.deactivated}</strong></span>
        </span>
        <span className="main-overview-stat">
          <Bell size={13} />
          <span>Unread <strong>{totalUnreadCount}</strong></span>
        </span>
      </div>
      <button type="button" className="main-slot-edit-trigger" onClick={toggleEditMode}>
        <SlidersHorizontal size={13} />
        <span>{editMode ? "Close" : "Edit Slots"}</span>
      </button>
    </div>
  );

  // Selected subaccount/panel surface. Shared by the desktop/tablet cockpit
  // detail and the phone drill-in so both render identical real panel data.
  const _renderCockpitSurface = () => (
    showAestheticNativeProfile ? (
      showAestheticPostFocus ? (
        <AestheticPostFocusSurface
          posts={focusedAestheticPosts}
          avatar={profileAvatar}
          displayName={selectedDisplayName}
          username={selectedUsername}
          commentsByPostId={aestheticCommentsByPostId}
          commentsOpenByPostId={aestheticCommentsOpenByPostId}
          commentsLoadingByPostId={aestheticCommentsLoadingByPostId}
          commentsErrorByPostId={aestheticCommentsErrorByPostId}
          onToggleComments={toggleAestheticCommentsForPost}
          onBack={() => setAestheticFocusPostId(null)}
        />
      ) : (
        <AestheticNativeProfileSurface
          displayName={selectedDisplayName}
          username={selectedUsername}
          bio={selectedBio}
          avatar={profileAvatar}
          banner={profileBanner}
          badgeState={selectedBackerBadge}
          postsCount={selectedPostsCount}
          followersCount={resolvedFollowersCount}
          followingCount={resolvedFollowingCount}
          boards={aestheticBoards}
          posts={aestheticPosts}
          activeTab={aestheticFeedTab}
          onTabChange={switchAestheticFeedTab}
          onCreateBoard={() => promptEnterVerse(selectedSubaccount)}
          onEnterVerse={() => promptEnterVerse(selectedSubaccount, { surface: "boards" })}
          onSelectPost={(item) => {
            const postId = Number(item?.id);
            setSelectedPost(item);
            setCommentsExpanded(false);
            setPostComments([]);
            if (Number.isFinite(postId)) {
              setAestheticFocusPostId(postId);
            } else {
              setAestheticFocusPostId(null);
            }
          }}
          selectedPostId={selectedPost?.id}
          loading={aestheticTabLoading}
        />
      )
    ) : showProfilePanel ? (
      <div className="main-overview-aesthetic-surface">
        {!loadingProfile && !profilePayload && contentSlice.capability === "unavailable" ? (
          <p className="main-muted-copy" style={{ padding: "18px 0" }}>
            Profile browsing is not yet available for this verse. Content will appear here as support expands.
          </p>
        ) : null}
        <div className="main-overview-content-tabs">
          {DEFAULT_PROFILE_CONTENT_OPTIONS.map((option) => (
            <button
              key={`content-${option.key}`}
              type="button"
              className={contentType === option.key ? "is-active" : ""}
              onClick={() => switchProfileContentType(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {selectedPost ? (
          <OverviewPostDetail
            post={selectedPost}
            comments={postComments}
            loadingComments={loadingComments}
            commentsExpanded={commentsExpanded}
            onToggleComments={async () => {
              const nextState = !commentsExpanded;
              setCommentsExpanded(nextState);
              if (nextState && postComments.length === 0) {
                await loadCommentsForPost(selectedPost);
              }
            }}
          />
        ) : null}

        <div
          className={`main-overview-content-scroll${
            loadingContent || contentSlice.capability === "unavailable" || contentSlice.items.length === 0
              ? " is-empty"
              : ""
          }`}
        >
          {loadingContent ? (
            <LoadingState compact className="main-muted-copy main-overview-empty-copy" />
          ) : contentSlice.capability === "unavailable" ? (
            <p className="main-muted-copy main-overview-empty-copy">{contentType} are unavailable for this verse right now.</p>
          ) : contentSlice.items.length === 0 ? (
            <p className="main-muted-copy main-overview-empty-copy">
              {contentType === "posts" ? "No posts yet." : `No ${contentType} yet.`}
            </p>
          ) : (
            contentSlice.items.map((item) => {
              if (contentType === "posts") {
                const cover = postCoverFromItem(item);
                return (
                  <button
                    key={`post-${item.id}`}
                    type="button"
                    className={`main-overview-content-card${String(selectedPost?.id) === String(item.id) ? " is-selected" : ""}`}
                    onClick={() => {
                      setSelectedPost(item);
                      setCommentsExpanded(false);
                      setPostComments([]);
                    }}
                  >
                    {cover ? <img src={cover} alt="post" /> : null}
                    <div>
                      <p>{item?.text || "Post"}</p>
                      <span>{formatShortDate(item?.createdAt || item?.created_at)}</span>
                    </div>
                  </button>
                );
              }

              return (
                <article key={`activity-own-${item.id}`} className={`main-overview-activity-row${item.is_read ? "" : " is-unread"}`}>
                  <p>{activityTitle(item)}</p>
                  <span>{activityBody(item)}</span>
                  <div className="main-overview-activity-row-actions">
                    <time>{formatShortDate(item?.created_at || item?.createdAt)}</time>
                    {!item?.is_read ? (
                      <button
                        type="button"
                        className="main-inline-btn"
                        onClick={() => markActivityRead([item.id])}
                      >
                        Mark read
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="main-inline-btn"
                      onClick={() => promptEnterVerse(selectedSubaccount)}
                    >
                      Enter verse
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    ) : showAestheticActivity ? (
      <AestheticActivitySurface
        rows={aestheticActivityRows}
        loading={loadingAestheticActivity}
        tab={aestheticActivityTab}
        onTabChange={switchAestheticActivityTab}
        onMarkAllRead={markAllActivityRead}
        onMarkRead={(activityId) => markActivityRead([activityId])}
        onEnterVerse={() => promptEnterVerse(selectedSubaccount)}
      />
    ) : (
      <PanelDataSurface
        selectedSubaccount={selectedSubaccount}
        selectedPanel={selectedPanel}
        panelData={activePanelData}
        loadingPanelData={loadingPanelData}
      />
    )
  );

  const closeOverflowBrowser = () => {
    setShowOverflow(false);
    setOverflowSelectedId(null);
    setOverflowSearch("");
  };

  // Selecting an orbit slot always wins: it shows that subaccount in the panel,
  // closing the overflow browser (list or drill-in) no matter what was open.
  const selectSlot = (id) => {
    if (id == null) return;
    setSelectedSubId(id);
    setShowOverflow(false);
    setOverflowSelectedId(null);
  };

  const openOverflowSubaccount = (row) => {
    if (!row) return;
    setSelectedSubId(row.id);
    setOverflowSelectedId(row.id);
  };

  // Searchable, alphabetised directory of every subaccount. The "All
  // subaccounts" browser owns the whole detail panel.
  const subaccountSortKey = (row) => verseNameOf(row, payloadFor(row)).toLowerCase().trim();
  const subaccountSearchText = (row) => {
    const profile = row?.profileData || {};
    return `${verseNameOf(row, payloadFor(row))} ${profileUsername(profile, row)} ${profileDisplayName(profile, row)} ${row?.verseKey || ""}`.toLowerCase();
  };
  const matchesOverflowSearch = (row) => {
    const q = overflowSearch.trim().toLowerCase();
    return !q || subaccountSearchText(row).includes(q);
  };
  /**
   * Yours first, then everything else, each half alphabetical.
   *
   * A list of 39 Verses sorted purely by name buries the six you RUN among the
   * thirty-three you merely belong to, and the ones you run are the ones with
   * something waiting in them. Ownership comes off the membership payload, so a
   * row whose payload has not arrived sorts as a non-owner rather than jumping
   * position when it does.
   */
  const sortOwnerFirst = (rows) => [...rows].sort((a, b) => {
    const aOwner = payloadFor(a)?.viewer?.role === "owner";
    const bOwner = payloadFor(b)?.viewer?.role === "owner";
    if (aOwner !== bOwner) return aOwner ? -1 : 1;
    return subaccountSortKey(a).localeCompare(subaccountSortKey(b));
  });

  const renderOverflowList = ({ isModal = false } = {}) => {
    const allActive = sortOwnerFirst([...(cockpit.visible || []), ...(cockpit.overflow || [])]).filter(matchesOverflowSearch);
    const ownedRows = allActive.filter((row) => payloadFor(row)?.viewer?.role === "owner");
    const joinedRows = allActive.filter((row) => payloadFor(row)?.viewer?.role !== "owner");
    const deactivatedRows = sortOwnerFirst(cockpit.deactivated || []).filter(matchesOverflowSearch);
    const hasResults = allActive.length > 0 || deactivatedRows.length > 0;

    const renderRow = (row) => {
      const rowPayload = payloadFor(row);
      return (
        // A DIV, not a button. The row used to be a button wrapping the card's
        // own button — nested interactive elements, which fire both handlers on
        // one click and are invalid markup besides. The card is the control; the
        // row is just its label and its frame.
        <div
          key={`overflow-${row.id}`}
          className={`main-overflow-row${String(selectedSubId) === String(row.id) ? " is-selected" : ""}`}
          data-verse-id={row?.verseId || ""}
          data-role-key={rowPayload?.viewer?.role || ""}
        >
          {/* Meta ABOVE its card. Rendered below, it read as a heading for the
              NEXT row — "Room Network · Owner" sitting between two cards
              describes the one above it to nobody. */}
          {rowPayload ? (
            <span className="main-overflow-row-meta">
              <span className="main-overflow-row-recipe">{rowPayload.recipeLabel}</span>
              {rowPayload.viewer?.role === "owner" ? <span className="main-overflow-row-owner">Owner</span> : null}
              {rowPayload.viewer?.muted ? <span className="main-overflow-row-muted">Muted</span> : null}
            </span>
          ) : null}
          {/* The same card the orbit uses, so a Verse looks like itself
              wherever it appears and the list is scannable by picture. */}
          <VerseOrbitCard
            slot={row}
            payload={rowPayload}
            user={user}
            inheritedAvatar={mainAccountAvatar}
            selected={String(selectedSubId) === String(row.id)}
            onClick={() => openOverflowSubaccount(row)}
          />
        </div>
      );
    };
    return (
    <>
      <div className="main-cockpit-detail-head">
        <div className="main-cockpit-head-copy">
          <div className="main-cockpit-head-title-row">
            <h3>All subaccounts</h3>
          </div>
        </div>
        <div className="main-cockpit-detail-head-actions">
          <button
            type="button"
            className="main-icon-btn"
            onClick={() => {
              closeOverflowBrowser();
              if (isModal) setTabletDetailOpen(false);
            }}
            aria-label="Close subaccount list"
          >
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="main-overflow-search">
        <Search size={15} />
        <input
          type="text"
          value={overflowSearch}
          onChange={(e) => setOverflowSearch(e.target.value)}
          placeholder="Search subaccounts"
          aria-label="Search subaccounts"
        />
        {overflowSearch ? (
          <button type="button" className="main-overflow-search-clear" onClick={() => setOverflowSearch("")} aria-label="Clear search">
            <X size={13} />
          </button>
        ) : null}
      </div>
      <div className="main-overflow-fullpanel">
        {!hasResults ? (
          <p className="main-muted-copy main-overflow-empty">No subaccounts match "{overflowSearch}".</p>
        ) : null}
        {/* YOURS FIRST. The list runs to 39 rows on a live account and the
            handful you actually run are the ones with something waiting in
            them; alphabetical order scattered those through the other
            thirty-three. Two labelled groups rather than one silent sort, so
            the ordering is visible instead of merely true. */}
        {ownedRows.length > 0 ? (
          <>
            <p className="main-overflow-subtitle">Verses you run</p>
            <div className="main-overflow-rows">{ownedRows.map(renderRow)}</div>
          </>
        ) : null}
        {joinedRows.length > 0 ? (
          <>
            {ownedRows.length > 0 ? <p className="main-overflow-subtitle">Verses you're in</p> : null}
            <div className="main-overflow-rows">{joinedRows.map(renderRow)}</div>
          </>
        ) : null}
        {deactivatedRows.length > 0 ? (
          <>
            <p className="main-overflow-subtitle">Deactivated</p>
            {deactivatedRows.map((row) => {
              const rowPayload = payloadFor(row);
              const rowTitlePresentation = verseTitlePresentation({
                slot: row,
                payload: rowPayload,
                meta: getVerseMeta(row?.verseKey, metaMap),
              });
              return (
                <button key={`deact-${row.id}`} type="button" className="is-deactivated" onClick={() => openOverflowSubaccount(row)}>
                  <span className={rowTitlePresentation.className} style={rowTitlePresentation.style}>
                    {verseNameOf(row, rowPayload)}
                  </span>{" "}
                  ({row?.deactivationMeta?.duration || "indefinite"})
                </button>
              );
            })}
          </>
        ) : null}
      </div>
    </>
    );
  };

  /**
   * Run one membership control.
   *
   * Every arm maps to an endpoint that already existed, except `mute` which
   * this pass added. The list is exhaustive on purpose: an unrecognised key
   * falls through to a visible complaint rather than a button that quietly does
   * nothing, which is the failure mode the Command Panel work spent a phase
   * removing.
   *
   * The invite arm mints a bounded, revocable token through the existing
   * owner-gated endpoint. It deliberately keeps the people-picker in Main;
   * protected Verse changes still live behind the Verse's own controls.
   */
  const runMembershipControl = useCallback(async (control, payload) => {
    const key = String(control?.key || "");
    const verseId = normalizeVerseId(payload?.verseId);
    if (!key || !verseId) return;

    if (key === "enter") {
      setEnterVersePrompt({
        open: true,
        verseKey: normalizeVerseKey(selectedSubaccount?.verseKey),
        verseName: payload?.identity?.name || "",
        verseId,
        slug: payload?.slug || "",
        isPredefined: payload?.isPredefined === true,
        defaultSurface: payload?.identity?.defaultSurface || "",
        deepLink: null,
      });
      return;
    }

    setBusyControl(key);
    try {
      let successMessage = "";
      let refreshPriority = false;
      switch (key) {
        case "mute":
        case "unmute":
          await axios.post("/rora/main/overview/verse-mute", { verseId, muted: key === "mute" });
          successMessage = key === "mute"
            ? "Verse muted. Its Overview unread badges and new Verse notifications are paused."
            : "Verse unmuted. New Verse notifications are active again.";
          break;
        case "set-default":
          await axios.post("/rora/main/verses/subaccounts/default", {
            verseType: normalizeVerseKey(selectedSubaccount?.verseKey),
            verseId,
          });
          refreshPriority = true;
          successMessage = "Default subaccount updated.";
          break;
        case "pin":
        case "unpin":
          await axios.post("/rora/main/verses/subaccounts/pin", {
            verseType: normalizeVerseKey(selectedSubaccount?.verseKey),
            verseId,
            pinned: key === "pin",
          });
          refreshPriority = true;
          successMessage = key === "pin"
            ? "Pinned in Overview and Quick Access."
            : "Unpinned from Overview and Quick Access.";
          break;
        case "deactivate":
          // Reuses the existing prompt so the reason/duration the backend
          // records is still collected, rather than writing a blank one.
          setBusyControl("");
          setDeactivatePrompt(true);
          return;
        case "reactivate":
          await axios.post("/rora/main/cockpit/reactivate", { subaccountId: selectedSubaccount?.id });
          successMessage = "Subaccount reactivated.";
          break;
        case "leave": {
          const name = payload?.identity?.name || "this Verse";
          if (!window.confirm(`Leave ${name}? You'll lose access until you're invited back.`)) {
            setBusyControl("");
            return;
          }
          await axios.post("/rora/main/verses/leave", { verseId });
          refreshPriority = true;
          successMessage = `You left ${name}.`;
          break;
        }
        case "share":
          // Any member of a public Verse, not just the owner. The endpoint is
          // idempotent, so re-sharing returns the link already in the world
          // rather than replacing it.
          {
            const response = await axios.post(`/verses/${verseId}/referrals`);
            const target = buildOverviewVerseReferralTarget({
              verseId,
              payload,
              referral: response?.data,
            });
            if (!target) {
              toast.error("The share link came back empty.");
              return;
            }
            setInviteShareTarget(target);
          }
          return;
        case "invite":
          // Overview is a Main surface, so keep this share flow in Main. The
          // existing server endpoint remains the authority gate and continues
          // to mint the same revocable seven-day token used by internal owner
          // commands; no Verse/Main data boundary is changed here.
          {
            const response = await axios.post(`/verses/${verseId}/invites`, {
              expires_in_days: 7,
            });
            const target = buildOverviewVerseInviteTarget({
              verseId,
              payload,
              invite: response?.data,
            });
            if (!target) {
              toast.error("The invite was created but came back without a link.");
              return;
            }
            setInviteShareTarget(target);
          }
          return;
        default:
          toast.error("That control isn't available yet.");
          setBusyControl("");
          return;
      }
      await syncPoll();
      if (refreshPriority && typeof refreshVersePriorityContext === "function") {
        await refreshVersePriorityContext();
      }
      if (successMessage) toast.success(successMessage);
    } catch (err) {
      toast.error(err?.response?.data?.error || "That didn't go through.");
    } finally {
      setBusyControl("");
    }
  }, [refreshVersePriorityContext, selectedSubaccount?.id, selectedSubaccount?.verseKey, syncPoll]);

  // Minting the link is what "Invite someone to a Verse" watches for; once the
  // sheet closes, the first-steps list ticks (and celebrates) straight away.
  const closeInviteShare = useCallback(() => {
    setInviteShareTarget(null);
    announceFirstStepProgress();
  }, []);

  // "Invite people" from the first-steps list arrives as route state. Once the
  // Verse on screen has answered, open its invite sheet (or its share sheet:
  // a member of a public Verse shares a link instead) — and when it offers
  // neither, ask for the pointer that shows where to look. The token is
  // stripped so a reload or a Back into this entry does not repeat it.
  const openVerseInviteToken = location.state?.openVerseInvite;
  useEffect(() => {
    if (!openVerseInviteToken) return undefined;
    const act = () => {
      const controls = Array.isArray(selectedPayload?.controls) ? selectedPayload.controls : [];
      const control = controls.find((entry) => entry.key === "invite") || controls.find((entry) => entry.key === "share");
      if (control) void runMembershipControl(control, selectedPayload);
      else requestFirstStepHint("invite");
      const { openVerseInvite: _consumed, ...rest } = location.state || {};
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: Object.keys(rest).length ? rest : null,
      });
    };
    if (selectedPayload) {
      act();
      return undefined;
    }
    // No Verse has answered (none joined yet, or a slow connection): do not
    // leave the person on a page that ignored them.
    const patience = window.setTimeout(act, 4000);
    return () => window.clearTimeout(patience);
    // Only a new token, or the Verse answering, should act.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openVerseInviteToken, Boolean(selectedPayload)]);

  /** An attention row only ever navigates — see the rule in the widget. */
  const openAttention = useCallback((row) => {
    const slug = selectedPayload?.slug;
    if (!slug) return;
    navigate(`/verse/${encodeURIComponent(slug)}`);
    toast(`Opening ${selectedPayload?.identity?.name || "the Verse"} — ${row?.label || "review"} is in the Command Panel.`);
  }, [navigate, selectedPayload]);

  /**
   * The subaccount numbers the payload cannot batch.
   *
   * `posts` is a DB COUNT from the subaccount profile read and is therefore the
   * authority for it; the poll's own post fold is per-VERSE, not per-subaccount,
   * and folding a founder Verse's 2,916 rows per member would be a poor trade
   * for one number on one selected card.
   */
  const selectedIdentityExtras = useMemo(() => {
    const counts = profilePayload?.socialCounts || {};
    // `value == null` first, AGAIN: `Number(null)` is 0 and `Number.isFinite(0)`
    // is true, so a Verse with no follow system would report "0 Followers"
    // rather than saying nothing. Same trap as `slotPosition` above.
    const num = (value) => (value != null && Number.isFinite(Number(value)) ? Number(value) : null);
    return {
      bio: normalizeBioText(profilePayload?.profileData?.bio || selectedProfileData?.bio || ""),
      posts: num(counts.posts),
      followers: num(counts.followers),
      following: num(counts.following),
      boards: Array.isArray(contentSlices?.boards?.items) && contentSlices.boards.items.length
        ? contentSlices.boards.items.length
        : null,
    };
  }, [contentSlices?.boards?.items, profilePayload, selectedProfileData?.bio]);

  /**
   * The four numbers under the hero on the tablet widget.
   *
   * These used to be Followers / Following / Posts / Panels for every Verse.
   * Three of those four are claims most Verses cannot make: a Reader archive
   * has no follower graph, a Showcase Wall has no posts, and a Collection Atlas
   * has neither. The counts were read off the selected SUBACCOUNT, so a Verse
   * with no such concept still printed a number for it.
   *
   * The recipe now answers instead. `verseFactRows` projects the same
   * `headline` + `facts` contract the membership widget and the orbit cards
   * read — Members and the recipe's own word for its content first (Works,
   * Entries, Channels, Drops), then whatever else that recipe declares
   * (Series, Topics, Sections, Rooms). Subaccount social counts appear ONLY
   * for recipes that declare them in `identityMetricKeys`; the four founder
   * Verses do, a Reader does not.
   *
   * Nothing is padded to reach four. A missing count is left out rather than
   * printed as a zero the Verse never measured.
   */
  const tabletWidgetMetrics = useMemo(() => {
    const rows = [];
    const seen = new Set();
    const push = (key, label, value) => {
      if (!key || seen.has(key)) return;
      // `value == null` first: `Number(null)` is 0, so a bare finite check
      // would turn "never measured" into a confident zero.
      if (value == null || !Number.isFinite(Number(value))) return;
      seen.add(key);
      rows.push({ key, label, value: Number(value) });
    };

    // The live payload when the poll has answered; the read-only compatibility
    // summary while it has not, so a rolling backend still says something true
    // rather than reverting to the retired follower/post claims.
    const payload = selectedPayload
      || (selectedSubaccount ? membershipSummaryFromRow(selectedSubaccount, selectedMeta) : null);
    for (const fact of verseFactRows(payload)) push(fact.key, fact.label, fact.value);

    // The recipe's declared identity metrics, in the order the widget shows
    // them, and never one it did not declare.
    const declared = new Set(Array.isArray(payload?.identityMetricKeys) ? payload.identityMetricKeys : []);
    if (declared.has("posts")) push("posts", "Posts", selectedIdentityExtras.posts ?? selectedPostsCount);
    if (declared.has("boards")) {
      push("boards", "Boards", selectedIdentityExtras.boards ?? (isAesthetic ? aestheticBoards.length : null));
    }
    if (declared.has("followers")) push("followers", "Followers", selectedIdentityExtras.followers);
    if (declared.has("following")) push("following", "Following", selectedIdentityExtras.following);

    // Local truths, only ever as the tail of a short row: these are facts about
    // YOUR view of the Verse rather than about the Verse itself.
    if (rows.length < 4 && selectedBadgeCount > 0) push("unread", "Unread", selectedBadgeCount);
    if (rows.length < 4 && selectedPanels.length > 0) push("panels", "Panels", selectedPanels.length);

    return rows.slice(0, 4);
  }, [
    aestheticBoards.length,
    isAesthetic,
    selectedBadgeCount,
    selectedIdentityExtras,
    selectedMeta,
    selectedPanels.length,
    selectedPayload,
    selectedPostsCount,
    selectedSubaccount,
  ]);

  /**
   * The right-hand panel. ONE widget, edge to edge.
   *
   * WHAT WENT. The panel used to stack the membership widget on top of the old
   * subaccount viewer — a second header carrying the same Verse name in a
   * different font, a banner, a bio, and a Profile/Feed/Activity strip that
   * re-rendered each Verse's NATIVE surfaces inside a 380px column. It answered
   * the same question twice, worse the second time, and the second answer was a
   * reproduction of something that already exists properly one click away.
   *
   * The subaccount is data on the one widget now. The `...` menu went with it:
   * Set Default / Pin / Deactivate are all in `controls`, so the menu was a
   * second, unlabelled route to three buttons already on screen.
   */
  const renderCockpitDetail = ({ isModal = false } = {}) => {
    // Full-panel list mode: the overflow browser owns the whole panel.
    if (showOverflow && overflowSelectedId == null) {
      return renderOverflowList({ isModal });
    }
    const inOverflowDetail = showOverflow && overflowSelectedId != null;

    if (!selectedPayload) {
      return (
        <div className="main-cockpit-detail-solo">
          {selectedSubaccount ? (
            <VerseMembershipWidget
              payload={null}
              loading
              onBack={inOverflowDetail ? () => setOverflowSelectedId(null) : null}
            />
          ) : (
            <OverviewEmpty text="Select a Verse to see your membership." />
          )}
        </div>
      );
    }

    return (
      <div className="main-cockpit-detail-solo">
        {isModal ? (
          <button
            type="button"
            className="main-icon-btn main-cockpit-detail-close"
            onClick={() => {
              setTabletDetailOpen(false);
              setShowOverflow(false);
              setOverflowSelectedId(null);
            }}
            aria-label="Close overview details"
          >
            <X size={16} />
          </button>
        ) : null}
        <VerseMembershipWidget
          payload={selectedPayload}
          identityExtras={selectedIdentityExtras}
          busyControl={busyControl}
          onControl={runMembershipControl}
          onOpenAttention={openAttention}
          onBack={inOverflowDetail ? () => setOverflowSelectedId(null) : null}
        />
      </div>
    );
  };

  // Shared control overlays. Identical markup/handlers across desktop, tablet,
  // and the phone cockpit so pin/default/deactivate/slot-edit/enter all run the
  // existing flows regardless of viewport.
  const renderEditOverlay = () => (
    editMode ? (
      <div className="main-slot-edit-overlay" onClick={(e) => { if (e.target === e.currentTarget) setEditMode(false); }}>
        <div className="main-slot-edit-panel">
          <div className="main-slot-edit-header">
            <div>
              <p className="main-slot-edit-kicker">Layout Editor</p>
              <h4>Rearrange Visible Slots</h4>
            </div>
            <button type="button" className="main-icon-btn" onClick={() => setEditMode(false)} aria-label="Close">
              <X size={16} />
            </button>
          </div>
          <p className="main-slot-edit-desc">
            Each row is one orbit position. Changing a row changes only that position —
            a row left on <strong>Empty</strong> stays empty.
          </p>
          <p className="main-slot-edit-summary">{assignedSlotCount}/5 slots filled</p>
          <div className="main-cockpit-slot-edit-grid">
            {[0, 1, 2, 3, 4].map((slotIdx) => {
              const chosen = slotEditOptions.find((row) => String(row.id) === String(slotDraft[slotIdx]));
              return (
                <div key={`edit-${slotIdx}`} className="main-slot-edit-field" data-filled={chosen ? "true" : "false"}>
                  <label htmlFor={`slot-edit-${slotIdx}`}>
                    <span className="main-slot-edit-position">{SLOT_POSITION_LABELS[slotIdx] || "Orbit"}</span>
                    <small>Slot {slotIdx + 1}</small>
                  </label>
                  <select
                    id={`slot-edit-${slotIdx}`}
                    className="main-slot-edit-select"
                    value={slotDraft[slotIdx] || ""}
                    onChange={(e) => updateSlotDraft(slotIdx, e.target.value)}
                  >
                    <option value="">Empty</option>
                    {slotEditOptions.map((row) => {
                      const assignedElsewhere = slotDraft.some((id, index) => (
                        index !== slotIdx && String(id) === String(row.id)
                      ));
                      return (
                        <option
                          key={`opt-${slotIdx}-${row.id}`}
                          value={row.id}
                          disabled={assignedElsewhere}
                        >
                          {row.optionLabel}{assignedElsewhere ? " · Already assigned" : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
              );
            })}
          </div>
          <div className="main-slot-edit-actions">
            <button type="button" className="main-slot-edit-cancel" onClick={() => setEditMode(false)}>Cancel</button>
            <button type="button" className="main-slot-edit-save" onClick={saveSlotOrder} disabled={savingSlots}>
              {savingSlots ? "Saving..." : "Save Layout"}
            </button>
          </div>
        </div>
      </div>
    ) : null
  );

  const renderDeactivatePrompt = () => (
    deactivatePrompt && selectedSubaccount ? (
      <div className="main-modal-overlay">
        <div className="main-modal-card">
          <h4>
            Deactivate{" "}
            <span className={selectedVerseTitlePresentation.className} style={selectedVerseTitlePresentation.style}>
              {selectedVerseTitle}
            </span>{" "}
            subaccount?
          </h4>
          <label>
            Duration
            <select value={deactivateDuration} onChange={(e) => setDeactivateDuration(e.target.value)}>
              <option>24 hours</option>
              <option>7 days</option>
              <option>30 days</option>
              <option>Until manually reactivated</option>
            </select>
          </label>
          <label>
            Reason
            <textarea
              rows={3}
              value={deactivateReason}
              onChange={(e) => setDeactivateReason(e.target.value)}
              placeholder="Optional reason..."
            />
          </label>
          <div className="main-modal-actions">
            <button type="button" onClick={() => setDeactivatePrompt(false)}>Cancel</button>
            <button type="button" className="danger" onClick={deactivateSubaccount}>Deactivate</button>
          </div>
        </div>
      </div>
    ) : null
  );

  const renderEnterVersePrompt = () => (
    enterVersePrompt.open ? (
      <div className="main-enter-verse-overlay" onClick={(e) => { if (e.target === e.currentTarget) closeEnterVersePrompt(); }}>
        <div className="main-enter-verse-card">
          <button
            type="button"
            className="main-enter-verse-close"
            onClick={closeEnterVersePrompt}
            aria-label="Close enter verse prompt"
          >
            <X size={16} />
          </button>
          <h4 className="main-enter-verse-question">
            <span>Do you want to enter</span>
            <span
              className={`main-enter-verse-title ${enterPromptTitlePresentation.className}`}
              style={enterPromptTitlePresentation.style}
            >
              {enterPromptTitle}?
            </span>
          </h4>
          <p className="main-enter-verse-note">You can return to Overview anytime.</p>
          <div className="main-enter-verse-actions">
            <button type="button" className="main-enter-verse-cancel" onClick={closeEnterVersePrompt}>Cancel</button>
            <button type="button" className="main-enter-verse-enter" onClick={confirmEnterVersePrompt}>Enter</button>
          </div>
        </div>
      </div>
    ) : null
  );

  // Phone cockpit: a one-column control surface built on the same cockpit
  // state/actions/data as desktop+tablet. No second shell, no new endpoints.
  const renderPhoneOverview = () => {
    if (loading) {
      return (
        <section className="main-section main-overview-section is-phone-overview" data-phone-overview-view="cockpit">
          <div className="main-overview-mobile is-state">
            <div className="main-overview-mobile-state">
              <LoadingState label="loading cockpit" />
            </div>
          </div>
        </section>
      );
    }

    if (error) {
      return (
        <section className="main-section main-overview-section is-phone-overview" data-phone-overview-view="cockpit">
          <div className="main-overview-mobile is-state">
            <div className="main-empty-state is-error main-overview-mobile-state">
              <p>{error}</p>
              <button type="button" onClick={loadCockpit}>Retry</button>
            </div>
          </div>
        </section>
      );
    }

    // Dedup by id — guards against backend duplicates (e.g. the same
    // subaccount appearing in both visible and overflow buckets) so the rail
    // shows each subaccount exactly once.
    const phoneActiveRowsRaw = (() => {
      const seen = new Set();
      const out = [];
      for (const row of activeAccounts) {
        const key = String(row?.id ?? "");
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push(row);
      }
      return out;
    })();
    const phoneDeactivatedRows = cockpit.deactivated || [];
    const hasAnySubaccount = phoneActiveRowsRaw.length > 0 || phoneDeactivatedRows.length > 0;

    const isRowDefault = (row) => !!row && (row.isDefault === true || row.is_default === true);
    const rowMetaFor = (row) => getVerseMeta(row?.verseKey, metaMap);
    const rowTitleFor = (row) => verseNameOf(row, payloadFor(row));
    const rowTitlePresentationFor = (row) => verseTitlePresentation({
      slot: row,
      payload: payloadFor(row),
      meta: rowMetaFor(row),
    });
    const favouriteKeySet = new Set(selectionPriority.favouriteVerses.map(normalizeVerseKey).filter(Boolean));
    const favouriteIdSet = new Set(selectionPriority.favouriteVerseIds.map(normalizeVerseId).filter(Boolean));
    const favouriteJoinedRows = (Array.isArray(versePriorityContext?.joinedVerses)
      ? versePriorityContext.joinedVerses
      : []).filter((row) => row?.isFavourite === true || row?.isFavorite === true);
    const rowIsFavourite = (row) => {
      if (row?.isFavourite === true || row?.isFavorite === true || row?.is_favourite === true) return true;
      const verseId = normalizeVerseId(row?.verseId ?? row?.verse_id);
      const isInstance = verseId && row?.isPredefined !== true && row?.is_predefined !== true;
      if (isInstance) {
        return favouriteIdSet.has(verseId) || favouriteJoinedRows.some((candidate) => (
          normalizeVerseId(candidate?.verseId ?? candidate?.verse_id) === verseId
        ));
      }
      const verseKey = normalizeVerseKey(row?.verseKey);
      return favouriteKeySet.has(verseKey) || favouriteJoinedRows.some((candidate) => (
        normalizeVerseKey(candidate?.verseType ?? candidate?.verseKey ?? candidate?.verse_key) === verseKey
      ));
    };
    const rowIsLiked = (row) => (
      row?.viewerLiked === true
      || row?.isLiked === true
      || row?.is_liked === true
      || overviewLikedVerses.has(overviewVerseStateIdentity(row))
    );
    const rowVerseBannerFor = (row) => {
      const rowPayload = payloadFor(row) || {};
      const payloadIdentity = rowPayload.identity || {};
      const payloadShowcase = rowPayload.showcase && typeof rowPayload.showcase === "object"
        ? rowPayload.showcase
        : {};
      const rowShowcase = row?.showcase && typeof row.showcase === "object"
        ? row.showcase
        : {};
      const meta = rowMetaFor(row);
      const showcase = {
        ...payloadShowcase,
        ...rowShowcase,
        browseAnimationUrl:
          payloadIdentity.browseAnimationUrl
          || payloadShowcase.browseAnimationUrl
          || rowShowcase.browseAnimationUrl
          || row?.browseAnimationUrl
          || row?.browse_animation_url
          || row?.searchImageUrl
          || row?.search_image_url
          || "",
      };
      // The SAME chain the Verse search uses (`resolveBrowsePreviewAsset`):
      // search cover, then the hero, then the template's art. This asked only
      // for the search cover, and almost no Verse sets one — so the chips here
      // sat blank while the very same Verses showed a banner in Verse search.
      const searchBanner = resolveBrowseAnimationAsset(meta, showcase)
        || payloadIdentity.heroImageUrl
        || resolveBrowseHeroAsset(meta, {
          showcase,
          hero_type: row?.heroType || row?.hero_type,
          hero_value: row?.heroValue || row?.hero_value,
        });
      return normalizeImageSource(resolveAssetUrl(searchBanner || ""));
    };

    // Sort the rail: default first, then pinned, then anything with an unread
    // signal, then everything else. Within a bucket sort alphabetically so the
    // ordering stays stable.
    const phoneRowSortBucket = (row) => {
      if (isRowDefault(row)) return 0;
      if (row?.isPinned) return 1;
      if ((extractBadgeTotal(row) || 0) > 0 || slotBadgeConfig(row)) return 2;
      return 3;
    };
    const phoneActiveRows = [...phoneActiveRowsRaw].sort((a, b) => {
      const ba = phoneRowSortBucket(a);
      const bb = phoneRowSortBucket(b);
      if (ba !== bb) return ba - bb;
      return rowTitleFor(a).localeCompare(rowTitleFor(b));
    });

    const overviewPhoneSearchTrimmed = overviewPhoneSearch.trim().toLowerCase();
    const searchRank = (row) => {
      const title = rowTitleFor(row).toLowerCase();
      if (!overviewPhoneSearchTrimmed) return 0;
      if (title === overviewPhoneSearchTrimmed) return 0;
      if (title.startsWith(overviewPhoneSearchTrimmed)) return 1;
      if (title.split(/\s+/).some((word) => word.startsWith(overviewPhoneSearchTrimmed))) return 2;
      return title.includes(overviewPhoneSearchTrimmed) ? 3 : Number.POSITIVE_INFINITY;
    };
    const phoneSwitcherRows = overviewPhoneSearchTrimmed
      ? phoneActiveRows
        .map((row) => ({ row, rank: searchRank(row) }))
        .filter((entry) => Number.isFinite(entry.rank))
        .sort((left, right) => left.rank - right.rank || rowTitleFor(left.row).localeCompare(rowTitleFor(right.row)))
        .map((entry) => entry.row)
      : phoneActiveRows;
    phoneRailIdsRef.current = phoneSwitcherRows.map((row) => row.id);

    // Tapping a Verse-origin card only selects its subaccount and updates the
    // compact membership summary. The canonical widget opens via Open panel.
    const selectSlot = (row) => {
      if (!row?.id) return;
      selectPhoneSlot(row.id);
    };

    const openPhonePanel = (row) => {
      if (!row?.id) return;
      setSelectedSubId(row.id);
      setPhonePanelExpanded(false);
      setPhonePanelOpen(true);
    };

    const phoneSubaccountActions = selectedSubaccount ? [
      { key: "open", label: "Open panel", variant: "primary", onClick: () => openPhonePanel(selectedSubaccount) },
      { key: "enter", label: "Enter verse", onClick: () => promptEnterVerse(selectedSubaccount) },
      { key: "default", label: selectedIsDefault ? "Already default" : "Set as default", disabled: selectedIsDefault, onClick: setDefault },
      { key: "pin", label: selectedSubaccount.isPinned ? "Unpin subaccount" : "Pin subaccount", onClick: togglePin },
      { key: "deactivate", label: "Deactivate", variant: "destructive", onClick: () => setDeactivatePrompt(true) },
    ] : [];

    return (
      <section
        className="main-section main-overview-section is-phone-overview"
        data-phone-overview-view={phoneOverviewView}
      >
        <div className="main-overview-mobile" data-tutorial-group="overview-page">
          <div className="main-overview-mobile-stage" data-tutorial-anchor="overview-cards">
            {!hasAnySubaccount ? (
              <div className="main-overview-mobile-empty" data-tutorial-anchor="overview-empty">
                <strong>No active verses yet.</strong>
                <span>Join a verse to populate your cockpit. Your default and pinned verses appear here for one-tap control.</span>
                <button type="button" className="main-overview-mobile-cta" onClick={() => navigate("/main/verses")}>Browse verses</button>
              </div>
            ) : (
              <>
                <div className="main-overview-mobile-summary">
                  <span className="main-overview-mobile-chip">
                    <Users size={12} /><span>Total</span><strong>{aggregateCounts.total}</strong>
                  </span>
                  <span className="main-overview-mobile-chip">
                    <UserCheck size={12} /><span>Active</span><strong>{aggregateCounts.active}</strong>
                  </span>
                  <span className="main-overview-mobile-chip">
                    <UserX size={12} /><span>Off</span><strong>{aggregateCounts.deactivated}</strong>
                  </span>
                  <span className={`main-overview-mobile-chip${totalUnreadCount > 0 ? " is-unread" : ""}`}>
                    <Bell size={12} /><span>Unread</span><strong>{totalUnreadCount}</strong>
                  </span>
                </div>

                <div className="main-overview-mobile-switcher">
                  <div className="main-overview-mobile-switcher-head">
                    <p className="main-overview-mobile-switcher-kicker">Subaccounts</p>
                    <span className="main-overview-mobile-switcher-count">{phoneActiveRows.length}</span>
                  </div>
                  <label className="main-overview-mobile-switcher-search">
                    <Search size={14} aria-hidden="true" />
                    <input
                      type="search"
                      value={overviewPhoneSearch}
                      onChange={(event) => setOverviewPhoneSearch(event.target.value)}
                      placeholder="Search subaccounts by Verse"
                      aria-label="Search subaccounts by Verse of origin"
                    />
                    {overviewPhoneSearch ? (
                      <button
                        type="button"
                        className="main-overview-mobile-switcher-clear"
                        onClick={() => setOverviewPhoneSearch("")}
                        aria-label="Clear search"
                      >
                        <X size={12} />
                      </button>
                    ) : null}
                  </label>
                  <div ref={phoneRailRef} className="main-overview-mobile-slot-rail" role="list" aria-label="Quick subaccount slots">
                    {phoneSwitcherRows.length === 0 ? (
                      <p className="main-overview-mobile-switcher-empty">
                        No subaccounts match "{overviewPhoneSearch}".
                      </p>
                    ) : phoneSwitcherRows.map((row) => {
                      const badge = slotBadgeConfig(row);
                      const selected = String(selectedSubId) === String(row.id);
                      const rowTitle = rowTitleFor(row);
                      const rowTitlePresentation = rowTitlePresentationFor(row);
                      const rowBanner = rowVerseBannerFor(row);
                      const isDefault = isRowDefault(row);
                      const isFavourite = rowIsFavourite(row);
                      const isLiked = rowIsLiked(row);
                      return (
                        <button
                          key={`phone-slot-rail-${row.id}`}
                          type="button"
                          data-sub-id={String(row.id)}
                          className={`main-overview-mobile-slot-chip${selected ? " is-selected" : ""}`}
                          data-tutorial-anchor={selected ? "subaccount-card" : undefined}
                          onClick={() => selectSlot(row)}
                          aria-label={`Select ${rowTitle} subaccount`}
                          style={rowBanner ? {
                            backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.18), rgba(0,0,0,.84)), url(${rowBanner})`,
                          } : undefined}
                        >
                          <span className="main-overview-mobile-slot-chip-flags">
                            {isDefault ? <span className="main-overview-mobile-slot-chip-flag is-default"><CircleUserRound size={10} />Default</span> : null}
                            {row.isPinned ? <span className="main-overview-mobile-slot-chip-flag is-pin"><Pin size={10} />Pinned</span> : null}
                            {isFavourite ? <span className="main-overview-mobile-slot-chip-flag is-favourite"><Star size={10} fill="currentColor" />Favourite</span> : null}
                            {isLiked ? <span className="main-overview-mobile-slot-chip-flag is-liked"><Heart size={10} fill="currentColor" />Liked</span> : null}
                            {badge ? (
                              badge.type === "dot"
                                ? <span className="main-overview-mobile-slot-chip-flag is-signal" aria-label={badge.label}><Bell size={10} />New</span>
                                : <span className="main-overview-mobile-slot-chip-flag is-signal" aria-label={badge.label}><Bell size={10} />{badge.value > 99 ? "99+" : badge.value}</span>
                            ) : null}
                          </span>
                          <span className="main-overview-mobile-slot-chip-copy">
                            <strong className={rowTitlePresentation.className} style={rowTitlePresentation.style}>
                              {rowTitle}
                            </strong>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedSubaccount ? (
                  // Keyed on the selection, so a new subaccount slides in from
                  // the side the rail moved toward.
                  <div key={`phone-preview-${selectedSubaccount.id}`} className={`main-overview-switch is-${phoneSwitchDirection}`}>
                    <VerseMembershipPreview
                      payload={phoneMembershipPayload}
                      onOpenPanel={() => openPhonePanel(selectedSubaccount)}
                      onEnterVerse={() => promptEnterVerse(selectedSubaccount)}
                      onMore={() => setPhoneActionsOpen(true)}
                    />
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>

        <MobileBottomSheet
          open={phonePanelOpen && !!selectedSubaccount}
          className="main-overview-subaccount-sheet"
          title={selectedVerseTitle}
          titleClassName={selectedVerseTitlePresentation.className}
          titleStyle={selectedVerseTitlePresentation.style}
          kicker="Subaccount"
          swipeToClose
          expandable
          expanded={phonePanelExpanded}
          onExpandedChange={setPhonePanelExpanded}
          onClose={closePhonePanel}
          labelledBy="main-overview-mobile-panel-title"
        >
          {selectedSubaccount ? (
            <div className="main-overview-mobile-panel is-membership-widget">
              <VerseMembershipWidget
                payload={phoneMembershipPayload}
                identityExtras={selectedIdentityExtras}
                busyControl={busyControl}
                onControl={runMembershipControl}
                onOpenAttention={openAttention}
              />
            </div>
          ) : null}
        </MobileBottomSheet>

        <MobileActionSheet
          open={phoneActionsOpen && !!selectedSubaccount}
          title={selectedVerseTitle}
          titleClassName={selectedVerseTitlePresentation.className}
          titleStyle={selectedVerseTitlePresentation.style}
          actions={phoneSubaccountActions}
          onClose={() => setPhoneActionsOpen(false)}
        />

        {renderDeactivatePrompt()}
        {renderEnterVersePrompt()}
        <ShareSheetModal
          open={!!inviteShareTarget}
          target={inviteShareTarget}
          onClose={closeInviteShare}
        />
      </section>
    );
  };

  if (isPhone) {
    return renderPhoneOverview();
  }

  if (loading) {
    return (
      <section className="main-section main-overview-section">
        <div className="main-empty-state">
          <LoadingState />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="main-section main-overview-section">
        <div className="main-empty-state is-error">
          <p>{error}</p>
          <button type="button" onClick={loadCockpit}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section
      className={`main-section main-overview-section${isTabletOverviewLayout ? " is-tablet-layout" : ""}`}
    >
      {!isTabletOverviewLayout ? overviewSummaryRow : null}

      <div className="main-cockpit-layout">
        <div className="main-cockpit-orbit" data-tutorial-anchor="overview-cards" data-tutorial-group="overview-page">
          <svg className="main-orbit-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {orbitConnectorLines.map((points, index) => (
              <polyline
                key={`link-${index}`}
                className="main-orbit-link"
                points={points}
              />
            ))}
          </svg>

          <div className="main-account-core-stack">
            <div className="main-account-core">
              {mainAccountAvatar ? (
                <img
                  src={mainAccountAvatar}
                  alt={user?.username || "Main account"}
                  className="main-account-core-avatar"
                />
              ) : (
                <span className="main-account-core-avatar is-fallback">
                  {String(user?.username || user?.name || "U").charAt(0).toUpperCase()}
                </span>
              )}
              {mainUnreadCount > 0 ? (
                <span className="main-core-badge">{mainUnreadCount > 99 ? "99+" : mainUnreadCount}</span>
              ) : null}
            </div>

            {overflowCount > 0 ? (
              <button
                type="button"
                className={`main-overflow-btn${showOverflow ? " is-open" : ""}`}
                onClick={() => { setOverflowSelectedId(null); setOverflowSearch(""); setShowOverflow((v) => !v); }}
                aria-label={`Show all ${activeAccounts.length} Verses`}
                title="All subaccounts"
              >
                <MoreHorizontal size={13} aria-hidden="true" />
                <span>+{overflowCount}</span>
              </button>
            ) : null}
          </div>

          {slotSummaries.map(({ slot, index, position }) => (
            <div
              key={`slot-${index}`}
              className={`main-orbit-slot slot-${position.className}`}
              style={position?.style || undefined}
              data-slot-index={index}
              data-sub-id={slot?.id || ""}
              data-verse-id={slot?.verseId || ""}
            >
              {/* ONE card component for all five positions. The template-keyed
                  renderer registry gave a different card to each verse family,
                  so no two of the five agreed on what a card says — see
                  VerseOrbitCard's own note. It paints itself from the Verse's
                  own payload; the registry's legacy chain ended at the VIEWER'S
                  main-account banner, which is how five Verses came to render
                  one picture. */}
              <VerseOrbitCard
                slot={slot}
                payload={payloadFor(slot)}
                user={user}
                inheritedAvatar={mainAccountAvatar}
                selected={String(selectedSubId) === String(slot?.id)}
                empty={!slot}
                onClick={() => slot && selectSlot(slot.id)}
              />
              {slot ? <SlotBadge badge={slotBadgeConfig(slot)} verseKey={slot.verseKey} /> : null}
            </div>
          ))}

        </div>

        {!isTabletOverviewLayout ? (
          <aside
            className="main-cockpit-detail"
            data-tutorial-group="overview-page"
            data-tutorial-anchor={selectedSubaccount ? "subaccount-card" : "overview-empty"}
          >
            {renderCockpitDetail()}
          </aside>
        ) : (
          <div className="main-overview-tablet-widget-stack" data-tutorial-group="overview-page">
            {overviewSummaryRow}
            <section
              className="main-overview-tablet-widget"
              data-tutorial-anchor={selectedSubaccount ? "subaccount-card" : "overview-empty"}
              data-selected-sub-id={selectedSubaccount?.id || ""}
            >
              {selectedSubaccount ? (
                <div className="main-overview-tablet-widget-body" style={tabletWidgetBackgroundStyle}>
                  <div className="main-overview-tablet-widget-overlay" aria-hidden="true" />
                <div className="main-overview-tablet-widget-header">
                  <div className="main-overview-tablet-widget-copy">
                    <div className="main-cockpit-head-title-row">
                      <h3
                        className={selectedVerseTitlePresentation.className}
                        style={selectedVerseTitlePresentation.style}
                      >
                        {selectedVerseTitle}
                      </h3>
                        {selectedIsDefault ? (
                          <span className="main-overview-default-chip">Default</span>
                        ) : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="main-icon-btn main-overview-tablet-expand"
                      onClick={() => setTabletDetailOpen(true)}
                      aria-label="Expand subaccount details"
                    >
                      <Maximize2 size={16} />
                    </button>
                  </div>

                  <div
                    className="main-overview-tablet-metrics"
                    style={{ "--metric-count": Math.max(tabletWidgetMetrics.length, 1) }}
                  >
                    {tabletWidgetMetrics.map((metric) => (
                      <article key={metric.key} className="main-overview-tablet-metric">
                        <span>{metric.label}</span>
                        <strong>{metric.value}</strong>
                      </article>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="main-overview-tablet-widget-empty">
                  <p>Select a slot to preview its subaccount summary.</p>
                  <span>The full viewer opens from the expand control once a slot is selected.</span>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {isTabletOverviewLayout ? (
        <div
          ref={overviewTabletActionsRef}
          className={`main-overview-tablet-actions-shell${tabletActionsOpen ? " is-open" : ""}`}
        >
          <div className={`main-overview-tablet-actions-panel${tabletActionsOpen ? " is-open" : ""}`} aria-hidden={!tabletActionsOpen}>
            <button
              type="button"
              className="main-overview-tablet-actions-close"
              onClick={() => setTabletActionsOpen(false)}
              aria-label="Close overview actions"
            >
              <ChevronRight size={16} />
            </button>
              <div className="main-overview-tablet-actions-pill" role="menu" aria-label="Overview tablet actions">
                <button
                  type="button"
                  className="main-circle-btn"
                onClick={() => {
                  setComposerOpen(true);
                  setTabletActionsOpen(false);
                }}
                aria-label="Create on Main"
                title="Create on Main"
              >
                <SquarePen size={15} />
              </button>
              <button
                type="button"
                className="main-circle-btn"
                onClick={() => {
                  setVerseSettingsOpen((value) => !value);
                  setTabletActionsOpen(false);
                }}
                aria-label="Verse settings"
                title="Verse settings"
              >
                <Settings2 size={16} />
              </button>
              <button
                type="button"
                className="main-circle-btn"
                onClick={() => {
                  navigate("/settings");
                  setTabletActionsOpen(false);
                }}
                aria-label="Main settings"
                title="Main settings"
                >
                  <Settings size={16} />
                </button>
                <SupportQuickActionButtons onAfterAction={() => setTabletActionsOpen(false)} />
              </div>
            </div>
          <button
            type="button"
            className={`main-overview-tablet-actions-fab${tabletActionsOpen ? " is-hidden" : ""}`}
            onClick={() => setTabletActionsOpen(true)}
            aria-label="Open overview actions"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
      ) : null}

      {isTabletOverviewLayout && tabletDetailOpen ? (
        <div
          className="main-overview-tablet-detail-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setTabletDetailOpen(false);
              setMenuOpen(false);
              setShowOverflow(false);
            }
          }}
        >
          <div className="main-cockpit-detail is-tablet-modal">
            {renderCockpitDetail({ isModal: true })}
          </div>
        </div>
      ) : null}

      {renderEditOverlay()}

      {renderDeactivatePrompt()}

      {renderEnterVersePrompt()}

      <ShareSheetModal
        open={!!inviteShareTarget}
        target={inviteShareTarget}
        onClose={closeInviteShare}
      />
    </section>
  );
}
