import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import useParentData from '../hooks/useParentData.js';
import { DATA_SCOPES, EVENT_LABELS } from '../parentData.js';
import './parentData.css';

export default function ParentDataPanel({ accountId, link, onWorking, onInvalidated, onChanged }) {
  const model = useParentData(accountId, link, { onInvalidated, onChanged });
  const [scopes, setScopes] = useState([]), [reviewing, setReviewing] = useState(false), [confirmed, setConfirmed] = useState(false);
  const parent = link.role === 'parent', locked = model.busy || Boolean(model.pending);
  useEffect(() => { onWorking(link.linkId, Boolean(model.busy || model.pending || scopes.length)); }, [onWorking, link.linkId, model.busy, model.pending, scopes.length]);
  useEffect(() => () => onWorking(link.linkId, false), [onWorking, link.linkId]);
  useEffect(() => { if (model.notice) toast(model.notice); }, [model.notice]);
  useEffect(() => { if (model.result || model.pending) { setScopes([]); setReviewing(false); setConfirmed(false); } }, [model.result, model.pending]);
  return <div className="parent-data-panel" aria-label="Parent data tools and activity">
    <h3>Data and link activity</h3>
    <p>Each review, download and deletion is recorded for both accounts. Messages and post contents are not included; only counts are shown.</p>
    <p role="status">{model.busy ? 'Checking...' : model.notice}</p>
    {model.error ? <p role="alert">{model.error}</p> : null}
    {model.pending ? <>
      <p>An unconfirmed deletion request is saved on this device. Leaving this page does not undo it. A missing receipt does not mean nothing changed.</p>
      <button className="main-settings-connected-btn" disabled={model.busy} type="button" onClick={() => model.check()}>Check deletion status</button>
      {parent && model.retryAllowed ? <>
        <p>Retry checks status again, then uses the original request for only these data:</p>
        <ul>{model.pending.body.scopes.map(scope => <li key={scope}>{DATA_SCOPES[scope]}</li>)}</ul>
        <button className="main-settings-connected-btn" disabled={model.busy} type="button" onClick={() => model.retry()}>Retry original deletion</button>
      </> : null}
      <a href="mailto:rora-contact@rorasocial.com" className="main-settings-inline-link">Contact support</a>
    </> : null}
    {parent ? <>
      <button className="main-settings-connected-btn" disabled={locked} type="button" onClick={() => model.review()}>Review teen data</button>
      <button className="main-settings-connected-btn" disabled={locked} type="button" onClick={() => model.download()}>Download teen data</button>
      <p>A download contains personal information. Keep it private. Copies saved outside Rora remain with you after the link ends.</p>
    </> : <p>Your linked parent can review, download or delete the data listed here. You can read those actions below.</p>}
    {model.data ? <div aria-label="Reviewed teen data">
      <p>Generated {new Date(model.data.generatedAt).toLocaleString()}.</p>
      {model.data.categories.map(row => <details key={row.category}><summary>{row.category}</summary>
        <dl>{Object.entries(row.fields).map(([key, value]) => <div key={key}><dt>{key}</dt><dd><pre>{value === null ? 'Not available' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)}</pre></dd></div>)}</dl>
      </details>)}
    </div> : null}
    {model.data || model.events ? <button className="main-settings-connected-btn" type="button" onClick={() => model.hide()}>Hide reviewed data and activity</button> : null}
    {parent ? <fieldset disabled={locked}>
      <legend>Delete selected data</legend>
      <p>This does not delete the teen's account. The display name resets to the username; the bio is cleared. Removing the profile picture removes its profile reference. Protected records may be retained.</p>
      {Object.entries(DATA_SCOPES).map(([scope, label]) => <label key={scope}><input type="checkbox" checked={scopes.includes(scope)} onChange={event => {
        setScopes(previous => event.target.checked ? [...previous, scope] : previous.filter(v => v !== scope)); setReviewing(false); setConfirmed(false);
      }} />{label}</label>)}
      <button className="main-settings-connected-btn" type="button" disabled={!scopes.length} onClick={() => { setReviewing(true); setConfirmed(false); }}>Review data deletion</button>
      <button className="main-settings-connected-btn" type="button" disabled={!scopes.length} onClick={() => { setScopes([]); setReviewing(false); setConfirmed(false); }}>Keep all data</button>
      {reviewing ? <form aria-label="Confirm data deletion" onSubmit={event => { event.preventDefault(); if (confirmed) void model.delete(scopes, true); }}>
        <h4>Confirm deletion for @{link.teen.username}</h4>
        <ul>{scopes.map(scope => <li key={scope}>{DATA_SCOPES[scope]}</li>)}</ul>
        <p>This action cannot be undone here. The teen will be notified.</p>
        <label><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> I confirm deletion of only the selected data.</label>
        <button className="main-settings-connected-btn" type="submit" disabled={!confirmed}>Confirm delete selected data</button>
      </form> : null}
    </fieldset> : null}
    {model.result ? <section aria-label="Data deletion result"><h4>Deletion result</h4>
      <ul>{model.result.deleted.map(scope => <li key={scope}>{DATA_SCOPES[scope]}: deleted</li>)}
        {model.result.notDeleted.map(row => <li key={row.scope}>{DATA_SCOPES[row.scope]}: {row.reason === 'legal_hold' ? 'retained under a legal hold' : 'not present'}</li>)}</ul>
    </section> : null}
    <h4>Recent recorded activity</h4>
    <button className="main-settings-connected-btn" type="button" disabled={model.busy} onClick={() => model.eventsRead(false)}>Read link activity</button>
    {model.events ? <>
      {!model.events.length ? <p>No recorded activity returned.</p> : <ol>{model.events.map(row => <li key={row.id}>
        {EVENT_LABELS[row.kind]} — {row.by}, {new Date(row.at).toLocaleString()}{row.codes.length ? ` (${row.codes.join(', ')})` : ''}
      </li>)}</ol>}
      {model.nextCursor ? <button className="main-settings-connected-btn" disabled={model.busy} type="button" onClick={() => model.eventsRead(true)}>Read older activity</button> : null}
    </> : null}
  </div>;
}
