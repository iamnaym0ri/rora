import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import ProtectedVideo from '../../components/media/ProtectedVideo.jsx';
import { postMediaView } from '../contracts/postAdmission.js';
import InfoLink from '../../pages/legal/InfoLink.jsx';

export function RemovedPost({ post }) {
  return <div className="main-media-empty" role="status">
    <span>This post is unavailable.</span>
    {postMediaView(post).guidelines ? <> <InfoLink to="/community-guidelines" style={{ color: 'inherit', textDecoration: 'underline' }}>Community guidelines</InfoLink></> : null}
  </div>;
}

export function PostEmptyMedia({ post, className = 'main-media-empty' }) {
  const loading = postMediaView(post).loadingOnError;
  return <div className={className} data-media-state={loading ? 'loading' : 'unavailable'}
    style={loading ? { minHeight: 128 } : undefined}>{loading ? null : 'Media unavailable'}</div>;
}

export function PostImage({ post, ...props }) {
  const view = postMediaView(post);
  if (view.unavailable) return <div className={props.className} style={props.style}>Media unavailable</div>;
  // A projection transition remounts the media, including an unchanged URL that
  // previously failed while private. No polling, URL rewriting or cached bytes.
  // A credentialed image fetch exposes its status: a known denial must remain
  // unavailable. An HTML media error is opaque; only this explicit machine hold
  // permits a neutral frame while no bytes are available.
  return <ProtectedImage key={`${props.src}:${view.loadingOnError}`} {...props} loadingOnError={view.loadingOnError ? 'not-found' : false} />;
}

export function PostVideo({ post, ...props }) {
  const view = postMediaView(post);
  if (view.unavailable) return <div className={props.className} style={props.style}>Media unavailable</div>;
  return <ProtectedVideo key={`${props.src}:${view.loadingOnError}`} {...props} loadingOnError={view.loadingOnError} />;
}
