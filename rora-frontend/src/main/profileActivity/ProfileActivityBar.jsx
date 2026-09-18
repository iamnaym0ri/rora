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

const EMPTY_ACTIVITY = Object.freeze({});

const PRESENCE_LIVE_WINDOW_MS = 5 * 60 * 1000;

// The sweep that keeps the activity deck honest when nothing is pushing to it,
// and the far slower floor it drops to once the realtime doorbell is proven to
// be delivering. The floor is never zero — see the effect that uses it.
const ACTIVITY_POLL_MS = 30_000;
const REALTIME_FLOOR_POLL_MS = 5 * 60_000;
// The timer only decides whether a sweep is due; the decision itself is free,
// so it ticks at the fast rate regardless of which period is in force.
const ACTIVITY_TICK_MS = ACTIVITY_POLL_MS;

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
    if (now - activityStampMs(row?.occurredAt) <= PRESENCE_LIVE_WINDOW_MS) {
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
  const isSelf = String(viewerRelation || "").toLowerCase() === "self";
  const profileUserId = useMemo(
    () => resolveProfileUserId(profile),
    [profile]
  );
  const baseActivity = profile?.activity || EMPTY_ACTIVITY;
  const [activityOverrides, setActivityOverrides] = useState({});
  const verseRefreshTimerRef = useRef(null);
  const lastSweepAtRef = useRef(0);
  const realtimeStatusRef = useRef("");

  useEffect(() => {
    setActivityOverrides({});
  }, [baseActivity]);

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
    try {
      const res = await axios.get(`/rora/main/profile/${profileUserId}/activity`);
      const freshVerse = res?.data?.activity?.verseActivity;
      const freshFriends = res?.data?.activity?.friendsActivity;
      setActivityOverrides((prev) => {
        const next = { ...(prev || {}) };
        if (freshVerse && typeof freshVerse === "object" && !Array.isArray(freshVerse)) {
          next.verseActivity = freshVerse;
        }
        if (freshFriends && typeof freshFriends === "object" && !Array.isArray(freshFriends)) {
          next.friendsActivity = freshFriends;
        }
        return next;
      });
    } catch {
      // Keep current activity snapshot on failure.
    }
  }, [profileUserId]);

  const onActivityChanged = useCallback(() => {
    if (!isSelf || !profileUserId) return;
    if (verseRefreshTimerRef.current) {
      clearTimeout(verseRefreshTimerRef.current);
    }
    verseRefreshTimerRef.current = setTimeout(() => {
      verseRefreshTimerRef.current = null;
      void Promise.allSettled([
        refreshProfileActivity(),
        refreshConnectorActivity(),
      ]);
    }, 400);
  }, [isSelf, profileUserId, refreshConnectorActivity, refreshProfileActivity]);

  const realtime = useProfileActivityRealtime({
    isSelf,
    onChanged: onActivityChanged,
  });
  // Mirrored into a ref so the sweep can read it without the effect depending
  // on it — re-creating the interval on every status change would reset the
  // countdown and could starve the sweep entirely.
  useEffect(() => {
    realtimeStatusRef.current = realtime.statusMap?.connector || "";
  }, [realtime.statusMap]);

  // Realtime first, poll as the floor — the same rule the inbox badge follows.
  //
  // Once the stream is up this card learns about a track change the moment the
  // Spotify poller rings the connector bridge, so the sweep stops being how it
  // finds out and becomes insurance against a silently dropped stream. It is
  // slowed rather than removed on purpose: a realtime failure is invisible, so
  // the worst case has to stay "a few minutes stale", never "never updates
  // again".
  //
  // The liveness signal is the TRANSPORT, not the subscription. `subscribeRealtime`
  // returns ok synchronously — it means "asked", not "connected" — and the
  // per-topic SUBSCRIBED status only arrives on a resync, which the gateway
  // sends on connect. A topic that subscribes after the stream is already open
  // (this one does; the shell's inbox opens it first) may therefore never see
  // SUBSCRIBED on a perfectly healthy connection, and gating on it would mean
  // the sweep never stands down at all.
  //
  // Deciding per tick rather than by swapping the interval is what makes this
  // self-healing: the moment the stream drops, `status` stops being "open" and
  // the full cadence resumes on the very next tick, with no reconnect plumbing
  // here to get wrong.
  useEffect(() => {
    if (!profileUserId) return undefined;
    if (!lastSweepAtRef.current) lastSweepAtRef.current = Date.now();

    const timer = window.setInterval(() => {
      // Someone else's profile never stands down: `profile.activity` is scoped
      // to the signed-in account by `audienceUserId`, so no topic exists that
      // could carry another person's connector changes. The sweep is their only
      // path to a fresh card.
      const refused = ["CHANNEL_ERROR", "CLOSED"].includes(
        String(realtimeStatusRef.current || "").toUpperCase()
      );
      const live = isSelf && !refused && realtimeStatus().status === "open";
      const period = live ? REALTIME_FLOOR_POLL_MS : ACTIVITY_POLL_MS;
      if (Date.now() - lastSweepAtRef.current < period) return;

      lastSweepAtRef.current = Date.now();
      void Promise.allSettled([
        refreshProfileActivity(),
        refreshConnectorActivity(),
      ]);
    }, ACTIVITY_TICK_MS);

    return () => window.clearInterval(timer);
  }, [isSelf, profileUserId, refreshConnectorActivity, refreshProfileActivity]);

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
      loading={connector.loading}
      error={connector.error}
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
      onRefresh={connector.refresh}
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
    if (verseCard) panels.push({ key: "verse", label: "Verse", ...verseStatus, node: verseCard });
    panels.push({ key: "connections", label: "Connections", ...connectorStatus, node: connectorCard });
    if (friendsCard) {
      panels.push({ key: "friends", label: "Friends", ...friendsStatus, node: friendsCard });
    }
    const safeActiveIndex = Math.min(activePanelIndex, panels.length - 1);

    return (
      <div className="main-profile-activity-shell">
        <div className="profile-activity-deck">
          {connectionsBackground ? (
            <div
              className="profile-activity-deck-bg"
              style={{ backgroundImage: `url(${connectionsBackground})` }}
              aria-hidden="true"
            />
          ) : null}

          <div className="profile-activity-deck-tabs" role="tablist" aria-label="Activity panels">
            {panels.map((panel, index) => (
              <button
                key={panel.key}
                type="button"
                role="tab"
                aria-selected={index === safeActiveIndex}
                className={`profile-activity-deck-tab${index === safeActiveIndex ? " is-active" : ""}`}
                onClick={() => goToPanel(index)}
                title={presenceTitle(panel.status, panel.label)}
              >
                <span className={`profile-activity-presence is-${panel.status}`} aria-hidden="true" />
                <span className="profile-activity-deck-tab-label">{panel.label}</span>
                {panel.count > 0 ? (
                  <span className="profile-activity-deck-tab-badge">{panel.count > 9 ? "9+" : panel.count}</span>
                ) : null}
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
      style={connectionsBackground ? { backgroundImage: `url(${connectionsBackground})` } : undefined}
    >
      <div className={`main-profile-activity-row profile-activity-bar${isSelf ? " self-view" : " outsider-view"}`}>
        {verseCard}
        {connectorCard}
        {friendsCard}
      </div>
    </div>
  );
}
