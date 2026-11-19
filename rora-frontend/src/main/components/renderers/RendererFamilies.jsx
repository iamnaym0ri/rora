import usePostImageGallery from '../../../components/media/usePostImageGallery.jsx';
import { postImageVerseId } from '../../../components/media/postImageScope.js';
import { PostImage, PostVideo, RemovedPost } from '../../feed/PostMedia.jsx';
import { postMediaView } from '../../contracts/postAdmission.js';
import VerseDescription from '../../engagement/VerseDescription.jsx';
import NativeVerseTitle from '../../feed/NativeVerseTitle.jsx';
import { verseDisplayName, verseDisplayPacket } from '../../utils/verseDisplay.js';
import { useState } from "react";
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import {
  ArrowUpRight,
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Radio,
  Sparkles,
  Star,
} from "lucide-react";
import { formatShortDate, resolveCardAsset } from "../../utils/verseVisuals.js";
import { shareAvailable } from "../../feed/recipeStats.js";
import { DEFAULT_PFP_URL, normalizeAvatarSource } from "../../utils/profileDefaults.js";
import { UsernameWithBadge } from "../../../components/BackerBadge.jsx";

function firstMedia(packet) {
  const media = packet?.payload?.mediaPresentation?.mediaItems || packet?.payload?.media;
  if (!Array.isArray(media) || media.length === 0) return null;
  return media[0];
}

function PacketMedia({ packet }) {
  const media = firstMedia(packet);
  const gallery = usePostImageGallery({ post: packet, items: media ? [media] : [], verseId: postImageVerseId(packet) });
  if (!media?.url) return null;
  return /^video/.test(media.type || media.kind || '') || /\.(mp4|webm|mov)(\?|$)/i.test(media.url)
    ? <PostVideo post={packet} className="vf-media-hero" src={media.url} controls playsInline preload="metadata" />
    : <><PostImage post={packet} role="button" tabIndex={0} aria-label="Open image"
      onClick={event => { event.stopPropagation(); event.currentTarget.focus({ preventScroll: true }); gallery.open(0); }}
      onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); gallery.open(0); } }} className="vf-media-hero" src={media.url} alt={media.alt || 'media'} width={media.width || undefined} height={media.height || undefined} />{gallery.viewer}</>;
}

function metric(value) {
  const n = Number(value || 0);
  if (n > 999999) return `${(n / 1000000).toFixed(1)}m`;
  if (n > 9999) return `${Math.round(n / 1000)}k`;
  return String(n);
}

function compactCount(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(Math.round(n));
}

function isAestheticVerseLabel(label = "") {
  return String(label || "").toLowerCase().includes("aesthetic");
}

function formatAestheticVerseLabel(label) {
  const fallback = label || "Verse";
  // Only Rora's own Aesthetic is renamed; a created verse keeps its own name.
  const clean = String(fallback).replace(/✨/g, "").trim();
  return /^aesthetics?(?: (?:verse|club))?$/i.test(clean) ? "Aesthetic Verse" : fallback;
}

function slotVerseLabel(slot, meta = null, { aesthetic = false, full = false } = {}) {
  const instanceName = String(slot?.instanceName || "").trim();
  if (instanceName) return instanceName;
  const fallback = slot?.verseName || meta?.displayName || "Verse";
  return aesthetic ? formatAestheticVerseLabel(fallback, { full }) : fallback;
}

function PacketHeader({ packet, meta, onOpenAuthorProfile }) {
  const accent = meta?.accentColor || packet?.verse?.accentColor || "#9ea6b6";
  const author = packet?.content?.authorUsername || "unknown";
  return (
    <header className="vf-header">
      <button
        className="vf-avatar-btn"
        type="button"
        onClick={() => onOpenAuthorProfile?.(packet?.meta?.authorUserId)}
      >
        <ProtectedImage
          src={packet?.content?.authorPfp || meta?.iconUrl || resolveCardAsset(meta) || ""}
          alt={author}
          className="vf-avatar"
        />
      </button>
      <div className="vf-header-copy">
        <p className="vf-author">@{author}</p>
        <p className="vf-meta-line">
          <span className="vf-verse-pill" style={{ borderColor: `${accent}66`, color: accent }}>
            {packet?.verse?.verseName || meta?.displayName || "Verse"}
          </span>
          <span>{formatShortDate(packet?.meta?.createdAt)}</span>
          {packet?.meta?.fromFriend ? <span className="vf-friend-tag">Friend</span> : null}
        </p>
      </div>
    </header>
  );
}

