'use strict';

// Command Panel V2 — Phase 2 operations contract.
//
// This module is deliberately recipe-agnostic. A recipe supplies data; the
// compiler validates and normalizes that data into one contract. The frontend
// can therefore build its rail and embedded operations without learning a
// recipe identifier.

const CONTRACT_VERSION = 2;

const BOOLEAN_DEFAULTS = Object.freeze({
  navigation: true,
  communication: true,
  resources: true,
  recipe: false,
  owner: true,
  moderation: false,
  support: false,
  stats: false,
  design: false,
  setup: false,
  verse: true,
  diagnostics: false,
});

const SECTION_DEFINITIONS = Object.freeze([
  Object.freeze({ key: 'overview', label: 'Verse Home', groups: Object.freeze(['navigation', 'verse', 'other']), supply: 'embedded', capabilities: Object.freeze(['navigation', 'verse']) }),
  Object.freeze({ key: 'insights', label: 'Insights', groups: Object.freeze([]), supply: 'embedded', capabilities: Object.freeze(['owner']), actorCapability: 'verse.settings.manage' }),
  Object.freeze({ key: 'logs', label: 'Verse Logs', groups: Object.freeze([]), supply: 'embedded', capabilities: Object.freeze(['owner']), actorCapability: 'verse.settings.manage' }),
  Object.freeze({ key: 'resources', label: 'Resources', groups: Object.freeze(['resources']), supply: 'embedded', capabilities: Object.freeze(['resources']), audience: 'insiders' }),
  Object.freeze({ key: 'recipe', label: 'Recipe Controls', groups: Object.freeze(['recipe', 'owner']), supply: 'embedded', capabilities: Object.freeze(['recipe', 'owner']) }),
  Object.freeze({ key: 'analytics', label: 'Analytics', groups: Object.freeze(['stats']), supply: 'embedded', capabilities: Object.freeze(['stats']) }),
  Object.freeze({ key: 'support', label: 'Support', groups: Object.freeze(['support']), supply: 'commands', capabilities: Object.freeze(['support']) }),
  Object.freeze({ key: 'members', label: 'Members', groups: Object.freeze(['communication']), supply: 'embedded', capabilities: Object.freeze([]), audience: 'insiders' }),
  Object.freeze({ key: 'moderation', label: 'Moderation', groups: Object.freeze(['moderation']), supply: 'commands', capabilities: Object.freeze(['moderation']) }),
  Object.freeze({ key: 'design', label: 'Design', groups: Object.freeze(['design']), supply: 'commands', capabilities: Object.freeze(['design']) }),
  Object.freeze({ key: 'setup', label: 'Setup', groups: Object.freeze(['setup']), supply: 'embedded', capabilities: Object.freeze(['setup']) }),
  Object.freeze({ key: 'diagnostics', label: 'Diagnostics', groups: Object.freeze(['diagnostics']), supply: 'embedded', capabilities: Object.freeze(['diagnostics']) }),
]);

const SECTION_STATES = new Set(['available', 'deferred', 'not_applicable']);
const ACCOUNT_STATES = new Set(['available', 'unavailable', 'deferred', 'not_applicable']);
const MESSAGE_STATES = new Set(['deferred', 'not_applicable']);
const ATTACH_TARGET_KINDS = new Set(['none', 'fixed', 'route', 'placement']);
const ATTACH_TRANSPORTS = new Set(['resource_link', 'declared_endpoint']);
const HEALTH_KINDS = new Set(['write', 'read', 'dependency']);
const KEY_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const PATH_PATTERN = /^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)*$/;
const INTENT_PATTERN = /^[A-Z][A-Z0-9_]{1,127}$/;

// ── SHEET ELIMINATION — the control-surface vocabulary ─────────────────────
//
// Every set below is CLOSED, and closure is the whole mechanism. The panel
// renders a control from its declaration; if the declaration could name an
// arbitrary field type, an arbitrary hydration root or an arbitrary URL, the
// renderer would need a branch per recipe to interpret it and the isolation
// grep would say so. A recipe supplies data drawn from these sets; it never
// supplies behaviour.
//
// The five field types are derived from the twenty sheets this phase replaces,
// not invented to be general. Each one is a branch the renderer carries
// forever, so a sixth needs a real surface to justify it.
const CONTROL_SURFACE_KINDS = new Set(['form', 'queue', 'read-list', 'display']);
const CONTROL_FIELD_TYPES = new Set(['text', 'longtext', 'number', 'toggle', 'choice']);
// `format` supplies BOTH the normalizer and the validator, so the two cannot
// drift apart — in the sheet being replaced they are one concept expressed
// twice (`slugify` and `SLUG_RE`) and that is exactly how they drift.
const CONTROL_FIELD_FORMATS = new Set(['slug']);
// The hydration roots the panel already holds. `readPath` walks a dot path
// inside one; the panel never learns what the value at the end of it means.
const CONTROL_SOURCE_ROOTS = new Set([
  'verseRooms', 'recipeState', 'verse', 'manifestRuntime', 'manifestRecipe', 'request',
]);
const CONTROL_SUBMIT_TRANSPORTS = new Set(['request', 'intent']);
const CONTROL_HTTP_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const CONTROL_SEED_ROOTS = new Set(['command.payload', 'route', 'row', 'subject']);
// The post-write refreshes the panel actually implements. A closed set rather
// than a free string, and the first draft of this contract proved why: it was
// written as a free key and the pattern rejected the only real value. A
// declaration must not be able to name a refresh channel that does nothing —
// that is a silent no-op after a successful write, which is the class of defect
// this whole program keeps finding.
const CONTROL_REFRESH_CHANNELS = new Set(['verseRooms']);
// Mirrors `DESTRUCTIVE_ACTION` in rora-frontend/src/commands/commandConfirmation.js.
// Duplicated deliberately and proven identical by a paired assertion, the same
// way the verse authority is: the compiler cannot import a browser ESM module,
// and a declaration naming an unregistered action must fail at BUILD rather
// than be refused at runtime by `confirmDestructive` in front of an operator.
const CONTROL_CONFIRM_ACTIONS = new Set([
  'design.reset',
  'member.kick', 'member.ban', 'member.unban', 'member.mute', 'member.set_role',
  'moderation.resolve', 'moderation.dismiss',
  'moderation.remove_target', 'moderation.restore_target',
  'room.archive', 'channel.archive',
  'resource.archive', 'resource.delete', 'resource.detach',
  'role.delete',
  'service.pause', 'service.detach',
  'invite.revoke',
]);
const FIELD_KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const WIRE_KEY_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;
// A path into DATA, as distinct from Phase 2's `PATH_PATTERN`, which walks
// `routeState` and is camelCase-only because the one thing it ever addressed
// was `activeChannelId`. Every response body and hydrated row in this codebase
// is snake_case — `invite_url`, `access_requests`, `reported_user_id`,
// `read_policy` — so reusing the route pattern for data would have made most
// real paths undeclarable. The build gate is what surfaced that.
const DATA_PATH_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)*$/;

