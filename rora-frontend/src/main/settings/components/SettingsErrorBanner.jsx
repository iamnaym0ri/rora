import { AlertTriangle } from "lucide-react";
import { getFieldDefinition, getSectionDefinitions } from "../settingsRegistry.js";
import { VERSE_SYSTEM_GROUPS } from "../../verseSettings/verseSettingsRegistry.js";

// Release 2.2.19 (owner item 19): the banner names the setting a person sees, not its storage path
// ("Allow Personalization", not "verseSystem.data.allowPersonalization"). A companion id field speaks for the
// visible control that writes it (`verses.defaultVerseId` is "Default Verse"). An unknown path shows its message only.
function settingLabelFor(keyPath) {
  const [root, second, third] = String(keyPath || "").split(".");
  if (!root) return "";
  if (root === "verseSystem") {
    const group = VERSE_SYSTEM_GROUPS.find((entry) => entry.key === second);
    return group?.fields?.find((field) => field.key === third)?.label || group?.label || "";
  }
  const field = getFieldDefinition(root, second);
  if (!field) return getSectionDefinitions().find((section) => section.key === root)?.label || "";
  if (field.companion) {
    const owner = getSectionDefinitions().find((section) => section.key === root)?.fields
      .find((entry) => entry.idCompanion === field.key);
    if (owner) return owner.label;
  }
  return field.label;
}

export default function SettingsErrorBanner({ errors }) {
  if (!Array.isArray(errors) || errors.length === 0) return null;

  return (
    <div className="main-settings-error-banner" role="alert">
      <div className="main-settings-error-title">
        <AlertTriangle size={16} />
        <span>Some settings were rejected</span>
      </div>

      <ul>
        {errors.map((error, index) => {
          const label = settingLabelFor(error.keyPath);
          // Local checks already open with the label ("Favourite Verses uses lowercase…"); say it once.
          const named = label && !String(error.message || "").startsWith(label);
          return (
            <li key={`${error.keyPath || "general"}-${index}`}>
              {named ? `${label}: ` : ""}
              {error.message}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