// Like and comment act as they do on the recipe cards (RecipeActions): the
// like toggles through the post's own like action, and the comment count
// opens the post's discussion in its Verse. Both used to be buttons that did
// nothing when pressed.
function PacketActions({ packet, onToggleLike, onSave, onShare, onEnterVerse, onComment, staticPreview }) {
  const [likePending, setLikePending] = useState(false);
  const stats = packet?.payload?.stats || {};
  const likeAction = packet?.payload?.actions?.find((action) => action?.key === "like");
  const liked = likeAction?.active === true;
  const toggleLike = async () => {
    if (!onToggleLike || !likeAction?.endpoint || likePending) return;
    setLikePending(true);
    try {
      await onToggleLike(packet);
    } finally {
      setLikePending(false);
    }
  };
  if (staticPreview) return <div className="vf-actions">
    <span className="vf-action"><Heart size={14} /> {metric(stats.likeCount)}</span>
    <span className="vf-action"><MessageCircle size={14} /> {metric(stats.commentCount)}</span>
  </div>;
  return (
    <div className="vf-actions">
      <button className={`vf-action${liked ? " is-active" : ""}`} type="button" onClick={toggleLike}
        disabled={likePending || !onToggleLike || !likeAction?.endpoint}
        aria-label={`${liked ? "Unlike" : "Like"} post, ${metric(stats.likeCount)} like${Number(stats.likeCount) === 1 ? "" : "s"}`}>
        <Heart size={14} fill={liked ? "currentColor" : "none"} /> {metric(stats.likeCount)}
      </button>
      <button className="vf-action" type="button" onClick={() => (onComment || onEnterVerse)?.(packet)} title="Open comments"
        aria-label={`${metric(stats.commentCount)} comment${Number(stats.commentCount) === 1 ? "" : "s"}, open comments`}>
        <MessageCircle size={14} /> {metric(stats.commentCount)}
      </button>
      <button className="vf-action" type="button" onClick={() => onSave?.(packet)}>
        <Bookmark size={14} />
        {packet?.meta?.isSaved ? "Saved" : "Save"}
      </button>
      {/* Release 2.2.19k (owner, E15): a post of an invite-only Verse has no share button. */}
      {shareAvailable(packet?.verse, packet?.payload?.capabilities) ? <button className="vf-action" type="button" onClick={() => onShare?.(packet)}>
        <ArrowUpRight size={14} />
        Share
      </button> : null}
      <button className="vf-action" type="button" onClick={() => onEnterVerse?.(packet)}>
        Enter Verse
      </button>
    </div>
  );
}

export function GenericPacketCard({ packet, meta, onToggleLike, onSave, onShare, onEnterVerse, onComment, onOpenAuthorProfile, staticPreview = false, className = "" }) {
  if (postMediaView(packet).removed) return <RemovedPost post={packet} />;
  const accent = meta?.accentColor || packet?.verse?.accentColor || "#9ea6b6";
  return (
    <article className={`vf-card vf-generic ${className}`.trim()} style={{ "--vf-accent": accent }}>
      <PacketHeader packet={packet} meta={meta} onOpenAuthorProfile={onOpenAuthorProfile} />
      <PacketMedia packet={packet} />
      {packet?.payload?.text ? <p className="vf-body">{packet.payload.text}</p> : null}
      <PacketActions staticPreview={staticPreview} packet={packet} onToggleLike={onToggleLike} onSave={onSave} onShare={onShare} onEnterVerse={onEnterVerse} onComment={onComment} />
    </article>
  );
}

