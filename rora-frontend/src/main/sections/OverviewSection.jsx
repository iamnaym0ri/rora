import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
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
  Loader2,
  MessageCircle,
  MessagesSquare,
  MoreHorizontal,
  Palette,
  Sparkles,
  Star,
  Tv,
} from "lucide-react";
import toast from "react-hot-toast";
import axios from "../../axios.jsx";
import {
  POLL_INTERVAL_IDLE_MS,
  POLL_INTERVAL_MS,
  extractBadgeTotal,
  getBadgeSignal,
  getPanelCapability,
  isPanelLoaded,
  isPanelUnavailable,
} from "../contracts/overviewPolling.js";
import {
  resolveCockpitDetailRenderer,
  resolveCockpitSlotRenderer,
} from "../contracts/rendererRegistry.js";
import { formatShortDate, getVerseMeta, mergeVerseMetadata, normalizeVerseKey } from "../utils/verseVisuals.js";
import { useMain } from "../useMain.js";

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
  { className: "far-left", x: 15, y: 50 },
  { className: "top-center", x: 50, y: 17 },
  { className: "top-right", x: 82, y: 28 },
  { className: "bottom-right", x: 78, y: 73 },
  { className: "bottom-left", x: 24, y: 74 },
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

const CONTENT_TYPE_OPTIONS = [
  { key: "posts", label: "Posts" },
  { key: "boards", label: "Boards" },
  { key: "activity", label: "Activity" },
];

