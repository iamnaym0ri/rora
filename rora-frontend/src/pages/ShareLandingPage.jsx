import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "../axios.jsx";
import LoadingState from "../components/LoadingState.jsx";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import { useAuth } from "../useAuth.js";
import useMobileViewport from "../main/mobile/useMobileViewport.js";
import "../main/main.css";

const AUTH_GATED_SHARE_TYPES = new Set(["post", "verse-post", "board"]);
const PROFILE_SHARE_TYPE = "profile";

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
      return destinationPath || "/main/feed";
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
      return destinationPath || "/main/feed";
    }
    case "board": {
      const routing = pickVerseRoutingKey(share);
      if (destinationPath) return destinationPath;
      if (routing.value && id) {
        return `/verse/${encodeURIComponent(routing.value)}?board=${id}`;
      }
      return "/main/feed";
    }
    case PROFILE_SHARE_TYPE: {
      const username = String(share?.user?.username || share?.destination?.username || "").trim();
      if (username) {
        return `/profile/${encodeURIComponent(username)}`;
      }
      break;
    }
    default:
      break;
  }

  return destinationPath || "/main/feed";
}

function withShareModePath(pathname = "") {
  const normalized = normalizeNextPath(pathname, "/main/feed") || "/main/feed";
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
    default:
      return "Opening Rora…";
  }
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
  const { type, id } = useParams();
  const navigate = useNavigate();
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
          setShare(response?.data?.share || null);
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

    void loadShare();
    return () => {
      cancelled = true;
    };
  }, [id, type]);

  const shareType = normalizeShareType(share?.type || type);
  const openInAppPath = useMemo(() => resolveInAppPath(share), [share]);
  const authTargetPath = useMemo(
    () => normalizeNextPath(openInAppPath, "/main/feed") || "/main/feed",
    [openInAppPath]
  );
  const profileRoutePath = useMemo(
    () => (user ? authTargetPath : withShareModePath(authTargetPath)),
    [authTargetPath, user]
  );
  const loginHref = useMemo(() => withNextQuery("/login", authTargetPath), [authTargetPath]);
  const isProfileShare = shareType === PROFILE_SHARE_TYPE;
  const isAuthGatedShare = AUTH_GATED_SHARE_TYPES.has(shareType);

  useEffect(() => {
    if (loading || authLoading || !share) return;

    if (isProfileShare) {
      navigate(profileRoutePath, { replace: true });
      return;
    }

    if (isAuthGatedShare) {
      navigate(user ? authTargetPath : loginHref, { replace: true });
    }
  }, [
    authLoading,
    authTargetPath,
    isAuthGatedShare,
    isProfileShare,
    loading,
    loginHref,
    navigate,
    profileRoutePath,
    share,
    user,
  ]);

  if (!loading && !errorState.message && share && (isProfileShare || isAuthGatedShare)) {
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
                <Link to="/main/feed" className="main-share-public-secondary">
                  Go to Rora
                </Link>
              </div>
            </div>
          ) : (
            <ShareRedirectState copy={redirectCopy(shareType, user)} />
          )}
        </section>
      </div>
    </div>
  );
}
