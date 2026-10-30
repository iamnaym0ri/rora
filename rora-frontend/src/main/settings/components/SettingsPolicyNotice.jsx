export default function SettingsPolicyNotice({ meta, hasDirty, saving, onReload }) {
  const unavailable = meta?.minorMode?.state === "unavailable";
  const refused = Object.keys(meta?.settingRestrictions || {}).length > 0;
  const refresh = meta?.policyRefresh;
  if (!unavailable && !refused && !refresh && !meta?.policyAdjusted) return null;
  return (
    <div className="main-settings-connected-note" role="status">
      <p>{refresh === 'pending' ? 'Checking updated account controls. Your edits are kept.' : refresh === 'failed' ? 'Account controls could not be refreshed. Your edits are kept; retry before saving.' : unavailable ? "Account limits could not be checked." : "An account limit prevented that change. Your other edits are still here."}</p>
      {hasDirty ? <p>{meta?.preserveDraftOnReload ? 'Reloading keeps your other unsaved changes.' : 'Save or discard your changes before reloading account limits.'}</p> : null}
      <button type="button" className="main-settings-retry-btn" disabled={saving || (hasDirty && !meta?.preserveDraftOnReload)} onClick={onReload}>
        Reload account limits
      </button>
    </div>
  );
}
