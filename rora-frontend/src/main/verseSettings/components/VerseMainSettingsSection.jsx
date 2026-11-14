import SettingsToggle from "../../settings/components/SettingsToggle.jsx";
import SettingsVerseInstanceSelect from "../../settings/components/SettingsVerseInstanceSelect.jsx";
import { settingRestriction } from "../../settings/settingRestrictions.js";
import { composeVerseTokens, getVerseSettingsFields } from "../../settings/settingsRegistry.js";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";

// Release 2.2.19 (owner item 19): the Main settings fields that only concern Verses (Default Verse, Favourite Verses,
// Quick Switch Pinned Verses, and the owner alerts New Members and Join Requests), shown here instead of in Main
// Settings. They are still Main settings fields: `model` is useMainSettings, so each one saves through the same
// PATCH /rora/main/settings, under the same section, as it did on the Main page (settingsRegistry `surface: "verse"`).
//
// The controls are the Main page's own (SettingsPage.renderFieldControl): a Verse is chosen by instance, so a
// self-made Verse is picked by its id and a predefined one (Aesthetic) by its key, and both are offered.

function FieldControl({ sectionKey, field, model }) {
  const keyPath = `${sectionKey}.${field.key}`;
  const value = model.draftSettings?.[sectionKey]?.[field.key];
  const restriction = settingRestriction(model.meta, keyPath);
  const disabled = model.saving || restriction.allowed?.length === 0;

  if (field.control === "toggle") {
    return (
      <SettingsToggle
        checked={Boolean(value)}
        disabled={disabled || field.readOnly || !restriction.permits(!value)}
        ariaLabel={field.label}
        onChange={(next) => model.setFieldValue(sectionKey, field.key, next)}
      />
    );
  }

  const multiple = field.control === "verseRefList";
  const companion = model.draftSettings?.[sectionKey]?.[field.idCompanion];
  const tokens = composeVerseTokens(
    {
      keys: multiple ? value : (value ? [value] : []),
      ids: multiple ? (Array.isArray(companion) ? companion : []) : (companion ? [companion] : []),
    },
    model.verseOptions,
  );
  return (
    <SettingsVerseInstanceSelect
      values={multiple ? tokens : (tokens[0] || "")}
      options={model.verseOptions}
      multiple={multiple}
      emptyLabel="No default verse"
      ariaLabel={field.label}
      disabled={disabled || field.readOnly}
      onChange={(next) => model.setVerseSelection(sectionKey, field.key, next)}
    />
  );
}

export default function VerseMainSettingsSection({
  sectionKey,
  title,
  description,
  innerRef,
  loadState,
  onRetry,
  model,
  isPhone = false,
  note = "",
}) {
  const rows = getVerseSettingsFields(sectionKey).filter(({ field }) => !(isPhone && field.hideOnPhone));
  const errorByKeyPath = new Map((model?.errors || []).map((entry) => [entry.keyPath, entry.message]));

  return (
    <VerseSettingsSectionCard
      id={`verse-settings-${sectionKey}`}
      sectionKey={sectionKey}
      title={title}
      description={description}
      innerRef={innerRef}
      loadState={loadState}
      onRetry={onRetry}
    >
      {note ? (
        <div className="main-verse-settings-note is-plain">
          <p>{note}</p>
        </div>
      ) : null}
      {model ? rows.map(({ sectionKey: settingsSection, field }) => {
        const keyPath = `${settingsSection}.${field.key}`;
        const error = errorByKeyPath.get(keyPath)
          || (field.idCompanion ? errorByKeyPath.get(`${settingsSection}.${field.idCompanion}`) : "")
          || "";
        const restriction = settingRestriction(model.meta, keyPath);
        const picker = field.control !== "toggle";
        return (
          <div
            key={keyPath}
            className={`main-verse-root-row${picker ? " is-stacked" : ""}${error ? " has-error" : ""}`}
          >
            <div className="main-verse-root-row-copy">
              <p>{field.label}</p>
              {field.description ? <small>{field.description}</small> : null}
              {field.helperText ? <small>{field.helperText}</small> : null}
              {restriction.message ? <small className="main-verse-root-row-reason">{restriction.message}</small> : null}
              {error ? <span className="main-verse-root-row-error" role="alert">{error}</span> : null}
            </div>
            <div className="main-settings-row-control">
              <FieldControl sectionKey={settingsSection} field={field} model={model} />
            </div>
          </div>
        );
      }) : null}
    </VerseSettingsSectionCard>
  );
}
