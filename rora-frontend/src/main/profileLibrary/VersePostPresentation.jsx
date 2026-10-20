import { verseDisplayName, verseDisplayPacket } from '../utils/verseDisplay.js';
import { postAudienceLabel } from '../components/sharePresentation.js';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import { EllipsisVertical, Users, Heart, MessageCircle, Send as Share2 } from 'lucide-react';
import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import roraStar from '../../assets/star.png';
import VerseDescription from '../engagement/VerseDescription.jsx';

function countLabel(value) {
  const count = Math.max(0, Number(value || 0));
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(count);
}

function avatar(owner = {}) {
  return String(owner.profilePicture || owner.pfp || "").trim();
}

function ownerName(owner = {}) {
  return String(owner.name || owner.displayName || owner.username || "Rora creator").trim();
}

function audienceLabel(publication = {}) {
  if (publication.followsVerseVisibility !== false) return "Follows Verse visibility";
  if (publication.audience === "public") return "Follows profile visibility";
  return postAudienceLabel(publication.audience);
}


export function VersePostStats({ stats = {} }) {
  return <div className="main-profile-verse-actions is-static"><div>
    <span className="main-verse-static-stat"><Heart size={23} /><span>{countLabel(stats.likeCount)}</span></span>
    <span className="main-verse-static-stat"><MessageCircle size={23} /><span>{countLabel(stats.commentCount)}</span></span>
    <span className="main-verse-static-stat"><Share2 size={23} /><span>{countLabel(stats.shareCount)}</span></span>
  </div></div>;
}

// The profile post and shared Verse presentations render this exact hero/body.
export default function VersePostPresentation({ verse, owner = {}, packet, publication = verse.publication || {}, timeline,
  onManage, commentPreview, onComments, onAuthor, shared = false, children }) {
  const platform = owner.kind === 'rora' || verse.isRoraVerse === true || verse.is_predefined === true || verse.isPredefined === true;
  const heroStyle = { '--profile-verse-accent': verse.accentColor || '#9ea6b6', '--profile-verse-palette': verse.heroPalette || 'slate' };
  return (
    <article className="main-profile-verse-card" data-profile-verse-id={verse.verseId} style={heroStyle}>
      <div className="main-profile-verse-hero">
        {verse.heroImageUrl || verse.backgroundImageUrl ? (
          <ProtectedImage
            src={verse.heroImageUrl || verse.backgroundImageUrl}
            alt={`${verse.name} hero`}
            loading="lazy"
            style={{ objectPosition: verse.heroImagePosition || verse.backgroundImagePosition || "50% 50%" }}
          />
        ) : (
          <div className="main-profile-verse-hero-fallback" aria-hidden="true" />
        )}
        <header className="main-profile-verse-owner">
          {platform ? <span className="main-rora-star"><img src={roraStar} alt="" /></span> : avatar(owner) ? <ProtectedImage src={avatar(owner)} alt="" /> : <span className={shared ? "main-verse-anonymous-avatar" : undefined}>{shared ? null : ownerName(owner).charAt(0).toUpperCase()}</span> }
          <div>
            {onAuthor && !platform && owner.tappable !== false ? <button type="button" className="main-verse-author-link" onClick={onAuthor}>{ownerName(owner)}</button> : <strong>{platform ? "Rora" : ownerName(owner)}</strong>}
          </div>
          <div className="main-profile-verse-owner-meta">
            <span>{verse.recipeKey || verse.templateKey || "self Verse"}</span>
            <span><Users size={15} /> {countLabel(verse?.stats?.memberCount)}</span>
          </div>
          {onManage ? (
            <button type="button" className="main-profile-verse-manage-btn" onClick={onManage} aria-label={`Manage ${verse.name} profile post`} title="Verse post settings">
              <EllipsisVertical size={19} />
            </button>
          ) : null}
        </header>
        <div className="main-profile-verse-title-overlay">
          <NativeVerseTitle as="h3" packet={packet || verseDisplayPacket(verse)}>{verseDisplayName(verse)}</NativeVerseTitle>
          <VerseDescription as="p" verse={verse} />
          <small>
            {shared ? `${countLabel(verse?.stats?.memberCount)} members` : audienceLabel(publication)} · {verse.visibility === "invite_only" ? "Invite-only Verse" : verse.visibility === "unlisted" ? "Unlisted Verse" : verse.visibility === "private" ? "Private Verse" : "Public Verse"}
            {timeline?.inlineLabel ? (
              <> · <time dateTime={timeline.dateTime} title={new Date(verse.createdAt).toLocaleString()}>{timeline.inlineLabel}</time></>
            ) : null}
          </small>
        </div>
        {commentPreview ? (
          <button type="button" className="main-profile-verse-comment-cycle" onClick={onComments}>
            <span>{commentPreview.profilePicture ? <ProtectedImage src={commentPreview.profilePicture} alt="" /> : commentPreview.displayName?.charAt(0) || "M"}</span>
            <span><strong>{commentPreview.displayName}</strong>{commentPreview.body}</span>
          </button>
        ) : null}
      </div>

      {children || <VersePostStats stats={verse.stats} />}
    </article>
  );
}
