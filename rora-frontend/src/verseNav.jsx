import { roomCreationAllowed } from "./verses/roomCreationCapability.js";
import { resolveChannelAccess } from "./commands/pages/channelAccessOperations.js";
import { serviceFailureText } from "./api/servicePresentation.js";
// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: mixed (self-verse and shared)
// Policy: Verse-shell navigation/dispatch. Hosts the slug→numeric resolver and the verse intent reducer. Self-verse instance routing is mixed with shell navigation.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router";
import { useState, useEffect, useCallback, useMemo, useRef, useLayoutEffect, startTransition } from "react";
import toast from "react-hot-toast";
import { confirmRora } from "./platform/confirmRora.js";
import { confirmVerseJoined } from "./main/utils/verseJoinedToast.js";
import { verseDisplayName } from "./main/utils/verseDisplay.js";
import { getVerseMeta } from "./main/utils/verseVisuals.js";
import { VerseContext } from "./verseContext.js";
import { readLayoutViewport, toLayoutLength } from "./displayScale/displayScale.js";
import axios from "./axios.jsx";
import Verse from "./Verse.jsx";
import VerseEntryLoading from "./verses/VerseEntryLoading.jsx";
import { verseEntryPresentation } from "./verses/verseEntryPresentation.js";
import VerseUpdateRequired from "./verses/VerseUpdateRequired.jsx";
import { recipeCompatibilityForBuild } from "./main/contracts/installedClient.js";
import { isNativeTrial as isInstalledBuild } from "./platform/native.js";
import ShareSheetModal from "./main/components/ShareSheetModal.jsx";
import AestheticTrackerCard from "./blocks/features/aestheticTrackerCard.jsx";
import { ImageI, MessageS, OverviewS, PersonalS, SparklesI, UserI } from "./assets/svg.jsx";
import { isVerseRouteAuthorized, normalizeVerseAvailabilityKey } from "./main/utils/verseAvailability.js";
import { getSafeNavigationTarget, parseAllowedOrigins, toClientPath } from "./main/utils/safeNavigation.js";
import { MAIN_TABLET_MEDIA_QUERY } from "./main/utils/tabletMedia.js";
import {
  createActiveDeepLinkReturn,
  readPendingDeepLinkOrigin,
  resolveDeepLinkOrigin,
} from "./main/utils/deepLinkReturn.js";
// PHASE 7 — Verse Runtime mobile hardening. Reuse the Phase 1 mobile
// primitives WITHOUT borrowing Main's `.main-shell-root.is-phone` chrome.
// `useMobileViewport` only reads the <600px media query; `useKeyboardInset`
// publishes `--mobile-keyboard-inset` onto the runtime root so the Channel
// Hub composer can lift above the OS keyboard. Neither touches Main state.
import useMobileViewport from "./main/mobile/useMobileViewport.js";
import useKeyboardInset from "./main/mobile/useKeyboardInset.js";
import useFocusLinkLanding from "./platform/useFocusLinkLanding.js";
import useBodyScrollLock from "./main/mobile/useBodyScrollLock.js";
import { useSwipeBack } from "./main/mobile/swipeGestures.js";
import { dismissNativeTop, nativeBackGoesBack } from "./platform/backStack.js";
import { sealAestheticBack } from "./verses/aestheticPhone/aestheticBackBoundary.js";
import { AESTHETIC_ROOMS_ENABLED } from "./verses/aestheticPhone/aestheticRooms.js";
import { rememberVerseLeft, verseEntryIndex } from "./platform/verseHistory.js";
// AESTHETIC PHONE — Phase 1. Runtime-owned phone shell for the Aesthetic
// Verse. Mounted ONLY when `normalizedVerseName === "aesthetics"` and the
// phone viewport hook reports a phone. It does not import Main chrome, the
// Main dock, or `MainContext`. The desktop and tablet Aesthetic paths are
// untouched and continue to take precedence at their own viewports.
import AestheticPhoneShell from "./verses/aestheticPhone/AestheticPhoneShell.jsx";
import { useTrackerChangeIndicator } from "./verses/aestheticTrackerSignal.js";
import { sharedTrackerSnapshot } from "./verses/aestheticTrackerShared.js";
import { TRACKER_SHARE_MESSAGE, trackerCardSnapshot } from "./verses/aestheticTrackerDisplay.js";
// Variant Layer Gate K (§16) — owner-only end-to-end config invalidation. The
// hook subscribes ONLY when the current viewer OWNS this verse and the frontend
// flag is set; the server capability endpoint gates the rest (canonical + realtime
// + secret). A stale signal triggers an authoritative refetchVerse — the broadcast
// is never applied as configuration.
import { useVerseConfigInvalidation } from "./verses/configInvalidation/useVerseConfigInvalidation.js";
// Command Panel V2 — Phase 0. `handleIntent` no longer returns `void`. The 32
// arms a Command Panel row can execute return a typed result the panel awaits,
// reports and focuses from. Arms nothing in the panel reaches are unchanged and
// still return `undefined`; the panel's allowlist is what keeps them out, so no
// live path had to be rewritten to close the panel's silent-failure surface.
import {
  COMMAND_FOCUS,
  COMMAND_REASON,
  accepted,
  completed,
  failed,
  partiallyApplied,
  unavailable,
} from "./commands/commandResult.js";
import { dispatchRuntimeWindowAction } from "./commands/runtimeEventBridge.js";
import { PANEL_TIER, VERSE_ROLE, resolvePanelTier, resolveVerseActor } from "./commands/verseAuthority.js";

// Read at every `completed` whose destination is a surface the user is now
// looking at — a route, a focused region, a re-rendered section. Returning
// focus to a command row that no longer exists would drop the caret on
// `document.body`, which is the failure the focus contract exists to prevent.
const COMMAND_FOCUS_DESTINATION = COMMAND_FOCUS.DESTINATION;
import { HUB_HISTORY_STATE_KEY } from "./blocks/features/channel-hub/runtime/semanticNavigation.js";
import { READER_HISTORY_STATE_KEY } from "./blocks/features/reader/readerRuntimeModel.js";
import { SHOWCASE_HISTORY_STATE_KEY } from "./blocks/features/showcase/showcaseRuntimeModel.js";
// Channel Hub Profile Overlay V1 — the canonical recipe-owned member profile.
import {
  ChannelHubProfileHost,
  captureProfileTrigger,
} from "./blocks/features/channel-hub/profile/index.js";
import {
  structuredConfigRoutesEnabled,
  submitOwnerConfigMutation,
  generateIdempotencyKey,
} from "./verses/configCore/ownerConfigMutationAdapter.js";
import {
  createDesignStudioRuntimeLaunch,
  isLegacyChannelHubDesignIntentRetired,
} from "./main/utils/channelHubDesignAuthority.js";
import { DESIGN_STUDIO_SHELL } from "./main/utils/designStudioOverlayShell.mjs";
import { dispatchRecipeRuntimeAction } from "./commands/recipeRuntimeActionRegistry.js";
import "./verses/aestheticPhone/verse-aesthetic-phone.css";
import "./verseNav.css";
import { DESTRUCTIVE_ACTION, confirmDestructive } from "./commands/commandConfirmation.js";
import { holdBackgroundInertAll } from "./utils/backgroundInert.js";
import { verseContentCache } from "./verses/verseContentCache.js";

const AESTHETIC_TABLET_CLOSE_UI_EVENT = "rora:aesthetic-tablet-close-ui";
const AESTHETIC_TABLET_MEDIA_QUERY = [
  "(min-width: 600px) and (max-width: 1099px)",
  MAIN_TABLET_MEDIA_QUERY,
].join(", ");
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
  // The bare verse root (no section segment) is the home/feed surface, so the
  // tablet shell treats `/verse/<slug>` exactly like `/verse/<slug>/feed`.
  if (/^\/verse\/[^/]+\/?$/.test(path)) return "feed";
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

