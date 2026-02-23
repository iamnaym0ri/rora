import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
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

  // Local UI state (NOT URL navigation). This is what you wanted "setRouteState" to be.
  const [routeState, setRouteState] = useState(() => state || {});
  const [subAccState, setSubAccState] = useState(null);
  const routeStateRef = useRef(routeState);

  // Keep local routeState in sync when navigation updates location.state
  useEffect(() => {
    if (state && typeof state === "object") {
      setRouteState((s) => ({ ...s, ...state }));
    }
  }, [state]);

  useEffect(() => {
    routeStateRef.current = routeState;
  }, [routeState]);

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
        console.error("Failed to load shi:", err);
        console.log("resolvedVerseId:",resolvedVerseId)
        console.log(verseName);
      }
    };

    fetchVerse();
  }, [resolvedVerseId, verseName]);

  const { verse, subAcc } = rawPayload ?? {};

  // ── Verse settings (theme, accent, feed defaults, etc.) ──
  const [verseSettings, setVerseSettings] = useState({});

  const fetchVerseSettings = useCallback(async () => {
    if (!resolvedVerseId) return;
    const vt =
      subAccState?.versetype ||
      verseName ||
      "aesthetics";
    try {
      const r = await axios.get("/verses/settings", { params: { verseType: vt } });
      setVerseSettings(r?.data?.settings ?? {});
    } catch (_) {
      // settings are optional; silently fall back to defaults
    }
  }, [resolvedVerseId, subAccState?.versetype, verseName]);

  // Fetch settings once the verse payload is ready
  useEffect(() => {
    if (rawPayload) fetchVerseSettings();
  }, [rawPayload, fetchVerseSettings]);

  // Re-fetch when subAccState changes (e.g. after settingsBlock save)
  useEffect(() => {
    if (subAccState) fetchVerseSettings();
  }, [subAccState, fetchVerseSettings]);

  useEffect(() => {
    if (subAcc) setSubAccState(subAcc);
  }, [subAcc]);

  const subAccnt = subAccState;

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
    (subpath = "", extraState = {}) => {
      const merged = {
        ...routeStateRef.current,
        verseId: resolvedVerseId,
        ...extraState,
      };

      // If caller passes an absolute path, honor it
      if (typeof subpath === "string" && subpath.startsWith("/")) {
        navigate(subpath, { state: merged });
        return;
      }

      const clean = String(subpath || "").replace(/^\/+/, "");
      const next = clean ? `/verse/${verseName}/${clean}` : `/verse/${verseName}`;
      navigate(next, { state: merged });
    },
    [navigate, resolvedVerseId, verseName]
  );

  const applyUpdatedSubAcc = (res) => {
    const next = res?.data?.subAcc;
    if (next) setSubAccState(next);
  };

  const stripEphemeral = (s) => {
    const { overlayOverride, overlay, ...rest } = s || {};
    return rest;
  };

  const patchState = useCallback(
    (extraState = {}) => {
      const merged = {
        ...stripEphemeral(routeStateRef.current),
        verseId: resolvedVerseId,
        ...extraState,
      };

      // ✅ update local state immediately (Verse.jsx uses this)
      routeStateRef.current = merged;
      setRouteState(merged);

      // ✅ also persist into location.state (optional but consistent)
      navigate(".", { replace: true, state: merged, relative: "path" });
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
          else nav(`profile/${subAccnt?.id || "me"}`);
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

        case "OPEN_PROFILE": {
          const userId = payload.userId ?? subAccnt?.id ?? null;

          setRouteState((s) => ({
            ...s,
            regionOverride: {
              ...(s.regionOverride || {}),
              right: {
                type: "aestheticProfile",
                shell: { title: "Profile", chrome: "card", pad: "md" },
                props: { ui: { showClose: true }, data: { userId } },
              },
            },
          }));
          break;
        }

        case "OPEN_PROFILE_EXPANDED": {
          const {
            subAccId = null,
            tab = "posts",
            focus = null, // { kind: "board" | "post" | "tweet" | "tagged", id }
            identity = null,
            boards = [],
            posts = [],
            tweets = [],
            tagged = [],
          } = payload || {};

          setRouteState((s) => ({
            ...s,
            overlayOverride: {
              type: "aestheticProfileExpanded", // <- must match blockPayload key
              shell: {
                variant: "modal",
                width: "60vw",
                maxWidth: "96vw",
                height: "min(88vh, 900px)",
                maxHeight: "88vh",
              },
              props: {
                subAccId,
                tab,
                focus,
                identity,
                boards,
                posts,
                tweets,
                tagged,
              },
            },
          }));
          break;
        }

        case "PROFILE_EXPANDED_GO_TO_POST": {
          const postId = payload?.postId;
          if (!postId) return console.warn("PROFILE_EXPANDED_GO_TO_POST missing postId");

          setRouteState((s) => {
            const verseType =
              payload?.verseType || s.activeVerseType || s.verseType || "aesthetics";

            const ro = { ...(s.regionOverride || {}) };
            const center = ro.center;

            // If postFocus is already open, reuse/swap
            if (center?.type === "postFocus") {
              ro.center = {
                ...center,
                key: `pf-${postId}`,
                props: {
                  ...(center.props || {}),
                  data: {
                    ...((center.props && center.props.data) || {}),
                    postId,
                    verseType,
                  },
                },
              };

              return {
                ...s,
                overlayOverride: null,
                postFocus: { ...(s.postFocus || {}), postId, verseType },
                regionOverride: ro,
              };
            }

            const prevCenter = center || null;

            ro.center = {
              type: "postFocus",
              key: `pf-${postId}`,
              shell: { title: "", chrome: "surface", pad: "none" },
              props: {
                data: { postId, verseType },
                ui: { title: "Post" },
                behavior: {
                  verseType,
                  endpoints: {
                    getPost: "/verses/feed/item",
                    toggleLike: "/verses/posts/:postId/like",
                    getComments: "/verses/posts/:postId/comments",
                    addComment: "/verses/posts/:postId/comments",
                  },
                },
              },
            };

            return {
              ...s,
              overlayOverride: null,
              postFocus: { postId, verseType, openedAt: Date.now() },
              prevCenterOverrideBeforePostFocus: prevCenter,
              regionOverride: ro,
            };
          });

          break;
        }

        case "CLOSE_PROFILE_PANEL": {
          setRouteState((s) => {
            const next = { ...(s || {}) };
            const ro = { ...(next.regionOverride || {}) };
            delete ro.right;
            next.regionOverride = ro;
            return next;
          });
          break;
        }

        case "OPEN_DISCOVER_ROOMS": {
          setRouteState((s) => ({
            ...s,
            regionOverride: {
              ...(s.regionOverride || {}),
              right: {
                type: "discoverRooms",
                shell: { title: "Discover Rooms", chrome: "card", pad: "md" },
                props: {},
              },
            },
          }));
          break;
        }

        case "CLOSE_DISCOVER_ROOMS": {
          setRouteState((s) => {
            const next = { ...(s.regionOverride || {}) };
            delete next.right;
            return { ...s, regionOverride: next };
          });
          break;
        }

        case "SAVE_JOINED_ROOMS":
        case "SAVE_CHATROOMS": {
          const rooms = Array.isArray(payload.rooms) ? payload.rooms : [];

          try {
            const res = await axios.patch(`/verses/aesthetic/chatrooms`, { rooms });
            applyUpdatedSubAcc(res);
          } catch (e) {
            console.error("SAVE_JOINED_ROOMS failed:", e);
          }

          // close discover panel (right override)
          setRouteState((s) => {
            const next = { ...(s || {}) };
            const ro = { ...(next.regionOverride || {}) };
            delete ro.right;
            next.regionOverride = ro;
            return next;
          });

          break;
        }

        case "REMOVE_CHATROOM":
        case "REMOVE_JOINED_ROOM": {
          const roomKey = payload.roomKey || payload.key;
          if (!roomKey) return console.warn("REMOVE_CHATROOM missing roomKey");

          try {
            const res = await axios.post(`/verses/aesthetic/chatrooms/remove`, { roomKey });
            applyUpdatedSubAcc(res);
          } catch (e) {
            console.error("REMOVE_CHATROOM failed:", e);
          }
          break;
        }

        case "OPEN_ROOM_GATE": {
          const room = payload.room;
          if (!room?.key) return;

          setRouteState((s) => ({
            ...s,
            overlayOverride: {
              type: "roomRulesOverlay",
              shell: { width: "520px", height: "fit-content" },
              props: { room },
            },
          }));
          console.log("complete case!");
          break;
        }

        case "CLOSE_OVERLAY": {
          patchState({ overlayOverride: null });
          break;
        }

        case "ENTER_CHAT_ROOM": {
          const channelKey = payload.channelKey;
          const label = payload.label || channelKey;

          if (!channelKey) return;

          setRouteState((s) => {
            const verseType =
              payload.verseType || s.activeVerseType || s.verseType || "aesthetics";

            return {
              ...s,
              overlayOverride: null,
              activeRoomKey: channelKey,

              regionOverride: {
                ...(s.regionOverride || {}),

                left: {
                  type: "chatroomMembers",
                  shell: { title: "Members", chrome: "surface", pad: "none" },
                  props: {
                    data: { channelKey, verseType },
                    ui: { title: "Active", subtitle: `#${label}` },
                    behavior: { channelKey, verseType, pollMs: 3000, heartbeatMs: 20000, windowSec: 60, limit: 80 },
                  },
                },

                center: {
                  type: "chat",
                  shell: { title: label, chrome: "surface", pad: "none" },
                  props: {
                    data: { channelKey, verseType, kind: "room" },
                    ui: { title: label, showLeave: true },
                    behavior: { kind: "room", channelKey, verseType, autoFetch: true, pollMs: 2500 },
                  },
                },
              },
            };
          });

          break;
        }

        case "LEAVE_CHAT_ROOM": {
          setRouteState((s) => {
            const next = { ...(s.regionOverride || {}) };

            // remove room UI
            delete next.center;
            delete next.left; 

            return {
              ...s,
              regionOverride: next,
              activeRoomKey: null,
            };
          });
          break;
        }

        case "OPEN_PRIVATE_MESSAGES": {
          setRouteState((s) => {
            const prev = s?.regionOverride || {};

            return {
              ...s,
              chatMode: "dm",
              prevRegionOverrideBeforeDM: prev,
              prevActiveRoomKey: s?.activeRoomKey || null,

              activeRoomKey: "__pm__",
              activeDmThreadId: null,

              regionOverride: {
                ...prev,
                left: {
                  type: "dmThreads",
                  shell: { title: "Messages", chrome: "card", pad: "none" },
                  props: { ui: { title: "Messages", subtitle: "Select a chat" } },
                },
                center: {
                  type: "dmEmpty",
                  shell: { title: "", chrome: "surface", pad: "none" },
                  props: { ui: { title: "No chat selected", subtitle: "Pick a conversation on the left." } },
                },
              },
            };
          });
          break;
        }

        case "CLOSE_PRIVATE_MESSAGES": {
          setRouteState((s) => {
            const restored = s?.prevRegionOverrideBeforeDM || (s?.regionOverride || {});
            const next = { ...s };

            next.chatMode = null;
            next.activeDmThreadId = null;
            next.activeRoomKey = s?.prevActiveRoomKey || null;

            delete next.prevRegionOverrideBeforeDM;
            delete next.prevActiveRoomKey;

            next.regionOverride = restored;
            return next;
          });
          break;
        }

        case "OPEN_DM_THREAD": {
          const { threadId, label } = payload;
          if (!threadId) return console.warn("OPEN_DM_THREAD missing threadId");

          setRouteState((s) => ({
            ...s,
            chatMode: "dm",
            activeDmThreadId: threadId,

            regionOverride: {
              ...(s.regionOverride || {}),
              center: {
                type: "chat",
                shell: { title: label || "Messages", chrome: "surface", pad: "none" },
                props: {
                  ui: { title: label || "Messages", showLeave: false }, // important
                  behavior: {
                    kind: "dm",
                    threadId,
                    autoFetch: true,
                    verseType: "aesthetics",
                  },
                },
              },
            },
          }));
          break;
        }

        case "LEAVE_DM_THREAD": {
          setRouteState((s) => ({
            ...s,
            activeDmThreadId: null,
            regionOverride: {
              ...(s.regionOverride || {}),
              center: {
                type: "dmEmpty",
                shell: { title: "", chrome: "surface", pad: "none" },
                props: { ui: { title: "No chat selected", subtitle: "Pick a conversation on the left." } },
              },
            },
          }));
          break;
        }

        case "OPEN_USER_OVERLAY": {
          const { subAccId, verseType } = payload;
          if (!subAccId) return;
          
          setRouteState((s) => ({
            ...s,
            overlayOverride: {
              type: "userDisplay",
              shell: {
                variant: "modal",
                width: "60vw",
                maxWidth: "96vw",
                height: "min(88vh, 900px)",
                maxHeight: "88vh",
              },
              props: { subAccId, verseType },
            },
          }));
          break;
        }
        
        // POST FOCUS (center override only)

        case "OPEN_POST_FOCUS":
        case "OPEN_POST": {
          const postId = payload.postId || payload.itemId;
          const initialLeftView = payload.initialLeftView || null;
          if (!postId) return console.warn("OPEN_POST_FOCUS missing postId");

          setRouteState((s) => {
            const verseType =
              payload.verseType || s.activeVerseType || s.verseType || "aesthetics";

            const ro = { ...(s.regionOverride || {}) };
            const center = ro.center;

            // ✅ If PostFocus is already open, just swap the post
            if (center?.type === "postFocus") {
              ro.center = {
                ...center,
                key: `pf-${postId}`,
                props: {
                  ...(center.props || {}),
                  data: {
                    ...((center.props && center.props.data) || {}),
                    postId,
                    verseType,
                    initialLeftView,
                  },
                },
              };

              return {
                ...s,
                overlayOverride: null,
                postFocus: { ...(s.postFocus || {}), postId, verseType },
                regionOverride: ro,
              };
            }

            const prevCenter = center || null;

            ro.center = {
              type: "postFocus",
              key: `pf-${postId}`,
              shell: { title: "", chrome: "surface", pad: "none" },
              props: {
                data: { postId, verseType, initialLeftView },
                ui: { title: "Aesthetic Feed" },
                behavior: {
                  verseType,
                  endpoints: {
                    getPost: "/verses/feed/item",
                    getRelated: null,
                    toggleLike: "/verses/posts/:postId/like",
                    getComments: "/verses/posts/:postId/comments",
                    addComments: "/verses/posts/:postId/comments",
                  },
                },
              },
            };

            return {
              ...s,
              overlayOverride: null,
              postFocus: { postId, verseType, openedAt: Date.now() },
              prevCenterOverrideBeforePostFocus: prevCenter,
              regionOverride: ro,
            };
          });

          break;
        }

        case "CLOSE_POST_FOCUS": {
          setRouteState((s) => {
            const ro = { ...(s.regionOverride || {}) };

            const prevCenter = s?.prevCenterOverrideBeforePostFocus || null;
            if (prevCenter) ro.center = prevCenter;
            else delete ro.center;

            const next = {
              ...s,
              regionOverride: ro,
              postFocus: null,
            };

            delete next.prevCenterOverrideBeforePostFocus;
            return next;
          });

          break;
        }

        // Clicking a related post while PostFocus is open
        case "POSTFOCUS_OPEN_POST": {
          const postId = payload.postId || payload.itemId;
          if (!postId) return console.warn("POSTFOCUS_OPEN_POST missing postId");

          setRouteState((s) => {
            const verseType =
              payload.verseType ||
              s?.postFocus?.verseType ||
              s.activeVerseType ||
              s.verseType ||
              "aesthetics";

            const ro = { ...(s.regionOverride || {}) };
            const center = ro.center;

            if (center?.type === "postFocus") {
              ro.center = {
                ...center,
                props: {
                  ...(center.props || {}),
                  data: {
                    ...((center.props && center.props.data) || {}),
                    postId,
                    verseType,
                  },
                },
              };
            }

            return {
              ...s,
              postFocus: { ...(s.postFocus || {}), postId, verseType },
              regionOverride: ro,
            };
          });

          break;
        }

        case "SET_AESTHETIC_FILTER": {
          const next = payload?.aestheticId ?? null;

          const cur = routeStateRef.current || {};
          let extra = {};
          let ro = { ...(cur.regionOverride || {}) };

          //explore teardown
          const center0 = ro?.center || null;
          const exploreOpen =
            center0?.type === "explore" || center0?.type === "aestheticExplore";

          if (exploreOpen) {
            const prev = cur?.prevCenterOverrideBeforeExplore || null;
            if (prev) ro.center = prev;
            else delete ro.center;

            extra.prevCenterOverrideBeforeExplore = null; 
          }

          //postFocus override
          const center1 = ro?.center || null; 
          const postFocusOpen = center1?.type === "postFocus" || !!cur?.postFocus;

          if (postFocusOpen) {
            const prevCenter = cur?.prevCenterOverrideBeforePostFocus || null;
            if (prevCenter) ro.center = prevCenter;
            else delete ro.center;

            extra.postFocus = null;
            extra.prevCenterOverrideBeforePostFocus = null; 
          }

          if (exploreOpen || postFocusOpen) {
            extra.regionOverride = ro;
          }

          if (hasRoute("feed")) {
            patchState({ ...extra, aestheticFilter: next, feedSeed: null });
          } else {
            nav("feed", { ...extra, aestheticFilter: next, feedSeed: null });
          }
          break;
        }

        case "SET_FEED_SEED": {
          const current = routeStateRef.current || {};

          // start from current, apply seed
          let next = {
            ...current,
            verseId: resolvedVerseId,
            feedSeed: payload?.seed || null,
            aestheticFilter: null,
          };

          // ✅ if PostFocus is active, tear it down
          const center = next?.regionOverride?.center;
          const postFocusOpen = center?.type === "postFocus" || !!next?.postFocus;

          if (postFocusOpen) {
            const ro = { ...(next.regionOverride || {}) };
            const prevCenter = next?.prevCenterOverrideBeforePostFocus || null;

            if (prevCenter) ro.center = prevCenter;
            else delete ro.center;

            next = {
              ...next,
              regionOverride: ro,
              postFocus: null,
              prevCenterOverrideBeforePostFocus: null, // IMPORTANT: null, not delete (because shallow merges)
            };
          }

          // ✅ commit
          routeStateRef.current = next;
          setRouteState(next);
          navigate(".", { replace: true, state: next, relative: "path" });

          break;
        }


        case "CLEAR_FEED_SEED": {
          patchState({ feedSeed: null });
          break;
        }

        case "OPEN_POST_MODAL": {
          const {
            mode = "create",        // "create" | "edit"
            postId = null,          // if edit
            seed = null,            // optional: { title, seedText, seedTags }
            presetAesthetic = null, // optional: "grunge" etc
          } = payload || {};

          setRouteState((s) => ({
            ...s,
            overlayOverride: {
              type: "postCuration",
              shell: {
                width: "860px",
                maxWidth: "96vw",
                maxHeight: "90vh",
              },
              props: {
                data: { mode, postId, seed, presetAesthetic },
                ui: { title: mode === "edit" ? "Edit post" : "Create post" },
                behavior: {
                  verseType: payload?.verseType || s.activeVerseType || s.verseType || "aesthetics",
                  // You can override these later without rewriting the block
                  createEndpoint: "/verses/aesthetic/posts/create",
                  updateEndpoint: "/verses/aesthetic/posts/update",
                  fetchEndpoint: "/verses/aesthetic/posts/get",
                  maxFiles: 10,
                },
              },
            },
          }));

          break;
        }

        case "POST_CREATED": {
          patchState({
            feedNonce: Date.now(),
            lastCreatedPostId: payload?.postId || null,
            overlayOverride: null,
          });
          break;
        }

        case "OPEN_EXPLORE": {
          setRouteState((s) => {
            const ro = { ...(s.regionOverride || {}) };
            const center = ro.center || null;

            // already open
            if (center?.type === "aestheticExplore") return s;

            // if PostFocus is open, tear it down first (same logic you use elsewhere)
            const postFocusOpen = center?.type === "postFocus" || !!s?.postFocus;
            let restoredCenter = center;

            if (postFocusOpen) {
              restoredCenter = s?.prevCenterOverrideBeforePostFocus || null;

              if (restoredCenter) ro.center = restoredCenter;
              else delete ro.center;
            }

            // store previous center so we can restore on close
            const prevCenterForExplore = postFocusOpen ? restoredCenter : center;

            return {
              ...s,
              // clean up postFocus if it was open
              ...(postFocusOpen
                ? { postFocus: null, prevCenterOverrideBeforePostFocus: null }
                : {}),

              prevCenterOverrideBeforeExplore: prevCenterForExplore,

              regionOverride: {
                ...ro,
                center: {
                  type: "explore",
                  shell: { title: "", chrome: "surface", pad: "none" },
                  props: {
                    data: {},
                    ui: { title: "Explore" },
                    behavior: { verseType: "aesthetics" },
                  },
                },
              },
            };
          });

          break;
        }

        case "CLOSE_EXPLORE": {
          setRouteState((s) => {
            const ro = { ...(s.regionOverride || {}) };
            const prev = s?.prevCenterOverrideBeforeExplore || null;

            if (prev) ro.center = prev;
            else delete ro.center;

            const next = { ...s, regionOverride: ro };
            delete next.prevCenterOverrideBeforeExplore;
            return next;
          });

          break;
        }

        case "OPEN_ACTIVITY_OVERLAY": {
          const rect = intent?.anchorRect || null;

          setRouteState((prev) => ({
            ...prev,
            overlayOverride: {
              type: "activity",              
              shell: {
                variant: "popover",
                backdrop: "none",
                width: "650px",
                height: "430px",
                anchorRect: rect,
                offset: 5,
                nudgeX: 15,  
                nudgeY: 60,  
              },
              props: {
                verseType: prev?.verseType || "aesthetics",
              },
            },
          }));
          return;
        }

        case "OPEN_VERSE_SETTINGS": {
          const sectionId =
            intent?.payload?.sectionId ||
            intent?.payload?.section ||
            routeState?.settings?.section ||
            "general";

          // remember where we came from so CLOSE can go back
          const backTo = location.pathname;

          nav("settings", {
            settings: { ...(routeState?.settings || {}), section: String(sectionId) },
            settingsReturnTo: backTo,
          });
          break;
        }

        case "OPEN_VERSE_SETTINGS_SECTION": {
          const sectionId = String(
            intent?.payload?.sectionId || intent?.payload?.section || ""
          );
          if (!sectionId) break;

          patchState({
            settings: { ...(routeState?.settings || {}), section: sectionId },
          });
          break;
        }

        case "CLOSE_VERSE_SETTINGS": {
          const backTo = routeState?.settingsReturnTo;

          const nextState = { ...(routeState || {}) };
          delete nextState.settingsReturnTo;
          delete nextState.settings;

          if (typeof backTo === "string" && backTo.length > 0) {
            navigate(backTo, { replace: true, state: nextState });
          } else {
            nav("feed", nextState);
          }
          break;
        }

        case "OPEN_BOARD_CREATION": {
          const subAccId =
            intent?.payload?.subAccId ||
            state?.userSubAccount?.id ||
            null;

          const verseType =
            intent?.payload?.verseType ||
            state?.verseName ||
            "aesthetics";

          patchState({
            overlayOverride: {
              type: "boardCreation", // <- register in blockPayload
              shell: {
                variant: "modal",
                width: "640px",
                maxWidth: "92vw",
                height: "min(760px, 88vh)",
                maxHeight: "88vh",
                backdrop: "blur",
              },
              props: {
                subAccId,
                verseType,
              },
            },
          });
          return;
        }

        case "BOARD_CREATED":
        case "BOARD_CONTENT_UPDATED": {
          // Broadcast board mutations (create/delete/add/remove) to interested blocks.
          const cur = routeStateRef.current || {};
          const nextBoardsNonce = Number(cur.profileBoardsNonce || 0) + 1;
          const nextMutationNonce = Number(cur.boardMutationNonce || 0) + 1;

          patchState({
            profileBoardsNonce: nextBoardsNonce,
            boardMutationNonce: nextMutationNonce,
          });
          return;
        }

        default:
          console.warn("Unknown Intent:", intent);
      }
    } catch (e) {
      console.error("Intent handler failed:", intent, e);
    }
  }, [nav, hasRoute, resolvedVerseId, verseName, subAccnt?.id, navigate, setSubAccState]);

  // Provide params + location state to blocks if needed later
  const ctxValue = useMemo(() => ({
    verseName,
    verseId: resolvedVerseId,
    userSubAccount: subAccnt,
    navigate,
    emitIntent: handleIntent,
    routeParams: params,
    routeState,
    setRouteState,
    verseSettings,
    refetchVerseSettings: fetchVerseSettings,
  }), [verseName, resolvedVerseId, subAccnt, navigate, handleIntent, params, routeState, setRouteState, verseSettings, fetchVerseSettings]);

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

        {/*Settings */}
        <Route path="settings" element={routeEl("settings")} />
      </Routes>
    </VerseContext.Provider>
  );
}
