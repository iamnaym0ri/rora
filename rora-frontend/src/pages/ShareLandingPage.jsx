import ContentShareLanding from './ContentShareLanding.jsx';
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useLocation } from "react-router";
import axios from "../axios.jsx";
import LoadingState from "../components/LoadingState.jsx";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import { useAuth } from "../useAuth.js";
import { MAIN_HOME_PATH } from "../main/utils/mainHome.js";
import useMobileViewport from "../main/mobile/useMobileViewport.js";
import "../main/main.css";

const AUTH_GATED_SHARE_TYPES = new Set(["post", "verse-post", "board"]);
const PROFILE_SHARE_TYPE = "profile";
const TRACKER_SHARE_TYPE = "tracker";

function normalizeShareType(value = "") {
  return String(value || "").trim().toLowerCase();
}

// PHASE 11A Task 3 — pick the routing key that identifies a verse INSTANCE.
// Backend share payloads now carry verseSlug + defaultSurface for self-verse
// shares; the legacy verseType is the template key and only routes
// unambiguously for predefined verses. Self-verse shares ALWAYS populate
// verseSlug, so the slug branch never collapses to Aesthetics.
function pickVerseRoutingKey(share) {
  const slug = String(
    share?.verseSlug
    || share?.destination?.verseSlug
    || ""
  ).trim().toLowerCase();
  if (slug) return { kind: "slug", value: slug };
  const verseType = String(
    share?.verseType
    || share?.destination?.verseType
    || ""
  ).trim().toLowerCase();
  if (verseType) return { kind: "verseType", value: verseType };
  // Genuinely legacy share descriptor — last-resort fallback so the share
  // link does not 404. Predefined verses live at /verse/aesthetics, so the
  // fallback is honest only for those very old payloads.
  return { kind: "legacy", value: "aesthetics" };
}

function resolveInAppPath(share) {
  const type = normalizeShareType(share?.type);
  const destinationPath = normalizeNextPath(share?.destination?.inAppPath, "");
  const id = encodeURIComponent(String(share?.id || share?.destination?.id || "").trim());

  switch (type) {
    case "post": {
      const username = String(share?.creator?.username || "").trim();
      if (username && id) {
        return `/profile/${encodeURIComponent(username)}?post=${id}`;
      }
      return destinationPath || MAIN_HOME_PATH;
    }
    case "verse-post": {
      const routing = pickVerseRoutingKey(share);
      const surface = String(
        share?.defaultSurface
        || share?.destination?.defaultSurface
        || "feed"
      ).trim().toLowerCase();
      if (routing.value && id) {
        return `/verse/${encodeURIComponent(routing.value)}/${encodeURIComponent(surface)}?focusPostId=${id}`;
      }
      return destinationPath || MAIN_HOME_PATH;
    }
    case "board": {
      const routing = pickVerseRoutingKey(share);
      if (destinationPath) return destinationPath;
      if (routing.value && id) {
        return `/verse/${encodeURIComponent(routing.value)}?board=${id}`;
      }
      return MAIN_HOME_PATH;
    }
    case PROFILE_SHARE_TYPE: {
      const username = String(share?.user?.username || share?.destination?.username || "").trim();
      if (username) {
        return `/profile/${encodeURIComponent(username)}`;
      }
      break;
    }
    case TRACKER_SHARE_TYPE: {
      // Backend builds destination.inAppPath as
      // /verse/<slug>/<surface>?tracker=<subaccountId>; trust it, then fall
      // back to a slug-derived tracker deep link.
      if (destinationPath) return destinationPath;
      const routing = pickVerseRoutingKey(share);
      const surface = String(
        share?.defaultSurface
        || share?.destination?.defaultSurface
        || ""
      ).trim().toLowerCase();
      if (routing.value && id) {
        return surface
          ? `/verse/${encodeURIComponent(routing.value)}/${encodeURIComponent(surface)}?tracker=${id}`
          : `/verse/${encodeURIComponent(routing.value)}?tracker=${id}`;
      }
      return MAIN_HOME_PATH;
    }
    default:
      break;
  }

  return destinationPath || MAIN_HOME_PATH;
}

function withShareModePath(pathname = "") {
  const normalized = normalizeNextPath(pathname, MAIN_HOME_PATH) || MAIN_HOME_PATH;
  if (typeof window === "undefined") {
    const separator = normalized.includes("?") ? "&" : "?";
    return `${normalized}${separator}share=1`;
  }

  const target = new URL(normalized, window.location.origin);
  target.searchParams.set("share", "1");
  return `${target.pathname}${target.search}${target.hash}`;
}

