import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import { useMain } from "../useMain.js";
import { formatShortDate, getVerseMeta, groupByCalendarDate, mergeVerseMetadata, normalizeVerseKey } from "../utils/verseVisuals.js";
import { RENDERER_COMPONENTS } from "../contracts/rendererRegistry.js";

function dedupeByKey(rows = [], keyFn = (row) => row?.id) {
  const map = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    if (key == null) continue;
    map.set(String(key), row);
  }
  return [...map.values()];
}

function statusClass(status) {
  switch (String(status || "").toLowerCase()) {
    case "active":
      return "status-active";
    case "idle":
      return "status-idle";
    case "inactive":
      return "status-inactive";
    case "dnd":
      return "status-dnd";
    default:
      return "status-offline";
  }
}

export default function ProfileSection() {
  const navigate = useNavigate();
  const {
    user,
    profileTargetUserId,
    profileReturn,
    returnFromProfile,
    openProfileForUser,
  } = useMain();

  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("content");
  const [friendsCollapsed, setFriendsCollapsed] = useState(false);
  const [friendsActivityIndex, setFriendsActivityIndex] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  const targetUserId = Number(profileTargetUserId || user?.id);
  const viewerRelation = profile?.viewerRelation || (targetUserId === Number(user?.id) ? "self" : "outsider");
  const isSelf = viewerRelation === "self";

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const loadProfile = useCallback(async ({ contentBefore = null, savedBefore = null, append = false, appendMode = "content" } = {}) => {
    if (!Number.isFinite(targetUserId)) return;
    if (!append) {
      setLoading(true);
      setError("");
    } else {
      setLoadingMore(true);
    }

    try {
      const res = await axios.get(`/rora/main/profile/${targetUserId}`, {
        params: {
          contentLimit: 24,
          savedLimit: 24,
          ...(contentBefore ? { contentBefore } : {}),
          ...(savedBefore ? { savedBefore } : {}),
        },
      });
      const next = res.data || null;

      setProfile((prev) => {
        if (!append || !prev) return next;
        if (appendMode === "content") {
          return {
            ...next,
            savedContent: prev.savedContent || next.savedContent,
            content: {
              ...(next.content || {}),
              items: dedupeByKey([...(prev.content?.items || []), ...(next.content?.items || [])], (row) => row?.id),
            },
          };
        }
        return {
          ...next,
          content: prev.content || next.content,
          savedContent: {
            ...(next.savedContent || {}),
            items: dedupeByKey([...(prev.savedContent?.items || []), ...(next.savedContent?.items || [])], (row) => row?.id || row?.contentId),
          },
        };
      });
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load profile.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [targetUserId]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    setMode("content");
    loadProfile({ append: false });
  }, [loadProfile, targetUserId]);

  const friendsActivity = useMemo(
    () => profile?.activity?.friendsActivity?.recentActivity || [],
    [profile?.activity?.friendsActivity?.recentActivity]
  );

  useEffect(() => {
    if (!isSelf || friendsActivity.length <= 1) return undefined;
    const timer = setInterval(() => {
      setFriendsActivityIndex((prev) => (prev + 1) % friendsActivity.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [friendsActivity.length, isSelf]);

  const backgroundImage = profile?.banner?.backgroundImage || profile?.banner?.bannerPicture || null;
  const counts = profile?.publicCounts || {};
  const contentItems = profile?.content?.items || [];
  const savedItems = profile?.savedContent?.items || [];
  const groupedContent = groupByCalendarDate(contentItems, (row) => row.createdAt);

  const activeFriendsActivity = friendsActivity[friendsActivityIndex] || null;

  const onLoadMore = useCallback(async () => {
    if (mode === "content") {
      const cursor = profile?.content?.nextCursor;
      if (!cursor) return;
      await loadProfile({ append: true, appendMode: "content", contentBefore: cursor });
      return;
    }

    const cursor = profile?.savedContent?.nextCursor;
    if (!cursor) return;
    await loadProfile({ append: true, appendMode: "saved", savedBefore: cursor });
  }, [loadProfile, mode, profile?.content?.nextCursor, profile?.savedContent?.nextCursor]);

  if (loading) {
    return (
      <section className="main-section main-profile-section">
        <div className="main-empty-state">
          <Loader2 size={16} className="spin" />
          <p>Loading profile...</p>
        </div>
      </section>
    );
  }

  if (error || !profile) {
    return (
      <section className="main-section main-profile-section">
        <div className="main-empty-state is-error">
          <p>{error || "Profile unavailable."}</p>
          <button type="button" onClick={() => loadProfile({ append: false })}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="main-section main-profile-section"
      style={backgroundImage ? { backgroundImage: `linear-gradient(120deg, rgba(8,10,18,0.62), rgba(8,10,18,0.88)), url(${backgroundImage})` } : undefined}
    >
      <div className="main-profile-grid">
        <div className="main-profile-content-panel">
          {profileReturn?.section && !isSelf ? (
            <button type="button" className="main-back-btn" onClick={returnFromProfile}>
              <ChevronLeft size={14} />
              Back to {profileReturn.section}
            </button>
          ) : null}

          <header className="main-profile-header">
            <img src={profile.core?.profilePicture || ""} alt={profile.core?.username || "profile"} className="main-profile-pfp" />
            <div className="main-profile-heading">
              <h2>@{profile.core?.username}</h2>
              <h3>{profile.core?.name || "Unnamed"}</h3>
              <p>{profile.core?.bio || "No bio provided."}</p>
            </div>
          </header>

          <div className="main-profile-count-row">
            <div><span>Friends</span><strong>{profile.friends?.totalCount ?? 0}</strong></div>
            <div><span>Subaccounts</span><strong>{counts.subaccountCount ?? 0}</strong></div>
            <div><span>Joined verses</span><strong>{counts.joinedVerseCount ?? 0}</strong></div>
            <div><span>Content</span><strong>{counts.contentCount ?? 0}</strong></div>
          </div>

          <div className={`main-profile-activity-row${isSelf ? " self-view" : " outsider-view"}`}>
            <article className="main-profile-activity-card">
              <h4>Verse activity</h4>
              {(profile.activity?.verseActivity?.recentActivity || []).slice(0, 3).map((row) => {
                const meta = getVerseMeta(normalizeVerseKey(row.verseKey), metaMap);
                return (
                  <p key={`va-${row.verseKey}`}>
                    {meta.displayName}: {row.eventCount} signals
                  </p>
                );
              })}
            </article>

            <article className="main-profile-activity-card">
              <h4>Connector activity</h4>
              {(profile.activity?.connectorActivity?.recentActivity || []).slice(0, 3).map((row, idx) => (
                <p key={`ca-${idx}`}>{row.summary}</p>
              ))}
            </article>

            {isSelf ? (
              <article className="main-profile-activity-card">
                <h4>Friends activity</h4>
                {activeFriendsActivity ? (
                  <>
                    <p>@{activeFriendsActivity.username}</p>
                    <span>{activeFriendsActivity.detail}</span>
                  </>
                ) : (
                  <p>No friend activity yet.</p>
                )}
              </article>
            ) : null}
          </div>

          <div className="main-profile-tabs">
            <button type="button" className={mode === "content" ? "is-active" : ""} onClick={() => setMode("content")}>
              {profile.core?.username} content
            </button>
            <button type="button" className={mode === "saved" ? "is-active" : ""} onClick={() => setMode("saved")}>
              Saved
            </button>
          </div>

          <div className="main-profile-stream">
            {mode === "content" ? (
              Object.keys(groupedContent).length === 0 ? (
                <div className="main-empty-state">
                  <p>No Main content yet.</p>
                </div>
              ) : (
                Object.entries(groupedContent).map(([dateKey, rows]) => (
                  <div key={dateKey} className="main-profile-date-group">
                    <p className="main-profile-date">{dateKey}</p>
                    {(rows || []).map((row) => (
                      <article key={`content-${row.id}`} className="main-profile-content-card">
                        <p>{row.text || "Shared media on Main."}</p>
                        <span>
                          {row.likeCount || 0} likes · {row.commentCount || 0} comments · {formatShortDate(row.createdAt)}
                        </span>
                      </article>
                    ))}
                  </div>
                ))
              )
            ) : !profile.savedContent ? (
              <div className="main-empty-state">
                <p>Saved content is private for this profile.</p>
              </div>
            ) : savedItems.length === 0 ? (
              <div className="main-empty-state">
                <p>No saved content.</p>
              </div>
            ) : (
              <div className="main-saved-grid">
                {savedItems.map((item) => {
                  const verseKey = normalizeVerseKey(item.sourceVerseKey);
                  if (verseKey) {
                    const meta = getVerseMeta(verseKey, metaMap);
                    const SavedRenderer = RENDERER_COMPONENTS.SavedVerseItemCard;
                    return (
                      <SavedRenderer
                        key={`saved-${item.id}`}
                        item={item}
                        meta={meta}
                        onOpen={() => navigate(`/verse/${verseKey}`)}
                      />
                    );
                  }
                  return (
                    <article key={`saved-main-${item.id}`} className="main-profile-content-card">
                      <p>{item.titleSnapshot || "Saved Main item"}</p>
                      <span>{formatShortDate(item.savedAt)}</span>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {(mode === "content" ? profile.content?.hasMore : profile.savedContent?.hasMore) ? (
            <button type="button" className="main-load-more" onClick={onLoadMore} disabled={loadingMore}>
              {loadingMore ? "Loading..." : "Load more"}
            </button>
          ) : null}
        </div>

        <aside className={`main-profile-friends-panel${friendsCollapsed ? " is-collapsed" : ""}`}>
          <div className="main-profile-friends-head">
            <h3><Users size={15} /> Friends</h3>
            <button type="button" onClick={() => setFriendsCollapsed((v) => !v)}>
              {friendsCollapsed ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
            </button>
          </div>

          <div className="main-profile-friends-list">
            {(profile.friends?.friends || []).map((friend) => (
              <button
                key={`friend-${friend.userId}`}
                type="button"
                className="main-profile-friend-row"
                onClick={() => openProfileForUser(friend.userId)}
              >
                <img src={friend.profilePicture || ""} alt={friend.username} />
                <span className={`main-presence-dot ${statusClass(friend.presenceStatus)}`} />
                {!friendsCollapsed ? <p>@{friend.username}</p> : null}
              </button>
            ))}
            {(profile.friends?.friends || []).length === 0 ? (
              <p className="main-muted-copy">No visible friends.</p>
            ) : null}
          </div>
        </aside>
      </div>
    </section>
  );
}
