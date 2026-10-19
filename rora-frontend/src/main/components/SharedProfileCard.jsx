import { profileShareBackdrop } from './sharePresentation.js';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import roraStar from '../../assets/star.png';

// Fields come from the existing viewer-specific shared-profile projection.
export default function SharedProfileCard({ profile, onOpen }) {
  const name = profile.displayName || profile.username || 'Rora profile';
  return <article className="main-shared-profile-card main-share-sheet-profile-panel" style={profileShareBackdrop(profile.bannerPicture, profile.profilePicture)}>
    <span className="main-rora-card-star" aria-label="Rora"><img src={roraStar} alt="" /></span>
    {profile.profilePicture ? <ProtectedImage className="main-share-sheet-profile-avatar" src={profile.profilePicture} alt="" />
      : <span className="main-share-sheet-profile-avatar is-fallback">{name.charAt(0).toUpperCase()}</span>}
    <div className="main-share-sheet-profile-copy">
      <h4 className="main-share-sheet-profile-name">{name}</h4>
      {profile.username ? <span className="main-share-sheet-profile-handle">@{profile.username}</span> : null}
    </div>
    <button type="button" className="main-shared-profile-open" disabled={!profile.canOpenProfile} onClick={onOpen}>View profile</button>
  </article>;
}