function panelIcon(panelName) {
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

function pickInitialSelection(cockpit) {
  const first =
    cockpit?.visible?.[0] ||
    cockpit?.overflow?.[0] ||
    cockpit?.deactivated?.[0] ||
    null;
  return first ? first.id : null;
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

function avatarFromProfile(profile = {}, meta = null) {
  return profile.profile_picture || profile.profilePicture || profile.pfp || profile.avatar || meta?.iconUrl || "";
}

function bannerFromProfile(profile = {}, meta = null) {
  return (
    profile.banner ||
    profile.bannerUrl ||
    profile.cover ||
    profile.coverImage ||
    meta?.heroImageUrl ||
    meta?.fallbackConfig?.hero_image ||
    ""
  );
}

function profileDisplayName(profile = {}, slot = null) {
  return (
    profile.displayName ||
    profile.display_name ||
    profile.name ||
    slot?.profileData?.displayName ||
    slot?.profileData?.name ||
    "Unnamed"
  );
}

function profileUsername(profile = {}, slot = null) {
  const raw =
    profile.username ||
    profile.handle ||
    profile.userName ||
    slot?.profileData?.username ||
    slot?.profileData?.handle ||
    "";
  return String(raw || "").replace(/^@/, "");
}

function profileCount(profile = {}, keys = []) {
  for (const key of keys) {
    const value = profile?.[key];
    if (Number.isFinite(Number(value))) return Number(value);
  }
  return null;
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
  const media = Array.isArray(item?.media) ? item.media : [];
  if (media.length === 0) return "";
  const first = media[0];
  if (typeof first === "string") return first;
  if (first && typeof first === "object") {
    return first.url || first.src || first.href || first.fileUrl || "";
  }
  return "";
}

function commentDepth(comment) {
  if (Number.isFinite(Number(comment?.depth))) return Number(comment.depth);
  if (Number.isFinite(Number(comment?.level))) return Number(comment.level);
  if (comment?.parent_comment_id || comment?.parentId) return 1;
  return 0;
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

function SlotBadge({ badge }) {
  if (!badge) return null;
  if (badge.type === "dot") {
    return <span className="main-slot-badge-dot" aria-label={badge.label} />;
  }
  return <span className="main-slot-badge-count" aria-label={badge.label}>{badge.value > 99 ? "99+" : badge.value}</span>;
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
            <p className="main-muted-copy">Loading comments...</p>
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

function PanelDataSurface({ selectedSubaccount, selectedPanel, panelData, loadingPanelData }) {
  const DetailRenderer = resolveCockpitDetailRenderer(selectedSubaccount?.verseKey);

  if (!selectedPanel) {
    return <OverviewEmpty text="No panel available for this subaccount." />;
  }

  if (loadingPanelData) {
    return (
      <div className="main-inline-loader main-overview-inline-loader">
        <Loader2 size={14} className="spin" />
        <span>Loading panel data...</span>
      </div>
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
        <p>This panel is currently unavailable for {selectedSubaccount?.verseName || "this verse"}.</p>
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

export default function OverviewSection() {
  const { user } = useMain();
  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [cockpit, setCockpit] = useState({ visible: [], overflow: [], deactivated: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedSubId, setSelectedSubId] = useState(null);
  const [selectedPanelKey, setSelectedPanelKey] = useState("");
  const [activePanelData, setActivePanelData] = useState(null);
  const [loadingPanelData, setLoadingPanelData] = useState(false);
  const [showOverflow, setShowOverflow] = useState(false);

  const [editMode, setEditMode] = useState(false);
  const [slotDraft, setSlotDraft] = useState(["", "", "", "", ""]);
  const [savingSlots, setSavingSlots] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deactivatePrompt, setDeactivatePrompt] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState("");
  const [deactivateDuration, setDeactivateDuration] = useState("7 days");

  const [profilePayload, setProfilePayload] = useState(null);
  const [contentType, setContentType] = useState("posts");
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

  const [mainUnreadCount, setMainUnreadCount] = useState(0);

  const pollingRef = useRef({ stop: false, timer: null });

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const applySelectionFromCockpit = useCallback((nextCockpit, desiredSelectedId = null) => {
    const flattened = flattenCockpit(nextCockpit);
    const desiredId = desiredSelectedId ?? selectedSubId;
    const stillExists = flattened.some((row) => String(row.id) === String(desiredId));
    const resolvedId = stillExists ? desiredId : pickInitialSelection(nextCockpit);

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
  }, [selectedPanelKey, selectedSubId]);

  const syncPoll = useCallback(async ({ initial = false } = {}) => {
    try {
      const params = {};
      if (selectedSubId) params.selectedSubId = selectedSubId;
      if (selectedPanelKey) params.selectedPanelKey = selectedPanelKey;

      const res = await axios.get("/rora/main/overview/poll", { params });
      const pollPayload = res.data || {};
      const nextCockpit = normalizeCockpit(pollPayload?.cockpit);
      setCockpit(nextCockpit);
      setMainUnreadCount(Number(pollPayload?.mainUnreadCount || 0));
      applySelectionFromCockpit(nextCockpit);

      if (pollPayload?.activePanelData) {
        setActivePanelData(pollPayload.activePanelData);
      }

      if (initial) {
        const draft = [...nextCockpit.visible.slice(0, 5).map((row) => String(row.id)), "", "", "", "", ""].slice(0, 5);
        setSlotDraft(draft);
      }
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
  }, [applySelectionFromCockpit, selectedPanelKey, selectedSubId]);

  const loadCockpit = useCallback(async () => {
    setLoading(true);
    setError("");
    await syncPoll({ initial: true });
  }, [syncPoll]);

  useEffect(() => {
    loadMetadata();
    loadCockpit();
  }, [loadCockpit, loadMetadata]);

  useEffect(() => {
    pollingRef.current.stop = false;

    const schedule = async () => {
      await syncPoll();
      if (pollingRef.current.stop) return;
      const isVisible = typeof document !== "undefined" ? document.visibilityState === "visible" : true;
      const wait = isVisible ? POLL_INTERVAL_MS : POLL_INTERVAL_IDLE_MS;
      pollingRef.current.timer = setTimeout(schedule, wait);
    };

    const handleVisibilityChange = () => {
      if (pollingRef.current.timer) {
        clearTimeout(pollingRef.current.timer);
        pollingRef.current.timer = null;
      }
      schedule();
    };

    const initialDelay = typeof document !== "undefined" && document.visibilityState !== "visible"
      ? POLL_INTERVAL_IDLE_MS
      : POLL_INTERVAL_MS;
    pollingRef.current.timer = setTimeout(schedule, initialDelay);

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      pollingRef.current.stop = true;
      if (pollingRef.current.timer) {
        clearTimeout(pollingRef.current.timer);
        pollingRef.current.timer = null;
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

  const visibleSlots = useMemo(() => {
    const slots = [...(cockpit.visible || [])].slice(0, 5);
    while (slots.length < 5) slots.push(null);
    return slots;
  }, [cockpit.visible]);

  const selectedSubaccount = useMemo(() => (
    [...activeAccounts, ...(cockpit.deactivated || [])].find((row) => String(row.id) === String(selectedSubId)) || null
  ), [activeAccounts, cockpit.deactivated, selectedSubId]);

  const selectedPanels = useMemo(() => {
    if (!selectedSubaccount) return [];
    const verseKey = normalizeVerseKey(selectedSubaccount.verseKey);
    if (verseKey === "aesthetics") return AESTHETIC_PANELS;
    const source = Array.isArray(selectedSubaccount?.panels) ? selectedSubaccount.panels : [];
    return [
      PROFILE_PANEL,
      ...source.filter((panel) => panel?.panelKey && panel.panelKey !== "messages"),
    ];
  }, [selectedSubaccount]);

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

  const slotSummaries = useMemo(() => (
    visibleSlots.map((slot, index) => ({
      slot,
      index,
      position: ORBIT_POSITION_ORDER[index],
    }))
  ), [visibleSlots]);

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

  const fetchContentSlice = useCallback(async (subaccountId, nextContentType) => {
    if (!subaccountId || !nextContentType) return;
    setLoadingContent(true);
    try {
      const res = await axios.get(`/rora/main/overview/subaccount/${subaccountId}/content`, {
        params: {
          contentType: nextContentType,
          limit: 14,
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

  const promptEnterVerse = useCallback((verseKey) => {
    const key = normalizeVerseKey(verseKey);
    if (!key) return;
    const confirmEnter = window.confirm("Enter this verse now?");
    if (!confirmEnter) return;
    window.location.assign(`/verse/${key}?surface=activity`);
  }, []);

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
    fetchProfile(selectedSubaccount.id);
    fetchContentSlice(selectedSubaccount.id, contentType);
  }, [contentType, fetchContentSlice, fetchProfile, selectedSubaccount?.id]);

  useEffect(() => {
    setSelectedPost(null);
    setPostComments([]);
    setCommentsExpanded(false);
  }, [selectedSubaccount?.id, contentType]);

  useEffect(() => {
    if (!selectedSubaccount || !selectedPanelKey || selectedPanelKey === "profile") {
      setActivePanelData(null);
      return;
    }
    fetchPanelData(selectedSubaccount, selectedPanelKey);
  }, [fetchPanelData, selectedPanelKey, selectedSubaccount]);

  const updateSlotDraft = useCallback((slotIndex, subId) => {
    setSlotDraft((prev) => {
      const next = [...prev];
      next[slotIndex] = subId;
      return next;
    });
  }, []);

  const saveSlotOrder = useCallback(async () => {
    const slotMap = slotDraft
      .map((id, idx) => ({ subaccountId: Number(id), slot: idx }))
      .filter((row) => Number.isFinite(row.subaccountId));
    if (slotMap.length === 0) {
      toast.error("Assign at least one slot.");
      return;
    }
    setSavingSlots(true);
    try {
      await axios.post("/rora/main/cockpit/slots", { slotMap });
      toast.success("Visible slot order updated.");
      setEditMode(false);
      await loadCockpit();
    } catch {
      toast.error("Failed to update slots.");
    } finally {
      setSavingSlots(false);
    }
  }, [loadCockpit, slotDraft]);

  const setDefault = useCallback(async () => {
    if (!selectedSubaccount?.id) return;
    try {
      await axios.post("/rora/main/cockpit/default", { subaccountId: selectedSubaccount.id });
      toast.success("Default subaccount updated.");
      await loadCockpit();
    } catch {
      toast.error("Failed to set default.");
    }
  }, [selectedSubaccount?.id, loadCockpit]);

  const togglePin = useCallback(async () => {
    if (!selectedSubaccount?.id) return;
    try {
      await axios.post("/rora/main/cockpit/pin", { subaccountId: selectedSubaccount.id });
      await loadCockpit();
    } catch {
      toast.error("Failed to update pin.");
    }
  }, [selectedSubaccount?.id, loadCockpit]);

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
      await loadCockpit();
    } catch {
      toast.error("Failed to deactivate subaccount.");
    }
  }, [deactivateDuration, deactivateReason, loadCockpit, selectedSubaccount?.id]);

  const markActivityRead = useCallback(async (activityIds = []) => {
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!verseType || !activityIds.length) return;
    try {
      await axios.post("/verses/activity/read", { verseType, ids: activityIds });
      await fetchPanelData(selectedSubaccount, "activity");
      await syncPoll();
    } catch {
      toast.error("Could not mark activity as read.");
    }
  }, [fetchPanelData, selectedSubaccount, syncPoll]);

  const markAllActivityRead = useCallback(async () => {
    const verseType = normalizeVerseKey(selectedSubaccount?.verseKey);
    if (!verseType) return;
    try {
      await axios.post("/verses/activity/read-all", { verseType });
      await fetchPanelData(selectedSubaccount, "activity");
      await syncPoll();
    } catch {
      toast.error("Could not mark all activity as read.");
    }
  }, [fetchPanelData, selectedSubaccount, syncPoll]);

  const activityRows = useMemo(() => {
    if (!activePanelData || selectedPanelKey !== "activity") return [];
    if (Array.isArray(activePanelData?.data?.activities)) return activePanelData.data.activities;
    return [];
  }, [activePanelData, selectedPanelKey]);

  const contentSlice = useMemo(() => (
    contentSlices[contentType] || { items: [], hasMore: false, capability: "unavailable" }
  ), [contentSlices, contentType]);

  const selectedMeta = useMemo(
    () => getVerseMeta(selectedSubaccount?.verseKey, metaMap),
    [metaMap, selectedSubaccount?.verseKey]
  );

  const aggregateCounts = useMemo(() => countByState(cockpit), [cockpit]);
  const isAesthetic = normalizeVerseKey(selectedSubaccount?.verseKey) === "aesthetics";
  const showProfilePanel = selectedPanelKey === "profile";
  const showAestheticActivity = isAesthetic && selectedPanelKey === "activity";

  const selectedProfileData = normalizeProfileData(profilePayload?.profileData || selectedSubaccount?.profileData || {});
  const profileAvatar = avatarFromProfile(selectedProfileData, selectedMeta);
  const profileBanner = bannerFromProfile(selectedProfileData, selectedMeta);
  const selectedDisplayName = profileDisplayName(selectedProfileData, selectedSubaccount);
  const selectedUsername = profileUsername(selectedProfileData, selectedSubaccount);

  if (loading) {
    return (
      <section className="main-section main-overview-section">
        <div className="main-empty-state">
          <Loader2 size={16} className="spin" />
          <p>Loading cockpit...</p>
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
    <section className="main-section main-overview-section">
      <div className="main-overview-top-pill">
        <span>Total subaccounts: <strong>{aggregateCounts.total}</strong></span>
        <span>Active: <strong>{aggregateCounts.active}</strong></span>
        <span>Deactivated: <strong>{aggregateCounts.deactivated}</strong></span>
        <span>Main unread: <strong>{mainUnreadCount}</strong></span>
      </div>

      <div className="main-cockpit-layout">
        <div className="main-cockpit-orbit">
          <svg className="main-orbit-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {slotSummaries.map(({ slot, index, position }) => (
              <line
                key={`link-${index}`}
                className={`main-orbit-link${slot ? " is-active" : ""}`}
                x1="50"
                y1="50"
                x2={position.x}
                y2={position.y}
              />
            ))}
          </svg>

          <div className="main-account-core">
            <p>Main Account</p>
            <h3>@{user?.username || "you"}</h3>
          </div>

          {slotSummaries.map(({ slot, index, position }) => {
            const meta = getVerseMeta(slot?.verseKey, metaMap);
            const SlotRenderer = resolveCockpitSlotRenderer(slot?.verseKey);
            const badge = slotBadgeConfig(slot);
            return (
              <div key={`slot-${index}`} className={`main-orbit-slot slot-${position.className}`}>
                <SlotRenderer
                  slot={slot}
                  meta={meta}
                  selected={String(selectedSubId) === String(slot?.id)}
                  empty={!slot}
                  onClick={() => slot && setSelectedSubId(slot.id)}
                />
                {slot ? <SlotBadge badge={badge} /> : null}
                <span className="main-orbit-label">
                  {slot
                    ? `${meta.displayName} · @${profileUsername(slot?.profileData || {}, slot) || "subaccount"}`
                    : "Empty Slot"}
                </span>
              </div>
            );
          })}

          {cockpit.overflow.length > 0 ? (
            <button
              type="button"
              className={`main-overflow-btn${showOverflow ? " is-open" : ""}`}
              onClick={() => setShowOverflow((v) => !v)}
              aria-label={`Show ${cockpit.overflow.length} overflow subaccounts`}
            >
              <MoreHorizontal size={14} />
              <span>+{cockpit.overflow.length}</span>
            </button>
          ) : null}
        </div>

        <aside className="main-cockpit-detail">
          <div className="main-cockpit-detail-head">
            <div className="main-cockpit-head-copy">
              <h3 className={selectedMeta?.fontClass || ""}>{selectedSubaccount?.verseName || "Select a subaccount"}</h3>
              <p>{selectedSubaccount ? `@${selectedUsername || "subaccount"} · ${selectedDisplayName}` : "Choose a slot or overflow row"}</p>
            </div>
            <button type="button" className="main-icon-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Subaccount actions">
              <MoreHorizontal size={16} />
            </button>
          </div>

          {menuOpen && selectedSubaccount ? (
            <div className="main-cockpit-menu">
              <button type="button" onClick={setDefault}>Set Default</button>
              <button type="button" onClick={togglePin}>{selectedSubaccount.isPinned ? "Unpin" : "Pin"}</button>
              <button type="button" className="danger" onClick={() => setDeactivatePrompt(true)}>Deactivate</button>
            </div>
          ) : null}

          {showOverflow && cockpit.overflow.length > 0 ? (
            <div className="main-overflow-panel main-overflow-panel-right">
              <p>Overflow subaccounts</p>
              <div className="main-overflow-rows">
                {cockpit.overflow.map((row) => {
                  const meta = getVerseMeta(normalizeVerseKey(row.verseKey), metaMap);
                  const SlotRenderer = resolveCockpitSlotRenderer(row.verseKey);
                  return (
                    <button
                      key={`overflow-${row.id}`}
                      type="button"
                      className={`main-overflow-row${String(selectedSubId) === String(row.id) ? " is-selected" : ""}`}
                      onClick={() => setSelectedSubId(row.id)}
                    >
                      <SlotRenderer slot={row} meta={meta} selected={String(selectedSubId) === String(row.id)} onClick={() => setSelectedSubId(row.id)} />
                    </button>
                  );
                })}
              </div>
              {cockpit.deactivated.length > 0 ? (
                <>
                  <p className="main-overflow-subtitle">Deactivated</p>
                  {cockpit.deactivated.map((row) => (
                    <button key={`deact-${row.id}`} type="button" className="is-deactivated" onClick={() => setSelectedSubId(row.id)}>
                      {row.verseName} ({row?.deactivationMeta?.duration || "indefinite"})
                    </button>
                  ))}
                </>
              ) : null}
            </div>
          ) : null}

          <div className="main-cockpit-viewer">
            {!selectedSubaccount ? (
              <OverviewEmpty text="Select a subaccount to inspect details." />
            ) : (
              <>
                <div className="main-cockpit-viewer-identity" style={profileBanner ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.25), rgba(0,0,0,.68)), url(${profileBanner})` } : undefined}>
                  <div className="main-cockpit-identity-main">
                    {profileAvatar ? <img src={profileAvatar} alt={selectedDisplayName} /> : <div className="main-cockpit-identity-fallback">{String(selectedDisplayName || "U").charAt(0).toUpperCase()}</div>}
                    <div>
                      <p>{selectedDisplayName}</p>
                      <span>@{selectedUsername || "subaccount"}</span>
                    </div>
                  </div>
                  <div className="main-cockpit-identity-metrics">
                    <span>Followers {profileCount(selectedProfileData, ["followers", "followersCount", "followers_count"]) ?? "-"}</span>
                    <span>Following {profileCount(selectedProfileData, ["following", "followingCount", "following_count"]) ?? "-"}</span>
                  </div>
                </div>

                <div className="main-cockpit-viewer-surface">
                  {showProfilePanel ? (
                    <div className="main-overview-aesthetic-surface">
                      <div className="main-overview-content-tabs">
                        {CONTENT_TYPE_OPTIONS.map((option) => (
                          <button
                            key={`content-${option.key}`}
                            type="button"
                            className={contentType === option.key ? "is-active" : ""}
                            onClick={() => setContentType(option.key)}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>

                      {loadingProfile ? (
                        <p className="main-muted-copy">Loading profile...</p>
                      ) : (
                        <p className="main-overview-profile-bio">
                          {selectedProfileData?.bio || "No bio set for this subaccount."}
                        </p>
                      )}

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

                      <div className="main-overview-content-scroll">
                        {loadingContent ? (
                          <p className="main-muted-copy">Loading {contentType}...</p>
                        ) : contentSlice.capability === "unavailable" ? (
                          <p className="main-muted-copy">{contentType} are unavailable for this verse right now.</p>
                        ) : contentSlice.items.length === 0 ? (
                          <p className="main-muted-copy">No {contentType} yet.</p>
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

                            if (contentType === "boards") {
                              return (
                                <article key={`board-${item.id}`} className="main-overview-content-card is-board-row">
                                  {item?.displayImageUrl ? <img src={item.displayImageUrl} alt={item?.name || "board"} /> : null}
                                  <div>
                                    <p>{item?.name || "Untitled board"}</p>
                                    <span>{item?.description || "No description"}</span>
                                  </div>
                                </article>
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
                                    onClick={() => promptEnterVerse(selectedSubaccount.verseKey)}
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
                    <div className="main-overview-activity-surface">
                      <div className="main-overview-surface-topline">
                        <p>{activityRows.length} notifications</p>
                        <div className="main-overview-activity-controls">
                          <button type="button" className="main-inline-btn" onClick={markAllActivityRead}>Mark all read</button>
                        </div>
                      </div>
                      <div className="main-overview-activity-list">
                        {loadingPanelData ? (
                          <p className="main-muted-copy">Loading activity...</p>
                        ) : activityRows.length === 0 ? (
                          <p className="main-muted-copy">No activity yet.</p>
                        ) : (
                          activityRows.map((activity) => (
                            <article key={`activity-${activity.id}`} className={`main-overview-activity-row${activity.is_read ? "" : " is-unread"}`}>
                              <p>{activityTitle(activity)}</p>
                              <span>{activityBody(activity)}</span>
                              <div className="main-overview-activity-row-actions">
                                <time>{formatShortDate(activity?.created_at || activity?.createdAt)}</time>
                                {!activity?.is_read ? (
                                  <button
                                    type="button"
                                    className="main-inline-btn"
                                    onClick={() => markActivityRead([activity.id])}
                                  >
                                    Mark read
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="main-inline-btn"
                                  onClick={() => promptEnterVerse(selectedSubaccount.verseKey)}
                                >
                                  Enter verse
                                </button>
                              </div>
                            </article>
                          ))
                        )}
                      </div>
                    </div>
                  ) : (
                    <PanelDataSurface
                      selectedSubaccount={selectedSubaccount}
                      selectedPanel={selectedPanel}
                      panelData={activePanelData}
                      loadingPanelData={loadingPanelData}
                    />
                  )}
                </div>

                {selectedSubaccount.state === "deactivated" ? (
                  <p className="main-deactivated-note">Red status active: this subaccount is deactivated.</p>
                ) : null}

                <div className="main-state-strip main-state-strip-island">
                  {selectedPanels.map((panel) => {
                    const Icon = panelIcon(panel.icon);
                    const active = panel.panelKey === selectedPanelKey;
                    return (
                      <button
                        key={panel.panelKey}
                        type="button"
                        className={`main-state-strip-btn${active ? " is-active" : ""}`}
                        onClick={() => setSelectedPanelKey(panel.panelKey)}
                        title={panel.label}
                      >
                        <Icon size={15} />
                        <span>{panel.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      <div className="main-cockpit-edit-row">
        <button type="button" onClick={() => setEditMode((v) => !v)}>
          {editMode ? "Cancel Reorder" : "Edit Visible Slots"}
        </button>
      </div>

      {editMode ? (
        <div className="main-cockpit-edit">
          <p>Pick which subaccounts occupy the five visible orbit slots.</p>
          <div className="main-cockpit-slot-edit-grid">
            {[0, 1, 2, 3, 4].map((slotIdx) => (
              <label key={`edit-${slotIdx}`}>
                Slot {slotIdx + 1}
                <select
                  value={slotDraft[slotIdx] || ""}
                  onChange={(e) => updateSlotDraft(slotIdx, e.target.value)}
                >
                  <option value="">Empty</option>
                  {activeAccounts.map((row) => (
                    <option key={`opt-${row.id}`} value={row.id}>
                      {row.verseName} · @{profileUsername(row?.profileData || {}, row) || "subaccount"}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button type="button" onClick={saveSlotOrder} disabled={savingSlots}>
            {savingSlots ? "Saving..." : "Save Slot Layout"}
          </button>
        </div>
      ) : null}

      {deactivatePrompt && selectedSubaccount ? (
        <div className="main-modal-overlay">
          <div className="main-modal-card">
            <h4>Deactivate {selectedSubaccount.verseName} subaccount?</h4>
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
      ) : null}
    </section>
  );
}