export function GenericMediaCard({ packet, meta, onToggleLike, onSave, onShare, onEnterVerse, onComment, onOpenAuthorProfile, staticPreview = false, className = "" }) {
  if (postMediaView(packet).removed) return <RemovedPost post={packet} />;
  return (
    <article className={`vf-card vf-media ${className}`.trim()}>
      <PacketHeader packet={packet} meta={meta} onOpenAuthorProfile={onOpenAuthorProfile} />
      <PacketMedia packet={packet} />
      {packet?.payload?.text ? <p className="vf-body">{packet.payload.text}</p> : null}
      <PacketActions staticPreview={staticPreview} packet={packet} onToggleLike={onToggleLike} onSave={onSave} onShare={onShare} onEnterVerse={onEnterVerse} onComment={onComment} />
    </article>
  );
}

export function AestheticPostCard(props) {
  return <GenericPacketCard {...props} className="vf-aesthetic" />;
}

export function AestheticMediaCard(props) {
  return <GenericMediaCard {...props} className="vf-aesthetic" />;
}

export function TechPostCard({ packet, meta, ...rest }) {
  if (postMediaView(packet).removed) return <RemovedPost post={packet} />;
  return (
    <article className="vf-card vf-tech-longform">
      <PacketHeader packet={packet} meta={meta} onOpenAuthorProfile={rest.onOpenAuthorProfile} />
      <PacketMedia packet={packet} />
      {packet?.payload?.text ? <p className="vf-body vf-tech-copy">{packet.payload.text}</p> : null}
      <PacketActions staticPreview={rest.staticPreview} packet={packet} onToggleLike={rest.onToggleLike} onSave={rest.onSave} onShare={rest.onShare} onEnterVerse={rest.onEnterVerse} onComment={rest.onComment} />
    </article>
  );
}

export function VerseSkinnedFallbackCard({ title, body, meta, rightText = null }) {
  const accent = meta?.accentColor || "#9ea6b6";
  return (
    <article className="vf-fallback-card" style={{ "--vf-accent": accent }}>
      <header>
        <p>{title}</p>
        {rightText ? <span>{rightText}</span> : null}
      </header>
      <p>{body}</p>
    </article>
  );
}

export function VerseSummaryWidget({ summary, meta, onClick }) {
  const accent = meta?.accentColor || summary?.accentColor || "#9ea6b6";
  return (
    <button
      type="button"
      className={`vf-summary-widget${summary?.hasUnread ? " has-unread" : ""}`}
      style={{ "--vf-accent": accent }}
      onClick={() => onClick?.(summary)}
    >
      <div className="vf-summary-head">
        <NativeVerseTitle as="p" packet={verseDisplayPacket(summary)}>{verseDisplayName(summary, meta?.displayName)}</NativeVerseTitle>
        <span>{summary?.unreadCount || 0}</span>
      </div>
      <p className="vf-summary-body">{summary?.lastMessage?.body || "No unread messages"}</p>
      <p className="vf-summary-foot">
        {summary?.lastMessage?.senderName ? `${summary.lastMessage.senderName}: ` : ""}
        {formatShortDate(summary?.lastActivityAt || summary?.lastMessage?.sentAt)}
      </p>
    </button>
  );
}

export function AestheticSummaryWidget(props) {
  return <VerseSummaryWidget {...props} />;
}

export function TechSummaryWidget(props) {
  return <VerseSummaryWidget {...props} />;
}

