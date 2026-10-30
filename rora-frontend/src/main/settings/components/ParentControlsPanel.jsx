import { useEffect, useState } from 'react';
import SettingsRow from './SettingsRow.jsx';
import SettingsSelect from './SettingsSelect.jsx';
import useParentControls from '../hooks/useParentControls.js';
import { CONTROL_LABELS, controlValueLabel, controlsKey, validDailyLimit } from '../parentControls.js';
import { recoveryStore } from '../../../platform/browserRecovery.js';

function Controls({ accountId, link, onWorking, onInvalidated, onChanged }) {
  const model = useParentControls(accountId, link, { onInvalidated, onChanged });
  const [review, setReview] = useState(false), [confirmed, setConfirmed] = useState(false);
  const dirty = model.draftDirty;
  const locked = model.loading || model.busy || Boolean(model.pending || model.error);
  const readonly = locked || link.role !== 'parent';
  useEffect(() => { onWorking(link.linkId, Boolean(model.busy || model.pending || dirty)); }, [link.linkId, model.busy, model.pending, dirty, onWorking]);
  useEffect(() => () => onWorking(link.linkId, false), [link.linkId, onWorking]);
  useEffect(() => { setReview(false); setConfirmed(false); }, [model.snapshot, model.draft, model.pending]);
  const edit = (path, value) => { setReview(false); setConfirmed(false); model.edit(path, value); };
  return <div aria-label="Parent controls and time use">
    <h3>Controls and time use</h3>
    {link.role === 'teen' ? <p>You can see these controls. Your linked parent can change them.</p> : <p>Review each change before saving. Removing a parent value lets the teen choose again; it does not promise to restore an earlier value.</p>}
    <div role="status">{model.loading ? 'Loading controls...' : model.notice}</div>
    {model.error ? <p role="alert">{model.error}</p> : null}
    <button type="button" className="main-settings-connected-btn" disabled={model.busy} onClick={() => model.refresh()}>{model.pending ? 'Check controls save status' : 'Refresh controls and time use'}</button>
    {model.pending ? <>
      <p>The original save is retained. Leaving this screen does not undo it.</p>
      {model.retryAllowed ? <button type="button" className="main-settings-connected-btn" disabled={model.busy} onClick={() => model.retry()}>Retry original controls save</button> : null}
      <a className="main-settings-inline-link" href="mailto:rora-contact@rorasocial.com">Contact support</a>
    </> : null}
    {model.snapshot && model.draft ? <>
      {Object.entries(model.snapshot.controls).map(([path, row]) => <SettingsRow key={path} label={CONTROL_LABELS[path]}
        description={`Current: ${controlValueLabel(row.effective)}. Parent value: ${controlValueLabel(row.lockedTo)}. Usual minor default: ${controlValueLabel(row.minorDefault)}.`}
        helper={row.loosened ? 'This parent value loosens the usual minor default. It returns to that default when the link ends.' : undefined}>
        <SettingsSelect ariaLabel={CONTROL_LABELS[path]} value={JSON.stringify(model.draft.controls[path])} disabled={readonly}
          options={[{ value: 'null', label: 'Not set by parent' }, ...row.allowed.map(value => ({ value: JSON.stringify(value), label: controlValueLabel(value) }))]}
          onChange={value => edit(path, JSON.parse(value))} />
      </SettingsRow>)}
      <SettingsRow label="Daily time limit" description="Minutes per local calendar day. A missing usage record is unknown, not zero.">
        <SettingsSelect ariaLabel="Daily time limit" value={model.draft.dailyLimitMinutes ?? ''} disabled={readonly}
          options={[{ value: '', label: 'No parent time limit' }, ...Array.from({ length: 96 }, (_, index) => ({ value: (index + 1) * 15, label: `${(index + 1) * 15} minutes` }))]}
          onChange={value => edit('dailyLimitMinutes', value === '' ? null : Number(value))} />
      </SettingsRow>
      <p>Purchases and payments are not offered in Rora. There is nothing to enable.</p>
      <h4>Protections that cannot be changed here</h4>
      <ul>{model.snapshot.lockedByLaw.map(row => <li key={row.item}>{row.item} — {row.reason}</li>)}</ul>
      {link.role === 'parent' ? <>
        <p>Loosened values return to minor defaults when the link ends. Tighter settings keep their values and become changeable by the teen.</p>
        <button type="button" className="main-settings-connected-btn" disabled={locked || !dirty || !validDailyLimit(model.draft.dailyLimitMinutes)} onClick={() => { setReview(true); setConfirmed(false); }}>Review controls changes</button>
        <button type="button" className="main-settings-connected-btn" disabled={locked || !dirty} onClick={() => model.discard()}>Discard controls draft</button>
        {review && dirty && !locked ? <form aria-label="Confirm controls changes" onSubmit={event => { event.preventDefault(); if (confirmed) void model.save(true); }}>
          <h4>Confirm controls changes</h4>
          <ul>{Object.entries(model.draft.controls).filter(([path, value]) => value !== model.snapshot.controls[path].lockedTo).map(([path, value]) => <li key={path}>{CONTROL_LABELS[path]}: {controlValueLabel(model.snapshot.controls[path].lockedTo)} → {controlValueLabel(value)}</li>)}
            {model.draft.dailyLimitMinutes !== model.snapshot.dailyLimitMinutes ? <li>Daily time limit: {model.snapshot.dailyLimitMinutes ?? 'None'} → {model.draft.dailyLimitMinutes ?? 'None'} minutes</li> : null}</ul>
          <label><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> I confirm these changes for this linked teen.</label>
          <button className="main-settings-connected-btn" type="submit" disabled={!confirmed}>Confirm save controls</button>
          <button className="main-settings-connected-btn" type="button" onClick={() => setReview(false)}>Keep editing controls</button>
        </form> : null}
      </> : null}
    </> : null}
    <h4>Recent time use</h4>
    {model.usageError ? <p>{model.usageError}</p> : null}
    {model.usage ? <>
      <p>Time zone: {model.usage.timeZone}{model.usage.timeZoneKnown ? '' : ' (device time zone unknown; UTC fallback)'}. Today: {model.usage.days[0]?.seconds == null ? 'unknown' : `${Math.floor(model.usage.limit.usedTodaySeconds / 60)} recorded minutes`}. {model.usage.limit.reached ? 'The daily limit has been reached.' : 'The daily limit has not been reached.'}</p>
      <table><caption>Last seven calendar days</caption><thead><tr><th scope="col">Day</th><th scope="col">Recorded use</th><th scope="col">Coverage</th></tr></thead><tbody>{model.usage.days.map(row => <tr key={row.day}>
        <th scope="row">{row.day}</th><td>{row.seconds === null ? 'Unknown' : `${Math.floor(row.seconds / 60)} min`}</td><td>{row.complete ? 'Complete' : 'Incomplete'}</td>
      </tr>)}</tbody></table>
      <p>Today and gaps in foreground reporting are marked incomplete. Time use is recorded only while a parent link is active.</p>
    </> : null}
  </div>;
}
export default function ParentControlsPanel(props) {
  const [open, setOpen] = useState(() => Boolean(recoveryStore.get(props.accountId, controlsKey(props.link.linkId))));
  return open ? <Controls {...props} /> : <button type="button" className="main-settings-connected-btn" onClick={() => setOpen(true)}>View controls and time use</button>;
}
