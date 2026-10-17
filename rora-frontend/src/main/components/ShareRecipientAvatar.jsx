import { useState } from 'react';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';

function Avatar({ src, label }) {
  const [decodeFailed, setDecodeFailed] = useState(false);
  // A successful protected fetch can still contain undecodable bytes. External
  // URLs also need a local fallback; never retry a different media origin.
  if (!src || decodeFailed) return <span className="main-share-sheet-avatar-fallback" aria-hidden="true">{label.charAt(0).toUpperCase()}</span>;
  return <ProtectedImage src={src} alt="" className="main-share-sheet-friend-avatar" onError={() => setDecodeFailed(true)} />;
}

export default function ShareRecipientAvatar({ friend }) {
  const src = typeof friend.profilePicture === 'string' ? friend.profilePicture : '';
  const label = String(friend.displayName || friend.username || 'F');
  // A fresh permitted descriptor retires the failed image and its blob lease.
  return <Avatar key={src} src={src} label={label} />;
}