function errorHeading(code, status) {
  const normalized = String(code || "").trim().toLowerCase();
  if (status === 404 || normalized.endsWith("_not_found")) return "This shared item isn't available anymore";
  if (status === 403 || normalized.includes("not_public") || normalized.includes("private")) return "This item can't be shared publicly";
  return "We couldn't load this shared page";
}

function redirectCopy(shareType, user) {
  switch (shareType) {
    case PROFILE_SHARE_TYPE:
      return "Opening this profile in Rora…";
    case "board":
      return user ? "Opening the shared board…" : "Redirecting to Rora login…";
    case "verse-post":
    case "post":
      return user ? "Opening the shared post…" : "Redirecting to Rora login…";
    case TRACKER_SHARE_TYPE:
      return "Opening this aesthetic tracker…";
    default:
      return "Opening Rora…";
  }
}

// Minimal public tracker landing for logged-out visitors. Foundation only —
// the dedicated tracker-share UI pass restyles this; the data it reads
// (owner, coreLabel, evolutionStatus, chips) is the load-bearing contract.
function PublicTrackerCard({ share, loginHref }) {
  const tracker = share?.tracker || {};
  const owner = share?.owner || {};
  const ownerName = String(owner.displayName || owner.username || "A Rora user").trim();
  const ownerAvatar = String(owner.profilePicture || "").trim();
  const coreLabel = String(tracker.coreLabel || "").trim();
  const status = String(tracker.evolutionStatus || tracker.status || "forming").trim();
  const chips = Array.isArray(tracker.chips) ? tracker.chips.slice(0, 8) : [];
  const accent = String(tracker?.theme?.accent || "").trim();
  const meters = [
    { key: "trust", label: "Trust", value: tracker?.meters?.trust },
    { key: "uniqueness", label: "Uniqueness", value: tracker?.meters?.uniqueness },
    { key: "pulse", label: "Pulse", value: tracker?.meters?.pulse },
  ].filter((meter) => Number.isFinite(Number(meter.value)));

  return (
    <div
      className="main-share-public-state main-share-public-tracker"
      style={accent ? { "--main-share-tracker-accent": accent } : undefined}
    >
      <div className="main-share-public-tracker-head">
        {ownerAvatar ? (
          <img src={ownerAvatar} alt={ownerName} className="main-share-public-tracker-avatar" />
        ) : (
          <div className="main-share-public-tracker-avatar is-fallback" aria-hidden="true">
            {ownerName.charAt(0).toUpperCase()}
          </div>
        )}
        <span className="main-share-public-kicker">
          {ownerName}{owner.username ? ` · @${owner.username}` : ""} · aesthetic tracker
        </span>
      </div>
      <h1>{coreLabel || "Still forming"}</h1>
      {status ? <p>{status}</p> : null}
      {meters.length > 0 ? (
        <div className="main-share-public-tracker-meters">
          {meters.map((meter) => (
            <div key={meter.key} className="main-share-public-tracker-meter">
              <span>{meter.label}</span>
              <div className="main-share-public-tracker-meter-track" aria-hidden="true">
                <i style={{ width: `${Math.max(0, Math.min(100, Number(meter.value)))}%` }} />
              </div>
              <em>{Math.round(Number(meter.value))}%</em>
            </div>
          ))}
        </div>
      ) : null}
      {chips.length > 0 ? (
        <div className="main-share-public-tracker-chips">
          {chips.map((chip) => (
            <span key={chip}>{chip}</span>
          ))}
        </div>
      ) : null}
      <div className="main-share-public-cta-row">
        <Link to={loginHref} className="main-share-public-primary">
          See it on Rora
        </Link>
        <Link to={MAIN_HOME_PATH} className="main-share-public-secondary">
          Explore Rora
        </Link>
      </div>
    </div>
  );
}

function ShareRedirectState({ copy = "Opening Rora…" }) {
  return (
    <div className="main-share-public-shell main-share-redirect-shell">
      <div className="main-share-public-layout">
        <section className="main-share-public-card main-share-redirect-card">
          <LoadingState fullScreen={false} />
          <h1>{copy}</h1>
          <p>Taking you to the right place inside Rora.</p>
        </section>
      </div>
    </div>
  );
}

export default function ShareLandingPage() {
  const { type } = useParams();
  return ['post', 'verse-post', 'verse', 'profile'].includes(type) ? <ContentShareLanding /> : <LegacyShareLanding />;
}

