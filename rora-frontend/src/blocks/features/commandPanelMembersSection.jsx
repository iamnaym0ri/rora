import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { confirmRora } from '../../platform/confirmRora.js';
import { can, VERSE_CAPABILITY, resolveVerseActor } from '../../commands/verseAuthority.js';
import { commandOutcome } from '../../commands/commandOutcome.js';
import { readMemberHistoryPage } from '../../commands/governanceContract.js';
import { memberActions, memberActionLabels, memberRefusal, memberLinks } from '../../commands/memberGovernance.js';
import useCommandRead from '../../commands/pages/useCommandRead.js';
import useCommandOperation from '../../commands/pages/useCommandOperation.js';
import { useCommandPageBack } from '../../commands/pages/commandPageGuard.js';
import CommandLeaveSheet from '../../commands/pages/CommandLeaveSheet.jsx';
import CommandRolesPage from '../../commands/pages/CommandRolesPage.jsx';
import { CommandTaskPage, CommandTaskGroup, CommandTaskRow, CommandTaskState } from '../../commands/pages/CommandTaskPage.jsx';
import CommandRefreshButton from '../../commands/pages/CommandRefreshButton.jsx';
import { DEFAULT_PFP_URL, normalizeAvatarSource } from '../../main/utils/profileDefaults.js';

const nameOf = member => member?.display_name || member?.username || 'Member';

// A picture that fails to load falls back to the default avatar instead of a
// broken-image glyph. The failure belongs to that picture: a refreshed roster
// with a new picture tries again.
function MemberAvatar({ member, size, ownPicture = null }) {
  const wanted = normalizeAvatarSource(ownPicture || member?.avatar_url);
  const [failedSrc, setFailedSrc] = useState(null);
  const src = failedSrc === wanted ? DEFAULT_PFP_URL : wanted;
  return <img className="cp-member-avatar" src={src} width={size} height={size} alt="" aria-hidden="true"
    onError={src === DEFAULT_PFP_URL ? undefined : () => setFailedSrc(wanted)} />;
}
const dateOf = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString() : 'Date unavailable';
const blank = { action: '', note: '', durationMinutes: 60, targetRole: 'member' };

function MemberHistory({ verseId, member, actor }) {
  const count = useRef(1);
  const history = useCommandRead(`verse:${verseId}:history:${member.subaccount_id}`, async ({ signal }) => {
    let cursor, result, events = [];
    for (let page = 0; page < count.current; page++) {
      result = await readMemberHistoryPage(axios, { verseId, subaccountId: member.subaccount_id, actor, cursor, signal });
      if (result.state !== 'ready') throw Object.assign(new Error('unavailable'), result.state === 'denied' ? { response: { status: 403 } } : {});
      events.push(...result.events); cursor = result.nextCursor;
      if (!cursor) break;
    }
    return { ...result, events: [...new Map(events.map(event => [event.id, event])).values()] };
  }, actor.role === 'owner' && !!member.subaccount_id);
  return <>
    <p>Moderation actions and your private notes about this member. Only you can read this history.</p>
    {history.state !== 'ready' && <CommandTaskState state={history.state} title={history.state === 'loading' ? 'Loading history…' : 'History couldn’t be loaded.'} onRetry={history.load} />}
    {history.state === 'ready' && <>
      {!history.data.events.length && <p>No recorded actions or notes in this history.</p>}
      <CommandTaskGroup>{history.data.events.map(event => <CommandTaskRow key={event.id}
        label={memberActionLabels[event.metadata?.action] || (event.metadata?.note ? 'Owner note' : event.summary || 'Member action')}
        value={event.metadata?.note || event.summary} description={dateOf(event.created_at)} />)}</CommandTaskGroup>
      {history.data.complete ? <p>End of recorded history.</p> : <button disabled={history.reading} onClick={() => { count.current++; void history.load(); }}>Load older history</button>}
    </>}
  </>;
}

