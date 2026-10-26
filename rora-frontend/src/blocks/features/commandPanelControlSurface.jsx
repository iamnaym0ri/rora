import { commandOutcome, intentOutcome } from "../../commands/commandOutcome.js";
// Command Panel V2 — SHEET ELIMINATION. The declarative control surface.
//
// THE ONE RULE. This file contains no recipe knowledge: no field name, no
// option set, no validation rule, no conditional and no source that means
// anything in particular. It reads a declaration and renders it. Every closed
// set it understands — five field types, one format, six source roots, two
// submit transports — is platform vocabulary validated at build by
// `commandPanelContract.cjs`, and `commandPanelOperationsIsolation.mjs` greps
// this file to keep it that way.
//
// WHY A DECLARATION AND NOT A COMPONENT. A recipe could have supplied a React
// component and the panel could have mounted it. That is a door recipe
// knowledge walks back through, and the point of the phase is that there is no
// door. The recipe supplies data; the panel supplies all behaviour.
//
// WHAT REPLACED WHAT. The sheets this stands in for lived in
// `actionSheetBlock.jsx`, each one hand-written, each one hosted in the SAME
// overlay slot as the panel — so opening one did not layer over the panel, it
// replaced it, and closing it returned the operator to the Verse rather than to
// the panel they were working in. Rendering here keeps the panel on screen and
// puts the typed result in the body beside the control that produced it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import CommandChoice from "../../commands/pages/CommandChoice.jsx";
import useCommandOperation from "../../commands/pages/useCommandOperation.js";
import { useVerse } from "../../verseContext.js";
import { readDeclaredPath, readSurfaceSourceKeys } from "../../commands/commandPanelContract.js";
import { confirmDestructive } from "../../commands/commandConfirmation.js";
import {
  COMMAND_REASON,
  cancelled,
  partiallyApplied,
  unavailable,
} from "../../commands/commandResult.js";

// ── Value helpers ──────────────────────────────────────────────────────────

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

const GENERIC_SURFACE_TITLES = new Set(["save", "apply", "submit", "run", "control"]);

function commandIdTitle(commandId) {
  const action = String(commandId || "").split(":").at(-1);
  if (!action) return "";
  const words = action.replaceAll("-", " ").trim();
  return words ? `${words.charAt(0).toUpperCase()}${words.slice(1)}` : "";
}

function controlSurfaceTitle(surface, command) {
  const commandLabel = cleanText(command?.label);
  return (commandLabel && !GENERIC_SURFACE_TITLES.has(commandLabel.toLowerCase()) ? commandLabel : "")
    || commandIdTitle(surface?.commandId)
    || commandLabel
    || cleanText(surface?.submitLabel)
    || "Control";
}

/**
 * The one declared `format`. It is BOTH the normalizer and the validator, on
 * purpose: in the hand-written surface this replaces they were two separate
 * expressions of one idea, which is how a normalizer and its validator drift
 * far enough apart to accept something the server then refuses.
 */
const FORMATS = Object.freeze({
  slug: {
    normalize: (input) => String(input || "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40),
    valid: (input) => /^[a-z0-9][a-z0-9_-]*$/.test(String(input || "")),
  },
});

function applyFormat(field, value) {
  const format = field.format ? FORMATS[field.format] : null;
  return format ? format.normalize(value) : value;
}

function defaultValueFor(field) {
  if (field.default !== null && field.default !== undefined) return field.default;
  if (field.type === "toggle") return false;
  if (field.type === "number") return field.min ?? 0;
  return "";
}

// ── Seed resolution ────────────────────────────────────────────────────────

/**
 * A seed names where an initial value comes from. The roots are closed and each
 * is a bag the panel already holds, so resolving one is a path walk and never a
 * lookup keyed on what the value means.
 */
function resolveSeed(expression, { commandPayload, routeState, row, subject }) {
  if (!expression) return null;
  const [root, ...rest] = String(expression).split(".");
  const path = expression.startsWith("command.payload")
    ? String(expression).slice("command.payload".length).replace(/^\./, "")
    : rest.join(".");
  const bag = expression.startsWith("command.payload") ? commandPayload
    : root === "route" ? routeState
      : root === "row" ? row
        : root === "subject" ? subject
          : null;
  if (!bag) return null;
  return path ? readDeclaredPath(bag, path) : bag;
}

// ── Source resolution ──────────────────────────────────────────────────────

const SOURCE_PARENT_LABEL = Symbol("command-panel-source-parent-label");

function materializeSourceItems(items, source) {
  if (!Array.isArray(items)) return [];
  if (!source?.childrenPath) return items;
  return items.flatMap((parent) => {
    const children = readDeclaredPath(parent, source.childrenPath);
    if (!Array.isArray(children)) return [];
    const parentLabel = source.parentLabelPath
      ? readDeclaredPath(parent, source.parentLabelPath)
      : null;
    return children.map((item) => {
      if (!item || typeof item !== "object" || parentLabel == null) return item;
      return { ...item, [SOURCE_PARENT_LABEL]: String(parentLabel) };
    });
  });
}

function optionsFromItems(items, source) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      // A scalar list is its own value. Forcing `designPresets` (strings)
      // through a value/label pair would make the declaration describe a shape
      // the data does not have.
      if (item == null) return null;
      if (typeof item !== "object") return { value: String(item), label: String(item) };
      const value = source.valuePath ? readDeclaredPath(item, source.valuePath) : null;
      const label = source.labelPath ? readDeclaredPath(item, source.labelPath) : null;
      if (value == null) return null;
      const ownLabel = String(label ?? value);
      const parentLabel = item[SOURCE_PARENT_LABEL];
      return {
        value: String(value),
        label: parentLabel ? `${parentLabel} / ${ownLabel}` : ownLabel,
        item,
      };
    })
    .filter(Boolean);
}

