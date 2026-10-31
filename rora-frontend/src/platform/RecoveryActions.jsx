import { useState } from 'react';
export default function RecoveryActions({ action, files = [], onConfirmed }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const row = action?.pending;
  if (!row) return null;
  const run = async check => {
    setBusy(true); setError('');
    try {
      const result = await (check ? action.check() : action.retry(files));
      if (result) onConfirmed?.(result.data, { reconciled: result.reconciled === true });
    } catch (failure) { setError(failure?.response?.data?.message || failure?.message || 'Recovery is unavailable. Try checking again.'); }
    finally { setBusy(false); }
  };
  const settled = ['confirmed', 'failed'].includes(row.state);
  const fields = Array.isArray(row.snapshot?.fields) ? Object.fromEntries(row.snapshot.fields) : row.snapshot?.fields || {};
  const savedText = fields.text || fields.textContent || fields.caption || 'Submission without text.';
  return <div role="status" className="rora-recovery" style={{ padding: '8px 12px', fontSize: '0.85rem' }}>
    <p>{row.message || 'A saved submission is waiting. New draft edits stay separate.'}</p>
    {error ? <p>{error}</p> : null}
    <details><summary>Saved submission</summary><pre style={{ whiteSpace: 'pre-wrap', maxHeight: 160, overflow: 'auto' }}>{String(savedText)}</pre>
      {row.snapshot?.files?.length && !row.fileRefusal ? <p>Attachments must be reselected after restarting: {row.snapshot.files.map(file => file.name).join(', ')}</p> : null}
    </details>
    {!settled ? <><button type="button" disabled={busy} onClick={() => run(true)}>Check outcome</button>{' '}
      <button type="button" disabled={busy || row.attempts >= 6 || Date.now() - row.at > 86400000} onClick={() => run(false)}>Retry saved submission</button>{' '}
      <button type="button" onClick={action.cancel}>Stop waiting</button></> : <button type="button" onClick={action.clear}>Clear saved attempt</button>}
  </div>;
}