const STRUCTURED_KEYS = new Set([
  'countableEntities',
  'attachmentScopes',
  'operationalControls',
  // SHEET ELIMINATION. Declared beside the controls that consume them for the
  // same reason `metricDimensions` is declared beside the metrics: an
  // unregistered structured key is refused rather than ignored.
  'optionSources',
  'healthSignals',
  // PHASE 5c. A recipe declares which of its metrics may be sliced, and by
  // what. It is registered here for the same reason `healthSignals` is: this
  // validator is the "declared but unsupplied is a build failure" guard Phase 2
  // built, and an unregistered structured key is refused rather than ignored —
  // which is how this addition was caught the moment it was made.
  'metricDimensions',
  'memberAccount',
  'memberMessaging',
  'sectionStates',
]);

function fail(path, message) {
  throw new TypeError(`commandPanelCapabilities.${path}: ${message}`);
}

function plainObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function requiredString(value, path, { pattern = null, max = 120 } = {}) {
  if (typeof value !== 'string' || !value.trim()) fail(path, 'must be a non-empty string');
  const clean = value.trim();
  if (clean.length > max) fail(path, `must be at most ${max} characters`);
  if (pattern && !pattern.test(clean)) fail(path, 'has an invalid format');
  return clean;
}

function optionalReason(value, path) {
  if (value == null) return null;
  return requiredString(value, path, { max: 240 });
}

function normalizeCountableEntities(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) fail('countableEntities', 'must be an array');
  const seen = new Set();
  return value.map((item, index) => {
    const path = `countableEntities[${index}]`;
    if (!plainObject(item)) fail(path, 'must be an object');
    const key = requiredString(item.key, `${path}.key`, { pattern: KEY_PATTERN, max: 64 });
    if (seen.has(key)) fail(`${path}.key`, `duplicates "${key}"`);
    seen.add(key);
    return {
      key,
      singularLabel: requiredString(item.singularLabel, `${path}.singularLabel`, { max: 80 }),
      pluralLabel: requiredString(item.pluralLabel, `${path}.pluralLabel`, { max: 80 }),
    };
  });
}

function normalizeAttachmentScopes(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) fail('attachmentScopes', 'must be an array');
  const seen = new Set();
  return value.map((item, index) => {
    const path = `attachmentScopes[${index}]`;
    if (!plainObject(item)) fail(path, 'must be an object');
    const key = requiredString(item.key, `${path}.key`, { pattern: KEY_PATTERN, max: 64 });
    if (seen.has(key)) fail(`${path}.key`, `duplicates "${key}"`);
    seen.add(key);
    const scopeType = requiredString(item.scopeType, `${path}.scopeType`, { pattern: KEY_PATTERN, max: 64 });
    const transport = item.transport == null ? 'resource_link' : String(item.transport);
    if (!ATTACH_TRANSPORTS.has(transport)) fail(`${path}.transport`, `must be one of ${Array.from(ATTACH_TRANSPORTS).join(', ')}`);
    let endpoint = null;
    if (transport === 'declared_endpoint') {
      endpoint = requiredString(item.endpoint, `${path}.endpoint`, { max: 240 });
      const placeholders = Array.from(endpoint.matchAll(/\{([^}]+)\}/g), (match) => match[1]);
      const allowed = new Set(['verseId', 'scopeId', 'resourceId']);
      if (!endpoint.startsWith('/verses/{verseId}/') || endpoint.includes('..') || endpoint.includes('?') || endpoint.includes('#')) {
        fail(`${path}.endpoint`, 'must be a relative verse-scoped path template');
      }
      if (placeholders.some((placeholder) => !allowed.has(placeholder))) fail(`${path}.endpoint`, 'contains an unsupported placeholder');
      for (const required of allowed) {
        if (!placeholders.includes(required)) fail(`${path}.endpoint`, `must contain {${required}}`);
      }
    } else if (item.endpoint != null) {
      fail(`${path}.endpoint`, 'is allowed only for declared_endpoint transport');
    }
    if (!plainObject(item.target)) fail(`${path}.target`, 'must be an object');
    const kind = String(item.target.kind || '');
    if (!ATTACH_TARGET_KINDS.has(kind)) fail(`${path}.target.kind`, `must be one of ${Array.from(ATTACH_TARGET_KINDS).join(', ')}`);
    const target = { kind };
    if (kind === 'fixed') {
      target.value = requiredString(item.target.value, `${path}.target.value`, { max: 120 });
    }
    if (kind === 'route') {
      target.path = requiredString(item.target.path, `${path}.target.path`, { pattern: DATA_PATH_PATTERN, max: 120 });
    }
    return {
      key,
      label: requiredString(item.label, `${path}.label`, { max: 100 }),
      scopeType,
      transport,
      endpoint,
      target,
    };
  });
}

/**
 * A verse-scoped relative path template. Extracted from
 * `normalizeAttachmentScopes`, which has enforced exactly these rules since
 * Phase 2, so a control surface cannot reach a route an attachment scope could
 * not. The migration relocates a surface; it must not widen what a declaration
 * can call.
 */
function verseScopedEndpoint(value, path, { allowed, required = ['verseId'] }) {
  const endpoint = requiredString(value, path, { max: 240 });
  if (!endpoint.startsWith('/verses/{verseId}/')
    || endpoint.includes('..') || endpoint.includes('?') || endpoint.includes('#')) {
    fail(path, 'must be a relative verse-scoped path template');
  }
  const placeholders = Array.from(endpoint.matchAll(/\{([^}]+)\}/g), (match) => match[1]);
  for (const placeholder of placeholders) {
    if (!allowed.has(placeholder)) fail(path, `contains an unsupported placeholder {${placeholder}}`);
  }
  for (const name of required) {
    if (!placeholders.includes(name)) fail(path, `must contain {${name}}`);
  }
  return endpoint;
}

/**
 * SHEET ELIMINATION §B4 — where a field's options come from.
 *
 * The design is not new: `attachmentScopes[].target` already says
 * `{ kind: 'route', path: 'activeChannelId' }` and the panel resolves it with a
 * generic `readPath`. A source is the same idea with a root and a shape. The
 * panel resolves `root[path]`, maps each item through `valuePath`/`labelPath`,
 * and at no point performs a lookup keyed on the source's name — which is what
 * keeps `rooms` from meaning "Channel Hub rooms" anywhere in panel code.
 */
