/**
 * PS-SAFE-API-011 (iMac review of bd51af75): ONE parser for a Verse settings
 * path, shared by the writer (setNestedSettingValue / deleteNestedSettingPath)
 * and the text gate, so what the gate screens is exactly what the writer
 * stores. Empty segments are dropped, as the writer always did.
 */
export function settingPathParts(path) {
  return String(path ?? "").split(".").filter(Boolean);
}

/** A path is canonical when parsing it changes nothing ("profile.bio", not "profile..bio" or ".profile"). */
export function isCanonicalSettingPath(path) {
  const parts = settingPathParts(path);
  return parts.length > 0 && parts.join(".") === String(path);
}
