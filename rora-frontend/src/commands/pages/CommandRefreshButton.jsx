import { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { confirmRora } from '../../platform/confirmRora.js';

const MIN_SPIN_MS = 650;

// A task page's refresh (owner, 27 Oct): the icon turns while the read runs,
// for at least one visible turn, and a confirmation says it ran. `onRefresh`
// resolves truthy when the read succeeded; a failure keeps the page's own
// in-place error and shows no toast.
export default function CommandRefreshButton({ label, onRefresh, confirmation }) {
  const [spinning, setSpinning] = useState(false);
  const running = useRef(false);
  const run = async () => {
    if (running.current) return;
    running.current = true; setSpinning(true);
    const started = Date.now();
    let ok = false;
    try { ok = Boolean(await onRefresh?.()); } catch { ok = false; }
    const rest = MIN_SPIN_MS - (Date.now() - started);
    if (rest > 0) await new Promise(resolve => setTimeout(resolve, rest));
    running.current = false; setSpinning(false);
    if (ok && confirmation) confirmRora(confirmation);
  };
  return <button type="button" className="cp-task-icon cp-task-refresh" aria-label={label} aria-busy={spinning || undefined}
    data-spinning={spinning ? 'true' : undefined} onClick={run}>
    <RotateCcw size={20} aria-hidden="true" />
  </button>;
}