function normalizeOptionSources(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) fail('optionSources', 'must be an array');
  const seen = new Set();
  return value.map((item, index) => {
    const path = `optionSources[${index}]`;
    if (!plainObject(item)) fail(path, 'must be an object');
    const key = requiredString(item.key, `${path}.key`, { pattern: KEY_PATTERN, max: 64 });
    if (seen.has(key)) fail(`${path}.key`, `duplicates "${key}"`);
    seen.add(key);
    const from = String(item.from || '');
    if (!CONTROL_SOURCE_ROOTS.has(from)) {
      fail(`${path}.from`, `must be one of ${Array.from(CONTROL_SOURCE_ROOTS).join(', ')}`);
    }

    // A bag root reads a dot path; the empty path means the root itself, which
    // is how `verseRooms` (already an array) is named.
    let sourcePath = null;
    let endpoint = null;
    let query = [];
    if (from === 'request') {
      endpoint = verseScopedEndpoint(item.endpoint, `${path}.endpoint`, {
        allowed: new Set(['verseId']),
      });
      sourcePath = item.path == null || item.path === ''
        ? ''
        : requiredString(item.path, `${path}.path`, { pattern: DATA_PATH_PATTERN, max: 120 });
      // THE QUERY IS AN ALLOWLIST, NOT A STRING. The endpoint validator refuses
      // `?` outright — inherited from the attachment scopes, and correctly, or a
      // declaration could smuggle a second route into one. A filter still has to
      // exist, so the source names the parameters it accepts and the surface
      // binds values to them. Nothing else can reach the query string.
      if (item.query != null) {
        if (!Array.isArray(item.query)) fail(`${path}.query`, 'must be an array of parameter names');
        const seenParam = new Set();
        query = item.query.map((name, i) => {
          const clean = requiredString(name, `${path}.query[${i}]`, { pattern: WIRE_KEY_PATTERN, max: 40 });
          if (seenParam.has(clean)) fail(`${path}.query[${i}]`, `duplicates "${clean}"`);
          seenParam.add(clean);
          return clean;
        });
      }
    } else {
      if (item.query != null) fail(`${path}.query`, 'is allowed only for the request root');
      if (item.endpoint != null) fail(`${path}.endpoint`, 'is allowed only for the request root');
      sourcePath = item.path == null || item.path === ''
        ? ''
        : requiredString(item.path, `${path}.path`, { pattern: DATA_PATH_PATTERN, max: 120 });
    }

    if (item.parentLabelPath != null && item.childrenPath == null) {
      fail(`${path}.parentLabelPath`, 'requires childrenPath');
    }

    return {
      key,
      label: item.label == null ? null : requiredString(item.label, `${path}.label`, { max: 100 }),
      from,
      path: sourcePath,
      endpoint,
      query,
      // A bag may contain collections nested beneath its top-level rows. The
      // panel flattens only the explicitly named child path; it never guesses
      // that a source contains rooms, channels, or any other recipe concept.
      childrenPath: item.childrenPath == null ? null
        : requiredString(item.childrenPath, `${path}.childrenPath`, { pattern: DATA_PATH_PATTERN, max: 120 }),
      parentLabelPath: item.parentLabelPath == null ? null
        : requiredString(item.parentLabelPath, `${path}.parentLabelPath`, { pattern: DATA_PATH_PATTERN, max: 120 }),
      // Absent means the item IS the value — `designPresets` is a list of
      // strings, and forcing it through a value/label pair would make the
      // declaration lie about its own shape.
      valuePath: item.valuePath == null ? null
        : requiredString(item.valuePath, `${path}.valuePath`, { pattern: DATA_PATH_PATTERN, max: 120 }),
      labelPath: item.labelPath == null ? null
        : requiredString(item.labelPath, `${path}.labelPath`, { pattern: DATA_PATH_PATTERN, max: 120 }),
      emptyReason: optionalReason(item.emptyReason, `${path}.emptyReason`),
    };
  });
}

function normalizeSeedFrom(value, path) {
  if (value == null) return null;
  const seed = requiredString(value, path, { max: 160 });
  const root = CONTROL_SEED_ROOTS.has(seed)
    ? seed
    : Array.from(CONTROL_SEED_ROOTS).find((candidate) => seed.startsWith(`${candidate}.`));
  if (!root) fail(path, `must start with one of ${Array.from(CONTROL_SEED_ROOTS).join(', ')}`);
  return seed;
}

