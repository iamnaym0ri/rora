import { useEffect, useRef, useState } from 'react';
import { Check, X, RotateCcw } from 'lucide-react';
import axios from '../../../axios.jsx';
import { useDurableDraft } from '../../../platform/useDurableDraft.js';
import { recoveryOwner, recoveryStore } from '../../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { generateIdempotencyKey } from '../../../verses/configCore/ownerConfigMutationAdapter.js';
import { confirmRora, failRora } from '../../../platform/confirmRora.js';
import { showcaseDefiniteFailure, showcaseFailureNotice } from './showcaseOperations.js';

// SC-3: tagline is a top-level builder field. Never patch a partial Showcase
// object: the legacy config edge deliberately merges only top-level keys.
export default function ShowcaseStatementEditor({ verseId, initialValue, actions, onClose, onSaved }) {
  const scope = `showcase:statement:${verseId}`;
  const [saved, setSaved, recovery] = useDurableDraft(scope, { text: initialValue, attempt: null },
    { storageType: value => value.attempt ? 'mutation' : 'draft' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const flight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const save = async () => {
    // A no-op must not allocate an operation or overwrite a canonical value.
    // An uncertain attempt still needs its exact-key, status-first settlement.
    if (flight.current || (!saved.attempt && saved.text.trim() === initialValue.trim())) return;
    flight.current = true; setBusy(true); setNotice('');
    const account = nativeSessionBoundary.account();
    const live = recoveryOwner(account);
    const request = saved.attempt || { builder_config: { tagline: saved.text.trim() }, idempotencyKey: generateIdempotencyKey() };
    try {
      if (saved.attempt) await actions.readRuntime(); // status first; retry only the exact keyed config
      else setSaved(old => ({ ...old, attempt: request }));
      if (recoveryStore.get(account, `draft:${scope}`)?.attempt?.idempotencyKey !== request.idempotencyKey || !await recoveryStore.flush()) {
        setNotice('This device could not preserve the statement request. No new request was sent. Keep this editor open.'); return;
      }
      if (!live()) return;
      const { data } = await axios.patch(`/verses/${encodeURIComponent(verseId)}/admin/config`, request, { roraLocalShowcaseOutcome: true });
      if (!live()) return;
      // Keep the keyed request if another editor has since mounted. Its
      // status-first replay can settle it without erasing that editor's state.
      if (!mounted.current) return;
      // builder_config is a frozen legacy column on this response. Only the
      // compiled projection confirms the raw value, including an explicit blank.
      if (typeof data?.verse?.compiled_payload?.manifest?.builderSurface?.tagline !== 'string') {
        setNotice('The saved statement could not be confirmed. Your draft is kept. Check and retry to confirm it.');
        return;
      }
      onSaved?.(data.verse);
      recovery.discard();
      confirmRora('Statement saved');
    } catch (error) {
      if (!live()) return;
      if (showcaseDefiniteFailure(error)) setSaved(old => ({ ...old, attempt: null }));
      const message = showcaseFailureNotice(error);
      setNotice(message); failRora(message);
    } finally { flight.current = false; if (live()) setBusy(false); }
  };
  return <section className="sw-compose sw-statement-editor" data-role="showcase-statement-editor">
    <h1 tabIndex={-1} data-showcase-destination-heading>Wall statement</h1>
    <p className="guide">Introduce this gallery. Leaving this blank uses your Verse description.</p>
    <label className="cl" htmlFor="sw-wall-statement">Statement</label>
    <textarea id="sw-wall-statement" className="sw-cinput stmt" maxLength={100} value={saved.text}
      disabled={busy || Boolean(saved.attempt)} onChange={event => setSaved(old => ({ ...old, text: event.target.value }))} />
    <p className="hint">{saved.text.length}/100 · Closing keeps your draft.</p>
    {(notice || recovery.notice) && <p className="sw-cmsg" role="status">{notice || recovery.notice}</p>}
    {saved.attempt && <p role="status">The original statement is kept until its save is confirmed.</p>}
    <div className="sw-cactions">
      <button className="sw-btn" type="button" aria-label="Close statement and keep draft" disabled={busy} onClick={onClose}><X size={20} /></button>
      <button className="sw-btn primary" type="button" aria-label={saved.attempt ? 'Check and retry statement' : 'Save statement'} disabled={busy || (!saved.attempt && saved.text.trim() === initialValue.trim())} onClick={save}>
        {saved.attempt ? <RotateCcw size={20} /> : <Check size={20} />}
      </button>
    </div>
  </section>;
}
