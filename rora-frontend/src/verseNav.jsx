// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: mixed (self-verse and shared)
// Policy: Verse-shell navigation/dispatch. Hosts the slug→numeric resolver and the OPEN_VERSE_ADMIN reducer. Self-verse instance routing is mixed with shell navigation.
// Future-phase repair: Phase 8 (control-plane redesign) — canonicalize the dispatch contract for admin intents to numeric `verse_id`. The reducer below currently lets a slug payload win over the resolved numeric id (see PHASE-8 marker).
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import { useState, useEffect, useCallback, useMemo, useRef, useLayoutEffect } from "react";
import toast from "react-hot-toast";
import { VerseContext } from "./verseContext.js";
import axios from "./axios.jsx";
import Verse from "./Verse.jsx";
import ShareSheetModal from "./main/components/ShareSheetModal.jsx";
import AestheticTrackerCard from "./blocks/features/aestheticTrackerCard.jsx";
import { ImageI, MessageS, OverviewS, PersonalS, SparklesI, UserI } from "./assets/svg.jsx";
import { isVerseRouteAuthorized, normalizeVerseAvailabilityKey } from "./main/utils/verseAvailability.js";
import { getSafeNavigationTarget, parseAllowedOrigins, toClientPath } from "./main/utils/safeNavigation.js";
import { MAIN_TABLET_MEDIA_QUERY } from "./main/utils/tabletMedia.js";
import "./verseNav.css";

const AESTHETIC_TABLET_CLOSE_UI_EVENT = "rora:aesthetic-tablet-close-ui";
const AESTHETIC_TABLET_SECTIONS = new Set(["feed", "explore", "messages", "board", "profile", "viewProfile", "viewBoard"]);
const AESTHETIC_TABLET_CENTER_TYPE_SET = new Set([
  "aestheticTabletMessages",
  "aestheticTabletBoard",
  "aestheticTabletViewer",
  "aestheticTabletViewProfile",
  "aestheticTabletViewBoard",
  "aestheticProfile",
  "aestheticProfileExpanded",
]);
const OWNER_PANEL_OVERLAY_SHELL = Object.freeze({
  variant: "modal",
  width: "min(1540px, calc(100vw - 48px))",
  maxWidth: "calc(100vw - 48px)",
  height: "min(94vh, 980px)",
  maxHeight: "calc(100vh - 48px)",
  className: "v-overlay-panel--verse-owner",
});

function isAestheticTabletCenterOverride(override) {
  if (!override || typeof override !== "object") return false;
  if (AESTHETIC_TABLET_CENTER_TYPE_SET.has(String(override.type || ""))) return true;
  return String(override.key || "").startsWith("aesthetic-tablet-");
}

