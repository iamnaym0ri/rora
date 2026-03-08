export default function SettingsBadge({ variant = "neutral", children }) {
  return (
    <span className={`main-settings-badge is-${variant}`}>
      {children}
    </span>
  );
}
