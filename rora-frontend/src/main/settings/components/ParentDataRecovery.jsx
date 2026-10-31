import { useEffect } from 'react';
import toast from 'react-hot-toast';
import useParentData from '../hooks/useParentData.js';
import { DATA_SCOPES } from '../parentData.js';
// Only operation status is exposed after the active relationship disappeared.
// No data GET, download, controls, deletion or replay action exists here.
export default function ParentDataRecovery({ accountId, link }) {
  const model = useParentData(accountId, link);
  useEffect(() => { if (model.notice) toast(model.notice); }, [model.notice]);
  return <section aria-label="Saved data request status" className="main-settings-connected-note">
    <h3>Saved data request</h3>
    <p>This link is not currently shown. Its unconfirmed deletion request remains on this device. Checking status does not send it again.</p>
    {model.error ? <p role="alert">{model.error}</p> : null}
    <p role="status">{model.busy ? 'Checking saved request...' : model.notice}</p>
    <button type="button" className="main-settings-connected-btn" disabled={model.busy} onClick={() => model.check()}>Check saved data request</button>
    {model.result ? <ul>{model.result.deleted.map(scope => <li key={scope}>{DATA_SCOPES[scope]}: deleted</li>)}{model.result.notDeleted.map(row => <li key={row.scope}>{DATA_SCOPES[row.scope]}: retained or not present</li>)}</ul> : null}
    <a href="mailto:rora-contact@rorasocial.com" className="main-settings-inline-link">Contact support</a>
  </section>;
}