// Invites live in this section's Settings (Create invite link), so the
// roster no longer repeats them (owner, 28 Oct).
export default function CommandPanelMembersSection({ initialMemberId = null, initialMemberQuery = '', reportAvailable = false }) {
  const { rawPayload, currentUserRole, userSubAccount, ownerUserId, verseId, verseActor, verseRuntime, emitIntent } = useVerse();
  const viewerId = verseRuntime?.userId ?? userSubAccount?.user_id;
  const actor = verseActor || resolveVerseActor({ viewerUserId: viewerId, ownerUserId, role: currentUserRole,
    membership: userSubAccount?.membership, customRoles: rawPayload?.verse?.governance?.roles });
  const owner = actor.role === 'owner', allowed = can(actor, VERSE_CAPABILITY.MEMBERS_VIEW);
  const [query, setQuery] = useState(initialMemberQuery), [selectedId, setSelectedId] = useState(initialMemberId);
  const [page, setPage] = useState('member'), [rolesOpen, setRolesOpen] = useState(false);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [leave, setLeave] = useState(false), [confirm, setConfirm] = useState(false);
  const [draft, setDraft, savedDraft] = useDurableDraft(`verse:${verseId}:member:${selectedId}:action`, blank);
  const op = useCommandOperation(`verse:${verseId}:member-control`);
  const flight = useRef(false), scroll = useRef(0);
  const base = `/verses/${encodeURIComponent(String(verseId))}`;
  const roster = useCommandRead(`verse:${verseId}:members:${owner}`, async ({ signal }) => {
    const { data } = await axios.get(`${base}/members`, { signal, roraLocalVerseRead: true, params: owner ? { include_historical: 'true' } : undefined });
    if (!Array.isArray(data?.members)) throw new Error('unavailable');
    return data;
  }, allowed, busy);
  const roles = useCommandRead(`verse:${verseId}:member-roles`, async ({ signal }) => {
    const { data } = await axios.get(`${base}/roles`, { signal, roraLocalVerseRead: true });
    if (!Array.isArray(data?.roles)) throw new Error('unavailable');
    return data;
  }, allowed, busy);
  const members = roster.state === 'denied' ? [] : (roster.data?.members || []).map(member =>
    String(member.id) === String(ownerUserId) ? { ...member, role: 'owner' } : member);
  const selected = members.find(member => String(member.id) === String(selectedId));
  const available = memberActions(actor, selected, roles.state === 'ready' ? roles.data.roles : null, viewerId);
  const roleLabel = member => member.custom_role ? roles.data?.roles.find(role => role.id === member.custom_role)?.label || 'Custom role'
    : member.role === 'mod' ? 'Moderator' : member.role === 'owner' ? 'Owner' : 'Member';
  const changedFields = Boolean(draft.note) || Number(draft.durationMinutes) !== 60
    || (draft.action === 'set_role' && draft.targetRole !== (selected?.custom_role || selected?.role));
  const returnToMember = () => { savedDraft.discard(); setPage('member'); setConfirm(false); };
  const back = () => {
    if (busy) return;
    if (confirm) { setConfirm(false); return; }
    if (['action','note'].includes(page) && changedFields) { setLeave(true); return; }
    if (page !== 'member') { returnToMember(); return; }
    setSelectedId(null); setNotice('');
    requestAnimationFrame(() => {
      const node = [...document.querySelectorAll('[data-role="command-panel-member-preview"] [data-member-id]')]
        .find(row => row.dataset.memberId === String(selectedId));
      node?.focus({ preventScroll: true });
      const scroller = node?.closest('.v-command-panel-body');
      if (scroller) scroller.scrollTop = scroll.current;
    });
  };
  useCommandPageBack(selectedId != null && !rolesOpen, back);
  useEffect(() => { setSelectedId(initialMemberId); setQuery(initialMemberQuery); setPage('member'); }, [initialMemberId, initialMemberQuery]);
  const refresh = async () => { const [data] = await Promise.all([roster.load(), roles.load()]); return data; };
  const recover = async () => {
    const pending = op.current(); if (!pending || flight.current) return;
    flight.current = true; setBusy(true);
    try {
      if (pending.kind === 'note') {
        const result = await readMemberHistoryPage(axios, { verseId, subaccountId: pending.subaccountId, actor });
        if (result.state !== 'ready') { setNotice('History couldn’t be checked. The note is still unconfirmed.'); return; }
        // A matching sentence is not proof of this request: notes expose no operation ID.
        setNotice('History checked. The note’s submission is still unconfirmed. Review history before adding another note. Your draft is kept.');
      } else {
        const data = await roster.load(); if (!data) { setNotice('Current membership couldn’t be checked. The submitted change is kept.'); return; }
        const member = data.members.find(row => String(row.subaccount_id) === String(pending.subaccountId));
        setNotice(member ? `Current member: ${roleLabel(member)} · ${member.status}${member.restriction?.mutedUntil ? ` · Timeout until ${dateOf(member.restriction.mutedUntil)}` : ''}. Review this value before another action.`
          : 'This person is no longer in the available roster. The action’s outcome is unconfirmed.');
      }
      if (op.live()) await op.settle(pending.operationId);
    } finally { flight.current = false; setBusy(false); }
  };
  const submit = async () => {
    if (!selected?.subaccount_id || flight.current || op.current() || roster.state !== 'ready') return;
    const note = page === 'note';
    if (note ? !owner || !draft.note.trim() : !available.includes(draft.action)) return;
    const body = note ? { note: draft.note.trim() } : { action: draft.action,
      ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
      ...(draft.action === 'mute' ? { durationMinutes: Number(draft.durationMinutes) } : {}),
      ...(draft.action === 'set_role' ? { targetRole: draft.targetRole } : {}) };
    if (draft.action === 'mute' && (!Number.isInteger(body.durationMinutes) || body.durationMinutes < 1 || body.durationMinutes > 43200)) { setNotice('Choose a timeout from 1 to 43,200 minutes.'); return; }
    flight.current = true; setBusy(true); setNotice('');
    try {
      if (!await op.begin({ kind: note ? 'note' : 'moderate', subaccountId: selected.subaccount_id, body })) { setNotice('This change could not be saved on this device. No request was sent.'); return; }
      if (!op.live()) return;
      const response = await axios.post(`${base}/members/${encodeURIComponent(String(selected.subaccount_id))}/${note ? 'notes' : 'moderate'}`, body);
      if (!op.live()) return;
      if (response.data?.ok !== true) throw new Error('unconfirmed');
      await op.settle();
      const message = note ? 'Owner note saved. Only you can read it.' : `${memberActionLabels[body.action]} saved for ${nameOf(selected)}.`;
      returnToMember(); setNotice(message); confirmRora(message);
      await refresh();
      void emitIntent?.({ type: 'REFRESH_VERSE_MEMBERS', from: 'CommandPanelMembersSection', payload: { verseId, subaccount_id: selected.subaccount_id } });
    } catch (error) {
      if (!op.live()) return;
      const outcome = commandOutcome({ error });
      if (outcome.outcomeState !== 'uncertain') await op.settle();
      setConfirm(false);
      setNotice(outcome.outcomeState === 'uncertain' ? 'The change is unconfirmed. Check its current state before another action.' : memberRefusal(error.response?.data?.reason));
      if ([401,403].includes(error.response?.status)) await refresh();
      if (['role_removed','unknown_role'].includes(error.response?.data?.reason)) await roles.load();
    } finally { flight.current = false; setBusy(false); }
  };
  if (!allowed) return <CommandTaskState state="denied" title="You no longer have access to members." />;
  if (rolesOpen && owner) return <CommandRolesPage verseId={verseId} onBack={() => setRolesOpen(false)} onChanged={refresh} />;
  const openMember = (member, event) => { scroll.current = event.currentTarget.closest('.v-command-panel-body')?.scrollTop || 0; setSelectedId(member.id); setPage('member'); setNotice(''); };
  // The owner first, then roles by how much they may do, then members (owner,
  // 28 Oct). A custom role's weight is its permission count; a moderator's is
  // what the built-in moderator role can do.
  const modPower = Object.values(VERSE_CAPABILITY).filter(capability => can(resolveVerseActor({ viewerUserId: -1, ownerUserId, role: 'mod', membership: { status: 'active' } }), capability)).length;
  const power = member => member.role === 'owner' ? Number.MAX_SAFE_INTEGER
    : member.custom_role ? (roles.data?.roles.find(role => role.id === member.custom_role)?.capabilities?.length || 1)
    : member.role === 'mod' ? modPower : 0;
  const filtered = members.filter(member => `${nameOf(member)} ${member.username || ''} ${roleLabel(member)}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => power(b) - power(a) || nameOf(a).localeCompare(nameOf(b)));
  const memberHeading = selectedId != null && page === 'member' && selected;
  // Your own row shows the picture your Verse profile shows on Overview.
  const ownPicture = userSubAccount?.profiledata?.pfp || userSubAccount?.avatar_url || null;
  const reportable = selected && reportAvailable && can(actor, VERSE_CAPABILITY.MODERATION_REPORT) && String(selected.id) !== String(viewerId);
  return <CommandTaskPage data-role="command-panel-member-preview" data-account-neutrality="recipe-neutral" data-persona-heading={selectedId != null && page === 'member' ? true : undefined}
    data-member-open={selectedId != null ? 'true' : undefined}
    verseScoped={selectedId == null} title={selectedId == null ? 'Members' : page === 'history' ? 'Member history' : page === 'note' ? 'Owner note' : page === 'action' ? memberActionLabels[draft.action] || 'Member action' : nameOf(selected)}
    leading={memberHeading ? <MemberAvatar member={selected} size={56} ownPicture={String(selected.id) === String(viewerId) ? ownPicture : null} /> : null}
    meta={memberHeading ? `${roleLabel(selected)}${selected.status !== 'active' ? ` · ${selected.status}` : ''}` : null}
    onBack={selectedId != null ? back : null} actions={selectedId == null ? <CommandRefreshButton label="Refresh members" onRefresh={refresh} confirmation="Members refreshed" /> : null}>
    {notice && <p role="status">{notice}</p>}{savedDraft.notice && <p role="status">{savedDraft.notice}</p>}
    {op.pending && <><p>A submitted member change is awaiting confirmation.</p><button disabled={busy} onClick={recover}>Check current state</button></>}
    {roster.state !== 'ready' && <CommandTaskState state={roster.state} title={roster.state === 'loading' ? 'Loading members…' : roster.state === 'denied' ? 'You no longer have access to members.' : 'Members couldn’t be refreshed. Showing the last available list.'} onRetry={refresh} />}
    {selectedId == null ? <>
      <label>Search members<input type="search" value={query} autoComplete="off" onChange={e => setQuery(e.target.value)} placeholder="Name or role…" /></label>
      {/* The list sits under the search and scrolls within itself past five rows. */}
      <div className="cp-member-list" data-role="member-list" data-scrolls={filtered.length > 5 ? 'true' : undefined}>
      <CommandTaskGroup quiet title={`${filtered.length} ${filtered.length === 1 ? 'member' : 'members'}`}>{filtered.map(member => <CommandTaskRow key={member.id} data-member-id={member.id} label={nameOf(member)} value={roleLabel(member)}
        leading={<MemberAvatar member={member} size={48} ownPicture={String(member.id) === String(viewerId) ? ownPicture : null} />}
        description={member.status !== 'active' ? member.status : member.restriction?.mutedUntil ? `Timeout until ${dateOf(member.restriction.mutedUntil)}` : undefined} onOpen={event => openMember(member, event)} />)}</CommandTaskGroup>
      </div>
      {roster.state === 'ready' && !filtered.length && <p>{query ? 'No members match this search.' : 'No members to show.'}</p>}
      {owner && <CommandTaskGroup title="Roles" icon={ShieldCheck}><CommandTaskRow label="Manage roles" description="Choose what each role can do" onOpen={() => setRolesOpen(true)} /></CommandTaskGroup>}
    </> : !selected ? <CommandTaskState state="unavailable" title="This member is no longer in the available roster." /> : page === 'history' ? <MemberHistory key={selected.subaccount_id} verseId={verseId} member={selected} actor={actor} />
      : page === 'note' && !owner ? <CommandTaskState state="denied" title="Only the owner can read or add owner notes." /> : ['action','note'].includes(page) ? <>
        <p>{nameOf(selected)} · {roleLabel(selected)}</p>
        {page === 'note' ? <p>Only you, the owner, can read this note. It is saved in this member’s history.</p> : <p>{draft.action === 'kick' ? 'They will leave this Verse and may join again if its access rules allow it.' : draft.action === 'ban' ? 'They will leave this Verse and cannot rejoin until unbanned.' : draft.action === 'mute' ? 'They will be unable to post or comment until the timeout ends.' : draft.action === 'set_role' ? 'Their permissions will change to those of the selected role.' : 'This changes the member’s current restriction.'}</p>}
        {!confirm && <>
          {draft.action === 'mute' && <label>Timeout in minutes<input type="number" min={1} max={43200} value={draft.durationMinutes} disabled={busy || !!op.pending} onChange={e => setDraft({ ...draft, durationMinutes: e.target.value })} /></label>}
          {draft.action === 'set_role' && <label>New role<select value={draft.targetRole} disabled={busy || !!op.pending || roles.state !== 'ready'} onChange={e => setDraft({ ...draft, targetRole: e.target.value })}><option value="member">Member</option><option value="mod">Moderator</option>{roles.data?.roles.map(role => <option key={role.id} value={role.id}>{role.label}</option>)}</select></label>}
          <label>{page === 'note' ? 'Private owner note' : 'Action note (optional)'}<textarea rows={4} maxLength={280} value={draft.note} disabled={busy || !!op.pending} onChange={e => setDraft({ ...draft, note: e.target.value })} /></label>
          <button className="v-command-panel-control-submit" disabled={busy || !!op.pending || roster.state !== 'ready' || (page === 'note' && !draft.note.trim()) || (draft.action === 'set_role' && draft.targetRole === (selected.custom_role || selected.role))} onClick={() => page === 'note' ? submit() : setConfirm(true)}>{page === 'note' ? 'Save owner note' : 'Review change'}</button>
        </>}
        {confirm && <><p>{memberActionLabels[draft.action]} for {nameOf(selected)}{draft.action === 'set_role' ? `: ${roles.data?.roles.find(role => role.id === draft.targetRole)?.label || draft.targetRole}` : draft.action === 'mute' ? ` for ${draft.durationMinutes} minutes` : ''}?</p>
          <div className="v-command-panel-control-surface-foot"><button disabled={busy || !!op.pending} onClick={submit}>{busy ? 'Saving…' : 'Confirm change'}</button><button disabled={busy} onClick={() => setConfirm(false)}>Keep editing</button></div></>}
      </> : <>
        {selected.bio && <p className="cp-member-bio">{selected.bio}</p>}
        {memberLinks(selected.links).map(link => <p key={link.url}><a href={link.url} target="_blank" rel="noreferrer">{link.label}</a></p>)}
        {selected.restriction?.mutedUntil && <CommandTaskRow label="Timeout" value={`Until ${dateOf(selected.restriction.mutedUntil)}`} />}
        {savedDraft.hasSaved && (draft.action || owner) && <CommandTaskGroup><CommandTaskRow label="Continue saved draft" onOpen={() => setPage(draft.action ? 'action' : 'note')} /><CommandTaskRow label="Discard saved draft" onOpen={() => setLeave(true)} /></CommandTaskGroup>}
        {(available.length > 0 || reportable) && <CommandTaskGroup title="Member actions">
          {available.map(action => <CommandTaskRow key={action} label={memberActionLabels[action]} disabled={savedDraft.hasSaved} onOpen={() => { setDraft({ ...blank, action, targetRole: selected.custom_role || selected.role }); setPage('action'); setNotice(''); }} />)}
          {reportable && <CommandTaskRow label="Report member" onOpen={() => emitIntent({ type: 'OPEN_REPORT_TARGET_SHEET', from: 'CommandPanelMembersSection', payload: { target_type: 'user', reported_user_id: selected.id, contextLabel: nameOf(selected) } })} />}
        </CommandTaskGroup>}
        {!owner && can(actor, VERSE_CAPABILITY.MEMBERS_MODERATE) && !available.length && String(selected.id) !== String(viewerId) && <p>{roles.state !== 'ready' ? 'Roles couldn’t be checked. Refresh before moderating.' : 'Moderators cannot act on peers or the owner.'}</p>}
        {owner && selected.subaccount_id && <CommandTaskGroup title="Owner only"><CommandTaskRow label="Add private note" disabled={savedDraft.hasSaved} onOpen={() => { setPage('note'); }} /><CommandTaskRow label="Member history" onOpen={() => setPage('history')} /></CommandTaskGroup>}
      </>}
    <CommandLeaveSheet open={leave} onKeepEditing={() => setLeave(false)} onDiscard={() => { setLeave(false); returnToMember(); }} />
  </CommandTaskPage>;
}
