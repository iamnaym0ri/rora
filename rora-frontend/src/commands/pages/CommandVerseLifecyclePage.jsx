import { useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import axios from '../../axios.jsx';
import { confirmRora } from '../../platform/confirmRora.js';
import { confirmDestructive, VERSE_LIFECYCLE_ACTION } from '../commandConfirmation.js';
import { commandOutcome } from '../commandOutcome.js';
import useCommandOperation from './useCommandOperation.js';
import useCommandRead from './useCommandRead.js';
import { useCommandPageBack } from './commandPageGuard.js';
import { CommandTaskPage, CommandTaskGroup, CommandTaskRow, CommandTaskState } from './CommandTaskPage.jsx';

// `inline` (the phone, owner 28 Oct): the Danger zone is open on Content and
// identity itself, as its last block, with no page of its own to step into.
export default function CommandVerseLifecyclePage({ verseId, verseName, actor, inline = false }) {
  const [opened, setOpen] = useState(false);
  const open = inline || opened;
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const flight = useRef(false);
  const [canRetry, setCanRetry] = useState(false);
  const op = useCommandOperation(`verse:${verseId}:lifecycle`);
  const read = useCommandRead(`verse:${verseId}:archived`, async ({ signal }) => {
    const { data } = await axios.get('/verses/archived', { signal, roraLocalVerseRead: true });
    if (!Array.isArray(data?.verses)) throw new Error('unavailable');
    return data;
  }, actor?.isCanonicalOwner === true && open, busy);
  useCommandPageBack(opened && !inline, () => { if (!busy) setOpen(false); });
  if (!actor?.isCanonicalOwner) return null;
  const archived = read.data?.verses || [];
  const currentArchived = archived.some(item => String(item.verse_id) === String(verseId));
  const check = async (retry = false) => {
    if (flight.current) return;
    const pending = op.current(); if (!pending) return;
    flight.current = true; setBusy(true); setCanRetry(false);
    try {
      const data = await read.load();
      if (!data || !op.live()) { setNotice('Saved status couldn’t be checked. Nothing was resent.'); return; }
      const isArchived = data.verses.some(item => String(item.verse_id) === String(pending.id));
      if (pending.action === 'archive' && isArchived) {
        await op.settle(pending.operationId); setNotice('Archive confirmed. Everything is kept for Restore.');
      } else if (retry === true) {
        // Restore absence alone is not a receipt. The same-body repeat returns
        // active/changed:false when already restored, including after re-entry.
        const response = pending.action === 'archive'
          ? await axios.post(`/verses/${encodeURIComponent(String(pending.id))}/archive`, pending.body)
          : await axios.post(`/verses/${encodeURIComponent(String(pending.id))}/restore`, pending.body);
        if (!op.live()) return;
        if (response.data?.ok !== true || response.data.status !== (pending.action === 'archive' ? 'archived' : 'active')) throw new Error('unconfirmed');
        await op.settle(pending.operationId); await read.load();
        setNotice(pending.action === 'archive' ? 'Archive confirmed. Everything is kept for Restore.' : 'Restore confirmed. This Verse is active.');
      } else { setCanRetry(true); setNotice('This list does not confirm the change. You can retry the same change.'); }
    } catch { setNotice('Saved status couldn’t be confirmed. Check again before retrying.');
    } finally { flight.current = false; setBusy(false); }
  };
  const change = async (action, id, name) => {
    if (flight.current || op.current() || read.state !== 'ready') return;
    flight.current = true;
    try {
      if (action === 'archive' && !await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_ARCHIVE, { name, confirmLabel: `Archive ${name || 'this Verse'}` })) return;
      setBusy(true); setNotice('');
      if (!await op.begin({ action, id, body: {} })) { setNotice('No request was sent. This device couldn’t keep the pending change.'); return; }
      const response = action === 'archive'
        ? await axios.post(`/verses/${encodeURIComponent(String(id))}/archive`)
        : await axios.post(`/verses/${encodeURIComponent(String(id))}/restore`);
      if (!op.live()) return;
      if (response.data?.status !== (action === 'archive' ? 'archived' : 'active') || response.data?.ok !== true) throw new Error('unconfirmed');
      await op.settle();
      const message = action === 'archive' ? `${name} is archived. Everything is kept for Restore.`
        : response.data.changed === false ? `${name} is already active.` : `${name} is restored.`;
      setNotice(message); confirmRora(message); await read.load();
    } catch (error) {
      if (!op.live()) return;
      const result = commandOutcome({ error });
      if (result.outcomeState !== 'uncertain') await op.settle();
      setNotice(result.message);
    } finally { flight.current = false; setBusy(false); }
  };
  const body = <>
        <p>Archive hides a Verse from active lists and stops people entering it. Content, members and design are kept for Restore.</p>
        {notice && <p role="status">{notice}</p>}
        {op.pending && <><button disabled={busy} onClick={() => check(false)}>Check saved status</button>{canRetry && <button disabled={busy} onClick={() => check(true)}>Retry same change</button>}</>}
        {read.state !== 'ready' ? <CommandTaskState state={read.state} title="Archived Verses couldn’t be loaded." onRetry={read.load} /> : <>
          {!currentArchived && <CommandTaskGroup title="This Verse"><CommandTaskRow label={`Archive ${verseName || 'this Verse'}`} disabled={busy || !!op.pending} onOpen={() => change('archive', verseId, verseName || 'This Verse')} /></CommandTaskGroup>}
          <CommandTaskGroup title="Restore an archived Verse">{archived.length ? archived.map(item => <CommandTaskRow key={item.verse_id} label={item.name || 'Archived Verse'} value="Archived" description="Restore access with its content and members intact." disabled={busy || !!op.pending} onOpen={() => change('restore', item.verse_id, item.name || 'This Verse')} />) : <p>No archived Verses.</p>}</CommandTaskGroup>
        </>}
      </>;
  if (inline) return <section className="cp-task-page cp-danger-zone" data-role="command-panel-verse-lifecycle" data-cp-owned-dirty="true" aria-labelledby="cp-danger-zone-title">
    <h3 id="cp-danger-zone-title" className="cp-danger-zone-title"><TriangleAlert size={18} aria-hidden="true" />Danger zone</h3>
    {body}
  </section>;
  return <div className="cp-task-page" data-role="command-panel-verse-lifecycle" data-cp-owned-dirty="true">
    {!open ? <CommandTaskGroup><CommandTaskRow label="Danger zone" description="Archive this Verse or restore an archived Verse you own." onOpen={() => setOpen(true)} /></CommandTaskGroup>
      : <CommandTaskPage title="Danger zone" onBack={() => { if (!busy) setOpen(false); }}>
        <p>Archive hides a Verse from active lists and stops people entering it. Content, members and design are kept for Restore.</p>
        {notice && <p role="status">{notice}</p>}
        {op.pending && <><button disabled={busy} onClick={() => check(false)}>Check saved status</button>{canRetry && <button disabled={busy} onClick={() => check(true)}>Retry same change</button>}</>}
        {read.state !== 'ready' ? <CommandTaskState state={read.state} title="Archived Verses couldn’t be loaded." onRetry={read.load} /> : <>
          {!currentArchived && <CommandTaskGroup title="This Verse"><CommandTaskRow label={`Archive ${verseName || 'this Verse'}`} disabled={busy || !!op.pending} onOpen={() => change('archive', verseId, verseName || 'This Verse')} /></CommandTaskGroup>}
          <CommandTaskGroup title="Restore an archived Verse">{archived.length ? archived.map(item => <CommandTaskRow key={item.verse_id} label={item.name || 'Archived Verse'} value="Archived" description="Restore access with its content and members intact." disabled={busy || !!op.pending} onOpen={() => change('restore', item.verse_id, item.name || 'This Verse')} />) : <p>No archived Verses.</p>}</CommandTaskGroup>
        </>}
      </CommandTaskPage>}
  </div>;
}
