import { useState } from 'react';

// Inline confirmation inherits each Verse's surface and button styling.
export default function ComposerRecoveryExit({ stages, disabled, className = '', onRecovered }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const style = { minHeight: 48, minWidth: 48 };
  if (stages.recovery && stages.mediaRefused) return <button type="button" className={className} style={style} disabled={disabled || busy} onClick={async () => {
    setBusy(true);
    try { await stages.editRefusedMedia(); } finally { setBusy(false); }
  }}>Edit draft</button>;
  if (stages.recovery && stages.textRefused) return <button type="button" className={className} style={style} disabled={disabled || busy} onClick={async () => {
    setBusy(true);
    try { await stages.editRefusedText(); } finally { setBusy(false); }
  }}>Edit draft</button>;
  if (!stages.recovery || stages.canSeparate === false) return null;
  if (stages.uploadRecovery) return <div role="status">
    <p>Keep this draft or remove the file using its remove control.</p>
    {stages.uploadCanRetry ? <button type="button" className={className} style={style} disabled={disabled || busy} onClick={async () => {
      setBusy(true);
      try { await stages.retryUpload(); } finally { setBusy(false); }
    }}>Retry upload</button> : null}
  </div>;
  return confirm ? <div role="alertdialog" aria-label="Use this draft for a new post?">
    <p>Publication was not confirmed. The earlier post may still appear. This does not cancel it. Your draft will be kept for a separate post with a new upload.</p>
    <button type="button" className={className} style={style} disabled={disabled || busy} onClick={() => setConfirm(false)}>Keep checking</button>
    <button type="button" className={className} style={style} disabled={disabled || busy} onClick={async () => {
      setBusy(true);
      try { const result = await stages.separate(); if (result) onRecovered?.(result); setConfirm(false); }
      finally { setBusy(false); }
    }}>Use draft for a new post</button>
  </div> : <button type="button" className={className} style={style} disabled={disabled} onClick={() => setConfirm(true)}>Use draft for a new post</button>;
}
