import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import ConnectorActivityCard from "./cards/ConnectorActivityCard.jsx";
import FriendsActivityCard from "./cards/FriendsActivityCard.jsx";
import VerseActivityCard from "./cards/VerseActivityCard.jsx";
import useConnectorActivity from "./hooks/useConnectorActivity.js";
import useFriendsActivity from "./hooks/useFriendsActivity.js";
import useProfileActivityRealtime from "./hooks/useProfileActivityRealtime.js";

const EMPTY_ACTIVITY = Object.freeze({});

function resolveProfileUserId(profile = null) {
  const raw = profile?.core?.userId ?? profile?.core?.id ?? profile?.userId ?? null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export default function ProfileActivityBar({
  profile,
  viewerRelation,
  metaMap,
  onProfileRetry,
  connectionsBackground,
  onPostNavigate,
}) {
  const navigate = useNavigate();
  const isSelf = String(viewerRelation || "").toLowerCase() === "self";
  const profileUserId = useMemo(
    () => resolveProfileUserId(profile),
    [profile?.core?.userId, profile?.core?.id, profile?.userId]
  );
  const baseActivity = profile?.activity || EMPTY_ACTIVITY;
  const [activityOverrides, setActivityOverrides] = useState({});
  const verseRefreshTimerRef = useRef(null);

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
    profile?.friends?.totalCount
    ?? (Array.isArray(profile?.friends?.friends) ? profile.friends.friends.length : 0)
  ) > 0;

  const connector = useConnectorActivity({
    activity,
    isSelf,
  });

  const friends = useFriendsActivity({
    activity,
    isSelf,
  });

  const refreshVerseActivity = useCallback(async () => {
    if (!isSelf || !profileUserId) return;
    try {
      const res = await axios.get(`/rora/main/profile/${profileUserId}/activity`);
      const freshVerse = res?.data?.activity?.verseActivity;
      if (!freshVerse || typeof freshVerse !== "object" || Array.isArray(freshVerse)) return;
      setActivityOverrides((prev) => ({
        ...(prev || {}),
        verseActivity: freshVerse,
      }));
    } catch {
      // Keep current activity snapshot on failure.
    }
  }, [isSelf, profileUserId]);

  const onVerseInsert = useCallback(() => {
    if (!isSelf || !profileUserId) return;
    if (verseRefreshTimerRef.current) {
      clearTimeout(verseRefreshTimerRef.current);
    }
    verseRefreshTimerRef.current = setTimeout(() => {
      verseRefreshTimerRef.current = null;
      void refreshVerseActivity();
    }, 400);
  }, [isSelf, profileUserId, refreshVerseActivity]);

  useProfileActivityRealtime({
    isSelf,
    onFriendInsert: friends.onRealtimeInsert,
    onConnectorInsert: connector.onRealtimeInsert,
    onVerseInsert,
  });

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
    navigate(`/verse/${encodeURIComponent(key)}`);
  }, [navigate]);

  return (
    <div
      className="main-profile-activity-shell"
      style={connectionsBackground ? { backgroundImage: `url(${connectionsBackground})` } : undefined}
    >
      <div className={`main-profile-activity-row profile-activity-bar${isSelf ? " self-view" : " outsider-view"}`}>
        <VerseActivityCard activity={activity} metaMap={metaMap} />

        <ConnectorActivityCard
          isSelf={isSelf}
          rows={connector.rows}
          loading={connector.loading}
          error={connector.error}
          systemUpdating={connector.systemUpdating}
          isSpotifyLinked={connector.isSpotifyLinked}
          spotifyConnector={connector.spotifyConnector}
          comingSoonTiles={connector.comingSoonTiles}
          actionBusy={connector.actionBusy}
          onConnectSpotify={connector.connectSpotify}
          onDisconnectSpotify={connector.disconnectSpotify}
          onRefresh={connector.refresh}
        />

        {isSelf ? (
          <FriendsActivityCard
            rows={friends.rows}
            loading={friends.loading}
            error={friends.error}
            hasFriends={hasFriends}
            onRetry={onProfileRetry}
            onVerseNavigate={navigateToVerse}
            onPostNavigate={onPostNavigate}
          />
        ) : null}
      </div>
    </div>
  );
}
