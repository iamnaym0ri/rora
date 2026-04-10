import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import LoadingState from "../components/LoadingState.jsx";
import { MainContext } from "../main/MainContext.jsx";
import { useAuth } from "../useAuth.js";
import "../main/main.css";

function formatCount(value) {
  const next = Number(value || 0);
  if (!Number.isFinite(next) || next <= 0) return "0";
  return new Intl.NumberFormat().format(next);
}

function formatActivity(value) {
  if (!value) return "No recent activity yet.";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recent activity unavailable.";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function resolvePreviewStats(payload) {
  const stats = Array.isArray(payload?.showcase?.stats) ? payload.showcase.stats : [];
  if (stats.length > 0) return stats;
  return [
    { id: "members", label: "Members", value: formatCount(payload?.stats?.memberCount) },
    { id: "rooms", label: "Rooms", value: formatCount(payload?.stats?.roomCount) },
    { id: "likes", label: "Public likes", value: formatCount(payload?.stats?.likeCount) },
    { id: "activity", label: "Activity", value: formatActivity(payload?.stats?.lastActivityAt) },
  ];
}

export default function VersePreviewPage({ embeddedShell = false }) {
  const navigate = useNavigate();
  const { verseName } = useParams();
  const { user } = useAuth();
  const mainContext = useContext(MainContext);
  const setVerseShellBackground = mainContext?.setVerseShellBackground;
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [previewPayload, setPreviewPayload] = useState(null);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(`/verses/preview/${encodeURIComponent(String(verseName || "").trim())}`);
      setPreviewPayload(response.data || null);
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || "Could not load this verse preview.");
      setPreviewPayload(null);
    } finally {
      setLoading(false);
    }
  }, [verseName]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const preview = previewPayload;
  const previewTitle = String(
    preview?.showcase?.title
    || preview?.verse?.name
    || preview?.verse?.slug
    || "Verse"
  ).trim();
  const previewTagline = String(preview?.showcase?.tagline || "").trim();
  const previewDescription = String(
    preview?.showcase?.description || "Verse description unavailable."
  ).trim();
  const backgroundImageUrl = String(
    preview?.showcase?.backgroundImageUrl
    || preview?.showcase?.heroImageUrl
    || ""
  ).trim();
  const heroImageUrl = String(preview?.showcase?.heroImageUrl || "").trim();
  const previewStats = useMemo(() => resolvePreviewStats(preview), [preview]);
  const usesShellBackground = embeddedShell && typeof setVerseShellBackground === "function";
  const isAuthedViewer = !!(user && preview?.viewer?.authenticated);
  const ctaKind = !isAuthedViewer ? "enter" : String(preview?.viewer?.cta || "enter").trim().toLowerCase();
  const ctaLabel = !isAuthedViewer
    ? "Enter"
    : ctaKind === "join"
      ? "Join Verse"
      : ctaKind === "invite_required"
        ? "Invite required"
        : "Enter Verse";

  const handlePrimaryAction = useCallback(async () => {
    if (!preview?.verse?.slug) return;

    if (!user) {
      navigate("/login");
      return;
    }

    if (ctaKind === "invite_required") {
      toast.error("This verse is invite-only.");
      return;
    }

    if (ctaKind === "join") {
      setJoining(true);
      try {
        if (preview?.verse?.is_predefined) {
          const response = await axios.post("/rora/main/verses/join", {
            verseType: preview.verse.template_key,
          });
          const alreadyJoined = response?.data?.alreadyJoined === true;
          toast.success(
            alreadyJoined
              ? `Already joined ${previewTitle}.`
              : `You are now a member of ${previewTitle}.`
          );
        } else {
          await axios.post(`/verses/enter/${preview.verse.verse_id}`, {
            verseName: preview.verse.slug,
          });
          toast.success(`You are now a member of ${previewTitle}.`);
        }
        await loadPreview();
      } catch (err) {
        toast.error(err?.response?.data?.message || err?.response?.data?.error || "Failed to join verse.");
      } finally {
        setJoining(false);
      }
      return;
    }

    navigate(`/verse/${encodeURIComponent(preview.verse.slug)}/feed`);
  }, [ctaKind, loadPreview, navigate, preview, previewTitle, user]);

  useEffect(() => {
    if (!usesShellBackground) return undefined;
    setVerseShellBackground(backgroundImageUrl || null);
    return () => {
      setVerseShellBackground(null);
    };
  }, [backgroundImageUrl, setVerseShellBackground, usesShellBackground]);

  const content = (
    <section className={`main-section main-verses-section main-verse-preview-page${embeddedShell ? " is-shell-embedded" : " is-standalone"}`}>
      {!usesShellBackground && backgroundImageUrl ? (
        <div
          className="main-verse-preview-viewportBg"
          aria-hidden="true"
          style={{ backgroundImage: `url(${backgroundImageUrl})` }}
        />
      ) : null}

      <div className="main-section-head main-verse-hub-head is-preview-mode">
        <h2 className="main-verse-hub-title is-preview-title">{previewTitle}</h2>
      </div>

      {loading ? (
        <div className="main-empty-state">
          <LoadingState />
        </div>
      ) : error ? (
        <div className="main-empty-state is-error">
          <p>{error}</p>
          <button type="button" onClick={() => void loadPreview()}>Retry</button>
        </div>
      ) : (
        <div className="main-verse-preview-showcaseWrap">
          <div className="main-myverses-panel main-verse-preview-panel">
            <div className="main-myverses-group main-verse-preview-group">
              <div className="main-myverses-showcaseGrid is-preview-page">
                <div className="main-verse-hero-column is-owned-showcase is-preview-page">
                  <div className="main-hero-shell">
                    <article className="main-hero-box is-owned-showcase is-preview-page">
                      {heroImageUrl ? (
                        <span
                          className="main-hero-media-layer is-current is-visible"
                          style={{ backgroundImage: `url(${heroImageUrl})` }}
                        />
                      ) : null}
                      <span className="main-myverses-showcaseHeroShade" />
                      <div className="main-myverses-showcaseHeroOverlay is-preview-page">
                        <div className="main-myverses-showcaseHeroActionRow">
                          <button
                            type="button"
                            className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                            onClick={() => void handlePrimaryAction()}
                            disabled={joining || ctaKind === "invite_required"}
                          >
                            {joining ? "Joining..." : ctaLabel}
                          </button>
                        </div>
                      </div>
                    </article>
                  </div>
                </div>

                <aside className="main-myverses-showcaseRail is-preview-page">
                  <article className="main-myverses-showcaseInfoCard is-preview-page">
                    <span className="main-myverses-showcaseLabel">Verse details</span>
                    <div className="main-myverses-showcaseInfoHead">
                      <h3>{previewTitle}</h3>
                      {previewTagline ? <p>{previewTagline}</p> : null}
                    </div>
                    <p className="main-myverses-showcaseDescription">{previewDescription}</p>
                    <div className="main-myverses-showcaseStatsBlock">
                      <span className="main-myverses-showcaseSubLabel">Stats</span>
                      <div className="main-myverses-showcaseStats">
                        {previewStats.map((row) => (
                          <p key={`${row.id}-${row.label}`}>
                            <span>{row.label}</span>
                            <strong>{row.value}</strong>
                          </p>
                        ))}
                      </div>
                    </div>
                  </article>
                </aside>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );

  if (embeddedShell) {
    return content;
  }

  return (
    <div className="main-verse-preview-standalone">
      {content}
    </div>
  );
}