function LegacyShareLanding() {
  const { type, id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const nativeLinkState = location.state;
  const { user, loading: authLoading } = useAuth();
  const { isPhone } = useMobileViewport();

  const [loading, setLoading] = useState(true);
  const [share, setShare] = useState(null);
  const [errorState, setErrorState] = useState({ message: "", code: "", status: 0 });

  useEffect(() => {
    let cancelled = false;

    const loadShare = async () => {
      setLoading(true);
      setErrorState({ message: "", code: "", status: 0 });

      try {
        const response = await axios.get(
          `/api/share/resolve/${encodeURIComponent(String(type || ""))}/${encodeURIComponent(String(id || ""))}`
        );
        if (!cancelled) {
          const value = response?.data?.share;
          if (!value) throw new Error("Invalid shared item response");
          setShare(value);
        }
      } catch (error) {
        if (!cancelled) {
          setShare(null);
          setErrorState({
            message: String(error?.response?.data?.message || error?.response?.data?.error || "Could not load this shared item."),
            code: String(error?.response?.data?.code || "").trim(),
            status: Number(error?.response?.status || 0),
          });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    if (type === 'verse-post' && user && /^[1-9][0-9]{0,18}$/.test(id || '')) {
      navigate(`/main/feed?sharedPost=${id}`, { replace: true, state: nativeLinkState });
    } else if (!authLoading) void loadShare();
    return () => {
      cancelled = true;
    };
  }, [id, type, user, authLoading, navigate, nativeLinkState]);

  const shareType = normalizeShareType(share?.type || type);
  const openInAppPath = useMemo(() => resolveInAppPath(share), [share]);
  const authTargetPath = useMemo(
    () => normalizeNextPath(openInAppPath, MAIN_HOME_PATH) || MAIN_HOME_PATH,
    [openInAppPath]
  );
  const profileRoutePath = useMemo(
    () => (user ? authTargetPath : withShareModePath(authTargetPath)),
    [authTargetPath, user]
  );
  const loginHref = useMemo(() => withNextQuery("/login", authTargetPath), [authTargetPath]);
  const isProfileShare = shareType === PROFILE_SHARE_TYPE;
  const isAuthGatedShare = AUTH_GATED_SHARE_TYPES.has(shareType);
  const isTrackerShare = shareType === TRACKER_SHARE_TYPE;

  useEffect(() => {
    if (loading || authLoading || !share) return;

    if (isProfileShare) {
      navigate(profileRoutePath, { replace: true, state: nativeLinkState });
      return;
    }

    if (isAuthGatedShare) {
      navigate(user ? authTargetPath : loginHref, { replace: true, state: nativeLinkState });
      return;
    }

    // Tracker is a public landing: signed-in visitors deep-link straight into
    // the in-app tracker; logged-out visitors stay on the public card below.
    if (isTrackerShare && user) {
      navigate(authTargetPath, { replace: true, state: nativeLinkState });
    }
  }, [
    authLoading,
    authTargetPath,
    isAuthGatedShare,
    isProfileShare,
    isTrackerShare,
    loading,
    loginHref,
    navigate,
    nativeLinkState,
    profileRoutePath,
    share,
    user,
  ]);

  useEffect(() => {
    if (loading || !errorState.message || !nativeLinkState?.nativeLinkToken) return;
    const frame = requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('rora:share-destination-ready', {
      detail: { token: nativeLinkState.nativeLinkToken, type: nativeLinkState.nativeShareType, id: nativeLinkState.nativeShareId,
        error: errorHeading(errorState.code, errorState.status) },
    })));
    return () => cancelAnimationFrame(frame);
  }, [loading, errorState, nativeLinkState]);

  if (!loading && !errorState.message && share && (isProfileShare || isAuthGatedShare || (isTrackerShare && user))) {
    return <ShareRedirectState copy={redirectCopy(shareType, user)} />;
  }

  return (
    <div
      className={`main-share-public-shell${isPhone ? " is-phone-share" : ""}`}
      style={share?.previewImage ? { "--main-share-public-bg": `url(${share.previewImage})` } : undefined}
    >
      <div className="main-share-public-backdrop" />
      <div className="main-share-public-layout">
        <section className="main-share-public-card">
          {loading || authLoading ? (
            <div className="main-share-public-state">
              <LoadingState fullScreen={false} />
              <p>{authLoading ? "Checking your Rora session…" : "Loading shared page…"}</p>
            </div>
          ) : errorState.message ? (
            <div className="main-share-public-state is-error">
              <span className="main-share-public-kicker">{errorHeading(errorState.code, errorState.status)}</span>
              <h1>{errorHeading(errorState.code, errorState.status)}</h1>
              <p>{errorState.message}</p>
              <div className="main-share-public-cta-row">
                <button type="button" className="main-share-public-primary" onClick={() => window.location.reload()}>
                  Try again
                </button>
                <Link to={MAIN_HOME_PATH} className="main-share-public-secondary">
                  Go to Rora
                </Link>
              </div>
            </div>
          ) : isTrackerShare ? (
            <PublicTrackerCard share={share} loginHref={loginHref} />
          ) : (
            <ShareRedirectState copy={redirectCopy(shareType, user)} />
          )}
        </section>
      </div>
    </div>
  );
}
