import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import axios from '../../axios.jsx';
import useImageSavePolicy from '../../components/media/useImageSavePolicy.js';
import { readContentPolicy } from '../../components/media/contentPolicy.js';
import useCommandOperation from './useCommandOperation.js';
import { CommandTaskGroup, CommandTaskState } from './CommandTaskPage.jsx';
import { confirmRora } from '../../platform/confirmRora.js';
import '../../components/media/image-viewer.css';

export default function CommandContentPolicy({ verseId }) {
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const read = useImageSavePolicy(verseId, true, busy);
  const operation = useCommandOperation(`verse:${verseId}:image-save-policy`);
  const mounted = useRef(false), flight = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const current = () => mounted.current && operation.live();
  const check = async () => {
    if (flight.current) return;
    const pending = operation.current();
    flight.current = true; setBusy(true);
    const latest = await read.load();
    flight.current = false;
    if (!current()) return;
    setBusy(false);
    if (!latest) { setNotice('The current setting is unavailable. Your change has not been sent again.'); return; }
    if (pending) await operation.settle(pending.operationId);
    if (current()) setNotice('Current setting loaded. Choose again if you want to change it.');
  };
  const change = async value => {
    if (flight.current || operation.current() || read.state !== 'ready' || !read.data?.capabilities.canManageContentPolicy) return;
    flight.current = true; setBusy(true); setNotice('');
    const body = { allowImageSave: value, expectedRevision: read.data.revision };
    try {
      if (!await operation.begin({ body }) || !current()) return;
      const pending = operation.current();
      // Retire an older warm read before PATCH can commit. No optimistic value.
      read.deny();
      const { data } = await axios.patch(read.path, body, { timeout: 15000 });
      if (!current()) return;
      const policy = readContentPolicy(data, verseId);
      if (policy.allowImageSave !== value || policy.revision !== body.expectedRevision + 1) throw Error('unconfirmed');
      await operation.settle(pending.operationId);
      if (!current()) return;
      confirmRora('Image download setting saved');
      await read.load();
    } catch (error) {
      if (!current()) return;
      const refused = [400, 401, 403, 404, 409, 429].includes(error.response?.status);
      if (refused) await operation.settle(operation.current()?.operationId);
      if (!current()) return;
      setNotice(refused ? 'The setting was not changed. Load its current value before choosing again.' : 'The change could not be confirmed. Check the current setting before choosing again.');
      read.deny();
    } finally { flight.current = false; if (current()) setBusy(false); }
  };
  return <section className="cp-task-page cp-content-policy"><CommandTaskGroup title="Image downloads" icon={Download}>
    <p className="cp-task-description">Allow people who can view this Verse’s images to save a copy. Screenshots remain available.</p>
    {read.state === 'ready' && read.data?.capabilities.canManageContentPolicy === true
      ? <label className="rora-content-policy-toggle"><input type="checkbox" checked={read.data.allowImageSave} disabled={busy || Boolean(operation.pending)} onChange={event => { void change(event.target.checked); }} /><span>Allow image downloads</span></label>
      : <CommandTaskState state={read.state === 'ready' ? 'denied' : read.state} title={read.state === 'loading' ? 'Loading image settings…' : 'Image settings are unavailable'} onRetry={check} />}
    {notice && <p role="status">{notice}</p>}
    {(operation.pending || notice) && <button type="button" disabled={busy} onClick={check}>Check current setting</button>}
  </CommandTaskGroup></section>;
}
