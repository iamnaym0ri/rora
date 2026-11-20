import { verseEntryIdentity } from "../verses/verseEntryPresentation.js";
import { verseDisplayName, verseDescription } from '../main/utils/verseDisplay.js';
import { verseTitlePresentation } from '../main/utils/verseCardData.js';
import { AnonymousAuthorEditor } from '../main/engagement/VerseOwnerControls.jsx';
import roraStar from '../assets/star.png';
import { confirmRora, failRora } from '../platform/confirmRora.js';
import useVerseJoinState from '../main/verses/useVerseJoinState.js';
import useVerseIdentity from '../main/engagement/useVerseIdentity.js';
import MainSurfaceModal from '../main/components/MainSurfaceModal.jsx';
// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: shared core (cleanly branched on `is_predefined`)
// Policy: Public preview/router. Branches join action between `/rora/main/verses/join` (predefined) and `/verses/enter/${verse_id}` (self-verse) on `preview.verse.is_predefined`. Canonical example of frontend boundary awareness.
// Future-phase repair: none anticipated.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
import useDismissLayer from "../platform/useDismissLayer.js";

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import FoundingBadge from "../components/FoundingBadge.jsx";
import { foundingAtOf } from "../components/foundingMarker.js";
import { createPortal } from "react-dom";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import toast from "react-hot-toast";
import { BookOpen, ChevronLeft, ChevronRight, Settings, Settings2, X } from "lucide-react";
import axios from "../axios.jsx";
import LoadingState from "../components/LoadingState.jsx";
import ProtectedImage from "../components/media/ProtectedImage.jsx";
import { useProtectedMedia } from "../platform/useProtectedMedia.js";
import { resolveMediaUrl } from "../blocks/features/showcase/showcaseMedia.js";
import { MainContext } from "../main/MainContext.jsx";
import { useAuth } from "../useAuth.js";
import { getCurrentClientPath, withNextQuery } from "../main/utils/authNext.js";
// Width alone decides the preview's shape. `MAIN_TABLET_MEDIA_QUERY` also
// requires a coarse pointer, and a tablet that reports a fine one then fell
// through to the DESKTOP rail: an always-open panel pinned to the right edge,
// with no button and no way to dismiss it. The preview must look the same on a
// given screen size however the person arrived and whatever they point with.
const PREVIEW_OVERLAY_MEDIA_QUERY = "(min-width: 600px) and (max-width: 1399.98px)";
import { getVerseMeta, normalizeVerseKey } from "../main/utils/verseVisuals.js";
import { VERSE_RICH_DESCRIPTIONS } from "../main/contracts/verseMetadata.js";
import { isComingSoonVerse } from "../main/utils/verseAvailability.js";
import { resolveVersePreviewReturn } from "../main/utils/versePreviewRoute.js";
import { deepLinkDestinationState, rememberDeepLinkOrigin } from "../main/utils/deepLinkReturn.js";
import { pendingPostEntryFor, readPendingPostEntry } from "../main/messages/lib/sharedPostEnter.js";
import SupportQuickActionButtons from "../main/support/SupportQuickActionButtons.jsx";
import useMobileViewport from "../main/mobile/useMobileViewport.js";
import { useSwipeBack } from "../main/mobile/swipeGestures.js";
import useBodyScrollLock from "../main/mobile/useBodyScrollLock.js";
import { MobileBottomSheet } from "../main/mobile/MobileOverlayPrimitives.jsx";
import VerseEngagementActions from "../main/engagement/VerseEngagementActions.jsx";
import VerseHeroLikeArea from "../main/engagement/VerseHeroLikeArea.jsx";
import "../main/main.css";

// Phone overlays must escape the section's `contain: layout paint` trap, so the
// embedded preview's details sheet portals up to the shell root — same pattern
// as the profile edit overlay / ShareSheetModal (see phone-overlay-fixed-trap).
function PhoneOverlayPortal({ enabled, children }) {
  if (!enabled || typeof document === "undefined") return children;
  const mountNode =
    document.querySelector(".main-shell-root.is-phone") ||
    document.querySelector(".main-shell-root") ||
    document.body;
  return mountNode ? createPortal(children, mountNode) : children;
}

function formatCount(value) {
  const next = Number(value || 0);
  if (!Number.isFinite(next) || next <= 0) return "0";
  return new Intl.NumberFormat().format(next);
}

