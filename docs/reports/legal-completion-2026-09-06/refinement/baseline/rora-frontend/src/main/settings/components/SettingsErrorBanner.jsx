import { AlertTriangle } from "lucide-react";

export default function SettingsErrorBanner({ errors }) {
  if (!Array.isArray(errors) || errors.length === 0) return null;

  return (
    <div className="main-settings-error-banner" role="alert">
      <div className="main-settings-error-title">
        <AlertTriangle size={16} />
        <span>Some settings were rejected</span>
      </div>

      <ul>
        {errors.map((error, index) => (
          <li key={`${error.keyPath || "general"}-${index}`}>
            {error.keyPath ? `${error.keyPath}: ` : ""}
            {error.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
