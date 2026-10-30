// Presentation of server-owned 014 limits and 904 refusals. These checks never
// decide an account's age or grant authority; the server still checks each save.
const MINOR_PATHS = new Set([
  "privacy.directMessagePolicy",
  "verseSystem.data.allowPersonalization",
  "verseSystem.data.allowTasteLearning",
  "verseSystem.data.allowCooccurrenceLearning",
]);
const messages = {
  setting_limited_by_minor_mode: "Limited on accounts under 18.",
  setting_locked_by_parent: "Your linked parent set this setting.",
};
const safePath = (path) => typeof path === "string" && /^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(path)
  && !path.split(".").some((key) => ["__proto__", "prototype", "constructor"].includes(key));
const scalar = (value) => typeof value === "boolean" || typeof value === "string";
const values = (list) => Array.isArray(list) && list.every(scalar) ? [...list] : [];

export function settingValueAt(document, path) {
  if (!safePath(path)) return undefined;
  return path.split(".").reduce((node, key) => node && Object.hasOwn(node, key) ? node[key] : undefined, document);
}

export function restoreSettingValue(draft, saved, path) {
  const value = settingValueAt(saved, path);
  if (value === undefined) return draft;
  const parts = path.split(".");
  const result = { ...draft };
  let node = result;
  for (const key of parts.slice(0, -1)) {
    node[key] = { ...node[key] };
    node = node[key];
  }
  node[parts.at(-1)] = value;
  return result;
}

export function settingRefusal(error, sentPatch) {
  const data = error?.response?.data;
  if (error?.response?.status !== 409 || !Object.hasOwn(messages, data?.code)
    || settingValueAt(sentPatch, data?.key) === undefined) return null;
  return {
    source: "server",
    section: data.key.split(".")[0],
    keyPath: data.key,
    code: data.code,
    message: messages[data.code],
    allowed: data.code === "setting_locked_by_parent"
      ? (scalar(data.lockedTo) ? [data.lockedTo] : []) : values(data.allowed),
  };
}

export function rememberSettingRefusal(meta, refusal) {
  return { ...meta, settingRestrictions: { ...meta?.settingRestrictions, [refusal.keyPath]: refusal } };
}

// PATCH responses may omit minorMode. That is not permission to forget the
// limits from GET; a fresh GET replaces them, including a now-adult snapshot.
export function settingsPolicyMeta(incoming, previous = {}) {
  return {
    minorMode: Object.hasOwn(incoming || {}, "minorMode") ? incoming.minorMode : previous.minorMode,
    settingRestrictions: previous.settingRestrictions || {},
    preserveDraftOnReload: previous.preserveDraftOnReload,
  };
}

export function settingRestriction(meta, path) {
  if (meta?.policyRefresh) return { allowed: [], message: 'Account controls need a fresh check.', permits: () => false };
  const refused = meta?.settingRestrictions?.[path];
  const minor = meta?.minorMode;
  let allowed = null;
  let message = "";
  if (minor?.state === "unavailable" && MINOR_PATHS.has(path)) {
    allowed = [];
    message = "Account limits could not be checked. Reload settings to try again.";
  } else if (minor?.limits && Object.hasOwn(minor.limits, path)) {
    allowed = values(minor.limits[path]);
    message = messages.setting_limited_by_minor_mode;
  }
  if (refused) {
    // A parent's lock and minor-mode limits both apply to the teen's own edit.
    allowed = allowed === null ? refused.allowed : allowed.filter((value) => refused.allowed.includes(value));
    message = refused.message;
  }
  return { allowed, message, permits: (value) => allowed === null || allowed.includes(value) };
}

export function settingsChanged(error, verse = false) {
  const { status, data } = error?.response || {};
  return status === 409 && (data?.code === 'settings_changed_reload'
    || (verse && data?.message === 'Reload Settings and explicitly choose again.'));
}