function normalizeControlField(item, path, { sourceKeys }) {
  if (!plainObject(item)) fail(path, 'must be an object');
  const key = requiredString(item.key, `${path}.key`, { pattern: FIELD_KEY_PATTERN, max: 48 });
  const type = String(item.type || '');
  if (!CONTROL_FIELD_TYPES.has(type)) {
    fail(`${path}.type`, `must be one of ${Array.from(CONTROL_FIELD_TYPES).join(', ')}`);
  }

  const field = {
    key,
    type,
    label: requiredString(item.label, `${path}.label`, { max: 100 }),
    placeholder: item.placeholder == null ? null : requiredString(item.placeholder, `${path}.placeholder`, { max: 160 }),
    required: item.required === true,
    autoFocus: item.autoFocus === true,
    seedFrom: normalizeSeedFrom(item.seedFrom, `${path}.seedFrom`),
    default: item.default === undefined ? null : item.default,
    options: null,
    optionsFrom: null,
    omitWhenSingleOption: item.omitWhenSingleOption === true,
    maxLength: null,
    minLength: null,
    min: null,
    max: null,
    rows: null,
    format: null,
    deriveFrom: null,
    nullWhenEmpty: item.nullWhenEmpty === true,
    visibleWhen: null,
    invalidMessage: item.invalidMessage == null ? null : requiredString(item.invalidMessage, `${path}.invalidMessage`, { max: 240 }),
  };

  if (type === 'text' || type === 'longtext') {
    if (item.maxLength != null) {
      if (!Number.isInteger(item.maxLength) || item.maxLength <= 0) fail(`${path}.maxLength`, 'must be a positive integer');
      field.maxLength = item.maxLength;
    }
    if (item.minLength != null) {
      if (!Number.isInteger(item.minLength) || item.minLength < 0) fail(`${path}.minLength`, 'must be a non-negative integer');
      field.minLength = item.minLength;
    }
    if (item.format != null) {
      const format = String(item.format);
      if (!CONTROL_FIELD_FORMATS.has(format)) {
        fail(`${path}.format`, `must be one of ${Array.from(CONTROL_FIELD_FORMATS).join(', ')}`);
      }
      field.format = format;
    }
    if (item.deriveFrom != null) {
      field.deriveFrom = requiredString(item.deriveFrom, `${path}.deriveFrom`, { pattern: FIELD_KEY_PATTERN, max: 48 });
      if (field.deriveFrom === key) fail(`${path}.deriveFrom`, 'must not name the field itself');
    }
  } else if (item.maxLength != null || item.minLength != null || item.format != null || item.deriveFrom != null) {
    fail(path, 'maxLength, minLength, format and deriveFrom apply only to text and longtext');
  }

  if (type === 'longtext' && item.rows != null) {
    if (!Number.isInteger(item.rows) || item.rows <= 0) fail(`${path}.rows`, 'must be a positive integer');
    field.rows = item.rows;
  }

  if (type === 'number') {
    if (item.min != null) {
      if (!Number.isFinite(item.min)) fail(`${path}.min`, 'must be a number');
      field.min = item.min;
    }
    if (item.max != null) {
      if (!Number.isFinite(item.max)) fail(`${path}.max`, 'must be a number');
      field.max = item.max;
    }
    if (field.min != null && field.max != null && field.min > field.max) {
      fail(`${path}.min`, 'must not exceed max');
    }
  } else if (item.min != null || item.max != null) {
    fail(path, 'min and max apply only to number');
  }

  if (type === 'choice') {
    const hasInline = item.options != null;
    const hasSource = item.optionsFrom != null;
    if (hasInline === hasSource) fail(`${path}`, 'a choice declares exactly one of options or optionsFrom');
    if (hasInline) {
      if (!Array.isArray(item.options) || item.options.length === 0) fail(`${path}.options`, 'must be a non-empty array');
      const values = new Set();
      field.options = item.options.map((option, optionIndex) => {
        const optionPath = `${path}.options[${optionIndex}]`;
        if (!plainObject(option)) fail(optionPath, 'must be an object');
        const value = requiredString(option.value, `${optionPath}.value`, { max: 120 });
        if (values.has(value)) fail(`${optionPath}.value`, `duplicates "${value}"`);
        values.add(value);
        return { value, label: requiredString(option.label, `${optionPath}.label`, { max: 120 }) };
      });
      if (field.default != null && !values.has(String(field.default))) {
        fail(`${path}.default`, 'must name one of the declared options');
      }
    } else {
      field.optionsFrom = requiredString(item.optionsFrom, `${path}.optionsFrom`, { pattern: KEY_PATTERN, max: 64 });
      if (!sourceKeys.has(field.optionsFrom)) {
        fail(`${path}.optionsFrom`, `names no declared optionSources entry "${field.optionsFrom}"`);
      }
    }
  } else if (item.options != null || item.optionsFrom != null) {
    fail(path, 'options and optionsFrom apply only to choice');
  }

  // SHEET ELIMINATION §B3. One field, one equality — the two real cases in the
  // whole inventory are `durationMinutes` when the action is mute and
  // `targetRole` when it is set_role. There is no boolean algebra because
  // nothing needs any, and an unused operator is a branch that rots.
  if (item.visibleWhen != null) {
    if (!plainObject(item.visibleWhen)) fail(`${path}.visibleWhen`, 'must be an object');
    const onField = requiredString(item.visibleWhen.field, `${path}.visibleWhen.field`, { pattern: FIELD_KEY_PATTERN, max: 48 });
    if (onField === key) fail(`${path}.visibleWhen.field`, 'must not name the field itself');
    if (item.visibleWhen.equals === undefined) fail(`${path}.visibleWhen.equals`, 'is required');
    field.visibleWhen = { field: onField, equals: item.visibleWhen.equals };
  }

  return field;
}

