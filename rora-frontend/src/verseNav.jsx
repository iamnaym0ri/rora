import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import { useState, useEffect, useCallback, useMemo } from "react";
import { VerseContext } from "./verseContext.js";
import axios from "./axios.jsx";
import Verse from "./Verse.jsx";

function MissingRoute({ routeKey }) {
  return (
    <div style={{ padding: "1rem" }}>
      <h3>Route not configured</h3>
      <p>
        Missing payload for <code>{routeKey}</code>. Check your verse.routes.
      </p>
    </div>
  );
}

export default function VerseNav() {
  const params = useParams(); 
  const verseName = params.verseName;

  const location = useLocation();
  const { state } = location;

  const navigate = useNavigate();

  const [rawPayload, setRawPayload] = useState(null);

  const verseIdFromState = state?.verseId;
  const [resolvedVerseId, setResolvedVerseId] = useState(null);

  useEffect(() => {
    if (verseIdFromState) {
      setResolvedVerseId(verseIdFromState);
      return;
    }

    const resolveVerse = async () => {
      try {
        const res = await axios.get(`/verses/resolve/${verseName}`);
        setResolvedVerseId(res.data.verseId);
      } catch (err) {
        console.error("Failed to resolve verseId:", err);
      }
    };

    resolveVerse();
  }, [verseIdFromState, verseName]);

  useEffect(() => {
    if (!resolvedVerseId) return;

    const fetchVerse = async () => {
      try {
        const res = await axios.post(`/verses/enter/${resolvedVerseId}`, { verseName });
        setRawPayload(res.data);
      } catch (err) {
        console.error("Failed to load verse:", err);
      }
    };

    fetchVerse();
  }, [resolvedVerseId, verseName]);

  const { verse, subAcc } = rawPayload ?? {};

  //helper functions
  const withVerseId = useCallback(
    (routePayload) => {
      if (!routePayload) return null;
      return {
        ...routePayload,
        // ensure Verse.jsx receives payload.id so it can pass verseId into blocks
        id: routePayload.id || verse?.id || resolvedVerseId,
      };
    },
    [verse?.id, resolvedVerseId]
  );

  const hasRoute = useCallback(
    (key) => Boolean(verse?.routes?.[key]),
    [verse?.routes]
  );

  const routeEl = useCallback(
    (key) => {
      const p = verse?.routes?.[key];
      if (!p) return <MissingRoute routeKey={key} />;
      return <Verse payload={withVerseId(p)} />;
    },
    [verse?.routes, withVerseId]
  );

  const nav = useCallback(
    (path, extraState = {}) => {
      navigate(path, { state: { verseId: resolvedVerseId, ...extraState } });
    },
    [navigate, resolvedVerseId]
  );

  const handleIntent = useCallback(async (intent) => {
    if (!intent?.type) {
      console.warn("Bad intent:", intent);
      return;
    }

    const payload = intent.payload || {};

    try {
      switch (intent.type) {
        // GRUNGE / AESTHETICS
        case "FOCUS_AESTHETIC": {
          const { aestheticId } = payload;
          if (!aestheticId) return console.warn("FOCUS_AESTHETIC missing aestheticId");
          nav(`aesthetic/${aestheticId}`, { aestheticId });
          break;
        }

        case "OPEN_AESTHETIC_CANVAS": {
          if (hasRoute("profile")) nav("profile");
          else nav(`profile/${subAcc?.id || "me"}`);
          break;
        }

        case "SET_AESTHETIC_FILTER": {
          // Route-level filter state (blocks can read via useLocation() later if you want)
          nav("feed", { aestheticFilter: payload.aestheticId || null });
          break;
        }

        case "APPLY_AESTHETIC_SUGGESTION": {
          // Persist later; for now bounce user to canvas so it feels “applied”
          // await axios.post(`/verses/aesthetic/suggestion/apply`, { verseId: resolvedVerseId, ...payload });
          if (hasRoute("profile")) nav("profile", { appliedSuggestion: payload.suggestionId });
          else nav("feed", { appliedSuggestion: payload.suggestionId });
          break;
        }

        case "CANVAS_ADD_ITEM_REQUEST": {
          // Optional future: open overlay route
          // For now: go to feed with section context
          nav("feed", { canvasAddSectionId: payload.sectionId });
          break;
        }

        case "CANVAS_REMOVE_ITEM_REQUEST": {
          // Optional persist later
          // await axios.post(`/verses/canvas/remove`, { verseId: resolvedVerseId, ...payload });
          nav("profile", { canvasRemove: payload });
          break;
        }

        case "OPEN_PROFILE": {
          const { userId } = payload;
          if (!userId) return console.warn("OPEN_PROFILE missing userId");

          // If user is self, prefer /profile route if it exists
          if ((subAcc?.id && userId === subAcc.id) && hasRoute("profile")) {
            nav("profile");
          } else {
            nav(`profile/${userId}`, { userId });
          }
          break;
        }

        case "OPEN_MESSAGES": {
          nav("messages", payload);
          break;
        }

        case "OPEN_THREAD": {
          const { threadId } = payload;
          if (!threadId) return console.warn("OPEN_THREAD missing threadId");
          nav("messages", { threadId });
          break;
        }

        // FEED / POSTS
        case "OPEN_FEED_ITEM": {
          const { itemType, itemId } = payload;
          nav("feed", { focusItem: { itemType, itemId } });
          break;
        }

        case "OPEN_POST": {
          // future route: post/:id
          nav("feed", { focusPostId: payload.postId || payload.itemId });
          break;
        }

        case "OPEN_COMMENTS": {
          nav("feed", { openCommentsFor: payload.postId });
          break;
        }

        case "OPEN_CHAT_ROOM": {
          const { channelKey, label } = payload;
          if (!channelKey) return console.warn("OPEN_CHAT_ROOM missing channelKey");
          // route to messages, pass which room to open
          nav("messages", { chatRoom: { channelKey, label } });
          break;
        }

        case "SHARE_POST": {
          const postId = payload.postId;
          if (!postId) return console.warn("SHARE_POST missing postId");

          const shareUrl = `${window.location.origin}/verse/${verseName}/feed#post-${postId}`;

          if (navigator.share) {
            await navigator.share({ title: "Rora", text: "Check this out", url: shareUrl });
          } else if (navigator.clipboard) {
            await navigator.clipboard.writeText(shareUrl);
          }
          break;
        }

        case "SEND_CHAT_MESSAGE": {
          // ChatBlock already sends; optionally persist analytics or create missing thread
          // await axios.post(`/verses/chat/intent`, { verseId: resolvedVerseId, ...payload });
          break;
        }

        case "CREATE_THREAD": {
          // Optional: centralize thread creation later
          // await axios.post(`/verses/chat/thread`, { verseId: resolvedVerseId, ...payload });
          break;
        }

        case "OPEN_NEWS_ITEM": {
          if (hasRoute("news")) nav("news", { newsItemId: payload.itemId });
          else nav("feed", { newsItemId: payload.itemId });
          break;
        }

        case "OPEN_EXTERNAL": {
          const { url } = payload;
          if (!url) return console.warn("OPEN_EXTERNAL missing url");
          window.open(url, "_blank", "noopener,noreferrer");
          break;
        }

        case "UPDATE_VERSE_PREF": {
          const { key, value } = payload;
          if (!key) return console.warn("UPDATE_VERSE_PREF missing key");

          try {
            await axios.post(`/verses/prefs`, { verseId: resolvedVerseId, key, value });
          } catch (_) {}

          break;
        }

        case "SUBSCRIBE_VERSE": {
          try {
            await axios.post(`/verses/subscribe`, { verseId: resolvedVerseId, tier: payload.tier });
          } catch (_) {}
          break;
        }

        case "OPEN_TOS": {
          // nav("tos")
          break;
        }

        case "EXIT_VERSE": {
          console.log("Verse Exited!");
          navigate("/app"); 
          break;
        }

        case "MARK_ACTIVITY_READ": {
          try {
            await axios.post(`/verses/activity/read`, { verseId: resolvedVerseId, activityId: payload.activityId });
          } catch (_) {}
          break;
        }

        case "OPEN_ACTIVITY_TARGET": {
          const { targetType, targetId } = payload;

          // route based on target type
          if (targetType === "profile") return nav(`profile/${targetId}`, { userId: targetId });
          if (targetType === "aesthetic") return nav(`aesthetic/${targetId}`, { aestheticId: targetId });
          if (targetType === "messages") return nav("messages", { threadId: targetId });
          if (targetType === "news") {
            if (hasRoute("news")) return nav("news", { newsItemId: targetId });
            return nav("feed", { newsItemId: targetId });
          }

          // default fallback
          nav("feed", { activityTarget: { targetType, targetId } });
          break;
        }

        // ANIME
        case "SET_ANIME_TASTE": {
          // Persist taste; then go feed
          try {
            await axios.post(`/verses/anime/taste`, { verseId: resolvedVerseId, ...payload });
          } catch (_) {}
          nav("feed", { tasteUpdated: true });
          break;
        }

        case "OPEN_SERIES":
        case "OPEN_SERIES_FEED":
        case "OPEN_SERIES_CHAT": {
          const { seriesId } = payload;
          if (!seriesId) return console.warn(`${intent.type} missing seriesId`);

          // If you created dedicated series route payload in DB, use it
          if (hasRoute("series")) {
            nav(`series/${seriesId}`, { seriesId, seriesMode: intent.type });
          } else {
            // fallback to feed with state
            nav("feed", { seriesId, seriesMode: intent.type });
          }
          break;
        }

        case "OPEN_WATCHLIST": {
          if (hasRoute("watchlist")) nav("watchlist");
          else nav("profile");
          break;
        }

        case "OPEN_WATCH_ENTRY": {
          // route watchlist/:id
          nav("profile", { watchEntryId: payload.entryId });
          break;
        }

        case "WATCHLIST_UPDATE_STATUS": {
          try {
            await axios.post(`/verses/anime/watchlist/status`, { verseId: resolvedVerseId, ...payload });
          } catch (_) {}
          break;
        }

        case "OPEN_ART_ITEM": {
          if (hasRoute("art")) nav("art", { artId: payload.artId });
          else nav("profile", { artId: payload.artId });
          break;
        }

        case "PIN_ART_ITEM": {
          try {
            await axios.post(`/verses/anime/art/pin`, { verseId: resolvedVerseId, artId: payload.artId });
          } catch (_) {}
          break;
        }

        // TECH
        case "SET_TECH_INTERESTS": {
          try {
            await axios.post(`/verses/tech/interests`, { verseId: resolvedVerseId, ...payload });
          } catch (_) {}
          nav("feed", { techInterestsUpdated: true });
          break;
        }

        case "SET_TECH_LEVEL": {
          try {
            await axios.post(`/verses/tech/level`, { verseId: resolvedVerseId, ...payload });
          } catch (_) {}
          nav("feed", { techLevelUpdated: true });
          break;
        }

        case "OPEN_TECH_PROJECT": {
          const { projectId } = payload;
          if (!projectId) return console.warn("OPEN_TECH_PROJECT missing projectId");
          if (hasRoute("project")) nav(`project/${projectId}`, { projectId });
          else nav("feed", { projectId });
          break;
        }

        case "CREATE_TECH_PROJECT": {
          if (hasRoute("project")) nav("project/new");
          else nav("feed", { createProject: true });
          break;
        }

        case "OPEN_TECH_ITEM": {
          nav("feed", { techItemId: payload.itemId });
          break;
        }

        case "CREATE_TECH_ITEM": {
          nav("feed", { createTechItem: true });
          break;
        }

        // GRUNGE EXTRA
        case "OPEN_GRUNGE_BOARD": {
          const { filter = null, variant } = payload || {};
          if (hasRoute("board")) nav("board", { boardFilter: filter, boardVariant: variant });
          else nav("feed", { boardFilter: filter, boardVariant: variant });
          break;
        }

        case "SET_FEED_LANE": {
          // keep user on feed, just update routeState
          nav("feed", { feedLane: payload.lane || null });
          break;
        }

        case "OPEN_ACTIVITY_OVERLAY": {
          // preferred: set routeState.overlay = { type:"activity" }
          nav("feed", { overlay: { type: "activity" } });
          break;
        }
        case "OPEN_VERSE_SETTINGS": {
          if (hasRoute("settings")) nav("settings");
          else nav("feed", { openSettings: true });
          break;
        }
        
        default:
          console.warn("Unknown intent:", intent);
      }
    } catch (e) {
      console.error("Intent handler failed:", intent, e);
    }
  }, [nav, hasRoute, resolvedVerseId, verseName, subAcc?.id, navigate]);

  // Provide params + location state to blocks if needed later
  const ctxValue = useMemo(() => ({
    verseName,
    verseId: resolvedVerseId,
    userSubAccount: subAcc,
    navigate,
    emitIntent: handleIntent,
    routeParams: params,
    routeState: state,
  }), [verseName, resolvedVerseId, subAcc, navigate, handleIntent, params, state]);

  if (!rawPayload) return <div>Entering verse…</div>;

  return (
    <VerseContext.Provider value={ctxValue}>
      <Routes>
        <Route path="/" element={<Navigate to="feed" />} />

        {/* Base */}
        <Route path="feed" element={routeEl("feed")} />
        <Route path="messages" element={routeEl("messages")} />

        {/* Profile: allow BOTH self and other users */}
        <Route path="profile" element={routeEl("profile")} />
        <Route path="profile/:id" element={routeEl("profile")} />

        {/* Grunge focused aesthetic */}
        <Route path="aesthetic/:id" element={hasRoute("aesthetic") ? routeEl("aesthetic") : <div>Focused Aesthetic View</div>} />

        {/* Optional: if these exist in DB, they will work immediately */}
        <Route path="news" element={routeEl("news")} />
        <Route path="watchlist" element={routeEl("watchlist")} />
        <Route path="art" element={routeEl("art")} />
        <Route path="board" element={routeEl("board")} />

        {/* Series / projects with params (payload must exist under these keys to be meaningful) */}
        <Route path="series/:seriesId" element={routeEl("series")} />
        <Route path="project/:projectId" element={routeEl("project")} />
        <Route path="project/new" element={routeEl("project")} />
      </Routes>
    </VerseContext.Provider>
  );
}