function getAestheticTabletSection(pathname, enabled) {
  if (!enabled) return null;
  const path = String(pathname || "").toLowerCase();
  if (/\/viewboard(?:[/?#]|$)/.test(path)) return "viewBoard";
  if (/\/viewprofile(?:[/?#]|$)/.test(path)) return "viewProfile";
  if (/\/explore(?:[/?#]|$)/.test(path)) return "explore";
  if (/\/messages(?:[/?#]|$)/.test(path)) return "messages";
  if (/\/board(?:[/?#]|$)/.test(path)) return "board";
  if (/\/profile(?:[/?#]|$)/.test(path)) return "profile";
  if (/\/feed(?:[/?#]|$)/.test(path)) return "feed";
  return null;
}

function moveClickedPostFirst(items = [], startPostId) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  const target = String(startPostId || "").trim();
  if (!target) return list;
  const index = list.findIndex((item) => {
    const itemId =
      item?.id ??
      item?.postId ??
      item?.post_id ??
      item?.post?.id ??
      null;
    return String(itemId || "") === target;
  });
  if (index <= 0) return list;
  return [list[index], ...list.slice(0, index), ...list.slice(index + 1)];
}

function resolveDockAssetUrl(url) {
  const value = String(url || "").trim();
  if (!value) return "";
  if (/^(https?:)?\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) {
    return value;
  }
  const base = import.meta.env.VITE_API_BASE_URL || "";
  if (!base) return value;
  return value.startsWith("/") ? `${base}${value}` : `${base}/${value}`;
}

function resolveSharePreviewImage(input) {
  if (!input) return "";
  if (typeof input === "string") return String(input).trim();
  if (Array.isArray(input)) {
    for (const entry of input) {
      const candidate = resolveSharePreviewImage(entry);
      if (candidate) return candidate;
    }
    return "";
  }
  if (typeof input === "object") {
    const direct = String(
      input.url
      || input.src
      || input.previewImage
      || input.preview
      || input.thumbnailUrl
      || input.thumbnail
      || input.coverUrl
      || input.cover_image_url
      || input.mediaUrl
      || input.media
      || ""
    ).trim();
    if (direct) return direct;
    return resolveSharePreviewImage(input.media || input.items || input.post || null);
  }
  return "";
}

function readCachedAestheticTrackerTheme(userSubAccount) {
  const acc = userSubAccount?.acc_settings || {};
  const tracker = acc.aesthetic_tracker || acc.aestheticTracker || null;
  return tracker?.theme || null;
}

function AestheticTabletBottomDock({ activeSection, onNavigate, profilePfp, fallbackPfp }) {
  const items = [
    { key: "messages", label: "Chats", Icon: MessageS },
    { key: "explore", label: "Explore", Icon: OverviewS },
    { key: "feed", label: "Feed", Icon: PersonalS },
    { key: "board", label: "Boards", Icon: ImageI },
  ];
  const resolvedPfp = resolveDockAssetUrl(profilePfp) || fallbackPfp || "";
  const handleNavigate = (section) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    onNavigate(section);
  };

  return (
    <div className="main-bottom-dock aest-tablet-bottom-dock">
      <div className="main-bottom-dock-inner aest-tablet-bottom-dock__inner">
        {items.map((item) => {
          const DockIcon = item.Icon;
          return (
            <button
              key={item.key}
              type="button"
              className={`main-dock-btn is-verse aest-tablet-dock-btn aest-tablet-dock-btn--icon ${activeSection === item.key ? "is-active" : ""}`}
              onClick={handleNavigate(item.key)}
              aria-label={item.label}
              title={item.label}
            >
              <span className="aest-tablet-dock-btn__icon" aria-hidden="true">
                <DockIcon size={26} />
              </span>
            </button>
          );
        })}

        <button
          type="button"
          className={`main-dock-btn is-verse aest-tablet-dock-btn aest-tablet-dock-btn--profile ${activeSection === "profile" ? "is-active" : ""}`}
          onClick={handleNavigate("profile")}
          aria-label="Profile"
          title="Profile"
        >
          {resolvedPfp ? (
            <img className="aest-tablet-dock-btn__pfp" src={resolvedPfp} alt="" />
          ) : (
            <span className="aest-tablet-dock-btn__icon" aria-hidden="true">
              <UserI size={26} />
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

function AestheticTabletTrackerRail({ active, onOpenTracker, initialTheme }) {
  const clickTimerRef = useRef(null);
  const dragStartRef = useRef(null);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [top, setTop] = useState(210);
  const [trackerTheme, setTrackerTheme] = useState(() => ({
    bg: initialTheme?.bg || "#241d28",
    border: initialTheme?.border || "#745f7d",
    accent: initialTheme?.accent || "#d7a3c6",
  }));

  const clampTop = useCallback((value) => {
    const min = 108;
    const max = Math.max(min, window.innerHeight - 176);
    return Math.max(min, Math.min(max, value));
  }, []);

  useEffect(() => {
    const sync = () => setTop((prev) => clampTop(prev || Math.round(window.innerHeight * 0.42)));
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [clampTop]);

  useEffect(() => {
    if (!active) {
      setWidgetOpen(false);
    }
  }, [active]);

  useEffect(() => {
    setTrackerTheme((prev) => ({
      bg: initialTheme?.bg || prev.bg || "#241d28",
      border: initialTheme?.border || prev.border || "#745f7d",
      accent: initialTheme?.accent || prev.accent || "#d7a3c6",
    }));
  }, [initialTheme?.accent, initialTheme?.bg, initialTheme?.border]);

  useEffect(() => {
    const close = () => setWidgetOpen(false);
    window.addEventListener(AESTHETIC_TABLET_CLOSE_UI_EVENT, close);
    return () => window.removeEventListener(AESTHETIC_TABLET_CLOSE_UI_EVENT, close);
  }, []);

  useEffect(() => {
    if (!widgetOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setWidgetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [widgetOpen]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const activeClass = active && widgetOpen;
    document.body.classList.toggle("is-aesthetic-tablet-tracker-widget-open", activeClass);
    return () => document.body.classList.remove("is-aesthetic-tablet-tracker-widget-open");
  }, [active, widgetOpen]);

  const runSingle = useCallback((fn) => {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    clickTimerRef.current = setTimeout(() => {
      clickTimerRef.current = null;
      fn();
    }, 220);
  }, []);

  const runDouble = useCallback(() => {
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    window.dispatchEvent(new Event(AESTHETIC_TABLET_CLOSE_UI_EVENT));
    onOpenTracker();
  }, [onOpenTracker]);

  const startDrag = useCallback((event) => {
    const originY = "clientY" in event ? event.clientY : 0;
    dragStartRef.current = { pointerY: originY, top };

    const onMove = (moveEvent) => {
      if (!dragStartRef.current) return;
      const next = dragStartRef.current.top + (moveEvent.clientY - dragStartRef.current.pointerY);
      setTop(clampTop(next));
    };

    const onUp = () => {
      dragStartRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [clampTop, top]);

  if (!active) return null;

  return (
    <>
      {widgetOpen ? (
        <button
          type="button"
          className="aest-tablet-backdrop aest-tablet-tracker-backdrop is-visible"
          aria-label="Close tracker widget"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setWidgetOpen(false);
          }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setWidgetOpen(false);
          }}
        />
      ) : null}

      <div
        className="aest-tablet-tracker-rail"
        style={{
          top: `${top}px`,
          "--aest-tablet-tracker-accent": trackerTheme?.accent || "#d7a3c6",
          "--aest-tablet-tracker-border": trackerTheme?.border || "#745f7d",
          "--aest-tablet-tracker-bg": trackerTheme?.bg || "#241d28",
        }}
      >
        <div className="aest-tablet-tracker-rail__hitbox" />

        {!widgetOpen ? (
          <button
            type="button"
            className="aest-tablet-tracker-rail__button"
            onClick={() =>
              runSingle(() => {
                window.dispatchEvent(new Event(AESTHETIC_TABLET_CLOSE_UI_EVENT));
                setWidgetOpen(true);
              })
            }
            onDoubleClick={runDouble}
            onPointerDown={startDrag}
            aria-label="Open tracker widget"
            title="Tracker"
          >
            <SparklesI size={20} />
          </button>
        ) : (
          <div
            className="aest-tablet-tracker-rail__widget"
            onClick={() => runSingle(() => setWidgetOpen(false))}
            onDoubleClick={runDouble}
            onPointerDown={startDrag}
            role="button"
            tabIndex={0}
          >
            <AestheticTrackerCard
              variant="tabletMini"
              className="aest-tablet-tracker-card"
              onThemeChange={setTrackerTheme}
            />
          </div>
        )}
      </div>
    </>
  );
}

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

function logVerseDebugWarn(...args) {
  if (import.meta.env.DEV) {
    console.warn(...args);
  }
}

export default function VerseNav() {
  const params = useParams(); 
  const verseName = normalizeVerseAvailabilityKey(params.verseName) || params.verseName;
  const normalizedVerseName = normalizeVerseAvailabilityKey(verseName);
  const verseRouteUnauthorized = Boolean(normalizedVerseName) && !isVerseRouteAuthorized(normalizedVerseName);

  const location = useLocation();
  const { state } = location;

  // Local UI state (NOT URL navigation). This is what you wanted "setRouteState" to be.
  const [routeState, setRouteState] = useState(() => state || {});
  const [subAccState, setSubAccState] = useState(null);
  const routeStateRef = useRef(routeState);
  const focusPostIntentHandledRef = useRef("");
  const dmThreadIntentHandledRef = useRef("");
  const profileBoardsIntentHandledRef = useRef("");
  const prevTabletSectionRef = useRef(null);

  // Keep local routeState in sync when navigation updates location.state
  useEffect(() => {
    const nextState = state && typeof state === "object" ? { ...state } : {};
    routeStateRef.current = nextState;
    setRouteState(nextState);
  }, [state]);

  useEffect(() => {
    routeStateRef.current = routeState;
  }, [routeState]);

  const navigate = useNavigate();
  const [isTabletViewport, setIsTabletViewport] = useState(false);
  const [shareSheetTarget, setShareSheetTarget] = useState(null);

  useEffect(() => {
    const mql = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
    const sync = () => setIsTabletViewport(mql.matches);
    sync();

    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", sync);
      return () => mql.removeEventListener("change", sync);
    }

    mql.addListener(sync);
    return () => mql.removeListener(sync);
  }, []);

  const isAestheticTablet = normalizedVerseName === "aesthetics" && isTabletViewport;
  const tabletSection = useMemo(
    () => getAestheticTabletSection(location.pathname, isAestheticTablet),
    [isAestheticTablet, location.pathname]
  );
  const dispatchTabletUiClose = useCallback(() => {
    window.dispatchEvent(new Event(AESTHETIC_TABLET_CLOSE_UI_EVENT));
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    document.body.classList.toggle("is-aesthetic-tablet-ui", isAestheticTablet);
    return () => document.body.classList.remove("is-aesthetic-tablet-ui");
  }, [isAestheticTablet]);

  useEffect(() => {
    if (!verseRouteUnauthorized) return;
    toast.error("Cant enter, in development", { id: "verse-unauthorized" });
    navigate("/app", { replace: true });
  }, [navigate, verseRouteUnauthorized]);

  const queryFromUrl = useMemo(() => {
    const query = new URLSearchParams(location.search || "");
    return {
      focusPostId: String(query.get("focusPostId") || "").trim(),
      boardId: String(query.get("board") || query.get("boardId") || "").trim(),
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
    if (verseRouteUnauthorized) return;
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
  }, [verseIdFromState, verseName, verseRouteUnauthorized]);

  const refetchVerse = useCallback(async () => {
    if (verseRouteUnauthorized || !resolvedVerseId) return null;
    try {
      const res = await axios.post(`/verses/enter/${resolvedVerseId}`, { verseName });
      setRawPayload(res.data);
      return res.data;
    } catch (err) {
      console.error("Failed to load shi:", err);
      return null;
    }
  }, [resolvedVerseId, verseName, verseRouteUnauthorized]);

  const refreshVerseRooms = useCallback(async () => {
    if (verseRouteUnauthorized || !resolvedVerseId) return [];
    try {
      const res = await axios.get(`/verses/${resolvedVerseId}/rooms`);
      const rooms = Array.isArray(res.data?.rooms) ? res.data.rooms : [];
      setRawPayload((prev) => {
        if (!prev || typeof prev !== "object") return prev;
        return {
          ...prev,
          verse: {
            ...(prev.verse || {}),
            rooms,
          },
        };
      });
      return rooms;
    } catch {
      return Array.isArray(rawPayload?.verse?.rooms) ? rawPayload.verse.rooms : [];
    }
  }, [rawPayload?.verse?.rooms, resolvedVerseId, verseRouteUnauthorized]);

  const applyVerseUpdate = useCallback((updatedVerse) => {
    if (!updatedVerse || typeof updatedVerse !== "object") return;
    setRawPayload((prev) => {
      if (!prev || typeof prev !== "object") return prev;
      const nextVerse = {
        ...(prev.verse || {}),
        ...(updatedVerse.compiled_payload || {}),
        ...(updatedVerse.routes ? { routes: updatedVerse.routes } : {}),
        ...(updatedVerse.name ? { name: updatedVerse.name } : {}),
        ...(updatedVerse.builder_config ? { builder_config: updatedVerse.builder_config } : {}),
        ...(updatedVerse.governance ? { governance: updatedVerse.governance } : {}),
        ...(updatedVerse.owner_user_id !== undefined ? { owner_user_id: updatedVerse.owner_user_id } : {}),
        ...(updatedVerse.member_count !== undefined ? { member_count: updatedVerse.member_count } : {}),
        ...(Array.isArray(updatedVerse.rooms) ? { rooms: updatedVerse.rooms } : {}),
      };
      return {
        ...prev,
        verse: nextVerse,
      };
    });
  }, []);

  useEffect(() => {
    void refetchVerse();
  }, [refetchVerse]);

  const { verse, subAcc } = rawPayload ?? {};
  const verseManifest = useMemo(() => {
    const manifest =
      rawPayload && typeof rawPayload === "object" && (
        (rawPayload.manifest && typeof rawPayload.manifest === "object")
        || (rawPayload.verse?.manifest && typeof rawPayload.verse.manifest === "object")
      )
        ? (rawPayload.manifest || rawPayload.verse?.manifest)
        : null;
    return manifest || null;
  }, [rawPayload]);
  const defaultSurface = useMemo(() => {
    const candidate = String(verseManifest?.runtime?.defaultSurface || "feed").trim();
    return candidate || "feed";
  }, [verseManifest?.runtime?.defaultSurface]);
  const canonicalVerseType = useMemo(() => {
    const value =
      subAccState?.versetype ||
      subAcc?.versetype ||
      verseManifest?.verseType ||
      rawPayload?.verseType ||
      "";
    return normalizeVerseAvailabilityKey(value);
  }, [rawPayload?.verseType, subAcc?.versetype, subAccState?.versetype, verseManifest?.verseType]);
  const canonicalVerseMode = useMemo(() => {
    if (verseManifest?.kind === "self-verse" || verseManifest?.kind === "predefined") {
      return verseManifest.kind;
    }
    if (subAccState?.membership || subAcc?.membership || verse?.governance) {
      return "self-verse";
    }
    return "predefined";
  }, [subAcc?.membership, subAccState?.membership, verse?.governance, verseManifest?.kind]);
  const canonicalWriteVerseType = useMemo(() => {
    if (canonicalVerseType) return canonicalVerseType;
    return resolvedVerseId && canonicalVerseMode === "self-verse" ? "self_verse" : "aesthetics";
  }, [canonicalVerseMode, canonicalVerseType, resolvedVerseId]);

  // ── Verse settings (theme, accent, feed defaults, etc.) ──
  const [verseSettings, setVerseSettings] = useState({});

  const fetchVerseSettings = useCallback(async () => {
    if (!resolvedVerseId || !canonicalVerseType) return;
    try {
      const r = await axios.get("/verses/settings", {
        params: {
          verseType: canonicalVerseType,
          verseId: resolvedVerseId,
        },
      });
      setVerseSettings(r?.data?.settings ?? {});
    } catch {
      // settings are optional; silently fall back to defaults
    }
  }, [canonicalVerseType, resolvedVerseId]);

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

  // ── 5C: Auto-open owner panel on fresh creation ──
  const freshCreationHandledRef = useRef(false);
  useEffect(() => {
    if (freshCreationHandledRef.current) return;
    if (!rawPayload) return;
    if (!location.state?.freshCreation) return;
    freshCreationHandledRef.current = true;
    // Open owner panel overlay
    setRouteState(s => ({
      ...s,
      overlayOverride: {
        type: "verseOwnerPanel",
        shell: OWNER_PANEL_OVERLAY_SHELL,
        props: { verseId: resolvedVerseId },
      },
    }));
    // Clear the state flag so refresh doesn't re-trigger
    navigate(location.pathname, { replace: true, state: {} });
  }, [rawPayload, location.state?.freshCreation, resolvedVerseId, navigate, location.pathname]);

  const subAccnt = subAccState;
  const currentUserRole = subAccnt?.membership?.role ?? null;
  useEffect(() => {
    if (!resolvedVerseId || !canonicalVerseType) return;
    const current = routeStateRef.current || {};
    if (
      current.verseId === resolvedVerseId &&
      current.verseType === canonicalVerseType &&
      current.activeVerseType === canonicalVerseType
    ) {
      return;
    }
    const nextState = {
      ...current,
      verseId: resolvedVerseId,
      verseType: canonicalVerseType,
      activeVerseType: canonicalVerseType,
    };
    routeStateRef.current = nextState;
    setRouteState(nextState);
    navigate(".", { replace: true, state: nextState, relative: "path" });
  }, [canonicalVerseType, navigate, resolvedVerseId]);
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
  const closeShareSheet = useCallback(() => {
    setShareSheetTarget(null);
  }, []);

  const buildVersePostShareTarget = useCallback((payload = {}) => {
    const postId = String(payload?.postId || payload?.post?.id || payload?.id || "").trim();
    if (!postId) return null;

    const post = payload?.post && typeof payload.post === "object" ? payload.post : null;
    const verseType = normalizeVerseAvailabilityKey(payload?.verseType || post?.verseType || canonicalVerseType || canonicalWriteVerseType || verseName);
    const text = String(payload?.text || post?.text || post?.caption || "").trim();
    const thumbnailUrl = resolveSharePreviewImage(
      payload?.thumbnailUrl
      || post?.previewImage
      || post?.media
      || payload?.media
      || null
    );

    return {
      type: "verse-post",
      id: postId,
      slugSource: text || verseType || `verse-post-${postId}`,
      title: payload?.title || (subAccnt?.profiledata?.displayName ? `${subAccnt.profiledata.displayName} · ${verseType}` : `Rora ${verseType}`),
      subtitle: verseType,
      description: text || "Shared from a Rora verse.",
      thumbnailUrl,
      internalShare: {
        contentId: postId,
        contentType: "post",
        contentPreview: text.slice(0, 100) || null,
        navTarget: {
          verseType,
          postId,
        },
      },
    };
  }, [canonicalVerseType, canonicalWriteVerseType, subAccnt?.profiledata?.displayName, verseName]);

  const buildBoardShareTarget = useCallback((payload = {}) => {
    const board = payload?.board && typeof payload.board === "object" ? payload.board : null;
    const boardId = String(payload?.boardId || board?.id || "").trim();
    if (!boardId) return null;

    const verseType = normalizeVerseAvailabilityKey(payload?.verseType || board?.verse_type || canonicalVerseType || canonicalWriteVerseType || verseName);
    const name = String(payload?.boardTitle || board?.name || board?.title || "Board").trim();
    const description = String(payload?.description || board?.description || "").trim();

    return {
      type: "board",
      id: boardId,
      slugSource: name || `board-${boardId}`,
      title: name || "Board",
      subtitle: verseType,
      description: description || "Shared board from Rora.",
      thumbnailUrl: resolveSharePreviewImage(
        payload?.thumbnailUrl
        || board?.cover_image_url
        || board?.coverUrl
        || board?.displayImageUrl
        || board?.items
        || null
      ),
      internalShare: {
        contentId: boardId,
        contentType: "board",
        contentPreview: name || "Board",
        navTarget: {
          verseType,
          boardId,
        },
      },
      shareableHint: board?.is_private === true ? false : undefined,
      shareBlockedMessage: board?.is_private === true ? "Private boards can't be shared outside Rora." : "",
    };
  }, [canonicalVerseType, canonicalWriteVerseType, verseName]);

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
    console.error(`[VerseNav] ${context}: ${msg}`);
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
    s.activeRoomId = null;
    s.activeRoomKey = null;
    s.activeRoomLabel = null;
    s.activeRoom = null;
    s.activeDmThreadId = null;
    s.activeDmThreadLabel = null;
    delete s.prevRegionOverrideBeforeDM;
    delete s.prevActiveRoomKey;

    return s;
  }, []);

  const verseRooms = useMemo(() => {
    const rows = Array.isArray(verse?.rooms) ? verse.rooms : [];
    return rows
      .filter((room) => room && room.status !== "archived")
      .slice()
      .sort((left, right) => Number(left?.sort_index || 0) - Number(right?.sort_index || 0));
  }, [verse?.rooms]);

  const resolveRoomPayload = useCallback((roomLike) => {
    if (!roomLike || typeof roomLike !== "object") return null;
    const roomId = Number(roomLike.id ?? roomLike.room_id ?? roomLike.roomId);
    const roomKey = String(
      roomLike.name ||
      roomLike.channelKey ||
      roomLike.key ||
      ""
    ).trim();
    if (!Number.isFinite(roomId) && !roomKey) return null;

    const matched = Number.isFinite(roomId)
      ? verseRooms.find((room) => Number(room?.id) === roomId)
      : verseRooms.find((room) => String(room?.name || "").trim().toLowerCase() === roomKey.toLowerCase());
    const resolved = matched || roomLike;
    const resolvedId = Number(resolved?.id ?? resolved?.room_id ?? resolved?.roomId);
    const resolvedKey = String(
      resolved?.name ||
      resolved?.channelKey ||
      resolved?.key ||
      roomKey
    ).trim();

    return {
      room: resolved,
      roomId: Number.isFinite(resolvedId) ? resolvedId : null,
      roomKey: resolvedKey || null,
      roomLabel: String(resolved?.label || resolved?.title || resolved?.name || roomLike?.label || roomKey || "Room").trim(),
    };
  }, [verseRooms]);

  const buildSettingsRouteState = useCallback((state, { sectionId = null, backTo = null } = {}) => {
    const current = state && typeof state === "object" ? state : {};
    const resolvedSection = String(
      sectionId ||
      current?.settings?.section ||
      "general"
    ).trim() || "general";
    const resolvedBackTo = String(
      typeof backTo === "string" ? backTo : (current?.settingsReturnTo || "")
    ).trim();

    const next = {
      settings: { section: resolvedSection },
    };

    if (resolvedBackTo) {
      next.settingsReturnTo = resolvedBackTo;
    }

    return next;
  }, []);

  const normalizeSettingsRouteState = useCallback((state) => {
    const current = state && typeof state === "object" ? state : {};
    const next = buildSettingsRouteState(current);
    const currentKeys = Object.keys(current).sort();
    const nextKeys = Object.keys(next).sort();
    const currentSection = String(current?.settings?.section || "general").trim() || "general";
    const nextSection = String(next?.settings?.section || "general").trim() || "general";
    const currentBackTo = String(current?.settingsReturnTo || "").trim();
    const nextBackTo = String(next?.settingsReturnTo || "").trim();
    const sameKeys =
      currentKeys.length === nextKeys.length &&
      currentKeys.every((key, index) => key === nextKeys[index]);

    if (sameKeys && currentSection === nextSection && currentBackTo === nextBackTo) {
      return current;
    }

    return next;
  }, [buildSettingsRouteState]);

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

  const buildAestheticTabletCenterOverride = useCallback(
    (section, currentState) => {
      const rawVerseType =
        subAccnt?.versetype ||
        currentState?.activeVerseType ||
        currentState?.verseType ||
        verseName ||
        "aesthetics";
      const verseType = normalizeVerseAvailabilityKey(rawVerseType) || "aesthetics";
      const viewer = currentState?.tabletViewer || null;

      if (section === "explore") {
        return {
          type: "explore",
          key: "aesthetic-tablet-explore",
          shell: { title: "", chrome: "surface", pad: "none" },
          props: {
            data: {},
            ui: { title: "Explore" },
            behavior: { verseType },
          },
        };
      }

      if (section === "messages") {
        return {
          type: "aestheticTabletMessages",
          key: `aesthetic-tablet-messages-${currentState?.activeDmThreadId || currentState?.activeRoomId || currentState?.activeRoomKey || "empty"}`,
          shell: { title: "", chrome: "surface", pad: "none" },
          props: {},
        };
      }

      if (section === "board") {
        if (viewer?.section === "board") {
          return {
            type: "aestheticTabletViewer",
            key: `aesthetic-tablet-viewer-board-${viewer?.startPostId || "start"}`,
            shell: { title: "", chrome: "surface", pad: "none" },
            props: {},
          };
        }

        return {
          type: "aestheticTabletBoard",
          key: `aesthetic-tablet-board-${currentState?.tabletBoardSelection?.boardId || "placeholder"}`,
          shell: { title: "", chrome: "surface", pad: "none" },
          props: {},
        };
      }

      if (section === "profile") {
        const targetProfileId =
          params?.id != null && String(params.id).trim() !== ""
            ? String(params.id).trim()
            : (subAccnt?.id || "me");
        if (viewer?.section === "profile") {
          return {
            type: "aestheticTabletViewer",
            key: `aesthetic-tablet-viewer-profile-${viewer?.startPostId || "start"}`,
            shell: { title: "", chrome: "surface", pad: "none" },
            props: {},
          };
        }

        return {
          type: "aestheticProfile",
          key: `aesthetic-tablet-profile-${targetProfileId}`,
          shell: { title: "", chrome: "surface", pad: "none" },
          props: {
            subAccId: targetProfileId,
            ui: {
              showClose: false,
              showExpand: false,
              defaultTab: "posts",
              tabletSection: true,
            },
          },
        };
      }

      if (section === "viewProfile") {
        const viewSubAccId = currentState?.viewProfileSubAccId || null;
        if (viewer?.section === "profile") {
          return {
            type: "aestheticTabletViewer",
            key: `aesthetic-tablet-viewer-viewProfile-${viewer?.startPostId || "start"}`,
            shell: { title: "", chrome: "surface", pad: "none" },
            props: {},
          };
        }
        return {
          type: "aestheticTabletViewProfile",
          key: `aesthetic-tablet-viewProfile-${viewSubAccId || "none"}`,
          shell: { title: "", chrome: "surface", pad: "none" },
          props: {},
        };
      }

      if (section === "viewBoard") {
        const viewBoardId = currentState?.viewBoardId || null;
        return {
          type: "aestheticTabletViewBoard",
          key: `aesthetic-tablet-viewBoard-${viewBoardId || "none"}`,
          shell: { title: "", chrome: "surface", pad: "none" },
          props: {},
        };
      }

      return null;
    },
    [params?.id, subAccnt?.id, subAccnt?.versetype, verseName]
  );

  const navTabletSection = useCallback(
    (section, extraState = {}) => {
      const safeSection = AESTHETIC_TABLET_SECTIONS.has(section) ? section : "feed";
      const nextPath = `/verse/${verseName}/${safeSection}`;
      const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
      const merged = {
        ...baseState,
        verseId: resolvedVerseId,
        ...extraState,
      };
      // Build the correct center override for the target section up front
      // so there is no stale center for useLayoutEffect to misinterpret.
      const ro = { ...(merged.regionOverride || {}) };
      ro.left = { clear: true, reason: "aesthetic-tablet" };
      ro.right = { clear: true, reason: "aesthetic-tablet" };
      if (safeSection === "feed") {
        delete ro.center;
      } else {
        const nextCenter = buildAestheticTabletCenterOverride(safeSection, merged);
        if (nextCenter) {
          ro.center = nextCenter;
        } else {
          delete ro.center;
        }
      }
      merged.regionOverride = ro;
      prevTabletSectionRef.current = safeSection;
      routeStateRef.current = merged;
      setRouteState(merged);
      navigate(nextPath, { state: merged });
    },
    [buildAestheticTabletCenterOverride, navigate, resolvedVerseId, stripLiveChatState, verseName]
  );

  useLayoutEffect(() => {
    if (!rawPayload || !tabletSection || !isAestheticTablet) return;
    if (isSettingsPath(location.pathname)) return;

    // If navTabletSection already set prevTabletSectionRef to a different
    // section, location hasn't caught up yet — skip until it does.
    if (prevTabletSectionRef.current && prevTabletSectionRef.current !== tabletSection) return;

    const current = routeStateRef.current || {};
    const nextRegionOverride = { ...(current.regionOverride || {}) };
    let changed = false;

    const nextLeft = { clear: true, reason: "aesthetic-tablet" };
    const nextRight = { clear: true, reason: "aesthetic-tablet" };

    if (JSON.stringify(nextRegionOverride.left || null) !== JSON.stringify(nextLeft)) {
      nextRegionOverride.left = nextLeft;
      changed = true;
    }

    if (JSON.stringify(nextRegionOverride.right || null) !== JSON.stringify(nextRight)) {
      nextRegionOverride.right = nextRight;
      changed = true;
    }

    if (tabletSection === "feed") {
      const centerType = nextRegionOverride.center?.type || null;
      if (
        centerType === "explore" ||
        centerType === "aestheticTabletMessages" ||
        centerType === "aestheticTabletBoard" ||
        centerType === "aestheticTabletViewer" ||
        centerType === "aestheticTabletViewProfile" ||
        centerType === "aestheticTabletViewBoard" ||
        centerType === "aestheticProfile" ||
        centerType === "aestheticProfileExpanded" ||
        centerType === "postFocus"
      ) {
        delete nextRegionOverride.center;
        changed = true;
      }
    } else {
      const centerType = nextRegionOverride.center?.type || null;
      // Preserve postFocus only while staying within the same section
      if (centerType !== "postFocus") {
        const nextCenter = buildAestheticTabletCenterOverride(tabletSection, current);
        if (JSON.stringify(nextRegionOverride.center || null) !== JSON.stringify(nextCenter || null)) {
          nextRegionOverride.center = nextCenter;
          changed = true;
        }
      }
    }

    prevTabletSectionRef.current = tabletSection;

    if (!changed) return;

    const nextState = {
      ...current,
      regionOverride: nextRegionOverride,
    };

    routeStateRef.current = nextState;
    setRouteState(nextState);
    navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
      },
      {
        replace: true,
        state: nextState,
      }
    );
  }, [
    buildAestheticTabletCenterOverride,
    isAestheticTablet,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    rawPayload,
    routeState,
    tabletSection,
  ]);

  useEffect(() => {
    if (!rawPayload || isAestheticTablet) return;

    const current = routeStateRef.current || {};
    const currentOverride = current.regionOverride || {};
    const nextRegionOverride = { ...currentOverride };
    let changed = false;

    if (nextRegionOverride.left?.reason === "aesthetic-tablet") {
      delete nextRegionOverride.left;
      changed = true;
    }

    if (nextRegionOverride.right?.reason === "aesthetic-tablet") {
      delete nextRegionOverride.right;
      changed = true;
    }

    if (isAestheticTabletCenterOverride(nextRegionOverride.center)) {
      delete nextRegionOverride.center;
      changed = true;
    }

    const nextState = { ...current };

    if (current.tabletViewer) {
      nextState.tabletViewer = null;
      changed = true;
    }

    if (!changed) return;

    if (Object.keys(nextRegionOverride).length) {
      nextState.regionOverride = nextRegionOverride;
    } else {
      delete nextState.regionOverride;
    }

    routeStateRef.current = nextState;
    setRouteState(nextState);
    navigate(".", { replace: true, state: nextState, relative: "path" });
  }, [isAestheticTablet, navigate, rawPayload]);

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

  // PHASE 11UX — Channel Hub auto-bootstrap.
  // When the messages path mounts on a channel_hub verse and no room is
  // currently active, auto-select the first live room + its first channel.
  // Without this, channelListBlock falls back to the manifest snapshot
  // (which lacks first-class channel ids) and SELECT_CHANNEL emits a null
  // channelId, so chatBlock never sends `channel_id` to the API.
  useEffect(() => {
    if (!isMessagesPath(location.pathname)) return;
    if (verseManifest?.recipe?.key !== "channel_hub") return;
    if (!Array.isArray(verseRooms) || verseRooms.length === 0) return;
    const cur = routeStateRef.current || {};
    if (cur.activeRoomId) return;

    const firstRoom = verseRooms.find((r) => r && r.status !== "archived") || verseRooms[0] || null;
    if (!firstRoom) return;
    const firstChannel = (Array.isArray(firstRoom.channels) && firstRoom.channels[0]) || null;
    const roomLabel = firstRoom.name || "Room";
    const roomKey = String(firstRoom.name || firstRoom.slug || "").toLowerCase();
    setRouteState((s) => ({
      ...s,
      activeRoomId: Number(firstRoom.id) || null,
      activeRoomKey: roomKey,
      activeRoomLabel: roomLabel,
      activeRoom: firstRoom,
      activeChatroomSlug: roomKey,
      activeChannelId: firstChannel ? Number(firstChannel.id) : null,
      activeChannelSlug: firstChannel ? String(firstChannel.slug || "") : null,
      activeChannelKey: firstChannel ? `${roomKey}:${firstChannel.slug}` : null,
      activeChannel: firstChannel || null,
    }));
  }, [location.pathname, verseManifest?.recipe?.key, verseRooms]);

  useEffect(() => {
    if (!isSettingsPath(location.pathname)) return;
    const cur = routeStateRef.current || {};
    const cleaned = normalizeSettingsRouteState(cur);
    if (cleaned === cur) return;

    routeStateRef.current = cleaned;
    setRouteState(cleaned);
    navigate(".", { replace: true, state: cleaned, relative: "path" });
  }, [location.pathname, navigate, normalizeSettingsRouteState]);

  const handleIntent = useCallback(async (intent) => {
    if (!intent?.type) {
      logVerseDebugWarn("Bad intent:", intent);
      return;
    }

    const payload = intent.payload || {};

    try {
      switch (intent.type) {
        // GRUNGE / AESTHETICS
        case "FOCUS_AESTHETIC": {
          const { aestheticId } = payload;
          if (!aestheticId) return logVerseDebugWarn("FOCUS_AESTHETIC missing aestheticId");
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
          if (!threadId) return logVerseDebugWarn("OPEN_THREAD missing threadId");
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
          const resolvedRoom = resolveRoomPayload(payload.room || payload);
          if (!resolvedRoom?.roomKey && !resolvedRoom?.roomId) {
            return logVerseDebugWarn("OPEN_CHAT_ROOM missing room identity");
          }
          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("messages", {
              chatMode: null,
              activeRoomId: resolvedRoom.roomId,
              activeRoomKey: resolvedRoom.roomKey,
              activeRoomLabel: resolvedRoom.roomLabel || "Room",
              activeRoom: resolvedRoom.room || null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
              tabletViewer: null,
            });
            break;
          }
          nav("messages", {
            chatRoom: {
              roomId: resolvedRoom.roomId,
              channelKey: resolvedRoom.roomKey,
              label: resolvedRoom.roomLabel,
              room: resolvedRoom.room || null,
            },
          });
          break;
        }

        case "SHARE_POST": {
          const target = buildVersePostShareTarget(payload);
          if (!target) return logVerseDebugWarn("SHARE_POST missing postId");
          setRouteState((s) => {
            const overlayType = String(s?.overlayOverride?.type || "");
            if (!overlayType.startsWith("aestheticProfile")) return s;
            return { ...s, overlayOverride: null };
          });
          setShareSheetTarget(target);
          break;
        }

        case "SHARE_BOARD": {
          const target = buildBoardShareTarget(payload);
          if (!target) return logVerseDebugWarn("SHARE_BOARD missing boardId");
          setRouteState((s) => {
            const overlayType = String(s?.overlayOverride?.type || "");
            if (!overlayType.startsWith("aestheticProfile")) return s;
            return { ...s, overlayOverride: null };
          });
          setShareSheetTarget(target);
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
          if (!url) return logVerseDebugWarn("OPEN_EXTERNAL missing url");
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
          if (!key) return logVerseDebugWarn("UPDATE_VERSE_PREF missing key");

          try {
            const verseType = canonicalWriteVerseType;
            await axios.post("/verses/settings/path", { verseType, verseId: resolvedVerseId, path: key, value });
            await fetchVerseSettings();
          } catch (err) {
            logBestEffortIntentError("UPDATE_VERSE_PREF", err);
          }

          break;
        }

        case "SUBSCRIBE_VERSE": {
          const verseType = normalizeVerseAvailabilityKey(payload?.verseType || payload?.verseKey || payload?.target);
          if (!verseType) {
            logVerseDebugWarn("SUBSCRIBE_VERSE missing verseType");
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

        case "NAVIGATE_TO_FEED": {
          nav("feed");
          break;
        }

        case "OPEN_HOME": {
          const homeTarget = hasRoute(defaultSurface) ? defaultSurface : "feed";
          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection(homeTarget === "messages" ? "messages" : "feed", {
              chatMode: null,
              activeRoomId: null,
              activeRoomKey: null,
              activeRoom: null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
              tabletBoardSelection: null,
              tabletViewer: null,
            });
            break;
          }

          const nextState = {
            verseId: resolvedVerseId,
          };

          routeStateRef.current = nextState;
          setRouteState(nextState);

          navigate(`/verse/${verseName}/${homeTarget}`, {
            state: nextState,
          });
          break;
        }

        case "MARK_ACTIVITY_READ": {
          try {
            const verseType = canonicalWriteVerseType;
            const activityId = payload.activityId;
            if (activityId != null) {
              await axios.post("/verses/activity/read", { verseType, verseId: resolvedVerseId, ids: [activityId] });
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
          if (!seriesId) return logVerseDebugWarn(`${intent.type} missing seriesId`);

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
          if (!projectId) return logVerseDebugWarn("OPEN_TECH_PROJECT missing projectId");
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
          if (!postId) return logVerseDebugWarn("PROFILE_EXPANDED_GO_TO_POST missing postId");

          setRouteState((s) => {
            const verseType =
              payload?.verseType || s.activeVerseType || s.verseType || canonicalWriteVerseType;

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
                    post: null,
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

        case "OPEN_ROOMS": {
          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("messages", {
              chatMode: routeState?.chatMode || "dm",
              activeRoomId: routeState?.activeRoomId || null,
              activeRoomKey: routeState?.activeRoomKey || "__pm__",
              activeRoomLabel: routeState?.activeRoomLabel || null,
              activeRoom: routeState?.activeRoom || null,
              activeDmThreadId: routeState?.activeDmThreadId || null,
              activeDmThreadLabel: routeState?.activeDmThreadLabel || null,
              tabletViewer: null,
            });
            break;
          }

          setRouteState((s) => ({
            ...s,
            regionOverride: {
              ...(s.regionOverride || {}),
              right: {
                type: "discoverRooms",
                shell: { title: "Rooms", chrome: "surface", pad: "none" },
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

          logVerseDebugWarn("SAVE_JOINED_ROOMS is deprecated. Chatrooms are now tracker-routed.");

          break;
        }

        case "REMOVE_CHATROOM":
        case "REMOVE_JOINED_ROOM": {
          logVerseDebugWarn("REMOVE_JOINED_ROOM is deprecated. Chatrooms are now tracker-routed.");
          break;
        }

        case "OPEN_AESTHETIC_TRACKER": {
          if (isAestheticTablet) dispatchTabletUiClose();
          const trackerShell = isAestheticTablet
            ? {
                variant: "modal",
                width: "min(850px, calc(100vw - 48px))",
                maxWidth: "calc(100vw - 48px)",
                height: "min(1040px, calc(100dvh - 16px))",
                maxHeight: "calc(100dvh - 16px)",
                className: "v-overlay-panel--aesthetic-tracker-tablet",
                placeSelf: "center",
                justifySelf: "center",
                alignSelf: "center",
                margin: "0",
              }
            : {
                variant: "modal",
                width: "850px",
                maxWidth: "96vw",
                height: "min(88vh, 920px)",
                maxHeight: "88vh",
                placeSelf: "center",
                justifySelf: "center",
                alignSelf: "center",
              };
          setRouteState((s) => ({
            ...s,
            overlayOverride: {
              type: "aestheticTrackerOverlay",
              shell: trackerShell,
              props: {
                verseType: payload?.verseType || s.activeVerseType || s.verseType || canonicalWriteVerseType,
              },
            },
          }));
          break;
        }

        case "OPEN_ROOM_GATE": {
          const room = payload.room;
          if (!room?.key && !room?.name && room?.id == null) return;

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

        case "TOGGLE_VERSE_DRAWER": {
          const isOpen = routeState?.overlayOverride?.type === "verseDrawer";
          patchState({
            overlayOverride: isOpen
              ? null
              : {
                  type: "verseDrawer",
                  shell: {
                    variant: "modal",
                    width: "min(420px, 92vw)",
                    maxWidth: "92vw",
                    height: "fit-content",
                    maxHeight: "88vh",
                    placeSelf: "start end",
                    justifySelf: "end",
                    alignSelf: "start",
                    margin: "18px 18px 0 0",
                  },
                  props: {},
                },
          });
          break;
        }

        case "CLOSE_OVERLAY": {
          patchState({ overlayOverride: null });
          break;
        }

        case "OPEN_VERSE_ADMIN": {
          if (currentUserRole !== "owner") {
            toast.error("Only the verse owner can manage this verse.");
            break;
          }
          const requestedVerseId = Number(payload?.verseId);
          const adminVerseId = Number.isFinite(requestedVerseId) && requestedVerseId > 0
            ? requestedVerseId
            : resolvedVerseId;
          patchState({
            overlayOverride: {
              type: "verseOwnerPanel",
              shell: OWNER_PANEL_OVERLAY_SHELL,
              props: { verseId: adminVerseId },
            },
          });
          break;
        }

        case "ENTER_CHAT_ROOM": {
          const resolvedRoom = resolveRoomPayload(payload.room || payload);
          if (!resolvedRoom?.roomKey && !resolvedRoom?.roomId) return;

          // PHASE 11UX — Channel Hub recipe path. The recipe surface
          // already renders chatroomRail / channelList / channelStage in
          // dedicated regions, so we must NOT install the regionOverride
          // that the predefined chat flow uses (it would clobber the
          // chat_hub layout). We just update the active room + auto-select
          // the room's first channel; channelStage reads activeChannelId/
          // Key from routeState and refetches.
          if (verseManifest?.recipe?.key === "channel_hub") {
            const fullRoom = (Array.isArray(verseRooms)
              ? verseRooms.find((r) => Number(r?.id) === Number(resolvedRoom.roomId))
              : null) || resolvedRoom.room || null;
            const firstChannel = (fullRoom && Array.isArray(fullRoom.channels) && fullRoom.channels[0]) || null;

            setRouteState((s) => ({
              ...s,
              overlayOverride:    null,
              chatMode:           null,
              activeDmThreadId:   null,
              activeRoomId:       resolvedRoom.roomId,
              activeRoomKey:      resolvedRoom.roomKey,
              activeRoomLabel:    resolvedRoom.roomLabel || "Room",
              activeRoom:         fullRoom,
              activeChatroomSlug: (fullRoom?.name || resolvedRoom.roomKey || "").toLowerCase(),
              activeChannelId:    firstChannel ? Number(firstChannel.id) : null,
              activeChannelSlug:  firstChannel ? String(firstChannel.slug || "") : null,
              activeChannelKey:   firstChannel
                ? `${(fullRoom?.name || "").toLowerCase()}:${firstChannel.slug}`
                : null,
              activeChannel:      firstChannel || null,
            }));
            break;
          }

          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("messages", {
              chatMode: null,
              activeRoomId: resolvedRoom.roomId,
              activeRoomKey: resolvedRoom.roomKey,
              activeRoomLabel: resolvedRoom.roomLabel || "Room",
              activeRoom: resolvedRoom.room || null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
              tabletViewer: null,
            });
            break;
          }

          setRouteState((s) => {
            const verseType =
              payload.verseType || s.activeVerseType || s.verseType || canonicalWriteVerseType;

            return {
              ...s,
              overlayOverride: null,
              chatMode: null,
              activeDmThreadId: null,
              activeRoomId: resolvedRoom.roomId,
              activeRoomKey: resolvedRoom.roomKey,
              activeRoomLabel: resolvedRoom.roomLabel || "Room",
              activeRoom: resolvedRoom.room || null,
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
                    data: { room: resolvedRoom.room || null, room_id: resolvedRoom.roomId, channelKey: resolvedRoom.roomKey, verseType },
                    ui: { title: "Active", subtitle: `#${resolvedRoom.roomLabel || resolvedRoom.roomKey}` },
                    behavior: { room_id: resolvedRoom.roomId, channelKey: resolvedRoom.roomKey, verseType, windowSec: 60, limit: 80 },
                  },
                },

                center: {
                  type: "chat",
                  shell: { title: resolvedRoom.roomLabel || "Room", chrome: "surface", pad: "none" },
                  props: {
                    data: { room: resolvedRoom.room || null, room_id: resolvedRoom.roomId, channelKey: resolvedRoom.roomKey, verseType, kind: "room" },
                    ui: { title: resolvedRoom.roomLabel || "Room", showLeave: true },
                    behavior: { kind: "room", room_id: resolvedRoom.roomId, channelKey: resolvedRoom.roomKey, verseType, autoFetch: true },
                  },
                },
              },
            };
          });

          break;
        }

        case "LEAVE_CHAT_ROOM": {
          if (isAestheticTablet) {
            patchState({
              chatMode: "dm",
              activeRoomId: null,
              activeRoomKey: "__pm__",
              activeRoomLabel: null,
              activeRoom: null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
            });
            break;
          }
          setRouteState((s) => stripLiveChatState(s));
          break;
        }

        case "SELECT_CHANNEL": {
          setRouteState((s) => ({
            ...s,
            activeChannelId:    payload?.channelId != null ? Number(payload.channelId) : (s.activeChannelId ?? null),
            activeChannelKey:   payload?.channelKey   || s.activeChannelKey   || null,
            activeChannelSlug:  payload?.channelSlug  || s.activeChannelSlug  || null,
            activeChatroomSlug: payload?.chatroomSlug || s.activeChatroomSlug || null,
            activeChannel:      payload?.channel      || s.activeChannel      || null,
          }));
          break;
        }

        case "OPEN_PRIVATE_MESSAGES": {
          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("messages", {
              chatMode: "dm",
              activeRoomId: null,
              activeRoomKey: "__pm__",
              activeRoomLabel: null,
              activeRoom: null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
              tabletViewer: null,
            });
            break;
          }

          setRouteState((s) => {
            const base = stripLiveChatState(s);
            const ro = { ...(base?.regionOverride || {}) };

            return {
              ...base,
              overlayOverride: null,
              chatMode: "dm",
              activeRoomId: null,
              activeRoomKey: "__pm__",
              activeRoomLabel: null,
              activeRoom: null,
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
          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("feed", {
              chatMode: null,
              activeRoomId: null,
              activeRoomKey: null,
              activeRoomLabel: null,
              activeRoom: null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
            });
            break;
          }

          setRouteState((s) => stripLiveChatState(s));
          break;
        }

        case "OPEN_DM_THREAD": {
          const { threadId, label } = payload;
          if (!threadId) return logVerseDebugWarn("OPEN_DM_THREAD missing threadId");

          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("messages", {
              chatMode: "dm",
              activeRoomId: null,
              activeRoomKey: "__pm__",
              activeRoomLabel: null,
              activeRoom: null,
              activeDmThreadId: threadId,
              activeDmThreadLabel: label || null,
              tabletViewer: null,
            });
            break;
          }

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
              activeRoomId: null,
              activeRoomKey: "__pm__",
              activeRoomLabel: null,
              activeRoom: null,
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
          if (isAestheticTablet) {
            patchState({
              activeDmThreadId: null,
              activeDmThreadLabel: null,
              chatMode: "dm",
              activeRoomId: null,
              activeRoomKey: "__pm__",
              activeRoomLabel: null,
              activeRoom: null,
            });
            break;
          }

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

          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("viewProfile", {
              viewProfileSubAccId: subAccId,
              viewBoardId: null,
              viewBoardTitle: null,
            });
            break;
          }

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
        
        case "OPEN_SEED_ASSET_FOCUS": {
          const assetId = payload?.assetId || payload?.seedAssetId || null;
          if (!assetId) return logVerseDebugWarn("OPEN_SEED_ASSET_FOCUS missing assetId");
          if (isAestheticTablet) dispatchTabletUiClose();

          setRouteState((s) => {
            const verseType =
              payload?.verseType || s.activeVerseType || s.verseType || canonicalWriteVerseType;
            const postId = `seed:${assetId}`;
            const ro = { ...(s.regionOverride || {}) };
            const center = ro.center;
            const isExploreCenter =
              center?.type === "explore" || center?.type === "aestheticExplore";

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

            const prevCenter = isExploreCenter
              ? (s?.prevCenterOverrideBeforeExplore || null)
              : (center || null);

            ro.center = {
              type: "postFocus",
              key: `pf-${postId}`,
              shell: { title: "", chrome: "surface", pad: "none" },
              props: {
                data: { postId, verseType },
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

        // POST FOCUS (center override only)

        case "OPEN_VERSE_READER": {
          const postId = payload?.postId || payload?.itemId;
          if (!postId) return logVerseDebugWarn("OPEN_VERSE_READER missing postId");

          patchState({
            overlayOverride: {
              type: "verseReader",
              shell: {
                variant: "modal",
                width: "min(940px, 96vw)",
                maxWidth: "96vw",
                height: "min(92vh, 920px)",
                maxHeight: "92vh",
              },
              props: {
                postId,
                verseType: payload?.verseType || canonicalVerseType || verseName,
                initialPost: payload?.post || null,
              },
            },
          });
          break;
        }

        case "OPEN_VERSE_WATCH": {
          const postId = payload?.postId || payload?.itemId;
          if (!postId) return logVerseDebugWarn("OPEN_VERSE_WATCH missing postId");

          patchState({
            overlayOverride: {
              type: "verseWatch",
              shell: {
                variant: "modal",
                width: "min(1240px, 98vw)",
                maxWidth: "98vw",
                height: "min(94vh, 980px)",
                maxHeight: "94vh",
              },
              props: {
                postId,
                verseType: payload?.verseType || canonicalVerseType || verseName,
                viewerMode: payload?.viewerMode || "watch",
                seedItems: Array.isArray(payload?.seedItems) ? payload.seedItems : [],
                initialIndex: Number.isFinite(Number(payload?.initialIndex)) ? Number(payload.initialIndex) : 0,
                initialPost: payload?.post || null,
              },
            },
          });
          break;
        }

        case "OPEN_POST_FOCUS":
        case "OPEN_POST": {
          const postId = payload.postId || payload.itemId;
          const initialLeftView = payload.initialLeftView || null;
          if (!postId) return logVerseDebugWarn("OPEN_POST_FOCUS missing postId");

          setRouteState((s) => {
            const verseType =
              payload.verseType || s.activeVerseType || s.verseType || canonicalWriteVerseType;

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
                    post: payload?.post || ((center.props && center.props.data && center.props.data.post) || null),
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
                data: { postId, verseType, initialLeftView, post: payload?.post || null },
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
          const returnTo = payload?.ignorePFReturnTo ? null : routeStateRef.current?.postFocusReturnTo;

          if (isAestheticTablet && returnTo === "viewBoard") {
            navTabletSection("viewBoard", {
              postFocus: null,
              prevCenterOverrideBeforePostFocus: null,
              postFocusReturnTo: null,
            });
            break;
          }

          setRouteState((s) => {
            const ro = { ...(s.regionOverride || {}) };

            const prevCenter = s?.prevCenterOverrideBeforePostFocus || null;
            if (prevCenter) ro.center = prevCenter;
            else delete ro.center;

            const next = {
              ...s,
              regionOverride: ro,
              postFocus: null,
              postFocusReturnTo: null,
            };

            delete next.prevCenterOverrideBeforePostFocus;
            return next;
          });

          break;
        }

        // Clicking a related post while PostFocus is open
        case "POSTFOCUS_OPEN_POST": {
          const postId = payload.postId || payload.itemId;
          if (!postId) return logVerseDebugWarn("POSTFOCUS_OPEN_POST missing postId");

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
                    post: payload?.post || ((center.props && center.props.data && center.props.data.post) || null),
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
          if (isAestheticTablet) dispatchTabletUiClose();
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
                  verseType: payload?.verseType || s.activeVerseType || s.verseType || canonicalWriteVerseType,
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
          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("explore", { tabletViewer: null });
            break;
          }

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
          if (isAestheticTablet) {
            dispatchTabletUiClose();
            navTabletSection("feed", { tabletViewer: null });
            break;
          }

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
          if (isAestheticTablet) dispatchTabletUiClose();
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
                verseType: prev?.verseType || canonicalWriteVerseType,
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
          const nextState = buildSettingsRouteState({}, {
            sectionId: String(sectionId),
            backTo,
          });

          routeStateRef.current = nextState;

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

          const nextState = buildSettingsRouteState(cur, { sectionId });
          routeStateRef.current = nextState;
          setRouteState(nextState);
          navigate(".", { replace: true, state: nextState, relative: "path" });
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
          if (isAestheticTablet) dispatchTabletUiClose();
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

        case "OPEN_AESTHETIC_TABLET_BOARD": {
          const boardId = payload?.boardId || payload?.board?.id || null;
          if (!boardId) break;
          dispatchTabletUiClose();

          // If we're in viewProfile, redirect to viewBoard instead of the user's own board section
          if (isAestheticTablet && tabletSection === "viewProfile") {
            navTabletSection("viewBoard", {
              viewBoardId: boardId,
              viewBoardTitle:
                payload?.boardTitle ||
                payload?.board?.title ||
                payload?.board?.name ||
                "Board",
            });
            break;
          }

          navTabletSection("board", {
            tabletViewer: null,
            tabletBoardSelection: {
              boardId,
              boardTitle:
                payload?.boardTitle ||
                payload?.board?.title ||
                payload?.board?.name ||
                "Board",
              items: Array.isArray(payload?.items)
                ? payload.items
                : (Array.isArray(payload?.board?.items) ? payload.board.items : []),
              originProfileSubAccId:
                payload?.originProfileSubAccId ||
                payload?.board?.originProfileSubAccId ||
                payload?.board?.subAccId ||
                subAccnt?.id ||
                null,
              readOnly: !!payload?.readOnly,
              profileIdentity: payload?.profileIdentity || null,
            },
          });
          break;
        }

        case "OPEN_AESTHETIC_TABLET_BOARD_SECTION": {
          dispatchTabletUiClose();
          navTabletSection("board", {
            tabletViewer: null,
            tabletBoardSelection: null,
          });
          break;
        }

        case "OPEN_AESTHETIC_TABLET_VIEWER": {
          const section = payload?.section === "board" ? "board" : "profile";
          const startPostId = payload?.startPostId || payload?.post?.id || null;
          if (!startPostId) break;
          dispatchTabletUiClose();
          // Stay in viewProfile when viewing a post from a viewed user's profile
          const targetSection = tabletSection === "viewProfile" ? "viewProfile" : section;
          navTabletSection(targetSection, {
            tabletViewer: {
              section,
              source: payload?.source || section,
              startPostId,
              items: moveClickedPostFirst(payload?.items || [], startPostId),
              identity: payload?.identity || null,
              readOnly: !!payload?.readOnly,
              fromBoardId: payload?.fromBoardId || null,
            },
          });
          break;
        }

        case "CLEAR_AESTHETIC_TABLET_VIEWER": {
          patchState({ tabletViewer: null });
          break;
        }

        case "OPEN_AESTHETIC_TABLET_FEED_SEED": {
          dispatchTabletUiClose();
          navTabletSection("feed", {
            feedSeed: payload?.seed || null,
            aestheticFilter: null,
            postFocus: null,
            prevCenterOverrideBeforePostFocus: null,
            prevCenterOverrideBeforeExplore: null,
            tabletViewer: null,
          });
          break;
        }

        case "CLOSE_VIEW_PROFILE": {
          dispatchTabletUiClose();
          navTabletSection("feed", {
            viewProfileSubAccId: null,
            viewBoardId: null,
            viewBoardTitle: null,
          });
          break;
        }

        case "OPEN_AESTHETIC_TABLET_VIEW_BOARD": {
          const boardId = payload?.boardId || null;
          if (!boardId) break;
          dispatchTabletUiClose();
          navTabletSection("viewBoard", {
            viewBoardId: boardId,
            viewBoardTitle: payload?.boardTitle || "Board",
          });
          break;
        }

        case "CLOSE_VIEW_BOARD": {
          dispatchTabletUiClose();
          navTabletSection("viewProfile", {
            viewBoardId: null,
            viewBoardTitle: null,
          });
          break;
        }

        case "OPEN_AESTHETIC_TABLET_POST_FOCUS": {
          const postId = payload?.postId || payload?.itemId || null;
          if (!postId) break;
          dispatchTabletUiClose();

          const returnTo = payload?.returnTo || null;
          let targetSection = "feed";
          if (
            isAestheticTablet &&
            tabletSection === "board" &&
            !!routeStateRef.current?.tabletBoardSelection?.boardId
          ) {
            targetSection = "board";
          }

          const nextState = {
            ...stripLiveChatState(stripEphemeral(routeStateRef.current || {})),
            verseId: resolvedVerseId,
            tabletViewer: null,
            activeDmThreadId: null,
            activeDmThreadLabel: null,
            chatMode: null,
            activeRoomKey: null,
            postFocusReturnTo: returnTo,
          };
          routeStateRef.current = nextState;
          setRouteState(nextState);
          navigate(`/verse/${verseName}/${targetSection}?focusPostId=${encodeURIComponent(String(postId))}`, {
            state: nextState,
          });
          break;
        }

        default:
          logVerseDebugWarn("Unknown Intent:", intent);
      }
    } catch (e) {
      console.error("Intent handler failed:", intent, e);
    }
  }, [nav, hasRoute, resolvedVerseId, verseName, subAccnt?.id, subAccnt?.versetype, canonicalVerseType, canonicalWriteVerseType, navigate, stripLiveChatState, buildSettingsRouteState, location.pathname, logBestEffortIntentError, fetchVerseSettings, patchState, allowedTosOrigins, dispatchTabletUiClose, isAestheticTablet, navTabletSection, tabletSection, currentUserRole, buildVersePostShareTarget, buildBoardShareTarget]);

  useEffect(() => {
    if (focusPostIdFromQuery) return;
    focusPostIntentHandledRef.current = "";
  }, [focusPostIdFromQuery]);

  useEffect(() => {
    const postId = String(focusPostIdFromQuery || "").trim();
    if (!postId || !verseName || !resolvedVerseId || !rawPayload) return;

    const handledKey = `${verseName}:${postId}`;
    if (focusPostIntentHandledRef.current === handledKey) return;

    const onFeedPath = /\/feed(?:[/?#]|$)/i.test(String(location.pathname || ""));
    const onBoardPath = /\/board(?:[/?#]|$)/i.test(String(location.pathname || ""));
    if (!onFeedPath && !onBoardPath) {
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
    const postId = String(focusPostIdFromQuery || "").trim();
    if (!postId || !verseName || !resolvedVerseId || !rawPayload) return;

    const onFeedPath = /\/feed(?:[/?#]|$)/i.test(String(location.pathname || ""));
    const onBoardPath = /\/board(?:[/?#]|$)/i.test(String(location.pathname || ""));
    if (!onFeedPath && !onBoardPath) return;
    if (String(routeState?.postFocus?.postId || "") !== postId) return;

    const nextQuery = new URLSearchParams(location.search || "");
    nextQuery.delete("focusPostId");

    const nextState = {
      ...(routeStateRef.current || {}),
      verseId: resolvedVerseId,
    };

    navigate(
      {
        pathname: location.pathname,
        search: nextQuery.toString() ? `?${nextQuery.toString()}` : "",
        hash: location.hash,
      },
      {
        replace: true,
        state: nextState,
      }
    );
  }, [
    focusPostIdFromQuery,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    rawPayload,
    resolvedVerseId,
    routeState?.postFocus?.postId,
    verseName,
  ]);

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
        verseType: canonicalVerseType || "",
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

  // Deep-link: ?surface=profile-boards → open profile expanded with boards tab (laptop)
  useEffect(() => {
    const surface = String(surfaceFromQuery || "").trim().toLowerCase();
    if (surface !== "profile-boards" || !rawPayload || !subAccnt?.id) return;

    const handledKey = `${verseName}:profile-boards`;
    if (profileBoardsIntentHandledRef.current === handledKey) return;
    profileBoardsIntentHandledRef.current = handledKey;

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
          subAccId: subAccnt.id,
          tab: "boards",
          focusBoards: true,
        },
      },
    }));
  }, [rawPayload, subAccnt?.id, surfaceFromQuery, verseName]);

  // Provide params + location state to blocks if needed later
  const ownerUserId = verse?.owner_user_id ?? null;

  // PHASE-4 Runtime Kernel (frontend half).
  // `verseRuntime` is the canonical runtime-truth slice exposed to blocks via
  // `useVerseRuntime()`. Resolved once here so every block reads the same
  // `(userId, verseId, verseName, verseType, subaccountId, subaccount, mode)`
  // instead of inventing ad hoc fallback chains.
  const verseRuntime = useMemo(() => {
    const userId =
      subAccnt?.user_id ??
      subAccnt?.userId ??
      null;
    return {
      userId,
      verseId: resolvedVerseId ?? null,
      verseName,
      verseType: canonicalVerseType,
      subaccountId: subAccnt?.id ?? null,
      subaccount: subAccnt || null,
      mode: canonicalVerseMode,
    };
  }, [canonicalVerseMode, canonicalVerseType, subAccnt, resolvedVerseId, verseName]);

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
    isAestheticTablet,
    tabletSection,
    verseSettings,
    refetchVerseSettings: fetchVerseSettings,
    refetchVerse,
    applyVerseUpdate,
    refreshVerseRooms,
    ownerUserId,
    currentUserRole,
    memberCount: verse?.member_count ?? null,
    verseRooms,
    rawPayload,
    verseRuntime,
    verseManifest,
  }), [verseName, resolvedVerseId, subAccnt, patchUserSubAccount, navigate, handleIntent, params, routeState, setRouteState, isAestheticTablet, tabletSection, verseSettings, fetchVerseSettings, refetchVerse, applyVerseUpdate, refreshVerseRooms, ownerUserId, currentUserRole, verse?.member_count, verseRooms, rawPayload, verseRuntime, verseManifest]);

  if (verseRouteUnauthorized) return null;

  if (!rawPayload) {
    const loadingVerseKey = normalizeVerseAvailabilityKey(canonicalVerseType || verseName);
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

  const aestheticTabletMessageDetailOpen =
    isAestheticTablet &&
    tabletSection === "messages" &&
    (
      !!routeState?.activeDmThreadId ||
      !!routeState?.activeRoomId ||
      (!!routeState?.activeRoomKey && String(routeState.activeRoomKey) !== "__pm__")
    );
  const aestheticTabletBoardDetailOpen =
    isAestheticTablet &&
    tabletSection === "board" &&
    !!routeState?.tabletBoardSelection?.boardId;
  const aestheticTabletViewProfileOpen =
    isAestheticTablet && tabletSection === "viewProfile";
  const aestheticTabletViewBoardOpen =
    isAestheticTablet && tabletSection === "viewBoard";
  const aestheticTabletFullDetailOpen =
    aestheticTabletMessageDetailOpen || aestheticTabletBoardDetailOpen || aestheticTabletViewProfileOpen || aestheticTabletViewBoardOpen;

  return (
    <VerseContext.Provider value={ctxValue}>
      <Routes>
        <Route path="/" element={<Navigate to={defaultSurface} />} />

        {/* Base */}
        <Route path="feed" element={routeEl("feed")} />
        <Route path="explore" element={isAestheticTablet ? routeEl("feed") : <Navigate to={`/verse/${verseName}/feed`} replace />} />
        <Route path="messages" element={isAestheticTablet ? routeEl("feed") : routeEl("messages")} />

        {/* Profile: allow BOTH self and other users */}
        <Route path="profile" element={isAestheticTablet ? routeEl("feed") : routeEl("profile")} />
        <Route path="profile/:id" element={routeEl("profile")} />

        {/* Grunge focused aesthetic */}
        <Route path="aesthetic/:id" element={hasRoute("aesthetic") ? routeEl("aesthetic") : <div>Focused Aesthetic View</div>} />

        {/* Optional: if these exist in DB, they will work immediately */}
        <Route path="news" element={routeEl("news")} />
        <Route path="watchlist" element={routeEl("watchlist")} />
        <Route path="art" element={routeEl("art")} />
        <Route path="board" element={isAestheticTablet ? routeEl("feed") : routeEl("board")} />
        <Route path="viewProfile" element={isAestheticTablet ? routeEl("feed") : <Navigate to={`/verse/${verseName}/feed`} replace />} />
        <Route path="viewBoard" element={isAestheticTablet ? routeEl("feed") : <Navigate to={`/verse/${verseName}/feed`} replace />} />

        {/* Series / projects with params (payload must exist under these keys to be meaningful) */}
        <Route path="series/:seriesId" element={routeEl("series")} />
        <Route path="project/:projectId" element={routeEl("project")} />
        <Route path="project/new" element={routeEl("project")} />

        {/*Settings */}
        <Route path="settings" element={routeEl("settings")} />
        <Route path="*" element={<Navigate to={defaultSurface} replace />} />
      </Routes>

      {isAestheticTablet && tabletSection ? (
        <>
          {!aestheticTabletFullDetailOpen ? (
            <AestheticTabletTrackerRail
              active={AESTHETIC_TABLET_SECTIONS.has(tabletSection)}
              initialTheme={readCachedAestheticTrackerTheme(subAccnt)}
              onOpenTracker={() =>
                handleIntent({
                  type: "OPEN_AESTHETIC_TRACKER",
                  payload: { verseType: canonicalWriteVerseType, verseId: resolvedVerseId },
                })
              }
            />
          ) : null}
          {!aestheticTabletFullDetailOpen ? (
            <AestheticTabletBottomDock
              activeSection={tabletSection}
              profilePfp={subAccnt?.profiledata?.pfp || subAccnt?.profileData?.pfp || ""}
              fallbackPfp={import.meta.env.VITE_DEFAULT_PFP_URL || ""}
              onNavigate={(section) => {
                dispatchTabletUiClose();
                if (section === "board") {
                  navTabletSection("board", {
                    tabletViewer: null,
                    tabletBoardSelection: null,
                  });
                  return;
                }
                if (section === "messages") {
                  navTabletSection("messages", {
                    chatMode: "dm",
                    activeRoomKey: "__pm__",
                    activeRoomLabel: null,
                    activeDmThreadId: null,
                    activeDmThreadLabel: null,
                    tabletViewer: null,
                  });
                  return;
                }
                navTabletSection(section, {
                  tabletViewer: null,
                });
              }}
            />
          ) : null}
        </>
      ) : null}

      <ShareSheetModal
        open={!!shareSheetTarget}
        target={shareSheetTarget}
        onClose={closeShareSheet}
      />
    </VerseContext.Provider>
  );
}
