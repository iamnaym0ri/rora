import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import toast from "react-hot-toast";
import { VerseContext } from "./verseContext.js";
import axios from "./axios.jsx";
import Verse from "./Verse.jsx";
import { isVerseRouteAuthorized } from "./main/utils/verseAvailability.js";
import { getSafeNavigationTarget, parseAllowedOrigins, toClientPath } from "./main/utils/safeNavigation.js";
import "./verseNav.css";

const VERSE_LOADING_NAME_MAP = Object.freeze({
  aesthetics: "Aesthetic",
  tech: "Tech",
  anime: "Anime",
  car: "Car",
});

const VERSE_LOADING_STYLE_CLASS_MAP = Object.freeze({
  aesthetics: "is-aesthetics",
  tech: "is-tech",
  anime: "is-anime",
  car: "is-car",
});

function toLoadingVerseName(rawVerseName) {
  const key = String(rawVerseName || "").trim().toLowerCase();
  if (!key) return "Verse";
  if (VERSE_LOADING_NAME_MAP[key]) return VERSE_LOADING_NAME_MAP[key];
  return `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
}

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
  const normalizedVerseName = String(verseName || "").trim().toLowerCase();
  const verseRouteUnauthorized = Boolean(normalizedVerseName) && !isVerseRouteAuthorized(normalizedVerseName);

  const location = useLocation();
  const { state } = location;

  // Local UI state (NOT URL navigation). This is what you wanted "setRouteState" to be.
  const [routeState, setRouteState] = useState(() => state || {});
  const [subAccState, setSubAccState] = useState(null);
  const routeStateRef = useRef(routeState);
  const focusPostIntentHandledRef = useRef("");
  const dmThreadIntentHandledRef = useRef("");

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

  useEffect(() => {
    if (!verseRouteUnauthorized) return;
    toast.error("Cant enter, in development", { id: "verse-unauthorized" });
    navigate("/app", { replace: true });
  }, [navigate, verseRouteUnauthorized]);

  if (verseRouteUnauthorized) return null;

  const queryFromUrl = useMemo(() => {
    const query = new URLSearchParams(location.search || "");
    return {
      focusPostId: String(query.get("focusPostId") || "").trim(),
      surface: String(query.get("surface") || "").trim().toLowerCase(),
      threadId: String(query.get("threadId") || "").trim(),
    };
  }, [location.search]);
  const focusPostIdFromQuery = queryFromUrl.focusPostId;
  const surfaceFromQuery = queryFromUrl.surface;
  const threadIdFromQuery = queryFromUrl.threadId;
  const allowedTosOrigins = useMemo(
    () => parseAllowedOrigins(import.meta.env.VITE_TOS_ALLOWED_ORIGINS || ""),
    []
  );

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
    } catch {
      // settings are optional; silently fall back to defaults
    }
  }, [resolvedVerseId, subAccState?.versetype, verseName]);

  // Fetch settings once the verse payload is ready
  useEffect(() => {
    if (rawPayload) fetchVerseSettings();
  }, [rawPayload, fetchVerseSettings]);

  // Re-fetch when subAccState changes (e.g. after settingsBlock save)
  useEffect(() => {
    if (!subAccState?.versetype) return;
    fetchVerseSettings();
  }, [subAccState?.versetype, fetchVerseSettings]);

  useEffect(() => {
    if (subAcc) setSubAccState(subAcc);
  }, [subAcc]);

  const subAccnt = subAccState;
  const patchUserSubAccount = useCallback((updater) => {
    setSubAccState((prev) => {
      if (!prev) return prev;
      if (typeof updater === "function") {
        const next = updater(prev);
        return next && typeof next === "object" ? next : prev;
      }
      if (updater && typeof updater === "object") {
        return { ...prev, ...updater };
      }
      return prev;
    });
  }, []);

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

  const stripEphemeral = (s) => {
    const rest = { ...(s || {}) };
    delete rest.overlayOverride;
    delete rest.overlay;
    return rest;
  };

  const logBestEffortIntentError = useCallback((context, err) => {
    const msg = err?.response?.data?.error || err?.message || "request failed";
    console.warn(`[VerseNav] ${context}: ${msg}`);
  }, []);

  const isMessagesPath = (path) => /\/messages(?:[/?#]|$)/i.test(String(path || ""));
  const isSettingsPath = (path) => /\/settings(?:[/?#]|$)/i.test(String(path || ""));

  const stripLiveChatState = useCallback((state) => {
    const s = { ...(state || {}) };
    const ro = { ...(s.regionOverride || {}) };

    const leftType = ro?.left?.type || null;
    const centerType = ro?.center?.type || null;

    if (leftType === "chatroomMembers" || leftType === "dmThreads") {
      delete ro.left;
    }

    if (centerType === "chat" || centerType === "dmEmpty") {
      delete ro.center;
    }

    if (ro?.right?.clear === true && ro?.right?.reason === "chat-expanded") {
      delete ro.right;
    }

    s.regionOverride = ro;
    s.chatMode = null;
    s.activeRoomKey = null;
    s.activeDmThreadId = null;
    delete s.prevRegionOverrideBeforeDM;
    delete s.prevActiveRoomKey;

    return s;
  }, []);

  const stripCenterOverlaysForSettings = useCallback((state) => {
    const current = state || {};
    const s = { ...current };
    const ro = { ...(s.regionOverride || {}) };
    let changed = false;

    const setCenter = (nextCenter) => {
      const hasCenter = Object.prototype.hasOwnProperty.call(ro, "center");
      if (nextCenter) {
        if (!hasCenter || ro.center !== nextCenter) {
          ro.center = nextCenter;
          changed = true;
        }
        return;
      }
      if (hasCenter) {
        delete ro.center;
        changed = true;
      }
    };

    let center = ro?.center || null;
    const postFocusOpen = center?.type === "postFocus" || !!s?.postFocus;

    if (postFocusOpen) {
      const prevCenter = s?.prevCenterOverrideBeforePostFocus || null;
      const prevIsPostFocus = prevCenter?.type === "postFocus";
      setCenter(prevCenter && !prevIsPostFocus ? prevCenter : null);
      center = ro?.center || null;

      if (s?.postFocus != null) {
        s.postFocus = null;
        changed = true;
      }
      if (s?.prevCenterOverrideBeforePostFocus != null) {
        s.prevCenterOverrideBeforePostFocus = null;
        changed = true;
      }
    }

    const exploreOpen = center?.type === "explore" || center?.type === "aestheticExplore";
    if (exploreOpen) {
      const prevCenter = s?.prevCenterOverrideBeforeExplore || null;
      const prevIsExplore =
        prevCenter?.type === "explore" || prevCenter?.type === "aestheticExplore";
      setCenter(prevCenter && !prevIsExplore ? prevCenter : null);
      if (s?.prevCenterOverrideBeforeExplore != null) {
        s.prevCenterOverrideBeforeExplore = null;
        changed = true;
      }
    }

    if (s?.overlayOverride != null) {
      s.overlayOverride = null;
      changed = true;
    }

    if (!changed) return current;
    s.regionOverride = ro;
    return s;
  }, []);

  const nav = useCallback(
    (subpath = "", extraState = {}) => {
      // If caller passes an absolute path, honor it
      if (typeof subpath === "string" && subpath.startsWith("/")) {
        const baseState = isMessagesPath(subpath)
          ? (routeStateRef.current || {})
          : stripLiveChatState(routeStateRef.current || {});
        const merged = {
          ...baseState,
          verseId: resolvedVerseId,
          ...extraState,
        };
        navigate(subpath, { state: merged });
        return;
      }

      const clean = String(subpath || "").replace(/^\/+/, "");
      const next = clean ? `/verse/${verseName}/${clean}` : `/verse/${verseName}`;
      const baseState = isMessagesPath(next)
        ? (routeStateRef.current || {})
        : stripLiveChatState(routeStateRef.current || {});
      const merged = {
        ...baseState,
        verseId: resolvedVerseId,
        ...extraState,
      };
      navigate(next, { state: merged });
    },
    [navigate, resolvedVerseId, verseName, stripLiveChatState]
  );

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

  useEffect(() => {
    if (isMessagesPath(location.pathname)) return;

    setRouteState((s) => {
      const ro = s?.regionOverride || {};
      const leftType = ro?.left?.type || null;
      const centerType = ro?.center?.type || null;
      const hasLiveChatUi =
        leftType === "chatroomMembers" ||
        leftType === "dmThreads" ||
        centerType === "chat" ||
        centerType === "dmEmpty";

      const hasLiveChatState = Boolean(
        s?.chatMode || s?.activeRoomKey || s?.activeDmThreadId || hasLiveChatUi
      );

      if (!hasLiveChatState) return s;
      return stripLiveChatState(s);
    });
  }, [location.pathname, stripLiveChatState]);

  useEffect(() => {
    if (!isSettingsPath(location.pathname)) return;
    const cur = routeStateRef.current || {};
    const cleaned = stripCenterOverlaysForSettings(cur);
    if (cleaned === cur) return;

    routeStateRef.current = cleaned;
    setRouteState(cleaned);
    navigate(".", { replace: true, state: cleaned, relative: "path" });
  }, [location.pathname, navigate, stripCenterOverlaysForSettings]);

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
          const safeTarget = getSafeNavigationTarget(url, { allowExternal: true });
          if (!safeTarget) {
            toast.error("Blocked an unsafe external link.");
            return;
          }
          window.open(safeTarget.href, "_blank", "noopener,noreferrer");
          break;
        }

        case "UPDATE_VERSE_PREF": {
          const { key, value } = payload;
          if (!key) return console.warn("UPDATE_VERSE_PREF missing key");

          try {
            const verseType = subAccnt?.versetype || verseName || "aesthetics";
            await axios.post("/verses/settings/path", { verseType, path: key, value });
            await fetchVerseSettings();
          } catch (err) {
            logBestEffortIntentError("UPDATE_VERSE_PREF", err);
          }

          break;
        }

        case "SUBSCRIBE_VERSE": {
          const verseType = String(payload?.verseType || payload?.verseKey || payload?.target || "")
            .trim()
            .toLowerCase();
          if (!verseType) {
            console.warn("SUBSCRIBE_VERSE missing verseType");
            break;
          }

          try {
            const response = await axios.post("/rora/main/verses/join", { verseType });
            const alreadyJoined = response?.data?.alreadyJoined === true;
            toast.success(alreadyJoined ? `Already joined ${verseType}.` : `Joined ${verseType}.`);

            const safeTarget = getSafeNavigationTarget(`/verse/${encodeURIComponent(verseType)}/feed`, {
              allowExternal: false,
            });
            if (!safeTarget) break;
            navigate(toClientPath(safeTarget), {
              state: { fromSubscribeIntent: true },
            });
          } catch (err) {
            const message = err?.response?.data?.message || "Failed to join verse.";
            toast.error(message);
            logBestEffortIntentError("SUBSCRIBE_VERSE", err);
          }
          break;
        }

        case "OPEN_TOS": {
          const tosUrl = String(payload?.url || "/tos").trim();
          const safeTarget = getSafeNavigationTarget(tosUrl || "/tos", {
            allowExternal: true,
            allowedOrigins: allowedTosOrigins,
          });
          if (!safeTarget) {
            toast.error("Blocked an unsafe terms link.");
            navigate("/tos");
            break;
          }

          if (safeTarget.sameOrigin) {
            navigate(toClientPath(safeTarget));
          } else {
            window.open(safeTarget.href, "_blank", "noopener,noreferrer");
          }
          break;
        }

        case "EXIT_VERSE": {
          navigate("/app"); 
          break;
        }

        case "OPEN_HOME": {
          const nextState = {
            verseId: resolvedVerseId,
          };

          routeStateRef.current = nextState;
          setRouteState(nextState);

          navigate(`/verse/${verseName}/feed`, {
            state: nextState,
          });
          break;
        }

        case "MARK_ACTIVITY_READ": {
          try {
            const verseType = subAccnt?.versetype || verseName || "aesthetics";
            const activityId = payload.activityId;
            if (activityId != null) {
              await axios.post("/verses/activity/read", { verseType, ids: [activityId] });
            }
          } catch (err) {
            logBestEffortIntentError("MARK_ACTIVITY_READ", err);
          }
          break;
        }

        case "OPEN_ACTIVITY_TARGET": {
          const { targetType, targetId } = payload;

          // route based on target type
          if (targetType === "profile") {
            if (!targetId) break;
            setRouteState((s) => ({
              ...s,
              overlayOverride: {
                type: "aestheticProfileExpanded",
                shell: {
                  variant: "modal",
                  width: "60vw",
                  maxWidth: "96vw",
                  height: "min(88vh, 900px)",
                  maxHeight: "88vh",
                },
                props: {
                  subAccId: targetId,
                  tab: "posts",
                },
              },
            }));
            break;
          }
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
          } catch (err) {
            logBestEffortIntentError("SET_ANIME_TASTE", err);
          }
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
          } catch (err) {
            logBestEffortIntentError("WATCHLIST_UPDATE_STATUS", err);
          }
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
          } catch (err) {
            logBestEffortIntentError("PIN_ART_ITEM", err);
          }
          break;
        }

        // TECH
        case "SET_TECH_INTERESTS": {
          try {
            await axios.post(`/verses/tech/interests`, { verseId: resolvedVerseId, ...payload });
          } catch (err) {
            logBestEffortIntentError("SET_TECH_INTERESTS", err);
          }
          nav("feed", { techInterestsUpdated: true });
          break;
        }

        case "SET_TECH_LEVEL": {
          try {
            await axios.post(`/verses/tech/level`, { verseId: resolvedVerseId, ...payload });
          } catch (err) {
            logBestEffortIntentError("SET_TECH_LEVEL", err);
          }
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
                shell: { title: "Discover", chrome: "card", pad: "md" },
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
          setRouteState((s) => {
            const next = { ...(s || {}) };
            const ro = { ...(next.regionOverride || {}) };
            delete ro.right;
            next.regionOverride = ro;
            return next;
          });

          console.warn("SAVE_JOINED_ROOMS is deprecated. Chatrooms are now tracker-routed.");

          break;
        }

        case "REMOVE_CHATROOM":
        case "REMOVE_JOINED_ROOM": {
          console.warn("REMOVE_JOINED_ROOM is deprecated. Chatrooms are now tracker-routed.");
          break;
        }

        case "OPEN_AESTHETIC_TRACKER": {
          setRouteState((s) => ({
            ...s,
            overlayOverride: {
              type: "aestheticTrackerOverlay",
              shell: {
                variant: "modal",
                width: "850px",
                maxWidth: "96vw",
                height: "min(88vh, 920px)",
                maxHeight: "88vh",
              },
              props: {
                verseType: payload?.verseType || s.activeVerseType || s.verseType || "aesthetics",
              },
            },
          }));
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
              chatMode: null,
              activeDmThreadId: null,
              activeRoomKey: channelKey,
              prevRegionOverrideBeforeDM: null,
              prevActiveRoomKey: null,

              regionOverride: {
                ...(s.regionOverride || {}),
                right: {
                  clear: true,
                  reason: "chat-expanded",
                },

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
          setRouteState((s) => stripLiveChatState(s));
          break;
        }

        case "OPEN_PRIVATE_MESSAGES": {
          setRouteState((s) => {
            const base = stripLiveChatState(s);
            const ro = { ...(base?.regionOverride || {}) };

            return {
              ...base,
              overlayOverride: null,
              chatMode: "dm",
              activeRoomKey: "__pm__",
              activeDmThreadId: null,

              regionOverride: {
                ...ro,
                right: {
                  clear: true,
                  reason: "chat-expanded",
                },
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
          setRouteState((s) => stripLiveChatState(s));
          break;
        }

        case "OPEN_DM_THREAD": {
          const { threadId, label } = payload;
          if (!threadId) return console.warn("OPEN_DM_THREAD missing threadId");

          setRouteState((s) => {
            const verseType =
              payload.verseType ||
              s.activeVerseType ||
              s.verseType ||
              subAccnt?.versetype ||
              verseName ||
              "";

            return {
              ...s,
              overlayOverride: null,
              chatMode: "dm",
              activeRoomKey: "__pm__",
              activeDmThreadId: threadId,

              regionOverride: {
                ...(s.regionOverride || {}),
                right: {
                  clear: true,
                  reason: "chat-expanded",
                },
                left: {
                  type: "dmThreads",
                  shell: { title: "Messages", chrome: "card", pad: "none" },
                  props: { ui: { title: "Messages", subtitle: "Select a chat" } },
                },
                center: {
                  type: "chat",
                  shell: { title: label || "Messages", chrome: "surface", pad: "none" },
                  props: {
                    ui: { title: label || "Messages", showLeave: false },
                    behavior: {
                      kind: "dm",
                      threadId,
                      autoFetch: true,
                      verseType,
                    },
                  },
                },
              },
            };
          });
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
            const isExploreCenter =
              center?.type === "explore" || center?.type === "aestheticExplore";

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

            const prevCenter = isExploreCenter
              ? (s?.prevCenterOverrideBeforeExplore || null)
              : (center || null);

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
              prevCenterOverrideBeforeExplore: isExploreCenter ? null : s?.prevCenterOverrideBeforeExplore,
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

          // ✅ if Explore is active, tear it down first
          {
            const center = next?.regionOverride?.center;
            const exploreOpen =
              center?.type === "explore" || center?.type === "aestheticExplore";

            if (exploreOpen) {
              const ro = { ...(next.regionOverride || {}) };
              const prevCenter = next?.prevCenterOverrideBeforeExplore || null;
              const prevIsExplore =
                prevCenter?.type === "explore" || prevCenter?.type === "aestheticExplore";

              if (prevCenter && !prevIsExplore) ro.center = prevCenter;
              else delete ro.center;

              next = {
                ...next,
                regionOverride: ro,
                prevCenterOverrideBeforeExplore: null,
              };
            }
          }

          // ✅ if PostFocus is active, tear it down
          const centerAfterExploreTeardown = next?.regionOverride?.center;
          const postFocusOpen =
            centerAfterExploreTeardown?.type === "postFocus" || !!next?.postFocus;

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
            if (center?.type === "aestheticExplore" || center?.type === "explore") return s;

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
                    behavior: {
                      verseType:
                        s.activeVerseType ||
                        s.verseType ||
                        verseName ||
                        "aesthetics",
                    },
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
            const prevIsExplore =
              prev?.type === "explore" || prev?.type === "aestheticExplore";

            if (prev && !prevIsExplore) ro.center = prev;
            else delete ro.center;

            const next = {
              ...s,
              regionOverride: ro,
              prevCenterOverrideBeforeExplore: null,
            };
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
                width: "670px",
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
          const cur = routeStateRef.current || {};
          const sectionId =
            intent?.payload?.sectionId ||
            intent?.payload?.section ||
            cur?.settings?.section ||
            "general";

          // remember where we came from so CLOSE can go back
          const backTo = location.pathname;
          const cleanedState = stripCenterOverlaysForSettings(cur) || {};
          const nextState = {
            ...cleanedState,
            verseId: resolvedVerseId,
            settings: { ...(cleanedState?.settings || {}), section: String(sectionId) },
            settingsReturnTo: backTo,
          };

          routeStateRef.current = nextState;
          setRouteState(nextState);

          navigate(`/verse/${verseName}/settings`, {
            state: nextState,
          });
          break;
        }

        case "OPEN_VERSE_SETTINGS_SECTION": {
          const cur = routeStateRef.current || {};
          const sectionId = String(
            intent?.payload?.sectionId || intent?.payload?.section || ""
          );
          if (!sectionId) break;

          patchState({
            settings: { ...(cur?.settings || {}), section: sectionId },
          });
          break;
        }

        case "CLOSE_VERSE_SETTINGS": {
          const cur = routeStateRef.current || {};
          const backTo = cur?.settingsReturnTo;

          const nextState = { ...cur };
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
            subAccnt?.id ||
            null;

          const verseType =
            intent?.payload?.verseType ||
            subAccnt?.versetype ||
            verseName ||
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
  }, [nav, hasRoute, resolvedVerseId, verseName, subAccnt?.id, subAccnt?.versetype, navigate, stripLiveChatState, stripCenterOverlaysForSettings, location.pathname, logBestEffortIntentError, fetchVerseSettings, patchState, allowedTosOrigins]);

  useEffect(() => {
    const postId = String(focusPostIdFromQuery || "").trim();
    if (!postId || !verseName || !resolvedVerseId || !rawPayload) return;

    const handledKey = `${verseName}:${postId}`;
    if (focusPostIntentHandledRef.current === handledKey) return;

    const onFeedPath = /\/feed(?:[/?#]|$)/i.test(String(location.pathname || ""));
    if (!onFeedPath) {
      const nextState = {
        ...(routeStateRef.current || {}),
        verseId: resolvedVerseId,
      };
      const focusQuery = postId ? `?focusPostId=${encodeURIComponent(postId)}` : "";
      navigate(`/verse/${verseName}/feed${focusQuery}`, {
        replace: true,
        state: nextState,
      });
      return;
    }

    focusPostIntentHandledRef.current = handledKey;
    handleIntent({
      type: "OPEN_POST_FOCUS",
      payload: {
        postId,
        verseType: verseName,
      },
    });
  }, [focusPostIdFromQuery, handleIntent, location.pathname, navigate, rawPayload, resolvedVerseId, verseName]);

  useEffect(() => {
    const threadId = String(threadIdFromQuery || "").trim();
    const surface = String(surfaceFromQuery || "").trim().toLowerCase();
    if (!threadId || surface !== "messaging" || !verseName || !resolvedVerseId || !rawPayload) return;

    const handledKey = `${verseName}:${threadId}`;
    if (dmThreadIntentHandledRef.current === handledKey) return;

    const onMessagesPath = /\/messages(?:[/?#]|$)/i.test(String(location.pathname || ""));
    if (!onMessagesPath) {
      const nextState = {
        ...(routeStateRef.current || {}),
        verseId: resolvedVerseId,
      };
      const threadQuery = `?surface=messaging&threadId=${encodeURIComponent(threadId)}`;
      navigate(`/verse/${verseName}/messages${threadQuery}`, {
        replace: true,
        state: nextState,
      });
      return;
    }

    dmThreadIntentHandledRef.current = handledKey;
    handleIntent({
      type: "OPEN_DM_THREAD",
      payload: {
        threadId,
        verseType: subAccnt?.versetype || verseName || "",
      },
    });
  }, [
    handleIntent,
    location.pathname,
    navigate,
    rawPayload,
    resolvedVerseId,
    subAccnt?.versetype,
    surfaceFromQuery,
    threadIdFromQuery,
    verseName,
  ]);

  // Provide params + location state to blocks if needed later
  const ctxValue = useMemo(() => ({
    verseName,
    verseId: resolvedVerseId,
    userSubAccount: subAccnt,
    patchUserSubAccount,
    navigate,
    emitIntent: handleIntent,
    routeParams: params,
    routeState,
    setRouteState,
    verseSettings,
    refetchVerseSettings: fetchVerseSettings,
  }), [verseName, resolvedVerseId, subAccnt, patchUserSubAccount, navigate, handleIntent, params, routeState, setRouteState, verseSettings, fetchVerseSettings]);

  if (!rawPayload) {
    const loadingVerseKey = String(subAccnt?.versetype || verseName || "").trim().toLowerCase();
    const loadingVerseNativeName = toLoadingVerseName(loadingVerseKey || verseName);
    const loadingVerseStyleClass = VERSE_LOADING_STYLE_CLASS_MAP[loadingVerseKey] || "";

    return (
      <div className="verse-nav-loading-screen" role="status" aria-live="polite" aria-busy="true">
        <div className="verse-nav-loading-spinner" aria-hidden="true" />
        <p className="verse-nav-loading-copy">
          Entering The{" "}
          <span className={`verse-nav-loading-native ${loadingVerseStyleClass}`.trim()}>
            {loadingVerseNativeName}
          </span>{" "}
          Verse
        </p>
      </div>
    );
  }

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
        <Route path="*" element={<Navigate to="feed" replace />} />
      </Routes>
    </VerseContext.Provider>
  );
}
