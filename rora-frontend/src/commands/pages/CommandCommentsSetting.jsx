import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { refreshVerseEngagement } from '../../main/engagement/useVerseEngagement.js';
import { confirmRora } from '../../platform/confirmRora.js';
import useCommandRead from './useCommandRead.js';
import useCommandOperation from './useCommandOperation.js';
import { CommandTaskGroup, CommandTaskState } from './CommandTaskPage.jsx';

// Verse-side adapter (O18). The frozen Main component and API stay unchanged.
export default function CommandCommentsSetting() {
  const { verseId, verseActor } = useVerse();
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const operation = useCommandOperation(`verse:${verseId}:comments-setting`);
  const path = `/rora/main/verses/${verseId}/engagement-settings`;
  const read = useCommandRead(`verse:${verseId}:comments-setting`, async ({ signal }) => {
    const { data } = await axios.get(path, { signal, roraLocalVerseRead: true });
    if (typeof data?.commentsMembersOnly !== 'boolean') throw new Error('unavailable');
    return data;
  }, verseActor?.isCanonicalOwner === true, busy);
  if (!verseActor?.isCanonicalOwner) return null;
  const check = async () => {
    const pending = operation.current();
    const latest = await read.load();
    if (!operation.live()) return;
    if (pending && latest?.commentsMembersOnly === pending.body.commentsMembersOnly) {
      await operation.settle();
      refreshVerseEngagement(verseId);
      window.dispatchEvent(new CustomEvent('rora:verse-settings-updated', { detail: verseId }));
      setNotice('Confirmed from the current setting.');
    } else if (pending && typeof latest?.commentsMembersOnly === 'boolean') {
      await operation.settle();
      setNotice(latest.commentsMembersOnly
        ? 'Main comments still require Verse membership. Your change was not applied.'
        : 'Main comments still follow the post’s audience. Your change was not applied.');
    } else if (pending) setNotice('The update cannot be confirmed. It has not been sent again.');
  };
  const change = async value => {
    if (busy || operation.current() || read.state !== 'ready') return;
    const body = { commentsMembersOnly: value };
    if (!await operation.begin({ body })) return;
    setBusy(true); setNotice('');
    try {
      const { data } = await axios.patch(path, body);
      if (!operation.live()) return;
      if (data?.commentsMembersOnly !== value) throw new Error('unconfirmed');
      await operation.settle();
      refreshVerseEngagement(verseId);
      window.dispatchEvent(new CustomEvent('rora:verse-settings-updated', { detail: verseId }));
      setNotice(value ? 'Main comments now require Verse membership.' : 'Main comments now follow the post’s audience.');
      confirmRora('Comment access saved');
      await read.load();
    } catch (error) {
      if (!operation.live()) return;
      const refused = [400, 401, 403, 404, 409, 422, 429].includes(error.response?.status);
      if (refused) await operation.settle();
      setNotice(refused ? 'Comment access was not changed. Refresh the setting before trying again.' : 'The update cannot be confirmed. Check its current value before another change.');
      if ([401, 403, 404].includes(error.response?.status)) read.deny();
    } finally { if (operation.live()) setBusy(false); }
  };
  return <section className="cp-task-page"><CommandTaskGroup title="Comments on Main" icon={MessageSquare}>
    <p className="cp-task-description">Applies to comments on this Verse’s posts in Rora Main. Reader and Showcase discussions keep their own access rules.</p>
    {read.state === 'ready' ? <label className="v-command-panel-resource-check"><input type="checkbox" checked={read.data.commentsMembersOnly} disabled={busy || Boolean(operation.pending)} onChange={event => change(event.target.checked)} /><span>Require Verse membership</span></label>
      : <CommandTaskState state={read.state} title={read.state === 'loading' ? 'Loading comment access…' : 'Comment access is unavailable'} onRetry={read.load} />}
    {notice && <p role="status">{notice}</p>}
    {operation.pending && <button type="button" disabled={busy} onClick={check}>Check current setting</button>}
  </CommandTaskGroup></section>;
}