function PreviewCreatorAvatar({ author }) {
  const [decodeFailed, setDecodeFailed] = useState(false);
  if (author.kind === 'rora' || author.displayName === 'Rora' && author.userId == null && !author.anonymous) return <img src={roraStar} className="main-verse-preview-authorAvatar" alt="Rora" />;
  const src = typeof author.avatarUrl === "string" ? author.avatarUrl : "";
  // The preview projects the creator's permitted Main profile picture. Keep
  // that identity and use the same protected delivery as other Main avatars.
  // A successful fetch can still contain undecodable bytes.
  if (!src || decodeFailed) {
    return (
      <span className="main-verse-preview-authorAvatar" aria-hidden="true">
        {author.anonymous ? null : String(author.displayName || author.username || "A").charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <ProtectedImage
      src={src}
      alt=""
      className="main-verse-preview-authorAvatar"
      loading="lazy"
      onError={() => setDecodeFailed(true)}
    />
  );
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

function formatProductLabel(value) {
  return String(value || "unknown").replaceAll("_", " ");
}

function summarizePolicy(policy) {
  const entries = Object.entries(policy || {}).slice(0, 3);
  if (!entries.length) return "policy details unavailable";
  return entries
    .map(([key, value]) => {
      const rendered = Array.isArray(value) ? value.join(", ") : typeof value === "boolean" ? (value ? "yes" : "no") : value == null ? "none" : String(value);
      return `${key}: ${rendered}`;
    })
    .join("; ");
}

function resolvePreviewStats(payload) {
  if (payload?.access === "catalog") return [];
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
  const location = useLocation();
  const { verseName } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  // The invite that authorises entry, when the visitor arrived from
  // `/join/:token`. It is the difference between an invite-only Verse showing a
  // disabled "Invite required" button and showing a working one — the preview
  // requires membership or a valid invitation for a nonpublic Verse.
  const inviteToken = String(searchParams.get("invite") || "").trim();
  // Who sent them here. Carried into the JOIN, not claimed on arrival: a code
  // claimed on arrival would credit everyone who opened the preview and left,
  // which is a page view rather than a referral.
  const referralCode = String(searchParams.get("ref") || "").trim();
  const mainContext = useContext(MainContext);
  const setVerseShellBackground = mainContext?.setVerseShellBackground;
  const setVerseSettingsOpen = mainContext?.setVerseSettingsOpen;
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [cancelRequestOpen, setCancelRequestOpen] = useState(false);
  const primaryBusyRef = useRef(false);
  const [error, setError] = useState("");
  const [previewPayload, setPreviewPayload] = useState(null);
  useEffect(() => {
    const state = location.state;
    if (loading || !state?.nativeLinkToken || state.nativeShareType !== 'verse') return;
    const frame = requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('rora:share-destination-ready', {
      detail: { token: state.nativeLinkToken, type: 'verse', id: state.nativeShareId, ...(error ? { error } : {}) },
    })));
    return () => cancelAnimationFrame(frame);
  }, [loading, error, location.state]);
  const previewRequestRef = useRef(0);
  const previewScope = `${user?.id || "anonymous"}:${verseName || ""}:${inviteToken || ""}`;
  const previewScopeRef = useRef(previewScope);
  previewScopeRef.current = previewScope;
  const [isTabletLayout, setIsTabletLayout] = useState(false);
  const [tabletActionsOpen, setTabletActionsOpen] = useState(false);
  const { isPhone } = useMobileViewport();
  // Phone-only: the verse-details panel is a bottom sheet that covers the
  // section nav when open (pure black, top z-index) and slides fully away when
  // swiped down, leaving only the hero + nav. The book button reopens it.
  // Closed on arrival. It used to open over the hero on every phone visit, so
  // the first thing a preview showed was a wall of stats.
  const [previewDrawerOpen, setPreviewDrawerOpen] = useState(false);
  const [previewRailPage, setPreviewRailPage] = useState("details");
  // Real-modal contract for the STANDALONE (logged-out) render only — there the
  // details panel is the bespoke drawer and needs its own scroll-lock. In the
  // embedded render the shared MobileBottomSheet handles scroll-lock itself.
  // Phones and tablets both put the details in an overlay behind a button; only
  // a desktop has the width to keep a rail beside the hero. The tablet used to
  // float two always-open panels ON the hero instead, which covered the very
  // picture the page exists to show.
  const overlayDetails = isPhone || isTabletLayout;
  // The shared bottom sheet's CSS lives under `.main-shell-root.is-phone` inside
  // a 599.98px media query, so it is a PHONE primitive: rendering it on a tablet
  // produces an unstyled, invisible panel. Tablets take the drawer path below,
  // which is the same details body in a tablet-scoped overlay.
  const useDetailsSheet = isPhone && embeddedShell;
  // The standalone phone drawer is hand-rolled; the embedded one is a sheet
  // primitive that registers itself. Either way one back press closes it.
  useDismissLayer(isPhone && previewDrawerOpen && !useDetailsSheet, () => setPreviewDrawerOpen(false));
  useBodyScrollLock(overlayDetails && !embeddedShell && previewDrawerOpen);
  const tabletActionsRef = useRef(null);
  const previewDrawerDragRef = useRef(null);
  const previewSectionRef = useRef(null);

  const returnFromPreview = useCallback(() => {
    if (!embeddedShell && !location.state?.versePreviewOrigin && window.history.length > 1) {
      navigate(-1);
      return;
    }
    const destination = resolveVersePreviewReturn(location.state);
    navigate(destination.to, {
      replace: destination.replace,
      state: destination.state,
    });
  }, [embeddedShell, location.state, navigate]);

  // Swipe DOWN on the drawer handle closes it (book button reopens).
  const onPreviewDrawerTouchStart = useCallback((event) => {
    previewDrawerDragRef.current = { y: event.touches?.[0]?.clientY ?? 0 };
  }, []);
  const onPreviewDrawerTouchEnd = useCallback((event) => {
    const start = previewDrawerDragRef.current;
    previewDrawerDragRef.current = null;
    const touch = event.changedTouches?.[0];
    if (!start || !touch) return;
    const deltaY = touch.clientY - start.y;
    if (deltaY > 64) setPreviewDrawerOpen(false);
    else if (deltaY < -48) setPreviewDrawerOpen(true);
  }, []);

  // Swipe RIGHT from the left edge of the preview returns to the surface that opened it
  // (the app-wide swipe back).
  useSwipeBack({ enabled: isPhone, element: previewSectionRef, onBack: returnFromPreview });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mql = window.matchMedia(PREVIEW_OVERLAY_MEDIA_QUERY);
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
    const request = ++previewRequestRef.current;
    const scope = previewScope;
    const current = () => request === previewRequestRef.current && scope === previewScopeRef.current;
    setPreviewPayload(null);
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(`/verses/preview/${encodeURIComponent(String(verseName || "").trim())}`, { headers: inviteToken ? { "X-Verse-Invite": inviteToken } : {} });
      if (current()) setPreviewPayload({...response.data, requestScope: scope});
    } catch (err) {
      if (!current()) return;
      setError(err?.response?.data?.message || err?.response?.data?.error || "Could not load this verse preview.");
      setPreviewPayload(null);
    } finally {
      if (current()) setLoading(false);
    }
  }, [verseName, inviteToken, previewScope]);

  useEffect(() => {
    void loadPreview();
    return () => { previewRequestRef.current += 1; };
  }, [loadPreview]);

  useEffect(() => {
    setPreviewRailPage("details");
    setCancelRequestOpen(false);
  }, [verseName]);

  const preview = previewPayload?.requestScope === previewScope ? previewPayload : null;
  const catalogPreview = preview?.access === 'catalog';
  const join = useVerseJoinState(preview?.verse?.verse_id, user?.id);
  const identityVerse = useVerseIdentity(preview ? { ...preview.verse, identity: preview.identity } : null, user?.id);
  const isDormant = String(preview?.verse?.status || "").trim().toLowerCase() === "dormant";
  // Release 2.2.19 (owner item 13): the Verse card's stats, double tap, comments and share on the hero. Only inside the
  // shell (a signed-out preview has no engagement host) and never for a dormant Verse (the engagement read omits it).
  const heroEngagementId = embeddedShell && !isDormant ? preview?.verse?.verse_id : null;
  const dormantKind = String(preview?.lifecycle?.kind || "deactivation").trim().toLowerCase();
  const dormantCopy = dormantKind === "deletion"
    ? "The owner deleted or scheduled deletion of their account and may not return. This Verse and its data are being kept dormant. Members will be notified if it reopens."
    : "The owner has gone dormant and will be back soon. This Verse is unavailable for now, and members will be notified when it reopens.";
  const previewTitle = verseDisplayName({ ...identityVerse, name: preview?.verse?.name || preview?.showcase?.title });
  const previewTagline = String(preview?.showcase?.tagline || "").trim();
  // Prefer the shared long-form description for predefined verses so this
  // overlay matches the Verse Hub showcase card (both pull from
  // VERSE_RICH_DESCRIPTIONS). Self/custom verses keep their own backend copy.
  const previewVerseKey = normalizeVerseKey(
    preview?.verse?.template_key || preview?.verse?.slug || verseName
  );
  const previewDescription = verseDescription({ ...identityVerse, description: preview?.showcase?.description || preview?.verse?.description }, VERSE_RICH_DESCRIPTIONS);
  const previewAuthor = preview?.author && typeof preview.author === "object" ? preview.author : null;
  const backgroundImageUrl = String(
    preview?.showcase?.backgroundImageUrl
    || preview?.showcase?.heroImageUrl
    || ""
  ).trim();
  const heroImageUrl = String(preview?.showcase?.heroImageUrl || "").trim();
  const backgroundImagePosition = String(preview?.showcase?.backgroundImagePosition || "50% 50%").trim();
  const heroImagePosition = String(preview?.showcase?.heroImagePosition || "50% 50%").trim();
  // Release 2.2.19l (owner: "check that art.my shows its hero and background in preview"). A listed invite-only
  // Verse's pictures are API routes a non-member may read with their session (2.2.19k S4). A CSS url() cannot send
  // the session, and in the app a relative route resolved against the app's own origin, so the preview drew black.
  // Both pictures now draw through the protected-media loader the Hub cards use (VerseHeroBackdrop); on the web it
  // is the plain API URL.
  const heroMedia = useProtectedMedia(heroImageUrl ? resolveMediaUrl(heroImageUrl) : "");
  const backgroundMedia = useProtectedMedia(backgroundImageUrl ? resolveMediaUrl(backgroundImageUrl) : "");
  const heroDrawUrl = heroImageUrl && heroMedia.state === "ready" ? heroMedia.url : "";
  const backgroundDrawUrl = backgroundImageUrl && backgroundMedia.state === "ready" ? backgroundMedia.url : "";
  const previewStats = useMemo(() => resolvePreviewStats(preview), [preview]);
  const previewDefaultSurface = String(preview?.product?.defaultSurface || "feed").trim() || "feed";
  const previewArchetype = String(preview?.product?.archetype || "").trim();
  const previewStyleProfile = String(preview?.product?.styleProfile || "").trim();
  const previewProduct = preview?.product || {};
  const previewCapabilities = useMemo(() => (
    Object.entries(previewProduct.capabilities || {})
      .filter(([, value]) => value === true)
      .map(([key]) => key)
  ), [previewProduct.capabilities]);
  const previewSupportServices = useMemo(
    () => (Array.isArray(previewProduct.supportAttachment?.services) ? previewProduct.supportAttachment.services : []),
    [previewProduct.supportAttachment?.services],
  );
  const attachedSupport = previewSupportServices.filter((service) => service.attached === true);
  const requiredSupport = previewSupportServices.filter((service) => service.roraAuthority === "required");
  const ownerSupport = previewSupportServices.filter((service) => ["toggle", "request", "configure"].includes(service.ownerInteraction));
  const futureSupport = previewSupportServices.filter((service) => ["future", "unavailable"].includes(service.implementationStatus) || service.serviceState === "future" || service.serviceState === "unavailable");
  const previewBehaviors = Array.isArray(previewProduct.behaviors) ? previewProduct.behaviors : [];
  const previewRegionPolicy = previewProduct.regionPolicy || null;
  const verseKey = previewVerseKey;
  const verseMeta = getVerseMeta(verseKey);
  const isAesthetic = verseKey === "aesthetic" || verseKey === "aesthetics";
  const nativeTitle = isAesthetic ? `✨ ${previewTitle} ✨` : previewTitle;
  const nativeTitlePresentation = verseTitlePresentation({ meta: verseMeta, payload: { recipeKey: preview?.verse?.recipe_key || preview?.product?.recipeKey, identity: identityVerse?.identity || preview?.identity } });
  const nativeTitleClassName = `${nativeTitlePresentation.className}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
  const usesShellBackground = embeddedShell && typeof setVerseShellBackground === "function";
  const isAuthedViewer = !!(user && preview?.viewer?.authenticated);
  const viewerJoinState = join.state?.joinState || preview?.viewer?.joinState;
  const comingSoon = viewerJoinState === 'in_development'
    || (join.state || preview?.viewer)?.inDevelopment || isComingSoonVerse(verseKey);
  const fallbackCta = String(preview?.viewer?.cta || "enter").toLowerCase();
  const member = viewerJoinState === 'member'
    || (!viewerJoinState && fallbackCta === 'enter' && isAuthedViewer);
  const joinState = viewerJoinState || (member ? 'member' : comingSoon ? 'in_development'
    : fallbackCta === 'join' ? 'joinable' : 'requestable');
  // Existing invitation tokens retain their separate authorized acceptance path.
  const ctaKind = inviteToken && fallbackCta === 'invite_required' && !member ? 'accept_invite' : joinState;
  const ctaRefused = comingSoon || ctaKind === 'locked';
  const ctaLabel = isDormant ? 'Verse unavailable' : member ? 'Enter'
    : ctaKind === 'accept_invite' ? 'Accept invite'
    : ctaKind === 'requested' ? 'Request sent'
    : ctaKind === 'requestable' ? 'Request to join' : 'Join';
  const ctaCaption = isDormant ? 'This Verse is dormant.' : '';
  const ctaDisabled = joining || join.busy || isDormant;

  // Release 2.2.19c (owner): a preview opened from a DM's shared post keeps that post (SharedFeedPost's Enter). Joining
  // and entering, or entering, this Verse from here lands on the post, and the Verse's Back returns to the conversation.
  // The post lives only in this page's navigation state, so leaving the preview without entering cancels it.
  const pendingPostEntry = useMemo(() => readPendingPostEntry(location.state), [location.state]);
  const enterVerse = useCallback((slug, surface) => {
    const verseEntry = slug === preview?.verse?.slug ? verseEntryIdentity({
      ...preview.verse, identity: preview.identity, recipeKey: preview.verse.recipe_key || preview.product?.recipeKey,
    }) : null;
    const kept = pendingPostEntryFor(pendingPostEntry, slug);
    if (kept) {
      const origin = kept.origin ? rememberDeepLinkOrigin(kept.origin) : null;
      navigate(kept.path, { state: deepLinkDestinationState(origin, { verseEntry }) });
      return;
    }
    navigate(`/verse/${encodeURIComponent(slug)}/${surface || previewDefaultSurface}`, { state: { verseEntry } });
  }, [navigate, pendingPostEntry, previewDefaultSurface, preview]);

  const handlePrimaryAction = useCallback(async () => {
    if (!preview?.verse?.slug) return;
    if (isDormant || primaryBusyRef.current || join.busy) return;
    if (comingSoon) { failRora('This verse is in development. Coming soon.'); return; }
    if (ctaKind === 'locked') { failRora('This verse is locked'); return; }

    // Carry the destination through auth. This used to be a bare
    // `navigate("/login")`, which drops whatever the visitor was looking at and
    // lands them on the feed — the same deep-link hole `/join/:token` had. The
    // current path (invite token and all) rides on `?next=`, which Login and
    // Register both already honour.
    if (!user) {
      navigate(withNextQuery("/login", getCurrentClientPath()));
      return;
    }

    // The invited arm. `POST /verses/join/:token` is the authority: it validates
    // the token, records the use, and creates the membership — the same call the
    // invite route makes, so an invite behaves identically wherever it is taken.
    if (ctaKind === "accept_invite") {
      primaryBusyRef.current = true;
      setJoining(true);
      try {
        const response = await axios.post(`/verses/join/${encodeURIComponent(inviteToken)}`);
        const joined = response?.data?.verse || null;
        confirmRora('Joined', { celebrate: true });
        if (joined?.slug) {
          enterVerse(joined.slug, null);
          return;
        }
        await loadPreview();
      } catch (err) {
        toast.error(
          err?.response?.data?.error
          || err?.response?.data?.message
          || "This invite could not be used."
        );
      } finally {
        primaryBusyRef.current = false;
        setJoining(false);
      }
      return;
    }

    if (ctaKind === 'requested') { setCancelRequestOpen(true); return; }
    if (ctaKind === 'requestable') {
      try { await join.change('request'); }
      catch (err) { failRora(err?.response?.data?.error || 'Could not confirm your request. Try again to check.'); }
      return;
    }

    if (ctaKind === "joinable") {
      primaryBusyRef.current = true;
      setJoining(true);
      try {
        if (preview?.verse?.is_predefined) {
          const response = await axios.post("/rora/main/verses/join", {
            verseType: preview.verse.template_key,
          });
          const alreadyJoined = response?.data?.alreadyJoined === true;
          confirmRora(alreadyJoined ? 'Already joined' : 'Joined', { celebrate: !alreadyJoined });
        } else {
          await axios.post(`/verses/enter/${preview.verse.verse_id}`, {
            verseName: preview.verse.slug,
            // Ignored by the server unless it names a live code for THIS
            // Verse and the joiner is not the referrer.
            ...(referralCode ? { referralCode } : {}),
          });
          confirmRora('Joined', { celebrate: true });
        }
        enterVerse(preview.verse.slug, previewDefaultSurface);
      } catch (err) {
        toast.error(err?.response?.data?.message || err?.response?.data?.error || "Failed to join verse.");
      } finally {
        primaryBusyRef.current = false;
        setJoining(false);
      }
      return;
    }

    enterVerse(preview.verse.slug, previewDefaultSurface);
  }, [comingSoon, ctaKind, enterVerse, inviteToken, isDormant, join, loadPreview, navigate, preview, previewDefaultSurface, referralCode, user]);

  useEffect(() => {
    if (!usesShellBackground) return undefined;
    setVerseShellBackground(backgroundDrawUrl || null);
    return () => {
      setVerseShellBackground(null);
    };
  }, [backgroundDrawUrl, setVerseShellBackground, usesShellBackground]);

  // Embedded phone render uses the shared MobileBottomSheet primitive (portaled
  // to the shell root) so the details panel has the exact same render behaviour
  // and UX as every other main bottom sheet. The standalone (logged-out) render
  // has no `.main-shell-root` scope for that primitive's CSS, so it keeps the
  // self-scoped bespoke drawer (which mirrors the same glass skin).

  const previewAuthorBlock = previewAuthor ? (
    <section className="main-verse-preview-author" aria-label="Verse author">
      <PreviewCreatorAvatar
        key={`${previewScope}:${previewAuthor.userId}:${previewAuthor.avatarUrl}`}
        author={previewAuthor}
      />
      <div>
        <small>Verse author</small>
        {previewAuthor.username && previewAuthor.userId && !previewAuthor.anonymous && previewAuthor.tappable !== false ? (
          <button
            type="button"
            onClick={() => navigate(`/profile/${encodeURIComponent(previewAuthor.username)}`)}
          >
            {previewAuthor.displayName || previewAuthor.username}
          </button>
        ) : (
          <strong>{previewAuthor.displayName || "Verse author"}</strong>
        )}
        {previewAuthor.description ? <p>{previewAuthor.description}</p> : null}
      </div>
      <AnonymousAuthorEditor verseId={preview?.verse?.verse_id} editable={preview?.anonymousAuthor?.editable === true} />
    </section>
  ) : null;

  // Shared details body — used by both the desktop/standalone aside and the
  // embedded phone bottom sheet. On phone the label + title are gated off
  // because they live in the sheet/drawer header instead.
  const previewInfoCard = (
    <article className="main-myverses-showcaseInfoCard is-preview-page">
      {!overlayDetails ? <span className="main-myverses-showcaseLabel">Verse details</span> : null}
      <div className="main-myverses-showcaseInfoHead">
        {!overlayDetails ? <h3 className={nativeTitleClassName} style={nativeTitlePresentation.style}>{previewTitle}</h3> : null}
        {previewTagline ? <p>{previewTagline}</p> : null}
      </div>
      <p className="main-myverses-showcaseDescription">{previewDescription}</p>
      {previewAuthorBlock}
      {!catalogPreview && (previewArchetype || previewStyleProfile) ? (
        <div className="main-myverses-showcaseStatsBlock">
          <span className="main-myverses-showcaseSubLabel">Product posture</span>
          <div className="main-myverses-showcaseStats">
            {previewArchetype ? (
              <p>
                <span>Archetype</span>
                <strong>{previewArchetype.replaceAll("_", " ")}</strong>
              </p>
            ) : null}
            {previewStyleProfile ? (
              <p>
                <span>Style</span>
                <strong>{previewStyleProfile.replaceAll("_", " ")}</strong>
              </p>
            ) : null}
            <p>
              <span>Home</span>
              <strong>{previewDefaultSurface}</strong>
            </p>
          </div>
        </div>
      ) : null}
      {previewStats.length > 0 ? <div className="main-myverses-showcaseStatsBlock">
        <span className="main-myverses-showcaseSubLabel">Stats</span>
        <div className="main-myverses-showcaseStats">
          {previewStats.map((row) => (
            <p key={`${row.id}-${row.label}`}>
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </p>
          ))}
        </div>
      </div> : null}
    </article>
  );

  const previewProductCards = (
    <>
      <article className="main-verse-preview-productCard">
        <span className="main-myverses-showcaseSubLabel">Domain structure</span>
        <div className="main-myverses-showcaseStats">
          <p><span>Block mode</span><strong>{formatProductLabel(previewProduct.blockMode)}</strong></p>
          <p><span>Type</span><strong>{formatProductLabel(previewProduct.verseTypeLiteral)}</strong></p>
          <p><span>Region policy</span><strong>{formatProductLabel(previewRegionPolicy?.layout || previewRegionPolicy?.id || previewRegionPolicy?.kind)}</strong></p>
          <p><span>Surfaces</span><strong>{Array.isArray(previewProduct.surfaces) ? previewProduct.surfaces.length : 0}</strong></p>
        </div>
        <div className="main-verse-preview-chipRow">
          {previewCapabilities.slice(0, 6).map((capability) => (
            <span key={capability} className="main-verse-preview-chip">{formatProductLabel(capability)}</span>
          ))}
          {!previewCapabilities.length ? <span className="main-verse-preview-chip is-muted">No optional capabilities</span> : null}
        </div>
      </article>

      <article className="main-verse-preview-productCard">
        <span className="main-myverses-showcaseSubLabel">Rora support</span>
        <div className="main-myverses-showcaseStats">
          <p><span>Attached</span><strong>{attachedSupport.length}</strong></p>
          <p><span>Required</span><strong>{requiredSupport.length}</strong></p>
          <p><span>Owner-actionable</span><strong>{ownerSupport.length}</strong></p>
          <p><span>Future/unavailable</span><strong>{futureSupport.length}</strong></p>
        </div>
        <div className="main-verse-preview-chipRow">
          {attachedSupport.slice(0, 5).map((service) => (
            <span key={service.id} className="main-verse-preview-chip">{service.label}</span>
          ))}
          {futureSupport.length ? <span className="main-verse-preview-chip is-muted">{futureSupport.length} future or unavailable</span> : null}
        </div>
      </article>

      <article className="main-verse-preview-productCard">
        <span className="main-myverses-showcaseSubLabel">Behavior posture</span>
        <div className="main-verse-preview-behaviorList">
          {previewBehaviors.slice(0, 6).map((behavior) => (
            <p key={behavior.id}>
              <strong>{formatProductLabel(behavior.id)}</strong>
              <span>{summarizePolicy(behavior.policy)}</span>
            </p>
          ))}
          {!previewBehaviors.length ? <p><strong>Unavailable</strong><span>No behavior catalog returned.</span></p> : null}
        </div>
      </article>

      <article className="main-verse-preview-productCard">
        <span className="main-myverses-showcaseSubLabel">Owner controls later</span>
        <p className="main-myverses-showcaseDescription">
          Owners can manage identity copy, default surface, capabilities, safe behavior policies, and Rora request surfaces from the control room. Rora-reserved support and future services remain view-only until the platform exposes them.
        </p>
      </article>
    </>
  );

  // Everything the overlay shows, in one place, so the phone sheet and the
  // tablet overlay cannot drift apart.
  const previewDetailsBody = (
    <>
      {previewInfoCard}
      {!catalogPreview && <div className="main-verse-preview-productGrid is-in-sheet">
        {previewProductCards}
      </div>}
    </>
  );

  const content = (
    <section
      className={`main-section main-verses-section main-verse-preview-page${embeddedShell ? " is-shell-embedded" : " is-standalone"}${isTabletLayout ? " is-tablet-layout" : ""}${isPhone ? " is-phone-preview" : ""}${isPhone && previewDrawerOpen ? " is-phone-drawer-open" : ""}${isDormant ? " is-dormant" : ""}`}
      ref={previewSectionRef}
    >
      {!usesShellBackground && backgroundDrawUrl ? (
        <div
          className="main-verse-preview-viewportBg"
          aria-hidden="true"
          style={{ backgroundImage: `url(${backgroundDrawUrl})`, backgroundPosition: backgroundImagePosition }}
        />
      ) : null}

      <div className="main-section-head main-verse-hub-head is-preview-mode">
        <span className="main-verse-preview-titleRow">
          <h2 className={`main-verse-hub-title is-preview-title ${nativeTitleClassName}`} style={nativeTitlePresentation.style}>{nativeTitle}</h2>
          <FoundingBadge foundingAt={foundingAtOf(preview?.verse)} showYear />
        </span>
        {overlayDetails ? (
          <button
            type="button"
            className="main-verse-preview-details-toggle"
            onClick={() => setPreviewDrawerOpen((v) => !v)}
            aria-label={previewDrawerOpen ? "Hide verse details" : "Show verse details"}
            aria-pressed={previewDrawerOpen}
          >
            <BookOpen size={19} />
          </button>
        ) : null}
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
                      {heroDrawUrl ? (
                        <span
                          className="main-hero-media-layer is-current is-visible"
                          style={{ backgroundImage: `url(${heroDrawUrl})`, backgroundPosition: heroImagePosition }}
                        />
                      ) : null}
                      {heroEngagementId ? <VerseHeroLikeArea verseId={heroEngagementId} /> : null}
                      <span className="main-myverses-showcaseHeroShade" />
                      {isDormant ? (
                        <div className="main-verse-preview-dormantNotice" role="status">
                          <strong>{dormantKind === "deletion" ? "This Verse is dormant" : "The owner is taking a break"}</strong>
                          <p>{dormantCopy}</p>
                        </div>
                      ) : null}
                      <div className={`main-myverses-showcaseHeroOverlay${isTabletLayout ? "" : " is-preview-page"}`}>
                        {isTabletLayout ? (
                          <>
                            <div className="main-hero-title-overlay main-myverses-tabletTitleOverlay">
                              <h3 className={nativeTitleClassName} style={nativeTitlePresentation.style}>{previewTitle}</h3>
                              <button
                                type="button"
                                className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                                onClick={() => void handlePrimaryAction()}
                                disabled={ctaDisabled}
                                aria-disabled={ctaRefused || undefined}
                                style={ctaRefused ? { opacity: 0.45 } : undefined}
                                title={ctaCaption || undefined}
                              >
                                {joining || join.busy ? "Working..." : ctaLabel}
                              </button>
                              {ctaCaption ? (
                                <p className="main-preview-cta-caption">{ctaCaption}</p>
                              ) : null}
                            </div>
                            {/* The tagline, description, author and stats live
                                in the details overlay now — see the toggle in
                                the header. They used to sit here, permanently,
                                over the hero image. */}
                          </>
                        ) : (
                          <div className="main-myverses-showcaseHeroActionRow">
                            <button
                              type="button"
                              className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                              onClick={() => void handlePrimaryAction()}
                              disabled={ctaDisabled}
                                aria-disabled={ctaRefused || undefined}
                                style={ctaRefused ? { opacity: 0.45 } : undefined}
                              title={ctaCaption || undefined}
                            >
                              {joining || join.busy ? "Working..." : ctaLabel}
                            </button>
                            {ctaCaption ? (
                              <p className="main-preview-cta-caption">{ctaCaption}</p>
                            ) : null}
                          </div>
                        )}
                      </div>
                      {heroEngagementId ? <VerseEngagementActions verseId={heroEngagementId} verse={identityVerse} /> : null}
                    </article>
                  </div>
                </div>

                {/* Standalone (logged-out) phone: bespoke self-scoped drawer
                    scrim. Embedded phone uses the MobileBottomSheet scrim. */}
                {overlayDetails && !embeddedShell && previewDrawerOpen ? (
                  <div
                    className="main-verse-preview-scrim"
                    data-role="preview-drawer-scrim"
                    aria-hidden="true"
                    onClick={() => setPreviewDrawerOpen(false)}
                  />
                ) : null}
                {/* Desktop/tablet rail + standalone-phone bespoke drawer. The
                    embedded phone case renders the shared bottom sheet instead. */}
                {!useDetailsSheet && !isTabletLayout ? (
                  <aside className="main-myverses-showcaseRail is-preview-page" role={overlayDetails ? "dialog" : undefined} aria-modal={overlayDetails ? "true" : undefined} aria-label={overlayDetails ? `${previewTitle} details` : undefined}>
                    {overlayDetails ? (
                      <button
                        type="button"
                        className="main-verse-preview-drawer-handle"
                        onClick={() => setPreviewDrawerOpen(false)}
                        onTouchStart={onPreviewDrawerTouchStart}
                        onTouchEnd={onPreviewDrawerTouchEnd}
                        aria-expanded={previewDrawerOpen}
                        aria-label="Hide verse details"
                      >
                        <span className="main-verse-preview-drawer-grip" aria-hidden="true" />
                      </button>
                    ) : null}
                    {overlayDetails ? (
                      <header className="main-verse-preview-sheet-header">
                        <div className="main-verse-preview-sheet-heading">
                          <p className="main-verse-preview-sheet-kicker">Verse details</p>
                          <h3 className={nativeTitleClassName} style={nativeTitlePresentation.style}>{previewTitle}</h3>
                        </div>
                        <button
                          type="button"
                          className="main-verse-preview-sheet-close"
                          aria-label="Close verse details"
                          onClick={() => setPreviewDrawerOpen(false)}
                        >
                          <X size={17} />
                        </button>
                      </header>
                    ) : null}
                    {overlayDetails ? previewDetailsBody : (
                      <div className="main-verse-preview-railFrame">
                        <div
                          key={previewRailPage}
                          className={`main-verse-preview-railSlide${previewRailPage === "product" ? " is-product-page" : ""}`}
                        >
                          {catalogPreview || previewRailPage === "details" ? previewInfoCard : (
                            <div className="main-verse-preview-railProductPage">
                              <header className="main-verse-preview-railProductHead">
                                <span className="main-myverses-showcaseLabel">Product details</span>
                                <h3>Structure &amp; controls</h3>
                                <p>Domain behavior, support, and owner boundaries.</p>
                              </header>
                              <div className="main-verse-preview-productGrid is-rail-slide">
                                {previewProductCards}
                              </div>
                            </div>
                          )}
                        </div>
                        {!catalogPreview && <button
                          type="button"
                          className="main-verse-preview-railNav"
                          onClick={() => setPreviewRailPage((page) => page === "details" ? "product" : "details")}
                          aria-label={previewRailPage === "details" ? "Show structure and controls" : "Show verse details"}
                          title={previewRailPage === "details" ? "Show structure and controls" : "Show verse details"}
                        >
                          {previewRailPage === "details" ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}
                        </button>}
                      </div>
                    )}
                  </aside>
                ) : null}
              </div>

              {/* Structure and controls ride the details overlay on every
                  handheld. Stacked in the page they turned a picture into a
                  spec sheet. */}
            </div>
          </div>
        </div>
      )}

      {/* Embedded phone: the verse-details panel is the shared main bottom sheet
          — identical open-from-bottom render behaviour + UX as every other
          overlay (edit profile, friends, share). Portaled to the shell root so
          it escapes the section's contain trap. */}
      {useDetailsSheet && !loading && !error ? (
        <PhoneOverlayPortal enabled>
          <MobileBottomSheet
            open={previewDrawerOpen}
            title={previewTitle}
            titleClassName={nativeTitleClassName}
            titleStyle={nativeTitlePresentation.style}
            kicker="Verse details"
            swipeToClose
            onClose={() => setPreviewDrawerOpen(false)}
          >
            {previewDetailsBody}
          </MobileBottomSheet>
        </PhoneOverlayPortal>
      ) : null}

      {/* The tablet's details overlay. Same markup the phone sheet renders —
          same header, same body, same classes — so the author row, the type and
          the separators are the phone's, not a second thing that resembles it.
          Centred rather than bottom-anchored, and scrolling inside itself. */}
      {isTabletLayout && !loading && !error ? (
        <PhoneOverlayPortal enabled>
          <div
            className={`main-mobile-sheet-layer main-verse-preview-tablet-layer${previewDrawerOpen ? " is-open" : ""}`}
            aria-hidden={!previewDrawerOpen}
          >
            <button
              type="button"
              className="main-mobile-scrim"
              aria-label="Close verse details"
              onClick={() => setPreviewDrawerOpen(false)}
            />
            <div
              className="main-mobile-sheet main-verse-preview-tablet-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={`${previewTitle} details`}
            >
              <header className="main-mobile-sheet-header">
                <div>
                  <p className="main-mobile-sheet-kicker">Verse details</p>
                  <h2 className={nativeTitleClassName} style={nativeTitlePresentation.style}>{previewTitle}</h2>
                </div>
                <button
                  type="button"
                  className="main-verse-preview-sheet-close"
                  aria-label="Close verse details"
                  onClick={() => setPreviewDrawerOpen(false)}
                >
                  <X size={17} />
                </button>
              </header>
              <div className="main-mobile-sheet-body">
                {previewDetailsBody}
              </div>
            </div>
          </div>
        </PhoneOverlayPortal>
      ) : null}

      {/* Shell actions — composer, verse settings, support. They only exist
          inside the shell: `SupportQuickActionButtons` calls `useMainSupport`,
          which throws outside `MainSupportProvider`, and a logged-out visitor
          has no shell. Before the preview chose its layout by width this was
          unreachable for a guest, because a guest's browser rarely matched the
          coarse-pointer half of the old tablet query. */}
      {isTabletLayout && embeddedShell ? (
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
              {/* No tweet/post composer entry: Main has no tweets or posts (owner, 2026-10-05). */}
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
              <SupportQuickActionButtons
                onAfterAction={() => setTabletActionsOpen(false)}
                // Track A / A2c — feedback sent from a Verse's page arrives
                // attached to that Verse. The server re-proves access.
                verseContext={preview?.verse?.verse_id ? {
                  verseId: preview.verse.verse_id,
                  verseName: previewTitle || preview.verse.slug,
                  verseType: preview.verse.template_key || "",
                } : null}
              />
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

  const cancelConfirmation = <PhoneOverlayPortal enabled>
    <MainSurfaceModal open={cancelRequestOpen} title="Cancel your request?"
      overlayClassName="main-preview-request-confirm" onClose={() => setCancelRequestOpen(false)}
      footer={<>
        <button type="button" className="main-inline-btn" onClick={() => setCancelRequestOpen(false)}>Keep request</button>
        <button type="button" className="main-inline-btn" disabled={join.busy} onClick={async () => {
          try { await join.change('cancel'); setCancelRequestOpen(false); }
          catch (err) {
            const code = err?.response?.data?.code;
            failRora(code === 'join_request_accept_in_progress'
              ? 'Your request is being accepted. Try again to check.'
              : 'Could not confirm cancellation. Try again to check.');
          }
        }}>{join.busy ? 'Working...' : 'Cancel request'}</button>
      </>}>
      <p>You can request to join again later.</p>
    </MainSurfaceModal>
  </PhoneOverlayPortal>;

  if (embeddedShell) return <>{content}{cancelConfirmation}</>;

  return (
    <div className="main-verse-preview-standalone">
      {content}
      {cancelConfirmation}
    </div>
  );
}
