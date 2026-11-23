import UnreadBadge from './messages/components/UnreadBadge.jsx';
import { verseEntryIdentity } from "../verses/verseEntryPresentation.js";
import { parentLinkNoticePath } from "./settings/parentLink.js";
import VerseEngagementHost from './engagement/VerseEngagementHost.jsx';
import { openVerseEngagement } from './engagement/verseEngagementEvents.js';
import SharedVersePostHost from './components/SharedVersePostDialog.jsx';
import ProtectedImage from "../components/media/ProtectedImage.jsx";
import SearchVerseTile from "./verses/SearchVerseTile.jsx";
import { ownSwapVersion, subscribeOwnSwaps, swapOwnUrl } from "./profileLibrary/ownIdentityFreshness.js";
import { VERSE_HUB_CHANGED } from "../api/verseHubInvalidation.js";
import { cachedGet, resourceCache } from "../platform/resourceCache.js";
import { HUB_KEY, JOINED_KEY, JOINED_LIST_KEY, OWNED_KEY, hubEntryFromResponse } from "./verses/verseHubEntry.js";
import { installBlockForgetsProfiles } from "./profileLibrary/profileCacheForget.js";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  Bug,
  ChevronLeft,
  Compass,
  EllipsisVertical,
  GalleryVertical,
  Info,
  LibraryBig,
  Mail,
  MessageSquare,
  MessageSquareText,
  Orbit,
  Pin,
  Search,
  Settings,
  Settings2,
  Signpost,
  SlidersHorizontal,
  UserCircle2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import axios from "../axios.jsx";
import starIcon from "../assets/star.png";
import MainProvider from "./MainContext.jsx";
import MainContent from "./MainContent.jsx";
import MainInboxOverlay from "./components/MainInboxOverlay.jsx";
import AccountSwitchSheet, { ACCOUNT_SWITCH_TITLE_EMS, AccountSwitchTitle } from "./components/AccountSwitchSheet.jsx";
import { readLayoutViewport } from "../displayScale/displayScale.js";
import RecentSearches from "./components/RecentSearches.jsx";
import { normalizeFocusTarget, normalizeNavTarget } from "./inbox/inboxEventRegistry.js";
import useMainInbox from "./inbox/useMainInbox.js";
import {
  getVerseMeta,
  mergeVerseMetadata,
  resolveBrowsePreviewAsset,
} from "./utils/verseVisuals.js";
import { useMain } from "./useMain.js";
import { catalogPage, catalogQuery, mergeCatalogRows } from './utils/verseCatalog.js';
import { sortVerseHubRows } from "./utils/verseHubOrder.js";
import { sendDefaultVerse } from "./utils/defaultVerse.js";
import { isComingSoonVerse } from "./utils/verseAvailability.js";
import { buildVersePreviewPath, resolveVersePreviewReturn } from "./utils/versePreviewRoute.js";
import { resolveVerseEntryPath } from "./utils/verseEntryPath.js";
import { SELF_VERSE_TEMPLATE_KEY } from "./utils/verseInstanceRef.js";
import { MAIN_TABLET_MEDIA_QUERY } from "./utils/tabletMedia.js";
import { emitVerseClick } from "./verses/verseEvents.js";
import { normalizeAvatarSource } from "./utils/profileDefaults.js";
import { withNextQuery } from "./utils/authNext.js";
import {
  buildDeepLinkOrigin,
  isVerseDeepLinkPath,
  rememberDeepLinkOrigin,
} from "./utils/deepLinkReturn.js";
import { MainSupportProvider, useMainSupport } from "./support/MainSupportContext.jsx";
import MainComposerOverlay from "./composer/MainComposerOverlay.jsx";
import useBodyScrollLock from "./mobile/useBodyScrollLock.js";
import useKeyboardInset from "./mobile/useKeyboardInset.js";
import useMobileViewport from "./mobile/useMobileViewport.js";
import { animateSwipeBack, useSwipeBack } from "./mobile/swipeGestures.js";
import useMessagesUnread from "./messages/useMessagesUnread.js";
import { messagesBadgeCount } from "./messages/lib/conversationActions.js";
import { MobileActionSheet, MobileBottomSheet, MobileOverlayStack } from "./mobile/MobileOverlayPrimitives.jsx";
import TutorialHost, { MAIN_SEARCH_FOCUS_EVENT } from "./tutorial/TutorialHost.jsx";
import { announceFirstStepProgress } from "./tutorial/tutorialEvents.js";
import { startTutorial } from "./tutorial/tutorialStore.js";
import "./main.css";
import "./feed/feedBatch.css";
import { recoveryOwner } from "../platform/browserRecovery.js";
import { useProtectedMedia } from "../platform/useProtectedMedia.js";

// A block, a restriction or an unblock forgets that person's cached profile
// (list 02 correction, profileLibrary/profileCacheForget.js).
installBlockForgetsProfiles(axios);

const NAV_ITEMS = [
  { key: "feed", label: "Feed", Icon: GalleryVertical },
  { key: "messages", label: "Messages", Icon: MessageSquare },
  { key: "verses", label: "Verse Hub", Icon: Orbit, imageSrc: starIcon },
  { key: "overview", label: "Overview", Icon: SlidersHorizontal },
  { key: "profile", label: "Profile", Icon: UserCircle2 },
];

const SECTION_TRANSITION_ORDER = NAV_ITEMS.reduce((map, item, index) => {
  map[item.key] = index;
  return map;
}, {});
const SECTION_TRANSITION_MS = 340;

const SECTION_SHELL_META = {
  // The phone top bar names the Feed for what it is (owner: "Rora.JoinedFeed").
  feed: { titleSuffix: "Feed", phoneTitleSuffix: "JoinedFeed", placeholder: "Search users", searchMode: "users" },
  messages: { titleSuffix: "Messages", placeholder: "Search users", searchMode: "users" },
  verses: { titleSuffix: "Verses", placeholder: "Search verses", searchMode: "verses" },
  overview: { titleSuffix: "Overview", placeholder: "Search users", searchMode: "users" },
  profile: { titleSuffix: "Profile", placeholder: "Search users", searchMode: "users" },
};

const PIN_WORKBENCH_SECTIONS = new Set(["feed", "messages", "verses", "overview", "profile"]);
const MAIN_RECENT_SEARCH_LIMIT = 20;
const MAIN_VISIBLE_SEARCH_ROWS = 3;
const MAIN_VISIBLE_RECENT_SEARCH_ROWS = 4;

function recentSearchStorageKey(userId) {
  const safeUserId = String(userId || "guest").trim() || "guest";
  return `rora.main.recent-searches.v1:${safeUserId}`;
}

function readRecentSearches(userId) {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(recentSearchStorageKey(userId)) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row) => ({
        query: String(row?.query || "").trim(),
        mode: String(row?.mode || "users").trim().toLowerCase() === "verses" ? "verses" : "users",
      }))
      .filter((row) => row.query)
      .slice(0, MAIN_RECENT_SEARCH_LIMIT);
  } catch {
    return [];
  }
}