/**
 * Resolves every declared source once per render pass. Bag roots are read
 * synchronously; a `request` root is fetched, and its three states are kept
 * distinct because "still loading" and "came back empty" are different answers
 * and a control that conflates them tells the operator a Verse has nothing when
 * it has not looked yet.
 */
function useDeclaredSources(sources, { verseId, queryBySource = {} }) {
  const { verseRooms, recipeState, rawPayload, verseManifest } = useVerse();
  const [fetched, setFetched] = useState({});

  const bags = useMemo(() => ({
    verseRooms: Array.isArray(verseRooms) ? verseRooms : [],
    recipeState: recipeState || {},
    verse: rawPayload?.verse || {},
    manifestRuntime: verseManifest?.runtime || {},
    manifestRecipe: verseManifest?.recipe || {},
  }), [verseRooms, recipeState, rawPayload?.verse, verseManifest?.runtime, verseManifest?.recipe]);

  const requestSources = useMemo(
    () => sources.filter((source) => source.from === "request"),
    [sources],
  );
  // The fetch re-runs when a bound query value changes — that is what makes a
  // declared filter a filter rather than a decoration.
  const requestKey = useMemo(
    () => requestSources
      .map((source) => `${source.key}:${source.endpoint}:${JSON.stringify(queryBySource[source.key] || {})}`)
      .join("|"),
    [requestSources, queryBySource],
  );

  const load = useCallback(async () => {
    if (!verseId || requestSources.length === 0) return;
    for (const source of requestSources) {
      setFetched((current) => ({ ...current, [source.key]: { status: "loading", items: [], error: "" } }));
      try {
        const base = source.endpoint.replace("{verseId}", encodeURIComponent(String(verseId)));
        // Only parameters the SOURCE declared can reach the query string; the
        // endpoint itself is forbidden from containing one.
        const search = new URLSearchParams();
        for (const name of source.query || []) {
          const value = (queryBySource[source.key] || {})[name];
          if (value != null && value !== "") search.set(name, String(value));
        }
        const suffix = search.toString();
        const response = await axios.get(suffix ? `${base}?${suffix}` : base);
        const body = response?.data ?? {};
        const items = source.path ? readDeclaredPath(body, source.path) : body;
        setFetched((current) => ({
          ...current,
          [source.key]: {
            status: body?.available === false ? "unavailable" : "ready",
            items: Array.isArray(items) ? items : [],
            error: "",
            reason: body?.reason || null,
          },
        }));
      } catch (error) {
        setFetched((current) => ({
          ...current,
          [source.key]: {
            status: "error",
            items: [],
            error: error?.response?.data?.error || "This list could not be read right now.",
          },
        }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verseId, requestSources, requestKey]);

  useEffect(() => { void load(); }, [load]);

  const resolve = useCallback((sourceKey) => {
    const source = sources.find((candidate) => candidate.key === sourceKey);
    if (!source) return { status: "absent", items: [], options: [], source: null };
    if (source.from === "request") {
      const state = fetched[source.key] || { status: "loading", items: [], error: "" };
      const items = materializeSourceItems(state.items, source);
      return { ...state, items, options: optionsFromItems(items, source), source };
    }
    const bag = bags[source.from];
    const raw = source.path ? readDeclaredPath(bag, source.path) : bag;
    const items = materializeSourceItems(Array.isArray(raw) ? raw : [], source);
    return { status: "ready", items, options: optionsFromItems(items, source), error: "", source };
  }, [sources, fetched, bags]);

  return { resolve, reload: load };
}

// ── Fields ─────────────────────────────────────────────────────────────────

function ControlField({ field, value, options, disabled, onChange, invalid, unsaved, savedValue, refusalMessage }) {
  const Wrapper = field.type === 'choice' ? 'div' : 'label';
  const common = {
    disabled,
    "aria-label": field.label,
    "data-role": "control-surface-field",
    "data-field": field.key,
  };

  if (field.type === "toggle") {
    return (
      <label className="v-command-panel-resource-check" data-field={field.key}>
        <input
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
          {...common}
        />
        <span>{field.label}{field.description && <small className="cp-control-help">{field.description}</small>}</span>
      </label>
    );
  }

  return (
    <Wrapper className="v-command-panel-resource-field" data-field={field.key} data-invalid={invalid ? "true" : "false"}>
      <span>{field.label}</span>
      {field.type === "longtext" ? (
        <textarea
          value={value ?? ""}
          rows={field.rows || 3}
          maxLength={field.maxLength || undefined}
          placeholder={field.placeholder || undefined}
          onChange={(event) => onChange(event.target.value)}
          {...common}
        />
      ) : field.type === "number" ? (
        <input
          type="number"
          value={value ?? ""}
          min={field.min ?? undefined}
          max={field.max ?? undefined}
          onChange={(event) => onChange(event.target.value)}
          {...common}
        />
      ) : field.type === "choice" ? (
        <CommandChoice value={value ?? ""} options={options} onChange={onChange} label={field.label} {...common} />
      ) : (
        <input
          value={value ?? ""}
          maxLength={field.maxLength || undefined}
          placeholder={field.placeholder || undefined}
          autoFocus={field.autoFocus === true}
          onChange={(event) => onChange(event.target.value)}
          {...common}
        />
      )}
      {unsaved && <span className="cp-control-help" role="alert" data-role="control-field-unsaved">Not saved. {refusalMessage} Current value: {options.find(option => String(option.value) === String(savedValue))?.label || String(savedValue || 'Empty')}.</span>}
      {invalid && field.invalidMessage ? (
        <span className="v-command-panel-members-note" data-value-state="unavailable" data-role="control-surface-field-error">
          {field.invalidMessage}
        </span>
      ) : null}
    </Wrapper>
  );
}

// ── The surface ────────────────────────────────────────────────────────────

export function CommandPanelControlSurface({
  surface,
  command,
  sources = [],
  onResult = null,
  onRefresh = null,
  showHeading = true,
  requireDirty = false,
  onDirtyChange = null,
  successMessage = null,
  onRecover = null,
}) {
  const { verseId, routeState, emitIntent } = useVerse();
  const operation = useCommandOperation(`verse:${verseId}:control:${command?.id || surface?.key || 'unknown'}`);
  const pending = operation.pending;
  const canCheckPending = onRecover && (!onRecover.supports || onRecover.supports(pending));

  // MEMOIZED, and this is not tidiness. `command?.payload || {}` mints a new
  // object every render, which changes the identity of every dependency array
  // it appears in, which re-runs the memos that hold this surface's resolved
  // subject and submit binder on every parent render. That is the shape of the
  // defect that lost an in-progress selection in Resources, and the panel body
  // rerenders far more often than the sheet host did.
  const commandPayload = useMemo(() => command?.payload || {}, [command?.payload]);
  const fields = useMemo(() => (Array.isArray(surface?.fields) ? surface.fields : []), [surface]);
  const surfaceSources = useMemo(() => {
    const referenced = new Set(readSurfaceSourceKeys(surface));
    return sources.filter((source) => referenced.has(source.key));
  }, [sources, surface]);

  // STATE LIVES HERE AND IS INITIALIZED ONCE. A stateful surface that
  // re-derives its state from props on every render loses an in-progress edit
  // whenever its parent rerenders, and the panel body is a much busier parent
  // than the sheet host was. The lazy initializer plus a stable `key` on the
  // mount site is what keeps a half-typed form half-typed.
  const [values, setValues] = useState(() => {
    const initial = {};
    for (const field of fields) {
      const seeded = resolveSeed(field.seedFrom, { commandPayload, routeState, row: null, subject: null });
      initial[field.key] = seeded != null && seeded !== "" ? seeded : defaultValueFor(field);
    }
    return operation.pending?.fields || initial;
  });
  const [touched, setTouched] = useState(() => new Set());
  const savedValues = useRef(operation.pending?.previousValues || values);
  const dirty = fields.some(field => values[field.key] !== savedValues.current[field.key]);
  const dirtyCallback = useRef(onDirtyChange);
  dirtyCallback.current = onDirtyChange;
  useEffect(() => { dirtyCallback.current?.(dirty); }, [dirty]);

  // Declared query values, resolved from the fields they are bound to. This is
  // what makes a queue's filter a filter: the source re-fetches when the bound
  // field changes, and only parameters the source declared can get here.
  const queryBySource = useMemo(() => {
    if (!surface?.rows?.source) return {};
    const bindings = surface.rows.query || {};
    const resolved = {};
    for (const [name, binding] of Object.entries(bindings)) {
      resolved[name] = binding.field ? values[binding.field] : binding.value;
    }
    return { [surface.rows.source]: resolved };
  }, [surface, values]);

  const { resolve, reload } = useDeclaredSources(surfaceSources, { verseId, queryBySource });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [recovering, setRecovering] = useState(false);
  const [recoveryRetry, setRecoveryRetry] = useState(false);
  useEffect(() => {
    if (pending?.phase !== 'rate_limited') return;
    let timer;
    const expire = () => {
      const remaining = pending.retryAt - Date.now();
      if (remaining <= 0) void operation.settle(pending.operationId);
      else timer = setTimeout(expire, Math.min(2147483647, remaining));
    };
    expire();
    return () => clearTimeout(timer);
  // The journal identity, not the current draft/receipt, owns this deadline.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.operationId, pending?.phase, pending?.retryAt]);
  // KEPT SEPARATE FROM `error`, and the sheet's H13 comment says why: a partial
  // application is not a failure, and it must not be cleared by the next
  // successful reload of the list. The operator has to keep seeing it.
  const [partialNotice, setPartialNotice] = useState("");
  const [actingRowId, setActingRowId] = useState(null);
  // `null` means "follow the command/route seed"; an empty string is an
  // explicit no-selection choice. Keeping those states distinct lets a user
  // clear a target without the route immediately selecting it again.
  const [selectedSubjectId, setSelectedSubjectId] = useState(operation.pending?.subjectId ?? null);
  const mounted = useRef(true);
  const submissionVersion = useRef(0);
  const previousSubjectId = useRef(undefined);
  // React Strict Mode intentionally runs setup → cleanup → setup once in
  // development. Cleanup-only assignment leaves the second, real mount marked
  // false forever, so every async response exits before recording its receipt
  // and the button remains stuck on "Saving…"/"Creating…". Reassert the live
  // state in setup as well as clearing it on the actual unmount.
  useEffect(() => {
    mounted.current = true;
    const version = submissionVersion;
    return () => { mounted.current = false; version.current++; };
  }, []);

  // A field that derives from another follows it until the operator edits it,
  // then stops. Generic: the declaration names the source field, not the rule.
  const effectiveValue = useCallback((field) => {
    if (field.deriveFrom && !touched.has(field.key)) {
      return applyFormat(field, values[field.deriveFrom] ?? values[field.key] ?? "");
    }
    return values[field.key];
  }, [values, touched]);

  const subjectState = useMemo(() => {
    if (!surface?.subject) return { required: false, item: null, label: null, id: null };
    const resolved = resolve(surface.subject.source);
    let item = null;
    const idPath = resolved.source?.valuePath || "id";
    if (surface.subject.selectable && selectedSubjectId !== null) {
      const wanted = String(selectedSubjectId);
      item = resolved.items.find(
        (candidate) => String(readDeclaredPath(candidate, idPath) ?? "") === wanted,
      ) || null;
    } else {
      const seed = resolveSeed(surface.subject.seedFrom, { commandPayload, routeState, row: null, subject: null });
      if (seed != null && surface.subject.matchOn) {
        const wanted = String(seed).toLowerCase();
        item = resolved.items.find(
          (candidate) => String(readDeclaredPath(candidate, surface.subject.matchOn) ?? "").toLowerCase() === wanted,
        ) || null;
      }
      if (!item && surface.subject.fallbackFrom) {
        const fallback = resolveSeed(surface.subject.fallbackFrom, { commandPayload, routeState, row: null, subject: null });
        if (fallback != null) {
          const id = String(fallback);
          item = resolved.items.find(
            (candidate) => String(readDeclaredPath(candidate, idPath) ?? "") === id,
          ) || null;
        }
      }
    }
    const labelPath = resolved.source?.labelPath || "name";
    return {
      required: true,
      item,
      id: item ? readDeclaredPath(item, idPath) : null,
      label: item ? String(readDeclaredPath(item, labelPath) ?? "") : null,
      options: resolved.options,
      sourceStatus: resolved.status,
      sourceReason: resolved.error || resolved.reason || resolved.source?.emptyReason || null,
    };
  }, [surface, resolve, commandPayload, routeState, selectedSubjectId]);

  // A target change is a form boundary. Re-seed from the newly selected item
  // and forget touched state so values from room/channel A can never be sent to
  // room/channel B. A same-id source refresh deliberately does not reset the
  // form, preserving in-progress edits across ordinary parent rerenders.
  useEffect(() => {
    if (!surface?.subject) return;
    const nextId = subjectState.id == null ? null : String(subjectState.id);
    if (operation.current()) { previousSubjectId.current = nextId; return; }
    if (previousSubjectId.current === nextId) return;
    previousSubjectId.current = nextId;
    const next = {};
    for (const field of fields) {
      const seeded = resolveSeed(field.seedFrom, {
        commandPayload,
        routeState,
        row: null,
        subject: subjectState.item,
      });
      next[field.key] = seeded != null && seeded !== "" ? seeded : defaultValueFor(field);
    }
    submissionVersion.current++;
    setValues(next);
    savedValues.current = next;
    setTouched(new Set());
    setError("");
    setReceipt(null);
    setPartialNotice("");
  // The journal remains authoritative until explicit recovery settles it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surface?.subject, subjectState.id, subjectState.item, fields, commandPayload, routeState, pending?.operationId]);

  const visibleFields = useMemo(() => fields.filter((field) => {
    if (field.visibleWhen) {
      if (values[field.visibleWhen.field] !== field.visibleWhen.equals) return false;
    }
    if (field.optionsFrom && field.omitWhenSingleOption) {
      if (resolve(field.optionsFrom).options.length < 2) return false;
    }
    if (field.optionsFrom) {
      // A choice with nothing to choose from is an absence, not an empty
      // dropdown. This is how a manifest that allows no values for a control
      // makes that control disappear without anyone branching on the recipe.
      if (resolve(field.optionsFrom).options.length === 0) return false;
    }
    return true;
  }), [fields, values, resolve]);

  const invalidFields = useMemo(() => {
    const out = new Set();
    for (const field of visibleFields) {
      const value = effectiveValue(field);
      if (field.required && cleanText(String(value ?? "")) === "") out.add(field.key);
      if (field.format && String(value ?? "") !== "") {
        const format = FORMATS[field.format];
        if (format && !format.valid(format.normalize(value))) out.add(field.key);
      }
      if (field.minLength && String(value ?? "").length < field.minLength) out.add(field.key);
    }
    return out;
  }, [visibleFields, effectiveValue]);

  const submitEnabled = useMemo(() => {
    if (busy || pending || (receipt?.outcomeState === "uncertain" && !receipt.recoveryComplete)) return false;
    if (requireDirty && !dirty) return false;
    if (invalidFields.size > 0) return false;
    if (subjectState.required && subjectState.id == null) return false;
    const gate = surface?.submit?.enabledWhenAnyPresent || [];
    if (gate.length === 0) return true;
    return gate.some((key) => {
      const field = fields.find((candidate) => candidate.key === key);
      return field ? cleanText(String(effectiveValue(field) ?? "")) !== "" : false;
    });
  }, [busy, pending, receipt, requireDirty, dirty, invalidFields, subjectState, surface, fields, effectiveValue]);

  const bindingValue = useCallback((binding, { row }) => {
    if (!binding) return null;
    if (binding.value !== undefined) return binding.value;
    if (binding.seedFrom) {
      return resolveSeed(binding.seedFrom, { commandPayload, routeState, row, subject: subjectState.item });
    }
    const field = fields.find((candidate) => candidate.key === binding.field);
    if (!field) return null;
    let value = effectiveValue(field);
    if (field.format) value = applyFormat(field, value);
    if (field.type === "number") {
      let numeric = Number(value);
      if (!Number.isFinite(numeric)) numeric = field.min ?? 0;
      if (field.min != null) numeric = Math.max(field.min, numeric);
      if (field.max != null) numeric = Math.min(field.max, numeric);
      return numeric;
    }
    if (field.type === "toggle") return value === true;
    const text = typeof value === "string" ? value : String(value ?? "");
    const trimmed = field.type === "text" ? text.trim() : text;
    if (trimmed === "") {
      if (binding.fallbackField) {
        const fallback = fields.find((candidate) => candidate.key === binding.fallbackField);
        if (fallback) {
          const fallbackValue = applyFormat(fallback, effectiveValue(fallback));
          return typeof fallbackValue === "string" ? fallbackValue.trim() : fallbackValue;
        }
      }
      if (field.nullWhenEmpty) return null;
    }
    return trimmed;
  }, [fields, effectiveValue, commandPayload, routeState, subjectState.item]);

  const runSubmit = useCallback(async (submit, { row = null, confirm = null } = {}) => {
    if (!submit || busy || operation.current()) return;
    const submission = ++submissionVersion.current;
    setReceipt(null);

    // THE SCAR. `confirmDestructive` is async, and a Promise is always truthy —
    // `if (!confirmDestructive(...))` against it proceeds WITHOUT asking, which
    // is invisible to lint and to browser tests. The await is load-bearing and
    // `confirmationBoundary.contract.mjs` fails the build if it is dropped.
    if (confirm && !await confirmDestructive(confirm, {
      name: subjectState.label || command?.label || null,
      displayName: subjectState.label || null,
    })) {
      onResult?.(cancelled({
        reason: COMMAND_REASON.USER_DECLINED,
        message: "Nothing was changed.",
        commandId: command?.id ?? null,
        intent: command?.intent ?? null,
      }));
      return;
    }

    if (!mounted.current || submission !== submissionVersion.current) return;
    setBusy(true);
    if (row) setActingRowId(row.__id ?? null);
    setError("");
    setReceipt(null);
    setPartialNotice("");
    let submittedOperationId = null;
    try {
      if (submit.via === "intent") {
        const payload = {};
        for (const [key, binding] of Object.entries(submit.payload || {})) {
          payload[key] = bindingValue(binding, { row });
        }
        const outcome = await Promise.resolve(emitIntent({ type: submit.intent, from: "CommandPanelControlSurface", payload }));
        if (!mounted.current || submission !== submissionVersion.current) return;
        const result = { ...intentOutcome(outcome), commandId: command?.id ?? null, intent: command?.intent ?? null };
        setReceipt(result);
        onResult?.(result);
      } else {
        const body = {};
        for (const [key, binding] of Object.entries(submit.body || {})) {
          body[key] = bindingValue(binding, { row });
        }
        // Path parameters resolve from declared bindings, and an unresolved one
        // is refused rather than interpolated as an empty segment — which would
        // send the write to a DIFFERENT route than the declaration names.
        const params = { verseId, subjectId: subjectState.id, rowId: row?.__id ?? null };
        for (const [name, binding] of Object.entries(submit.pathParams || {})) {
          params[name] = bindingValue(binding, { row });
        }
        let unresolved = null;
        const url = submit.endpoint.replace(/\{([^}]+)\}/g, (_match, name) => {
          const value = params[name];
          if (value == null || value === "") { unresolved = name; return ""; }
          return encodeURIComponent(String(value));
        });
        if (unresolved) {
          const result = unavailable(
            COMMAND_REASON.TARGET_ABSENT,
            surface?.subject?.missing || "This control has nothing to act on yet.",
            { commandId: command?.id ?? null, intent: command?.intent ?? null },
          );
          setReceipt(result);
          onResult?.(result);
          return;
        }
        const method = submit.method.toLowerCase();
        const submitted = { operationId: globalThis.crypto.randomUUID(), phase: 'submitting', method, url, body,
          fields: Object.fromEntries(fields.map(field => [field.key, effectiveValue(field)])), previousValues: { ...savedValues.current } };
        submitted.subjectId = subjectState.id;
        const recoverable = onRecover && (!onRecover.supports || onRecover.supports(submitted));
        submittedOperationId = recoverable ? submitted.operationId : null;
        if (recoverable && !await operation.begin(submitted)) {
          setError('This change could not be saved on this device. No request was sent.');
          return;
        }
        if (!operation.live()) return;
        const response = method === "delete"
          ? await axios.delete(url)
          : await axios[method](url, body);
        const wireOutcome = commandOutcome({ response });
        if (recoverable && wireOutcome.outcomeState !== 'uncertain') await operation.settle(submitted.operationId);
        if (!mounted.current || submission !== submissionVersion.current) return;

        // THE THIRD OUTCOME. The primary write landed; the declaration says
        // which response value proves the SECONDARY effect landed with it.
        // Absent is not success — an older backend that says nothing about the
        // target is reported as unconfirmed, which is precisely the case the
        // sheet's repair was written for.
        if (submit.partial && !response?.data?.outcome && !response?.data?.pending) {
          const observed = readDeclaredPath(response?.data ?? {}, submit.partial.responsePath);
          const absent = observed == null;
          if (absent || observed !== submit.partial.expected) {
            const message = absent
              ? (submit.partial.absentMessage || submit.partial.message)
              : submit.partial.message;
            setPartialNotice(message);
            const partial = partiallyApplied({
              applied: ["primary"],
              notApplied: ["secondary"],
              reason: COMMAND_REASON.PARTIAL_WRITE,
              message,
              commandId: command?.id ?? null,
              intent: command?.intent ?? null,
            });
            setReceipt(partial);
            onResult?.(partial);
            await reload();
            return;
          }
        }

        const result = { ...commandOutcome({ response, message: successMessage?.(body, response?.data) || surface?.onSuccess?.message || "Saved." }),
          commandId: command?.id ?? null, intent: command?.intent ?? null };
        // `commandResult` intentionally strips arbitrary response bodies so a
        // token or private link cannot leak into shared result telemetry. The
        // form still needs its declared `onSuccess.show` values, so retain the
        // response only on this component-local receipt and report the
        // sanitized typed result upward.
        setReceipt({ ...result, data: response?.data ?? null });
        if (result.outcomeState === "confirmed") {
          savedValues.current = Object.fromEntries(fields.map(field => [field.key, effectiveValue(field)]));
          setTouched(new Set());
          dirtyCallback.current?.(false);
        }
        onResult?.(result);

        if (surface?.onSuccess?.refresh) await onRefresh?.(surface.onSuccess.refresh);
        if (result.outcomeState === "confirmed" && surface?.onSuccess?.completeSetupTask) {
          emitIntent({
            type: "COMPLETE_SETUP_TASK",
            from: "CommandPanelControlSurface",
            payload: { taskKey: surface.onSuccess.completeSetupTask },
          });
        }
        if (["confirmed", "pending_review"].includes(result.outcomeState) && surface?.onSuccess?.reset && mounted.current) {
          setValues(() => {
            const next = {};
            for (const field of fields) next[field.key] = defaultValueFor(field);
            return next;
          });
          setTouched(new Set());
        }
        await reload();
      }
    } catch (caught) {
      const outcome = commandOutcome({ error: caught });
      const outstanding = operation.current();
      if (outstanding?.operationId === submittedOperationId && operation.live()) {
        if (outcome.rateLimited) await operation.checkpoint({ ...outstanding, phase: 'rate_limited', retryAt: outcome.retryAt });
        else if (outcome.outcomeState === 'uncertain') await operation.checkpoint({ ...outstanding, phase: 'uncertain' });
        else await operation.settle(outstanding.operationId);
      }
      if (!mounted.current || submission !== submissionVersion.current) return;
      const result = { ...outcome, commandId: command?.id ?? null, intent: command?.intent ?? null };
      const refusal = caught?.response?.data;
      const declared = refusal?.code && submit.errorMessages?.[refusal.code];
      setError(refusal?.reason || result.outcomeState !== "refused_invalid"
        ? result.message : declared || refusal?.error || result.message);
      setReceipt(result);
      onResult?.(result);
      if (refusal?.reason === "role_removed") await reload();
    } finally {
      // CLEANUP SURVIVES A THROW. The hardening pass left a production write
      // behind because cleanup sat at the end of a happy path.
      if (mounted.current && submission === submissionVersion.current) {
        setBusy(false);
        setActingRowId(null);
      }
    }
    // `commandPayload` and `routeState` left this list when path parameters
    // became declared bindings: seeds are now resolved inside `bindingValue`,
    // which carries them itself.
  }, [
    busy, command, emitIntent, verseId, subjectState, bindingValue, surface,
    fields, onResult, onRefresh, onRecover, reload, successMessage, effectiveValue, operation,
  ]);

  const recover = async (retry = false) => {
    const submitted = operation.current();
    if (!submitted || recovering || submitted.phase === 'rate_limited') return;
    setRecovering(true);
    setRecoveryRetry(false);
    setReceipt(null);
    setError('');
    try {
      // Refresh declared sources, then use the operation's exact read contract.
      // Retry is explicit and uses the journal's unchanged body and identity.
      await reload();
      const status = onRecover ? await onRecover(structuredClone(submitted), { retry, live: operation.live })
        : { finished: true, message: 'The outcome is still unknown. Review the current value before making another change. Your submitted fields are kept.' };
      if (!operation.live() || operation.current()?.operationId !== submitted.operationId) return;
      if (status?.rateLimited) {
        await operation.checkpoint({ ...submitted, phase: 'rate_limited', retryAt: status.retryAt });
        if (mounted.current) setError(status.message);
      } else if ((status?.confirmed || status?.finished) && await operation.settle(submitted.operationId)) {
        if (!mounted.current) return;
        if (status.confirmed) savedValues.current = submitted.fields;
        setError('');
        const result = status.confirmed
          ? commandOutcome({ response: { status: 200, data: {} }, message: successMessage?.(submitted.body) || status.message || surface?.onSuccess?.message || 'The saved values match your change.' })
          : { outcomeState: status.outcomeState || 'uncertain', state: 'accepted', message: status.message };
        setReceipt({ ...result, recoveryComplete: true, data: null });
        onResult?.(result);
        await onRefresh?.(surface?.onSuccess?.refresh);
        await reload();
      } else if (mounted.current) {
        setRecoveryRetry(status?.canRetry === true);
        setError(status?.message || 'Not confirmed yet. Your submitted change is kept. Check its status again later.');
      }
    } catch { if (mounted.current) setError('Status couldn’t be loaded. Your submitted change is kept. Try checking again later.'); }
    finally { if (mounted.current) setRecovering(false); }
  };
  const definiteRefusal = ['refused_invalid', 'refused_permission', 'stale', 'unavailable'].includes(receipt?.outcomeState);
  const fieldRefusal = Boolean(error) && definiteRefusal && visibleFields.some(field => field.type !== 'toggle' && values[field.key] !== savedValues.current[field.key]);

  // ── Rows, for queue and read-list surfaces ───────────────────────────────
  const rowState = useMemo(() => {
    if (!surface?.rows) return null;
    const resolved = resolve(surface.rows.source);
    const rows = resolved.items.map((item) => ({
      __id: readDeclaredPath(item, surface.rows.idPath),
      __item: item,
    }));
    return { ...resolved, rows };
  }, [surface, resolve]);

  const disabledReason = command && command.enabled === false
    ? (command.disabledReason || "You cannot use this control.")
    : null;

  // A declaration is not runtime authority. Dynamic commands disappear when
  // their context is absent, and rendering their form anyway created an
  // actionable-looking editor with no target. Refuse that mismatch here.
  if (!command) {
    return (
      <div
        className="v-command-panel-control-surface"
        data-role="control-surface"
        data-command-id={surface?.commandId || ""}
        data-state="missing-command"
      >
        <div className="v-command-panel-insights-subhead">{controlSurfaceTitle(surface, null)}</div>
        <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable">
          This control is not available in the current context.
        </div>
      </div>
    );
  }

  if (disabledReason) {
    return (
      <div className="v-command-panel-control-surface" data-role="control-surface" data-command-id={command?.id || ""} data-state="disabled">
        <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable">
          {disabledReason}
        </div>
      </div>
    );
  }

  return (
    <div
      className="v-command-panel-control-surface"
      data-role="control-surface"
      data-command-id={command?.id || ""}
      data-surface-kind={surface?.kind || "form"}
    >
      {partialNotice ? (
        <div
          className="v-command-panel-insights-note is-unavailable"
          data-role="control-surface-partial"
          role="alert"
          aria-live="assertive"
          data-value-state="unavailable"
        >
          {partialNotice}
        </div>
      ) : null}
      {showHeading && <div className="v-command-panel-insights-subhead">{controlSurfaceTitle(surface, command)}</div>}
      {surface?.description ? (
        <div className="v-command-panel-insights-note">{surface.description}</div>
      ) : null}

      {surface?.subject?.selectable ? (
        <label className="v-command-panel-resource-field" data-role="control-surface-subject-picker">
          <span>{surface.subject.selectLabel || "Choose target"}</span>
          <select
            value={subjectState.id == null ? "" : String(subjectState.id)}
            disabled={busy || recovering || Boolean(pending) || subjectState.sourceStatus === "loading"}
            data-role="control-surface-subject-select"
            data-source={surface.subject.source}
            onChange={(event) => setSelectedSubjectId(event.target.value)}
          >
            <option value="">{surface.subject.placeholder || "Choose one"}</option>
            {(subjectState.options || []).map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      ) : null}

      {subjectState.required && subjectState.id == null ? (
        <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable" data-role="control-surface-subject-missing">
          {subjectState.sourceStatus === "error" || subjectState.sourceStatus === "unavailable"
            ? (subjectState.sourceReason || "The available targets could not be loaded.")
            : (surface?.subject?.missing || subjectState.sourceReason || "This control has nothing to act on yet.")}
        </div>
      ) : (
        <>
          {subjectState.required && surface?.subject?.summary ? (
            <div className="v-command-panel-insights-note" data-role="control-surface-subject">
              {surface.subject.summary.replace("{label}", subjectState.label || "")}
            </div>
          ) : null}

          {visibleFields.map((field) => (
            <ControlField
              key={field.key}
              field={field}
              value={effectiveValue(field)}
              options={field.optionsFrom ? resolve(field.optionsFrom).options : (field.options || [])}
              disabled={busy}
              invalid={invalidFields.has(field.key)}
              unsaved={Boolean(error) && definiteRefusal && values[field.key] !== savedValues.current[field.key]}
              refusalMessage={error.replace(/^Not saved\.\s*/i, '')}
              savedValue={savedValues.current[field.key]}
              onChange={(next) => {
                setReceipt(null);
                setError("");
                setTouched((current) => {
                  if (current.has(field.key)) return current;
                  const updated = new Set(current);
                  updated.add(field.key);
                  return updated;
                });
                setValues((current) => ({ ...current, [field.key]: next }));
              }}
            />
          ))}

          {rowState ? (
            <div className="v-command-panel-control-rows" data-role="control-surface-rows" data-status={rowState.status}>
              {rowState.status === "loading" ? (
                <div className="v-command-panel-insights-note">Loading…</div>
              ) : rowState.status === "error" ? (
                <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable">
                  {rowState.error}
                  <button type="button" className="v-command-panel-insights-retry" onClick={() => { void reload(); }}>Retry</button>
                </div>
              ) : rowState.status === "unavailable" ? (
                <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable">
                  {rowState.reason || "This list is not available in this environment yet."}
                </div>
              ) : rowState.rows.length === 0 ? (
                <div className="v-command-panel-insights-note" data-role="control-surface-rows-empty">
                  {surface.rows.emptyMessage || "Nothing here yet."}
                </div>
              ) : rowState.rows.map((row) => (
                <div
                  key={String(row.__id)}
                  className="v-command-panel-control-row"
                  data-role="control-surface-row"
                  data-row-id={String(row.__id)}
                >
                  <div className="v-command-panel-control-row-body">
                    <strong>
                      {(rowState.source?.labelPath
                        ? String(readDeclaredPath(row.__item, rowState.source.labelPath) ?? "")
                        : String(row.__id))}
                    </strong>
                    {(surface.rows.summaryPaths || []).map((entry) => {
                      const value = readDeclaredPath(row.__item, entry.path);
                      if (value == null || value === "") return null;
                      return (
                        <span key={entry.path} className="v-command-panel-control-row-fact" data-path={entry.path}>
                          {entry.label ? `${entry.label}: ` : ""}{String(value)}
                        </span>
                      );
                    })}
                  </div>
                  <div className="v-command-panel-control-row-actions">
                    {(surface.rowActions || [])
                      .filter((action) => !action.visibleWhen
                        || readDeclaredPath(row.__item, action.visibleWhen.rowPath) === action.visibleWhen.equals)
                      .map((action) => (
                        <button
                          key={action.key}
                          type="button"
                          className={`v-command-panel-control-row-action tone-${action.tone}`}
                          data-action={action.key}
                          disabled={busy || Boolean(pending) || actingRowId === row.__id}
                          onClick={() => { void runSubmit(action.submit, { row, confirm: action.confirm }); }}
                        >
                          {action.label}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {(surface?.submit || (surface?.actions || []).length > 0) ? (
            <div className="v-command-panel-control-surface-foot">
              {/* Secondary actions come FIRST and are visually separated,
                  because the destructive one among them is what the edit
                  sheets put beside Save. Their confirmation runs through the
                  same awaited boundary the primary submit uses. */}
              {(surface.actions || []).map((action) => (
                <button
                  key={action.key}
                  type="button"
                  className={`v-command-panel-control-row-action tone-${action.tone}`}
                  data-role="control-surface-action"
                  data-action={action.key}
                  disabled={busy || Boolean(pending) || (subjectState.required && subjectState.id == null)}
                  onClick={() => { void runSubmit(action.submit, { confirm: action.confirm }); }}
                >
                  {action.label}
                </button>
              ))}
              {surface.submit ? (
                <button
                  type="button"
                  className="v-command-panel-control-submit"
                  data-role="control-surface-submit"
                  data-tone="write"
                  disabled={!submitEnabled}
                  onClick={() => { void runSubmit(surface.submit, { confirm: surface.confirm }); }}
                >
                  {busy ? (surface.busyLabel || "Working…") : (surface.submitLabel || command?.label || "Apply")}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      {pending && pending.phase !== 'rate_limited' && <div className="v-command-panel-insights-note" role="status" aria-live="polite" data-role="control-surface-pending">
        Not confirmed yet. Your submitted change is kept separately from these fields. {canCheckPending ? 'Check its status before saving again.' : 'Review the current value before making another change.'}
        <div className="v-command-panel-control-surface-foot"><button type="button" className="v-command-panel-control-submit" disabled={busy || recovering} onClick={() => { void recover(); }}>{recovering ? 'Checking status…' : canCheckPending ? 'Check status' : 'Review fields'}</button>
          {recoveryRetry && <button type="button" disabled={busy || recovering} onClick={() => { void recover(true); }}>Retry same change</button>}
        </div>
      </div>}
      {pending?.phase === 'rate_limited' && !receipt?.rateLimited && <div role="status" data-role="control-surface-rate-limit">Not saved. Try again later.</div>}
      {error && !(pending && receipt?.outcomeState === 'uncertain') && (!fieldRefusal || (receipt?.outcomeState === 'unavailable' && !receipt.rateLimited && receipt.reason !== 'holder_clear_requires_upgrade')) ? (
        <div className="v-command-panel-insights-note is-unavailable" role="alert" data-value-state="unavailable" data-role="control-surface-error">
          {!fieldRefusal && error}
          {receipt?.outcomeState === "unavailable" && !receipt.rateLimited && receipt.reason !== "holder_clear_requires_upgrade" && <button type="button" className="v-command-panel-control-submit" disabled={busy || Boolean(pending)} onClick={() => { void runSubmit(surface.submit, { confirm: surface.confirm }); }}>Try again</button>}
        </div>
      ) : null}

      {receipt && !error && receipt.outcomeState !== "navigated" ? (
        <div className="v-command-panel-insights-note" role="status" aria-live="polite" data-role="control-surface-receipt" data-result-state={receipt.state}>
          {receipt.message}
          {(surface?.onSuccess?.show || []).map((entry) => {
            const value = readDeclaredPath(receipt.data || {}, entry.path);
            if (value == null) return null;
            return (
              <span key={entry.path} className="v-command-panel-control-shown" data-role="control-surface-shown" data-path={entry.path}>
                {entry.label ? <span>{entry.label}</span> : null}
                {entry.as === "copyable" ? (
                  <>
                    <input readOnly value={String(value)} data-role="control-surface-shown-value" onFocus={(event) => event.target.select()} />
                    <button
                      type="button"
                      className="v-command-panel-control-row-action tone-secondary"
                      data-role="control-surface-copy"
                      onClick={() => { void navigator.clipboard?.writeText(String(value)); }}
                    >
                      Copy
                    </button>
                  </>
                ) : (
                  <span data-role="control-surface-shown-value">{String(value)}</span>
                )}
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export default CommandPanelControlSurface;
