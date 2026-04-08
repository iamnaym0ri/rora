import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Copy,
  ExternalLink,
  Heart,
  Lock,
  LogIn,
  MessageCircle,
  Share2,
  Sparkles,
  Star,
  UserPlus,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import LoadingState from "../components/LoadingState.jsx";
import { useAuth } from "../useAuth.js";
import { buildBackendUrl } from "../main/utils/backendUrl.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import { setPendingOAuthIntent } from "../main/utils/oauthIntent.js";
import "../main/main.css";

const AUTH_GATED_SHARE_TYPES = new Set(["post", "verse-post"]);
const PROFILE_SHARE_TYPE = "profile";

function normalizeShareType(value = "") {
  return String(value || "").trim().toLowerCase();
}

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

function formatTimelineBucket(value) {
  if (!value) return { key: "unknown", label: "Unknown date" };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { key: "unknown", label: "Unknown date" };

  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const day = new Date(date);
  day.setHours(0, 0, 0, 0);

  const diffDays = Math.floor((today.getTime() - day.getTime()) / 86400000);
  if (diffDays <= 0) return { key: "today", label: "Today" };
  if (diffDays === 1) return { key: "yesterday", label: "Yesterday" };
  if (diffDays < 7) return { key: "this-week", label: "This Week" };

  const label = date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
  return { key: `date-${label}`, label };
}

function buildTimelineRows(items = []) {
  const rows = [];
  for (let index = 0; index < items.length;) {
    const current = items[index];
    if (current?.kind === "post") {
      const next = items[index + 1];
      if (next?.kind === "post") {
        rows.push({
          key: `post-row-${current.id}-${next.id}`,
          kind: "post-row",
          items: [current, next],
        });
        index += 2;
        continue;
      }

      rows.push({
        key: `post-row-${current.id}`,
        kind: "post-row",
        items: [current],
      });
      index += 1;
      continue;
    }

    rows.push({
      key: `single-row-${current.id}`,
      kind: "single-row",
      item: current,
    });
    index += 1;
  }
  return rows;
}

