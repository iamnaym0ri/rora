import { useEffect, useRef } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { DEFAULT_PFP_URL, normalizeAvatarSource } from '../../../utils/profileDefaults.js';

// The body is a read-only profile projection. Only the supplied activity deck
// and explicit profile navigation are interactive; no post action handlers.
export default function CallProfilePeek({ person, profile, activity, content, loading, error, onClose, onGoToProfile }) {
  const close = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus({ preventScroll: true });
    const key = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); }
      if (event.key === 'Tab') {
        const controls = [...close.current?.closest('[role="dialog"]').querySelectorAll('button:not(:disabled),a[href],input,select,[tabindex="0"]') || []].filter(node => node.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [onClose]);
  const identity = profile || person;
  return <div className="call-profile-shade" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="call-profile-peek" role="dialog" aria-modal="true" aria-label={`${person.label}'s profile`}>
      <header><span className="call-sheet-handle" /><button ref={close} aria-label="Close profile preview" onClick={onClose}><X size={20} /></button></header>
      <div className="call-profile-scroll">
        <div className="call-profile-cover" style={identity.banner ? { backgroundImage: `url(${JSON.stringify(identity.banner)})` } : undefined} />
        <div className="call-profile-identity"><img src={normalizeAvatarSource(identity.avatar)} alt="" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = DEFAULT_PFP_URL; }} />
          <div><h2>{identity.label || person.label}</h2>{identity.username ? <span>@{identity.username}</span> : null}</div>
          {onGoToProfile ? <button className="call-profile-go" onClick={onGoToProfile}>Go to profile <ArrowUpRight size={16} /></button> : null}
        </div>
        {identity.bio ? <p className="call-profile-bio">{identity.bio}</p> : null}
        {loading ? <p role="status">Loading profile…</p> : error ? <p role="status">{error}</p> : <>{activity}{content}</>}
      </div>
    </section>
  </div>;
}