export function VerseRecommendationWidget({
  verse,
  meta,
  liked,
  onLike,
  onJoin,
  joinDisabled = false,
  joinLabel = "Join",
  onEnter,
  enterDisabled = false,
  enterLabel = "Enter",
  onDismiss,
  pending,
}) {
  const accent = meta?.accentColor || "#9ea6b6";
  const verseTitle = verseDisplayName(verse, meta?.displayName);
  const titleClassName = `${meta?.fontClass || ""}${isAestheticVerseLabel(verseTitle) ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
  return (
    <article className="vf-rec-widget" style={{ "--vf-accent": accent }}>
      <div className="vf-rec-top">
        <NativeVerseTitle as="p" packet={verseDisplayPacket(verse)} className={titleClassName}>{verseTitle}</NativeVerseTitle>
        <button
          className={`vf-like-btn${liked ? " is-on" : ""}`}
          type="button"
          onClick={() => onLike?.(verse)}
          aria-label="Toggle like"
        >
          <Heart size={22} fill={liked ? "currentColor" : "none"} />
        </button>
      </div>
      <VerseDescription as="p" className="vf-rec-reason" verse={verse} />
      {verse?.friendCount ? <p className="vf-rec-reason">{verse.friendCount} friends active</p> : null}
      <div className="vf-rec-actions">
        {!verse?.joined ? (
          <button
            type="button"
            className="vf-rec-cta is-join"
            onClick={() => onJoin?.(verse)}
            disabled={pending || joinDisabled}
          >
            {joinLabel}
          </button>
        ) : (
          <button type="button" className="vf-rec-cta is-join" onClick={() => onEnter?.(verse)} disabled={enterDisabled}>
            {enterLabel}
          </button>
        )}
        <button type="button" className="vf-rec-cta is-dismiss" onClick={() => onDismiss?.(verse)} disabled={pending}>
          {verse?.isHiddenByUser ? "Restore" : "Dismiss"}
        </button>
      </div>
    </article>
  );
}

export function AestheticRecommendationWidget(props) {
  return <VerseRecommendationWidget {...props} />;
}

export function TechRecommendationWidget(props) {
  return <VerseRecommendationWidget {...props} />;
}

export function VerseHeroCard({ verse, meta, onEnter }) {
  const image = resolveCardAsset(meta) || verse?.image || null;
  const accent = meta?.accentColor || "#9ea6b6";
  return (
    <article className="vf-hero" style={{ "--vf-accent": accent }}>
      {image ? <ProtectedImage src={image} alt={verse?.title || meta?.displayName || "Verse"} /> : null}
      <div className="vf-hero-overlay">
        <p className="vf-hero-kicker">Joined Verse</p>
        <h2>{verse?.title || meta?.displayName || "Verse"}</h2>
        <p>{verse?.description || meta?.description || "No description available."}</p>
        <button type="button" onClick={() => onEnter?.(verse)}>
          Enter
        </button>
      </div>
    </article>
  );
}

export function AestheticHeroCard(props) {
  return <VerseHeroCard {...props} />;
}

export function TechHeroCard(props) {
  return <VerseHeroCard {...props} />;
}

// Resolves the slot background image with a strict hierarchy:
//   1. the verse's own hero image (subaccount banner / verse hero),
//   2. the main account's banner image,
//   3. nothing (the slot falls back to its solid black base in CSS).
/**
 * The card's background, when no membership payload supplied one.
 *
 * LEGACY CHAIN, kept only as a fallback. Its last two steps are why five cards
 * for five different Verses rendered one picture: `meta.heroImageUrl` is
 * TEMPLATE metadata (identical across every Verse built from that template) and
 * `user.banner` is the VIEWER'S OWN main-account banner. Neither says anything
 * about which Verse a card represents. A payload-backed card never reaches
 * here — see `heroStyle` on the renderers below.
 */
function resolveSlotBanner(profile = {}, meta = null, user = null) {
  const heroImage =
    profile?.banner ||
    profile?.bannerUrl ||
    profile?.cover ||
    profile?.coverImage ||
    profile?.banner_picture ||
    meta?.heroImageUrl ||
    meta?.fallbackConfig?.hero_image ||
    "";
  const mainBanner =
    user?.banner ||
    user?.banner_picture ||
    user?.bannerPicture ||
    user?.cover ||
    user?.coverImage ||
    "";
  return heroImage || mainBanner || "";
}

export function CockpitSlotWidget({ slot, meta, user, inheritedAvatar = "", selected, onClick, empty = false, heroStyle = null }) {
  if (empty) {
    return (
      <button type="button" className="vf-cockpit-slot is-empty" onClick={onClick}>
        <p>Empty Slot</p>
        <span>Assign a subaccount</span>
      </button>
    );
  }

  const accent = meta?.accentColor || "#9ea6b6";
  const profile = slot?.profileData && typeof slot.profileData === "object" ? slot.profileData : {};
  const username = String(profile?.username || profile?.handle || "").replace(/^@/, "");
  const displayName = profile?.displayName || profile?.display_name || profile?.name || "";
  const avatar = normalizeAvatarSource(
    profile?.profile_picture ||
    profile?.profilePicture ||
    profile?.pfp ||
    profile?.avatar ||
    inheritedAvatar ||
    user?.pfp ||
    user?.profile_picture ||
    user?.profilePicture ||
    user?.avatar ||
    ""
  );
  // Slot background hierarchy: verse hero image → main account banner → black.
  const banner = resolveSlotBanner(profile, meta, user);
  const hasIdentity = !!(username || displayName || avatar);
  const minimalUsername = String(
    username ||
    slot?.profileData?.username ||
    slot?.username ||
    slot?.handle ||
    slot?.verseKey ||
    "subaccount"
  ).replace(/^@/, "");

  if (!hasIdentity) {
    return (
      <button
        type="button"
        className={`vf-cockpit-slot is-minimal${selected ? " is-selected" : ""}${slot?.state === "deactivated" ? " is-offline" : ""}`}
        style={{ "--vf-accent": accent }}
        onClick={() => onClick?.(slot)}
      >
        <div className="vf-cockpit-minimal-body">
          <div className="vf-cockpit-minimal-avatar">{String(slotVerseLabel(slot, meta) || "S").charAt(0).toUpperCase()}</div>
          <p>
            <UsernameWithBadge
              username={minimalUsername}
              badgeState={slot}
              badgeSize={19}
              badgeBodyScale={1.08}
            />
          </p>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`vf-cockpit-slot${selected ? " is-selected" : ""}${slot?.state === "deactivated" ? " is-offline" : ""}`}
      style={{
        "--vf-accent": accent,
        ...(banner ? { "--vf-banner": `url(${banner})` } : {}),
        // The VERSE's own hero, resolved server-side and handed down. It
        // overrides the background entirely — including the legacy chain's
        // main-account-banner fallback — and carries a palette when the Verse
        // has no image, which is the common case.
        ...(heroStyle || {}),
      }}
      onClick={() => onClick?.(slot)}
    >
      <div className="vf-cockpit-head">
        <p>{slotVerseLabel(slot, meta)}</p>
        <div className="vf-cockpit-meta">
          {slot?.isDefault ? <Star size={12} /> : null}
          {slot?.isPinned ? <Pin size={12} /> : null}
          {slot?.state === "deactivated" ? <Radio size={12} /> : null}
        </div>
      </div>
      <div className="vf-cockpit-body">
        <ProtectedImage src={avatar || DEFAULT_PFP_URL} alt={displayName || username || "subaccount"} className="vf-cockpit-avatar" />
        <div className="vf-cockpit-copy">
          <strong>{displayName || slot?.verseName || "Subaccount"}</strong>
          <span>
            <UsernameWithBadge
              username={username || slot?.verseKey || "subaccount"}
              badgeState={slot}
              badgeSize={19}
              badgeBodyScale={1.08}
            />
          </span>
        </div>
      </div>
    </button>
  );
}

export function AestheticCockpitSlotWidget(props) {
  const { slot, meta, user, inheritedAvatar = "", selected, onClick, empty = false, heroStyle = null } = props;
  if (empty) return <CockpitSlotWidget {...props} />;

  const profile = slot?.profileData && typeof slot.profileData === "object" ? slot.profileData : {};
  const username = String(profile?.username || profile?.handle || slot?.username || slot?.handle || "subaccount").replace(/^@/, "");
  const displayName = profile?.displayName || profile?.display_name || profile?.name || slotVerseLabel(slot, meta) || "Subaccount";
  const avatar = normalizeAvatarSource(
    profile?.profile_picture ||
    profile?.profilePicture ||
    profile?.pfp ||
    profile?.avatar ||
    inheritedAvatar ||
    user?.pfp ||
    user?.profile_picture ||
    user?.profilePicture ||
    user?.avatar ||
    ""
  );
  // Slot background hierarchy: verse hero image → main account banner → black.
  const banner = resolveSlotBanner(profile, meta, user);
  const accent = meta?.accentColor || "#ff7ca3";
  const social = slot?.socialCounts && typeof slot.socialCounts === "object" ? slot.socialCounts : {};
  const verseLabel = slotVerseLabel(slot, meta, { aesthetic: true, full: true });

  const followers = Number.isFinite(Number(profile?.followers ?? profile?.followersCount ?? profile?.followers_count))
    ? Number(profile?.followers ?? profile?.followersCount ?? profile?.followers_count)
    : Number.isFinite(Number(social?.followers))
    ? Number(social.followers)
    : null;
  const following = Number.isFinite(Number(profile?.following ?? profile?.followingCount ?? profile?.following_count))
    ? Number(profile?.following ?? profile?.followingCount ?? profile?.following_count)
    : Number.isFinite(Number(social?.following))
    ? Number(social.following)
    : null;

  return (
    <button
      type="button"
      className={`vf-cockpit-slot vf-cockpit-slot-aesthetic${selected ? " is-selected" : ""}${slot?.state === "deactivated" ? " is-offline" : ""}`}
      style={{
        "--vf-accent": accent,
        ...(banner ? { "--vf-banner": `url(${banner})` } : {}),
        // The VERSE's own hero, resolved server-side and handed down. It
        // overrides the background entirely — including the legacy chain's
        // main-account-banner fallback — and carries a palette when the Verse
        // has no image, which is the common case.
        ...(heroStyle || {}),
      }}
      onClick={() => onClick?.(slot)}
    >
      <div className="vf-cockpit-aesthetic-banner-shade" />
      <div className="vf-cockpit-head">
        <p className="vf-cockpit-aesthetic-verse-title">{verseLabel}</p>
        <div className="vf-cockpit-meta">
          {slot?.isDefault ? <Star size={12} /> : null}
          {slot?.isPinned ? <Pin size={12} /> : null}
          {slot?.state === "deactivated" ? <Radio size={12} /> : null}
        </div>
      </div>
      <div className="vf-cockpit-body">
        <ProtectedImage src={avatar || DEFAULT_PFP_URL} alt={displayName || "subaccount"} className="vf-cockpit-avatar" />
        <div className="vf-cockpit-copy">
          <strong>{displayName}</strong>
          <span>
            <UsernameWithBadge
              username={username}
              badgeState={slot}
              badgeSize={19}
              badgeBodyScale={1.08}
            />
          </span>
          {followers != null || following != null ? (
            <small className="vf-cockpit-aesthetic-counts">
              {followers != null ? <span>{compactCount(followers)} Followers</span> : null}
              {following != null ? <span>{compactCount(following)} Following</span> : null}
            </small>
          ) : null}
        </div>
      </div>
    </button>
  );
}

export function TechCockpitSlotWidget(props) {
  return <CockpitSlotWidget {...props} />;
}

export function CockpitDetailPanel({ slot, panel }) {
  return (
    <div className="vf-cockpit-panel">
      <header>
        <p>{panel?.label || "Panel"}</p>
        <MoreHorizontal size={14} />
      </header>
      <p className="vf-cockpit-panel-body">
        {slot?.profileData?.bio || "Verse-aware state details will appear here."}
      </p>
    </div>
  );
}

export function AestheticDetailPanel(props) {
  return <CockpitDetailPanel {...props} />;
}

export function TechDetailPanel(props) {
  return <CockpitDetailPanel {...props} />;
}

export function SavedVerseItemCard({ item, meta, onOpen }) {
  return (
    <button type="button" className="vf-saved-item" onClick={() => onOpen?.(item)}>
      <div className="vf-saved-head">
        <span>{meta?.displayName || item?.sourceVerseKey || "Verse"}</span>
        <Sparkles size={13} />
      </div>
      <p>{item?.titleSnapshot || "Saved verse content"}</p>
      <span>{formatShortDate(item?.savedAt)}</span>
    </button>
  );
}
