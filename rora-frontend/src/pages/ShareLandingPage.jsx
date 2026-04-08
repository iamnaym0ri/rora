import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Copy, ExternalLink, Heart, MessageCircle, Share2, Sparkles, Star } from "lucide-react";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import LoadingState from "../components/LoadingState.jsx";
import { useAuth } from "../useAuth.js";
import { buildBackendUrl } from "../main/utils/backendUrl.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import { setPendingOAuthIntent } from "../main/utils/oauthIntent.js";
import "../main/main.css";

function formatCount(value) {
  const count = Number(value || 0);
  if (!Number.isFinite(count) || count <= 0) return "0";
  return new Intl.NumberFormat().format(count);
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function firstMediaUrl(item) {
  if (!item) return "";
  if (typeof item === "string") return item;
  if (Array.isArray(item)) {
    for (const entry of item) {
      const candidate = firstMediaUrl(entry);
      if (candidate) return candidate;
    }
    return "";
  }
  if (typeof item === "object") {
    const direct = String(
      item.url || item.src || item.previewImage || item.preview || item.thumbnailUrl || item.thumbnail || ""
    ).trim();
    if (direct) return direct;
  }
  return "";
}

function resolveActor(share) {
  if (!share || typeof share !== "object") return null;
  return share.creator || share.owner || share.user || null;
}

function resolveLockedActions(type) {
  switch (String(type || "").trim().toLowerCase()) {
    case "profile":
      return ["Follow", "Message"];
    case "board":
      return ["Open board", "Save"];
    default:
      return ["Like", "Reply", "Save"];
  }
}

function resolveLockedCopy(type) {
  switch (String(type || "").trim().toLowerCase()) {
    case "profile":
      return "This profile is public to view, but follow and messaging require a Rora account.";
    case "board":
      return "You can browse this board preview publicly. Save actions and deep board navigation require a Rora account.";
    default:
      return "This post is public to view, but likes, replies, and saves require a Rora account.";
  }
}

function resolveInAppPath(share) {
  const type = String(share?.type || "").trim().toLowerCase();
  const id = encodeURIComponent(String(share?.id || "").trim());

  switch (type) {
    case "post": {
      const username = String(share?.creator?.username || "").trim();
      if (username && id) {
        return `/profile/${encodeURIComponent(username)}?post=${id}`;
      }
      return "/main/feed";
    }
    case "verse-post": {
      const verseType = String(share?.verseType || share?.destination?.verseType || "aesthetics").trim().toLowerCase();
      if (verseType && id) {
        return `/verse/${encodeURIComponent(verseType)}/feed?focusPostId=${id}`;
      }
      return "/main/feed";
    }
    case "board": {
      const verseType = String(share?.verseType || share?.destination?.verseType || "aesthetics").trim().toLowerCase();
      if (verseType) {
        return `/verse/${encodeURIComponent(verseType)}/board`;
      }
      return "/main/feed";
    }
    case "profile": {
      const username = String(share?.user?.username || share?.destination?.username || "").trim();
      if (username) {
        return `/profile/${encodeURIComponent(username)}`;
      }
      break;
    }
    default:
      break;
  }

  return normalizeNextPath(share?.destination?.inAppPath, "/main/feed") || "/main/feed";
}

function ShareActorRow({ actor, metaText = "" }) {
  if (!actor) return null;
  const avatar = String(actor?.profilePicture || actor?.bannerPicture || "").trim();
  const displayName = String(actor?.displayName || actor?.username || "Rora").trim();
  const username = String(actor?.username || "").trim();

  return (
    <div className="main-share-public-actor">
      {avatar ? (
        <img src={avatar} alt={displayName} className="main-share-public-actor-avatar" />
      ) : (
        <div className="main-share-public-actor-avatar is-fallback">
          {displayName.charAt(0).toUpperCase()}
        </div>
      )}
      <div className="main-share-public-actor-copy">
        <strong>{displayName}</strong>
        <span>
          {username ? `@${username}` : "Rora"}
          {metaText ? ` • ${metaText}` : ""}
        </span>
      </div>
    </div>
  );
}

function PostSharePreview({ share, verse = false }) {
  const actor = resolveActor(share);
  const mediaItems = Array.isArray(share?.media) ? share.media : [];
  const primaryImage = firstMediaUrl(mediaItems) || String(share?.previewImage || "").trim();
  const createdAt = formatDate(share?.createdAt);

  return (
    <div className="main-share-public-preview">
      <ShareActorRow
        actor={actor}
        metaText={verse ? `${String(share?.verseType || "verse").replace(/-/g, " ")}${createdAt ? ` • ${createdAt}` : ""}` : createdAt}
      />
      {primaryImage ? (
        <div className="main-share-public-media-shell">
          <img src={primaryImage} alt={share?.title || "Shared post"} className="main-share-public-media" />
        </div>
      ) : null}
      {share?.text ? <p className="main-share-public-text">{share.text}</p> : null}
      <div className="main-share-public-stats">
        <span><Heart size={15} /> {formatCount(share?.counts?.likeCount)}</span>
        <span><MessageCircle size={15} /> {formatCount(share?.counts?.commentCount)}</span>
        <span><Share2 size={15} /> {formatCount(share?.counts?.shareCount)}</span>
      </div>
    </div>
  );
}

function BoardSharePreview({ share }) {
  const actor = resolveActor(share);
  const previewImages = Array.isArray(share?.previewImages) ? share.previewImages.filter(Boolean) : [];

  return (
    <div className="main-share-public-preview">
      <ShareActorRow actor={actor} metaText={`${formatCount(share?.itemCount)} curated items`} />
      <div className={`main-share-public-board-grid is-count-${Math.min(previewImages.length || 1, 4)}`}>
        {(previewImages.length ? previewImages.slice(0, 4) : [share?.previewImage]).filter(Boolean).map((url, index) => (
          <div
            key={`board-preview-${index}`}
            className="main-share-public-board-tile"
            style={{ backgroundImage: `url(${url})` }}
            aria-hidden="true"
          />
        ))}
      </div>
      {share?.boardDescription ? <p className="main-share-public-text">{share.boardDescription}</p> : null}
      <div className="main-share-public-board-meta">
        <span><Star size={15} /> {formatCount(share?.itemCount)} items</span>
        {share?.verseType ? <span><Sparkles size={15} /> {share.verseType}</span> : null}
      </div>
    </div>
  );
}

function ProfileSharePreview({ share }) {
  const user = share?.user || null;
  const banner = String(user?.bannerPicture || share?.previewImage || "").trim();
  const avatar = String(user?.profilePicture || "").trim();

  return (
    <div className="main-share-public-preview is-profile">
      <div
        className="main-share-public-profile-banner"
        style={banner ? { backgroundImage: `linear-gradient(180deg, rgba(5,7,10,0.08), rgba(5,7,10,0.7)), url(${banner})` } : undefined}
      >
        {avatar ? (
          <img src={avatar} alt={user?.displayName || user?.username || "Rora profile"} className="main-share-public-profile-avatar" />
        ) : (
          <div className="main-share-public-profile-avatar is-fallback">
            {String(user?.displayName || user?.username || "R").charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      <div className="main-share-public-profile-copy">
        <h2>{user?.displayName || user?.username || "Rora profile"}</h2>
        {user?.username ? <span>@{user.username}</span> : null}
        {user?.bio ? <p>{user.bio}</p> : null}
      </div>
      <div className="main-share-public-stats">
        <span><Sparkles size={15} /> {formatCount(share?.counts?.contentCount)} public posts</span>
      </div>
    </div>
  );
}

function renderTypedPreview(share) {
  switch (String(share?.type || "").trim().toLowerCase()) {
    case "verse-post":
      return <PostSharePreview share={share} verse />;
    case "board":
      return <BoardSharePreview share={share} />;
    case "profile":
      return <ProfileSharePreview share={share} />;
    case "post":
    default:
      return <PostSharePreview share={share} />;
  }
}

function errorHeading(code, status) {
  const normalized = String(code || "").trim().toLowerCase();
  if (status === 404 || normalized.endsWith("_not_found")) return "This shared item isn't available anymore";
  if (status === 403 || normalized.includes("not_public") || normalized.includes("private")) return "This item can't be shared publicly";
  return "We couldn't load this shared page";
}

export default function ShareLandingPage() {
  const { type, id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [share, setShare] = useState(null);
  const [errorState, setErrorState] = useState({ message: "", code: "", status: 0 });
  const [copying, setCopying] = useState(false);
  const [oauthBusy, setOauthBusy] = useState("");

  const currentSharePath = useMemo(
    () => `${location.pathname}${location.search || ""}${location.hash || ""}` || "/",
    [location.hash, location.pathname, location.search]
  );

  const authProviders = useMemo(() => {
    const providers = [];
    if (AUTH_PROVIDER_FLAGS.discord) providers.push("discord");
    if (AUTH_PROVIDER_FLAGS.google) providers.push("google");
    return providers;
  }, []);

  const loadShare = useCallback(async () => {
    setLoading(true);
    setErrorState({ message: "", code: "", status: 0 });
    try {
      const response = await axios.get(`/api/share/resolve/${encodeURIComponent(String(type || ""))}/${encodeURIComponent(String(id || ""))}`);
      setShare(response?.data?.share || null);
    } catch (error) {
      setShare(null);
      setErrorState({
        message: String(error?.response?.data?.message || error?.response?.data?.error || "Could not load this shared item."),
        code: String(error?.response?.data?.code || "").trim(),
        status: Number(error?.response?.status || 0),
      });
    } finally {
      setLoading(false);
    }
  }, [id, type]);

  useEffect(() => {
    void loadShare();
  }, [loadShare]);

  const openInAppPath = useMemo(() => resolveInAppPath(share), [share]);
  const loginHref = useMemo(() => withNextQuery("/login", currentSharePath), [currentSharePath]);
  const registerHref = useMemo(() => withNextQuery("/register", currentSharePath), [currentSharePath]);

  const startOAuth = (provider) => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    if (!cleanProvider) return;

    setOauthBusy(cleanProvider);
    const pending = setPendingOAuthIntent({
      provider: cleanProvider,
      intent: "login",
      next: currentSharePath,
    });

    const query = new URLSearchParams({ intent: "login" });
    if (pending?.trace) {
      query.set("trace", pending.trace);
    }
    query.set("next", currentSharePath);
    window.location.href = buildBackendUrl(`/rora/main/auth/${cleanProvider}/start?${query.toString()}`);
  };

  const copyCanonicalLink = async () => {
    if (!share?.canonicalUrl || !navigator?.clipboard?.writeText) {
      toast.error("Copy isn't available on this device.");
      return;
    }
    setCopying(true);
    try {
      await navigator.clipboard.writeText(share.canonicalUrl);
      toast.success("Share link copied.");
    } catch {
      toast.error("Failed to copy this link.");
    } finally {
      setCopying(false);
    }
  };

  const handleLockedAction = () => {
    if (user) {
      navigate(openInAppPath);
      return;
    }
    navigate(loginHref);
  };

  const headerKicker = share?.type === "verse-post"
    ? `Rora ${share?.verseType || "verse"}`
    : share?.type === "board"
      ? "Shared board"
      : share?.type === "profile"
        ? "Public profile"
        : "Shared on Rora";

  return (
    <div
      className="main-share-public-shell"
      style={share?.previewImage ? { "--main-share-public-bg": `url(${share.previewImage})` } : undefined}
    >
      <div className="main-share-public-backdrop" />
      <div className="main-share-public-layout">
        <section className="main-share-public-card">
          {loading ? (
            <div className="main-share-public-state">
              <LoadingState fullScreen={false} />
              <p>Loading shared page…</p>
            </div>
          ) : errorState.message ? (
            <div className="main-share-public-state is-error">
              <span className="main-share-public-kicker">{errorHeading(errorState.code, errorState.status)}</span>
              <h1>{errorHeading(errorState.code, errorState.status)}</h1>
              <p>{errorState.message}</p>
              <div className="main-share-public-cta-row">
                <button type="button" className="main-share-public-primary" onClick={() => void loadShare()}>
                  Try again
                </button>
                <Link to="/main/feed" className="main-share-public-secondary">
                  Go to Rora
                </Link>
              </div>
            </div>
          ) : share ? (
            <>
              <div className="main-share-public-head">
                <span className="main-share-public-kicker">{headerKicker}</span>
                <h1>{share.title || "Shared on Rora"}</h1>
                <p>{share.description || "Open this shared page on Rora."}</p>
              </div>

              {renderTypedPreview(share)}

              <div className="main-share-public-utility-row">
                <button type="button" className="main-share-public-utility" onClick={copyCanonicalLink} disabled={copying}>
                  <Copy size={16} />
                  <span>{copying ? "Copying…" : "Copy link"}</span>
                </button>
                {share?.canonicalUrl ? (
                  <a
                    href={share.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="main-share-public-utility"
                  >
                    <ExternalLink size={16} />
                    <span>Open canonical link</span>
                  </a>
                ) : null}
              </div>

              <div className="main-share-public-auth">
                <div className="main-share-public-auth-copy">
                  <h3>{user ? "Open the full Rora experience" : "Viewing is public. Interaction requires an account."}</h3>
                  <p>{resolveLockedCopy(share.type)}</p>
                </div>

                <div className="main-share-public-locked-actions">
                  {resolveLockedActions(share.type).map((label) => (
                    <button
                      key={label}
                      type="button"
                      className="main-share-public-locked-pill"
                      onClick={handleLockedAction}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {user ? (
                  <button
                    type="button"
                    className="main-share-public-primary"
                    onClick={() => navigate(openInAppPath)}
                  >
                    Open in Rora
                  </button>
                ) : (
                  <>
                    <div className="main-share-public-cta-row">
                      <Link to={loginHref} className="main-share-public-primary">Log in</Link>
                      <Link to={registerHref} className="main-share-public-secondary">Create account</Link>
                    </div>

                    {authProviders.length > 0 ? (
                      <div className="main-share-public-oauth-row">
                        {authProviders.map((provider) => (
                          <button
                            key={provider}
                            type="button"
                            className="main-share-public-oauth"
                            onClick={() => startOAuth(provider)}
                            disabled={oauthBusy === provider}
                          >
                            {oauthBusy === provider
                              ? "Redirecting…"
                              : `Continue with ${provider === "discord" ? "Discord" : "Google"}`}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
