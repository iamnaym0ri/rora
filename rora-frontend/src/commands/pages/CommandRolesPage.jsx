import { useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { confirmRora } from '../../platform/confirmRora.js';
import { commandOutcome } from '../commandOutcome.js';
import { roleCapabilityOptions, mergeRoleCapabilitySelection } from '../governanceContract.js';
import { roleWireList, sameRoles, rolePermissionGroup, roleSaveRefusal } from '../memberGovernance.js';
import useCommandRead from './useCommandRead.js';
import useCommandOperation from './useCommandOperation.js';
import { useCommandPageBack } from './commandPageGuard.js';
import CommandLeaveSheet from './CommandLeaveSheet.jsx';
import { Plus, ShieldCheck } from 'lucide-react';
import { CommandTaskPage, CommandTaskGroup, CommandTaskRow, CommandTaskState } from './CommandTaskPage.jsx';

export default function CommandRolesPage({ verseId, onBack, onChanged }) {
  const base = `/verses/${encodeURIComponent(String(verseId))}/roles`;
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null), [removing, setRemoving] = useState(false), [leave, setLeave] = useState(false);
  const [draft, setDraft, savedDraft] = useDurableDraft(`verse:${verseId}:role-editor`, null);
  const op = useCommandOperation(`verse:${verseId}:roles`);
  const flight = useRef(false);
  const pageRef = useRef(null);
  // Creating or editing a role is its own page (owner, 28 Oct): it starts at the top.
  useEffect(() => {
    const scroller = pageRef.current?.closest('.v-command-panel-body, .v-command-panel-content');
    if (scroller) scroller.scrollTop = 0;
  }, [editing, removing]);
  const outcomeRef = useRef(null);
  useEffect(() => {
    if (!notice || busy) return;
    const frame = requestAnimationFrame(() => outcomeRef.current?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [notice, busy]);
  const read = useCommandRead(`verse:${verseId}:roles-editor`, async ({ signal }) => {
    const { data } = await axios.get(base, { signal, roraLocalVerseRead: true });
    if (!Array.isArray(data?.roles) || !Array.isArray(data.grantableCapabilities)) throw new Error('unavailable');
    return data;
  }, true, busy || !!draft);
  const roles = read.data?.roles || [];
  const original = roles.find(role => role.id === editing);
  const dirty = !!draft && (draft.isNew || !sameRoles([draft], [original || {}]));
  const closeEditor = () => { setEditing(null); setRemoving(false); savedDraft.discard(); };
  const back = () => {
    if (busy) return;
    if (removing) { setRemoving(false); return; }
    if (dirty) { setLeave(true); return; }
    if (editing != null) closeEditor(); else onBack();
  };
  useCommandPageBack(true, back);
  const recover = async () => {
    if (flight.current) return;
    const pending = op.current(); if (!pending) return;
    flight.current = true; setBusy(true);
    try {
      const current = await read.load();
      if (!current || !op.live()) { setNotice('Saved roles couldn’t be checked. Your submitted change is kept.'); return; }
      const matched = sameRoles(current.roles, pending.body.roles);
      await op.settle(pending.operationId);
      setNotice(matched ? 'The saved roles match your change.' : 'The saved roles differ. Review them before saving again. Your draft is kept.');
      if (matched) { closeEditor(); onChanged(); }
    } finally { flight.current = false; setBusy(false); }
  };
  const save = async remove => {
    if (!draft || flight.current || op.current() || read.state !== 'ready') return;
    if (!/^[a-f0-9]{16}$/.test(draft.expectedRolesRevision || '')) {
      setNotice('Role changes are unavailable. Your draft is kept. Reopen Roles before trying again.'); return;
    }
    if (!remove && !/^[a-z][a-z0-9_]{0,31}$/.test(draft.id)) {
      setNotice('This role cannot be saved. Return to Roles and create a new role.'); return;
    }
    if (!remove && (!draft.label?.trim() || !draft.capabilities?.length)) {
      setNotice('Add a name and at least one permission.'); return;
    }
    const next = roles.filter(role => role.id !== editing);
    if (!remove) next.push({ ...draft, label: draft.label.trim() });
    const body = { roles: roleWireList(next), expectedRolesRevision: draft.expectedRolesRevision, ...(remove ? { removeRoleIds: [editing] } : {}) };
    flight.current = true; setBusy(true); setNotice('');
    try {
      if (!await op.begin({ body })) { setNotice('This change could not be saved on this device. No request was sent.'); return; }
      if (!op.live()) return;
      const response = await axios.put(base, body);
      if (!op.live()) return;
      if (!Array.isArray(response.data?.roles)) throw new Error('unconfirmed');
      const result = commandOutcome({ response, message: remove ? 'Role removed. Members keep their membership.' : 'Role saved.' });
      if (result.outcomeState === 'uncertain') throw new Error('unconfirmed');
      await op.settle(); setNotice(result.message);
      if (result.outcomeState === 'confirmed') { savedDraft.discard(); setEditing(null); setRemoving(false); confirmRora(result.message); }
      await read.load(); onChanged();
    } catch (error) {
      if (!op.live()) return;
      const result = commandOutcome({ error });
      if (result.outcomeState !== 'uncertain') await op.settle();
      const refusal = error.response?.data, code = refusal?.code;
      const roleMessage = roleSaveRefusal(refusal, body.roles);
      const revisionConflict = code === 'REVISION_CONFLICT' && refusal.reason === 'roles_changed';
      setNotice(revisionConflict ? 'Roles changed since you opened them. Your draft is kept. Review the current roles before saving again.'
        : code === 'ROLES_REVISION_INVALID' ? 'Roles couldn’t be saved. Your draft is kept. Reopen Roles before trying again.'
        : roleMessage || (code === 'ROLE_ID_HAS_HOLDERS' ? 'This role is no longer available. Return to Roles and create a new role.'
          : code === 'ROLE_REMOVAL_UNAVAILABLE' ? 'Role removal is unavailable. Nothing was saved.'
            : result.outcomeState === 'uncertain' ? 'The save is unconfirmed. Check saved roles before another change.' : result.message));
      if (revisionConflict || code === 'ROLE_IN_USE') {
        const current = await read.load();
        if (current && op.live()) setDraft(previous => previous && { ...previous, expectedRolesRevision: current.rolesRevision });
      }
    } finally { flight.current = false; setBusy(false); }
  };
  const start = role => { setNotice(''); setEditing(role?.id || ''); setDraft({ ...(role || { id: `role_${crypto.randomUUID().replaceAll('-', '').slice(0,20)}`, label: '', capabilities: [], isNew: true }), expectedRolesRevision: read.data.rolesRevision }); };
  const options = roleCapabilityOptions(read.data);
  const groups = [...new Set(options.map(option => rolePermissionGroup(option.key)))];
  return <CommandTaskPage ref={pageRef} data-member-open="true" data-role="command-panel-roles" title={removing ? 'Remove role?' : editing != null ? (draft?.isNew ? 'New role' : original?.label || 'Edit role') : 'Roles'} onBack={back}
    description={editing == null ? 'Choose a role to change what its members can do.' : undefined}>
    {read.state !== 'ready' && <CommandTaskState state={read.state} title={read.state === 'loading' ? 'Loading roles…' : 'Roles couldn’t be loaded.'} onRetry={read.load} />}
    {notice && (editing == null || read.state !== 'ready') && <p ref={outcomeRef} role="status">{notice}</p>}{savedDraft.notice && <p role="status">{savedDraft.notice}</p>}
    {op.pending && <button disabled={busy} onClick={recover}>Check saved roles</button>}
    {read.state === 'ready' && editing == null && <>
      {draft && <><CommandTaskRow label="Continue saved draft" onOpen={() => {
        // Older durable drafts predate the revision field. The submitted list
        // is rebuilt from this read, so only those drafts take its revision.
        if (!draft.expectedRolesRevision) setDraft({ ...draft, expectedRolesRevision: read.data.rolesRevision });
        setEditing(draft.isNew ? '' : draft.id);
      }} /><CommandTaskRow label="Discard saved draft" disabled={!!op.pending} onOpen={closeEditor} /></>}
      {roles.length > 0 && <CommandTaskGroup>{roles.map(role => <CommandTaskRow key={role.id} label={role.label} value={role.holderCount == null ? 'Member count unavailable' : `${role.holderCount} members`} disabled={!!draft} onOpen={() => start(role)} />)}</CommandTaskGroup>}
      {!roles.length && <div className="cp-empty-state" data-role="roles-empty">
        <ShieldCheck size={28} aria-hidden="true" />
        <strong>No custom roles yet</strong>
        <p>Create a role, choose what it may do, then give it to members from their page.</p>
      </div>}
      <button type="button" className="v-command-panel-control-submit cp-primary-wide" disabled={!!draft || !!op.pending || roles.length >= (read.data.limit || 8)} onClick={() => start(null)}><Plus size={18} aria-hidden="true" />Create role</button>
    </>}
    {read.state === 'ready' && editing != null && draft && (removing ? <>
      <p>{original?.holderCount == null ? 'The member count is unavailable.' : `${original.holderCount} members hold this role.`} They keep their membership and lose the permissions this role grants.</p>
      {notice && <p ref={outcomeRef} role="status">{notice}</p>}
      <div className="v-command-panel-control-surface-foot"><button disabled={busy || !!op.pending} onClick={() => save(true)}>Remove role</button><button disabled={busy} onClick={() => setRemoving(false)}>Keep role</button></div>
    </> : <>
      <label>Role name<input value={draft.label || ''} maxLength={40} disabled={busy || !!op.pending} onChange={e => setDraft({ ...draft, label: e.target.value })} /></label>
      <p>These permissions replace their usual role permissions. “Every member” permissions stay available to all active members.</p>
      {groups.map(group => <fieldset className="cp-permissions" key={group}><legend>{group}</legend>{options.filter(option => rolePermissionGroup(option.key) === group).map(option => <label key={option.key}>
        <input type="checkbox" checked={draft.capabilities.includes(option.key)} disabled={busy || !!op.pending} onChange={e => {
          const selected = e.target.checked ? [...draft.capabilities, option.key] : draft.capabilities.filter(key => key !== option.key);
          setDraft({ ...draft, capabilities: mergeRoleCapabilitySelection(draft, read.data, selected) });
        }} /><span>{option.label}{option.grantedByStanding && <small className="cp-control-help">Every member</small>}</span>
      </label>)}</fieldset>)}
      {notice && <p ref={outcomeRef} role="status">{notice}</p>}
      <div className="v-command-panel-control-surface-foot"><button className="v-command-panel-control-submit" disabled={busy || !!op.pending || !dirty} onClick={() => save(false)}>{busy ? 'Saving…' : 'Save role'}</button>
        {!draft.isNew && <button disabled={busy || !!op.pending} onClick={() => setRemoving(true)}>Remove role</button>}</div>
    </>)}
    <CommandLeaveSheet open={leave} onKeepEditing={() => setLeave(false)} onDiscard={() => { setLeave(false); closeEditor(); }} />
  </CommandTaskPage>;
}
