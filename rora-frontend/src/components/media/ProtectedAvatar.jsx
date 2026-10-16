import { useState } from 'react';
import ProtectedImage from './ProtectedImage.jsx';

function AvatarImage({ src, fallback, className, ...props }) {
  const [decodeFailed, setDecodeFailed] = useState(false);
  if (!src || decodeFailed) return fallback;
  return <ProtectedImage {...props} src={src} className={`rora-avatar ${className}`.trim()}
    onError={() => setDecodeFailed(true)} />;
}

// Presentation only: callers supply the already-authorized identity/source and
// their existing fallback. Fetch success does not establish image decode.
export default function ProtectedAvatar({ src, fallback, className = '', ...props }) {
  const source = typeof src === 'string' ? src : '';
  return <AvatarImage key={source} {...props} src={source} fallback={fallback} className={className} />;
}