function normalizeControlSubmit(item, path, { fieldKeys }) {
  if (!plainObject(item)) fail(path, 'must be an object');
  const via = String(item.via || '');
  if (!CONTROL_SUBMIT_TRANSPORTS.has(via)) {
    fail(`${path}.via`, `must be one of ${Array.from(CONTROL_SUBMIT_TRANSPORTS).join(', ')}`);
  }

  const bindingFor = (raw, bindingPath) => {
    if (!plainObject(raw)) fail(bindingPath, 'must be an object');
    if (raw.field != null) {
      const fieldKey = requiredString(raw.field, `${bindingPath}.field`, { pattern: FIELD_KEY_PATTERN, max: 48 });
      if (!fieldKeys.has(fieldKey)) fail(`${bindingPath}.field`, `names no declared field "${fieldKey}"`);
      const out = { field: fieldKey };
      if (raw.fallbackField != null) {
        const fallback = requiredString(raw.fallbackField, `${bindingPath}.fallbackField`, { pattern: FIELD_KEY_PATTERN, max: 48 });
        if (!fieldKeys.has(fallback)) fail(`${bindingPath}.fallbackField`, `names no declared field "${fallback}"`);
        out.fallbackField = fallback;
      }
      return out;
    }
    if (raw.value !== undefined) return { value: raw.value };
    if (raw.seedFrom != null) return { seedFrom: normalizeSeedFrom(raw.seedFrom, `${bindingPath}.seedFrom`) };
    fail(bindingPath, 'must bind a field, a literal value, or a seed');
    return null;
  };

  const mapBody = (raw, bodyPath) => {
    if (raw == null) return {};
    if (!plainObject(raw)) fail(bodyPath, 'must be an object');
    const out = {};
    for (const [wireKey, binding] of Object.entries(raw)) {
      if (!WIRE_KEY_PATTERN.test(wireKey)) fail(`${bodyPath}.${wireKey}`, 'is not a valid wire key');
      out[wireKey] = bindingFor(binding, `${bodyPath}.${wireKey}`);
    }
    return out;
  };

  if (via === 'intent') {
    if (item.endpoint != null || item.method != null) fail(path, 'endpoint and method apply only to the request transport');
    return {
      via,
      intent: requiredString(item.intent, `${path}.intent`, { pattern: INTENT_PATTERN, max: 128 }),
      payload: mapBody(item.payload, `${path}.payload`),
      partial: null,
      errorMessages: {},
      fallbackErrorMessage: null,
      enabledWhenAnyPresent: [],
    };
  }

  const method = String(item.method || '');
  if (!CONTROL_HTTP_METHODS.has(method)) {
    fail(`${path}.method`, `must be one of ${Array.from(CONTROL_HTTP_METHODS).join(', ')}`);
  }

  // Path parameters are DECLARED, not guessed. `verseId` is the platform's,
  // `subjectId` is the resolved subject and `rowId` is the row being acted on;
  // anything else must name a binding, so an endpoint cannot carry a
  // placeholder that silently interpolates to the empty string — which would
  // quietly rewrite the route rather than fail.
  const pathParams = {};
  if (item.pathParams != null) {
    if (!plainObject(item.pathParams)) fail(`${path}.pathParams`, 'must be an object');
    for (const [name, binding] of Object.entries(item.pathParams)) {
      if (!WIRE_KEY_PATTERN.test(name)) fail(`${path}.pathParams.${name}`, 'is not a valid placeholder name');
      if (name === 'verseId') fail(`${path}.pathParams.verseId`, 'is supplied by the platform and must not be declared');
      pathParams[name] = bindingFor(binding, `${path}.pathParams.${name}`);
    }
  }
  const endpoint = verseScopedEndpoint(item.endpoint, `${path}.endpoint`, {
    allowed: new Set(['verseId', 'subjectId', 'rowId', ...Object.keys(pathParams)]),
  });

  const enabledWhenAnyPresent = item.enabledWhenAnyPresent == null ? [] : (() => {
    if (!Array.isArray(item.enabledWhenAnyPresent)) fail(`${path}.enabledWhenAnyPresent`, 'must be an array');
    return item.enabledWhenAnyPresent.map((fieldKey, i) => {
      const clean = requiredString(fieldKey, `${path}.enabledWhenAnyPresent[${i}]`, { pattern: FIELD_KEY_PATTERN, max: 48 });
      if (!fieldKeys.has(clean)) fail(`${path}.enabledWhenAnyPresent[${i}]`, `names no declared field "${clean}"`);
      return clean;
    });
  })();

  const errorMessages = {};
  if (item.errorMessages != null) {
    if (!plainObject(item.errorMessages)) fail(`${path}.errorMessages`, 'must be an object');
    for (const [code, message] of Object.entries(item.errorMessages)) {
      if (!WIRE_KEY_PATTERN.test(code)) fail(`${path}.errorMessages.${code}`, 'is not a valid error code');
      errorMessages[code] = requiredString(message, `${path}.errorMessages.${code}`, { max: 400 });
    }
  }

  // THE H13 REPAIR, DECLARED.
  //
  // A moderation resolve-and-remove has THREE outcomes, not two: the report
  // transitioned and the target changed; the report transitioned and the target
  // did NOT; or the request failed. The sheet learned this the hard way — it
  // awaited the PATCH and ignored the response, so a removal that failed
  // reloaded showing "resolved" while the reported content stayed live, and
  // nothing on screen distinguished the two.
  //
  // Silence is the third case and it is NOT success: an older backend that
  // answers without saying what happened to the target must be reported as
  // unconfirmed, because treating silence as success is the original defect.
  let partial = null;
  if (item.partial != null) {
    if (!plainObject(item.partial)) fail(`${path}.partial`, 'must be an object');
    partial = {
      responsePath: requiredString(item.partial.responsePath, `${path}.partial.responsePath`, { pattern: DATA_PATH_PATTERN, max: 120 }),
      expected: item.partial.expected === undefined ? true : item.partial.expected,
      message: requiredString(item.partial.message, `${path}.partial.message`, { max: 600 }),
      absentMessage: item.partial.absentMessage == null ? null
        : requiredString(item.partial.absentMessage, `${path}.partial.absentMessage`, { max: 600 }),
    };
  }

  return {
    via,
    method,
    endpoint,
    pathParams,
    partial,
    body: mapBody(item.body, `${path}.body`),
    enabledWhenAnyPresent,
    errorMessages,
    fallbackErrorMessage: item.fallbackErrorMessage == null
      ? null
      : requiredString(item.fallbackErrorMessage, `${path}.fallbackErrorMessage`, { max: 400 }),
  };
}