function buildTimelineGroups(items = []) {
  const sorted = [...(items || [])].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  const groups = [];
  const groupMap = new Map();

  for (const item of sorted) {
    const bucket = formatTimelineBucket(item.createdAt);
    if (!groupMap.has(bucket.key)) {
      const group = { key: bucket.key, label: bucket.label, items: [] };
      groupMap.set(bucket.key, group);
      groups.push(group);
    }
    groupMap.get(bucket.key).items.push(item);
  }

  return groups.map((group) => ({
    ...group,
    rows: buildTimelineRows(group.items),
  }));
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

function resolveMediaUrls(media) {
  if (!media) return [];
  const source = Array.isArray(media) ? media : [media];
  return source.map((entry) => firstMediaUrl(entry)).filter(Boolean);
}

function resolveActor(share) {
  if (!share || typeof share !== "object") return null;
  return share.creator || share.owner || share.user || null;
}

function resolveLockedActions(type) {
  switch (normalizeShareType(type)) {
    case PROFILE_SHARE_TYPE:
      return ["Follow", "Message"];
    case "board":
      return ["Open board", "Save"];
    default:
      return ["Like", "Reply", "Save"];
  }
}

function resolveLockedCopy(type) {
  switch (normalizeShareType(type)) {
    case PROFILE_SHARE_TYPE:
      return "This profile is public to view, but follow and messaging require a Rora account.";
    case "board":
      return "You can browse this board preview publicly. Save actions and deep board navigation require a Rora account.";
    default:
      return "This post is public to view, but likes, replies, and saves require a Rora account.";
  }
}

function resolveInAppPath(share) {
  const type = normalizeShareType(share?.type);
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

  return normalizeNextPath(share?.destination?.inAppPath, "/main/feed") || "/main/feed";
}

function interactionSurfaceProps(handler) {
  return {
    role: "button",
    tabIndex: 0,
    onClick: handler,
    onKeyDown: (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      handler();
    },
  };
}

function errorHeading(code, status) {
  const normalized = String(code || "").trim().toLowerCase();
  if (status === 404 || normalized.endsWith("_not_found")) return "This shared item isn't available anymore";
  if (status === 403 || normalized.includes("not_public") || normalized.includes("private")) return "This item can't be shared publicly";
  return "We couldn't load this shared page";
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

function mapProfileTimelineItems(share) {
  const user = share?.user || {};
  const username = String(user?.username || "").replace(/^@/, "").trim() || "user";
  const displayName = String(user?.displayName || username || "Rora user").trim();
  const profilePicture = String(user?.profilePicture || "").trim();

  return (Array.isArray(share?.publicContent?.items) ? share.publicContent.items : []).map((item, index) => {
    const mediaUrls = resolveMediaUrls(item?.media);
    const mediaUrl = mediaUrls[0] || String(item?.previewImage || "").trim();
    const postType = normalizeShareType(item?.postType || "post");
    const kind = postType.includes("tweet") || mediaUrls.length === 0 ? "tweet" : "post";
    const text = String(item?.text || "").trim();

    return {
      id: `public-profile-content-${item?.id ?? index}`,
      rawPostId: item?.id ?? null,
      kind,
      createdAt: item?.createdAt || null,
      text: text || (kind === "tweet" ? "Untitled tweet." : "Shared on Rora."),
      mediaUrl,
      mediaUrls,
      likeCount: Number(item?.likeCount || 0),
      commentCount: Number(item?.commentCount || 0),
      shareCount: Number(item?.shareCount || 0),
      username,
      displayName,
      profilePicture,
      metaLine: formatDate(item?.createdAt),
    };
  });
}

function PublicProfileAuthPrompt({
  open,
  onClose,
  loginHref,
  registerHref,
  authProviders,
  oauthBusy,
  startOAuth,
}) {
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="main-surface-modal-overlay main-share-profile-auth-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="main-surface-modal-card main-share-profile-auth-card" onMouseDown={(event) => event.stopPropagation()}>
        <div className="main-surface-modal-head">
          <div>
            <h3>Log in to interact on Rora</h3>
            <p>Public profile shares are viewable, but following, messaging, and opening content stay behind a Rora account.</p>
          </div>
          <button type="button" className="main-surface-modal-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="main-surface-modal-body">
          <div className="main-share-profile-auth-copy">
            <span className="main-share-profile-auth-chip"><Lock size={14} /> Follow</span>
            <span className="main-share-profile-auth-chip"><MessageCircle size={14} /> Message</span>
            <span className="main-share-profile-auth-chip"><Share2 size={14} /> Open posts</span>
          </div>

          <div className="main-share-public-cta-row">
            <Link to={registerHref} className="main-share-public-primary">
              <UserPlus size={16} />
              <span>Sign Up</span>
            </Link>
            <Link to={loginHref} className="main-share-public-secondary">
              <LogIn size={16} />
              <span>Log In</span>
            </Link>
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
        </div>
      </div>
    </div>
  );
}

function PublicProfileShareView({
  share,
  loginHref,
  registerHref,
  authProviders,
  oauthBusy,
  startOAuth,
  authPromptOpen,
  openAuthPrompt,
  closeAuthPrompt,
}) {
  const profileUser = share?.user || {};
  const displayName = String(profileUser?.displayName || profileUser?.username || "Rora user").trim();
  const username = String(profileUser?.username || "").replace(/^@/, "").trim() || "user";
  const profileBio = String(profileUser?.bio || "").trim();
  const avatar = String(profileUser?.profilePicture || "").trim();
  const background = String(
    profileUser?.backgroundImage
    || profileUser?.bannerPicture
    || share?.previewImage
    || ""
  ).trim();
  const timeline = useMemo(
    () => buildTimelineGroups(mapProfileTimelineItems(share)),
    [share]
  );

  return (
    <div
      className="main-share-public-shell main-share-profile-shell"
      style={background ? { "--main-share-public-bg": `url(${background})` } : undefined}
    >
      <div className="main-share-public-backdrop" />

      <header className="main-share-profile-topbar">
        <div className="main-share-profile-brand-island">
          <span>Rora.Profile</span>
        </div>

        <div className="main-share-profile-auth-island">
          <Link to={registerHref} className="main-share-profile-island-link is-primary">
            <UserPlus size={15} />
            <span>Sign Up</span>
          </Link>
          <Link to={loginHref} className="main-share-profile-island-link">
            <LogIn size={15} />
            <span>Log In</span>
          </Link>
        </div>
      </header>

      <main className="main-share-profile-stage">
        <section className="main-section main-profile-section main-share-profile-section">
          <div className="main-profile-grid main-share-profile-grid">
            <div className="main-profile-content-panel main-share-profile-panel">
              <header className="main-profile-header">
                <span className="main-profile-main-avatar-wrap">
                  {avatar ? (
                    <img src={avatar} alt={username} className="main-profile-pfp" />
                  ) : (
                    <span className="main-profile-pfp-fallback" aria-label="Default avatar">
                      {displayName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </span>

                <div className="main-profile-heading">
                  <div className="main-profile-heading-top">
                    <h2 className="main-profile-display-name">{displayName}</h2>
                    <div className="main-profile-heading-actions">
                      <button type="button" className="main-profile-friend-request-btn is-idle" onClick={openAuthPrompt}>
                        <UserPlus size={14} />
                        <span>Follow</span>
                      </button>
                      <button type="button" className="main-profile-message-btn" onClick={openAuthPrompt}>
                        <MessageCircle size={14} />
                        <span>Message {displayName}</span>
                      </button>
                    </div>
                  </div>

                  <h3 className="main-profile-username">@{username}</h3>
                  {profileBio ? <p>{profileBio}</p> : null}
                </div>
              </header>

              <div className="main-profile-count-row">
                <div><span>Friends: <strong>{formatCount(share?.counts?.friendCount)}</strong></span></div>
                <div><span>Subaccounts: <strong>{formatCount(share?.counts?.subaccountCount)}</strong></span></div>
                <div><span>Joined verses: <strong>{formatCount(share?.counts?.joinedVerseCount)}</strong></span></div>
                <div><span>Content: <strong>{formatCount(share?.counts?.contentCount)}</strong></span></div>
              </div>

              <div className="main-profile-activity-shell">
                <div className="main-profile-activity-row outsider-view">
                  <div className="main-profile-activity-card">
                    <h4>Verse activity</h4>
                    <p>Public visitors can preview identity and content here.</p>
                    <span>Join Rora to view live verse activity.</span>
                  </div>
                  <div className="main-profile-activity-card">
                    <h4>Connector activity</h4>
                    <p>Connector activity stays private outside the full Rora app.</p>
                    <span>Log in to unlock profile interactions.</span>
                  </div>
                </div>
              </div>

              <div className="main-profile-tabs">
                <button type="button" className="is-active is-static" aria-current="page">
                  {username} content
                </button>
                <button type="button" onClick={openAuthPrompt}>Saved</button>
              </div>

              <div className="main-profile-stream-shell">
                <div className="main-profile-stream main-share-profile-stream">
                  {timeline.length === 0 ? (
                    <div className="main-empty-state">
                      <p>No public Main content yet.</p>
                    </div>
                  ) : (
                    timeline.map((group) => (
                      <div key={group.key} className="main-profile-date-group">
                        <p className="main-profile-date">{group.label}</p>
                        <div className="main-profile-timeline">
                          {group.rows.map((row) => {
                            if (row.kind === "post-row") {
                              return (
                                <div key={row.key} className={`main-profile-post-row${row.items.length === 2 ? " is-paired" : ""}`}>
                                  {row.items.map((item) => (
                                    <div
                                      key={item.id}
                                      className="main-profile-media-card is-clickable main-share-profile-lock-surface"
                                      {...interactionSurfaceProps(openAuthPrompt)}
                                    >
                                      {item.mediaUrl ? (
                                        <img src={item.mediaUrl} alt={item.text || `${displayName} post`} />
                                      ) : (
                                        <div className="main-profile-media-fallback">Preview unavailable</div>
                                      )}

                                      <button
                                        type="button"
                                        className="main-profile-media-share-btn"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          openAuthPrompt();
                                        }}
                                      >
                                        Share
                                      </button>

                                      <div className="main-profile-media-overlay">
                                        <p>{item.text}</p>
                                        <div>
                                          <span>{formatCount(item.likeCount)} likes</span>
                                          <small>{item.metaLine || "Public on Rora"}</small>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              );
                            }

                            const item = row.item;
                            return (
                              <div
                                key={row.key}
                                className="main-profile-tweet-row main-share-profile-lock-surface"
                                {...interactionSurfaceProps(openAuthPrompt)}
                              >
                                <div className="main-profile-tweet-head">
                                  <div className="main-profile-tweet-user">
                                    {avatar ? (
                                      <img src={avatar} alt={username} />
                                    ) : (
                                      <div className="main-profile-tweet-avatar-fallback">
                                        {displayName.charAt(0).toUpperCase()}
                                      </div>
                                    )}

                                    <div>
                                      <p><span className="main-profile-tweet-name">{displayName}</span></p>
                                      <span className="main-profile-tweet-meta">
                                        @{username}{item.metaLine ? ` • ${item.metaLine}` : ""}
                                      </span>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    className="main-profile-tweet-like-btn"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      openAuthPrompt();
                                    }}
                                    aria-label="Like this post"
                                  >
                                    <Heart size={16} className="main-profile-tweet-like-icon" />
                                  </button>
                                </div>

                                <p className="main-profile-tweet-body">{item.text}</p>

                                {item.mediaUrls.length > 0 ? (
                                  <div className="main-profile-tweet-media-row">
                                    {item.mediaUrls.map((url, index) => (
                                      <div key={`${item.id}-media-${index}`} className="main-profile-tweet-media-item">
                                        <img src={url} alt={`${displayName} shared media ${index + 1}`} />
                                      </div>
                                    ))}
                                  </div>
                                ) : null}

                                <div className="main-profile-tweet-foot">
                                  <span>Public on Rora</span>
                                  <div className="main-profile-tweet-foot-right">
                                    <button
                                      type="button"
                                      className="main-profile-replies-toggle is-clickable"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        openAuthPrompt();
                                      }}
                                    >
                                      {formatCount(item.commentCount)} comments
                                    </button>
                                    <button
                                      type="button"
                                      className="main-profile-replies-toggle is-clickable"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        openAuthPrompt();
                                      }}
                                    >
                                      {formatCount(item.likeCount)} likes
                                    </button>
                                    <button
                                      type="button"
                                      className="main-profile-replies-toggle is-clickable"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        openAuthPrompt();
                                      }}
                                    >
                                      Share
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicProfileAuthPrompt
        open={authPromptOpen}
        onClose={closeAuthPrompt}
        loginHref={loginHref}
        registerHref={registerHref}
        authProviders={authProviders}
        oauthBusy={oauthBusy}
        startOAuth={startOAuth}
      />
    </div>
  );
}

function PublicBoardShareView({
  share,
  copying,
  copyCanonicalLink,
  handleLockedAction,
  loginHref,
  registerHref,
  authProviders,
  oauthBusy,
  startOAuth,
  user,
  openInAppPath,
  navigate,
}) {
  return (
    <>
      <div className="main-share-public-head">
        <span className="main-share-public-kicker">Shared board</span>
        <h1>{share.title || "Shared board on Rora"}</h1>
        <p>{share.description || "Open this shared board on Rora."}</p>
      </div>

      <BoardSharePreview share={share} />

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
  const { type, id } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [share, setShare] = useState(null);
  const [errorState, setErrorState] = useState({ message: "", code: "", status: 0 });
  const [copying, setCopying] = useState(false);
  const [oauthBusy, setOauthBusy] = useState("");
  const [authPromptOpen, setAuthPromptOpen] = useState(false);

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

  const shareType = normalizeShareType(share?.type || type);
  const openInAppPath = useMemo(() => resolveInAppPath(share), [share]);
  const authTargetPath = useMemo(
    () => normalizeNextPath(openInAppPath, "/main/feed") || "/main/feed",
    [openInAppPath]
  );
  const loginHref = useMemo(() => withNextQuery("/login", authTargetPath), [authTargetPath]);
  const registerHref = useMemo(() => withNextQuery("/register", authTargetPath), [authTargetPath]);
  const isProfileShare = shareType === PROFILE_SHARE_TYPE;
  const isImmediateAuthShare = AUTH_GATED_SHARE_TYPES.has(shareType);

  useEffect(() => {
    if (loading || authLoading || !share) return;

    if (isImmediateAuthShare) {
      navigate(user ? authTargetPath : loginHref, { replace: true });
      return;
    }

    if (isProfileShare && user) {
      navigate(authTargetPath, { replace: true });
    }
  }, [
    authLoading,
    authTargetPath,
    isImmediateAuthShare,
    isProfileShare,
    loading,
    loginHref,
    navigate,
    share,
    user,
  ]);

  const startOAuth = useCallback((provider) => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    if (!cleanProvider) return;

    setOauthBusy(cleanProvider);
    const pending = setPendingOAuthIntent({
      provider: cleanProvider,
      intent: "login",
      next: authTargetPath,
    });

    const query = new URLSearchParams({ intent: "login" });
    if (pending?.trace) {
      query.set("trace", pending.trace);
    }
    query.set("next", authTargetPath);
    window.location.href = buildBackendUrl(`/rora/main/auth/${cleanProvider}/start?${query.toString()}`);
  }, [authTargetPath]);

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

  const handleLockedAction = useCallback(() => {
    if (user) {
      navigate(authTargetPath);
      return;
    }
    navigate(loginHref);
  }, [authTargetPath, loginHref, navigate, user]);

  const openAuthPrompt = useCallback(() => {
    setAuthPromptOpen(true);
  }, []);

  const closeAuthPrompt = useCallback(() => {
    setAuthPromptOpen(false);
  }, []);

  if (!loading && !errorState.message && share && isImmediateAuthShare) {
    return <ShareRedirectState copy={user ? "Opening the shared post…" : "Redirecting to Rora login…"} />;
  }

  if (!loading && !errorState.message && share && isProfileShare && user) {
    return <ShareRedirectState copy="Opening this profile in Rora…" />;
  }

  if (!loading && !errorState.message && share && isProfileShare && !user) {
    return (
      <PublicProfileShareView
        share={share}
        loginHref={loginHref}
        registerHref={registerHref}
        authProviders={authProviders}
        oauthBusy={oauthBusy}
        startOAuth={startOAuth}
        authPromptOpen={authPromptOpen}
        openAuthPrompt={openAuthPrompt}
        closeAuthPrompt={closeAuthPrompt}
      />
    );
  }

  return (
    <div
      className="main-share-public-shell"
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
                <button type="button" className="main-share-public-primary" onClick={() => void loadShare()}>
                  Try again
                </button>
                <Link to="/main/feed" className="main-share-public-secondary">
                  Go to Rora
                </Link>
              </div>
            </div>
          ) : share ? (
            <PublicBoardShareView
              share={share}
              copying={copying}
              copyCanonicalLink={copyCanonicalLink}
              handleLockedAction={handleLockedAction}
              loginHref={loginHref}
              registerHref={registerHref}
              authProviders={authProviders}
              oauthBusy={oauthBusy}
              startOAuth={startOAuth}
              user={user}
              openInAppPath={authTargetPath}
              navigate={navigate}
            />
          ) : null}
        </section>
      </div>
    </div>
  );
}
