import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronLeft, ChevronRight, Settings, Settings2, SquarePen } from "lucide-react";
import axios from "../axios.jsx";
import LoadingState from "../components/LoadingState.jsx";
import { MainContext } from "../main/MainContext.jsx";
import { useAuth } from "../useAuth.js";
import { MAIN_TABLET_MEDIA_QUERY } from "../main/utils/tabletMedia.js";
import { getVerseMeta, normalizeVerseKey } from "../main/utils/verseVisuals.js";
import { isComingSoonVerse } from "../main/utils/verseAvailability.js";
import SupportQuickActionButtons from "../main/support/SupportQuickActionButtons.jsx";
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
  const setVerseSettingsOpen = mainContext?.setVerseSettingsOpen;
  const setComposerOpen = mainContext?.setComposerOpen;
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [previewPayload, setPreviewPayload] = useState(null);
  const [isTabletLayout, setIsTabletLayout] = useState(false);
  const [tabletActionsOpen, setTabletActionsOpen] = useState(false);
  const tabletActionsRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mql = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
    const sync = () => setIsTabletLayout(mql.matches);
    sync();
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", sync);
      return () => mql.removeEventListener("change", sync);
    }
    mql.addListener(sync);
    return () => mql.removeListener(sync);
  }, []);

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
  const verseKey = normalizeVerseKey(preview?.verse?.template_key || preview?.verse?.slug || verseName);
  const verseMeta = getVerseMeta(verseKey);
  const isAesthetic = verseKey === "aesthetic" || verseKey === "aesthetics";
  const nativeTitle = isAesthetic ? `✨ ${previewTitle} ✨` : previewTitle;
  const nativeTitleClassName = `${verseMeta?.fontClass || ""}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
  const usesShellBackground = embeddedShell && typeof setVerseShellBackground === "function";
  const isAuthedViewer = !!(user && preview?.viewer?.authenticated);
  const comingSoon = isComingSoonVerse(verseKey);
  const ctaKind = comingSoon ? "coming_soon" : !isAuthedViewer ? "enter" : String(preview?.viewer?.cta || "enter").trim().toLowerCase();
  const ctaLabel = comingSoon
    ? "Coming soon"
    : !isAuthedViewer
      ? "Enter"
      : ctaKind === "join"
        ? "Join Verse"
        : ctaKind === "invite_required"
          ? "Invite required"
          : "Enter Verse";

  const handlePrimaryAction = useCallback(async () => {
    if (!preview?.verse?.slug) return;
    if (comingSoon) return;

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
  }, [comingSoon, ctaKind, loadPreview, navigate, preview, previewTitle, user]);

  useEffect(() => {
    if (!usesShellBackground) return undefined;
    setVerseShellBackground(backgroundImageUrl || null);
    return () => {
      setVerseShellBackground(null);
    };
  }, [backgroundImageUrl, setVerseShellBackground, usesShellBackground]);

  const content = (
    <section className={`main-section main-verses-section main-verse-preview-page${embeddedShell ? " is-shell-embedded" : " is-standalone"}${isTabletLayout ? " is-tablet-layout" : ""}`}>
      {!usesShellBackground && backgroundImageUrl ? (
        <div
          className="main-verse-preview-viewportBg"
          aria-hidden="true"
          style={{ backgroundImage: `url(${backgroundImageUrl})` }}
        />
      ) : null}

      <div className="main-section-head main-verse-hub-head is-preview-mode">
        <h2 className={`main-verse-hub-title is-preview-title ${nativeTitleClassName}`}>{nativeTitle}</h2>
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
                      <div className={`main-myverses-showcaseHeroOverlay${isTabletLayout ? "" : " is-preview-page"}`}>
                        {isTabletLayout ? (
                          <>
                            <div className="main-hero-title-overlay main-myverses-tabletTitleOverlay">
                              <h3 className={nativeTitleClassName}>{nativeTitle}</h3>
                              <button
                                type="button"
                                className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                                onClick={() => void handlePrimaryAction()}
                                disabled={joining || comingSoon || ctaKind === "invite_required"}
                              >
                                {joining ? "Joining..." : ctaLabel}
                              </button>
                            </div>
                            <aside className="main-hero-description-overlay main-myverses-tabletStatsOverlay">
                              {previewTagline ? <p className="main-myverses-tabletTagline">{previewTagline}</p> : null}
                              <p className="main-myverses-tabletDescription">{previewDescription}</p>
                              <div className="main-hero-description-stats main-myverses-tabletStatsList">
                                {previewStats.map((row) => (
                                  <p key={`${row.id}-${row.label}`}>
                                    <span>{row.label}</span>
                                    <strong>{row.value}</strong>
                                  </p>
                                ))}
                              </div>
                            </aside>
                          </>
                        ) : (
                          <div className="main-myverses-showcaseHeroActionRow">
                            <button
                              type="button"
                              className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                              onClick={() => void handlePrimaryAction()}
                              disabled={joining || comingSoon || ctaKind === "invite_required"}
                            >
                              {joining ? "Joining..." : ctaLabel}
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  </div>
                </div>

                {!isTabletLayout ? (
                  <aside className="main-myverses-showcaseRail is-preview-page">
                    <article className="main-myverses-showcaseInfoCard is-preview-page">
                      <span className="main-myverses-showcaseLabel">Verse details</span>
                      <div className="main-myverses-showcaseInfoHead">
                        <h3 className={nativeTitleClassName}>{nativeTitle}</h3>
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
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}

      {isTabletLayout ? (
        <div
          ref={tabletActionsRef}
          className={`main-verses-tablet-actions-shell${tabletActionsOpen ? " is-open" : ""}`}
        >
          <div className={`main-verses-tablet-actions-panel${tabletActionsOpen ? " is-open" : ""}`} aria-hidden={!tabletActionsOpen}>
            <button
              type="button"
              className="main-verses-tablet-actions-close"
              onClick={() => setTabletActionsOpen(false)}
              aria-label="Close actions"
            >
              <ChevronRight size={16} />
            </button>
            <div className="main-verses-tablet-actions-pill" role="menu" aria-label="Preview tablet actions">
              {setComposerOpen ? (
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    setComposerOpen(true);
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Create on Main"
                  title="Create on Main"
                >
                  <SquarePen size={15} />
                </button>
              ) : null}
              {setVerseSettingsOpen ? (
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    setVerseSettingsOpen((v) => !v);
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Verse settings"
                  title="Verse settings"
                >
                  <Settings2 size={16} />
                </button>
              ) : null}
              <button
                type="button"
                className="main-circle-btn"
                onClick={() => {
                  navigate("/settings");
                  setTabletActionsOpen(false);
                }}
                aria-label="Main settings"
                title="Main settings"
              >
                <Settings size={16} />
              </button>
              <SupportQuickActionButtons onAfterAction={() => setTabletActionsOpen(false)} />
            </div>
          </div>
          <button
            type="button"
            className={`main-verses-tablet-actions-fab${tabletActionsOpen ? " is-hidden" : ""}`}
            onClick={() => setTabletActionsOpen(true)}
            aria-label="Open actions"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
      ) : null}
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
