import './LoadingState.css';
import './ProcessingState.css';

// Release 2.2.19k (owner, H3): a work that is still being checked never shows as a blank tile. Rora's loading ring and
// "Processing" (LoadingState's compact look), built from spans so it can sit inside a work's button or picture frame.
// The work swaps itself in when its check finishes (useVerseWorkWatch.js).
export default function ProcessingState({ label = 'Processing', className = '' }) {
  return <span className={`rora-loading-state rora-loading-state--compact rora-processing-state${className ? ` ${className}` : ''}`}
    role="status">
    <span className="rora-loading-state__spinner" aria-hidden="true" />
    <span className="rora-loading-state__label">{label}</span>
  </span>;
}