function AestheticTabletTrackerRail({ active, onOpenTracker, initialTheme, userSubAccount, verseType, verseId }) {
  const { hasChange: trackerHasChange, markSeen: markTrackerSeen } = useTrackerChangeIndicator({
    userSubAccount,
    verseType,
    verseId,
  });
  const dragStartRef = useRef(null);
  const dragCleanupRef = useRef(null);
  const triggerRef = useRef(null);
  const widgetRef = useRef(null);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [top, setTop] = useState(210);
  const [trackerTheme, setTrackerTheme] = useState(() => ({
    bg: initialTheme?.bg || "#241d28",
    border: initialTheme?.border || "#745f7d",
    accent: initialTheme?.accent || "#d96f68",
  }));

  const clampTop = useCallback((value) => {
    const min = 108;
    const max = Math.max(min, readLayoutViewport().height - 176);
    return Math.max(min, Math.min(max, value));
  }, []);

  useEffect(() => {
    const sync = () => setTop((prev) => clampTop(prev || Math.round(readLayoutViewport().height * 0.42)));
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
      accent: initialTheme?.accent || prev.accent || "#d96f68",
    }));
  }, [initialTheme?.accent, initialTheme?.bg, initialTheme?.border]);

  useEffect(() => {
    const close = () => setWidgetOpen(false);
    window.addEventListener(AESTHETIC_TABLET_CLOSE_UI_EVENT, close);
    return () => window.removeEventListener(AESTHETIC_TABLET_CLOSE_UI_EVENT, close);
  }, []);

  useBodyScrollLock(active && widgetOpen);

  useEffect(() => {
    if (!active || !widgetOpen || typeof document === "undefined") return undefined;
    const previouslyFocused = document.activeElement;
    const background = document.querySelector(".rora-verse-runtime .verse-surface");
    const dock = document.querySelector(".aest-tablet-bottom-dock");
    // Release 2.2.17 (owner item 9, freezes): shared, counted holds; see utils/backgroundInert.js.
    const releaseHidden = holdBackgroundInertAll([background, dock].filter(Boolean), { ariaHidden: true });

    const focusFrame = window.requestAnimationFrame(() => {
      widgetRef.current?.querySelector("button")?.focus();
    });
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setWidgetOpen(false);
        return;
      }
      if (event.key !== "Tab" || !widgetRef.current) return;
      const controls = Array.from(widgetRef.current.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ));
      if (controls.length === 0) {
        event.preventDefault();
        widgetRef.current.focus();
        return;
      }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", onKeyDown);
      releaseHidden();
      const restoreTarget = triggerRef.current || previouslyFocused;
      window.requestAnimationFrame(() => restoreTarget?.focus?.());
    };
  }, [active, widgetOpen]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const activeClass = active && widgetOpen;
    document.body.classList.toggle("is-aesthetic-tablet-tracker-widget-open", activeClass);
    return () => document.body.classList.remove("is-aesthetic-tablet-tracker-widget-open");
  }, [active, widgetOpen]);

  const openFullTracker = useCallback(() => {
    window.dispatchEvent(new Event(AESTHETIC_TABLET_CLOSE_UI_EVENT));
    onOpenTracker();
  }, [onOpenTracker]);

  const startDrag = useCallback((event) => {
    dragCleanupRef.current?.();
    const originY = "clientY" in event ? event.clientY : 0;
    dragStartRef.current = { pointerY: originY, top };

    const onMove = (moveEvent) => {
      if (!dragStartRef.current) return;
      // Pointer deltas are viewport pixels; the puck top is a layout length.
      const next = dragStartRef.current.top + toLayoutLength(moveEvent.clientY - dragStartRef.current.pointerY);
      setTop(clampTop(next));
    };

    const onUp = () => {
      dragStartRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      dragCleanupRef.current = null;
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    dragCleanupRef.current = onUp;
  }, [clampTop, top]);

  useEffect(() => () => dragCleanupRef.current?.(), []);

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
          "--aest-tablet-tracker-accent": trackerTheme?.accent || "#d96f68",
          "--aest-tablet-tracker-border": trackerTheme?.border || "#745f7d",
          "--aest-tablet-tracker-bg": trackerTheme?.bg || "#241d28",
        }}
      >
        <div className="aest-tablet-tracker-rail__hitbox" />

        {!widgetOpen ? (
          <button
            ref={triggerRef}
            type="button"
            className="aest-tablet-tracker-rail__button"
            data-has-change={trackerHasChange ? "true" : "false"}
            onClick={() => {
              markTrackerSeen();
              window.dispatchEvent(new Event(AESTHETIC_TABLET_CLOSE_UI_EVENT));
              setWidgetOpen(true);
            }}
            onPointerDown={startDrag}
            aria-label={trackerHasChange ? "Open tracker — your aesthetic shifted" : "Open tracker widget"}
            title="Tracker"
          >
            <SparklesI size={20} />
            {trackerHasChange ? (
              <span className="aest-tracker-pulse" data-role="tracker-change-indicator" aria-hidden="true" />
            ) : null}
          </button>
        ) : (
          <div
            ref={widgetRef}
            className="aest-tablet-tracker-rail__widget"
            onPointerDown={startDrag}
            role="dialog"
            aria-modal="true"
            aria-label="Aesthetic tracker preview"
            tabIndex={-1}
          >
            <AestheticTrackerCard
              variant="tabletMini"
              className="aest-tablet-tracker-card"
              onThemeChange={setTrackerTheme}
            />
            <div className="aest-tablet-tracker-rail__actions">
              <button type="button" onClick={() => setWidgetOpen(false)}>Close</button>
              <button type="button" className="is-primary" onClick={openFullTracker}>Open Tracker</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function toVerseEntryError(error, stage) {
  const service = serviceFailureText(error, null);
  if (service) return service;

  const status = Number(error?.response?.status || 0);
  if (status === 401 || status === 403) {
    return "You do not currently have access to this Verse.";
  }
  if (status === 404) {
    return "This Verse could not be found. It may have moved or become unavailable.";
  }
  if (status === 429) {
    return "Too many entry attempts were made. Wait a moment, then try again.";
  }
  if (status >= 500) {
    return "The Verse could not be opened right now. Your place is safe—please try again.";
  }

  return stage === "resolve"
    ? "We could not locate this Verse. Check your connection and try again."
    : "We could not finish opening this Verse. Please try again.";
}

function MissingRoute({ routeKey }) {
  return (
    <div style={{ padding: "1rem" }} role="status">
      <h3>This section is unavailable.</h3>
      <p>{routeKey ? "The Verse has not published this section yet." : "Try another section or return later."}</p>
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
  const overviewIntentHandledRef = useRef("");
  const prevTabletSectionRef = useRef(null);
  const explicitVerseExitRef = useRef(false);
  // Where this Verse began in history. Once it is left, Back on the screen it
  // left to skips every entry it added (platform/verseHistory.js).
  const verseEntryIndexRef = useRef(undefined);
  if (verseEntryIndexRef.current === undefined) verseEntryIndexRef.current = verseEntryIndex();
  useEffect(() => () => {
    if (explicitVerseExitRef.current) rememberVerseLeft(verseEntryIndexRef.current);
  }, []);
  const deepLinkReturnRef = useRef(createActiveDeepLinkReturn(resolveDeepLinkOrigin(state)));

  // Keep local routeState in sync when navigation updates location.state
  useEffect(() => {
    const nextState = state && typeof state === "object" ? { ...state } : {};
    routeStateRef.current = nextState;
    setRouteState(nextState);
  }, [state]);

  // Generic Main entry points persist their origin during MainShell's passive
  // cleanup. Read once more after commit so those handoffs are available even
  // when this Verse rendered before the old shell's cleanup ran.
  useEffect(() => {
    if (deepLinkReturnRef.current) return;
    deepLinkReturnRef.current = createActiveDeepLinkReturn(resolveDeepLinkOrigin(state));
  }, [state]);

  useEffect(() => {
    routeStateRef.current = routeState;
  }, [routeState]);

  const navigate = useNavigate();
  const returnToDeepLinkOrigin = useCallback(() => {
    const destination = deepLinkReturnRef.current?.();
    if (!destination) return false;

    explicitVerseExitRef.current = true;
    deepLinkReturnRef.current = null;
    readPendingDeepLinkOrigin({ consume: true });
    navigate(destination.path, {
      replace: true,
      state: destination.state,
    });
    return true;
  }, [navigate]);
  // Persist router state at the CURRENT location without changing it.
  //
  // These calls used to use `navigate(".", { relative: "path" })`, which
  // resolves to the pathname alone and therefore silently dropped the query
  // string. Any recipe that owns URL state (Reader's section/topic/work
  // coordinates) had its deep links erased on mount by the verseId/verseType
  // sync effect below, so direct entry and refresh could not restore state.
  // The search string is part of "where we already are" and must survive a
  // state-only replace.
  const replaceRouteLocationState = useCallback((nextState) => {
    navigate(
      { pathname: window.location.pathname, search: window.location.search, hash: window.location.hash },
      { replace: true, state: nextState },
    );
  }, [navigate]);
  const [isTabletViewport, setIsTabletViewport] = useState(() => (
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(AESTHETIC_TABLET_MEDIA_QUERY).matches
      : false
  ));
  const [shareSheetTarget, setShareSheetTarget] = useState(null);

  // PHASE 7 — Verse Runtime phone marker. `.rora-verse-runtime.is-phone` is
  // the runtime-owned phone root (distinct from Main's `.main-shell-root`).
  // All runtime phone CSS hangs off it; below 600px it lets the keyboard
  // hook write `--mobile-keyboard-inset` onto a real box (display:contents
  // on desktop/tablet keeps the wrapper layout-invisible there).
  const { isPhone: isVersePhone } = useMobileViewport();
  const verseRuntimeRef = useRef(null);
  useFocusLinkLanding(verseRuntimeRef, location);
  const { keyboardInset } = useKeyboardInset({ enabled: isVersePhone, targetRef: verseRuntimeRef });
  // AESTHETIC PHONE Phase 1 — phone branch beside the existing Aesthetic
  // tablet branch. The shell mounts only when the verse is Aesthetic AND the
  // runtime is in the <600px phone viewport. Tablet path is untouched and
  // continues to use `isAestheticTablet` (tablet media query).
  const isAestheticPhone = normalizedVerseName === "aesthetics" && isVersePhone;
  const verseRuntimeClassName = useMemo(
    () => [
      "rora-verse-runtime",
      isVersePhone ? "is-phone" : "",
      isAestheticPhone ? "is-aesthetic-phone" : "",
    ].filter(Boolean).join(" "),
    [isAestheticPhone, isVersePhone]
  );
  // Frontend-only marker required by the blueprint. The compiled
  // `data-archetype` attribute is only set on `.verse-surface` for self-
  // verses (see Verse.jsx); Aesthetic is predefined, so we stamp the marker
  // directly on the runtime root so phone CSS can scope to
  // `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`. This does
  // NOT change Main, the tablet path, or the self-verse archetype contract.
  const verseRuntimeArchetype = isAestheticPhone ? "aesthetic" : undefined;

  useEffect(() => {
    const mql = window.matchMedia(AESTHETIC_TABLET_MEDIA_QUERY);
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
    toast.error("This Verse is not available yet.", { id: "verse-unauthorized" });
    navigate("/app", { replace: true });
  }, [navigate, verseRouteUnauthorized]);

  const queryFromUrl = useMemo(() => {
    const query = new URLSearchParams(location.search || "");
    const itemQuery = new URLSearchParams(query);
    if (!itemQuery.has("focusPostId") && itemQuery.has("postId")) {
      itemQuery.set("focusPostId", itemQuery.get("postId"));
    }
    itemQuery.delete("postId");
    return {
      feedItemSearch: itemQuery.toString() ? `?${itemQuery.toString()}` : "",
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

  // History/shared links may still carry a predefined template key here.
  // Resolve those by the route slug rather than calling /enter/:id with a key.
  const stateVerseId = typeof state?.verseId === "number" || typeof state?.verseId === "string"
    ? Number(state.verseId)
    : NaN;
  const verseIdFromState = Number.isSafeInteger(stateVerseId) && stateVerseId > 0
    ? stateVerseId
    : null;
  // Refinement list 02 (owner, 22 Nov 2026: "cache as much repetitive data"): a Verse entered before in this app
  // session opens on what it last read (its shell payload and recipe state, verses/verseContentCache.js) at the first
  // frame. The resolve, the enter and the recipe-state read still run, quietly over it; an entry that is refused
  // (401/403/404) drops the copy and shows the entry error as before.
  const entrySeedRef = useRef(undefined);
  if (entrySeedRef.current === undefined) {
    const cached = verseContentCache.read("verse-entry", String(verseName || "").toLowerCase());
    entrySeedRef.current = cached?.payload && cached.verseId
      && (!verseIdFromState || String(verseIdFromState) === String(cached.verseId)) ? { ...cached, slug: verseName } : null;
  }
  const entrySeed = entrySeedRef.current;
  const [rawPayload, setRawPayload] = useState(() => entrySeed?.payload || null);
  const [resolvedVerseId, setResolvedVerseId] = useState(() => entrySeed?.verseId ?? null);
  const [resolvedEntryIdentity, setResolvedEntryIdentity] = useState(() => entrySeed?.identity || null);
  const [entryAttempt, setEntryAttempt] = useState(0);
  const [entryState, setEntryState] = useState(() => (entrySeed ? { phase: "ready", message: "" } : { phase: "resolving", message: "" }));
  const resolveEntryRequestRef = useRef(0);
  const enterEntryRequestRef = useRef(0);
  const loadedVerseIdentityRef = useRef("");
  const resolvedEntryTargetRef = useRef(null);
  const entryHintRef = useRef(null);
  entryHintRef.current = state?.verseEntry || null;

  useEffect(() => {
    if (verseRouteUnauthorized) return;
    const loadedIdentity = loadedVerseIdentityRef.current;
    const requestedIdentity = verseIdFromState ? `${verseName}:${verseIdFromState}` : "";
    if (
      loadedIdentity.startsWith(`${verseName}:`)
      && (!requestedIdentity || requestedIdentity === loadedIdentity)
    ) {
      return undefined;
    }
    const requestId = resolveEntryRequestRef.current + 1;
    resolveEntryRequestRef.current = requestId;
    const controller = new AbortController();

    resolvedEntryTargetRef.current = null;
    // A Verse opened from its cached copy keeps showing it while it is resolved and entered again.
    const seeded = entrySeedRef.current?.slug === verseName ? entrySeedRef.current : null;
    if (!seeded) {
      setRawPayload(null);
      setResolvedEntryIdentity(null);
    }
    if (verseIdFromState) {
      resolvedEntryTargetRef.current = { slug: verseName, id: verseIdFromState };
      setResolvedVerseId(verseIdFromState);
      setEntryState({ phase: "entering", message: "" });
      // An entry that already knows the Verse's id (a feed post, a message)
      // skipped the resolver, so its loading screen had no name and showed
      // "Verse" (owner, 7 Nov). Without a named hint, read the same
      // authorized identity alongside the entry; it never gates entering.
      const hint = entryHintRef.current;
      if (!(hint?.name && hint?.nativeFontFamily && String(hint.slug || "").toLowerCase() === String(verseName || "").toLowerCase())) {
        axios.get(`/verses/resolve/${verseName}`, { signal: controller.signal, timeout: 15000 })
          .then((res) => {
            if (requestId !== resolveEntryRequestRef.current || controller.signal.aborted) return;
            if (String(res?.data?.verseId) !== String(verseIdFromState)) return;
            setResolvedEntryIdentity({ slug: verseName, identity: res?.data?.identity || null });
          })
          .catch(() => {});
      }
      return () => controller.abort();
    }

    if (seeded) resolvedEntryTargetRef.current = { slug: verseName, id: seeded.verseId };
    else {
      setResolvedVerseId(null);
      setEntryState({ phase: "resolving", message: "" });
    }
    const resolveVerse = async () => {
      try {
        const res = await axios.get(`/verses/resolve/${verseName}`, {
          signal: controller.signal,
          timeout: 15000,
        });
        if (requestId !== resolveEntryRequestRef.current || controller.signal.aborted) return;
        const nextVerseId = res?.data?.verseId;
        if (!nextVerseId) throw new Error("Verse resolution returned no identity");
        if (seeded && String(seeded.verseId) !== String(nextVerseId)) {
          // The slug now names another Verse: the cached copy is not this one.
          entrySeedRef.current = null;
          setRawPayload(null);
        }
        resolvedEntryTargetRef.current = { slug: verseName, id: nextVerseId };
        setResolvedEntryIdentity({ slug: verseName, identity: res?.data?.identity || null });
        setResolvedVerseId(nextVerseId);
        setEntryState({ phase: "entering", message: "" });
      } catch (err) {
        if (requestId !== resolveEntryRequestRef.current || controller.signal.aborted) return;
        // A cached copy stays through a network failure; the enter below decides access.
        if (seeded && ![401, 403, 404].includes(err?.response?.status)) return;
        if (seeded) dropEntrySeed();
        setEntryState({ phase: "error", message: toVerseEntryError(err, "resolve") });
      }
    };

    void resolveVerse();
    return () => controller.abort();
  }, [entryAttempt, verseIdFromState, verseName, verseRouteUnauthorized]);

  const dropEntrySeed = useCallback(() => {
    entrySeedRef.current = null;
    verseContentCache.forget("verse-entry", String(verseName || "").toLowerCase());
    setRawPayload(null);
  }, [verseName]);

  const refetchVerse = useCallback(async ({ entryRequest = false, signal } = {}) => {
    if (verseRouteUnauthorized || !resolvedVerseId) return null;
    // A retry/route change can run this effect before React has committed the
    // resolver's state reset. Never dispatch using that previous target.
    const target = resolvedEntryTargetRef.current;
    if (target?.slug !== verseName || target?.id !== resolvedVerseId) return null;
    const requestId = enterEntryRequestRef.current + 1;
    enterEntryRequestRef.current = requestId;
    if (entryRequest) setEntryState({ phase: "entering", message: "" });
    try {
      const res = await axios.post(
        `/verses/enter/${resolvedVerseId}`,
        { verseName },
        { signal, timeout: 20000 },
      );
      if (requestId !== enterEntryRequestRef.current || signal?.aborted) return null;
      loadedVerseIdentityRef.current = `${verseName}:${resolvedVerseId}`;
      setRawPayload(res.data);
      if (entryRequest) setEntryState({ phase: "ready", message: "" });
      return res.data;
    } catch (err) {
      if (requestId !== enterEntryRequestRef.current || signal?.aborted) return null;
      if (entryRequest) {
        // Over a cached copy only a refusal ends the visit; a network failure keeps what is shown.
        const seeded = entrySeedRef.current?.slug === verseName;
        if (seeded && ![401, 403, 404].includes(err?.response?.status)) return null;
        if (seeded) dropEntrySeed();
        setEntryState({ phase: "error", message: toVerseEntryError(err, "enter") });
      }
      return null;
    }
  }, [dropEntrySeed, resolvedVerseId, verseName, verseRouteUnauthorized]);

  const retryVerseEntry = useCallback(() => {
    resolveEntryRequestRef.current += 1;
    enterEntryRequestRef.current += 1;
    loadedVerseIdentityRef.current = "";
    resolvedEntryTargetRef.current = null;
    if (!verseIdFromState) setResolvedVerseId(null);
    setEntryState({ phase: verseIdFromState ? "entering" : "resolving", message: "" });
    setEntryAttempt((value) => value + 1);
  }, [verseIdFromState]);

  const exitFailedVerseEntry = useCallback(() => {
    if (returnToDeepLinkOrigin()) return;
    explicitVerseExitRef.current = true;
    navigate("/main/verses", {
      replace: true,
      state: { entryFailed: true, fromVerse: verseName },
    });
  }, [navigate, returnToDeepLinkOrigin, verseName]);

  const roomsScope = `${verseName}:${resolvedVerseId}:${verseRouteUnauthorized}:${subAccState?.id}:${subAccState?.user_id}`;
  const roomsScopeRef = useRef(roomsScope);
  roomsScopeRef.current = roomsScope;
  const roomsSequenceRef = useRef(0);
  useEffect(() => () => { ++roomsSequenceRef.current; }, [roomsScope]);
  const refreshVerseRooms = useCallback(async () => {
    if (verseRouteUnauthorized || !resolvedVerseId || roomsScopeRef.current !== roomsScope) return [];
    const request = ++roomsSequenceRef.current;
    const live = () => roomsScopeRef.current === roomsScope && roomsSequenceRef.current === request;
    try {
      const res = await axios.get(`/verses/${resolvedVerseId}/rooms`);
      if (!live()) return [];
      const rooms = Array.isArray(res.data?.rooms) ? res.data.rooms : [];
      setRawPayload((prev) => {
        if (!live() || !prev || typeof prev !== "object") return prev;
        return {
          ...prev,
          verse: {
            ...(prev.verse || {}),
            rooms,
            capabilities: { ...prev.verse?.capabilities, canCreateRooms: res.data?.capabilities?.canCreateRooms === true },
          },
        };
      });
      return rooms;
    } catch (error) {
      if (live() && [401, 403, 404].includes(error?.response?.status)) {
        setRawPayload(prev => !live() || !prev ? prev : {
          ...prev, verse: { ...prev.verse, rooms: [], capabilities: { ...prev.verse?.capabilities, canCreateRooms: false } },
        });
        return [];
      }
      return live() && Array.isArray(rawPayload?.verse?.rooms) ? rawPayload.verse.rooms : [];
    }
  }, [rawPayload?.verse?.rooms, resolvedVerseId, verseRouteUnauthorized, roomsScope]);

  // PHASE 11UX Phase 3 — Recipe-state slice for the Channel Hub recipe.
  // One fetch returns per-user reads, latest-message timestamps, setup
  // tasks, pins, dismissed suggestions, and access requests so blocks can
  // render truthful unread badges / pinned strips / hidden suggestions on
  // first paint instead of a placeholder "no state yet" look.
  const [recipeState, setRecipeState] = useState(() => (entrySeed?.recipeState ? entrySeed.recipeState : null));
  const [recipeStateVerseId, setRecipeStateVerseId] = useState(() => (entrySeed?.recipeState ? entrySeed.verseId : null));
  const [recipeStateStatus, setRecipeStateStatus] = useState(() => (entrySeed?.recipeState ? "ready" : "idle"));
  const recipeStateRequestRef = useRef(0);
  const refreshRecipeState = useCallback(async ({ reset = false, quiet = false, propagateError = false, signal } = {}) => {
    if (verseRouteUnauthorized || !resolvedVerseId) return null;
    const requestId = recipeStateRequestRef.current + 1;
    recipeStateRequestRef.current = requestId;
    if (!quiet) setRecipeStateStatus((current) => (
      reset || current === "idle" || current === "unavailable"
        ? "loading"
        : "refreshing"
    ));
    if (reset) setRecipeState(null);
    try {
      const res = await axios.get(`/verses/${resolvedVerseId}/recipeState`, { signal, roraLocalVerseRead: quiet });
      const next = res?.data?.recipe_state || null;
      if (requestId !== recipeStateRequestRef.current) return null;
      setRecipeState(next);
      setRecipeStateVerseId(resolvedVerseId);
      setRecipeStateStatus(next ? "ready" : "unavailable");
      return next;
    } catch (error) {
      if (requestId !== recipeStateRequestRef.current) return null;
      const denied = [401, 403, 404].includes(error?.response?.status);
      if (!quiet || denied) {
        setRecipeState(null);
        setRecipeStateVerseId(resolvedVerseId);
        setRecipeStateStatus("unavailable");
      }
      if (propagateError) throw error;
      return null;
    }
  }, [resolvedVerseId, verseRouteUnauthorized]);
  // Auto-refresh recipe state whenever we land on a new verse.
  useEffect(() => {
    if (!resolvedVerseId) {
      recipeStateRequestRef.current += 1;
      setRecipeState(null);
      setRecipeStateVerseId(null);
      setRecipeStateStatus("idle");
      return undefined;
    }
    // A Verse opened from its cached copy refreshes its recipe state over the copy, quietly.
    const seeded = entrySeedRef.current && String(entrySeedRef.current.verseId) === String(resolvedVerseId)
      && entrySeedRef.current.recipeState;
    void refreshRecipeState(seeded ? { quiet: true } : { reset: true });
    return () => {
      recipeStateRequestRef.current += 1;
    };
  }, [resolvedVerseId, refreshRecipeState]);

  // What this visit last read, for the next entry in this app session. Written only after this visit's own enter
  // answered (loadedVerseIdentityRef), so a copy is never older than an authorized read.
  useEffect(() => {
    if (!rawPayload || !resolvedVerseId || loadedVerseIdentityRef.current !== `${verseName}:${resolvedVerseId}`) return;
    verseContentCache.write("verse-entry", String(verseName || "").toLowerCase(), {
      verseId: resolvedVerseId, identity: resolvedEntryIdentity, payload: rawPayload,
      recipeState: String(recipeStateVerseId) === String(resolvedVerseId) ? recipeState : null,
    });
  }, [rawPayload, recipeState, recipeStateVerseId, resolvedEntryIdentity, resolvedVerseId, verseName]);

  // PHASE 11UX Phase 3 — Mark a channel read. Fires a POST to the read
  // marker endpoint and patches the local recipeState.reads cache so the
  // unread dot disappears immediately. 501 (helper missing) is swallowed
  // so degraded builds don't toast a recurring error on every channel
  // switch.
  const markChannelRead = useCallback(async (channelId) => {
    if (!resolvedVerseId || !Number.isFinite(Number(channelId))) return;
    const nowIso = new Date().toISOString();
    setRecipeState((prev) => {
      const reads = Array.isArray(prev?.reads) ? prev.reads.slice() : [];
      const idx = reads.findIndex((r) => Number(r.channel_id) === Number(channelId));
      const row = { channel_id: Number(channelId), last_read_at: nowIso };
      if (idx >= 0) reads[idx] = { ...reads[idx], ...row };
      else reads.push(row);
      return { ...(prev || {}), reads };
    });
    try {
      await axios.post(`/verses/${resolvedVerseId}/channels/${channelId}/read`, {
        last_read_at: nowIso,
      });
    } catch (err) {
      const code = err?.response?.status;
      if (code === 501) return; // helper not present — defer silently
      // For other errors, leave the optimistic update; the user can see
      // unread again on next hydrate if the server actually failed.
    }
  }, [resolvedVerseId]);

  const applyVerseUpdate = useCallback((updatedVerse) => {
    if (!updatedVerse || typeof updatedVerse !== "object") return;
    setRawPayload((prev) => {
      if (!prev || typeof prev !== "object") return prev;
      const nextVerse = {
        ...(prev.verse || {}),
        ...(updatedVerse.compiled_payload || {}),
        ...(updatedVerse.routes ? { routes: updatedVerse.routes } : {}),
        ...(updatedVerse.name ? { name: updatedVerse.name } : {}),
        // admin/config and Design responses can include a frozen legacy
        // builder_config. Keep the compiled manifest authoritative.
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
    if (!resolvedVerseId) return undefined;
    const controller = new AbortController();
    void refetchVerse({ entryRequest: true, signal: controller.signal });
    return () => controller.abort();
  }, [entryAttempt, refetchVerse, resolvedVerseId]);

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
  // Can THIS build render the persisted recipe? On the web, always. In the
  // bundled app, only the families it shipped — anything else keeps its
  // identity and payload untouched and gets the update-required screen below
  // instead of another recipe's renderer. A server verdict, when present on
  // the enter payload, wins.
  const recipeCompatibility = useMemo(
    () => recipeCompatibilityForBuild(verseManifest?.recipe?.key, {
      declared: isInstalledBuild(),
      serverVerdict: rawPayload?.compatibility || null,
    }),
    [verseManifest?.recipe?.key, rawPayload?.compatibility],
  );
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

  const subAccnt = subAccState;
  const currentUserRole = subAccnt?.membership?.role ?? null;

  // PHASE 1 (H17) — canonical ownership synthesised into panel authority.
  //
  // Before this phase every owner gate in this switch was
  // `currentUserRole !== "owner"`, read only from `subAccnt.membership.role`.
  // An owner whose membership row was absent, inactive, or repaired as `member`
  // was refused their own controls while remaining the canonical owner in the
  // database — and the backend would have accepted them, because every one of
  // these paths gates on `verses.owner_user_id` through `_requireVerseOwner`.
  //
  // `verseActor` resolves through the SAME module the backend authorities read,
  // so the client's answer and the server's answer are the same value. It is not
  // a bypass: `resolveVerseActor` only promotes when ownership is proven or
  // cannot be disproven, and demotes a membership row that merely CLAIMS owner
  // once `verses.owner_user_id` disproves it.
  const verseActor = useMemo(() => resolveVerseActor({
    viewerUserId: subAccnt?.user_id ?? subAccnt?.userId ?? null,
    ownerUserId:  verse?.owner_user_id ?? null,
    membership:   subAccnt?.membership ?? null,
    role:         currentUserRole,
    customRoles:  verse?.governance?.roles ?? null,
  }), [subAccnt?.user_id, subAccnt?.userId, subAccnt?.membership, verse?.owner_user_id, verse?.governance?.roles, currentUserRole]);
  const actorIsVerseOwner = verseActor.role === VERSE_ROLE.OWNER;
  // The manifest opts out of the operator console only. Derive the same tier
  // as CommandPanelBlock so audience navigation and its structural Exit survive.
  const commandPanelDisabled = verseManifest?.runtime?.commandPanel?.enabled === false
    && resolvePanelTier(verseActor) === PANEL_TIER.OPERATOR;

  const commandPanelRouteLockEnabled = useMemo(
    () => (
      Boolean(rawPayload) &&
      canonicalVerseMode === "self-verse" &&
      !commandPanelDisabled &&
      !verseRouteUnauthorized
    ),
    [canonicalVerseMode, rawPayload, commandPanelDisabled, verseRouteUnauthorized],
  );

  // W25: predefined Aesthetic has a topbar Exit instead of the self-Verse
  // command-panel seal. Back may change its internal route, never leave it.
  useEffect(() => {
    if (!rawPayload || normalizedVerseName !== "aesthetics" || canonicalVerseMode !== "predefined" || verseRouteUnauthorized) return undefined;
    return sealAestheticBack(window, {
      basePath: `/verse/${encodeURIComponent(verseName)}`,
      allowExit: () => explicitVerseExitRef.current,
    });
  }, [rawPayload, normalizedVerseName, canonicalVerseMode, verseRouteUnauthorized, verseName, location.key, location.pathname, location.search]);

  // Self-verses are a sealed surface: the ONLY way out is the Command Panel's
  // "Exit Verse" action (EXIT_VERSE), which flips `explicitVerseExitRef` before
  // it navigates. We seal the browser Back button by parking a guard entry on
  // top of the history stack and re-parking it on every popstate. A Back press
  // pops into the same-URL guard (or the verse's own home entry, which shares
  // the URL after React Router's replace), so it is absorbed without ever
  // dropping the user out to the hub/feed — it can only converge back toward
  // the verse home. This is a pure history guard, so it enforces identically on
  // desktop, tablet, and mobile. Predefined verses are unaffected because the
  // lock is gated on `canonicalVerseMode === "self-verse"` (see
  // commandPanelRouteLockEnabled).
  useEffect(() => {
    if (!commandPanelRouteLockEnabled) return undefined;
    if (typeof window === "undefined" || !window.history?.pushState) return undefined;

    const parkGuard = () => {
      try {
        // Empty URL keeps the current location — the guard never changes what
        // the user sees, it only buffers the Back button.
        window.history.pushState({ __verseGuard: true }, "");
      } catch {
        /* history API unavailable — nothing to seal */
      }
    };
    parkGuard();

    const onPopState = (event) => {
      // The explicit Command Panel exit is allowed straight through.
      if (explicitVerseExitRef.current) return;
      // Phase 4A-R3B — semantic Channel Hub entries are real in-Verse
      // floor/channel history. Let the scoped owner reproduce them; only an
      // unstamped Back remains subject to the Verse-global exit guard.
      if (event?.state?.[HUB_HISTORY_STATE_KEY] === true) return;
      // Reader's section/topic/work coordinates are real in-Verse history owned
      // by the Reader Runtime Model, on the same contract as the Hub's entries
      // above. An unstamped Back remains subject to the Verse-global exit seal.
      if (event?.state?.[READER_HISTORY_STATE_KEY] === true) return;
      // Showcase's section/series/work coordinates are real in-Verse history on
      // the same contract, so a Back press from a Work returns to the wall
      // instead of being swallowed by the seal.
      if (event?.state?.[SHOWCASE_HISTORY_STATE_KEY] === true) return;
      // Owner, 6 Nov: Back never leaves a Verse, not even one opened from a
      // Main link (the feed). Exit Verse in the Command Panel is the only way
      // out, and it still returns to that Main origin (returnToDeepLinkOrigin
      // in the exit path above).
      // Absorb the Back press by re-parking the guard. Because the guard URL is
      // always the current in-verse URL, this can't bounce the user to the hub.
      parkGuard();
    };

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [commandPanelRouteLockEnabled]);

  // Owner, 23 Oct: on a phone, a swipe right from the left edge of a
  // self-Verse page is its Back, one page at a time exactly as the hardware
  // Back steps, and it stops at the Verse's home, where Exit Verse in the
  // Command Panel is the only way out. The page follows the finger, slides
  // away, and the page before it returns from the left (swipeGestures.js).
  // Overlays and Focus reading are dialogs, so a swipe never starts on them.
  const verseSwipePage = useCallback(() => (nativeBackGoesBack() ? verseRuntimeRef.current : null), []);
  // Release 2.2.17 (owner item 18): the same swipe works on every Aesthetic Verse page that has somewhere to go
  // back to (its back guard keeps it inside the Verse; at its home there is nothing to go back to, so no swipe).
  useSwipeBack({
    enabled: isVersePhone && (commandPanelRouteLockEnabled || isAestheticPhone),
    element: verseSwipePage,
    onBack: dismissNativeTop,
    stays: () => true,
  });

  // ── Verse settings (theme, accent, feed defaults, etc.) ──
  const [verseSettings, setVerseSettings] = useState({});

  // Single-flight. TWO effects call this — one keyed on `rawPayload`, one on
  // `subAccState?.versetype` — and both re-fire when this callback's identity
  // changes as verseType/verseId resolve. Measured live: /verses/settings was
  // requested THREE times on every Verse entry, in every recipe (reader,
  // channel_hub, showcase_wall and the Aesthetic Verse alike), at 600-1100ms
  // each.
  //
  // The two effects are both legitimate — settings must refresh when the verse
  // payload arrives AND after a settings save changes the subaccount — so the
  // fix is to coalesce rather than to delete one. Concurrent callers share the
  // in-flight promise; a later call for a DIFFERENT verse supersedes it.
  const settingsFlightRef = useRef({ key: null, promise: null });
  const fetchVerseSettings = useCallback(async () => {
    if (!resolvedVerseId || !canonicalVerseType) return;
    const key = `${canonicalVerseType}:${resolvedVerseId}`;
    const flight = settingsFlightRef.current;
    if (flight.key === key && flight.promise) return flight.promise;

    const promise = (async () => {
      try {
        const r = await axios.get("/verses/settings", {
          params: {
            verseType: canonicalVerseType,
            verseId: resolvedVerseId,
          },
        });
        // Only apply if this is still the verse we are on.
        if (settingsFlightRef.current.key === key) {
          setVerseSettings(r?.data?.settings ?? {});
        }
      } catch {
        // settings are optional; silently fall back to defaults
      } finally {
        if (settingsFlightRef.current.key === key) {
          settingsFlightRef.current = { key: null, promise: null };
        }
      }
    })();

    settingsFlightRef.current = { key, promise };
    return promise;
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

  // ── 5A: Hand fresh creation off to certified Command Panel Setup ──
  // PHASE 5A — the creator routed here with { freshCreation, openCommandPanelSetup }.
  // The certified Command Panel is the owner control plane, so a new verse opens
  // it focused on Setup (initialSection "setup") instead of the legacy owner
  // panel. If the recipe opted the panel out, we fall back safely by landing on
  // the verse (the always-present global command launcher carries setup).
  const freshCreationHandledRef = useRef(false);
  useEffect(() => {
    if (freshCreationHandledRef.current) return;
    if (!rawPayload) return;
    if (!location.state?.freshCreation) return;
    freshCreationHandledRef.current = true;

    const commandPanelDisabled = verseManifest?.runtime?.commandPanel?.enabled === false;
    if (commandPanelDisabled) {
      // Safe fallback: clear any overlay and land on the verse. The global
      // command launcher remains available for the owner to open setup.
      setRouteState((s) => ({ ...s, overlayOverride: null }));
    } else {
      // Open the Command Panel as the action-sheet host, focused on Setup.
      setRouteState((s) => ({
        ...s,
        overlayOverride: {
          type: "actionSheet",
          shell: {
            variant: "modal",
            width: "min(92vw, 1380px)",
            maxWidth: "calc(100vw - 48px)",
            height: "min(88vh, 920px)",
            maxHeight: "calc(100dvh - 48px)",
            className: "v-overlay-panel--command-panel",
          },
          props: {
            sheet: "commandPanel",
            payload: { initialSection: "setup", freshCreation: true, recipeKey: location.state?.recipeKey || null },
            title: "Set up your Verse",
          },
        },
      }));
    }
    // Clear the state flag so refresh doesn't re-trigger the handoff.
    replaceRouteLocationState({});
  }, [rawPayload, location.state?.freshCreation, location.state?.recipeKey, resolvedVerseId, replaceRouteLocationState, location.pathname, verseManifest]);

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
    replaceRouteLocationState(nextState);
  }, [canonicalVerseType, replaceRouteLocationState, resolvedVerseId, state?.verseId, state?.verseType, state?.activeVerseType]);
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
  // Channel Hub roster refresh — called from the account overlay save
  // handler so the member rail row reflects the saved card without
  // requiring a verse re-entry (blueprint §14). Best-effort: failures
  // are swallowed by the caller so the save UX doesn't degrade when
  // the member endpoint is unavailable.
  const refreshVerseMembers = useCallback(async ({ verseId: requestedVerseId } = {}) => {
    const targetVerseId = requestedVerseId ?? resolvedVerseId;
    if (!targetVerseId) return null;
    const res = await axios.get(`/verses/${encodeURIComponent(targetVerseId)}/members`);
    const members = Array.isArray(res?.data?.members) ? res.data.members : [];
    setRawPayload((prev) => {
      if (!prev || !prev.verse) return prev;
      return {
        ...prev,
        verse: { ...prev.verse, members },
      };
    });
    return members;
  }, [resolvedVerseId]);
  // Channel Hub Profile Overlay — the roster is refreshed EXACTLY ONCE after a
  // member action or an accepted save changes the target's truth. Best-effort:
  // a failure never degrades the profile, which has already re-projected.
  const onProfileRosterInvalidate = useCallback(() => {
    void refreshVerseMembers().catch(() => {});
  }, [refreshVerseMembers]);

  const closeShareSheet = useCallback(() => {
    setShareSheetTarget(null);
  }, []);

  const buildVersePostShareTarget = useCallback((payload = {}) => {
    const postId = String(payload?.postId || payload?.post?.id || payload?.id || "").trim();
    if (!postId) return null;

    const post = payload?.post && typeof payload.post === "object" ? payload.post : null;
    const verseType = normalizeVerseAvailabilityKey(payload?.verseType || post?.verseType || canonicalVerseType || canonicalWriteVerseType || verseName);
    const recipeKey = String(payload?.recipeKey || verseManifest?.recipe?.key || "").trim().toLowerCase() || null;
    const focusKey = recipeKey === "reader" || recipeKey === "showcase_wall" ? "work" : "focusPostId";
    const routeSurface = String(payload?.defaultSurface || defaultSurface || "feed").trim().toLowerCase();
    const constructedEnterVerseUrl = `/verse/${encodeURIComponent(verseName)}${routeSurface ? `/${encodeURIComponent(routeSurface)}` : ""}?${focusKey}=${encodeURIComponent(postId)}`;
    const enterVerseUrl = String(payload?.enterVerseUrl || payload?.canonicalUrl || constructedEnterVerseUrl).trim();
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
      canonicalUrl: payload?.canonicalUrl || undefined,
      thumbnailUrl,
      internalShare: {
        contentId: postId,
        contentType: "post",
        contentPreview: text.slice(0, 100) || null,
        enterVerseUrl,
        navTarget: {
          verseKey: verseName,
          verseType,
          enterVerseUrl,
          postId,
          params: {
            postId,
            verseId: resolvedVerseId || null,
            slug: verseName,
            subaccountId: subAccnt?.id || null,
            templateKey: canonicalVerseType || canonicalWriteVerseType || null,
            recipeKey,
            defaultSurface: routeSurface || null,
          },
        },
      },
    };
  }, [canonicalVerseType, canonicalWriteVerseType, defaultSurface, resolvedVerseId, subAccnt?.id, subAccnt?.profiledata?.displayName, verseManifest?.recipe?.key, verseName]);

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

  // Aesthetic Tracker share target. The canonical id is the verse SEAT
  // (subaccount) id — the backend resolves the cached snapshot from it. The
  // sheet preview is hydrated from the locally cached snapshot so it renders
  // instantly; the public payload is fetched lazily by the sheet.
  const buildTrackerShareTarget = useCallback((payload = {}) => {
    const subAccId = String(payload?.subAccId || subAccnt?.id || "").trim();
    if (!subAccId) return null;

    const verseType = normalizeVerseAvailabilityKey(payload?.verseType || subAccnt?.versetype || canonicalVerseType || canonicalWriteVerseType || verseName);
    const acc = subAccnt?.acc_settings || {};
    // 2.2.19 (owner item 8): the snapshot the tracker screen shows (the shared store, newest revision first); the
    // persona row's copy only when the store has none.
    const snapshot = sharedTrackerSnapshot({ subaccountId: subAccId, verseType })
      || acc.aesthetic_tracker || acc.aestheticTracker || null;
    const coreIdentity = snapshot?.layers?.core?.identity || snapshot?.identity || null;
    const coreLabel = String(
      coreIdentity?.label || coreIdentity?.primaryAestheticLabel || coreIdentity?.primaryAestheticId || ""
    ).trim();
    const ownerName = String(subAccnt?.profiledata?.displayName || subAccnt?.profiledata?.name || "").trim();
    const headline = coreLabel
      ? (ownerName ? `${ownerName}'s aesthetic is ${coreLabel}` : `Aesthetic: ${coreLabel}`)
      : "My aesthetic tracker";

    return {
      type: "tracker",
      id: subAccId,
      slugSource: coreLabel || ownerName || `tracker-${subAccId}`,
      title: headline,
      subtitle: verseType,
      shareHeading: "Share your aesthetic tracker",
      description: coreLabel
        ? `${coreLabel} — tracked on Rora.`
        : "An evolving aesthetic identity, tracked on Rora.",
      thumbnailUrl: resolveSharePreviewImage(subAccnt?.profiledata?.bannerPicture || subAccnt?.profiledata?.pfp || null),
      // Foundation hint so the share sheet (and the separate UI pass) can
      // render the tracker headline/chips without re-reading the snapshot.
      trackerPreview: {
        // 2.2.19 (owner item 7): the core card the share sheet previews, exactly as the tracker draws it.
        card: trackerCardSnapshot(snapshot),
        coreLabel: coreLabel || null,
        status: snapshot?.layers?.core?.signals?.evolutionStatus || snapshot?.status || "forming",
        accent: snapshot?.theme?.accent || null,
        ownerName: ownerName || null,
        ownerPfp: subAccnt?.profiledata?.pfp || null,
      },
      internalShare: {
        contentId: subAccId,
        contentType: "tracker",
        // 2.2.19 (owner item 7): what the DM list, the message island and notifications say for a shared aesthetic.
        contentPreview: TRACKER_SHARE_MESSAGE,
        navTarget: {
          verseType,
          trackerSubAccId: subAccId,
        },
      },
    };
  }, [canonicalVerseType, canonicalWriteVerseType, subAccnt?.id, subAccnt?.versetype, subAccnt?.acc_settings, subAccnt?.profiledata, verseName]);

  // The Verse-invite share target. A builder like the other three, so the
  // title it renders comes from the same memoized source the handler already
  // depends on rather than from a value read stale inside the switch.
  //
  // It carries a `canonicalUrl` the caller has already minted. The four other
  // targets do not: their link is resolved by `/api/share/*` from a `/s/:type/:id`
  // identity. An invite has no such identity — it is a revocable token, and its
  // only link is the one the invite endpoint just returned.
  const buildVerseInviteShareTarget = useCallback(({ verseId, inviteUrl, expiresInDays }) => {
    if (!verseId || !inviteUrl) return null;
    const title = String(
      rawPayload?.verse?.name || verseManifest?.identity?.name || verseName || "this Verse"
    ).trim();
    const days = Number(expiresInDays) || 7;
    const members = Number(rawPayload?.verse?.member_count);
    return {
      type: "verse-invite",
      id: String(verseId),
      title: `Join ${title} on Rora`,
      shareHeading: "Invite people to this Verse",
      description: `Anyone with this link can join. It expires in ${days} day${days === 1 ? "" : "s"}, and you can revoke it.`,
      canonicalUrl: inviteUrl,
      // What the sheet's invite preview renders. Passed as data rather than
      // resolved inside the sheet, because the sheet has no Verse identity of
      // its own — it is the same component Rora Main opens over a post.
      invitePreview: {
        verseName: title,
        memberCount: Number.isFinite(members) && members >= 0 ? members : null,
        expiresInDays: days,
      },
      internalShare: {
        mode: "verse-invite",
        verseId,
        expiresInDays: days,
      },
    };
  }, [rawPayload?.verse?.name, rawPayload?.verse?.member_count, verseManifest?.identity?.name, verseName]);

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
    // The Channel Hub profile target is an open-overlay coordinate, not
    // navigation state: it must never survive a route change or a reload, or a
    // stale member could reopen under a new surface.
    delete rest.channelHubProfile;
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
      replaceRouteLocationState(merged);
    },
    [replaceRouteLocationState, resolvedVerseId]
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
    replaceRouteLocationState(nextState);
  }, [isAestheticTablet, replaceRouteLocationState, rawPayload]);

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
    // PHASE 11UX Phase 1 — Persist bootstrapped active room/channel into
    // location.state too. The state-sync useEffect at line ~404 resets
    // routeState from location.state on every navigation; if we only call
    // setRouteState here, a later navigate (e.g. from the verseId sync
    // effect or the aesthetic-tablet effect) wipes the bootstrap fields.
    // Persisting via navigate(replace) makes the bootstrap survive.
    const nextState = {
      ...(routeStateRef.current || {}),
      activeRoomId: Number(firstRoom.id) || null,
      activeRoomKey: roomKey,
      activeRoomLabel: roomLabel,
      activeRoom: firstRoom,
      activeChatroomSlug: roomKey,
      activeChannelId: firstChannel ? Number(firstChannel.id) : null,
      activeChannelSlug: firstChannel ? String(firstChannel.slug || "") : null,
      activeChannelKey: firstChannel ? `${roomKey}:${firstChannel.slug}` : null,
      activeChannel: firstChannel || null,
    };
    routeStateRef.current = nextState;
    setRouteState(nextState);
    replaceRouteLocationState(nextState);
  }, [location.pathname, verseManifest?.recipe?.key, verseRooms, replaceRouteLocationState]);

  useEffect(() => {
    if (!isSettingsPath(location.pathname)) return;
    const cur = routeStateRef.current || {};
    const cleaned = normalizeSettingsRouteState(cur);
    if (cleaned === cur) return;

    routeStateRef.current = cleaned;
    setRouteState(cleaned);
    replaceRouteLocationState(cleaned);
  }, [location.pathname, replaceRouteLocationState, normalizeSettingsRouteState]);

  const handleIntent = useCallback(async (intent) => {
    if (!intent?.type) {
      logVerseDebugWarn("Bad intent:", intent);
      return failed(COMMAND_REASON.INVALID_PAYLOAD, "That command was malformed and did not run.");
    }

    const payload = intent.payload || {};
    // Phase 8: the mounted terminal owns inline reporting for panel calls.
    // Shared recipe/sheet callers keep the historical toast and mark the
    // typed result `surfaced`, so neither caller becomes silent or duplicated.
    const panelOwnsCommandResult = intent.from === "CommandPanelBlock";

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
          // AESTHETIC PHONE Phase 5 — phone Messages owns the room chat
          // detail. We update routeState only; no regionOverride is set.
          // The shell hides the tab bar while a room/DM detail is active.
          if (isAestheticPhone && !AESTHETIC_ROOMS_ENABLED) {
            // Release 2.2.17 (owner item 17): no rooms in the Aesthetic Verse; a room intent opens the DMs.
            {
              const inboxState = { ...stripLiveChatState(stripEphemeral(routeStateRef.current || {})), verseId: resolvedVerseId, phoneTab: "messages", chatMode: null, activeRoomId: null, activeRoomKey: null, activeRoomLabel: null, activeRoom: null, activeDmThreadId: null, activeDmThreadLabel: null };
              routeStateRef.current = inboxState;
              setRouteState(inboxState);
              navigate(`/verse/${verseName}/messages`, { state: inboxState });
            }
            break;
          }
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "messages",
              chatMode: "room",
              activeRoomId: resolvedRoom.roomId,
              activeRoomKey: resolvedRoom.roomKey,
              activeRoomLabel: resolvedRoom.roomLabel || "Room",
              activeRoom: resolvedRoom.room || null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/messages`, { state: nextState });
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

        case "SHARE_TRACKER": {
          const target = buildTrackerShareTarget(payload);
          if (!target) return logVerseDebugWarn("SHARE_TRACKER missing subAccId");
          // The desktop/tablet tracker is hosted by the generic Verse modal at
          // z=99999 while ShareSheet is owned by Main at a lower layer. Remove
          // the tracker in the same render that opens Share so the new surface
          // can never exist invisibly underneath it. Phone Tracker is a route
          // layer, not this overlay, and remains as the return destination.
          setRouteState((current) => (
            current?.overlayOverride?.type === "aestheticTrackerOverlay"
              ? { ...current, overlayOverride: null }
              : current
          ));
          setShareSheetTarget(target);
          break;
        }

        // The Verse invite, opened in Rora's own share sheet.
        //
        // WHY THE MINT IS AWAITED HERE AND NOT INSIDE THE SHEET. The sheet
        // resolves a canonical link from `/api/share/*`, whose five types are
        // all content. A Verse invite is not content: it is a revocable,
        // countable, expiring token, minted by an owner-only endpoint that can
        // legitimately refuse (403 not the owner, 429 ten in an hour). Doing it
        // here means a refusal is reported as a refusal, with the backend's own
        // reason, instead of opening an empty sheet over a link that was never
        // created.
        case "SHARE_VERSE_INVITE": {
          if (!resolvedVerseId) {
            return unavailable(COMMAND_REASON.SURFACE_ABSENT,
              "This Verse isn't loaded yet — try again in a moment.");
          }
          if (!actorIsVerseOwner) {
            return failed(COMMAND_REASON.PERMISSION_DENIED,
              "Only the Verse owner can create invites.");
          }
          let invite = null;
          try {
            const response = await axios.post(`/verses/${resolvedVerseId}/invites`, {
              expires_in_days: Number(payload?.expiresInDays) || 7,
            });
            invite = response?.data || null;
          } catch (error) {
            return failed(
              COMMAND_REASON.BACKEND_REJECTED,
              error?.response?.data?.error || "The invite link could not be created.",
            );
          }
          // CANONICAL_INVITE_URL: the server's value, used directly. Rebuilding
          // it from `window.location.origin` is what the endpoint's own comment
          // forbids — the frontend and the invite host are not always the same
          // origin.
          const target = buildVerseInviteShareTarget({
            verseId: resolvedVerseId,
            inviteUrl: String(invite?.invite_url || "").trim(),
            expiresInDays: Number(payload?.expiresInDays) || 7,
          });
          if (!target) {
            return failed(COMMAND_REASON.BACKEND_REJECTED,
              "The invite was created but came back without a link.");
          }
          setShareSheetTarget(target);
          return accepted({ ownsOverlay: false, message: null });
        }

        case "SEND_CHAT_MESSAGE": {
          // ChatBlock owns the actual POST; this intent is the broadcast
          // hook. Spec: "channel read marker updates on channel view/send",
          // so when the user sends in a live channel we also clear unread
          // for that channel optimistically. The backend send is the
          // authority for latest_message_at; refreshRecipeState catches any
          // drift on the next channel switch.
          const sentChannelId = Number(payload?.channel_id);
          if (Number.isFinite(sentChannelId)) {
            void markChannelRead(sentChannelId);
          } else if (payload?.kind === "room") {
            const fallback = Number(routeStateRef.current?.activeChannelId);
            if (Number.isFinite(fallback)) void markChannelRead(fallback);
          }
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
            if (alreadyJoined) confirmRora('Already joined');
            else confirmVerseJoined(verseDisplayName({ slug: verseType, name: getVerseMeta(verseType)?.displayName }));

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
          // The B6 Reader and Channel Hub frames have explicit exits, guarded
          // by their draft transitions. They share the panel's origin return.
          // Older recipe chrome still opens the panel before leaving.
          if (
            canonicalVerseMode === "self-verse" &&
            !commandPanelDisabled &&
            intent.from !== "CommandPanelBlock" && intent.from !== "ReaderFrame"
            && intent.from !== "ChannelHubPhone" && intent.from !== "ShowcaseFrame"
          ) {
            patchState({
              overlayOverride: {
                type: "actionSheet",
                shell: {
                  variant: "modal",
                  width: "min(92vw, 1380px)",
                  maxWidth: "calc(100vw - 48px)",
                  height: "min(88vh, 920px)",
                  maxHeight: "calc(100dvh - 48px)",
                  className: "v-overlay-panel--command-panel",
                },
                props: {
                  sheet: "commandPanel",
                  payload: { initialSection: "overview" },
                  title: "Verse commands",
                },
              },
            });
            break;
          }

          explicitVerseExitRef.current = true;
          routeStateRef.current = {};
          // Refinement list 03 (owner, I2): the cleared route state and the route change are one commit. Cleared on
          // its own, the state closed the Command Panel about three frames before the route changed, so the exit's
          // copy (verses/verseExitTransition.js) was of a page the person was no longer looking at.
          startTransition(() => {
            setRouteState({});
            if (returnToDeepLinkOrigin()) return;
            // Always exit to the Verse hub (never to the main feed) for every
            // self-verse AND predefined verse — leaving a verse should land the
            // user back among their verses, not in the global feed.
            navigate("/main/verses", {
              replace: true,
              state: {
                exitedVerse: true,
                fromVerse: verseName,
                fromVerseId: resolvedVerseId || null,
              },
            });
          });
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

          // Home is the bare verse URL for surface-default recipes; only
          // messages-default recipes keep an explicit `/messages` segment
          // (their blocks key off `isMessagesPath`).
          const homePath = homeTarget === "messages"
            ? `/verse/${verseName}/messages`
            : `/verse/${verseName}`;
          navigate(homePath, {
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

          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const targetIsSelf =
              userId == null ||
              subAccnt?.id == null ||
              String(userId) === String(subAccnt.id);
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: targetIsSelf ? "you" : (baseState.phoneTab || "feed"),
            };
            delete nextState.phoneYouScreen;
            delete nextState.phoneBoardDetailId;
            delete nextState.phoneBoardReadOnly;
            delete nextState.phoneBoardOwnerSubAccId;
            delete nextState.phoneSettingsSection;
            if (targetIsSelf) {
              delete nextState.phoneProfileStack;
              routeStateRef.current = nextState;
              setRouteState(nextState);
              navigate(`/verse/${verseName}/profile`, { state: nextState });
            } else {
              nextState.phoneProfileStack = {
                subAccId: userId,
                tab: "posts",
                openedAt: Date.now(),
              };
              routeStateRef.current = nextState;
              setRouteState(nextState);
            }
            break;
          }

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

          if (isAestheticPhone) {
            const targetSubAccId = subAccId || subAccnt?.id || null;
            const targetIsSelf =
              targetSubAccId == null ||
              subAccnt?.id == null ||
              String(targetSubAccId) === String(subAccnt.id);
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: targetIsSelf ? "you" : (baseState.phoneTab || "feed"),
              phoneProfileTab: tab || "posts",
            };
            delete nextState.phoneYouScreen;
            delete nextState.phoneBoardDetailId;
            delete nextState.phoneBoardReadOnly;
            delete nextState.phoneBoardOwnerSubAccId;
            delete nextState.phoneSettingsSection;
            if (targetIsSelf) {
              delete nextState.phoneProfileStack;
              routeStateRef.current = nextState;
              setRouteState(nextState);
              navigate(`/verse/${verseName}/profile`, { state: nextState });
            } else {
              nextState.phoneProfileStack = {
                subAccId: targetSubAccId,
                tab: tab || "posts",
                focus,
                identity,
                boards,
                posts,
                tweets,
                tagged,
                openedAt: Date.now(),
              };
              routeStateRef.current = nextState;
              setRouteState(nextState);
              // Persist the open profile into the current history entry. The
              // other-user profile is an overlay driven purely by routeState;
              // without writing it to location.state, the location.state sync
              // (see effect ~L431) wipes it on the next popstate — e.g. when
              // the in-profile post viewer closes via the device/back button,
              // which is exactly why "open post in a user's profile → back"
              // used to drop the viewer AND the profile and land on the feed.
              // Replace (not push) keeps the back-stack depth unchanged.
              navigate(
                { pathname: location.pathname, search: location.search, hash: location.hash },
                { replace: true, state: nextState }
              );
            }
            break;
          }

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

          if (isAestheticPhone) {
            const verseType =
              payload?.verseType ||
              routeStateRef.current?.activeVerseType ||
              routeStateRef.current?.verseType ||
              canonicalWriteVerseType;
            const baseState = stripEphemeral(routeStateRef.current || {});
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "feed",
              postFocus: { postId, verseType, openedAt: Date.now() },
              phoneFeedScrollTop: 0,
              phoneFeedScrollRestore: null,
            };
            delete nextState.regionOverride;
            delete nextState.phoneProfileStack;
            delete nextState.phoneYouScreen;
            delete nextState.phoneBoardDetailId;
            delete nextState.phoneBoardReadOnly;
            delete nextState.phoneBoardOwnerSubAccId;
            delete nextState.phoneSettingsSection;
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/feed/item?postId=${encodeURIComponent(String(postId))}`, {
              state: nextState,
            });
            break;
          }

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
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "you",
              phoneYouScreen: "tracker",
              phoneBoardDetailId: null,
              phoneBoardReadOnly: false,
              phoneBoardOwnerSubAccId: null,
              phoneSettingsSection: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/profile`, { state: nextState });
            break;
          }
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

        // OPEN_VERSE_ADMIN (legacy owner panel) retired — the verseIdentity
        // "Manage" gear now fires OPEN_COMMAND_PANEL focused on the Insights
        // section, the unified owner control surface.

        case "ENTER_CHAT_ROOM": {
          const resolvedRoom = resolveRoomPayload(payload.room || payload);
          if (!resolvedRoom?.roomKey && !resolvedRoom?.roomId) {
            // A `nav:room:<id>` row built from a room that has since been
            // archived or renamed. It used to close the panel and do nothing.
            return failed(COMMAND_REASON.INVALID_PAYLOAD,
              "That room is no longer available. The room list may be out of date.");
          }

          // AESTHETIC PHONE Phase 5 — same mapping as OPEN_CHAT_ROOM. We
          // never install the desktop `chat` regionOverride on phone; the
          // phone Messages component reads routeState directly.
          if (isAestheticPhone && !AESTHETIC_ROOMS_ENABLED) {
            // Release 2.2.17 (owner item 17): no rooms in the Aesthetic Verse; a room intent opens the DMs.
            {
              const inboxState = { ...stripLiveChatState(stripEphemeral(routeStateRef.current || {})), verseId: resolvedVerseId, phoneTab: "messages", chatMode: null, activeRoomId: null, activeRoomKey: null, activeRoomLabel: null, activeRoom: null, activeDmThreadId: null, activeDmThreadLabel: null };
              routeStateRef.current = inboxState;
              setRouteState(inboxState);
              navigate(`/verse/${verseName}/messages`, { state: inboxState });
            }
            return completed({ focus: COMMAND_FOCUS_DESTINATION, message: null });
          }
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "messages",
              chatMode: "room",
              activeRoomId: resolvedRoom.roomId,
              activeRoomKey: resolvedRoom.roomKey,
              activeRoomLabel: resolvedRoom.roomLabel || "Room",
              activeRoom: resolvedRoom.room || null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/messages`, { state: nextState });
            return completed({ focus: COMMAND_FOCUS_DESTINATION, message: null });
          }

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
            return completed({ focus: COMMAND_FOCUS_DESTINATION, message: null });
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
            return completed({ focus: COMMAND_FOCUS_DESTINATION, message: null });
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

          return completed({ focus: COMMAND_FOCUS_DESTINATION, message: null });
        }

        case "LEAVE_CHAT_ROOM": {
          // AESTHETIC PHONE Phase 5 — leave the room chat detail, return to
          // the Messages inbox (Rooms segment preserved by default).
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "messages",
              chatMode: null,
              activeRoomId: null,
              activeRoomKey: null,
              activeRoomLabel: null,
              activeRoom: null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/messages`, { state: nextState, replace: true });
            break;
          }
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
          const currentState = routeStateRef.current || {};
          const selectedFromPanel = panelOwnsCommandResult && payload?.clear !== true;
          const baseState = selectedFromPanel ? stripEphemeral(currentState) : currentState;
          const nextState = payload?.clear === true
            ? {
                ...baseState,
                activeRoomId: null,
                activeRoomKey: null,
                activeRoomLabel: null,
                activeRoom: null,
                activeChatroomSlug: null,
                activeChannelId: null,
                activeChannelKey: null,
                activeChannelSlug: null,
                activeChannel: null,
              }
            : {
                ...baseState,
                verseId:            resolvedVerseId,
                activeRoomId:       payload?.roomId != null ? Number(payload.roomId) : (baseState.activeRoomId ?? null),
                activeRoomKey:      payload?.roomKey      || baseState.activeRoomKey      || null,
                activeRoomLabel:    payload?.roomLabel    || baseState.activeRoomLabel    || null,
                activeRoom:         payload?.room         || baseState.activeRoom         || null,
                activeChannelId:    payload?.channelId != null ? Number(payload.channelId) : (baseState.activeChannelId ?? null),
                activeChannelKey:   payload?.channelKey   || baseState.activeChannelKey   || null,
                activeChannelSlug:  payload?.channelSlug  || baseState.activeChannelSlug  || null,
                activeChatroomSlug: payload?.chatroomSlug || baseState.activeChatroomSlug || null,
                activeChannel:      payload?.channel      || baseState.activeChannel      || null,
              };

          // Channel selection is navigation state, not component-local state.
          // Persist it synchronously so a following CLOSE_OVERLAY cannot merge
          // the previous channel back over the selection. Commands launched
          // from the panel also own closing that overlay and deep-link to the
          // Messages surface where the selected channel can actually render.
          routeStateRef.current = nextState;
          setRouteState(nextState);
          if (selectedFromPanel) {
            navigate(`/verse/${verseName}/messages`, {
              state: nextState,
              replace: isMessagesPath(location.pathname),
            });
          } else {
            replaceRouteLocationState(nextState);
          }
          // PHASE 11UX Phase 3 — viewing a live channel clears its unread.
          if (payload?.channelId != null) {
            void markChannelRead(Number(payload.channelId));
          }
          // The state change IS the effect, and it has been applied.
          return completed({
            focus: COMMAND_FOCUS_DESTINATION,
            message: null,
            ownsOverlay: selectedFromPanel,
          });
        }

        case "MARK_CHANNEL_READ": {
          // Explicit mark-read for callers that don't switch to the channel
          // (e.g. swipe-to-mark gesture on mobile, future read-all action).
          const cid = Number(payload?.channelId);
          if (Number.isFinite(cid)) void markChannelRead(cid);
          break;
        }

        case "PIN_MESSAGE": {
          if (!actorIsVerseOwner) {
            toast.error("Only the owner can pin in this channel.");
            break;
          }
          const cid = Number(payload?.channelId);
          if (!Number.isFinite(cid) || !resolvedVerseId) break;
          axios
            .post(`/verses/${resolvedVerseId}/channels/${cid}/pins`, {
              kind:       payload?.kind || "message",
              message_id: payload?.messageId != null ? Number(payload.messageId) : null,
              title:      payload?.title || null,
              body:       payload?.body  || null,
            })
            .then(() => { void refreshRecipeState(); })
            .catch((err) => {
              const code = err?.response?.status;
              if (code === 401 || code === 403) toast.error("You don't have permission to pin here.");
              else if (code !== 501) toast.error("Couldn't pin that message.");
            });
          break;
        }

        case "UNPIN_MESSAGE": {
          if (!actorIsVerseOwner) {
            toast.error("Only the owner can unpin in this channel.");
            break;
          }
          const pinId = Number(payload?.pinId);
          if (!Number.isFinite(pinId) || !resolvedVerseId) break;
          axios
            .delete(`/verses/${resolvedVerseId}/pins/${pinId}`)
            .then(() => { void refreshRecipeState(); })
            .catch((err) => {
              if (err?.response?.status !== 501) toast.error("Couldn't unpin that.");
            });
          break;
        }

        case "ARCHIVE_CHANNEL": {
          if (!actorIsVerseOwner) {
            toast.error("Only the owner can archive channels.");
            break;
          }
          const cid = Number(payload?.channelId);
          if (!Number.isFinite(cid) || !resolvedVerseId) break;
          // Phase 0 — moved onto the shared confirmation boundary. FINDING: the
          // deep recon (§A4, M-10) records channel archive as having no
          // confirmation. It has one, and had one at the grounding commit; the
          // recon's count of "exactly four `window.confirm` calls" was over the
          // panel's own components and did not include this arm. Recorded in
          // the phase report rather than silently corrected.
          if (!await confirmDestructive(DESTRUCTIVE_ACTION.CHANNEL_ARCHIVE, {})) break;
          axios
            .delete(`/verses/${resolvedVerseId}/channels/${cid}`)
            .then(() => { void refreshVerseRooms(); })
            .catch((err) => {
              if (err?.response?.status === 501) toast.error("Channel archive isn't ready in this build.");
              else toast.error("Couldn't archive that channel.");
            });
          break;
        }

        case "OPEN_DESIGN_CUSTOMIZE_SHEET": {
          // Bound eligible Channel Hubs have one design authority. This intent
          // may still arrive from a stale panel/drawer, so routing—not only
          // button visibility—must reject it.
          if (isLegacyChannelHubDesignIntentRetired({
            intentType: "OPEN_DESIGN_CUSTOMIZE_SHEET",
            recipeKey: verseManifest?.recipe?.key,
            descriptor: recipeState?.design_studio,
            verseId: resolvedVerseId,
          })) {
            return unavailable(COMMAND_REASON.NOT_SUPPORTED_FOR_RECIPE,
              "This Verse's design is managed by Design Studio, so the legacy design sheet no longer applies here.");
          }
          if (!actorIsVerseOwner) {
            if (!panelOwnsCommandResult) toast.error("Only the owner can customize the design.");
            return failed(COMMAND_REASON.PERMISSION_DENIED, "Only the owner can customize the design.", {
              surfaced: !panelOwnsCommandResult,
            });
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(540px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: { sheet: "designCustomize", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_DESIGN_STUDIO": {
          const descriptor = recipeState?.design_studio;
          const launch = createDesignStudioRuntimeLaunch({
            descriptor,
            commandDescriptor: payload?.descriptor,
            verseId: resolvedVerseId,
          });
          if (!launch) {
            if (!panelOwnsCommandResult) toast.error("Design Studio is not available for this Verse.");
            return unavailable(COMMAND_REASON.NOT_SUPPORTED_FOR_RECIPE,
              "Design Studio is not available for this Verse.", { surfaced: !panelOwnsCommandResult });
          }
          patchState({
            overlayOverride: {
              type: "designStudioRuntime",
              // The Studio adopts the Command Panel's own plate rather than the
              // whole viewport: it is opened from Command and belongs to it.
              shell: { ...DESIGN_STUDIO_SHELL },
              props: {
                descriptor: launch.descriptor,
                canonicalVerseId: launch.canonicalVerseId,
              },
            },
          });
          // The Studio host takes the overlay AND explicitly restores focus to
          // the launcher when it closes — the one destination that already did
          // this before Phase 0.
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_CHANNEL_MENU": {
          // Per-channel ⋯ menu — opens the edit sheet, gated to owner.
          if (!actorIsVerseOwner) {
            return failed(COMMAND_REASON.PERMISSION_DENIED, "Only the owner can do that.");
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(520px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: { sheet: "editChannel", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        // ─── PHASE 11UX Phase 2 — Channel Hub action sheets + sub-actions ──
        // Each OPEN_*_SHEET intent installs the actionSheet overlay block.
        // The overlay registers in blockPayload.js as `actionSheet` and is
        // rendered through the existing overlayOverride pipeline (Verse.jsx).
        // Backend is the authority — sheets call existing endpoints and
        // refresh via refreshVerseRooms(); UI reflects backend permission
        // outcomes (frontend pre-checks are convenience only).
        case "OPEN_INVITE_SHEET": {
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(440px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: { sheet: "invite", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_CHATROOM_CREATE_SHEET":
        case "OPEN_ROOM_CREATE_SHEET": {
          if (!actorIsVerseOwner) {
            if (!panelOwnsCommandResult) toast.error("Only the owner can create rooms.");
            return failed(COMMAND_REASON.PERMISSION_DENIED, "Only the owner can create rooms.", {
              surfaced: !panelOwnsCommandResult,
            });
          }
          if (!roomCreationAllowed(rawPayload?.verse?.capabilities, recipeStateVerseId === resolvedVerseId ? recipeState?.capabilities : null)) {
            if (!panelOwnsCommandResult) toast.error("Room creation is not available.");
            return failed(COMMAND_REASON.PERMISSION_DENIED, "Room creation is not available.", { surfaced: !panelOwnsCommandResult });
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(480px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: { sheet: "createChatroom", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_ROOM_EDIT_SHEET": {
          if (!actorIsVerseOwner) {
            if (!panelOwnsCommandResult) toast.error("Only the owner can edit rooms.");
            return failed(COMMAND_REASON.PERMISSION_DENIED, "Only the owner can edit rooms.", {
              surfaced: !panelOwnsCommandResult,
            });
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(480px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: { sheet: "editChatroom", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_CHANNEL_CREATE_SHEET": {
          if (!actorIsVerseOwner) {
            if (!panelOwnsCommandResult) toast.error("Only the owner can create channels.");
            return failed(COMMAND_REASON.PERMISSION_DENIED, "Only the owner can create channels.", {
              surfaced: !panelOwnsCommandResult,
            });
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(520px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: {
                sheet: "createChannel",
                payload: payload || {},
              },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_CHANNEL_EDIT_SHEET": {
          if (!actorIsVerseOwner) {
            toast.error("Only the owner can edit channels.");
            break;
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(520px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: {
                sheet: "editChannel",
                payload: payload || {},
              },
            },
          });
          break;
        }

        case "CREATE_CHANNEL_FROM_SUGGESTED": {
          if (!actorIsVerseOwner) {
            toast.error("Only the owner can accept suggested channels.");
            break;
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(440px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: {
                sheet: "acceptSuggested",
                payload: payload || {},
              },
            },
          });
          break;
        }

        case "DISMISS_SUGGESTED_CHANNEL": {
          // PHASE 11UX Phase 3 — Persisted dismissal via verse_dismissed_suggestions.
          const slug = String(payload?.suggestionSlug || payload?.slug || "").trim().toLowerCase();
          if (!slug || !resolvedVerseId) break;
          // Optimistic: extend recipeState.dismissed_suggestions immediately.
          setRecipeState((prev) => {
            const list = Array.isArray(prev?.dismissed_suggestions)
              ? prev.dismissed_suggestions.slice()
              : [];
            if (!list.some((d) => String(d.suggestion_slug || "").toLowerCase() === slug)) {
              list.push({ suggestion_slug: slug, dismissed_at: new Date().toISOString() });
            }
            return { ...(prev || {}), dismissed_suggestions: list };
          });
          axios
            .post(`/verses/${resolvedVerseId}/suggestions/${encodeURIComponent(slug)}/dismiss`, {})
            .catch(() => {
              // Swallow — local-set behavior survives the failure and the
              // suggestion will reappear on next hydrate if the server
              // truly didn't accept it.
            });
          break;
        }

        case "REQUEST_CHANNEL_ACCESS": {
          // PHASE 11UX Phase 3 — Real access-request endpoint exists. The
          // sheet collects an optional note and POSTs to
          // /verses/:id/channels/:channelId/accessRequests. Owners see
          // pending requests via recipeState.access_requests.
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(420px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: { sheet: "requestAccess", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_COMMAND_PANEL": {
          // PHASE 11UX Phase 4 — Adaptive Verse Command Panel.
          // The panel is registered as the "commandPanel" sheet so it
          // reuses the action-sheet host (focus, escape, backdrop).
          // The intent is global: any Verse can open it; the registry
          // produces an empty list rather than crashing when the recipe
          // isn't channel_hub yet.
          //
          // Keep the operator opt-out without suppressing the audience shell.
          if (commandPanelDisabled) {
            return unavailable(COMMAND_REASON.PANEL_DISABLED,
              "The command panel is switched off for this Verse.");
          }
          // Phase 8 — when the command originates inside the already-mounted
          // panel, the registered handler still owns execution but hands the
          // section change back in place. Replacing the same overlay here would
          // remount it and discard the terminal receipt before it could render.
          if (intent.from === "CommandPanelBlock" && typeof intent.onPanelNavigate === "function") {
            intent.onPanelNavigate(payload || {});
            return accepted({
              ownsOverlay: true,
              focus: COMMAND_FOCUS.RESTORE,
              message: "The requested panel section is ready.",
            });
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(92vw, 1380px)",
                maxWidth: "calc(100vw - 48px)",
                height: "min(88vh, 920px)",
                maxHeight: "calc(100dvh - 48px)",
                className: "v-overlay-panel--command-panel",
              },
              props: {
                sheet: "commandPanel",
                payload: payload || {},
                title: "Verse commands",
              },
            },
          });
          // `embedded`: the panel does not close, it re-renders on the named
          // section. 82 of the 197 frozen rows take this path — the largest
          // single shape — and every one of them used to close-then-reopen.
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_OWNER_SETUP": {
          // H05 REPAIR. This arm used to clear the overlay and stop. It did not
          // select, scroll to, focus, or verify that a setup surface existed at
          // all, so "Open setup" on a Verse with no checklist — or with a
          // checklist the owner had dismissed — closed the panel onto nothing.
          //
          // It now REVEALS and then VERIFIES. `OwnerSetupBlock` unmounts itself
          // once dismissed, so clearing the overlay alone could never bring it
          // back; the reveal event tells it to undismiss. The DOM check
          // afterwards is the postcondition: if the checklist is not in the
          // document, this command did not do what its label promises, and
          // `unavailable` says so.
          setRouteState((s) => ({ ...s, overlayOverride: null }));
          if (typeof document === "undefined") {
            return unavailable(COMMAND_REASON.SURFACE_ABSENT,
              "The setup checklist isn't available here.");
          }
          dispatchRuntimeWindowAction("rora:owner-setup:reveal", { verseId: resolvedVerseId });
          const setupRevealed = await new Promise((resolve) => {
            // One frame, so the undismiss and the overlay clear have both
            // rendered before the postcondition is read.
            setTimeout(() => {
              const el = document.querySelector('[data-role="owner-setup-checklist"]');
              if (!el) { resolve(false); return; }
              if (typeof el.scrollIntoView === "function") {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
              }
              const focusable = el.querySelector('button:not([disabled]), [href], input, textarea');
              if (focusable && typeof focusable.focus === "function") {
                try { focusable.focus({ preventScroll: true }); } catch { /* focus is best-effort */ }
              }
              resolve(true);
            }, 0);
          });
          if (!setupRevealed) {
            return unavailable(COMMAND_REASON.SURFACE_ABSENT,
              "There's no setup checklist on this screen — this Verse either has no setup steps left or doesn't show them here.");
          }
          return completed({ focus: COMMAND_FOCUS_DESTINATION, message: null });
        }

        case "RESET_DESIGN_TO_DEFAULT": {
          // The reset belongs to the retired legacy path. Reject stale command
          // inventory when exact Studio eligibility has taken ownership.
          if (isLegacyChannelHubDesignIntentRetired({
            intentType: "RESET_DESIGN_TO_DEFAULT",
            recipeKey: verseManifest?.recipe?.key,
            descriptor: recipeState?.design_studio,
            verseId: resolvedVerseId,
          })) {
            return unavailable(COMMAND_REASON.NOT_SUPPORTED_FOR_RECIPE,
              "This Verse's design is managed by Design Studio. Reset from the Studio instead.");
          }
          if (!actorIsVerseOwner) {
            if (!panelOwnsCommandResult) toast.error("Only the owner can reset the design.");
            return failed(COMMAND_REASON.PERMISSION_DENIED, "Only the owner can reset the design.", {
              surfaced: !panelOwnsCommandResult,
            });
          }
          if (!resolvedVerseId) {
            return unavailable(COMMAND_REASON.DEPENDENCY_DOWN, "This Verse isn't fully loaded yet. Try again in a moment.");
          }
          // Variant Layer Gate J (§15) — send the reset as a structured owner
          // operation to the SAFE Config Core route when enabled (server derives
          // all authority); one idempotency UUID per dispatch (reset is idempotent
          // and the client retries once on stale with the same UUID). Falls back
          // to the legacy /admin/config edge until VITE_VARIANT_CONFIG_CORE_ROUTES.
          const resetReq = structuredConfigRoutesEnabled()
            ? submitOwnerConfigMutation({
                verseId: resolvedVerseId,
                operations: [{ key: "designProfile", value: {} }],
                idempotencyKey: generateIdempotencyKey(),
              })
            : axios.patch(`/verses/${resolvedVerseId}/admin/config`, {
                builder_config: { designProfile: {} },
              });
          // `direct-api`: this arm performs the write itself, so it AWAITS it.
          // It used to fire the request and `break` immediately, which meant the
          // panel was already gone before the backend answered — the caller's
          // result was decided before the outcome existed. The toasts stay for
          // the sheet caller that also reaches this intent.
          try {
            await Promise.resolve(resetReq);
          } catch {
            if (!panelOwnsCommandResult) toast.error("Couldn't reset the design.");
            return failed(COMMAND_REASON.BACKEND_REJECTED,
              "Couldn't reset the design. Nothing was changed.", { surfaced: !panelOwnsCommandResult });
          }
          if (typeof refetchVerse === "function") void refetchVerse();
          if (!panelOwnsCommandResult) toast.success("Design reset to variant default.");
          return completed({
            message: "Design reset to variant default.",
            surfaced: !panelOwnsCommandResult,
          });
        }

        case "OPEN_COMMAND_HELP": {
          // Lightweight — open the command panel pre-seeded with a
          // search that surfaces the help-style commands. The panel
          // itself is the help surface for now.
          if (commandPanelDisabled) {
            return unavailable(COMMAND_REASON.PANEL_DISABLED,
              "The command panel is switched off for this Verse.");
          }
          if (intent.from === "CommandPanelBlock" && typeof intent.onPanelNavigate === "function") {
            intent.onPanelNavigate({ initialSection: "overview", initialQuery: "help" });
            return accepted({
              ownsOverlay: true,
              focus: COMMAND_FOCUS.RESTORE,
              message: "Command help is ready in this panel.",
            });
          }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(780px, 94vw)",
                maxWidth: "94vw",
                height: "fit-content",
                maxHeight: "82vh",
              },
              props: {
                sheet: "commandPanel",
                payload: { initialQuery: "help" },
                title: "Verse commands",
              },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_VERSE_INFO": {
          if (typeof intent.onPanelNavigate === 'function') intent.onPanelNavigate({ initialSection: 'about' });
          else patchState({ overlayOverride: { type: 'actionSheet', props: { sheet: 'commandPanel', payload: { initialSection: 'about' }, title: 'Command Panel' } } });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_ACCESS_REQUESTS_SHEET": {
          // PHASE 11UX Phase 4 — Owner-facing queue of pending access
          // requests. The sheet reads recipeState.access_requests; we
          // refresh first so the list reflects any pending writes that
          // arrived since the last fetch.
          void refreshRecipeState();
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(480px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: { sheet: "accessRequests", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "APPROVE_ACCESS_REQUEST":
        case "DENY_ACCESS_REQUEST": {
          if (!actorIsVerseOwner) return failed(COMMAND_REASON.PERMISSION_DENIED, "Only the owner can change channel access.");
          const requestId = Number(payload?.requestId);
          if (!Number.isSafeInteger(requestId) || requestId <= 0 || !resolvedVerseId) {
            return failed(COMMAND_REASON.INVALID_PAYLOAD, "That request is no longer available.");
          }
          const result = await resolveChannelAccess(axios, {
            verseId: resolvedVerseId, requestId,
            status: intent.type === "APPROVE_ACCESS_REQUEST" ? "approved" : "denied",
          });
          if (!result.ok) return failed(COMMAND_REASON.BACKEND_REJECTED, result.message);
          void refreshRecipeState();
          return completed({ message: result.message });
        }

        // H10 REPAIR — the arm that did not exist.
        //
        // Member tools emits `REFRESH_VERSE_MEMBERS` after every successful
        // role or status change, and `handleIntent` had no case for it: the
        // moderation write landed, the in-panel roster kept showing the old
        // role, and the only signal was `default:`'s console warning. It was
        // the single emitted intent in the whole frontend with no handler.
        //
        // `refreshVerseMembers` already existed on the context for the profile
        // overlay's save path. Refreshing `rawPayload.verse.members` is what the
        // Members section's fetch effect keys on, so the directory re-reads the
        // canonical endpoint from here without knowing about this intent.
        case "REFRESH_VERSE_MEMBERS": {
          if (typeof refreshVerseMembers !== "function") {
            return unavailable(COMMAND_REASON.DEPENDENCY_DOWN, "Couldn't refresh the member list.");
          }
          try {
            await refreshVerseMembers({ verseId: payload?.verseId ?? resolvedVerseId });
          } catch {
            // The moderation write itself already succeeded — this is the
            // roster read failing afterwards, which is exactly a partial
            // outcome and must not be reported as a clean success.
            return partiallyApplied({
              applied: ["the member change was saved"],
              notApplied: ["the member list on screen could not be refreshed"],
              message: "The change was saved, but the member list on screen is out of date. Reopen it to see the current roster.",
            });
          }
          return completed({ message: null });
        }

        case "COMPLETE_SETUP_TASK": {
          const taskKey = String(payload?.taskKey || "").trim();
          const targetVerseId = resolvedVerseId;
          if (!taskKey || !targetVerseId) break;
          // PHASE 11UX Phase 4 — Server-backed completion is authority.
          // On success we refresh recipeState so OwnerSetupBlock sees the
          // task as done from the canonical setup_tasks slice and drops
          // its optimistic pending entry.
          axios
            .post(`/verses/${targetVerseId}/setupTasks/${encodeURIComponent(taskKey)}/done`, {})
            .then(() => { void refreshRecipeState(); })
            .catch((err) => {
              const status = err?.response?.status;
              if (status === 401 || status === 403) {
                toast.error("You don't have permission to complete this task.");
              }
            });
          break;
        }

        case "FOCUS_COMPOSER": {
          // Focus the chat composer input.
          //
          // This was "best-effort": it queried a selector on the next tick and,
          // if the composer was not mounted, did nothing and said nothing. The
          // existence check now decides the result — the region is looked for
          // BEFORE anything is reported, so an absent composer is `unavailable`
          // rather than a panel that simply disappeared.
          if (typeof document === "undefined") {
            return unavailable(COMMAND_REASON.REGION_ABSENT, "There's no message composer on this screen.");
          }
          const composer = document.querySelector(
            ".v-chat-compose input:not([type=\"file\"]), .v-chat-compose textarea",
          );
          if (!composer || typeof composer.focus !== "function") {
            return unavailable(COMMAND_REASON.REGION_ABSENT,
              "There's no message composer on this screen. Open a channel first.");
          }
          // Deferred so the panel close settles before focus moves; the
          // composer's presence is already proven, so the deferral cannot turn
          // a real success into a silent one.
          setTimeout(() => {
            try { composer.focus(); } catch { /* focus is best-effort once proven present */ }
          }, 0);
          return completed({ focus: COMMAND_FOCUS_DESTINATION, message: null });
        }

        case "FOCUS_RUNTIME_REGION": {
          // control-plane/command-provider-architecture — Soft-presence recipe
          // commands (Hearth / Open Hours) cannot open an action sheet for
          // their primitives because the primitive controls render INLINE in
          // the lounge (mood band, prompt card, cadence controls, archive…).
          // This intent honestly walks the owner/member TO that inline control:
          // it scrolls the matching `.v-hc-lounge [data-role="…"]` region into
          // view and focuses the first interactive element inside it. No state
          // change, no fabricated sheet — if the region isn't mounted (e.g. a
          // broadcast-only panel in a non-broadcast room) it simply no-ops.
          const REGION_ROLES = new Set([
            "prompt", "ritual", "ambient-band", "presence", "soft-composer",
            "drop-list", "pinned-drop", "host-steward", "cadence-controls",
            "this-week", "archive", "streak-state", "featured-response",
            "broadcast-sampling", "setup-checklist",
          ]);
          //
          // Phase 0: "it simply no-ops" was the defect. 17 command rows across
          // Hearth and Open Hours take this path, and a conditional region that
          // is not currently rendered is the NORMAL case, not the edge one. The
          // region is now resolved before anything is reported, so an absent
          // one is `unavailable` with the region named.
          const region = String(payload?.region || "").trim();
          if (!region || !REGION_ROLES.has(region)) {
            return failed(COMMAND_REASON.INVALID_PAYLOAD, "That control isn't one this Verse knows about.");
          }
          if (typeof document === "undefined") {
            return unavailable(COMMAND_REASON.REGION_ABSENT, "That control isn't on this screen.");
          }
          const regionEl = document.querySelector(`.v-hc-lounge [data-role="${region}"]`);
          if (!regionEl) {
            return unavailable(COMMAND_REASON.REGION_ABSENT,
              "That control isn't showing right now, so there was nothing to open.");
          }
          // Deferred so the command-panel close settles first. Presence is
          // already proven, so the deferral cannot hide a failure.
          setTimeout(() => {
            try {
              if (typeof regionEl.scrollIntoView === "function") {
                regionEl.scrollIntoView({ behavior: "smooth", block: "center" });
              }
              const focusable = regionEl.querySelector(
                "input:not([type=\"file\"]), textarea, button:not([disabled]), [href]",
              );
              if (focusable && typeof focusable.focus === "function") {
                focusable.focus({ preventScroll: true });
              }
            } catch { /* swallow — focus is best-effort once the region is proven present */ }
          }, 0);
          return completed({ focus: COMMAND_FOCUS_DESTINATION, message: null });
        }

        // ── runtime-dispatch ──────────────────────────────────────────────
        // The shape whose silent failure Phase 0 exists to close. All four
        // report `unavailable` when the runtime is not mounted, instead of
        // vanishing. Reader already had a registry that could say so; the three
        // window-event recipes now get the same answer from a synchronous
        // acknowledgement (see `commands/runtimeEventBridge.js`).
        case "READER_RUNTIME_ACTION": {
          const readerAction = String(payload?.action || "").trim();
          if (!readerAction) {
            return failed(COMMAND_REASON.INVALID_PAYLOAD, "That Reader command carried no action.");
          }
          if (!resolvedVerseId) {
            return unavailable(COMMAND_REASON.DEPENDENCY_DOWN, "This Verse isn't fully loaded yet. Try again in a moment.");
          }
          if (readerAction === "add-reference" && typeof intent.onPanelNavigate === "function") {
            // This task belongs to the current panel. Reopening the same overlay
            // keeps its old search state and hides the newly requested form.
            intent.onPanelNavigate({ initialSection: "resources", resourceAction: "create" });
            return accepted({ ownsOverlay: true, message: null });
          }
          const result = dispatchRecipeRuntimeAction({
            recipeKey: "reader",
            verseId: resolvedVerseId,
            action: readerAction,
            payload,
          });
          if (!result.handled) {
            // The toast that used to live here is now the reporter's job, so
            // one command cannot produce two notices that disagree.
            return unavailable(
              COMMAND_REASON.RUNTIME_NOT_MOUNTED,
              "The Reader archive isn't open, so that couldn't run. Open the archive and try again.",
            );
          }
          return accepted({ message: null });
        }

        case "SHOWCASE_RUNTIME_ACTION": {
          // PHASE 4 commands/setup/resource-pack — Showcase Wall recipe commands
          // (gallery_showcase.showcase_wall) act on inline wall views that live
          // inside ShowcaseHost (add work / works / sets / materials / add
          // material / share / setup). There is no action sheet to open; this
          // intent forwards the action to the mounted wall as a
          // `rora:showcase-action` window event.
          //
          // Phase 0: the wall now ACKNOWLEDGES. An unmounted wall — the common
          // case, because the command is reachable from any route — is reported
          // instead of swallowed.
          const showcaseAction = String(payload?.action || "").trim();
          if (!showcaseAction) {
            return failed(COMMAND_REASON.INVALID_PAYLOAD, "That Showcase command carried no action.");
          }
          const showcaseAck = dispatchRuntimeWindowAction("rora:showcase-action", {
            ...payload,
            action: showcaseAction,
          });
          if (!showcaseAck.handled) {
            return unavailable(
              COMMAND_REASON.RUNTIME_NOT_MOUNTED,
              "The wall isn't open, so that couldn't run. Open the Showcase and try again.",
            );
          }
          return accepted({ message: null });
        }

        case "COLLECTION_ATLAS_RUNTIME_ACTION": {
          // PHASE 4 commands/setup/resource-pack — Collection Atlas recipe
          // commands (boards_collections.collection_atlas) act on inline atlas
          // views inside collectionAtlasBlock. Same acknowledged bridge as
          // Showcase: an atlas on another route no longer eats the command.
          const atlasAction = String(payload?.action || "").trim();
          if (!atlasAction) {
            return failed(COMMAND_REASON.INVALID_PAYLOAD, "That Atlas command carried no action.");
          }
          const atlasAck = dispatchRuntimeWindowAction("rora:collection-atlas-action", {
            ...payload,
            action: atlasAction,
          });
          if (!atlasAck.handled) {
            return unavailable(
              COMMAND_REASON.RUNTIME_NOT_MOUNTED,
              "The atlas isn't open, so that couldn't run. Open the Atlas and try again.",
            );
          }
          return accepted({ message: null });
        }

        case "DISCOVERY_LOOP_RUNTIME_ACTION": {
          // PHASE 4 commands/setup/resource-pack — Discovery Loop recipe
          // commands (media_social.discovery_loop) act on inline lane views
          // inside discoveryLoopBlock. Same acknowledged bridge as Showcase.
          const loopAction = String(payload?.action || "").trim();
          if (!loopAction) {
            return failed(COMMAND_REASON.INVALID_PAYLOAD, "That Loop command carried no action.");
          }
          const loopAck = dispatchRuntimeWindowAction("rora:discovery-loop-action", {
            ...payload,
            action: loopAction,
          });
          if (!loopAck.handled) {
            return unavailable(
              COMMAND_REASON.RUNTIME_NOT_MOUNTED,
              "The loop isn't open, so that couldn't run. Open the Loop and try again.",
            );
          }
          return accepted({ message: null });
        }

        case "JUMP_TO_CHANNEL": {
          // Resolve a slug → live channel under the active room and
          // dispatch SELECT_CHANNEL with the live numeric id so chat
          // routing carries channel_id end-to-end.
          const slug = String(payload?.channelSlug || "").trim().toLowerCase();
          if (!slug) break;
          const cur = routeStateRef.current || {};
          const currentRoom = (Array.isArray(verseRooms) && cur.activeRoomId)
            ? verseRooms.find((r) => Number(r?.id) === Number(cur.activeRoomId))
            : null;
          const liveChannel = currentRoom && Array.isArray(currentRoom.channels)
            ? currentRoom.channels.find((c) => String(c?.slug || "").toLowerCase() === slug)
            : null;
          if (!liveChannel) {
            // Channel doesn't exist in active room — nothing to jump to.
            break;
          }
          const chatroomSlug = String(currentRoom?.name || "").toLowerCase();
          setRouteState((s) => ({
            ...s,
            overlayOverride: null,
            activeChannelId: Number(liveChannel.id),
            activeChannelSlug: liveChannel.slug,
            activeChannelKey: chatroomSlug ? `${chatroomSlug}:${liveChannel.slug}` : liveChannel.slug,
            activeChatroomSlug: chatroomSlug || s.activeChatroomSlug || null,
            activeChannel: liveChannel,
          }));
          break;
        }

        case "JUMP_TO_RULES": {
          // Convenience alias — jump to a channel named "rules" if present.
          const cur = routeStateRef.current || {};
          const currentRoom = (Array.isArray(verseRooms) && cur.activeRoomId)
            ? verseRooms.find((r) => Number(r?.id) === Number(cur.activeRoomId))
            : null;
          const rules = currentRoom && Array.isArray(currentRoom.channels)
            ? currentRoom.channels.find((c) => String(c?.slug || "").toLowerCase() === "rules"
                || String(c?.kind || "").toLowerCase() === "rules")
            : null;
          if (rules) {
            const chatroomSlug = String(currentRoom?.name || "").toLowerCase();
            setRouteState((s) => ({
              ...s,
              overlayOverride: null,
              activeChannelId: Number(rules.id),
              activeChannelSlug: rules.slug,
              activeChannelKey: chatroomSlug ? `${chatroomSlug}:${rules.slug}` : rules.slug,
              activeChannel: rules,
            }));
          }
          break;
        }

        case "OPEN_PINNED_PANEL": {
          // PHASE 11UX Phase 3 — Real pinned panel. Opens a sheet showing
          // pins for the active channel (from recipeState.pins). Owners
          // see Unpin actions; members read-only.
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(520px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "88vh",
              },
              props: { sheet: "pinnedPanel", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "OPEN_DEFERRED_FEATURE": {
          // parking2 §3.1 — Honest deferred-feature status sheet. Stats,
          // moderation, support, and diagnostics commands route here when
          // their backend surface isn't wired yet. Sheet never pretends
          // a feature works and never silently no-ops.
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(520px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "82vh",
              },
              props: { sheet: "deferredFeature", payload: payload || {} },
            },
          });
          break;
        }

        case "OPEN_CHANNEL_HUB_ACCOUNT": {
          // Channel Hub Profile Overlay V1 — the intent is unchanged and every
          // historical entry point (member rail, People row, message author
          // chip, mention, applicant row, moderation target, own Verse-strip
          // chip) keeps working, because the INTENT is the contract, not the
          // component. What changed is the renderer: the retired account-card
          // body inside the shared action sheet is replaced, unconditionally
          // and with no flag, by the canonical recipe-owned overlay.
          //
          // The overlay owns its own dialog semantics, focus containment and
          // responsive form, so it deliberately does NOT go through
          // `overlayOverride` (whose host stamps a second `role="dialog"`).
          // The shared action-sheet primitive is untouched for its other
          // sheets.
          const member = payload?.member || {};
          const targetSubaccountId = Number(
            member.subaccount_id ?? member.subaccountId ?? payload?.subaccountId,
          );
          // Capture the exact element that is focused right now — this handler
          // runs synchronously inside the trigger's click — so focus can be
          // restored to it, not to a container, when the profile closes.
          captureProfileTrigger();
          patchState({
            channelHubProfile: {
              verseId: resolvedVerseId,
              subaccountId: Number.isSafeInteger(targetSubaccountId) && targetSubaccountId > 0
                ? targetSubaccountId
                : null,
              // A deep intent may carry an explicit edit hint. It is honoured
              // only when the server also says the actor is self and editing is
              // permitted; the hint alone grants nothing.
              edit: payload?.mode === "self_edit",
              openedAt: Date.now(),
            },
          });
          break;
        }

        case "OPEN_REPORT_TARGET_SHEET": {
          // parking2 §8.1 — Member-initiated report sheet. payload carries
          // { target_type, channel_id?, message_id?, reported_user_id?,
          //   room_id?, contextLabel? }
          patchState({
            overlayOverride: {
              type: "actionSheet",
              shell: {
                variant: "modal",
                width: "min(480px, 92vw)",
                maxWidth: "92vw",
                height: "fit-content",
                maxHeight: "82vh",
              },
              props: { sheet: "reportTarget", payload: payload || {} },
            },
          });
          return accepted({ ownsOverlay: true, message: null });
        }

        case "DISMISS_RESTRICTION":
        case "RETRY_CHAT_CONNECTION":
        case "OPEN_REACTION_PICKER":
        case "OPEN_ATTACH_PICKER":
        case "OPEN_STATUS_PAGE": {
          // Phase 3 acknowledgement — reactions/attachments/status board
          // remain Phase 4+ work. Acknowledged here so the empty-state /
          // restricted-composer secondary actions don't silently no-op.
          break;
        }

        case "OPEN_PRIVATE_MESSAGES": {
          // AESTHETIC PHONE Phase 5 — Private Messages = the DMs segment of
          // the phone Messages inbox. We never install the desktop dmThreads
          // regionOverride on phone.
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "messages",
              phoneMessagesSegment: "dms",
              chatMode: "dm",
              activeRoomId: null,
              activeRoomKey: null,
              activeRoomLabel: null,
              activeRoom: null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/messages`, { state: nextState });
            break;
          }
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
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "messages",
              chatMode: null,
              activeRoomId: null,
              activeRoomKey: null,
              activeRoomLabel: null,
              activeRoom: null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/messages`, { state: nextState, replace: true });
            break;
          }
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

          // AESTHETIC PHONE Phase 5 — open the full-screen DM detail. The
          // shell hides the tab bar while routeState reports an active DM.
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "messages",
              phoneMessagesSegment: "dms",
              chatMode: "dm",
              activeRoomId: null,
              activeRoomKey: null,
              activeRoomLabel: null,
              activeRoom: null,
              activeDmThreadId: threadId,
              activeDmThreadLabel: label || null,
            };
            delete nextState.phoneProfileStack;
            delete nextState.phoneYouScreen;
            delete nextState.phoneBoardDetailId;
            delete nextState.phoneBoardReadOnly;
            delete nextState.phoneBoardOwnerSubAccId;
            delete nextState.phoneSettingsSection;
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/messages`, { state: nextState });
            break;
          }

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
          // AESTHETIC PHONE Phase 5 — leave the DM detail and return to the
          // Messages inbox (DMs segment preserved).
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "messages",
              phoneMessagesSegment: "dms",
              chatMode: null,
              activeDmThreadId: null,
              activeDmThreadLabel: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/messages`, { state: nextState, replace: true });
            break;
          }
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

          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneProfileStack: {
                subAccId,
                verseType: verseType || canonicalWriteVerseType,
                tab: payload?.tab || "posts",
                openedAt: Date.now(),
              },
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            break;
          }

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

          // AESTHETIC PHONE Phase 3 — phone Post Focus is a full-screen
          // route-like surface owned by AestheticPhoneShell. The URL is
          // the source of truth so direct-link, browser back/forward, and
          // feed scroll restoration all work without overriding the
          // desktop region.center surface.
          if (isAestheticPhone) {
            const verseType =
              payload.verseType ||
              routeStateRef.current?.activeVerseType ||
              routeStateRef.current?.verseType ||
              canonicalWriteVerseType;
            const baseState = stripEphemeral(routeStateRef.current || {});
            const currentQuery = new URLSearchParams(String(location.search || ""));
            const currentUrlPostId = currentQuery.get("postId");
            const openingFromFocusQuery = currentQuery.get("focusPostId") === String(postId);
            const onPostFocusUrl = /\/feed\/item\/?$/i.test(String(location.pathname || ""));
            const currentPostFocusOpen =
              Boolean(baseState?.postFocus?.postId) ||
              onPostFocusUrl;
            const existingReturnTo = baseState?.postFocusReturnTo || null;
	            // A URL handoff is consumed once. Returning to its focus query
	            // (or to the direct post URL itself) would immediately reopen it.
	            const returnQuery = new URLSearchParams(currentQuery);
	            returnQuery.delete("focusPostId");
	            if (onPostFocusUrl) returnQuery.delete("postId");
	            const postFocusReturnTo =
	              currentPostFocusOpen && existingReturnTo
	                ? existingReturnTo
	                : {
	                    pathname: onPostFocusUrl ? `/verse/${verseName}/feed` : location.pathname || `/verse/${verseName}/feed`,
	                    search: returnQuery.size ? `?${returnQuery.toString()}` : "",
	                    hash: location.hash || "",
	                    phoneTab: baseState?.phoneTab || null,
	                  };
            const baseStack = Array.isArray(baseState?.postFocusStack) ? baseState.postFocusStack : [];
            const currentPostId = String(baseState?.postFocus?.postId || currentUrlPostId || "").trim();
            const openingSamePost = currentPostId && String(currentPostId) === String(postId);
            let postFocusStack = baseStack;
            if (currentPostFocusOpen && currentPostId && !openingSamePost) {
              const previousEntry = {
                postId: currentPostId,
                verseType: baseState?.postFocus?.verseType || verseType,
                post: baseState?.postFocus?.post || null,
              };
              const last = baseStack[baseStack.length - 1] || null;
              postFocusStack =
                String(last?.postId || "") === currentPostId
                  ? baseStack
                  : [...baseStack, previousEntry].slice(-24);
            }
            const feedScrollTop = Number(
              payload?.feedScrollTop ??
              baseState.phoneFeedScrollTop ??
              0
            );
	            const nextState = {
	              ...baseState,
	              verseId: resolvedVerseId,
	              phoneTab: baseState?.phoneTab || postFocusReturnTo?.phoneTab || "feed",
	              postFocus: {
	                postId,
	                verseType,
	                post: payload?.post || null,
	                openedAt: Date.now(),
	                transitionDirection: currentPostFocusOpen ? "forward" : "up",
	                initialSheet: ['comments', 'save', 'actions'].includes(payload?.initialSheet) ? payload.initialSheet : null,
	              },
	              postFocusStack,
	              postFocusReturnTo,
	              phoneFeedScrollTop: Number.isFinite(feedScrollTop) ? feedScrollTop : 0,
	              phoneFeedScrollRestore: null,
	            };
            delete nextState.regionOverride;
            delete nextState.phoneProfileStack;
            delete nextState.phoneYouScreen;
            delete nextState.phoneBoardDetailId;
            delete nextState.phoneBoardReadOnly;
            delete nextState.phoneBoardOwnerSubAccId;
            delete nextState.phoneSettingsSection;
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(
              `/verse/${verseName}/feed/item?postId=${encodeURIComponent(String(postId))}`,
              // Replace URL handoffs so browser Back reaches the originating
              // feed instead of replaying the same focusPostId deep link.
              { replace: Boolean(openingFromFocusQuery || openingSamePost), state: nextState }
            );
            break;
          }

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

          // AESTHETIC PHONE Phase 3 — close the full-screen route-like
          // Post Focus, restore the prior feed scroll position, and
          // navigate back to /feed. We do not touch regionOverride
          // because phone Post Focus never used it.
	          if (isAestheticPhone) {
	            const baseState = stripEphemeral(routeStateRef.current || {});
	            const forcedPhoneTab = ["feed", "explore", "messages", "you"].includes(String(payload?.forcePhoneTab || ""))
	              ? String(payload.forcePhoneTab)
	              : null;
	            const returnTo = forcedPhoneTab ? null : baseState?.postFocusReturnTo || null;
	            const stack = Array.isArray(baseState?.postFocusStack) ? baseState.postFocusStack : [];
	            const previous = payload?.ignorePFReturnTo || forcedPhoneTab ? null : stack[stack.length - 1] || null;
	            const previousPostId = String(previous?.postId || previous?.id || "").trim();
	            if (previousPostId) {
	              const nextStack = stack.slice(0, -1);
	              const nextState = {
	                ...baseState,
	                verseId: resolvedVerseId,
	                postFocus: {
	                  postId: previousPostId,
	                  verseType: previous?.verseType || baseState?.postFocus?.verseType || canonicalWriteVerseType,
	                  post: previous?.post || null,
	                  openedAt: Date.now(),
	                  transitionDirection: "back",
	                },
	                postFocusStack: nextStack,
	                postFocusReturnTo: returnTo,
	                phoneTab: baseState?.phoneTab || returnTo?.phoneTab || "feed",
	                phoneFeedScrollRestore: null,
	              };
	              routeStateRef.current = nextState;
	              setRouteState(nextState);
	              navigate(
	                `/verse/${verseName}/feed/item?postId=${encodeURIComponent(previousPostId)}`,
	                { replace: true, state: nextState }
	              );
	              break;
	            }
	            const restoreScroll = Number(baseState.phoneFeedScrollTop || 0);
	            const returnPath = forcedPhoneTab ? `/verse/${verseName}/${forcedPhoneTab}` : String(returnTo?.pathname || "").trim();
	            const returningToFeed = /\/feed(?:[/?#]|$)/i.test(returnPath);
            const nextState = {
              ...baseState,
	              verseId: resolvedVerseId,
	              postFocus: null,
	              postFocusStack: [],
	              postFocusReturnTo: null,
              phoneTab: forcedPhoneTab || returnTo?.phoneTab || baseState.phoneTab || (returningToFeed ? "feed" : baseState.phoneTab),
              phoneFeedScrollTop: 0,
              phoneFeedScrollRestore: !forcedPhoneTab && returningToFeed && Number.isFinite(restoreScroll) ? restoreScroll : null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            if (returnPath) {
              navigate(
                {
                  pathname: returnPath,
                  search: returnTo?.search || "",
                  hash: returnTo?.hash || "",
                },
                { state: nextState }
              );
            } else {
              navigate(`/verse/${verseName}/feed`, { state: nextState });
            }
            break;
          }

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
          replaceRouteLocationState(next);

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

          // AESTHETIC PHONE Phase 4 — composer is a full-screen route-
          // like surface owned by AestheticPhoneShell, not the desktop /
          // tablet `postCuration` overlay. The URL is the source of
          // truth (so direct-link, browser back/forward, and the elevated
          // Compose tab all converge on the same surface).
          if (isAestheticPhone) {
            const baseState = stripEphemeral(routeStateRef.current || {});
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "feed",
              composerMode: mode === "edit" ? "edit" : "create",
              composerPostId: mode === "edit" && postId ? String(postId) : null,
              composerSeed: seed || null,
              composerPresetAesthetic: presetAesthetic || null,
            };
            delete nextState.phoneProfileStack;
            delete nextState.phoneYouScreen;
            delete nextState.phoneBoardDetailId;
            delete nextState.phoneBoardReadOnly;
            delete nextState.phoneBoardOwnerSubAccId;
            delete nextState.phoneSettingsSection;
            routeStateRef.current = nextState;
            setRouteState(nextState);
            const target = mode === "edit" && postId
              ? `/verse/${verseName}/compose?postId=${encodeURIComponent(String(postId))}`
              : `/verse/${verseName}/compose`;
            navigate(target, { state: nextState });
            break;
          }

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
                  verseType: canonicalWriteVerseType,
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
          // AESTHETIC PHONE Phase 4 — phone composer is a full-screen
          // route. On success refresh the feed nonce, clear composer
          // slice, and navigate back to /feed. We do NOT touch
          // overlayOverride (the phone path never used it).
          if (isAestheticPhone) {
            const baseState = stripEphemeral(routeStateRef.current || {});
            if (payload?.mode === "delete" && payload?.postId) {
              const deletedId = String(payload.postId);
              const directFocusId = /\/feed\/item\/?$/.test(location.pathname)
                ? new URLSearchParams(location.search).get("postId") : null;
              const focusedId = String(directFocusId || baseState.postFocus?.postId || "");
              const nextState = {
                ...baseState,
                feedNonce: Date.now(),
                lastCreatedPostId: null,
                postFocusStack: (baseState.postFocusStack || []).filter(
                  (entry) => String(entry?.postId || entry?.id || "") !== deletedId
                ),
                ...(focusedId === deletedId ? {
                  postFocus: null,
                  postFocusStack: [],
                  postFocusReturnTo: null,
                  phoneTab: "feed",
                } : {}),
              };
              routeStateRef.current = nextState;
              setRouteState(nextState);
              // A late successful delete must not close a different post. Replace
              // the deleted focus entry so Back cannot restore its saved preview.
              if (focusedId === deletedId) {
                navigate(`/verse/${verseName}/feed`, { replace: true, state: nextState });
              }
              break;
            }
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              feedNonce: Date.now(),
              lastCreatedPostId: payload?.postId || null,
              composerMode: null,
              composerPostId: null,
              composerSeed: null,
              composerPresetAesthetic: null,
              phoneTab: "feed",
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/feed`, { state: nextState });
            break;
          }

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
          if (isAestheticPhone) {
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "activity",
              phoneReturnTab: baseState.phoneTab && baseState.phoneTab !== "activity" ? baseState.phoneTab : "you",
            };
            delete nextState.phoneYouScreen;
            delete nextState.phoneBoardDetailId;
            delete nextState.phoneBoardReadOnly;
            delete nextState.phoneBoardOwnerSubAccId;
            delete nextState.phoneSettingsSection;
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/activity`, { state: nextState });
            return;
          }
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
          if (isAestheticPhone) {
            const sectionId =
              intent?.payload?.sectionId ||
              intent?.payload?.section ||
              "identity";
            const baseState = stripLiveChatState(stripEphemeral(routeStateRef.current || {}));
            const nextState = {
              ...baseState,
              verseId: resolvedVerseId,
              phoneTab: "you",
              phoneYouScreen: "settings",
              phoneSettingsSection: String(sectionId),
              phoneBoardDetailId: null,
              phoneBoardReadOnly: false,
              phoneBoardOwnerSubAccId: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/profile`, { state: nextState });
            break;
          }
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

          if (isAestheticPhone) {
            const nextState = {
              ...stripLiveChatState(stripEphemeral(cur)),
              verseId: resolvedVerseId,
              phoneTab: "you",
              phoneYouScreen: "settings",
              phoneSettingsSection: sectionId,
              phoneBoardDetailId: null,
              phoneBoardReadOnly: false,
              phoneBoardOwnerSubAccId: null,
            };
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/profile`, { state: nextState });
            break;
          }

          const nextState = buildSettingsRouteState(cur, { sectionId });
          routeStateRef.current = nextState;
          setRouteState(nextState);
          replaceRouteLocationState(nextState);
          break;
        }

        case "CLOSE_VERSE_SETTINGS": {
          const cur = routeStateRef.current || {};

          if (isAestheticPhone) {
            const nextState = { ...cur, verseId: resolvedVerseId, phoneTab: "you" };
            delete nextState.phoneYouScreen;
            delete nextState.phoneSettingsSection;
            delete nextState.phoneBoardDetailId;
            delete nextState.phoneBoardReadOnly;
            delete nextState.phoneBoardOwnerSubAccId;
            routeStateRef.current = nextState;
            setRouteState(nextState);
            navigate(`/verse/${verseName}/profile`, { replace: true, state: nextState });
            break;
          }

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
          // Phase 0 — an unmatched intent used to warn to a console nobody
          // reads and leave the panel to close over nothing. It now returns a
          // named failure. The panel's allowlist normally catches this first;
          // this arm is the backstop for every OTHER caller of `handleIntent`.
          logVerseDebugWarn("Unknown Intent:", intent);
          return failed(COMMAND_REASON.UNKNOWN_INTENT,
            "That command isn't something this Verse can do. Nothing was changed.");
      }
      // Arms the Command Panel cannot reach still fall through with no result.
      // The panel's registry keeps them out, so `null` here can only ever be
      // read by a caller that already ignores the return value.
      return null;
    } catch (e) {
      console.error("Intent handler failed:", intent, e);
      return failed(COMMAND_REASON.HANDLER_THREW,
        "That command hit an error and stopped. Nothing was confirmed.");
    }
  }, [rawPayload?.verse?.capabilities, recipeState?.capabilities, recipeStateVerseId, refreshVerseRooms, nav, hasRoute, resolvedVerseId, verseName, subAccnt?.id, subAccnt?.versetype, canonicalVerseMode, canonicalVerseType, canonicalWriteVerseType, navigate, replaceRouteLocationState, stripLiveChatState, buildSettingsRouteState, location.pathname, location.search, location.hash, logBestEffortIntentError, fetchVerseSettings, patchState, allowedTosOrigins, dispatchTabletUiClose, isAestheticTablet, isAestheticPhone, navTabletSection, tabletSection, actorIsVerseOwner, commandPanelDisabled, buildVersePostShareTarget, buildBoardShareTarget, buildTrackerShareTarget, buildVerseInviteShareTarget, refreshVerseMembers, refreshRecipeState, refetchVerse, markChannelRead, returnToDeepLinkOrigin, verseRooms, verseManifest?.recipe?.key, recipeState?.design_studio]);

  // One-shot handoff from Main Overview. The runtime must own this operation:
  // it proves owner authority, mints the revocable invite, then opens the same
  // Rora share sheet used by the Command Panel. Consuming router state prevents
  // a refresh/back navigation from minting a second invite.
  useEffect(() => {
    if (state?.overviewIntent !== "invite" || !resolvedVerseId || !rawPayload || !subAccnt) return;
    const handledKey = `${resolvedVerseId}:invite`;
    if (overviewIntentHandledRef.current === handledKey) return;
    overviewIntentHandledRef.current = handledKey;

    const nextState = { ...(state || {}) };
    delete nextState.overviewIntent;
    replaceRouteLocationState(nextState);

    void handleIntent({
      type: "SHARE_VERSE_INVITE",
      payload: {},
      from: "OverviewSection",
    }).then((result) => {
      if (result?.state === "failed" || result?.state === "unavailable") {
        toast.error(result?.message || "The invite surface could not be opened.");
      }
    });
  }, [handleIntent, rawPayload, replaceRouteLocationState, resolvedVerseId, state, subAccnt]);

  useEffect(() => {
    if (focusPostIdFromQuery) return;
    focusPostIntentHandledRef.current = "";
  }, [focusPostIdFromQuery]);

  useEffect(() => {
    const postId = String(focusPostIdFromQuery || "").trim();
    if (!postId || !verseName || !resolvedVerseId || !rawPayload) return;

    // Entry first commits the canonical identity to location.state. Opening
    // focus in that same commit lets the navigation state sync erase it.
    // Consume the link only after that identity handoff has landed.
    if (canonicalVerseType && (state?.verseId !== resolvedVerseId
      || state?.verseType !== canonicalVerseType || state?.activeVerseType !== canonicalVerseType)) return;
    if (/\/feed\/item\/?$/i.test(location.pathname)) return;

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
    // Reader (editorial_journal.reader), Showcase Wall
    // (gallery_showcase.showcase_wall), Collection Atlas
    // (boards_collections.collection_atlas) and Discovery Loop
    // (media_social.discovery_loop) render full-surface recipes that open a shared
    // entry in their OWN focused view (Reader View / Showcase Work View / Entry
    // Ledger / Media Detail). Each reads focusPostId from the URL itself and
    // clears the param, so do NOT replace their surface with the generic
    // aesthetic post-focus block — that would drop the visitor onto a feed card
    // instead of the framed work / dossier / media detail.
    const focusRecipeKey = String(verseManifest?.recipe?.key || "");
    if (focusRecipeKey === "reader" || focusRecipeKey === "showcase_wall" || focusRecipeKey === "collection_atlas" || focusRecipeKey === "discovery_loop") return;
    handleIntent({
      type: "OPEN_POST_FOCUS",
      payload: {
        postId,
        verseType: verseName,
      },
    });
  }, [canonicalVerseType, focusPostIdFromQuery, handleIntent, location.pathname, navigate, rawPayload, resolvedVerseId, state?.verseId, state?.verseType, state?.activeVerseType, verseName, verseManifest?.recipe?.key]);

  useEffect(() => {
    const postId = String(focusPostIdFromQuery || "").trim();
    if (!postId || !verseName || !resolvedVerseId || !rawPayload) return;

    // Phone OPEN_POST_FOCUS consumes the query by navigating to /feed/item.
    // A desktop-style cleanup here can overwrite that navigation with /feed.
    if (isAestheticPhone) return;

    // A new link can arrive without router state while the previous focus is
    // still in this render. Let identity/state synchronization and OPEN_POST_FOCUS
    // commit first; consuming that new query here would erase its target.
    if (canonicalVerseType && (state?.verseId !== resolvedVerseId
      || state?.verseType !== canonicalVerseType || state?.activeVerseType !== canonicalVerseType)) return;

    const onFeedPath = /\/feed(?:[/?#]|$)/i.test(String(location.pathname || ""));
    const onBoardPath = /\/board(?:[/?#]|$)/i.test(String(location.pathname || ""));
    if (!onFeedPath && !onBoardPath) return;
    if (String(routeState?.postFocus?.postId || "") !== postId
      || String(routeStateRef.current?.postFocus?.postId || "") !== postId) return;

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
    canonicalVerseType,
    focusPostIdFromQuery,
    isAestheticPhone,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    rawPayload,
    resolvedVerseId,
    routeState?.postFocus?.postId,
    state?.verseId,
    state?.verseType,
    state?.activeVerseType,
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

  // Variant Layer Gate K (§16 / D-030) — subscribe to owner-scoped config
  // invalidation ONLY while THIS viewer owns the verse (predefined verses have a
  // null owner and never match). A higher revision triggers refetchVerse (the
  // authoritative reload); the doorbell payload is never applied as config.
  // Dormant until the shared Rora realtime flag is enabled.
  const configInvalidationEnabled =
    ["1", "true"].includes(String(import.meta.env.VITE_RORA_REALTIME || "").trim().toLowerCase());
  const isVerseOwner =
    verseRuntime.userId != null && ownerUserId != null &&
    Number(verseRuntime.userId) === Number(ownerUserId);
  useVerseConfigInvalidation({
    verseId: resolvedVerseId,
    isOwner: isVerseOwner,
    enabled: configInvalidationEnabled,
    // RETURN the authoritative entry payload (truthy) on success or null on
    // failure — do NOT discard it. refetchVerse() catches its /verses/enter/:id
    // failure and returns null WITHOUT throwing; propagating that result lets the
    // invalidation controller advance its retained revision ONLY after the reload
    // actually applied (D-030 / F-01), and retry the same signal otherwise.
    reload: async () => (typeof refetchVerse === "function" ? refetchVerse() : null),
  });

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
    refreshVerseMembers,
    ownerUserId,
    currentUserRole,
    // PHASE 1 — the resolved actor, so every embedded section, action sheet and
    // provider reads one answer instead of re-deriving a role string.
    verseActor,
    memberCount: verse?.member_count ?? null,
    verseRooms,
    rawPayload,
    verseRuntime,
    verseManifest,
    // PHASE 11UX Phase 3 — Recipe-state slice + helpers.
    recipeState: recipeStateVerseId === resolvedVerseId ? recipeState : null,
    recipeStateStatus: recipeStateVerseId === resolvedVerseId
      ? recipeStateStatus
      : (resolvedVerseId ? "loading" : "idle"),
    refreshRecipeState,
    markChannelRead,
  }), [verseName, resolvedVerseId, subAccnt, patchUserSubAccount, navigate, handleIntent, params, routeState, setRouteState, isAestheticTablet, tabletSection, verseSettings, fetchVerseSettings, refetchVerse, applyVerseUpdate, refreshVerseRooms, refreshVerseMembers, ownerUserId, currentUserRole, verseActor, verse?.member_count, verseRooms, rawPayload, verseRuntime, verseManifest, recipeState, recipeStateVerseId, recipeStateStatus, refreshRecipeState, markChannelRead]);

  if (verseRouteUnauthorized) return null;

  if (!rawPayload) {
    const entryFailed = entryState.phase === "error";

    return (
      <div
        ref={verseRuntimeRef}
        className={verseRuntimeClassName}
        data-verse-phone={isVersePhone ? "true" : undefined}
        data-archetype={verseRuntimeArchetype}
      >
        {entryFailed ? <div
          className={`verse-nav-loading-screen${entryFailed ? " is-error" : ""}`}
          data-role={entryFailed ? "verse-entry-error" : "verse-entry-loading"}
          role={entryFailed ? "alert" : "status"}
          aria-live={entryFailed ? "assertive" : "polite"}
          aria-busy={entryFailed ? "false" : "true"}
        >
            <div className="verse-nav-entry-error-card">
              <span className="verse-nav-entry-error-mark" aria-hidden="true">!</span>
              <p className="verse-nav-entry-error-eyebrow">Entry interrupted</p>
              <h1>We couldn’t open this Verse.</h1>
              <p className="verse-nav-entry-error-copy">{entryState.message}</p>
              <div className="verse-nav-entry-error-actions">
                <button type="button" className="is-primary" onClick={retryVerseEntry}>Try again</button>
                <button type="button" onClick={exitFailedVerseEntry}>Leave Verse</button>
              </div>
            </div>
        </div> : <VerseEntryLoading presentation={verseEntryPresentation({
          slug: verseName, hint: state?.verseEntry, resolved: resolvedEntryIdentity,
        })} />}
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

  if (!recipeCompatibility.supported) {
    // Identity and payload stay exactly as the server sent them; nothing here
    // saves, compiles or reinterprets. Reads and navigation still work.
    return (
      <div
        ref={verseRuntimeRef}
        className={verseRuntimeClassName}
        data-verse-phone={isVersePhone ? "true" : undefined}
        data-archetype={verseRuntimeArchetype}
        data-recipe-compatibility={recipeCompatibility.state}
      >
        <VerseUpdateRequired
          verseName={verse?.name || verse?.title || verseName}
          slug={verseName}
          recipeKey={recipeCompatibility.recipeKey}
        />
      </div>
    );
  }

  return (
    <div
      ref={verseRuntimeRef}
      className={verseRuntimeClassName}
      data-verse-phone={isVersePhone ? "true" : undefined}
      data-archetype={verseRuntimeArchetype}
      data-recipe-compatibility={recipeCompatibility.state}
    >
    <VerseContext.Provider value={ctxValue}>
      {/* Channel Hub Profile Overlay V1 — ONE host for every profile intent,
          mounted above the whole Verse runtime so it works identically from
          the Switchboard, the Command Panel, the member rail, chat, and the
          Verse strip. It portals to the document body and renders nothing at
          all while no target is open. */}
      <ChannelHubProfileHost
        runtimeRef={verseRuntimeRef}
        target={routeState?.channelHubProfile || null}
        onClose={() => patchState({ channelHubProfile: null })}
        onRosterInvalidate={onProfileRosterInvalidate}
      />
      {isAestheticPhone ? (
        // AESTHETIC PHONE Phase 1 — runtime-owned phone surface. The shell
        // owns its own internal navigation/scroll and replaces the desktop /
        // tablet `<Routes>` tree on phone viewports. Tab content is
        // intentionally placeholder in Phase 1; Phase 2+ fills it in.
        <AestheticPhoneShell verseName={verseName} keyboardOpen={keyboardInset > 80} />
      ) : (
      <Routes>
        {/* The verse home is the BARE verse URL (`/verse/:verseName`) — it
            renders the default surface in place instead of redirecting to a
            `/feed` subroute. This removes the blank-then-redirect flash on
            entry and makes the base path the canonical home. Messages-default
            recipes (e.g. channel_hub) still redirect, because their blocks key
            off `isMessagesPath` and need the `/messages` segment. */}
        <Route
          path="/"
          element={
            defaultSurface === "messages"
              ? <Navigate to="messages" replace />
              : routeEl(hasRoute(defaultSurface) ? defaultSurface : "feed")
          }
        />

        {/* Base */}
        <Route path="feed" element={routeEl("feed")} />
        <Route path="feed/item" element={<Navigate replace state={state} to={{
          pathname: `/verse/${verseName}/feed`, search: queryFromUrl.feedItemSearch, hash: location.hash,
        }} />} />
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
        <Route path="*" element={<Navigate to={`/verse/${verseName}/${defaultSurface}`} replace />} />
      </Routes>
      )}

      {!isAestheticPhone && isAestheticTablet && tabletSection ? (
        <>
          {!aestheticTabletFullDetailOpen ? (
            <AestheticTabletTrackerRail
              active={AESTHETIC_TABLET_SECTIONS.has(tabletSection)}
              initialTheme={readCachedAestheticTrackerTheme(subAccnt)}
              userSubAccount={subAccnt}
              verseType={canonicalWriteVerseType}
              verseId={resolvedVerseId}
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
    </div>
  );
}
