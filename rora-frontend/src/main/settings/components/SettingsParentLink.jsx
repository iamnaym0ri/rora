import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import SettingsSectionCard from './SettingsSectionCard.jsx';
import SettingsRow from './SettingsRow.jsx';
import SettingsTextInput from './SettingsTextInput.jsx';
import SettingsSelect from './SettingsSelect.jsx';
import useParentLink from '../hooks/useParentLink.js';
import { parentLinkName } from '../parentLink.js';
import { US_REGIONS } from '../../../pages/auth/signupGates.js';
import ParentControlsPanel from './ParentControlsPanel.jsx';
import { controlsKey } from '../parentControls.js';
import { recoveryStore } from '../../../platform/browserRecovery.js';
import ParentDataPanel from './ParentDataPanel.jsx';
import { dataKey, detachedDataLink } from '../parentData.js';
import ParentDataRecovery from './ParentDataRecovery.jsx';

const permissionCopy = "A linked parent can manage the teen's privacy and account settings, see and limit time spent, restrict purchases, and review, download or request deletion of the teen's data. They can also change the usual minor privacy and recommendation defaults. Either person can end the link; the other will be notified.";
const actionNames = { invite: 'Send invitation', cancel: 'Cancel invitation', accept: 'Accept invitation', decline: 'Decline invitation', end: 'End parent link' };
const eligibilityCopy = {
  account_restricted: 'Parent links are unavailable while this account is restricted.',
  not_known_minor: 'This account is not eligible to invite a parent.',
  region_not_supported: 'Parent links are not available in your state.',
  region_required: 'Choose your state to check whether parent links are available.',
};
function expiry(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleString() : 'the expiry shown when status is refreshed';
}
export default function SettingsParentLink({ accountId, innerRef }) {
  // Remount by accountId at the Settings boundary: typed names and confirmations
  // are private local UI state too, even when no request has been dispatched.
  const model = useParentLink(accountId);
  const [username, setUsername] = useState(''), [region, setRegion] = useState('');
  const [choice, setChoice] = useState(null), [confirmed, setConfirmed] = useState(false);
  const [working, setWorking] = useState({});
  const onWorking = useCallback((id, value) => setWorking(previous => previous[id] === value ? previous : { ...previous, [id]: value }), []);
  const controlsWorking = useCallback((id, value) => onWorking(`${id}:controls`, value), [onWorking]);
  const dataWorking = useCallback((id, value) => onWorking(`${id}:data`, value), [onWorking]);
  const linkWorking = id => working[`${id}:controls`] || working[`${id}:data`];
  const heading = useRef(null);
  const snapshot = model.snapshot;
  const locked = model.loading || model.busy || Boolean(model.pending || model.error);
  const teen = snapshot?.asTeen, parent = snapshot?.asParent;
  const activeIds = new Set([teen?.link?.linkId, ...(parent?.links || []).map(row => row.linkId)].filter(Boolean));
  const detached = !model.loading ? recoveryStore.entries(accountId, 'mutation:parent-link:data:').filter(row => !activeIds.has(row.value?.linkId)) : [];
  useEffect(() => { if (choice) heading.current?.focus(); }, [choice]);
  useEffect(() => { if (model.notice) toast(model.notice); }, [model.notice]);
  const choose = (kind, row = null) => {
    setConfirmed(false);
    setChoice({ kind, target: row?.invitationId || row?.linkId || null, row, snapshot, username: username.trim() });
  };
  const currentChoice = choice?.snapshot === snapshot && !locked && !linkWorking(choice?.target) ? choice : null;
  const submit = async event => {
    event.preventDefault();
    if (!confirmed || !currentChoice) return;
    await model.submit(choice.kind, choice.target, { confirm: true, ...(choice.kind === 'invite' ? { parentUsername: choice.username } : {}) });
    setChoice(null); setConfirmed(false);
  };
  const linkRow = row => <div key={row.linkId}>
    <SettingsRow label={`Linked ${row.role === 'teen' ? 'parent' : 'teen'}: ${parentLinkName(row.role === 'teen' ? row.parent : row.teen)}`} description="This parent link is active.">
      <button type="button" className="main-settings-connected-btn" disabled={locked || linkWorking(row.linkId) || Boolean(recoveryStore.get(accountId, controlsKey(row.linkId)) || recoveryStore.get(accountId, dataKey(row.linkId)))} onClick={() => choose('end', row)}>End parent link</button>
    </SettingsRow>
    <ParentControlsPanel accountId={accountId} link={row} onWorking={controlsWorking} onInvalidated={() => model.refresh()} />
    <ParentDataPanel accountId={accountId} link={row} onWorking={dataWorking} onInvalidated={() => model.refresh()} />
  </div>;
  return <SettingsSectionCard sectionKey="parentLink" id="settings-parentLink" title="Parent links" innerRef={innerRef}
    description="An eligible teen invites a parent's adult Rora account. Both confirm the link. Rora uses birthday and available store age information to check account eligibility; it does not check identity documents.">
    <p className="main-settings-row-description">{permissionCopy}</p>
    <div role="status" aria-live="polite">
      {model.loading ? <p>Loading parent links...</p> : null}
      {model.notice ? <p>{model.notice}</p> : null}
    </div>
    {model.error ? <p role="alert" className="main-settings-row-error">{model.error}</p> : null}
    {detached.map(row => { const link = detachedDataLink(row.value, accountId); return link
      ? <ParentDataRecovery key={row.key} accountId={accountId} link={link} />
      : <p key={row.key}>A saved data request could not be checked. It has been kept. Contact rora-contact@rorasocial.com for help.</p>; })}
    {model.pending ? <SettingsRow label="Unconfirmed request" description="The original confirmation is saved on this device. Leaving this screen does not cancel it. Check status to recover its result.">
      <button type="button" className="main-settings-connected-btn" disabled={model.busy} onClick={() => model.refresh()}>Check request status</button>
      {model.retryAllowed ? <button type="button" className="main-settings-connected-btn" disabled={model.busy} onClick={() => model.retry()}>Retry original request</button> : null}
      <a className="main-settings-inline-link" href="mailto:rora-contact@rorasocial.com">Contact support</a>
    </SettingsRow> : <button type="button" className="main-settings-connected-btn" disabled={model.busy} onClick={() => { setChoice(null); void model.refresh(); }}>Refresh parent links</button>}

    {snapshot && !teen && !parent ? <p>This account cannot start a parent link. Contact support if your age information needs correcting.</p> : null}
    {teen ? <>
      {!teen.invitation && !teen.link ? <>
        {teen.eligibility.reasons.filter(reason => reason !== 'link_open').map(reason => <p key={reason}>{eligibilityCopy[reason] || 'Parent links are unavailable for this account.'}</p>)}
        {teen.eligibility.reasons.includes('region_required') ? <SettingsRow label="Your US state" description="This is used only if Rora cannot determine your state. Rora checks availability on the server.">
          <SettingsSelect ariaLabel="Your US state" value={region} disabled={locked} onChange={setRegion} options={[{ value: '', label: 'Choose your state' }, ...US_REGIONS.map(([value, label]) => ({ value, label }))]} />
          <button type="button" className="main-settings-connected-btn" disabled={locked || !region} onClick={() => { setChoice(null); void model.refresh(region); }}>Check state</button>
        </SettingsRow> : null}
        {teen.eligibility.canInvite ? <SettingsRow label="Parent's username" description="Enter the exact username your parent gave you. No account suggestions are shown.">
          <SettingsTextInput ariaLabel="Parent's username" value={username} disabled={locked} onChange={setUsername} />
          <button type="button" className="main-settings-connected-btn" disabled={locked || !/^[^\s]{1,40}$/.test(username.trim())} onClick={() => choose('invite')}>Review invitation</button>
        </SettingsRow> : null}
      </> : null}
      {teen.invitation ? <SettingsRow label={`Waiting for @${teen.invitation.parent.username}`} description={`Your invitation expires ${expiry(teen.invitation.expiresAt)}. The link is not active until your parent accepts.`}>
        <button type="button" className="main-settings-connected-btn" disabled={locked} onClick={() => choose('cancel', teen.invitation)}>Cancel invitation</button>
      </SettingsRow> : null}
      {teen.link ? linkRow(teen.link) : null}
    </> : null}
    {parent ? <>
      <p>{parent.capacity.active} of {parent.capacity.max} parent links active.</p>
      {!parent.invitations.length && !parent.links.length ? <p>No invitations or active links. Your teen must invite your exact username from their Settings.</p> : null}
      {parent.invitations.map(row => <SettingsRow key={row.invitationId} label={`Invitation from ${parentLinkName(row.teen)}`} description={`Expires ${expiry(row.expiresAt)}. Accept only if you are this teen's parent or guardian.`}>
        <button type="button" className="main-settings-connected-btn" disabled={locked || parent.capacity.active >= parent.capacity.max} onClick={() => choose('accept', row)}>Accept invitation</button>
        <button type="button" className="main-settings-connected-btn" disabled={locked} onClick={() => choose('decline', row)}>Decline invitation</button>
      </SettingsRow>)}
      {parent.links.map(linkRow)}
    </> : null}
    {currentChoice ? <form onSubmit={submit} aria-labelledby="parent-link-confirm-title" className="main-settings-row">
      <div className="main-settings-row-copy">
        <h3 id="parent-link-confirm-title" ref={heading} tabIndex={-1}>{actionNames[choice.kind]}</h3>
        <p>{choice.kind === 'invite' ? `Invite @${choice.username} as your parent?` : choice.kind === 'accept' ? `Link your parent account with ${parentLinkName(choice.row.teen)}?`
          : choice.kind === 'end' ? 'End this parent link? Parent access through this link will end, and the other person will be notified. This does not delete either account.'
            : 'Close this invitation? The other person will be notified.'}</p>
        {['invite', 'accept'].includes(choice.kind) ? <p>{permissionCopy}</p> : null}
        <label><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> {choice.kind === 'invite' ? 'I confirm this is my parent or guardian and agree to link this account.' : choice.kind === 'accept' ? 'I confirm I am this teen’s parent or guardian and agree to link my account.' : 'I confirm this change.'}</label>
      </div>
      <div className="main-settings-row-control">
        <button className="main-settings-connected-btn" type="submit" disabled={!confirmed}>Confirm {actionNames[choice.kind].toLowerCase()}</button>
        <button className="main-settings-connected-btn" type="button" onClick={() => setChoice(null)}>Keep current state</button>
      </div>
    </form> : null}
  </SettingsSectionCard>;
}
