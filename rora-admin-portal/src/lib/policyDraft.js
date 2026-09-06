// Client-side policy drafting helpers.
//
// R0 / F-24. The editor opened empty with the active configuration as its
// PLACEHOLDER, so it LOOKED pre-filled and was not, and `JSON.parse(text || "{}")`
// turned an untouched editor into `{}`. Nothing checked the result.
//
// These helpers give the editor immediate feedback. They are NOT the authority:
// `moderationArch/moderation/policyContract.js` validates on the server before
// anything is created, and `/policy/active` sends its field spec down so this
// file can check against that contract rather than a second copy of it.

/** Parse the editor's text. An untouched editor is a distinct outcome. */
export function parseDraftConfig(configText) {
  const text = String(configText ?? "");
  if (!text.trim()) {
    return {
      ok: false,
      untouched: true,
      config: null,
      errors: [{
        path: "policyConfig",
        message:
          "The editor is empty. The grey text behind it is a placeholder showing the active configuration, not a value — "
          + "use Clone active version to load it for editing.",
      }],
    };
  }

  try {
    const config = JSON.parse(text);
    if (config === null || typeof config !== "object" || Array.isArray(config)) {
      return { ok: false, untouched: false, config: null, errors: [{ path: "policyConfig", message: "The policy configuration must be a JSON object." }] };
    }
    if (!Object.keys(config).length) {
      return {
        ok: false,
        untouched: false,
        config,
        errors: [{
          path: "policyConfig",
          message:
            "An empty object is not 'no change'. Every section it omits reverts to the compile-time default when this "
            + "version is activated, discarding the tuned values below.",
        }],
      };
    }
    return { ok: true, untouched: false, config, errors: [] };
  } catch (parseError) {
    return { ok: false, untouched: false, config: null, errors: [{ path: "policyConfig", message: `Not valid JSON: ${parseError.message}` }] };
  }
}

function checkNumeric(path, value, spec, errors) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    errors.push({ path, message: `${path} must be a number.` });
    return;
  }
  if (spec.kind === "integer" && !Number.isInteger(value)) errors.push({ path, message: `${path} must be a whole number.` });
  if (spec.min !== undefined && value < spec.min) errors.push({ path, message: `${path} must be at least ${spec.min}.` });
  if (spec.max !== undefined && value > spec.max) errors.push({ path, message: `${path} must be at most ${spec.max}.` });
}

/**
 * Check a parsed draft against the field spec the SERVER sent.
 *
 * Deliberately generic over the spec: adding a section to the contract makes it
 * editable and validated here with no change to this file, and there is no
 * second list of field names to drift.
 */
export function checkDraftAgainstContract(config, contract) {
  const errors = [];
  if (!contract || !config) return errors;

  for (const [key, value] of Object.entries(config)) {
    const spec = contract[key];
    if (!spec) {
      errors.push({ path: key, message: `${key} is not a recognised policy section. Nothing reads it.` });
      continue;
    }
    if (spec.kind === "object") {
      if (value === null || typeof value !== "object" || Array.isArray(value)) {
        errors.push({ path: key, message: `${key} must be an object.` });
        continue;
      }
      for (const [childKey, childValue] of Object.entries(value)) {
        const childSpec = spec.fields?.[childKey];
        if (!childSpec) { errors.push({ path: `${key}.${childKey}`, message: `${key}.${childKey} is not a recognised field.` }); continue; }
        checkNumeric(`${key}.${childKey}`, childValue, childSpec, errors);
      }
    } else if (spec.kind === "stringArray" || spec.kind === "regexArray") {
      if (!Array.isArray(value)) { errors.push({ path: key, message: `${key} must be an array.` }); continue; }
      value.forEach((entry, index) => {
        if (typeof entry !== "string" || !entry.trim()) { errors.push({ path: `${key}[${index}]`, message: `${key}[${index}] must be a non-empty string.` }); return; }
        if (spec.kind === "regexArray") {
          try { new RegExp(entry); } catch (compileError) {
            errors.push({ path: `${key}[${index}]`, message: `${key}[${index}] is not a valid regular expression: ${compileError.message}` });
          }
        }
      });
    } else if (spec.kind === "booleanMap") {
      if (value === null || typeof value !== "object" || Array.isArray(value)) { errors.push({ path: key, message: `${key} must be an object of booleans.` }); continue; }
      for (const [childKey, childValue] of Object.entries(value)) {
        if (typeof childValue !== "boolean") errors.push({ path: `${key}.${childKey}`, message: `${key}.${childKey} must be true or false.` });
      }
    }
  }

  return errors;
}

function describe(value) {
  if (value === undefined) return "not set (inherits the default)";
  if (Array.isArray(value)) return `${value.length} entr${value.length === 1 ? "y" : "ies"}`;
  return JSON.stringify(value);
}

/**
 * What activating this draft would change against the active configuration.
 *
 * Mirrors `diffPolicyConfig` on the server. The three kinds matter, and
 * `removed` matters most: a section the active policy sets and the draft omits
 * is not "unchanged" — activating reverts it to the compile-time default.
 */
export function diffAgainstActive(activeConfig, draftConfig, contract = {}) {
  const active = activeConfig && typeof activeConfig === "object" ? activeConfig : {};
  const draft = draftConfig && typeof draftConfig === "object" ? draftConfig : {};
  const keys = [...new Set([...Object.keys(active), ...Object.keys(draft)])].sort();

  const entries = [];
  for (const key of keys) {
    const before = active[key];
    const after = draft[key];
    if (JSON.stringify(before) === JSON.stringify(after)) continue;
    entries.push({
      path: key,
      label: contract[key]?.label || key,
      kind: before === undefined ? "added" : after === undefined ? "removed" : "changed",
      before: describe(before),
      after: describe(after),
    });
  }
  return { changed: entries.length > 0, entries };
}
