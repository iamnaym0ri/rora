// MODERATION POLICY CONTRACT — what a policy version may contain, and what a
// given draft would actually change.
//
// R0 / F-24. The portal's "Create version" editor opened empty with the current
// configuration as its PLACEHOLDER, and `JSON.parse(configText || "{}")` turned
// an untouched editor into `{}`. There was no schema check anywhere: whatever
// parsed as JSON became a policy version.
//
// ─── WHAT `{}` ACTUALLY DID, CORRECTED ─────────────────────────────────────
//
// The reconnaissance said an empty config "zeroes every threshold". That was
// too strong, and reading `policyService.js` settles it: every accessor is
// `config.x || DEFAULT_POLICY_CONFIG.x`, so a missing key falls back to the
// compile-time default rather than to zero.
//
// The real failure is quieter and still serious: activating `{}` silently
// discards every tuned value and reverts the platform to defaults, with nothing
// on screen distinguishing that from "no change". An operator who believed the
// placeholder was the document would have reset the thresholds and been told
// their version was created.
//
// So this module answers two questions the editor could not:
//   1. is this draft a valid policy at all, field by field
//   2. what would it CHANGE against the version currently active
//
// The field spec is plain serialisable data so the same authority can be sent
// to the browser and used by the editor. One contract, not two catalogs.

/**
 * The fields a policy version may carry.
 *
 * Types deliberately mirror what `policyService.js` reads. `required: false`
 * everywhere is correct and intentional — a policy version may legitimately
 * omit a section and inherit the default — but an omission is a CHANGE when the
 * active version sets it, and `diffPolicyConfig` reports it as one.
 */
export const POLICY_FIELD_SPEC = {
  autoFlagThresholds: {
    kind: "object",
    label: "Auto-flag thresholds",
    description: "When a subject is added to the review queue.",
    fields: {
      reportCount: { kind: "integer", min: 1, max: 1000, label: "Reports before auto-flagging" },
      confidenceScore: { kind: "number", min: 0, max: 1, label: "Classifier confidence before auto-flagging" },
    },
  },
  autoQuarantineThresholds: {
    kind: "object",
    label: "Auto-quarantine thresholds",
    description: "When a subject is hidden pending review. Must be at least as strict as auto-flag.",
    fields: {
      reportCount: { kind: "integer", min: 1, max: 1000, label: "Reports before auto-quarantine" },
      confidenceScore: { kind: "number", min: 0, max: 1, label: "Classifier confidence before auto-quarantine" },
    },
  },
  rateLimits: {
    kind: "object",
    label: "Rate limits",
    description: "Per-user write ceilings enforced by decisionService.",
    fields: {
      postsPerHour: { kind: "integer", min: 1, max: 10000, label: "Posts per hour" },
      commentsPerHour: { kind: "integer", min: 1, max: 10000, label: "Comments per hour" },
      messagesPerMinute: { kind: "integer", min: 1, max: 1000, label: "Messages per minute" },
    },
  },
  textBlocklist: {
    kind: "stringArray", maxItems: 5000, maxItemLength: 200,
    label: "Text blocklist", description: "Literal strings matched against content.",
  },
  autoRemovePatterns: {
    kind: "regexArray", maxItems: 500, maxItemLength: 500,
    label: "Auto-remove patterns", description: "Regular expressions. Each one is compiled here before it is stored.",
  },
  classifiers: {
    kind: "booleanMap", label: "Classifiers", description: "Which classifiers are enabled.",
  },
};

const VERSION_PATTERN = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateNumeric(path, value, spec, errors) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    errors.push({ path, message: `${path} must be a finite number.` });
    return;
  }
  if (spec.kind === "integer" && !Number.isInteger(value)) {
    errors.push({ path, message: `${path} must be a whole number.` });
    return;
  }
  if (spec.min !== undefined && value < spec.min) {
    errors.push({ path, message: `${path} must be at least ${spec.min}.` });
  }
  if (spec.max !== undefined && value > spec.max) {
    errors.push({ path, message: `${path} must be at most ${spec.max}.` });
  }
}

function validateField(key, value, spec, errors) {
  if (spec.kind === "object") {
    if (!isPlainObject(value)) {
      errors.push({ path: key, message: `${key} must be an object.` });
      return;
    }
    for (const [childKey, childValue] of Object.entries(value)) {
      const childSpec = spec.fields[childKey];
      if (!childSpec) {
        errors.push({ path: `${key}.${childKey}`, message: `${key}.${childKey} is not a recognised policy field.` });
        continue;
      }
      validateNumeric(`${key}.${childKey}`, childValue, childSpec, errors);
    }
    return;
  }

  if (spec.kind === "stringArray" || spec.kind === "regexArray") {
    if (!Array.isArray(value)) {
      errors.push({ path: key, message: `${key} must be an array.` });
      return;
    }
    if (value.length > spec.maxItems) {
      errors.push({ path: key, message: `${key} may hold at most ${spec.maxItems} entries.` });
    }
    value.forEach((entry, index) => {
      if (typeof entry !== "string" || !entry.trim()) {
        errors.push({ path: `${key}[${index}]`, message: `${key}[${index}] must be a non-empty string.` });
        return;
      }
      if (entry.length > spec.maxItemLength) {
        errors.push({ path: `${key}[${index}]`, message: `${key}[${index}] exceeds ${spec.maxItemLength} characters.` });
        return;
      }
      if (spec.kind === "regexArray") {
        // Compile it here rather than discovering at moderation time that a
        // stored pattern throws on every piece of content.
        try {
          // eslint-disable-next-line no-new
          new RegExp(entry);
        } catch (compileError) {
          errors.push({ path: `${key}[${index}]`, message: `${key}[${index}] is not a valid regular expression: ${compileError.message}` });
        }
      }
    });
    return;
  }

  if (spec.kind === "booleanMap") {
    if (!isPlainObject(value)) {
      errors.push({ path: key, message: `${key} must be an object of booleans.` });
      return;
    }
    for (const [childKey, childValue] of Object.entries(value)) {
      if (typeof childValue !== "boolean") {
        errors.push({ path: `${key}.${childKey}`, message: `${key}.${childKey} must be true or false.` });
      }
    }
  }
}

