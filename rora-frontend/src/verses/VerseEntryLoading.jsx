import { useId } from 'react';
import './verse-entry-loading.css';

// The Rora star from the Verse Hub button, drawn exactly as RoraStarMark in
// components/LoadingState.jsx draws it: same outline, same four-stop gradient.
// Change the two together.
function RoraStar() {
  const gradientId = `vej-star-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return <svg className="vej-star" viewBox="-100 -100 200 200" focusable="false">
    <defs>
      <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="-100" y1="0" x2="100" y2="0">
        <stop offset="0" stopColor="#191819" />
        <stop offset=".3333" stopColor="#E11364" />
        <stop offset=".6667" stopColor="#9E309F" />
        <stop offset="1" stopColor="#0E0C0C" />
      </linearGradient>
    </defs>
    <path fill={`url(#${gradientId})`} fillRule="evenodd"
      d="M100 0 32.01-32.01 0-100-32.01-32.01-100 0-32.01 32.01 0 100 32.01 32.01ZM44.84 0 14.27-14.27 0-44.84-14.27-14.27-44.84 0-14.27 14.27 0 44.84 14.27 14.27Z" />
  </svg>;
}

// A recipe gets a mark only when it has one of its own: Showcase hangs its
// works on a wire from a steel nail (verse-showcase.css .sw-frame.hung), and
// the Aesthetic Verse carries the Rora star. Reader, Channel Hub and neutral
// entries are their typography alone.
function EntryMark({ kind }) {
  if (kind === 'showcase_wall') return <span className="vej-hung"><i className="vej-nail" /><i className="vej-wire" /><i className="vej-frame" /></span>;
  if (kind === 'aesthetic') return <RoraStar />;
  return null;
}

// This screen reflects the existing pending request. It owns no timers,
// requests, progress percentages, admission decisions or forced minimum delay.
export default function VerseEntryLoading({ presentation }) {
  const { kind, name, nativeFontFamily } = presentation;
  return <div className={`verse-entry-journey vej-${kind}`} data-role="verse-entry-loading"
    data-entry-kind={kind} role="status" aria-live="polite" aria-busy="true">
    <div className="vej-content">
      <div className="vej-art" aria-hidden="true"><EntryMark kind={kind} /></div>
      <p className="vej-caption">{kind === 'aesthetic' ? 'Travelling to' : 'Entering'}</p>
      {/* Until the name is known the line keeps its place, empty; it then
          enters like the rest of the screen, in the Verse's own font. */}
      <p key={name || 'pending'} className="vej-title" data-pending={name ? undefined : 'true'}
        style={nativeFontFamily ? { fontFamily: nativeFontFamily } : undefined}>{name || ' '}</p>
      <div className="vej-arrival" aria-hidden="true"><i /></div>
    </div>
  </div>;
}