function TopChromeSearch({ searchQuery, setSearchQuery, onSubmit, onFocus, onDismiss, placeholder }) {
  return (
    <form
      className={`main-top-search${placeholder === "Search the Verse Library" ? " is-centered-placeholder" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Search size={18} />
      <input
        value={searchQuery}
        onFocus={onFocus}
        onClick={onFocus}
        onKeyDown={(event) => { if (event.key === "Escape") onDismiss(); }}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={placeholder}
      />
    </form>
  );
}

function parseNumericId(...values) {
  for (const value of values) {
    const next = Number(value);
    if (Number.isFinite(next) && next > 0) return next;
  }
  return null;
}

function parseTextId(...values) {
  for (const value of values) {
    if (value == null) continue;
    const next = String(value).trim();
    if (next) return next;
  }
  return "";
}

function parseSafeInboxVersePath(...values) {
  for (const value of values) {
    const candidate = String(value || "").trim();
    if (!candidate.startsWith("/verse/") || candidate.startsWith("//")) continue;
    try {
      const parsed = new URL(candidate, "https://rora.local");
      if (parsed.origin !== "https://rora.local" || !parsed.pathname.startsWith("/verse/")) continue;
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      // Ignore malformed or external navigation hints.
    }
  }
  return "";
}

function normalizeVerseKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

function titleCaseVerse(value) {
  const key = normalizeVerseKey(value);
  if (!key) return "Verse";
  return key
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

function normalizeSearchText(value) {
  return String(value || "").trim().toLowerCase();
}

function resolveVerseSearchTagline(meta = {}) {
  return String(
    meta?.browseMetadata?.tagline
    || meta?.tagline
    || meta?.description
    || ""
  ).trim();
}

function scoreVerseMatch(query, key, title, tagline) {
  const q = normalizeSearchText(query);
  if (!q) return Number.POSITIVE_INFINITY;

  const verseKey = normalizeSearchText(key);
  const verseTitle = normalizeSearchText(title);
  const verseTagline = normalizeSearchText(tagline);

  if (verseKey === q || verseTitle === q) return 0;
  if (verseKey.startsWith(q) || verseTitle.startsWith(q)) return 1;
  if (verseKey.includes(q) || verseTitle.includes(q)) return 2;
  if (verseTagline.includes(q)) return 3;
  return Number.POSITIVE_INFINITY;
}

function verseSettingValue(verse) {
  return verse?.verseId ? `id:${verse.verseId}` : `key:${normalizeVerseKey(verse?.verseType)}`;
}

/**
 * The phone menu behind the topbar's ⋮.
 *
 * Its own component because `useMainSupport` has to run BELOW the provider,
 * and the shell is what renders the provider. Feedback and bug reporting were
 * reachable on desktop (the support rail) and on tablet (the actions pill) and
 * nowhere at all on a phone — the one device where the person is most likely
 * to be when something breaks.
 */
function PhoneShellMenuSheet({
  open,
  onClose,
  onOpenSettings,
  onOpenVerseSettings,
}) {
  const { openFeedback, openBugReport } = useMainSupport();

  return (
    <MobileActionSheet
      open={open}
      title="Menu"
      onClose={onClose}
      actions={[
        // No tweet/post composer entry: Main has no tweets or posts (owner, 2026-10-05).
        // A member posts to Main by making a Verse (Verse hub, Create).
        {
          key: "settings",
          label: "Settings",
          icon: <Settings size={16} />,
          onClick: onOpenSettings,
        },
        {
          key: "verse-settings",
          label: "Verse Settings",
          icon: <Settings2 size={16} />,
          onClick: onOpenVerseSettings,
        },
        {
          key: "tour",
          label: "Take the tour",
          icon: <Signpost size={16} />,
          onClick: () => startTutorial(),
        },
        {
          key: "feedback",
          label: "Send feedback",
          icon: <MessageSquareText size={16} />,
          onClick: () => openFeedback(),
        },
        {
          key: "bug",
          label: "Report a bug",
          icon: <Bug size={16} />,
          onClick: () => openBugReport(),
        },
        // No Log out here (owner, 2026-10-05): signing out lives in Settings
        // (its header's Log out, and Sessions › Sign out).
      ]}
    />
  );
}

function VerseSettingsPanel({
  state,
  updating,
  compactPointer,
  onClose,
  onOpenFull,
  onOpenHub,
  onRetry,
  onSetDefault,
  onTogglePinned,
}) {
  const [defaultInfoOpen, setDefaultInfoOpen] = useState(false);
  const [activePinnedVerse, setActivePinnedVerse] = useState(null);
  const joined = Array.isArray(state?.joined) ? state.joined : [];
  const pinned = joined.filter((verse) => verse.isPinned);
  const availableToPin = joined.filter((verse) => !verse.isPinned);
  const defaultVerse = joined.find((verse) => verse.isDefault) || null;
  const activePinnedData = pinned.find((verse) => verseSettingValue(verse) === activePinnedVerse) || null;
  const hasStableContent = joined.length > 0;

  useEffect(() => {
    const closePopovers = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest(".main-verse-settings-info, .main-verse-settings-info-popover")) {
        setDefaultInfoOpen(false);
      }
      if (!target?.closest(".main-verse-settings-pill, .main-verse-settings-pill-menu")) {
        setActivePinnedVerse(null);
      }
    };
    document.addEventListener("pointerdown", closePopovers);
    return () => document.removeEventListener("pointerdown", closePopovers);
  }, []);

  const resolveSelectedVerse = (rawValue) => {
    if (rawValue.startsWith("id:")) {
      const verseId = Number(rawValue.slice(3));
      return joined.find((verse) => Number(verse.verseId) === verseId) || null;
    }
    const verseKey = normalizeVerseKey(rawValue.replace(/^key:/, ""));
    return joined.find((verse) => !verse.verseId && normalizeVerseKey(verse.verseType) === verseKey) || null;
  };

  return (
    <div className={`main-verse-settings-panel${state?.loading ? " is-refreshing" : ""}`}>
      <div className="main-verse-settings-head">
        <h3>Verse Setting QA</h3>
        <div className="main-verse-settings-head-actions">
          <button type="button" className="main-verse-settings-open-full" onClick={onOpenFull}>
            <span>Open Verse Settings</span>
            <Settings2 size={14} aria-hidden="true" />
          </button>
          <button type="button" className="main-verse-settings-close" onClick={onClose} aria-label="Close verse settings">
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      </div>

      {state?.loading && !hasStableContent ? (
        <div className="main-verse-settings-skeleton" aria-label="Loading verse settings" aria-busy="true">
          <span />
          <span />
          <span />
        </div>
      ) : state?.error && !hasStableContent ? (
        <div className="main-verse-settings-empty is-error">
          <p>{state.error}</p>
          <div className="main-verse-settings-footer-actions">
            <button type="button" className="main-verse-settings-cta" onClick={onRetry}>Retry</button>
          </div>
        </div>
      ) : joined.length === 0 ? (
        <div className="main-verse-settings-empty">
          <p>No verses joined yet. Join one from Verse Hub.</p>
          <div className="main-verse-settings-footer-actions">
            <button type="button" className="main-verse-settings-cta" onClick={onOpenHub}>Open Verse Hub</button>
          </div>
        </div>
      ) : (
        <div className="main-verse-settings-list">
          <section className="main-verse-settings-pinned-row" aria-labelledby="quick-pinned-title">
            <p id="quick-pinned-title">Current Quick Pinned Verses</p>
            <div className="main-verse-settings-pill-row">
              {pinned.length > 0 ? pinned.map((verse) => {
                const verseIdentity = verseSettingValue(verse);
                const isMenuOpen = activePinnedVerse === verseIdentity;
                return (
                  <span key={`pin-pill-${verseIdentity}`} className={`main-verse-settings-pill${isMenuOpen ? " is-menu-open" : ""}`}>
                    <button
                      type="button"
                      className="main-verse-settings-pill-main"
                      onClick={() => {
                        if (compactPointer) setActivePinnedVerse(isMenuOpen ? null : verseIdentity);
                      }}
                      aria-label={compactPointer ? `Actions for ${verse.title}` : verse.title}
                    >
                      {verse.title}
                    </button>
                    {!compactPointer ? (
                      <button
                        type="button"
                        className="main-verse-settings-pill-remove"
                        onClick={() => onTogglePinned(verse.verseType, true, verse.verseId)}
                        disabled={updating === `pin:${normalizeVerseKey(verse.verseType)}`}
                        aria-label={`Remove ${verse.title} from quick pinned verses`}
                      >
                        <X size={11} aria-hidden="true" />
                      </button>
                    ) : null}
                  </span>
                );
              }) : (
                <span className="main-verse-settings-pill is-empty">No pinned verses yet</span>
              )}
            </div>
            {compactPointer && activePinnedData ? (
              <div className="main-verse-settings-pill-menu" role="dialog" aria-label={`${activePinnedData.title} quick pin actions`}>
                <span>{activePinnedData.title}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActivePinnedVerse(null);
                    onTogglePinned(activePinnedData.verseType, true, activePinnedData.verseId);
                  }}
                >
                  Remove
                </button>
              </div>
            ) : null}
          </section>

          <section className="main-verse-settings-default-row">
            <div className="main-verse-settings-label-line">
              <p>Default verse</p>
              <span
                className="main-verse-settings-info-anchor"
                onPointerEnter={() => {
                  if (!compactPointer) setDefaultInfoOpen(true);
                }}
                onPointerLeave={() => {
                  if (!compactPointer) setDefaultInfoOpen(false);
                }}
                onFocusCapture={() => setDefaultInfoOpen(true)}
                onBlurCapture={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setDefaultInfoOpen(false);
                }}
              >
                <button
                  type="button"
                  className="main-verse-settings-info"
                  onClick={() => {
                    setActivePinnedVerse(null);
                    setDefaultInfoOpen(true);
                  }}
                  aria-label="About the default verse"
                  aria-expanded={defaultInfoOpen}
                >
                  <Info size={12} aria-hidden="true" />
                </button>
                {defaultInfoOpen ? (
                  <div className="main-verse-settings-info-popover" role="dialog" aria-label="Default verse information">
                    Default verse is the verse you will always see first in the Verse Hub and it is pinned by default to Quick Actions.
                  </div>
                ) : null}
              </span>
            </div>
            <select
              className="main-verse-settings-select"
              aria-label="Default verse"
              value={defaultVerse ? verseSettingValue(defaultVerse) : ""}
              onChange={(event) => {
                // Release 2.2.18 (owner item 10): "None" means no default Verse at all.
                const value = String(event.target.value || "");
                if (!value) { onSetDefault(null); return; }
                const target = resolveSelectedVerse(value);
                if (target) onSetDefault(target.verseType, target.verseId);
              }}
              disabled={updating.startsWith("default:")}
            >
              <option value="">None</option>
              {joined.map((verse) => {
                const value = verseSettingValue(verse);
                return <option key={`default-opt-${value}`} value={value}>{verse.title}</option>;
              })}
            </select>
          </section>

          <section className="main-verse-settings-pin-row">
            <p>Pin a verse</p>
            <select
              className="main-verse-settings-select"
              aria-label="Pin a verse"
              value=""
              onChange={(event) => {
                const target = resolveSelectedVerse(String(event.target.value || ""));
                if (target) onTogglePinned(target.verseType, false, target.verseId);
                event.target.value = "";
              }}
              disabled={updating.startsWith("pin:") || availableToPin.length === 0}
            >
              <option value="">{availableToPin.length ? "Select a joined or owned verse" : "All joined verses are pinned"}</option>
              {availableToPin.map((verse) => {
                const value = verseSettingValue(verse);
                return <option key={`pin-opt-${value}`} value={value}>{verse.title}</option>;
              })}
            </select>
          </section>
        </div>
      )}
      {state?.loading && hasStableContent ? <span className="main-verse-settings-refresh-bar" aria-hidden="true" /> : null}
    </div>
  );
}

function normalizeRequestState(value) {
  const state = String(value || "").trim().toLowerCase();
  if (["outgoing_pending", "incoming_pending", "none"].includes(state)) return state;
  return "none";
}

function MainShellInner({ customStageContent = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  // Our own new picture shows in the dock at once (list 03 A4, ownIdentityFreshness.swapOwnUrl).
  useSyncExternalStore(subscribeOwnSwaps, ownSwapVersion, ownSwapVersion);
  const {
    activeSection,
    composerOpen,
    setComposerOpen,
    user,
    profileTargetUserId,
    openProfileByUsername,
    openOwnProfile,
    openProfileForUser,
    returnFromProfile,
    profileReturn,
    profileShellBackground,
    verseSettingsOpen,
    setVerseSettingsOpen,
    verseShellBackground,
    verseBrowseMode,
    verseBrowseSearch,
    verseSearchScope,
    verseTopbarLabel,
    setVerseBrowseMode,
    setVerseBrowseSearch,
    toggleVerseBrowseMode,
    pushInboxFocusIntent,
    openVerseHubFor,
  } = useMain();
  const routeProfileUsername = useMemo(() => {
    const match = String(location.pathname || "").match(/^\/profile\/([^/?#]+)/i);
    return String(match?.[1] || "").trim().replace(/^@/, "");
  }, [location.pathname]);
  const isGuestProfileShareRoute = useMemo(() => {
    if (user?.id) return false;
    if (activeSection !== "profile") return false;
    if (!/^\/profile\/[^/?#]+/i.test(String(location.pathname || ""))) return false;
    const params = new URLSearchParams(location.search || "");
    return params.get("share") === "1";
  }, [activeSection, location.pathname, location.search, user?.id]);
  const guestProfileNextPath = useMemo(
    () => `${location.pathname || "/"}${location.search || ""}${location.hash || ""}`,
    [location.hash, location.pathname, location.search]
  );
  const guestProfileLoginHref = useMemo(
    () => withNextQuery("/login", guestProfileNextPath),
    [guestProfileNextPath]
  );
  const guestProfileRegisterHref = useMemo(
    () => withNextQuery("/register", guestProfileNextPath),
    [guestProfileNextPath]
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHistoryOpen, setSearchHistoryOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState({ users: [], verses: [], errors: [] });
  const [recentSearches, setRecentSearches] = useState([]);
  const recentSearchOwner = useRef(user?.id);
  const [verseSearchMetadata, setVerseSearchMetadata] = useState(mergeVerseMetadata());
  const [pendingSearchRequestsById, setPendingSearchRequestsById] = useState({});

  const [inboxOpen, setInboxOpen] = useState(false);
  const [verseSettingsState, setVerseSettingsState] = useState({
    loading: false,
    joined: [],
    error: "",
    context: { defaultVerse: "", pinned: [], favourites: [] },
  });
  const [updatingVerseSetting, setUpdatingVerseSetting] = useState("");
  const [verseSettingsRendered, setVerseSettingsRendered] = useState(verseSettingsOpen);
  const [quickAccessDropdownOpen, setQuickAccessDropdownOpen] = useState(false);
  const [mobileSearchSheetOpen, setMobileSearchSheetOpen] = useState(false);
  const [mobileTopbarMenuOpen, setMobileTopbarMenuOpen] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [isTabletChromeLayout, setIsTabletChromeLayout] = useState(false);
  const [isDesktopChromeLayout, setIsDesktopChromeLayout] = useState(false);
  const [shellBackgroundSizeMode, setShellBackgroundSizeMode] = useState("cover");
  const [shellBackgroundLayers, setShellBackgroundLayers] = useState({
    base: "",
    incoming: "",
    incomingVisible: false,
  });
  const shellBackgroundTransitionTimersRef = useRef([]);
  const previousActiveSectionRef = useRef(activeSection);
  const sectionTransitionTimerRef = useRef(null);
  const shellRootRef = useRef(null);
  const mailButtonRef = useRef(null);
  const mobileMailButtonRef = useRef(null);
  const mobileSearchButtonRef = useRef(null);
  const mobileSearchInputRef = useRef(null);
  const mobileSearchTriggerRef = useRef(null);
  const quickAccessRef = useRef(null);
  const searchSurfaceRef = useRef(null);
  const userSearchCardRef = useRef(null);
  const searchRunIdRef = useRef(0);
  const { isPhone } = useMobileViewport();
  const { keyboardOpen } = useKeyboardInset({ enabled: isPhone, targetRef: shellRootRef });
  // Release 2.2.19 (owner item 19): a phone has no Verse-settings overlay; its menu opens the Verse Settings page.
  const mobileOverlayActive = isPhone && (mobileSearchSheetOpen || inboxOpen || composerOpen || mobileTopbarMenuOpen);
  const [sectionTransition, setSectionTransition] = useState({
    active: false,
    direction: "forward",
    token: 0,
  });

  useBodyScrollLock(mobileOverlayActive);

  useEffect(() => {
    if (verseSettingsOpen) {
      setVerseSettingsRendered(true);
      return undefined;
    }
    const closeTimer = window.setTimeout(() => setVerseSettingsRendered(false), 220);
    return () => window.clearTimeout(closeTimer);
  }, [verseSettingsOpen]);

  // Section switches use a single, consistent CSS entry animation (the
  // direction-aware fade-slide keyframed in main.css). We deliberately do NOT
  // use the View Transitions API here: it cross-fades the heavy outgoing and
  // incoming sections as overlapping snapshots (the "ghosting"/low-grade feel),
  // its flushSync commit forces a synchronous re-render of very large sections
  // (Feed/Profile) that hitches the animation, and `profile` navigation is
  // async so it could never join the same VT — leaving that tab visually out
  // of step with the rest. Running every section through the CSS path keeps all
  // tabs identical and smooth. This stays a thin wrapper so callers are unchanged.
  const runSectionViewTransition = useCallback((updater) => {
    if (typeof updater !== "function") return;
    updater();
  }, []);

  useEffect(() => {
    const previousSection = previousActiveSectionRef.current;
    if (previousSection === activeSection) return undefined;

    previousActiveSectionRef.current = activeSection;
    if (sectionTransitionTimerRef.current) {
      window.clearTimeout(sectionTransitionTimerRef.current);
      sectionTransitionTimerRef.current = null;
    }

    const previousIndex = SECTION_TRANSITION_ORDER[previousSection] ?? 0;
    const nextIndex = SECTION_TRANSITION_ORDER[activeSection] ?? previousIndex;
    const direction = nextIndex >= previousIndex ? "forward" : "back";

    setSectionTransition({
      active: true,
      direction,
      token: Date.now(),
    });

    sectionTransitionTimerRef.current = window.setTimeout(() => {
      setSectionTransition((current) => (
        current.token
          ? { ...current, active: false }
          : current
      ));
      sectionTransitionTimerRef.current = null;
    }, SECTION_TRANSITION_MS);

    return () => {
      if (sectionTransitionTimerRef.current) {
        window.clearTimeout(sectionTransitionTimerRef.current);
        sectionTransitionTimerRef.current = null;
      }
    };
  }, [activeSection]);

  const clearSearchUi = useCallback(() => {
    searchRunIdRef.current += 1;
    setSearchHistoryOpen(false);
    setSearchOpen(false);
    setMobileSearchSheetOpen(false);
    setSearching(false);
    setSearchQuery("");
    setVerseBrowseSearch("");
    setSearchResults({ users: [], verses: [], errors: [] });
  }, [setVerseBrowseSearch]);

  const openMobileSearchSheet = useCallback((event) => {
    if (isGuestProfileShareRoute) {
      navigate(guestProfileLoginHref);
      return;
    }
    mobileSearchTriggerRef.current = event?.currentTarget || mobileSearchButtonRef.current || null;
    if (mobileSearchTriggerRef.current) mobileSearchTriggerRef.current.dataset.touchFocus = event?.detail > 0 ? "true" : "false";
    setQuickAccessDropdownOpen(false);
    setInboxOpen(false);
    setMobileSearchSheetOpen(true);
  }, [guestProfileLoginHref, isGuestProfileShareRoute, navigate]);

  // The tutorial's "Find people" step ends by handing over the people search.
  useEffect(() => {
    const focusSearch = () => {
      if (isPhone) {
        openMobileSearchSheet();
        return;
      }
      const input = searchSurfaceRef.current?.querySelector("input");
      if (!input) return;
      input.focus({ preventScroll: true });
      setSearchHistoryOpen(true);
    };
    window.addEventListener(MAIN_SEARCH_FOCUS_EVENT, focusSearch);
    return () => window.removeEventListener(MAIN_SEARCH_FOCUS_EVENT, focusSearch);
  }, [isPhone, openMobileSearchSheet]);

  const closeMobileSearchSheet = useCallback(() => {
    clearSearchUi();
  }, [clearSearchUi]);

  const returnFromVersePreview = useCallback(() => {
    clearSearchUi();
    setQuickAccessDropdownOpen(false);
    setVerseSettingsOpen(false);
    if (location.state?.versePreviewOrigin?.kind === "verses") {
      setVerseBrowseMode(location.state?.versePreviewOrigin?.state?.openVerseLibrary === true);
      setVerseBrowseSearch("");
    }
    const destination = resolveVersePreviewReturn(location.state);
    navigate(destination.to, {
      replace: destination.replace,
      state: destination.state,
    });
  }, [clearSearchUi, location.state, navigate, setVerseBrowseMode, setVerseBrowseSearch, setVerseSettingsOpen]);

  const {
    events: inboxEvents,
    filter: inboxFilter,
    loading: inboxLoading,
    loadingMore: inboxLoadingMore,
    error: inboxError,
    unreadCount: inboxUnreadCount,
    hasMore: inboxHasMore,
    pendingById: inboxPendingById,
    setFilter: setInboxFilter,
    refreshInbox,
    loadMore: loadMoreInbox,
    acknowledgeEvent: acknowledgeInboxEvent,
    markEventRead: markInboxEventRead,
    markAllRead: markAllInboxRead,
    dismissEvent: dismissInboxEvent,
    dismissBatch: dismissInboxBatch,
    actOnEvent: actOnInboxEvent,
  } = useMainInbox({ open: inboxOpen, userId: user?.id || null });

  // DM + Look Into unread, for the Messages dock badge. Separate from the
  // inbox count on purpose: messages are a conversation, not a notification.
  // Release 2.2.19n (N6): unread messages from everyone when the server counts them, else unread conversations.
  const messagesUnread = useMessagesUnread({ enabled: !!user, userId: user?.id });
  const messagesUnreadCount = messagesBadgeCount(messagesUnread);
  const messagesUnreadFresh = messagesUnread.totalFresh;

  const shellMeta = useMemo(
    () => SECTION_SHELL_META[activeSection] || SECTION_SHELL_META.feed,
    [activeSection]
  );

  useEffect(() => {
    clearSearchUi();
    recentSearchOwner.current = user?.id;
    setRecentSearches(readRecentSearches(user?.id));
    return () => { searchRunIdRef.current += 1; };
  }, [clearSearchUi, user?.id]);

  useEffect(() => {
    const restoreKeyboardFocus = (event) => { if (["Tab", "Escape"].includes(event.key)) mobileSearchTriggerRef.current?.removeAttribute("data-touch-focus"); };
    document.addEventListener("keydown", restoreKeyboardFocus, true);
    return () => document.removeEventListener("keydown", restoreKeyboardFocus, true);
  }, []);

  const rememberRecentSearch = useCallback((rawQuery, modeOverride = null) => {
    const query = String(rawQuery || "").trim();
    if (!query || !user?.id) return;
    const mode = String(modeOverride || shellMeta.searchMode || "users").toLowerCase() === "verses"
      ? "verses"
      : "users";
    setRecentSearches(previous => {
      const history = recentSearchOwner.current === user?.id ? previous : readRecentSearches(user?.id);
      const next = [
        { query, mode },
        ...history.filter((row) => (
          row.mode !== mode || row.query.toLowerCase() !== query.toLowerCase()
        )),
      ].slice(0, MAIN_RECENT_SEARCH_LIMIT);
      try {
        window.localStorage.setItem(recentSearchStorageKey(user?.id), JSON.stringify(next));
      } catch {
        // Search history is a convenience only; private storage modes may deny writes.
      }
      return next;
    });
  }, [shellMeta.searchMode, user?.id]);

  const deleteRecentSearch = useCallback((row = null) => {
    setRecentSearches(previous => {
      const history = recentSearchOwner.current === user?.id ? previous : readRecentSearches(user?.id);
      const next = row ? history.filter((entry) => (
        entry.mode !== row.mode || entry.query.toLowerCase() !== row.query.toLowerCase()
      )) : [];
      try {
        if (next.length) window.localStorage.setItem(recentSearchStorageKey(user?.id), JSON.stringify(next));
        else window.localStorage.removeItem(recentSearchStorageKey(user?.id));
      } catch {
        // Keep history usable in memory when browser storage is unavailable.
      }
      return next;
    });
  }, [user?.id]);

  const isVerseBrowseChrome = activeSection === "verses" && verseBrowseMode;
  const isVersePreviewChrome = activeSection === "verses"
    && /^\/main\/[^/?#]+\/preview\/?$/i.test(String(location.pathname || ""));
  const previewReturnsToProfile = isVersePreviewChrome
    && location.state?.versePreviewOrigin?.kind === "profile";
  const previewReturnsToVerseHub = isVersePreviewChrome
    && location.state?.versePreviewOrigin?.kind === "verses";
  const previewReturnState = previewReturnsToVerseHub
    ? location.state?.versePreviewOrigin?.state
    : null;
  const previewBackLabel = previewReturnsToProfile
    ? "Back to Profile"
    : previewReturnsToVerseHub
      ? previewReturnState?.openOwnedVerses === true
        ? "Back to Owned Verses"
        : previewReturnState?.openVerseLibrary === true
          ? "Back to Verse Library"
          : "Back to Verse Hub"
      : "Back to Verse Library";
  // The Verse hub names its tab in the phone title ("Rora.Joined"); a verse
  // preview keeps the section's own name.
  const mobileTitleText = `Rora.${(activeSection === "verses" && !isVersePreviewChrome && verseTopbarLabel) || shellMeta.phoneTitleSuffix || shellMeta.titleSuffix}`;
  const topChromeSearchValue = shellMeta.searchMode === "verses" ? verseBrowseSearch : searchQuery;
  const setLiveUserSearchQuery = useCallback((value) => {
    const nextQuery = String(value || "");
    const hasQuery = nextQuery.trim().length > 0;
    searchRunIdRef.current += 1;
    setSearchQuery(nextQuery);
    setSearchOpen(hasQuery);
    setSearching(hasQuery);
    if (!hasQuery) {
      setSearchResults({ users: [], verses: [], errors: [] });
    }
  }, []);
  const setLiveVerseSearchQuery = useCallback((value) => {
    searchRunIdRef.current += 1;
    setVerseBrowseSearch(value);
  }, [setVerseBrowseSearch]);
  const topChromeSetSearchValue = shellMeta.searchMode === "verses" ? setLiveVerseSearchQuery : setLiveUserSearchQuery;
  const verseSearchCopy = useMemo(() => {
    if (verseSearchScope === "library") {
      return {
        placeholder: "Search the Verse Library",
        metadata: "Search every verse on Rora.",
      };
    }
    if (verseSearchScope === "owned") {
      return {
        placeholder: "Search your owned verses",
        metadata: "Search the verses you own.",
      };
    }
    return {
      placeholder: "Search your joined verses",
      metadata: "Search your joined verses.",
    };
  }, [verseSearchScope]);
  const topChromePlaceholder = shellMeta.searchMode === "verses"
    ? verseSearchCopy.placeholder
    : shellMeta.placeholder;
  const topChromeTrimmedSearch = String(topChromeSearchValue || "").trim();
  const visibleUserSearchResults = useMemo(() => {
    const query = String(searchQuery || "").trim().replace(/^@+/, "").toLowerCase();
    if (!query) return [];
    return (searchResults.users || []).filter((row) => (
      String(row?.username || "").toLowerCase().includes(query)
    ));
  }, [searchQuery, searchResults.users]);
  const visibleRecentSearches = useMemo(
    () => recentSearches
      .filter((row) => row.mode === shellMeta.searchMode)
      .slice(0, isPhone ? MAIN_VISIBLE_RECENT_SEARCH_ROWS : MAIN_RECENT_SEARCH_LIMIT),
    [isPhone, recentSearches, shellMeta.searchMode]
  );
  const mobileSearchOptionCount = Math.min(
    MAIN_VISIBLE_SEARCH_ROWS,
    shellMeta.searchMode === "verses"
      ? searchResults.verses.length
      : visibleUserSearchResults.length
  );

  const recentSearchList = (
    <RecentSearches
      key={`${user?.id}:${shellMeta.searchMode}:${isPhone}`}
      rows={visibleRecentSearches}
      mobile={isPhone}
      onSelect={(row) => {
        rememberRecentSearch(row.query, row.mode);
        topChromeSetSearchValue(row.query);
        setSearchOpen(true);
        setSearchHistoryOpen(false);
      }}
      onDelete={deleteRecentSearch}
      onClear={() => deleteRecentSearch()}
    />
  );

  const sectionLabel = useMemo(
    () => NAV_ITEMS.find((item) => item.key === activeSection)?.label || "Feed",
    [activeSection]
  );

  const heartbeat = useCallback(async () => {
    if (!user?.id) return;
    try {
      await axios.post("/rora/main/presence/heartbeat");
    } catch {
      // keep silent
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return undefined;
    heartbeat();
    const timer = setInterval(() => heartbeat(), 60000);
    return () => clearInterval(timer);
  }, [heartbeat, user?.id]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;

    const htmlNode = document.documentElement;
    const bodyNode = document.body;
    const rootNode = document.getElementById("root");

    htmlNode.classList.add("main-shell-viewport-lock");
    bodyNode.classList.add("main-shell-viewport-lock");
    rootNode?.classList.add("main-shell-viewport-lock");
    lockStartsAtTop(window);

    return () => {
      htmlNode.classList.remove("main-shell-viewport-lock");
      bodyNode.classList.remove("main-shell-viewport-lock");
      rootNode?.classList.remove("main-shell-viewport-lock");
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const tabletMediaQueryList = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
    const desktopMediaQueryList = window.matchMedia("(min-width: 1181px)");
    const syncLayout = () => {
      const nextIsTablet = tabletMediaQueryList.matches;
      setIsTabletChromeLayout(nextIsTablet);
      setIsDesktopChromeLayout(desktopMediaQueryList.matches && !nextIsTablet);
    };

    syncLayout();

    if (
      typeof tabletMediaQueryList.addEventListener === "function"
      && typeof desktopMediaQueryList.addEventListener === "function"
    ) {
      tabletMediaQueryList.addEventListener("change", syncLayout);
      desktopMediaQueryList.addEventListener("change", syncLayout);
      return () => {
        tabletMediaQueryList.removeEventListener("change", syncLayout);
        desktopMediaQueryList.removeEventListener("change", syncLayout);
      };
    }

    tabletMediaQueryList.addListener(syncLayout);
    desktopMediaQueryList.addListener(syncLayout);
    return () => {
      tabletMediaQueryList.removeListener(syncLayout);
      desktopMediaQueryList.removeListener(syncLayout);
    };
  }, []);

  useEffect(() => {
    clearSearchUi();
    setQuickAccessDropdownOpen(false);
  }, [activeSection, clearSearchUi]);

  // Every Main -> Verse handoff gets a short-lived origin snapshot. Individual
  // entry points may add a precise focus anchor first (Feed does); this generic
  // shell capture covers search, inbox, messages, profile, Overview and Verse
  // Hub without requiring each caller to rebuild the return contract.
  useEffect(() => {
    const origin = buildDeepLinkOrigin(location, {
      scrollY: typeof window !== "undefined" ? window.scrollY : null,
    });
    return () => {
      if (!origin || typeof window === "undefined") return;
      if (!isVerseDeepLinkPath(window.location.pathname)) return;
      rememberDeepLinkOrigin(origin);
    };
  }, [location]);

  useEffect(() => {
    if (!isPhone && mobileSearchSheetOpen) {
      setMobileSearchSheetOpen(false);
    }
  }, [isPhone, mobileSearchSheetOpen]);

  useEffect(() => {
    if (!mobileSearchSheetOpen) return undefined;

    const focusTimer = window.setTimeout(() => {
      mobileSearchInputRef.current?.focus?.();
    }, 80);

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobileSearchSheet();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeMobileSearchSheet, mobileSearchSheetOpen]);

  // Opening the composer takes the surface over: the search UI and the inbox
  // sheet would otherwise sit above it on a phone.
  useEffect(() => {
    if (!composerOpen) return;
    clearSearchUi();
    setInboxOpen(false);
  }, [composerOpen, clearSearchUi]);

  useEffect(() => {
    setInboxOpen(false);
  }, [activeSection]);

  useEffect(() => {
    if (!quickAccessDropdownOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (quickAccessRef.current && !quickAccessRef.current.contains(target)) {
        setQuickAccessDropdownOpen(false);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [quickAccessDropdownOpen]);

  useEffect(() => {
    if (!searchOpen && !searchHistoryOpen && !searchQuery.trim()) return undefined;
    // The mobile search sheet renders its results in its own overlay (outside
    // searchSurfaceRef/userSearchCardRef) and manages dismissal via its scrim +
    // close button. Skipping this desktop click-outside handler while that sheet
    // is open prevents a touch/scroll on the results from being read as an
    // "outside click" and tearing the whole search down mid-scroll.
    if (mobileSearchSheetOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (!(target instanceof Element)) return;
      if (searchSurfaceRef.current?.contains(target)) return;
      if (userSearchCardRef.current?.contains(target)) return;
      clearSearchUi();
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [clearSearchUi, mobileSearchSheetOpen, searchHistoryOpen, searchOpen, searchQuery]);

  const loadVerseSearchMetadata = useCallback(async () => {
    if (!user?.id) {
      setVerseSearchMetadata(mergeVerseMetadata());
      return;
    }
    // The Verse cards' metadata the hub keeps (refinement list 02 A7,
    // platform/resourceCache.js): read again at most once per 5 minutes.
    const kept = resourceCache.peek(user.id, "verses.metadata");
    if (kept?.data) setVerseSearchMetadata(mergeVerseMetadata(kept.data));
    if (kept && !resourceCache.due(user.id, "verses.metadata")) return;
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setVerseSearchMetadata(mergeVerseMetadata(res.data?.metadata || {}));
      resourceCache.put(user.id, "verses.metadata", res.data?.metadata || {});
    } catch {
      if (!kept) setVerseSearchMetadata(mergeVerseMetadata());
    }
  }, [user?.id]);

  useEffect(() => {
    if (shellMeta.searchMode !== "verses" || !user?.id) return;
    loadVerseSearchMetadata();
  }, [loadVerseSearchMetadata, shellMeta.searchMode, user?.id]);

  const closeInbox = useCallback(() => {
    setInboxOpen(false);
  }, []);

  const navigateInboxTarget = useCallback((event) => {
    const navTarget = normalizeNavTarget(event?.nav_target);
    const parentLinkPath = parentLinkNoticePath(navTarget);
    if (parentLinkPath) { navigate(parentLinkPath); return true; }
    const focusTarget = normalizeFocusTarget(event?.focus_target) || {};
    const route = String(navTarget?.route || "").trim().toLowerCase();
    const surface = String(focusTarget?.surface || "").trim().toLowerCase();
    const entityType = String(focusTarget?.entityType || "").trim().toLowerCase();
    const targetType = String(event?.target_type || "").trim().toLowerCase();

    const rememberFocus = (payload = {}) => {
      pushInboxFocusIntent({
        eventId: event?.id || null,
        navTarget,
        focusTarget,
        ...payload,
      });
    };

    // Shared Verse content carries the exact instance + surface + content
    // coordinate. Prefer that server-verified path to any template-level
    // reconstruction so Reader/Showcase Works and self-Verse instances land
    // on the item that actually produced the notification.
    const exactVerseContentPath = parseSafeInboxVersePath(
      navTarget?.enterVerseUrl,
      navTarget?.params?.enterVerseUrl,
    );
    if (exactVerseContentPath) {
      rememberFocus({
        surface: "verse_content",
        verseId: navTarget?.params?.verseId || navTarget?.verseId || null,
      });
      navigate(exactVerseContentPath);
      return true;
    }

    if (surface === "messages" || route === "messages") {
      const threadId = parseTextId(
        focusTarget?.entityType === "thread" ? focusTarget?.entityId : null,
        navTarget?.threadId,
        navTarget?.thread_id
      );
      if (threadId) {
        try {
          sessionStorage.setItem("main.messages.openThreadId", threadId);
        } catch {
          // ignore storage failures
        }
      }
      rememberFocus({ surface: "messages" });
      navigate("/main/messages");
      return true;
    }

    if (route === "verse_invite" || surface === "verse_invite") {
      const token = String(navTarget?.token || focusTarget?.token || event?.action_payload?.token || "").trim();
      if (token) {
        rememberFocus({ surface: "verse_invite", token });
        navigate(`/join/${token}`);
        return true;
      }
    }

    // A Verse published to a profile — a "Verse post". Liking, commenting,
    // replying to or being @mentioned on one lands on the OWNER's profile with
    // the Verse card focused, and with the comments open when the event names
    // a comment. Before this, every one of those events fell past the content
    // branch (their target_type is "verse_post", not "post") and dumped the
    // user on /main/feed.
    if (route === "verse_card" || surface === "verse_card") {
      const verseId = parseTextId(navTarget?.verseId, focusTarget?.entityId, event?.target_id);
      if (/^[1-9]\d*$/.test(verseId || '')) { openVerseEngagement(verseId); return true; }
      return false;
    }

    if (route === "profile_verse" || surface === "profile_verse" || entityType === "verse_post") {
      const ownerUserId = parseNumericId(
        navTarget?.userId,
        navTarget?.user_id,
        focusTarget?.profileUserId
      );
      const verseId = parseTextId(navTarget?.verseId, focusTarget?.entityId, event?.target_id);
      if (ownerUserId && verseId) {
        const focusCommentId = parseTextId(focusTarget?.focusCommentId, navTarget?.commentId);
        rememberFocus({
          surface: "profile",
          profileUserId: ownerUserId,
          mode: "verse_post",
          focusTarget: {
            surface: "profile",
            entityType: "verse_post",
            entityId: verseId,
            action: focusCommentId ? "scroll_to_comment" : "highlight",
            view: parseTextId(focusTarget?.view, navTarget?.view) || undefined,
            focusCommentId: focusCommentId || undefined,
            focusParentCommentId: parseTextId(focusTarget?.focusParentCommentId) || undefined,
          },
        });
        void openProfileForUser(ownerUserId);
        return true;
      }
    }

    // An approved join or a Verse the user already belongs to: go straight in.
    if (route === "verse_enter" || (surface === "verse" && entityType === "verse")) {
      const slug = String(navTarget?.slug || navTarget?.verseSlug || focusTarget?.slug || "").trim();
      if (slug) {
        const declaredSurface = String(
          navTarget?.defaultSurface || focusTarget?.defaultSurface || ""
        ).trim();
        rememberFocus({ surface: "verse", verseId: navTarget?.verseId || null });
        navigate(`/verse/${encodeURIComponent(slug)}/${declaredSurface || "feed"}`);
        return true;
      }
    }

    if (route === "verse_preview" || surface === "preview") {
      const slug = String(
        navTarget?.slug || navTarget?.verseSlug || navTarget?.params?.slug || focusTarget?.slug || ""
      ).trim();
      if (slug) {
        rememberFocus({ surface: "verse_preview", verseId: navTarget?.verseId || navTarget?.params?.verseId || null });
        navigate(buildVersePreviewPath(slug));
        return true;
      }
    }

    // Lifecycle/platform notices can intentionally omit a slug while retaining
    // a stable Verse id. In that case the safe destination is the Verse Hub,
    // focused on that exact instance—not an unrelated Feed fallback.
    if (route === "verse") {
      const verseId = parseNumericId(navTarget?.verseId, navTarget?.id, event?.target_id);
      const verseKey = parseTextId(navTarget?.templateKey, navTarget?.verseKey);
      const slug = parseTextId(navTarget?.slug, navTarget?.verseSlug);
      if (verseId || verseKey || slug) {
        openVerseHubFor({ verseId, verseKey, slug });
        return true;
      }
    }

    if (route === "profile" || surface === "profile" || entityType === "user") {
      const userId = parseNumericId(navTarget?.userId, navTarget?.user_id, event?.target_id, event?.actor_id);
      if (userId) {
        rememberFocus({ surface: "profile", profileUserId: userId });
        void openProfileForUser(userId);
        return true;
      }
    }

    const contentEntityId = parseTextId(
      focusTarget?.entityId,
      navTarget?.postId,
      navTarget?.post_id,
      event?.parent_id,
      event?.target_id
    );
    const contentEntityType = String(
      focusTarget?.entityType
      || event?.parent_type
      || event?.target_type
      || (route === "tweet" ? "tweet" : "post")
    ).trim().toLowerCase();
    const isContentEvent = route === "post"
      || route === "tweet"
      || surface === "feed"
      || ["post", "tweet", "comment"].includes(contentEntityType);

    if (isContentEvent && contentEntityId) {
      const profileUserId = parseNumericId(navTarget?.userId, navTarget?.user_id, event?.user_id, user?.id);
      const focusCommentId = parseTextId(focusTarget?.focusCommentId, navTarget?.commentId, navTarget?.comment_id);
      const focusParentCommentId = parseTextId(focusTarget?.focusParentCommentId);
      const action = parseTextId(focusTarget?.action) || (focusCommentId ? "scroll_to_comment" : "highlight");
      const view = parseTextId(focusTarget?.view, navTarget?.view) || (focusCommentId ? "comments" : "");

      rememberFocus({
        surface: "profile",
        profileUserId,
        mode: "content",
        fallbackReason: surface === "feed" ? "feed_focus_unavailable" : null,
        focusTarget: {
          surface: "profile",
          entityType: contentEntityType === "comment" ? "post" : contentEntityType,
          entityId: contentEntityId,
          action,
          view: view || undefined,
          focusCommentId: focusCommentId || undefined,
          focusParentCommentId: focusParentCommentId || undefined,
        },
      });

      if (profileUserId && Number(profileUserId) !== Number(user?.id)) {
        void openProfileForUser(profileUserId);
      } else {
        void openOwnProfile();
      }
      return true;
    }

    if (targetType === "user") {
      const userId = parseNumericId(event?.target_id, event?.actor_id);
      if (userId) {
        rememberFocus({ surface: "profile", profileUserId: userId });
        void openProfileForUser(userId);
        return true;
      }
    }

    if (targetType === "post" || targetType === "tweet" || targetType === "comment") {
      const profileUserId = parseNumericId(event?.user_id, user?.id);
      rememberFocus({
        surface: "profile",
        profileUserId,
        mode: "content",
        focusTarget: {
          surface: "profile",
          entityType: targetType === "comment" ? "post" : targetType,
          entityId: parseTextId(event?.parent_id, event?.target_id),
          action: targetType === "comment" ? "scroll_to_comment" : "highlight",
          focusCommentId: targetType === "comment" ? parseTextId(event?.target_id) : undefined,
        },
      });
      if (profileUserId && Number(profileUserId) !== Number(user?.id)) {
        void openProfileForUser(profileUserId);
      } else {
        void openOwnProfile();
      }
      return true;
    }

    return false;
  }, [navigate, openOwnProfile, openProfileForUser, openVerseHubFor, pushInboxFocusIntent, user?.id]);

  const openInboxEvent = useCallback((event) => {
    if (!event) return;

    // A tap acknowledges the row (inbox v2): an event is read; a
    // conversation's messages are read by opening it, not by the inbox.
    void acknowledgeInboxEvent(event);

    const navigated = navigateInboxTarget(event);
    if (navigated) closeInbox();
  }, [acknowledgeInboxEvent, closeInbox, navigateInboxTarget]);

  const markInboxItemRead = useCallback((event) => {
    if (!event?.id) return;
    markInboxEventRead(event);
  }, [markInboxEventRead]);

  const dismissInboxItem = useCallback((event) => {
    if (!event?.id) return;
    return dismissInboxEvent(event);
  }, [dismissInboxEvent]);

  const runInboxAction = useCallback(async (event, action) => {
    if (!event?.id || !action) return;
    const result = await actOnInboxEvent(event.id, action);
    if (!result?.ok) return;

    const eventType = String(event?.event_type || "").trim().toLowerCase();
    const verseRow = result?.data?.verse || null;
    const verseSlug = String(verseRow?.slug || "").trim();
    if (eventType === "verse_invite_received" && action === "accept" && verseSlug) {
      closeInbox();
      const entryPath = resolveVerseEntryPath(verseRow);
      navigate(entryPath || `/verse/${verseSlug}/feed`);
    }
  }, [actOnInboxEvent, closeInbox, navigate]);

  const runSearch = useCallback(async ({ modeOverride = null, queryOverride = null } = {}) => {
    if (isGuestProfileShareRoute) {
      navigate(guestProfileLoginHref);
      return;
    }
    const mode = String(modeOverride || shellMeta.searchMode || "users").toLowerCase();
    const q = String(
      queryOverride != null
        ? queryOverride
        : (mode === "verses" ? topChromeTrimmedSearch : searchQuery.trim())
    ).trim();

    if (!q) {
      clearSearchUi();
      return;
    }

    const ownsSession = recoveryOwner(user?.id);
    const runId = searchRunIdRef.current + 1;
    searchRunIdRef.current = runId;
    setSearchOpen(true);

    if (mode === "verses") {
      setSearching(true);
      const query = normalizeSearchText(q);
      try {
        const scope = ["joined", "library", "owned"].includes(verseSearchScope)
          ? verseSearchScope
          : "joined";
        let sourceRows;
        if (scope === "library") {
          sourceRows = [];
          let offset = 0;
          do {
            const response = await axios.get('/verses/discover', { params: { ...catalogQuery(q), limit: 100, offset } });
            if (!ownsSession() || searchRunIdRef.current !== runId) return;
            const page = catalogPage(response.data, offset);
            sourceRows = mergeCatalogRows(sourceRows, page.rows); offset = page.nextOffset;
          } while (offset !== null);
        } else {
          // The hub's own kept copies (list 02 correction): the joined Verses
          // and the owned ones, read again only when due (If-None-Match).
          const key = scope === 'joined' ? HUB_KEY : OWNED_KEY;
          const kept = resourceCache.peek(user?.id, key);
          if (kept?.data && !resourceCache.due(user?.id, key)) {
            sourceRows = scope === 'joined' ? kept.data.hub?.joined : kept.data;
          } else {
            const answer = scope === 'joined'
              ? await cachedGet(axios, '/rora/main/verses/hub', { etag: kept?.data ? kept.etag : null })
              : await cachedGet(axios, '/verses/mine', { params: { scope: 'owned' }, etag: kept?.data ? kept.etag : null });
            if (answer.status === 304) {
              resourceCache.touch(user?.id, key);
              sourceRows = scope === 'joined' ? kept.data.hub?.joined : kept.data;
            } else if (scope === 'joined') {
              const entry = hubEntryFromResponse(answer.data);
              resourceCache.put(user?.id, key, entry, { etag: answer.etag });
              sourceRows = entry.hub.joined;
            } else {
              const owned = Array.isArray(answer.data?.owned) ? answer.data.owned : [];
              resourceCache.put(user?.id, key, owned, { etag: answer.etag });
              sourceRows = owned;
            }
          }
        }
        const verseRows = (Array.isArray(sourceRows) ? sourceRows : [])
          .map((row) => {
            const slug = String(row?.slug || "").trim();
            const templateKey = normalizeVerseKey(
              row?.template_key
              || row?.templateKey
              || row?.verseType
              || row?.verseKey
              || slug
            );
            if (!slug && !templateKey) return null;
            const meta = getVerseMeta(templateKey || slug, verseSearchMetadata);
            const displayName = String(
              row?.name
              || row?.title
              || row?.displayName
              || meta?.displayName
              || titleCaseVerse(templateKey || slug)
            ).trim();
            const tagline = String(
              row?.tagline
              || row?.description
              || resolveVerseSearchTagline(meta)
            ).trim();
            const score = scoreVerseMatch(query, slug || templateKey, displayName, tagline);
            if (!Number.isFinite(score)) return null;
            return {
              verseId: Number(row?.verse_id ?? row?.verseId) || null,
              catalogGeneration: row?.catalog_generation || null,
              verseKey: templateKey || slug,
              verseType: templateKey || slug,
              templateKey: templateKey || null,
              recipeKey: String(row?.recipe_key || row?.recipeKey || "").trim().toLowerCase() || null,
              isPredefined: row?.is_predefined === true || row?.isPredefined === true,
              defaultSurface: row?.default_surface || row?.defaultSurface || null,
              slug: slug || templateKey,
              title: displayName,
              tagline,
              previewUrl: resolveBrowsePreviewAsset(row, meta),
              fontClass: meta?.fontClass || null,
              score,
            };
          })
          .filter(Boolean)
          .sort((left, right) => {
            if (left.score !== right.score) return left.score - right.score;
            if (!!left.previewUrl !== !!right.previewUrl) return Number(!!right.previewUrl) - Number(!!left.previewUrl);
            return String(left.title || left.verseType).localeCompare(String(right.title || right.verseType));
          });

        if ((!ownsSession() || searchRunIdRef.current !== runId)) return;
        setSearchResults({ users: [], verses: verseRows, errors: [] });
        return;
      } catch {
        if (!ownsSession() || searchRunIdRef.current !== runId) return;
        setSearchResults({ users: [], verses: [], errors: [`${verseSearchScope === 'library' ? 'Library' : verseSearchScope === 'owned' ? 'Owned' : 'Joined'} verse search unavailable. Try again.`] });
        return;
      } finally {
        if ((ownsSession() && searchRunIdRef.current === runId)) {
          setSearching(false);
        }
      }
    }

    setSearching(true);
    try {
      const res = await axios.get("/rora/main/users/search", {
        params: { q, limit: 12 },
      });
      if ((ownsSession() && searchRunIdRef.current === runId)) {
        setSearchResults({
          users: Array.isArray(res.data?.users) ? res.data.users : [],
          verses: [],
          errors: [],
        });
      }
    } catch {
      if ((ownsSession() && searchRunIdRef.current === runId)) {
        setSearchResults({ users: [], verses: [], errors: ["User search unavailable"] });
      }
    } finally {
      if ((ownsSession() && searchRunIdRef.current === runId)) {
        setSearching(false);
      }
    }
  }, [user?.id, clearSearchUi, guestProfileLoginHref, isGuestProfileShareRoute, navigate, searchQuery, shellMeta.searchMode, topChromeTrimmedSearch, verseSearchMetadata, verseSearchScope]);

  useEffect(() => {
    if (shellMeta.searchMode !== "verses") return;
    if (!topChromeTrimmedSearch) {
      searchRunIdRef.current += 1;
      setSearchOpen(false);
      setSearching(false);
      setSearchResults({ users: [], verses: [], errors: [] });
      return;
    }
    const timer = setTimeout(() => {
      void runSearch({ modeOverride: "verses", queryOverride: topChromeTrimmedSearch });
    }, 110);
    return () => clearTimeout(timer);
  }, [runSearch, shellMeta.searchMode, topChromeTrimmedSearch, verseSearchMetadata]);

  useEffect(() => {
    if (shellMeta.searchMode === "verses" || isGuestProfileShareRoute) return;
    const query = String(searchQuery || "").trim();
    if (!query) {
      searchRunIdRef.current += 1;
      setSearchOpen(false);
      setSearching(false);
      setSearchResults({ users: [], verses: [], errors: [] });
      return;
    }

    const timer = window.setTimeout(() => {
      void runSearch({ modeOverride: "users", queryOverride: query });
    }, 160);
    return () => window.clearTimeout(timer);
  }, [isGuestProfileShareRoute, runSearch, searchQuery, shellMeta.searchMode]);

  // PHASE 10B-A2 Task 6 — instance-aware verse entry. Predefined verses
  // continue to enter at `/verse/<key>`. For self-verses (non-predefined),
  // when the caller has access to the joined-list row we route through the
  // slug and append the manifest-declared `defaultSurface` so the user
  // lands on the archetype's intended landing surface (e.g. `/board` for
  // boards-collection, `/messages` for chat_community).
  const openVerseFromMain = useCallback((rawVerseKey, options = {}) => {
    const { unauthorizedMessage = "Cant enter, in development", verseRow = null } = options;
    const verseKey = normalizeVerseKey(rawVerseKey);
    if (!verseKey) return false;
    if (isComingSoonVerse(verseKey)) {
      toast.error(unauthorizedMessage, { id: "verse-unauthorized" });
      return false;
    }
    if (verseRow && verseRow.isPredefined !== true && verseRow.slug) {
      const surface = String(verseRow.defaultSurface || "").trim();
      const path = surface
        ? `/verse/${encodeURIComponent(verseRow.slug)}/${encodeURIComponent(surface)}`
        : `/verse/${encodeURIComponent(verseRow.slug)}`;
      const verseId = Number(verseRow.verseId || verseRow.verse_id);
      navigate(path, Number.isFinite(verseId) && verseId > 0 ? { state: { verseId, verseEntry: verseEntryIdentity(verseRow) } } : undefined);
      return true;
    }
    // PHASE 3 — never route a self-verse to `/verse/aesthetic_club`. The template
    // key is shared by every self-verse, so it is not a usable instance route.
    // A self-verse reaching here lacks a distinct slug; refuse rather than
    // collapse all self-verses to one destination.
    if (verseKey === SELF_VERSE_TEMPLATE_KEY) {
      toast.error(unauthorizedMessage, { id: "verse-unauthorized" });
      return false;
    }
    navigate(`/verse/${encodeURIComponent(verseKey)}`);
    return true;
  }, [navigate]);

  const openVersePreviewFromMain = useCallback((rawSlug) => {
    const slug = String(rawSlug || "").trim();
    if (!slug) return false;
    const returnsToVerseHub = activeSection === "verses";
    const verseReturnState = verseSearchScope === "library"
      ? { openVerseLibrary: true }
      : verseSearchScope === "owned"
        ? { openVerseHub: true, openOwnedVerses: true }
        : { openVerseHub: true };
    navigate(buildVersePreviewPath(slug), {
      state: {
        versePreviewOrigin: {
          kind: returnsToVerseHub ? "verses" : "main",
          path: returnsToVerseHub
            ? "/main/verses"
            : `${location.pathname || "/main/feed"}${location.search || ""}${location.hash || ""}`,
          state: returnsToVerseHub ? verseReturnState : null,
        },
      },
    });
    return true;
  }, [activeSection, location.hash, location.pathname, location.search, navigate, verseSearchScope]);

  const getUserSearchUiState = useCallback((row = {}) => {
    const userId = Number(row?.id);
    const viewerId = Number(user?.id);
    const isSelf = Number.isFinite(userId) && Number.isFinite(viewerId) && userId === viewerId;
    const profileVisibility = String(row?.profileVisibility || row?.profile_visibility || "").trim().toLowerCase()
      || (row?.isPrivate ? "private" : "public");
    const isFriend = row?.isFriend === true;
    const isPrivate = row?.isPrivate === true || profileVisibility === "private";
    const backendRequestState = normalizeRequestState(row?.requestState || row?.request_state);
    const localRequestState = Number.isFinite(userId)
      ? normalizeRequestState(pendingSearchRequestsById[userId])
      : "none";
    const requestState = backendRequestState !== "none" ? backendRequestState : localRequestState;
    const backendCanOpen = row?.canOpenProfile !== false;
    const canOpenProfile = backendCanOpen && (isSelf || isFriend || !isPrivate);
    const requiresRequestAction = isPrivate && !isFriend && !canOpenProfile;
    const requestButtonLabel = requestState === "outgoing_pending"
      ? "Requested"
      : requestState === "incoming_pending"
        ? "Pending"
        : "Send Friend Request";
    const requestButtonDisabled = requestState === "outgoing_pending" || requestState === "incoming_pending";

    return {
      userId,
      isPrivate,
      isFriend,
      requestState,
      canOpenProfile: !requiresRequestAction,
      requiresRequestAction,
      requestButtonLabel,
      requestButtonDisabled,
    };
  }, [pendingSearchRequestsById, user?.id]);

  const sendSearchFriendRequest = useCallback(async (row = {}) => {
    const userId = Number(row?.id);
    const receiverUsername = String(row?.username || "").replace(/^@/, "").trim();
    if (!receiverUsername || !user?.id) {
      toast.error("Unable to send friend request.");
      return;
    }

    if (Number.isFinite(userId)) {
      setPendingSearchRequestsById((prev) => ({ ...prev, [userId]: "outgoing_pending" }));
    }

    try {
      const notification = {
        sender: user.id,
        senderU: user.username,
        senderPfp: user.pfp,
        reciver: receiverUsername,
        type: "friend_request",
      };
      await axios.post("/rora/main/notifications", { notification });
      toast.success(`Friend request sent to @${receiverUsername}`);
      clearSearchUi();
      // "Add a friend" is one of the first steps; let it tick (and celebrate) now.
      announceFirstStepProgress();
    } catch (error) {
      if (Number.isFinite(userId)) {
        setPendingSearchRequestsById((prev) => {
          const next = { ...prev };
          delete next[userId];
          return next;
        });
      }
      toast.error(error?.response?.data?.message || "Failed to send friend request.");
    }
  }, [clearSearchUi, user?.id, user?.pfp, user?.username]);

  const verseSettingsRequestRef = useRef(0);
  const verseSettingsUserRef = useRef(user?.id);
  verseSettingsUserRef.current = user?.id;
  const loadVerseSettings = useCallback(async ({ silent = false, force = false } = {}) => {
    const request = ++verseSettingsRequestRef.current;
    const actor = user?.id;
    const isCurrent = () => request === verseSettingsRequestRef.current && actor === verseSettingsUserRef.current;
    if (!user?.id) {
      setVerseSettingsState({
        loading: false,
        joined: [],
        error: "",
        context: { defaultVerse: "", pinned: [], favourites: [] },
      });
      return;
    }
    setVerseSettingsState((prev) => ({
      ...prev,
      loading: silent ? prev.loading : true,
      error: silent ? prev.error : "",
    }));

    const normalizeContext = (settingsContext = {}, directContext = {}) => {
      const defaultVerse = normalizeVerseKey(directContext?.defaultVerse || settingsContext?.defaultVerse);
      const pinned = Array.from(new Set((
        Array.isArray(directContext?.pinned) && directContext.pinned.length > 0
          ? directContext.pinned
          : (Array.isArray(settingsContext?.pinnedVerses) ? settingsContext.pinnedVerses : [])
      )
        .map((value) => normalizeVerseKey(value))
        .filter(Boolean)));
      const favourites = Array.from(new Set((
        Array.isArray(directContext?.favourites) && directContext.favourites.length > 0
          ? directContext.favourites
          : [
            ...(Array.isArray(settingsContext?.favouriteVerses) ? settingsContext.favouriteVerses : []),
            ...(Array.isArray(settingsContext?.favoriteVerses) ? settingsContext.favoriteVerses : []),
          ]
      )
        .map((value) => normalizeVerseKey(value))
        .filter(Boolean)));
      // PHASE 3 — instance id lists, so default/pin/favourite for a self-verse
      // resolve by verseId instead of the shared `aesthetic_club` template key.
      const toIdList = (value) => Array.from(new Set(
        (Array.isArray(value) ? value : [])
          .map((v) => Number(v))
          .filter((n) => Number.isFinite(n) && n > 0)
      ));
      const defaultVerseIdRaw = Number(directContext?.defaultVerseId ?? settingsContext?.defaultVerseId);
      const defaultVerseId = Number.isFinite(defaultVerseIdRaw) && defaultVerseIdRaw > 0 ? defaultVerseIdRaw : null;
      const pinnedIds = toIdList(directContext?.pinnedVerseIds
        ?? settingsContext?.quickSwitchPinnedVerseIds
        ?? settingsContext?.pinnedVerseIds);
      const favouriteIds = toIdList(directContext?.favouriteVerseIds
        ?? settingsContext?.favouriteVerseIds
        ?? settingsContext?.favoriteVerseIds);
      const favouriteOrder = Array.from(new Set((
        Array.isArray(directContext?.favouriteVerseOrder)
          ? directContext.favouriteVerseOrder
          : (Array.isArray(settingsContext?.favouriteVerseOrder) ? settingsContext.favouriteVerseOrder : [])
      )
        .map((value) => String(value || "").trim().toLowerCase())
        .filter(Boolean)));
      return { defaultVerse, pinned, favourites, defaultVerseId, pinnedIds, favouriteIds, favouriteOrder };
    };

    const mapJoinedRows = (rows, context) => {
      const pinnedIdSet = new Set(Array.isArray(context.pinnedIds) ? context.pinnedIds : []);
      const favouriteIdSet = new Set(Array.isArray(context.favouriteIds) ? context.favouriteIds : []);
      return sortVerseHubRows(
        (Array.isArray(rows) ? rows : [])
          .map((row) => {
            const key = normalizeVerseKey(
              row?.verseType
              || row?.versetype
              || row?.verseKey
              || row?.verse_key
            );
            if (!key) return null;
            // PHASE 10B-A2 Task 6 — capture instance ids and the
            // manifest-declared default surface so default/pin/fav setters
            // and entry routing can be instance-aware for self-verses.
            const verseIdRaw = row?.verseId ?? row?.verse_id ?? null;
            const verseIdNum = Number(verseIdRaw);
            const verseId = Number.isFinite(verseIdNum) && verseIdNum > 0 ? verseIdNum : null;
            const isPredefined = row?.isPredefined === true;
            // PHASE 3 — a self-verse resolves default/pin/favourite ONLY from the
            // verseId lists, never the shared key, so siblings don't collapse.
            const isSelf = !isPredefined && verseId != null;
            return {
              verseType: key,
              verseId,
              subaccountId: Number(row?.subaccountId ?? row?.subaccount_id) || null,
              slug: row?.slug || null,
              isPredefined,
              defaultSurface: row?.defaultSurface || null,
              archetype: row?.archetype || null,
              recipeKey: row?.recipeKey || null,
              title: String(row?.title || row?.displayName || row?.name || "").trim() || titleCaseVerse(key),
              name: row?.name || row?.title || row?.slug || '',
              favouritedAt: row?.favouritedAt ?? null,
              isDefault: typeof row?.isDefault === 'boolean' ? row.isDefault : row?.isDefault === true || row?.is_default === true
                || (isSelf
                  ? (context.defaultVerseId != null && verseId === context.defaultVerseId)
                  : context.defaultVerse === key),
              isPinned: row?.isPinned === true || row?.is_pinned === true
                || (isSelf ? pinnedIdSet.has(verseId) : context.pinned.includes(key)),
              isFavourite: typeof row?.isFavourite === 'boolean' ? row.isFavourite : row?.isFavourite === true || row?.isFavorite === true
                || (isSelf ? favouriteIdSet.has(verseId) : context.favourites.includes(key)),
            };
          })
          .filter(Boolean),
        {
          defaultVerse: context.defaultVerse,
          defaultVerseId: context.defaultVerseId,
          pinnedVerses: context.pinned,
          favouriteVerses: context.favourites,
          favouriteVerseIds: context.favouriteIds,
          favouriteOrder: context.favouriteOrder,
          keyOf: (row) => (row.isPredefined !== true && row.verseId ? `self:${row.verseId}` : row.verseType),
          fallback: (left, right) => left.title.localeCompare(right.title),
        }
      );
    };

    const applySuccessState = (joined, context) => {
      if (!isCurrent()) return;
      setVerseSettingsState({
        loading: false,
        joined,
        error: "",
        context,
      });
    };

    const applyFailureState = (message) => {
      if (!isCurrent()) return;
      if (silent) {
        setVerseSettingsState((prev) => ({ ...prev, loading: false }));
        return;
      }
      toast.error(message);
      setVerseSettingsState({
        loading: false,
        joined: [],
        error: message,
        context: { defaultVerse: "", pinned: [], favourites: [] },
      });
    };

    // Refinement list 02 (correction): each source is kept in the account's
    // resource cache (platform/resourceCache.js), under the keys the hub uses
    // (main/verses/verseHubEntry.js), so one read serves both. What is kept
    // shows at once; it is read again (with If-None-Match) only when checked
    // over 5 minutes ago, or `force` (an own change: a join, a leave, a
    // default, a pin, a favourite), or after a hub change (VERSE_HUB_CHANGED).
    const fromJoinedList = (data) => {
      const context = normalizeContext({}, {
        defaultVerse: data?.defaultVerse,
        pinned: data?.pinned,
        favourites: data?.favourites,
        defaultVerseId: data?.defaultVerseId,
        pinnedVerseIds: data?.pinnedVerseIds,
        favouriteVerseIds: data?.favouriteVerseIds,
        favouriteVerseOrder: data?.favouriteVerseOrder,
      });
      applySuccessState(mapJoinedRows(data?.joined || [], context), context);
    };
    const fromJoined = (data) => {
      const context = normalizeContext(data?.settingsContext || {}, {});
      applySuccessState(mapJoinedRows(data?.subaccounts || [], context), context);
    };
    const fromHub = (entry) => {
      const context = normalizeContext(entry?.hub?.settingsContext || {}, {});
      applySuccessState(mapJoinedRows(entry?.hub?.joined || [], context), context);
    };
    // "shown" (kept and current, nothing read), "read" (read now, or 304),
    // "missing" (this server has no such route: try the next), or "failed".
    const source = async (key, url, apply, toEntry = (data) => data) => {
      const kept = resourceCache.peek(actor, key);
      if (kept?.data) apply(kept.data);
      if (kept?.data && !force && !resourceCache.due(actor, key)) return "shown";
      try {
        const answer = await cachedGet(axios, url, { etag: kept?.data ? kept.etag : null });
        if (!isCurrent()) return "read";
        if (answer.status === 304) {
          resourceCache.touch(actor, key);
          return "read";
        }
        const entry = toEntry(answer.data);
        resourceCache.put(actor, key, entry, { etag: answer.etag });
        apply(entry);
        return "read";
      } catch (error) {
        const status = Number(error?.response?.status || 0);
        if (status === 404 || status === 405) return "missing";
        // What is kept stays on screen; with nothing kept, the error shows.
        if (kept?.data) { if (isCurrent()) setVerseSettingsState((prev) => ({ ...prev, loading: false })); return "read"; }
        applyFailureState(error?.response?.data?.message || "Failed to load verse settings context.");
        return "failed";
      }
    };

    if (await source(JOINED_LIST_KEY, "/rora/main/verses/joined-list", fromJoinedList) !== "missing") return;
    if (await source(JOINED_KEY, "/rora/main/verses/joined", fromJoined) !== "missing") return;
    const last = await source(HUB_KEY, "/rora/main/verses/hub", fromHub, hubEntryFromResponse);
    if (last === "missing") applyFailureState("Failed to load verse settings context.");
  }, [user?.id]);

  useEffect(() => {
    void loadVerseSettings({ silent: true });
    const requests = verseSettingsRequestRef;
    // A join, a leave or an own Verse change: what is kept is due at once.
    const refresh = () => {
      resourceCache.invalidate("verses.", user?.id);
      void loadVerseSettings({ silent: true, force: true });
    };
    window.addEventListener(VERSE_HUB_CHANGED, refresh);
    return () => { requests.current++; window.removeEventListener(VERSE_HUB_CHANGED, refresh); };
  }, [loadVerseSettings, user?.id]);

  useEffect(() => {
    if (!verseSettingsOpen || !user?.id) return;
    void loadVerseSettings();
  }, [loadVerseSettings, user?.id, verseSettingsOpen]);

  // PHASE 10B-A2 Task 6 — instance-aware default/pin/favourite setters.
  // Callers that have a numeric `verseId` should pass it so two self-verses
  // sharing a template do not collide on the user's preference flags.
  const setDefaultVerse = useCallback(async (verseType, verseId = null) => {
    const key = normalizeVerseKey(verseType);
    // Release 2.2.18 (owner item 10): no Verse type is "None", which clears the default (utils/defaultVerse.js).
    // The select shows the server's answer, so a refusal leaves it where it was.
    if (!key && verseType !== null) return;
    const idNum = Number(verseId);
    const safeVerseId = Number.isFinite(idNum) && idNum > 0 ? idNum : null;
    setUpdatingVerseSetting(`default:${key || "none"}`);
    try {
      await sendDefaultVerse(axios, Boolean(key), { verseType: key, verseId: safeVerseId });
      toast.success(key ? `${titleCaseVerse(key)} set as default` : "No default verse");
      await loadVerseSettings({ silent: true, force: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || (key ? "Failed to set default verse." : "Couldn't clear the default verse."));
    } finally {
      setUpdatingVerseSetting("");
    }
  }, [loadVerseSettings]);

  const togglePinnedVerse = useCallback(async (verseType, pinned, verseId = null) => {
    const key = normalizeVerseKey(verseType);
    if (!key) return;
    const idNum = Number(verseId);
    const safeVerseId = Number.isFinite(idNum) && idNum > 0 ? idNum : null;
    setUpdatingVerseSetting(`pin:${key}`);
    try {
      await axios.post("/rora/main/verses/subaccounts/pin", {
        verseType: key,
        pinned: !pinned,
        ...(safeVerseId ? { verseId: safeVerseId } : {}),
      });
      toast.success(!pinned ? "Verse pinned" : "Verse unpinned");
      await loadVerseSettings({ silent: true, force: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to update pinned verses.");
    } finally {
      setUpdatingVerseSetting("");
    }
  }, [loadVerseSettings]);

  const versePriorityContext = useMemo(() => {
    const joinedRows = Array.isArray(verseSettingsState.joined) ? verseSettingsState.joined : [];
    const byVerse = {};
    const byVerseId = {};
    for (const row of joinedRows) {
      const key = normalizeVerseKey(row?.verseType);
      if (!key) continue;
      // Keep the first template row for legacy callers, but never let sibling
      // self-verses overwrite one another: their authority is the numeric id.
      if (!byVerse[key]) byVerse[key] = row;
      if (row?.verseId) byVerseId[String(row.verseId)] = row;
    }

    const defaultRow = joinedRows.find((row) => row?.isDefault === true) || null;
    const defaultVerse = normalizeVerseKey(
      verseSettingsState.context?.defaultVerse
      || defaultRow?.verseType
    );
    const contextDefaultId = Number(verseSettingsState.context?.defaultVerseId);
    const defaultVerseId = Number.isFinite(contextDefaultId) && contextDefaultId > 0
      ? contextDefaultId
      : (Number(defaultRow?.verseId) || null);
    const pinnedVerses = (Array.isArray(verseSettingsState.context?.pinned)
      ? verseSettingsState.context.pinned
      : [])
      .map((value) => normalizeVerseKey(value))
      .filter(Boolean);
    const pinnedVerseIds = Array.from(new Set(
      (Array.isArray(verseSettingsState.context?.pinnedIds)
        ? verseSettingsState.context.pinnedIds
        : joinedRows.filter((row) => row?.isPinned).map((row) => row?.verseId))
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value) && value > 0)
    ));
    const favouriteVerses = (Array.isArray(verseSettingsState.context?.favourites)
      ? verseSettingsState.context.favourites
      : joinedRows.filter((row) => row.isFavourite).map((row) => row.verseType))
      .map((value) => normalizeVerseKey(value))
      .filter(Boolean);
    const favouriteVerseIds = Array.from(new Set(
      (Array.isArray(verseSettingsState.context?.favouriteIds)
        ? verseSettingsState.context.favouriteIds
        : joinedRows.filter((row) => row?.isFavourite).map((row) => row?.verseId))
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value) && value > 0)
    ));

    return {
      defaultVerse,
      defaultVerseId,
      hasDefault: !!defaultVerse || !!defaultVerseId,
      pinnedVerses,
      pinnedVerseIds,
      favouriteVerses,
      favouriteVerseIds,
      favouriteOrder: Array.isArray(verseSettingsState.context?.favouriteOrder)
        ? verseSettingsState.context.favouriteOrder
        : [],
      joinedVerses: joinedRows,
      byVerse,
      byVerseId,
    };
  }, [verseSettingsState.context, verseSettingsState.joined]);

  const pinnedWorkbenchRows = useMemo(() => {
    const rows = versePriorityContext.joinedVerses.filter((row) => row?.isPinned === true);

    if (!versePriorityContext.hasDefault || rows.length < 2) return rows;

    const defaultIndex = rows.findIndex((row) => row?.isDefault === true);
    if (defaultIndex <= 0) return rows;
    return [rows[defaultIndex], ...rows.filter((_, index) => index !== defaultIndex)];
  }, [versePriorityContext.hasDefault, versePriorityContext.joinedVerses]);

  const refreshVersePriorityContext = useCallback(async () => {
    await loadVerseSettings({ silent: true, force: true });
  }, [loadVerseSettings]);

  const showPinnedWorkbench = PIN_WORKBENCH_SECTIONS.has(activeSection) && !isGuestProfileShareRoute;
  const showQuickAccess = showPinnedWorkbench && !isVerseBrowseChrome;
  const showCompactQuickAccess = showQuickAccess && activeSection === "verses";
  const useTabletQuickAccess = isTabletChromeLayout && showQuickAccess;
  const showVerseSearchDropdown = !isPhone && searchOpen && shellMeta.searchMode === "verses" && topChromeTrimmedSearch.length > 0;
  const showUserSearchDropdown = !isPhone
    && isDesktopChromeLayout
    && !isGuestProfileShareRoute
    && searchOpen
    && shellMeta.searchMode !== "verses"
    && topChromeTrimmedSearch.length > 0;
  const showUserSearchOverlay = !isPhone
    && !isDesktopChromeLayout
    && !isGuestProfileShareRoute
    && searchOpen
    && shellMeta.searchMode !== "verses";

  const shellBackgroundSource = activeSection === "profile"
    ? profileShellBackground
    : activeSection === "verses"
      ? verseShellBackground
      : null;
  // List 02 follow-up: the profile (and Verse) background goes through the
  // media loader, so the phones keep it across launches (their persistent
  // media cache); on the web the loader hands back the URL itself. While a new
  // picture loads, what shows stays (the layers still cross-fade); a picture
  // the loader cannot get falls back to the URL, as before.
  const shellBackgroundMedia = useProtectedMedia(shellBackgroundSource || "", { kind: "image" });
  const shownShellBackgroundRef = useRef(null);
  const shellBackground = !shellBackgroundSource ? null
    : shellBackgroundMedia.state === "ready" && shellBackgroundMedia.url ? shellBackgroundMedia.url
      : shellBackgroundMedia.state === "error" || shellBackgroundMedia.state === "unsupported" ? shellBackgroundSource
        : shownShellBackgroundRef.current;
  shownShellBackgroundRef.current = shellBackground;
  const shellBackgroundVisible = !!(shellBackgroundLayers.base || shellBackgroundLayers.incoming);
  // `contain` exists so a desktop wallpaper is never cropped. On a handheld it
  // is almost always wrong: a landscape picture inside a portrait viewport
  // becomes a band across the middle with dead space above and below, which is
  // what a Verse background looked like on every phone and on any tablet whose
  // background happened to be larger than the screen. Profile already forced
  // `cover` here for the same reason; every section and both handheld shapes
  // now do.
  const shellBackgroundSizeModeResolved = (isPhone || isTabletChromeLayout)
    ? "cover"
    : shellBackgroundSizeMode;
  const viewingOtherProfile = activeSection === "profile"
    && !isGuestProfileShareRoute
    && (
      (
        Number.isFinite(Number(profileTargetUserId))
        && Number(profileTargetUserId) !== Number(user?.id)
      ) || (
        !!routeProfileUsername
        && routeProfileUsername.toLowerCase() !== String(user?.username || "").replace(/^@/, "").trim().toLowerCase()
      )
    );
  // Release 2.2.19k (owner, 19 Nov: J2/J3): on your own profile the phone title opens the account switcher.
  const accountSwitchTitle = isPhone && activeSection === "profile" && !viewingOtherProfile
    && !isGuestProfileShareRoute && !!user?.id;
  useEffect(() => {
    if (!accountSwitchTitle) setAccountSheetOpen(false);
  }, [accountSwitchTitle]);

  // Someone else's profile is a full-screen page with a way back, so on a
  // phone a swipe right takes it (Settings, an open DM and a Verse preview
  // register their own).
  const swipeBackProfilePage = useCallback(() => (
    document.querySelector(".main-shell-stage > .main-profile-section")
  ), []);
  // Back from a profile goes to what opened it. With nothing captured (a
  // profile opened from a profile) it is the history entry before, and this
  // same page then shows that profile (returnFromProfile).
  const profileBackStays = useCallback(() => (
    !profileReturn?.path && window.history.length > 1
  ), [profileReturn]);
  // The top bar's back button slides the profile away as a finished swipe does.
  const goBackFromProfile = useSwipeBack({ enabled: isPhone && viewingOtherProfile, element: swipeBackProfilePage, onBack: returnFromProfile, stays: profileBackStays });
  // So does a Verse preview's (the page registers its own swipe back,
  // VersePreviewPage). The phone's top bar is the only caller.
  const goBackFromVersePreview = useCallback(() => animateSwipeBack({
    element: () => document.querySelector(".main-shell-stage > .main-verse-preview-page"),
    back: returnFromVersePreview,
  }), [returnFromVersePreview]);

  const clearShellBackgroundTransitionTimers = useCallback(() => {
    for (const timerId of shellBackgroundTransitionTimersRef.current) {
      window.clearTimeout(timerId);
    }
    shellBackgroundTransitionTimersRef.current = [];
  }, []);

  useEffect(() => {
    if (!shellBackground) {
      setShellBackgroundSizeMode("cover");
      return undefined;
    }

    let cancelled = false;
    let naturalWidth = 0;
    let naturalHeight = 0;

    const evaluateSizeMode = () => {
      if (cancelled || naturalWidth <= 0 || naturalHeight <= 0) return;
      // Compare against the layout viewport so the contain/cover decision (and
      // therefore the crop) matches the reference composition under root zoom.
      const { width: viewportWidth, height: viewportHeight } = readLayoutViewport();
      const largeEnough = naturalWidth >= viewportWidth && naturalHeight >= viewportHeight;
      setShellBackgroundSizeMode(largeEnough ? "contain" : "cover");
    };

    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      naturalWidth = Number(image.naturalWidth || 0);
      naturalHeight = Number(image.naturalHeight || 0);
      evaluateSizeMode();
      window.addEventListener("resize", evaluateSizeMode);
    };
    image.onerror = () => {
      if (!cancelled) setShellBackgroundSizeMode("cover");
    };
    image.src = shellBackground;

    return () => {
      cancelled = true;
      window.removeEventListener("resize", evaluateSizeMode);
    };
  }, [shellBackground]);

  useEffect(() => () => clearShellBackgroundTransitionTimers(), [clearShellBackgroundTransitionTimers]);

  useEffect(() => {
    clearShellBackgroundTransitionTimers();

    if (!shellBackground) {
      setShellBackgroundLayers({ base: "", incoming: "", incomingVisible: false });
      return;
    }

    setShellBackgroundLayers((prev) => {
      const activeBackground = prev.incoming || prev.base;
      if (!activeBackground) {
        return { base: shellBackground, incoming: "", incomingVisible: false };
      }
      if (activeBackground === shellBackground) {
        return { base: shellBackground, incoming: "", incomingVisible: false };
      }
      return {
        base: prev.base || activeBackground,
        incoming: shellBackground,
        incomingVisible: false,
      };
    });

    const delayTimerId = window.setTimeout(() => {
      setShellBackgroundLayers((prev) => (
        prev.incoming === shellBackground
          ? { ...prev, incomingVisible: true }
          : prev
      ));
    }, 130);

    const settleTimerId = window.setTimeout(() => {
      setShellBackgroundLayers((prev) => (
        prev.incoming === shellBackground
          ? { base: shellBackground, incoming: "", incomingVisible: false }
          : prev
      ));
    }, 740);

    shellBackgroundTransitionTimersRef.current.push(delayTimerId, settleTimerId);

    return () => clearShellBackgroundTransitionTimers();
  }, [clearShellBackgroundTransitionTimers, shellBackground]);

  const renderVerseSearchResult = (row, index, { mobile = false, keyPrefix = "verse" } = {}) => {
    const templateKey = String(
      row?.templateKey
      || row?.template_key
      || row?.verseType
      || row?.verseKey
      || ""
    ).trim().toLowerCase();
    const verseRouteKey = String(row?.slug || templateKey).trim();
    const verseKey = templateKey || verseRouteKey.toLowerCase();
    const recipeKey = String(row?.recipeKey || row?.recipe_key || "").trim().toLowerCase();
    const meta = getVerseMeta(verseKey, verseSearchMetadata);
    const recipeFontClass = recipeKey ? `verse-font-${recipeKey.replace(/_/g, "-")}` : "";
    const metadataFontClass = String(row?.fontClass || meta?.fontClass || "").trim();
    const nativeFontClass = metadataFontClass && metadataFontClass !== "verse-font-default"
      ? metadataFontClass
      : (recipeFontClass || metadataFontClass || "verse-font-default");
    const isAesthetic = ["aesthetic", "aesthetics", "aesthetic_club"].includes(verseKey);
    const titleClassName = `${nativeFontClass}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
    const comingSoon = !row?.catalogGeneration && isComingSoonVerse(verseKey);
    const resultClassName = mobile ? "main-mobile-search-verse-card" : "main-search-verse-card";
    const primaryClassName = mobile ? "main-mobile-search-verse-card-primary" : "main-search-verse-card-primary";
    const previewClassName = mobile ? "main-mobile-search-verse-preview" : "main-search-verse-preview";
    const closeResults = mobile ? closeMobileSearchSheet : clearSearchUi;
    const title = row?.title || row?.verseType || "Verse";

    const enterResult = () => {
      rememberRecentSearch(topChromeTrimmedSearch, "verses");
      if (verseKey && verseRouteKey) {
        void emitVerseClick({
          verseKey,
          surface: mobile ? "mobile_search" : "search",
          context: {
            verseId: row?.verseId ?? row?.verse_id,
            slug: row?.slug,
            templateKey: row?.templateKey ?? row?.template_key,
            isPredefined: row?.isPredefined ?? row?.is_predefined,
            source: mobile ? "mobile_search" : "search",
            query: topChromeTrimmedSearch,
            rank: index + 1,
            ui: mobile ? "sheet" : "card",
          },
        });
        openVerseFromMain(verseKey, { verseRow: row });
      }
      closeResults();
    };

    const previewResult = () => {
      rememberRecentSearch(topChromeTrimmedSearch, "verses");
      if (verseRouteKey) openVersePreviewFromMain(verseRouteKey);
      closeResults();
    };

    return (
      // Its picture goes through the media loader (list 03 A4, SearchVerseTile).
      <SearchVerseTile
        key={`${keyPrefix}-${row?.verseId || row?.verse_id || row?.slug || verseKey || index}`}
        className={resultClassName}
        previewUrl={row?.previewUrl || ""}
      >
        <button
          type="button"
          className={primaryClassName}
          onClick={enterResult}
          aria-label={`Open ${title}`}
        >
          <span className={mobile ? "main-mobile-search-verse-card-copy" : "main-search-verse-card-copy"}>
            <strong className={titleClassName}>{title}</strong>
            {row?.catalogGeneration ? <small>{row.slug} · #{row.verseId}</small> : null}
            {comingSoon ? <small>Coming soon</small> : null}
            {!comingSoon && row?.tagline ? <small>{row.tagline}</small> : null}
          </span>
        </button>
        <button
          type="button"
          className={previewClassName}
          onClick={previewResult}
          aria-label={`Preview ${title}`}
        >
          Preview
        </button>
      </SearchVerseTile>
    );
  };

  return (
    <div
      ref={shellRootRef}
      className={`main-shell-root${(shellBackground || shellBackgroundVisible) ? " has-shell-background" : ""}${isPhone ? " is-phone" : ""}${mobileOverlayActive ? " has-mobile-overlay" : ""}`}
      data-main-phone={isPhone ? "true" : "false"}
      data-mobile-keyboard={keyboardOpen ? "open" : "closed"}
      style={(shellBackground || shellBackgroundVisible) ? {
        "--main-shell-bg-size": shellBackgroundSizeModeResolved,
      } : undefined}
    >
      {shellBackgroundVisible ? (
        <div className="main-shell-bg-stack" aria-hidden="true">
          {shellBackgroundLayers.base ? (
            <span
              className="main-shell-bg-layer is-base"
              style={{ backgroundImage: `url("${shellBackgroundLayers.base}")` }}
            />
          ) : null}
          {shellBackgroundLayers.incoming ? (
            <span
              className={`main-shell-bg-layer is-incoming${shellBackgroundLayers.incomingVisible ? " is-visible" : ""}`}
              style={{ backgroundImage: `url("${shellBackgroundLayers.incoming}")` }}
            />
          ) : null}
        </div>
      ) : null}
      <MainSupportProvider activeSection={activeSection} versePreview={isVersePreviewChrome}>
      <header
        className={`main-top-chrome${isVerseBrowseChrome ? " is-verse-browse" : ""}${isVerseBrowseChrome && isDesktopChromeLayout ? " is-desktop-verse-browse" : ""}`}
        data-section={activeSection}
      >
        <div className={`main-top-left${isVerseBrowseChrome ? " is-verse-browse" : ""}`}>
          <p className="main-brand-title">Rora.{shellMeta.titleSuffix}</p>
          <div
            className={`main-top-search-wrap${useTabletQuickAccess && quickAccessDropdownOpen ? " is-tablet-compressed" : ""}${isVerseBrowseChrome ? " is-verse-browse" : ""}`}
            ref={searchSurfaceRef}
          >
            <TopChromeSearch
              searchQuery={topChromeSearchValue}
              setSearchQuery={topChromeSetSearchValue}
              onSubmit={() => {
                rememberRecentSearch(topChromeTrimmedSearch);
                if (!isVerseBrowseChrome) void runSearch();
              }}
              onFocus={() => setSearchHistoryOpen(true)}
              onDismiss={clearSearchUi}
              placeholder={topChromePlaceholder}
            />
            {!isPhone && !isGuestProfileShareRoute && searchHistoryOpen && !topChromeTrimmedSearch ? (
              <div className="main-user-search-dropdown main-recent-search-dropdown">
                {recentSearchList}
              </div>
            ) : null}
            {showVerseSearchDropdown ? (
              <div className="main-verse-search-dropdown" role="listbox" aria-label="Verse search results">
                {searching ? <p className="main-muted-copy">Searching...</p> : null}
                {searchResults.verses.length > 0 ? (
                  <div className="main-search-verse-list">
                    {searchResults.verses.map((row, index) => (
                      renderVerseSearchResult(row, index, { keyPrefix: "verse-inline" })
                    ))}
                  </div>
                ) : !searching ? (
                  <p className="main-muted-copy">No matches.</p>
                ) : null}
              </div>
            ) : null}
            {showUserSearchDropdown ? (
              <div className="main-user-search-dropdown" aria-label="User search results" aria-live="polite">
                {searching ? <p className="main-muted-copy">Searching...</p> : null}
                {searchResults.errors.length > 0 ? (
                  <p className="main-muted-copy">{searchResults.errors[0]}</p>
                ) : null}
                {visibleUserSearchResults.length > 0 ? (
                  <div className="main-search-user-list">
                    {visibleUserSearchResults.map((row) => {
                      const uiState = getUserSearchUiState(row);
                      const username = String(row?.username || "").replace(/^@/, "") || "unknown";
                      const displayName = String(row?.name || row?.displayName || row?.username || "").trim() || "@unknown";
                      const avatar = normalizeAvatarSource(row?.pfp || row?.profilePicture || row?.avatar);
                      const canOpen = uiState.canOpenProfile && !!username;

                      if (canOpen) {
                        return (
                          <button
                            key={`user-inline-${row.id}`}
                            type="button"
                            className="main-search-user-row is-clickable"
                            onClick={() => {
                              rememberRecentSearch(topChromeTrimmedSearch, "users");
                              openProfileByUsername(username);
                              clearSearchUi();
                            }}
                          >
                            <div className="main-search-user-main">
                              {avatar ? (
                                <img src={avatar} alt="" />
                              ) : (
                                <span className="main-search-user-avatar-fallback">
                                  {String(username).charAt(0).toUpperCase()}
                                </span>
                              )}
                              <span className="main-search-user-copy">
                                <strong>@{username}</strong>
                                <small>{displayName}</small>
                              </span>
                            </div>
                          </button>
                        );
                      }

                      // A private account opens too: its profile is the limited
                      // view (picture, name, counts, friend request) the server
                      // already serves to anyone with the link.
                      return (
                        <div key={`user-inline-${row.id}`} className="main-search-user-row is-private">
                          <button
                            type="button"
                            className="main-search-user-main main-search-user-open"
                            onClick={() => {
                              rememberRecentSearch(topChromeTrimmedSearch, "users");
                              openProfileByUsername(username);
                              clearSearchUi();
                            }}
                          >
                            {avatar ? (
                              <img src={avatar} alt="" />
                            ) : (
                              <span className="main-search-user-avatar-fallback">
                                {String(username).charAt(0).toUpperCase()}
                              </span>
                            )}
                            <span className="main-search-user-copy">
                              <strong>@{username}</strong>
                              <small>{displayName}</small>
                            </span>
                          </button>
                          <button
                            type="button"
                            className="main-search-user-action-btn"
                            onClick={() => void sendSearchFriendRequest(row)}
                            disabled={uiState.requestButtonDisabled}
                          >
                            {uiState.requestButtonLabel}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                {!searching && visibleUserSearchResults.length === 0 && searchResults.errors.length === 0 ? (
                  <p className="main-muted-copy">No matching users.</p>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className={`main-top-primary-actions${isVerseBrowseChrome ? " is-hidden" : ""}`} aria-label="Primary top actions">
            <button
              ref={mailButtonRef}
              type="button"
              className={`main-mail-btn${inboxUnreadCount > 0 ? " has-unread" : ""}`}
              onClick={() => {
                if (isGuestProfileShareRoute) {
                  navigate(guestProfileLoginHref);
                  return;
                }
                setInboxOpen((prev) => !prev);
              }}
              aria-label={inboxUnreadCount > 0 ? `Open inbox, ${inboxUnreadCount} unread` : "Open inbox"}
              aria-expanded={isGuestProfileShareRoute ? false : inboxOpen}
              aria-controls={isGuestProfileShareRoute ? undefined : "main-inbox-overlay"}
            >
              <Mail size={18} />
              <span>{inboxUnreadCount > 99 ? "99+" : inboxUnreadCount}</span>
            </button>
          </div>
        </div>

        <div className={`main-top-right${isVerseBrowseChrome ? " is-verse-browse" : ""}${isVersePreviewChrome ? " is-preview-route" : ""}`}>
          {isGuestProfileShareRoute ? (
            <div className="main-share-profile-auth-cluster">
              <button
                type="button"
                className="main-circle-btn main-top-main-settings-btn"
                onClick={() => navigate(guestProfileLoginHref)}
                aria-label="Main settings"
                title="Main settings"
              >
                <Settings size={18} />
              </button>
              <div className="main-share-profile-auth-island">
                <button
                  type="button"
                  className="main-share-profile-island-link is-primary"
                  onClick={() => navigate(guestProfileRegisterHref)}
                >
                  <span>Sign Up</span>
                </button>
                <button
                  type="button"
                  className="main-share-profile-island-link"
                  onClick={() => navigate(guestProfileLoginHref)}
                >
                  <span>Log In</span>
                </button>
              </div>
            </div>
          ) : null}
          {viewingOtherProfile ? (
            <button
              type="button"
              className="main-circle-btn main-top-profile-back-btn"
              aria-label="Back from profile"
              title="Back"
              onClick={() => returnFromProfile()}
            >
              <ArrowLeft size={18} />
            </button>
          ) : null}
          {!isGuestProfileShareRoute && activeSection === "verses" && !isVersePreviewChrome ? (
            verseBrowseMode ? (
              <button
                type="button"
                className="main-top-browse-toggle main-top-browse-exit-btn"
                onClick={toggleVerseBrowseMode}
                aria-label="Exit Verse Library"
                title="Exit Verse Library"
              >
                <LibraryBig size={14} />
                <span>{isDesktopChromeLayout ? "Exit Verse Library" : "Exit"}</span>
              </button>
            ) : (
              <button
                type="button"
                className="main-top-browse-toggle"
                data-tutorial-anchor="verse-hub-library"
                onClick={toggleVerseBrowseMode}
                aria-label="Browse Library"
                title="Browse Library"
              >
                <LibraryBig size={15} />
                <span>Browse Library</span>
              </button>
            )
          ) : null}
          {/* No Create button for the Main composer: Main has no tweets or
              posts (owner, 2026-10-05); Verses are what members post. */}
          {isVersePreviewChrome ? null : showQuickAccess ? (
            useTabletQuickAccess ? (
              <div
                ref={quickAccessRef}
                className={`main-top-quick-access-tablet${quickAccessDropdownOpen ? " is-open" : ""}`}
                role="region"
                aria-label="Verse quick access"
              >
                <button
                  type="button"
                  className={`main-top-quick-access-tablet-toggle${quickAccessDropdownOpen ? " is-open" : ""}`}
                  onClick={() => setQuickAccessDropdownOpen((prev) => !prev)}
                  aria-label="Quick access"
                  aria-expanded={quickAccessDropdownOpen}
                >
                  <ChevronLeft size={18} />
                </button>
                <div className="main-top-quick-access-tablet-content">
                  <span className="main-top-quick-access-title">QA</span>
                  <div className="main-top-quick-access-tablet-viewport">
                    <div className="main-top-quick-access-tablet-track">
                      {pinnedWorkbenchRows.length > 0 ? pinnedWorkbenchRows.map((row) => {
                        const key = normalizeVerseKey(row?.verseType);
                        const comingSoon = isComingSoonVerse(key);
                        if (!key) return null;
                        return (
                          <button
                            key={`tablet-pin-workbench-${row?.verseId || key}`}
                            type="button"
                            className="main-pinned-workbench-chip main-top-quick-access-tablet-chip"
                            onClick={() => {
                              setQuickAccessDropdownOpen(false);
                              setVerseSettingsOpen(false);
                              openVerseFromMain(key, { verseRow: row });
                            }}
                          >
                            <span>{row.title || titleCaseVerse(key)}</span>
                            {comingSoon ? (
                              <span className="main-pinned-workbench-chip-tag">Coming soon</span>
                            ) : null}
                            {row?.isDefault === true ? (
                              <span className="main-pinned-workbench-chip-tag">Default</span>
                            ) : null}
                          </button>
                        );
                      }) : (
                        <span className="main-pinned-workbench-empty">No quick verses</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : showCompactQuickAccess ? (
              <div
                ref={quickAccessRef}
                className={`main-top-quick-access-compact${quickAccessDropdownOpen ? " is-open" : ""}`}
                role="region"
                aria-label="Verse quick access"
              >
                <button
                  type="button"
                  className={`main-circle-btn main-top-quick-access-toggle${quickAccessDropdownOpen ? " is-open" : ""}`}
                  onClick={() => setQuickAccessDropdownOpen((prev) => !prev)}
                  aria-label="Quick access"
                  aria-expanded={quickAccessDropdownOpen}
                  aria-controls="main-top-quick-access-dropdown"
                >
                  <Pin size={18} />
                </button>
                <div
                  id="main-top-quick-access-dropdown"
                  className={`main-top-quick-access-dropdown${quickAccessDropdownOpen ? " is-open" : ""}`}
                >
                  <p>Quick Access</p>
                  <div className="main-top-quick-access-dropdown-list">
                    {pinnedWorkbenchRows.length > 0 ? pinnedWorkbenchRows.map((row) => {
                      const key = normalizeVerseKey(row?.verseType);
                      const comingSoon = isComingSoonVerse(key);
                      if (!key) return null;
                      return (
                        <button
                          key={`pin-dropdown-${row?.verseId || key}`}
                          type="button"
                          className="main-top-quick-access-dropdown-row"
                          onClick={() => {
                            setQuickAccessDropdownOpen(false);
                            setVerseSettingsOpen(false);
                            openVerseFromMain(key, { verseRow: row });
                          }}
                        >
                          <span>{row.title || titleCaseVerse(key)}</span>
                          {comingSoon ? (
                            <span className="main-pinned-workbench-chip-tag">Coming soon</span>
                          ) : null}
                          {row?.isDefault === true ? (
                            <span className="main-pinned-workbench-chip-tag">Default</span>
                          ) : null}
                        </button>
                      );
                    }) : (
                      <span className="main-pinned-workbench-empty">No quick verses</span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
            <div className="main-top-quick-access" role="region" aria-label="Verse quick access">
              <span className="main-top-quick-access-trigger" aria-hidden>
                <ChevronLeft size={22} />
              </span>
              <div className="main-top-quick-access-content">
                <span className="main-top-quick-access-title">Quick Access</span>
                <div className="main-top-quick-access-chips">
                  {pinnedWorkbenchRows.length > 0 ? pinnedWorkbenchRows.map((row) => {
                    const key = normalizeVerseKey(row?.verseType);
                    const comingSoon = isComingSoonVerse(key);
                    if (!key) return null;
                    return (
                      <button
                        key={`pin-workbench-${row?.verseId || key}`}
                        type="button"
                        className="main-pinned-workbench-chip"
                        onClick={() => {
                          setVerseSettingsOpen(false);
                          openVerseFromMain(key, { verseRow: row });
                        }}
                      >
                        <span>{row.title || titleCaseVerse(key)}</span>
                        {comingSoon ? (
                          <span className="main-pinned-workbench-chip-tag">Coming soon</span>
                        ) : null}
                        {row?.isDefault === true ? (
                          <span className="main-pinned-workbench-chip-tag">Default</span>
                        ) : null}
                      </button>
                    );
                  }) : (
                    <span className="main-pinned-workbench-empty">No quick verses</span>
                  )}
                </div>
              </div>
            </div>
            )
          ) : null}
          {!isGuestProfileShareRoute && !isVersePreviewChrome ? (
            <>
              <button
                type="button"
                className="main-circle-btn main-top-verse-settings-btn"
                onClick={() => setVerseSettingsOpen((v) => !v)}
                aria-label="Verse settings"
              >
                <Settings2 size={18} />
              </button>
              <button
                type="button"
                className="main-circle-btn main-top-main-settings-btn"
                onClick={() => navigate("/settings")}
                aria-label="Main settings"
              >
                <Settings size={18} />
              </button>
            </>
          ) : null}
          {isVersePreviewChrome ? (
            isDesktopChromeLayout ? (
              <button
                type="button"
                className="main-top-browse-toggle main-top-preview-exit-btn"
                onClick={returnFromVersePreview}
                aria-label="Exit Preview"
                title="Exit Preview"
              >
                <ArrowLeft size={16} />
                <span>Exit Preview</span>
              </button>
            ) : (
              <button
                type="button"
                className="main-circle-btn main-top-preview-back-circle"
                onClick={returnFromVersePreview}
                aria-label={previewBackLabel}
                title={previewBackLabel}
              >
                <ArrowLeft size={18} />
              </button>
            )
          ) : null}
        </div>
      </header>

      {isPhone ? (
        <header className="main-mobile-topbar" data-section={activeSection} data-verse-browse={isVerseBrowseChrome ? "true" : "false"}>
          <div className="main-mobile-topbar-row">
            <div className="main-mobile-title-cluster">
              {viewingOtherProfile ? (
                <button
                  type="button"
                  className="main-mobile-icon-btn main-mobile-back-btn"
                  aria-label="Back from profile"
                  onClick={goBackFromProfile}
                >
                  <ArrowLeft size={18} />
                </button>
              ) : isVersePreviewChrome ? (
                <button
                  type="button"
                  className="main-mobile-icon-btn main-mobile-back-btn"
                  aria-label={previewBackLabel}
                  onClick={goBackFromVersePreview}
                >
                  <ArrowLeft size={18} />
                </button>
              ) : null}
              {/* --main-mobile-title-ems approximates the title's width in
                  Pacifico (~0.52em a character) so a long one scales to fit. */}
              <div className="main-mobile-title-copy" style={{ "--main-mobile-title-ems": (mobileTitleText.length * 0.54 + (accountSwitchTitle ? ACCOUNT_SWITCH_TITLE_EMS : 0)).toFixed(2) }}>
                <p>
                  {accountSwitchTitle ? (
                    <AccountSwitchTitle text={mobileTitleText} expanded={accountSheetOpen} onOpen={() => setAccountSheetOpen(true)} />
                  ) : mobileTitleText}
                </p>
                <span>{topChromePlaceholder}</span>
              </div>
            </div>
            <div className="main-mobile-topbar-actions">
              <button
                ref={mobileSearchButtonRef}
                type="button"
                className="main-mobile-icon-btn"
                aria-label={`Open ${topChromePlaceholder}`}
                aria-expanded={mobileSearchSheetOpen}
                onClick={openMobileSearchSheet}
              >
                <Search size={18} />
              </button>
              {/* Section-owned actions render here (the Verse Library filter). */}
              <span id="main-mobile-topbar-slot" className="main-mobile-topbar-slot" />
              <button
                ref={mobileMailButtonRef}
                type="button"
                className={`main-mobile-icon-btn main-mobile-inbox-btn${inboxUnreadCount > 0 ? " has-unread" : ""}`}
                aria-label={inboxUnreadCount > 0 ? `Open inbox, ${inboxUnreadCount} unread` : "Open inbox"}
                aria-expanded={isGuestProfileShareRoute ? false : inboxOpen}
                aria-controls={isGuestProfileShareRoute ? undefined : "main-inbox-overlay"}
                onClick={() => {
                  if (isGuestProfileShareRoute) {
                    navigate(guestProfileLoginHref);
                    return;
                  }
                  setMobileSearchSheetOpen(false);
                  setInboxOpen((prev) => !prev);
                }}
              >
                <Mail size={18} />
                {inboxUnreadCount > 0 ? (
                  <span>{inboxUnreadCount > 99 ? "99+" : inboxUnreadCount}</span>
                ) : null}
              </button>
              <button
                type="button"
                className="main-mobile-icon-btn main-mobile-overflow-btn"
                aria-label="Open menu"
                aria-haspopup="true"
                aria-expanded={mobileTopbarMenuOpen}
                onClick={() => {
                  if (isGuestProfileShareRoute) {
                    navigate(guestProfileLoginHref);
                    return;
                  }
                  setMobileSearchSheetOpen(false);
                  setInboxOpen(false);
                  setMobileTopbarMenuOpen(true);
                }}
              >
                <EllipsisVertical size={18} />
              </button>
            </div>
          </div>
        </header>
      ) : null}

      {isPhone ? (
        <PhoneShellMenuSheet
          open={mobileTopbarMenuOpen}
          onClose={() => setMobileTopbarMenuOpen(false)}
          onOpenSettings={() => navigate("/settings")}
          // Release 2.2.19 (owner item 19): straight to the page, as Settings does. The quick panel's pins and
          // default Verse are desktop shortcuts (a phone sets its default in Overview).
          onOpenVerseSettings={() => navigate("/verse-settings")}
        />
      ) : null}

      {isPhone && user?.id ? (
        <AccountSwitchSheet
          open={accountSheetOpen && accountSwitchTitle}
          onClose={() => setAccountSheetOpen(false)}
          // List 04 item 1: the current account's row shows this inbox's unread total (the count already held here).
          ownInboxUnread={inboxUnreadCount}
        />
      ) : null}

      {showUserSearchOverlay ? (
        <div
          className="main-search-overlay"
          onMouseDown={(event) => {
            if (event.target !== event.currentTarget) return;
            clearSearchUi();
          }}
        >
          <div ref={userSearchCardRef} className="main-search-card" onMouseDown={(event) => event.stopPropagation()}>
            <div className="main-search-card-head">
              <p>Search Results</p>
              <button
                type="button"
                className="main-search-close-btn"
                onClick={clearSearchUi}
                aria-label="Close search results"
                title="Close search results"
              >
                <X size={15} />
              </button>
            </div>
            {searching ? <p className="main-muted-copy">Searching...</p> : null}

            {visibleUserSearchResults.length > 0 ? (
              <>
                <p className="main-search-group-title">Users</p>
                <div className="main-search-user-list">
                  {visibleUserSearchResults.map((row) => {
                    const uiState = getUserSearchUiState(row);
                    const username = String(row?.username || "").replace(/^@/, "") || "unknown";
                    const displayName = String(row?.name || row?.displayName || row?.username || "").trim() || "@unknown";
                    const avatar = normalizeAvatarSource(row?.pfp || row?.profilePicture || row?.avatar);
                    const canOpen = uiState.canOpenProfile && !!username;

                    if (canOpen) {
                      return (
                        <button
                          key={`user-${row.id}`}
                          type="button"
                          className="main-search-user-row is-clickable"
                          onClick={() => {
                            rememberRecentSearch(topChromeTrimmedSearch, "users");
                            openProfileByUsername(username);
                            clearSearchUi();
                          }}
                        >
                          <div className="main-search-user-main">
                            {avatar ? (
                              <img src={avatar} alt={username} />
                            ) : (
                              <span className="main-search-user-avatar-fallback">
                                {String(username).charAt(0).toUpperCase()}
                              </span>
                            )}
                            <span className="main-search-user-copy">
                              <strong>@{username}</strong>
                              <small>{displayName}</small>
                            </span>
                          </div>
                        </button>
                      );
                    }

                    // Private accounts open to their limited profile (see above).
                    return (
                      <div key={`user-${row.id}`} className="main-search-user-row is-private">
                        <button
                          type="button"
                          className="main-search-user-main main-search-user-open"
                          onClick={() => {
                            rememberRecentSearch(topChromeTrimmedSearch, "users");
                            openProfileByUsername(username);
                            clearSearchUi();
                          }}
                        >
                          {avatar ? (
                            <img src={avatar} alt={username} />
                          ) : (
                            <span className="main-search-user-avatar-fallback">
                              {String(username).charAt(0).toUpperCase()}
                            </span>
                          )}
                          <span className="main-search-user-copy">
                            <strong>@{username}</strong>
                            <small>{displayName}</small>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="main-search-user-action-btn"
                          onClick={() => {
                            void sendSearchFriendRequest(row);
                          }}
                          disabled={uiState.requestButtonDisabled}
                        >
                          {uiState.requestButtonLabel}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : null}

            {searchResults.verses.length > 0 ? (
              <>
                <p className="main-search-group-title">Verses</p>
                <div className="main-search-verse-list">
                  {searchResults.verses.map((row, index) => (
                    renderVerseSearchResult(row, index)
                  ))}
                </div>
              </>
            ) : null}

            {!searching && visibleUserSearchResults.length === 0 && searchResults.verses.length === 0 ? (
              <p className="main-muted-copy">No results found.</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {isPhone ? (
        <MobileOverlayStack active={mobileOverlayActive}>
          <MobileBottomSheet
            open={mobileSearchSheetOpen}
            className={`main-mobile-search-sheet is-${shellMeta.searchMode}-search${topChromeTrimmedSearch ? " has-query" : ""}${mobileSearchOptionCount > 0 ? ` has-${mobileSearchOptionCount}-options` : ""}${!topChromeTrimmedSearch && visibleRecentSearches.length > 0 ? " has-history" : ""}`}
            title={shellMeta.titleSuffix}
            kicker="Search"
            onClose={closeMobileSearchSheet}
            returnFocus={() => mobileSearchTriggerRef.current?.isConnected ? mobileSearchTriggerRef.current : mobileSearchButtonRef.current}
            labelledBy="main-mobile-search-title"
            placement="top"
            exitDuration={340}
          >
            <form
              className="main-mobile-search-form"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                rememberRecentSearch(topChromeTrimmedSearch, shellMeta.searchMode);
                void runSearch({
                  modeOverride: shellMeta.searchMode,
                  queryOverride: topChromeTrimmedSearch,
                });
              }}
            >
              <Search size={18} />
              <input
                ref={mobileSearchInputRef}
                value={topChromeSearchValue}
                onChange={(event) => topChromeSetSearchValue(event.target.value)}
                placeholder={topChromePlaceholder}
                aria-label={topChromePlaceholder}
              />
              {topChromeTrimmedSearch ? (
                <button
                  type="button"
                  className="main-mobile-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    topChromeSetSearchValue("");
                    setSearchOpen(false);
                    setSearchResults({ users: [], verses: [], errors: [] });
                  }}
                >
                  <X size={15} />
                </button>
              ) : null}
            </form>

            <div className="main-mobile-search-results" aria-live="polite">
              {searching ? <p className="main-mobile-muted">Searching...</p> : null}

              {searchResults.errors.length > 0 ? (
                <div className="main-mobile-search-errors">
                  {searchResults.errors.map((error) => (
                    <p key={error}>{error}</p>
                  ))}
                </div>
              ) : null}

              {visibleUserSearchResults.length > 0 ? (
                <div className="main-mobile-search-group">
                  {visibleUserSearchResults.map((row) => {
                    const uiState = getUserSearchUiState(row);
                    const username = String(row?.username || "").replace(/^@/, "") || "unknown";
                    const displayName = String(row?.name || row?.displayName || row?.username || "").trim() || "@unknown";
                    const avatar = normalizeAvatarSource(row?.pfp || row?.profilePicture || row?.avatar);
                    const canOpen = uiState.canOpenProfile && !!username;

                    if (canOpen) {
                      return (
                        <button
                          key={`mobile-user-${row.id}`}
                          type="button"
                          className="main-mobile-search-user-row"
                          onClick={() => {
                            rememberRecentSearch(topChromeTrimmedSearch, "users");
                            openProfileByUsername(username);
                            closeMobileSearchSheet();
                          }}
                        >
                          {avatar ? (
                            <ProtectedImage src={avatar} alt="" />
                          ) : (
                            <span className="main-mobile-search-avatar-fallback">
                              {String(username).charAt(0).toUpperCase()}
                            </span>
                          )}
                          <span>
                            <strong>@{username}</strong>
                            <small>{displayName}</small>
                          </span>
                        </button>
                      );
                    }

                    // Private accounts open to their limited profile (see above).
                    return (
                      <div key={`mobile-user-${row.id}`} className="main-mobile-search-user-row is-private">
                        <button
                          type="button"
                          className="main-mobile-search-user-open"
                          onClick={() => {
                            rememberRecentSearch(topChromeTrimmedSearch, "users");
                            openProfileByUsername(username);
                            closeMobileSearchSheet();
                          }}
                        >
                          {avatar ? (
                            <ProtectedImage src={avatar} alt="" />
                          ) : (
                            <span className="main-mobile-search-avatar-fallback">
                              {String(username).charAt(0).toUpperCase()}
                            </span>
                          )}
                          <span>
                            <strong>@{username}</strong>
                            <small>{displayName}</small>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="main-mobile-search-request-btn"
                          onClick={() => {
                            void sendSearchFriendRequest(row);
                          }}
                          disabled={uiState.requestButtonDisabled}
                        >
                          {uiState.requestButtonLabel}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {!topChromeTrimmedSearch && visibleRecentSearches.length > 0 ? recentSearchList : null}

              {searchResults.verses.length > 0 ? (
                <div className="main-mobile-search-group">
                  <p className="main-mobile-search-group-title">Verses</p>
                  {searchResults.verses.map((row, index) => (
                    renderVerseSearchResult(row, index, { mobile: true, keyPrefix: "mobile-verse" })
                  ))}
                </div>
              ) : null}

              {!searching && searchOpen && visibleUserSearchResults.length === 0 && searchResults.verses.length === 0 ? (
                <p className="main-mobile-muted">No results found.</p>
              ) : null}
              {!searching && !searchOpen && visibleRecentSearches.length === 0 ? (
                <p className="main-mobile-muted">
                  {shellMeta.searchMode === "users"
                    ? "Search for users in Rora Main."
                    : verseSearchCopy.metadata}
                </p>
              ) : null}
            </div>
          </MobileBottomSheet>
        </MobileOverlayStack>
      ) : null}

      {verseSettingsRendered && !isPhone ? (
        <div
          className={`main-verse-settings-overlay-backdrop${isTabletChromeLayout ? "" : " is-edge-drawer"}${verseSettingsOpen ? " is-open" : " is-closing"}`}
          onClick={() => setVerseSettingsOpen(false)}
        >
          <div
            className={isTabletChromeLayout ? "main-verse-settings-overlay-center" : "main-verse-settings-edge-anchor"}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={`main-verse-settings-drawer${isTabletChromeLayout ? " is-tablet-overlay" : ""}`}>
              <VerseSettingsPanel
                state={verseSettingsState}
                updating={updatingVerseSetting}
                compactPointer={!isDesktopChromeLayout}
                onClose={() => setVerseSettingsOpen(false)}
                onOpenFull={() => {
                  setVerseSettingsOpen(false);
                  navigate("/verse-settings");
                }}
                onOpenHub={() => {
                  setVerseSettingsOpen(false);
                  navigate("/main/verses");
                }}
                onRetry={() => { void loadVerseSettings({ force: true }); }}
                onSetDefault={(verseType, verseId) => { void setDefaultVerse(verseType, verseId); }}
                onTogglePinned={(verseType, pinned, verseId) => { void togglePinnedVerse(verseType, pinned, verseId); }}
              />
            </div>
          </div>
        </div>
      ) : null}

      <MainInboxOverlay
        key={`inbox:${user?.id}`}
        open={inboxOpen}
        anchorRef={isPhone ? mobileMailButtonRef : mailButtonRef}
        mobileMode={isPhone}
        onClose={closeInbox}
        filter={inboxFilter}
        onFilterChange={setInboxFilter}
        unreadCount={inboxUnreadCount}
        events={inboxEvents}
        loading={inboxLoading}
        loadingMore={inboxLoadingMore}
        hasMore={inboxHasMore}
        error={inboxError}
        pendingById={inboxPendingById}
        onRefresh={refreshInbox}
        onLoadMore={loadMoreInbox}
        onOpenEvent={openInboxEvent}
        onMarkRead={markInboxItemRead}
        onDismiss={dismissInboxItem}
        onDismissBatch={dismissInboxBatch}
        onAction={runInboxAction}
        onOpenActor={(event) => {
          const actorUserId = parseNumericId(event?.actor_id, event?.actor_user_id);
          const actorUsername = String(event?.actor_username || "").replace(/^@/, "").trim();
          closeInbox();
          if (actorUserId) {
            void openProfileForUser(actorUserId);
          } else if (actorUsername) {
            openProfileByUsername(actorUsername);
          }
        }}
        onMarkAllRead={markAllInboxRead}
      />

      <MainComposerOverlay
        open={composerOpen}
        mobileMode={isPhone}
        onClose={() => setComposerOpen(false)}
        onPublished={() => {
          void loadVerseSettings({ silent: true, force: true });
        }}
        onNavigateProfile={() => {
          void openOwnProfile();
        }}
      />

      <main
        className={`main-shell-stage section-${activeSection}${isPhone && sectionTransition.active ? ` is-section-transitioning is-section-${sectionTransition.direction}` : ""}`}
        data-section-transition={isPhone && sectionTransition.active ? sectionTransition.direction : undefined}
      >
        {customStageContent || (
          <MainContent
            versePriorityContext={versePriorityContext}
            refreshVersePriorityContext={refreshVersePriorityContext}
          />
        )}
      </main>
      <SharedVersePostHost />
      <VerseEngagementHost />

      <nav className={`main-bottom-dock main-mobile-dock${keyboardOpen ? " is-keyboard-open" : ""}`} data-section={activeSection}>
        <div className="main-bottom-dock-inner">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`main-dock-btn${activeSection === item.key ? " is-active" : ""}${item.key === "verses" ? " is-verse" : ""}`}
              data-tutorial-anchor={`nav-${item.key}`}
              aria-label={item.key === "messages" && messagesUnreadCount > 0 ? `${item.label}, ${messagesUnreadCount} ${messagesUnreadFresh ? "" : "last known "}unread` : item.label}
              aria-current={activeSection === item.key ? "page" : undefined}
              title={item.label}
              onClick={() => {
                if (item.key === "profile") {
                  // openOwnProfile is async and may navigate via different
                  // paths; let it run normally and rely on the CSS-only entry
                  // animation for this case.
                  void openOwnProfile();
                  return;
                }
                runSectionViewTransition(() => {
                  navigate(`/main/${item.key}`);
                });
              }}
            >
              {item.key === "verses" && item.imageSrc ? (
                <img
                  className="main-dock-star-icon"
                  src={item.imageSrc}
                  alt=""
                  aria-hidden="true"
                />
              ) : item.key === "profile" && isPhone ? (
                // Release 2.2.19k (owner, 19 Nov: J1): on a phone, the signed-in account's picture at the icon's size
                // (components/accountSwitch.css); none is the black default avatar.
                <ProtectedImage className="main-dock-pfp" src={normalizeAvatarSource(swapOwnUrl(user?.pfp))} alt="" aria-hidden="true" draggable={false} />
              ) : (
                <item.Icon size={22} />
              )}
              {item.key === "messages" && messagesUnreadCount > 0 ? (
                <UnreadBadge className="main-dock-badge" count={messagesUnreadCount} overflow="+99" fit label={messagesUnreadFresh ? 'unread messages' : 'last known unread messages'} />
              ) : null}
            </button>
          ))}
        </div>
      </nav>

      <div className="main-shell-watermark">
        <span>{sectionLabel}</span>
      </div>

      {/* The Rora tutorial and its first-steps list. Rendered here, a direct
          child of the uncontained shell root, so its fixed layers resolve
          against the viewport on phones too (sections are paint-contained). */}
      <TutorialHost />
      </MainSupportProvider>
    </div>
  );
}

// 2.2.19n (iMac, addendum 1 H6): on the iPhone, a field focused on Log in scrolls the window up to clear the keyboard.
// Stepping back from there (a swipe, the arrow) opened the locked shell still scrolled: 88 px up, its dock off the
// screen, with no way to scroll back. The lock starts at the top. Android resizes for its keyboard instead, so its
// window is already at the top and nothing changes there.
function lockStartsAtTop(win) {
  if (!win || typeof win.scrollTo !== "function") return false;
  if (!win.scrollY && !win.scrollX) return false;
  win.scrollTo(0, 0);
  return true;
}

export default function MainShell({ forcedActiveSection = "", customStageContent = null }) {
  return (
    <MainProvider forcedActiveSection={forcedActiveSection}>
      <MainShellInner customStageContent={customStageContent} />
    </MainProvider>
  );
}