/**
 * Validate a draft policy configuration.
 *
 * @returns {{ ok: boolean, errors: Array<{path: string, message: string}> }}
 */
export function validatePolicyConfig(policyConfig) {
  const errors = [];

  if (!isPlainObject(policyConfig)) {
    return { ok: false, errors: [{ path: "policyConfig", message: "The policy configuration must be a JSON object." }] };
  }

  const keys = Object.keys(policyConfig);
  if (!keys.length) {
    // The specific mistake F-24 makes reachable: an untouched editor.
    return {
      ok: false,
      errors: [{
        path: "policyConfig",
        message:
          "An empty policy configuration was submitted. This is not 'no change' — it discards every tuned value and "
          + "reverts the platform to compile-time defaults. Use Clone active version and edit that, or state the "
          + "sections you intend to set.",
      }],
    };
  }

  for (const [key, value] of Object.entries(policyConfig)) {
    const spec = POLICY_FIELD_SPEC[key];
    if (!spec) {
      errors.push({ path: key, message: `${key} is not a recognised policy section. Nothing reads it, so storing it would be misleading.` });
      continue;
    }
    validateField(key, value, spec, errors);
  }

  // Cross-field: quarantining on weaker evidence than flagging is almost
  // certainly a transposition, and it is not something the accessors catch.
  const flag = policyConfig.autoFlagThresholds;
  const quarantine = policyConfig.autoQuarantineThresholds;
  if (isPlainObject(flag) && isPlainObject(quarantine)) {
    if (typeof flag.reportCount === "number" && typeof quarantine.reportCount === "number"
      && quarantine.reportCount < flag.reportCount) {
      errors.push({
        path: "autoQuarantineThresholds.reportCount",
        message: "Auto-quarantine would trigger on FEWER reports than auto-flag, so content would be hidden before it is queued. Check whether these two are transposed.",
      });
    }
    if (typeof flag.confidenceScore === "number" && typeof quarantine.confidenceScore === "number"
      && quarantine.confidenceScore < flag.confidenceScore) {
      errors.push({
        path: "autoQuarantineThresholds.confidenceScore",
        message: "Auto-quarantine would trigger at LOWER classifier confidence than auto-flag. Check whether these two are transposed.",
      });
    }
  }

  return { ok: errors.length === 0, errors };
}

/** Validate the version string a draft will be stored under. */
export function validatePolicyVersionLabel(version, existingVersions = []) {
  const value = String(version || "").trim();
  if (!value) return { ok: false, errors: [{ path: "version", message: "A version label is required." }] };
  if (!VERSION_PATTERN.test(value)) {
    return { ok: false, errors: [{ path: "version", message: `"${value}" is not a semantic version (e.g. 1.4.3).` }] };
  }
  if (existingVersions.some((entry) => String(entry).trim() === value)) {
    return { ok: false, errors: [{ path: "version", message: `Version ${value} already exists. Policy versions are immutable once created.` }] };
  }
  return { ok: true, errors: [] };
}

function describe(value) {
  if (value === undefined) return "not set (inherits the default)";
  if (Array.isArray(value)) return `${value.length} entr${value.length === 1 ? "y" : "ies"}`;
  if (isPlainObject(value)) return JSON.stringify(value);
  return JSON.stringify(value);
}

/**
 * What a draft would change against the currently active configuration.
 *
 * Reports THREE kinds of change, and the third is the one that made F-24
 * dangerous:
 *
 *   changed   both set it, to different values
 *   added     the draft sets something the active version does not
 *   removed   the active version sets it and the draft does NOT — so activating
 *             this draft reverts that section to the compile-time default
 */
export function diffPolicyConfig(activeConfig, draftConfig) {
  const active = isPlainObject(activeConfig) ? activeConfig : {};
  const draft = isPlainObject(draftConfig) ? draftConfig : {};
  const keys = [...new Set([...Object.keys(active), ...Object.keys(draft)])].sort();
  const entries = [];

  for (const key of keys) {
    const before = active[key];
    const after = draft[key];
    const beforeJson = JSON.stringify(before);
    const afterJson = JSON.stringify(after);
    if (beforeJson === afterJson) continue;

    let kind = "changed";
    if (before === undefined) kind = "added";
    else if (after === undefined) kind = "removed";

    entries.push({
      path: key,
      kind,
      label: POLICY_FIELD_SPEC[key]?.label || key,
      before: describe(before),
      after: describe(after),
      note: kind === "removed"
        ? "This section is set in the active policy and absent from the draft, so activating the draft reverts it to the compile-time default."
        : null,
    });
  }

  return { changed: entries.length > 0, entries };
}