function normalizeControlSurface(item, path, { commandIds, sourceKeys, sourceQueryParams }) {
  if (!plainObject(item)) fail(path, 'must be an object');
  const commandId = requiredString(item.commandId, `${path}.commandId`, { max: 160 });
  // A surface renders IN PLACE OF the row its command would have produced, so
  // it must belong to a command this control already declares. Otherwise a
  // control could silently take over a row belonging to another section.
  if (!commandIds.includes(commandId)) {
    fail(`${path}.commandId`, `is not one of this control's commandIds`);
  }
  const kind = String(item.kind || '');
  if (!CONTROL_SURFACE_KINDS.has(kind)) {
    fail(`${path}.kind`, `must be one of ${Array.from(CONTROL_SURFACE_KINDS).join(', ')}`);
  }

  const fields = (item.fields == null ? [] : (() => {
    if (!Array.isArray(item.fields)) fail(`${path}.fields`, 'must be an array');
    const seen = new Set();
    return item.fields.map((field, index) => {
      const normalized = normalizeControlField(field, `${path}.fields[${index}]`, { sourceKeys });
      if (seen.has(normalized.key)) fail(`${path}.fields[${index}].key`, `duplicates "${normalized.key}"`);
      seen.add(normalized.key);
      return normalized;
    });
  })());

  const fieldKeys = new Set(fields.map((field) => field.key));
  for (const field of fields) {
    if (field.deriveFrom && !fieldKeys.has(field.deriveFrom)) {
      fail(`${path}.fields`, `deriveFrom names no declared field "${field.deriveFrom}"`);
    }
    if (field.visibleWhen && !fieldKeys.has(field.visibleWhen.field)) {
      fail(`${path}.fields`, `visibleWhen names no declared field "${field.visibleWhen.field}"`);
    }
  }

  let subject = null;
  if (item.subject != null) {
    if (!plainObject(item.subject)) fail(`${path}.subject`, 'must be an object');
    const source = requiredString(item.subject.source, `${path}.subject.source`, { pattern: KEY_PATTERN, max: 64 });
    if (!sourceKeys.has(source)) fail(`${path}.subject.source`, `names no declared optionSources entry "${source}"`);
    subject = {
      source,
      seedFrom: normalizeSeedFrom(item.subject.seedFrom, `${path}.subject.seedFrom`),
      matchOn: item.subject.matchOn == null ? null
        : requiredString(item.subject.matchOn, `${path}.subject.matchOn`, { pattern: DATA_PATH_PATTERN, max: 120 }),
      fallbackFrom: normalizeSeedFrom(item.subject.fallbackFrom, `${path}.subject.fallbackFrom`),
      selectable: item.subject.selectable === true,
      selectLabel: item.subject.selectLabel == null ? null
        : requiredString(item.subject.selectLabel, `${path}.subject.selectLabel`, { max: 100 }),
      placeholder: item.subject.placeholder == null ? null
        : requiredString(item.subject.placeholder, `${path}.subject.placeholder`, { max: 160 }),
      summary: item.subject.summary == null ? null
        : requiredString(item.subject.summary, `${path}.subject.summary`, { max: 200 }),
      missing: item.subject.missing == null ? null
        : requiredString(item.subject.missing, `${path}.subject.missing`, { max: 240 }),
    };
    if (!subject.selectable && (subject.selectLabel || subject.placeholder)) {
      fail(`${path}.subject`, 'selectLabel and placeholder require selectable: true');
    }
  }

  let rows = null;
  if (item.rows != null) {
    if (!plainObject(item.rows)) fail(`${path}.rows`, 'must be an object');
    const source = requiredString(item.rows.source, `${path}.rows.source`, { pattern: KEY_PATTERN, max: 64 });
    if (!sourceKeys.has(source)) fail(`${path}.rows.source`, `names no declared optionSources entry "${source}"`);
    const allowedQuery = sourceQueryParams.get(source) || [];
    const query = {};
    if (item.rows.query != null) {
      if (!plainObject(item.rows.query)) fail(`${path}.rows.query`, 'must be an object');
      for (const [name, binding] of Object.entries(item.rows.query)) {
        if (!allowedQuery.includes(name)) {
          fail(`${path}.rows.query.${name}`, `is not a parameter source "${source}" accepts`);
        }
        if (!plainObject(binding)) fail(`${path}.rows.query.${name}`, 'must be an object');
        if (binding.field != null) {
          const fieldKey = requiredString(binding.field, `${path}.rows.query.${name}.field`, { pattern: FIELD_KEY_PATTERN, max: 48 });
          if (!fieldKeys.has(fieldKey)) fail(`${path}.rows.query.${name}.field`, `names no declared field "${fieldKey}"`);
          query[name] = { field: fieldKey };
        } else if (binding.value !== undefined) {
          query[name] = { value: binding.value };
        } else {
          fail(`${path}.rows.query.${name}`, 'must bind a field or a literal value');
        }
      }
    }
    rows = {
      source,
      query,
      idPath: requiredString(item.rows.idPath, `${path}.rows.idPath`, { pattern: DATA_PATH_PATTERN, max: 120 }),
      // A queue row is more than a label. `summaryPaths` names the row values
      // worth printing beside it — the sheet spelled these out per report and
      // they are the difference between a reviewable queue and a list of ids.
      summaryPaths: item.rows.summaryPaths == null ? [] : (() => {
        if (!Array.isArray(item.rows.summaryPaths)) fail(`${path}.rows.summaryPaths`, 'must be an array');
        return item.rows.summaryPaths.map((entry, i) => {
          const entryPath = `${path}.rows.summaryPaths[${i}]`;
          if (!plainObject(entry)) fail(entryPath, 'must be an object');
          return {
            path: requiredString(entry.path, `${entryPath}.path`, { pattern: DATA_PATH_PATTERN, max: 120 }),
            label: entry.label == null ? null : requiredString(entry.label, `${entryPath}.label`, { max: 60 }),
          };
        });
      })(),
      emptyMessage: item.rows.emptyMessage == null ? null
        : requiredString(item.rows.emptyMessage, `${path}.rows.emptyMessage`, { max: 240 }),
    };
  }
  if ((kind === 'queue' || kind === 'read-list') && !rows) {
    fail(`${path}.rows`, `is required for a ${kind} surface`);
  }
  if (kind === 'form' && rows) fail(`${path}.rows`, 'applies only to queue and read-list surfaces');

  const confirmOf = (value, confirmPath) => {
    if (value == null) return null;
    const action = requiredString(value, confirmPath, { max: 64 });
    if (!CONTROL_CONFIRM_ACTIONS.has(action)) {
      fail(confirmPath, `names no registered destructive action "${action}"`);
    }
    return action;
  };

  /**
   * An action button that is not the primary submit.
   *
   * Two placements, one shape. On a queue it is PER ROW and may be gated on a
   * row's own value; on a form it sits beside Save, which is what carried
   * `editChatroom`'s and `editChannel`'s Archive — two of the four
   * confirmations the panel had before Phase 0, and losing them here would
   * have been a silent regression of the confirmation boundary rather than a
   * missing button. The first draft of this contract DID lose them, and the
   * build gate is what said so.
   */
  const normalizeActions = (raw, listPath, { perRow }) => {
    if (raw == null) return [];
    if (!Array.isArray(raw)) fail(listPath, 'must be an array');
    const seen = new Set();
    return raw.map((action, index) => {
      const actionPath = `${listPath}[${index}]`;
      if (!plainObject(action)) fail(actionPath, 'must be an object');
      const key = requiredString(action.key, `${actionPath}.key`, { pattern: KEY_PATTERN, max: 64 });
      if (seen.has(key)) fail(`${actionPath}.key`, `duplicates "${key}"`);
      seen.add(key);
      let visibleWhen = null;
      if (action.visibleWhen != null) {
        if (!perRow) fail(`${actionPath}.visibleWhen`, 'applies only to row actions');
        if (!plainObject(action.visibleWhen)) fail(`${actionPath}.visibleWhen`, 'must be an object');
        if (action.visibleWhen.equals === undefined) fail(`${actionPath}.visibleWhen.equals`, 'is required');
        visibleWhen = {
          rowPath: requiredString(action.visibleWhen.rowPath, `${actionPath}.visibleWhen.rowPath`, { pattern: DATA_PATH_PATTERN, max: 120 }),
          equals: action.visibleWhen.equals,
        };
      }
      return {
        key,
        label: requiredString(action.label, `${actionPath}.label`, { max: 100 }),
        tone: action.tone === 'danger' ? 'danger' : action.tone === 'primary' ? 'primary' : 'secondary',
        confirm: confirmOf(action.confirm, `${actionPath}.confirm`),
        visibleWhen,
        submit: normalizeControlSubmit(action.submit, `${actionPath}.submit`, { fieldKeys }),
      };
    });
  };

  if (item.rowActions != null && kind === 'form') fail(`${path}.rowActions`, 'applies only to queue surfaces — a form uses actions');
  if (item.actions != null && kind === 'queue') fail(`${path}.actions`, 'applies only to form surfaces — a queue uses rowActions');
  const rowActions = normalizeActions(item.rowActions, `${path}.rowActions`, { perRow: true });
  const actions = normalizeActions(item.actions, `${path}.actions`, { perRow: false });

  let onSuccess = null;
  if (item.onSuccess != null) {
    if (!plainObject(item.onSuccess)) fail(`${path}.onSuccess`, 'must be an object');
    onSuccess = {
      refresh: item.onSuccess.refresh == null ? null : (() => {
        const channel = requiredString(item.onSuccess.refresh, `${path}.onSuccess.refresh`, { max: 64 });
        if (!CONTROL_REFRESH_CHANNELS.has(channel)) {
          fail(`${path}.onSuccess.refresh`, `must be one of ${Array.from(CONTROL_REFRESH_CHANNELS).join(', ')}`);
        }
        return channel;
      })(),
      completeSetupTask: item.onSuccess.completeSetupTask == null ? null
        : requiredString(item.onSuccess.completeSetupTask, `${path}.onSuccess.completeSetupTask`, { pattern: KEY_PATTERN, max: 64 }),
      reset: item.onSuccess.reset === true,
      message: item.onSuccess.message == null ? null
        : requiredString(item.onSuccess.message, `${path}.onSuccess.message`, { max: 400 }),
      show: item.onSuccess.show == null ? [] : (() => {
        if (!Array.isArray(item.onSuccess.show)) fail(`${path}.onSuccess.show`, 'must be an array');
        return item.onSuccess.show.map((entry, index) => {
          const showPath = `${path}.onSuccess.show[${index}]`;
          if (!plainObject(entry)) fail(showPath, 'must be an object');
          const as = String(entry.as || 'text');
          if (as !== 'text' && as !== 'copyable') fail(`${showPath}.as`, 'must be text or copyable');
          return {
            path: requiredString(entry.path, `${showPath}.path`, { pattern: DATA_PATH_PATTERN, max: 120 }),
            label: entry.label == null ? null : requiredString(entry.label, `${showPath}.label`, { max: 100 }),
            as,
          };
        });
      })(),
    };
  }

  return {
    commandId,
    kind,
    submitLabel: item.submitLabel == null ? null : requiredString(item.submitLabel, `${path}.submitLabel`, { max: 80 }),
    busyLabel: item.busyLabel == null ? null : requiredString(item.busyLabel, `${path}.busyLabel`, { max: 80 }),
    description: item.description == null ? null : requiredString(item.description, `${path}.description`, { max: 400 }),
    // Raises the gate the bound command already carries; it can never lower it.
    // The renderer intersects, it does not replace — the same rule Phase 0 set
    // for `requiresConfirmation`.
    capability: item.capability == null ? null : requiredString(item.capability, `${path}.capability`, { max: 120 }),
    confirm: confirmOf(item.confirm, `${path}.confirm`),
    subject,
    fields,
    rows,
    rowActions,
    actions,
    submit: item.submit == null ? null : normalizeControlSubmit(item.submit, `${path}.submit`, { fieldKeys }),
    onSuccess,
  };
}

