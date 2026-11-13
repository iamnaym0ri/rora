import { useRef } from 'react';
import { PostImage } from '../../main/feed/PostMedia.jsx';
import useShowcaseFullZoom from '../../blocks/features/showcase/useShowcaseFullZoom.js';
import './image-viewer.css';

// A carousel still owns its index. Only this image owns zoom/pan and exit;
// video controls and native video gestures retain their existing path.
export default function PostViewerImage({ post, src, onClose, onNext, onPrev }) {
  const stage = useRef(null);
  useShowcaseFullZoom(stage, onClose, onNext, onPrev);
  return <div ref={stage} className="rora-post-image-stage"
    onPointerDown={event => event.stopPropagation()}>
    <PostImage post={post} src={src} alt="" draggable={false} />
  </div>;
}
