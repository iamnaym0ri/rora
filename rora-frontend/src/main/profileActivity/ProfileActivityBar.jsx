import { Link2 } from 'lucide-react';
import useBackgroundRefresh from '../../components/discussion/useBackgroundRefresh.js';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import ConnectorActivityCard from "./cards/ConnectorActivityCard.jsx";
import FriendsActivityCard from "./cards/FriendsActivityCard.jsx";
import VerseActivityCard from "./cards/VerseActivityCard.jsx";
import useConnectorActivity from "./hooks/useConnectorActivity.js";
import useFriendsActivity from "./hooks/useFriendsActivity.js";
import useProfileActivityRealtime from "./hooks/useProfileActivityRealtime.js";
import { realtimeStatus } from "../lib/roraRealtimeAdapter.js";
import { SELF_VERSE_TEMPLATE_KEY } from "../utils/verseInstanceRef.js";
import { buildVersePreviewPath } from "../utils/versePreviewRoute.js";
import { applyActivityRead, keepSharedConnectors } from "./lib/activityOverrides.js";
import { useProtectedMedia } from "../../platform/useProtectedMedia.js";

const EMPTY_ACTIVITY = Object.freeze({});

const PRESENCE_LIVE_WINDOW_MS = 5 * 60 * 1000;

// The sweep that keeps the activity deck honest when nothing is pushing to it,
// and the far slower floor it drops to once the realtime doorbell is proven to
// be delivering. The floor is never zero — see the effect that uses it.
const ACTIVITY_POLL_MS = 30_000;
const REALTIME_FLOOR_POLL_MS = 5 * 60_000;
// The timer only decides whether a sweep is due; the decision itself is free,
// so it ticks at the fast rate regardless of which period is in force.