function normalizeOperationalControls(value, { sourceKeys, sectionKeys, sourceQueryParams }) {
  if (value == null) return [];
  if (!Array.isArray(value)) fail('operationalControls', 'must be an array');
  const seen = new Set();
  return value.map((item, index) => {
    const path = `operationalControls[${index}]`;
    if (!plainObject(item)) fail(path, 'must be an object');
    const key = requiredString(item.key, `${path}.key`, { pattern: KEY_PATTERN, max: 64 });
    if (seen.has(key)) fail(`${path}.key`, `duplicates "${key}"`);
    seen.add(key);
    if (!Array.isArray(item.commandIds) || item.commandIds.length === 0) fail(`${path}.commandIds`, 'must contain at least one command id');
    const commandIds = Array.from(new Set(item.commandIds.map((id, commandIndex) =>
      requiredString(id, `${path}.commandIds[${commandIndex}]`, { max: 160 }))));

    // SHEET ELIMINATION §D1. Defaults to `recipe`, which is where every control
    // renders today, so a control that does not declare one is unchanged. A
    // control that DOES declare one makes that section embedded for this recipe
    // — see `buildSections`.
    let section = 'recipe';
    if (item.section != null) {
      section = requiredString(item.section, `${path}.section`, { pattern: KEY_PATTERN, max: 64 });
      if (!sectionKeys.has(section)) fail(`${path}.section`, 'names an unknown platform section');
    }

    const surfaces = item.surfaces == null ? [] : (() => {
      if (!Array.isArray(item.surfaces)) fail(`${path}.surfaces`, 'must be an array');
      const claimed = new Set();
      return item.surfaces.map((surface, surfaceIndex) => {
        const normalized = normalizeControlSurface(surface, `${path}.surfaces[${surfaceIndex}]`, { commandIds, sourceKeys, sourceQueryParams });
        if (claimed.has(normalized.commandId)) {
          fail(`${path}.surfaces[${surfaceIndex}].commandId`, `duplicates "${normalized.commandId}"`);
        }
        claimed.add(normalized.commandId);
        return normalized;
      });
    })();

    return {
      key,
      label: requiredString(item.label, `${path}.label`, { max: 100 }),
      commandIds,
      section,
      surfaces,
    };
  });
}

function normalizeHealthSignals(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) fail('healthSignals', 'must be an array');
  const seen = new Set();
  return value.map((item, index) => {
    const path = `healthSignals[${index}]`;
    if (!plainObject(item)) fail(path, 'must be an object');
    const key = requiredString(item.key, `${path}.key`, { pattern: KEY_PATTERN, max: 64 });
    if (seen.has(key)) fail(`${path}.key`, `duplicates "${key}"`);
    seen.add(key);
    const kind = String(item.kind || '');
    if (!HEALTH_KINDS.has(kind)) fail(`${path}.kind`, `must be one of ${Array.from(HEALTH_KINDS).join(', ')}`);
    return {
      key,
      label: requiredString(item.label, `${path}.label`, { max: 100 }),
      kind,
    };
  });
}

/**
 * PHASE 5c — the metric dimensions a recipe's rollups may be sliced by.
 *
 * `verse` is refused as a dimension key because it is the reserved unsliced
 * coordinate, enforced by a database CHECK one layer down; a recipe that could
 * declare it would be declaring "slice this by nothing".
 *
 * ONE METRIC DECLARES AT MOST ONE DIMENSION. Two would make a row's identity
 * ambiguous — is ('channel','35') a slice of the topic rows or of the whole? —
 * and the rollup primary key holds one pair, not a set.
 */
function normalizeMetricDimensions(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) fail('metricDimensions', 'must be an array');
  const seen = new Set();
  const claimed = new Map();
  return value.map((item, index) => {
    const path = `metricDimensions[${index}]`;
    if (!plainObject(item)) fail(path, 'must be an object');
    const key = requiredString(item.key, `${path}.key`, { pattern: KEY_PATTERN, max: 32 });
    if (key === 'verse') fail(`${path}.key`, 'must not use the reserved unsliced coordinate "verse"');
    if (seen.has(key)) fail(`${path}.key`, `duplicates "${key}"`);
    seen.add(key);
    if (!Array.isArray(item.appliesTo) || item.appliesTo.length === 0) {
      fail(`${path}.appliesTo`, 'must be a non-empty array of metric keys');
    }
    const appliesTo = item.appliesTo.map((metricKey, metricIndex) => {
      const metric = requiredString(metricKey, `${path}.appliesTo[${metricIndex}]`, { max: 120 });
      if (claimed.has(metric)) {
        fail(`${path}.appliesTo[${metricIndex}]`, `"${metric}" already declares dimension "${claimed.get(metric)}"`);
      }
      claimed.set(metric, key);
      return metric;
    });
    return {
      key,
      label: requiredString(item.label, `${path}.label`, { max: 100 }),
      appliesTo: appliesTo.slice().sort(),
    };
  });
}

