import { useEffect } from "react";
import useMainSettings from "../../settings/hooks/useMainSettings.js";

// Release 2.2.19 (owner item 19): Verse Settings shows Main settings fields that only concern Verses (settingsRegistry
// `surface: "verse"`). It reuses the Main page's own hook, so loading, saving, account limits, parent locks and
// refusals behave exactly as they do there, and each field still saves through PATCH /rora/main/settings.
//
// The hook loads when it mounts, so this host mounts only once a section that needs those fields opens, and then
// stays mounted for the visit: on a phone, going back to the section list keeps unsaved changes. It renders nothing;
// it hands the hook's state up to the page, which owns the one Save bar.
export default function MainSettingsHost({ user, onModel }) {
  const {
    loading, saving, loadError, errors, meta, draftSettings, serverSettings, dirtySections, hasDirty, verseOptions,
    setFieldValue, setVerseSelection, discardChanges, saveChanges, reload,
  } = useMainSettings({ user });

  useEffect(() => {
    onModel({
      loading, saving, loadError, errors, meta, draftSettings, serverSettings, dirtySections, hasDirty, verseOptions,
      setFieldValue, setVerseSelection, discardChanges, saveChanges, reload,
    });
  }, [
    onModel, loading, saving, loadError, errors, meta, draftSettings, serverSettings, dirtySections, hasDirty,
    verseOptions, setFieldValue, setVerseSelection, discardChanges, saveChanges, reload,
  ]);

  useEffect(() => () => onModel(null), [onModel]);

  return null;
}