function resolveProfileUserId(profile = null) {
  const raw = profile?.core?.userId ?? profile?.core?.id ?? profile?.userId ?? null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function asActivityObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function activityStampMs(value) {
  const stamp = new Date(value || "").getTime();
  return Number.isFinite(stamp) ? stamp : 0;
}

// Each phone deck tab shows a Rora presence dot so the user can read activity on
// the panels they aren't currently looking at. "live" = happening right now,
// "recent" = activity today but not live, "quiet" = nothing recent.
function deriveVersePanelStatus(activity = {}) {
  const verseActivity = asActivityObject(activity?.verseActivity);
  const activeNow = Array.isArray(verseActivity?.activeNow) ? verseActivity.activeNow.filter(Boolean) : [];
  const timeline = Array.isArray(verseActivity?.todayTimeline) ? verseActivity.todayTimeline.filter(Boolean) : [];
  const legacy = Array.isArray(verseActivity?.recentActivity) ? verseActivity.recentActivity : [];
  if (activeNow.length > 0) return { status: "live", count: activeNow.length };
  if (timeline.length > 0 || legacy.length > 0) return { status: "recent", count: 0 };
  return { status: "quiet", count: 0 };
}

function deriveConnectorPanelStatus(rows = [], isSelf = true) {
  if (!isSelf) return { status: "quiet", count: 0 };
  const list = Array.isArray(rows) ? rows : [];
  if (list[0]?.isPlaying) return { status: "live", count: 0 };
  if (list.length > 0) return { status: "recent", count: 0 };
  return { status: "quiet", count: 0 };
}

function deriveFriendsPanelStatus(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  const now = Date.now();
  const liveHandles = new Set();
  for (const row of list) {
    // Live = a friend in a verse right now: recent verse activity while online.
    const online = String(row?.presenceStatus || "").toLowerCase() === "active";
    if (online && now - activityStampMs(row?.occurredAt) <= PRESENCE_LIVE_WINDOW_MS) {
      const handle = String(row?.username || row?.actorUserId || row?.id || "").toLowerCase();
      if (handle) liveHandles.add(handle);
    }
  }
  if (liveHandles.size > 0) return { status: "live", count: liveHandles.size };
  if (list.length > 0) return { status: "recent", count: 0 };
  return { status: "quiet", count: 0 };
}

function presenceTitle(status, label) {
  if (status === "live") return `${label} — active now`;
  if (status === "recent") return `${label} — recent activity`;
  return `${label} — quiet`;
}

export default function ProfileActivityBar({
  profile,
  viewerRelation,
  metaMap,
  connectionsBackground,
  isPhone = false,
  onProfileNavigate,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  // List 02 follow-up: the profile background goes through the media loader, so
  // the phones keep it across launches (their persistent media cache); on the
  // web the loader hands back the URL itself. A picture the loader cannot get
  // falls back to the URL, as before.
  const backgroundMedia = useProtectedMedia(connectionsBackground || "", { kind: "image" });
  const background = !connectionsBackground ? ""
    : backgroundMedia.state === "ready" && backgroundMedia.url ? backgroundMedia.url
      : backgroundMedia.state === "error" || backgroundMedia.state === "unsupported" ? connectionsBackground
        : "";
  const isSelf = String(viewerRelation || "").toLowerCase() === "self";
  const profileUserId = useMemo(
    () => resolveProfileUserId(profile),
    [profile]
  );
  const baseActivity = profile?.activity || EMPTY_ACTIVITY;
  const [activityOverrides, setActivityOverrides] = useState({});
  const verseRefreshTimerRef = useRef(null);
  const lastSweepAtRef = useRef(0);
  const sweepBusyRef = useRef(false);
  const profileReadRef = useRef(0);
  const realtimeStatusRef = useRef("");

  // Whose shared connections have been read since this profile opened, and whether that read failed: until the
  // first answer another person's card waits rather than saying they keep their connections private, and a failed
  // read says so in place, with Retry.
  const [sharedRead, setSharedRead] = useState(null);

  useEffect(() => () => {
    if (verseRefreshTimerRef.current) {
      clearTimeout(verseRefreshTimerRef.current);
      verseRefreshTimerRef.current = null;
    }
  }, []);

  const activity = useMemo(
    () => ({ ...(baseActivity || {}), ...(activityOverrides || {}) }),
    [activityOverrides, baseActivity]
  );
  const hasFriends = Number(
    activity?.friendsActivity?.totalFriendCount
    ?? profile?.friends?.totalCount
    ?? (Array.isArray(profile?.friends?.friends) ? profile.friends.friends.length : 0)
  ) > 0;

  const connector = useConnectorActivity({
    profileUserId,
    activity,
    isSelf,
  });
  const refreshConnectorActivity = connector.refresh;

  const friends = useFriendsActivity({
    activity,
    isSelf,
  });

  const refreshProfileActivity = useCallback(async () => {
    if (!profileUserId) return;
    const sequence = ++profileReadRef.current;
    try {
      const res = await axios.get(`/rora/main/profile/${profileUserId}/activity`);
      if (sequence !== profileReadRef.current) return;
      setActivityOverrides((prev) => applyActivityRead(prev, res?.data?.activity, { isSelf }));
      setSharedRead({ userId: profileUserId, failed: false });
    } catch {
      // Keep current activity snapshot on failure.
      if (sequence === profileReadRef.current) setSharedRead({ userId: profileUserId, failed: true });
    }
  }, [profileUserId, isSelf]);

  // Release 2.2.19 (owner item 16): a reload of another person's profile (pull to refresh) reads what they share
  // again at once, not at the next sweep (which a reload within five seconds of the last one skipped), and keeps the
  // last answer on screen until then.
  const seenBaseRef = useRef({ base: baseActivity, userId: profileUserId });
  useEffect(() => {
    const seen = seenBaseRef.current;
    seenBaseRef.current = { base: baseActivity, userId: profileUserId };
    if (seen.base === baseActivity) return;
    const sameProfile = seen.userId === profileUserId;
    setActivityOverrides((prev) => (sameProfile ? keepSharedConnectors(prev, { isSelf }) : {}));
    if (sameProfile && !isSelf) void refreshProfileActivity();
  }, [baseActivity, isSelf, profileUserId, refreshProfileActivity]);

  useEffect(() => () => { profileReadRef.current++; }, [profileUserId]);
  const sweep = useCallback(async ({ reason = 'realtime' } = {}) => {
    if (!profileUserId || sweepBusyRef.current || document.visibilityState === 'hidden') return;
    const live = isSelf && !['CHANNEL_ERROR', 'CLOSED'].includes(String(realtimeStatusRef.current).toUpperCase()) && realtimeStatus().status === 'open';
    const floor = reason === 'interval' ? (live ? REALTIME_FLOOR_POLL_MS : ACTIVITY_POLL_MS) : 5000;
    if (Date.now() - lastSweepAtRef.current < floor) return;
    sweepBusyRef.current = true; lastSweepAtRef.current = Date.now();
    try { await Promise.allSettled([refreshProfileActivity(), refreshConnectorActivity({ background: true })]); }
    finally { sweepBusyRef.current = false; }
  }, [isSelf, profileUserId, refreshProfileActivity, refreshConnectorActivity]);
  const onActivityChanged = useCallback(() => {
    clearTimeout(verseRefreshTimerRef.current);
    verseRefreshTimerRef.current = setTimeout(() => { void sweep(); }, 400);
  }, [sweep]);
  const realtime = useProfileActivityRealtime({ isSelf, onChanged: onActivityChanged });
  useEffect(() => { realtimeStatusRef.current = realtime.statusMap?.connector || ''; }, [realtime.statusMap]);
  useEffect(() => { lastSweepAtRef.current = 0; }, [profileUserId]);
  useEffect(() => { void sweep({ reason: 'open' }); }, [sweep]);
  useBackgroundRefresh(sweep, Boolean(profileUserId));

  const navigateToVerse = useCallback((verseKey, instance = null) => {
    const key = String(verseKey || "").trim().toLowerCase();
    if (!key) return;
    // Instance-aware path: when the friend-activity event payload carries
    // slug + verseId (self-verses sharing a template_key collide otherwise),
    // route via /verse/<slug>/<defaultSurface> with state.verseId so the
    // backend resolveVerseIdByName() lands on the exact instance.
    const slug = String(instance?.slug || "").trim();
    const isSelfVerse = slug && instance?.isPredefined !== true;
    if (isSelfVerse) {
      const surface = String(instance?.defaultSurface || "").trim();
      const path = surface
        ? `/verse/${encodeURIComponent(slug)}/${encodeURIComponent(surface)}`
        : `/verse/${encodeURIComponent(slug)}`;
      const verseId = Number(instance?.verseId);
      navigate(
        path,
        Number.isFinite(verseId) && verseId > 0 ? { state: { verseId } } : undefined
      );
      return;
    }
    // Route-safety guard (Phase 4): never collapse a self-verse onto its base
    // template key. If the only key available is `aesthetic_club` and we have no
    // safe instance slug, refuse rather than navigate to /verse/aesthetic_club
    // (which would land on an ambiguous template-keyed URL). Predefined keys
    // (their own unique route coordinate) keep working.
    if (key === SELF_VERSE_TEMPLATE_KEY) return;
    navigate(`/verse/${encodeURIComponent(key)}`);
  }, [navigate]);

  const navigateToVersePreview = useCallback((instance = null) => {
    const slug = String(instance?.slug || "").trim();
    if (!slug) return;
    // Carry the origin, or the preview's Back lands in the Verse Hub instead of
    // the profile the person opened it from — the same preview behaving two
    // different ways depending on where it was reached.
    navigate(buildVersePreviewPath(slug), {
      state: {
        versePreviewOrigin: {
          kind: "profile",
          path: `${location.pathname || ""}${location.search || ""}${location.hash || ""}`,
          verseId: String(instance?.verseId || instance?.verse_id || "").trim(),
        },
      },
    });
  }, [location.hash, location.pathname, location.search, navigate]);

  const verseStatus = useMemo(() => deriveVersePanelStatus(activity), [activity]);
  const connectorStatus = useMemo(
    () => deriveConnectorPanelStatus(connector.rows, isSelf),
    [connector.rows, isSelf]
  );
  const friendsStatus = useMemo(() => deriveFriendsPanelStatus(friends.rows), [friends.rows]);

  const deckTrackRef = useRef(null);
  const [activePanelIndex, setActivePanelIndex] = useState(0);

  const goToPanel = useCallback((index) => {
    setActivePanelIndex(index);
    const node = deckTrackRef.current;
    if (!node) return;
    const width = node.clientWidth || 1;
    node.scrollTo({ left: index * width, behavior: "smooth" });
  }, []);

  const handleDeckScroll = useCallback(() => {
    const node = deckTrackRef.current;
    if (!node) return;
    const width = node.clientWidth || 1;
    const index = Math.max(0, Math.round(node.scrollLeft / width));
    setActivePanelIndex((prev) => (prev === index ? prev : index));
  }, []);

  const hasVerseActivity = !!asActivityObject(activity?.verseActivity);
  const hasFriendsActivity = !!asActivityObject(activity?.friendsActivity);
  const verseCard = hasVerseActivity ? (
    <VerseActivityCard activity={activity} metaMap={metaMap} onVerseNavigate={navigateToVerse} />
  ) : null;

  const connectorCard = (
    <ConnectorActivityCard
      isSelf={isSelf}
      rows={connector.rows}
      loading={isSelf ? connector.loading : sharedRead?.userId !== profileUserId}
      error={isSelf ? connector.error : (sharedRead?.userId === profileUserId && sharedRead.failed ? "Could not load connections." : "")}
      systemUpdating={connector.systemUpdating}
      isSpotifyLinked={connector.isSpotifyLinked}
      spotifyConnector={connector.spotifyConnector}
      discordCard={connector.discordCard}
      isDiscordLinked={connector.isDiscordLinked}
      comingSoonTiles={connector.comingSoonTiles}
      actionBusy={connector.actionBusy}
      onConnectSpotify={connector.connectSpotify}
      onDisconnectSpotify={connector.disconnectSpotify}
      onDisconnectDiscord={connector.disconnectDiscord}
      onRefresh={isSelf ? connector.refresh : refreshProfileActivity}
    />
  );

  const friendsCard = hasFriendsActivity ? (
    <FriendsActivityCard
      rows={friends.rows}
      loading={friends.loading}
      error={friends.error}
      hasFriends={hasFriends}
      onRetry={refreshProfileActivity}
      onVerseNavigate={navigateToVerse}
      onVersePreviewNavigate={navigateToVersePreview}
      onProfileNavigate={onProfileNavigate}
    />
  ) : null;

  if (isPhone) {
    const panels = [];
    if (verseCard) panels.push({ key: "verse", label: "Verse Activity", ...verseStatus, node: verseCard });
    panels.push({ key: "connections", label: "Connections", ...connectorStatus, node: connectorCard });
    if (friendsCard) {
      panels.push({ key: "friends", label: "Friends Activity", ...friendsStatus, node: friendsCard });
    }
    const safeActiveIndex = Math.min(activePanelIndex, panels.length - 1);

    return (
      <div className="main-profile-activity-shell">
        <div className="profile-activity-deck">
          {connectionsBackground ? (
            <div
              className="profile-activity-deck-bg"
              style={background ? { backgroundImage: `url(${background})` } : undefined}
              aria-hidden="true"
            />
          ) : null}

          <div className="profile-activity-deck-tabs" role="tablist" aria-label="Activity panels">
            {panels.map((panel, index) => (
              <button
                key={panel.key}
                type="button"
                role="tab"
                aria-label={panel.label}
                data-panel={panel.key}
                aria-selected={index === safeActiveIndex}
                className={`profile-activity-deck-tab${index === safeActiveIndex ? " is-active" : ""}`}
                onClick={() => goToPanel(index)}
                title={presenceTitle(panel.status, panel.label)}
              >
                <span className={`profile-activity-presence is-${panel.status}`} aria-hidden="true" />
                <span className="profile-activity-deck-tab-label">{panel.key === 'connections' ? <Link2 size={17} aria-hidden="true" /> : panel.label}</span>

              </button>
            ))}
          </div>

          <div className="profile-activity-deck-track" ref={deckTrackRef} onScroll={handleDeckScroll}>
            {panels.map((panel) => (
              <div className="profile-activity-deck-slide" key={panel.key} data-panel={panel.key}>
                {panel.node}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="main-profile-activity-shell"
      // With a banner behind it the deck is chrome laid over a picture, so it
      // keeps its dark scrim and light text under the light theme too.
      data-rora-surface={connectionsBackground ? "media" : undefined}
      style={background ? { backgroundImage: `url(${background})` } : undefined}
    >
      <div className={`main-profile-activity-row profile-activity-bar${isSelf ? " self-view" : " outsider-view"}`}>
        {verseCard}
        {connectorCard}
        {friendsCard}
      </div>
    </div>
  );
}