function normalizeMemberAccount(value) {
  if (value == null) {
    return { state: 'unavailable', label: 'View account', intent: null, reason: 'This recipe has no member account surface yet.' };
  }
  if (!plainObject(value)) fail('memberAccount', 'must be an object');
  const state = String(value.state || '');
  if (!ACCOUNT_STATES.has(state)) fail('memberAccount.state', `must be one of ${Array.from(ACCOUNT_STATES).join(', ')}`);
  const intent = value.intent == null ? null : requiredString(value.intent, 'memberAccount.intent', { pattern: INTENT_PATTERN, max: 128 });
  if (state === 'available' && !intent) fail('memberAccount.intent', 'is required when state is available');
  if (state !== 'available' && intent) fail('memberAccount.intent', 'must be omitted unless state is available');
  return {
    state,
    label: value.label == null ? 'View account' : requiredString(value.label, 'memberAccount.label', { max: 80 }),
    intent,
    reason: optionalReason(value.reason, 'memberAccount.reason'),
  };
}

function normalizeMemberMessaging(value) {
  if (value == null) return { state: 'deferred', reason: 'Direct member messaging is reserved for a later version.' };
  if (!plainObject(value)) fail('memberMessaging', 'must be an object');
  const state = String(value.state || '');
  if (!MESSAGE_STATES.has(state)) fail('memberMessaging.state', `must be one of ${Array.from(MESSAGE_STATES).join(', ')}`);
  return { state, reason: optionalReason(value.reason, 'memberMessaging.reason') };
}

function normalizeSectionStates(value) {
  if (value == null) return {};
  if (!plainObject(value)) fail('sectionStates', 'must be an object');
  const known = new Set(SECTION_DEFINITIONS.map((section) => section.key));
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!known.has(key)) fail(`sectionStates.${key}`, 'names an unknown platform section');
    const state = String(raw || '');
    if (!SECTION_STATES.has(state)) fail(`sectionStates.${key}`, `must be one of ${Array.from(SECTION_STATES).join(', ')}`);
    out[key] = state;
  }
  return out;
}

/**
 * SHEET ELIMINATION §D1 — supply is derived per recipe, not fixed per platform.
 *
 * A `supply: 'commands'` section can only emit rows that hand off; that is what
 * put 22 of the 35 sheet rows outside the panel by construction. A recipe that
 * declares a control targeting one of those sections is declaring that it now
 * has an embedded builder for it — the control-surface renderer — so the
 * section becomes embedded FOR THAT RECIPE.
 *
 * This stays additive: a recipe declaring no sectioned control targets nothing,
 * `targeted` is empty, and every section derives exactly the supply it has
 * today.
 */
function buildSections(capabilities, declaredStates, controls) {
  const targeted = new Set(
    (Array.isArray(controls) ? controls : [])
      .filter((control) => Array.isArray(control.surfaces) && control.surfaces.length > 0)
      .map((control) => control.section),
  );
  return SECTION_DEFINITIONS.map((definition) => {
    const derivedAvailable = definition.capabilities.length === 0
      || definition.capabilities.some((key) => capabilities[key] === true);
    const status = declaredStates[definition.key]
      || (derivedAvailable ? 'available' : 'not_applicable');
    return {
      key: definition.key,
      label: definition.label,
      groups: definition.groups.slice(),
      supply: targeted.has(definition.key) ? 'embedded' : definition.supply,
      status,
      actorCapability: definition.actorCapability || null,
      audience: definition.audience || 'all',
    };
  });
}

function buildCommandPanelCapabilities(recipeKey, recipe) {
  const declared = plainObject(recipe && recipe.commandPanelCapabilities)
    ? recipe.commandPanelCapabilities
    : {};
  const capabilities = { ...BOOLEAN_DEFAULTS, recipe: !!recipeKey };

  for (const [key, value] of Object.entries(declared)) {
    if (typeof value === 'boolean') {
      capabilities[key] = value;
      continue;
    }
    if (!STRUCTURED_KEYS.has(key)) fail(key, 'must be a boolean or a supported structured field');
  }

  capabilities.countableEntities = normalizeCountableEntities(declared.countableEntities);
  capabilities.attachmentScopes = normalizeAttachmentScopes(declared.attachmentScopes);
  // Sources are normalized BEFORE controls, because a field naming a source
  // that does not exist must fail here rather than resolve to nothing at
  // render time — the §3.8 rule, applied to the new vocabulary.
  capabilities.optionSources = normalizeOptionSources(declared.optionSources);
  capabilities.operationalControls = normalizeOperationalControls(declared.operationalControls, {
    sourceKeys: new Set(capabilities.optionSources.map((source) => source.key)),
    sectionKeys: new Set(SECTION_DEFINITIONS.map((section) => section.key)),
    sourceQueryParams: new Map(capabilities.optionSources.map((source) => [source.key, source.query])),
  });
  capabilities.healthSignals = normalizeHealthSignals(declared.healthSignals);
  capabilities.metricDimensions = normalizeMetricDimensions(declared.metricDimensions);
  capabilities.memberAccount = normalizeMemberAccount(declared.memberAccount);
  capabilities.memberMessaging = normalizeMemberMessaging(declared.memberMessaging);
  const sectionStates = normalizeSectionStates(declared.sectionStates);
  capabilities.sections = buildSections(capabilities, sectionStates, capabilities.operationalControls);

  return capabilities;
}

module.exports = {
  CONTRACT_VERSION,
  SECTION_DEFINITIONS,
  buildCommandPanelCapabilities,
  // Exported for the paired assertions that keep the closed sets identical to
  // the frontend's, the way the verse authority is proven identical.
  CONTROL_VOCABULARY: Object.freeze({
    surfaceKinds: Object.freeze(Array.from(CONTROL_SURFACE_KINDS)),
    fieldTypes: Object.freeze(Array.from(CONTROL_FIELD_TYPES)),
    fieldFormats: Object.freeze(Array.from(CONTROL_FIELD_FORMATS)),
    sourceRoots: Object.freeze(Array.from(CONTROL_SOURCE_ROOTS)),
    submitTransports: Object.freeze(Array.from(CONTROL_SUBMIT_TRANSPORTS)),
    confirmActions: Object.freeze(Array.from(CONTROL_CONFIRM_ACTIONS)),
  }),
};
