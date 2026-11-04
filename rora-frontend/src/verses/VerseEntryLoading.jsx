import './verse-entry-loading.css';

function EntryArtwork({ kind }) {
  if (kind === 'channel_hub') return <div className="vej-community">
    <div className="vej-servers"><i /><i /><i /></div>
    <div className="vej-channels"><b /><span /><span /><span /></div>
    <div className="vej-conversation"><b /><div><i /><span /></div><div><i /><span /></div><div><i /><span /></div></div>
  </div>;
  if (kind === 'reader') return <div className="vej-archive"><div className="vej-spine" /><div className="vej-page"><b /><i /><span /><span /><span /><span /><small /></div><div className="vej-bookmark" /></div>;
  if (kind === 'showcase_wall') return <div className="vej-gallery"><div className="vej-photo vej-photo-back" /><div className="vej-photo vej-photo-front"><i /><span /></div><div className="vej-viewfinder" /></div>;
  if (kind === 'aesthetic') return <div className="vej-ornament-aesthetic"><i /><i /><i /><span>{'\u2726'}</span></div>;
  return <div className="vej-ornament-neutral"><i /><span /><i /></div>;
}

// This screen reflects the existing pending request. It owns no timers,
// requests, progress percentages, admission decisions or forced minimum delay.
export default function VerseEntryLoading({ presentation }) {
  const { kind, name, nativeFontFamily } = presentation;
  return <div className={`verse-entry-journey vej-${kind}`} data-role="verse-entry-loading"
    data-entry-kind={kind} role="status" aria-live="polite" aria-busy="true">
    <div className="vej-content">
      <div className="vej-art" aria-hidden="true"><EntryArtwork kind={kind} /></div>
      <p className="vej-caption">{kind === 'aesthetic' ? 'Travelling to' : 'Entering'}</p>
      <p className="vej-title" style={nativeFontFamily ? { fontFamily: nativeFontFamily } : undefined}>{name}</p>
      <div className="vej-arrival" aria-hidden="true"><i /><i /><i /></div>
    </div>
  </div>;
}
