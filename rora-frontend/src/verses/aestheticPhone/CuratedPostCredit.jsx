import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { curatedPostCredit } from './curatedPosts.js';

const RUNTIME_ROOT = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

export default function CuratedPostCredit({ post }) {
  const credit = curatedPostCredit(post);
  if (!credit) return null;
  return <div className="av-phone-curatedCredit" data-role="curated-post-credit">
    <strong>{credit.label}</strong>
    {credit.text && (credit.sourceUrl
      ? <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">{credit.text}</a>
      : <span>{credit.text}</span>)}
    <div>
      {credit.creatorUrl && <a href={credit.creatorUrl} target="_blank" rel="noopener noreferrer">{credit.creatorName || 'Photographer'}</a>}
      {credit.licenseUrl && <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{credit.licenseName || 'License'}</a>}
    </div>
  </div>;
}

// Owner 2026-11-09: credits leave the feed tile and the caption; they open
// from the post's More menu as a centred overlay inside the Aesthetic runtime.
export function CuratedPostInfo({ post, onClose }) {
  const [mountNode, setMountNode] = useState(null);
  const closeRef = useRef(null);
  useEffect(() => { setMountNode(document.querySelector(RUNTIME_ROOT) || document.body); }, []);
  useEffect(() => { if (mountNode) closeRef.current?.focus(); }, [mountNode]);
  if (!curatedPostCredit(post) || !mountNode) return null;
  return createPortal(
    <div className="av-phone-postInfo" data-role="post-info-overlay" onClick={onClose}>
      <section className="av-phone-postInfo__card" role="dialog" aria-modal="true" aria-label="Post info"
        onClick={event => event.stopPropagation()}>
        <header className="av-phone-postInfo__header">
          <span>Info</span>
          <button type="button" ref={closeRef} aria-label="Close info" onClick={onClose}><X size={16} /></button>
        </header>
        <CuratedPostCredit post={post} />
      </section>
    </div>,
    mountNode,
  );
}
