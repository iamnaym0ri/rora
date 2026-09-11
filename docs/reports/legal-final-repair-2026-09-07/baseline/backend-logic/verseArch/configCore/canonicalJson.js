// =====================================================================
// Variant Layer — Config Core — Canonical JSON + config_hash (Phase 2)
// =====================================================================
//
// ONE shared deterministic canonical-JSON strategy for Config Core
// (blueprint §7; DECISIONS D-018). This module is the single Node source of
// truth for:
//
//   - canonicalize(value)  -> deterministic canonical JSON *string*
//   - configHash(value)    -> sha256 hex over that canonical string
//
// D-018 distinction (enforced by convention, never in code):
//   config_hash    = sha256(canonicalize(verse_configs.config))   [Phase 2 owns]
//   effective_hash = sha256(canonicalize(resolver output))        [Phase 3 owns]
// This module NEVER computes an effective_hash and must not be used to
// backfill effective_hash with config_hash.
//
// Cross-runtime guarantee (D-018 rule 8): the SQL function
//   variant_config_canonical_json(jsonb)  (see 2026-07-12_variant_layer_config_core.sql)
// reproduces canonicalize() byte-for-byte, and
//   variant_config_hash(jsonb)  = configHash().
// The Phase 2 proof harness feeds identical fixtures to both runtimes and
// asserts equality (nested objects, arrays, Unicode, nulls, reordered keys).
//
// Determinism rules (must match the SQL serializer exactly):
//   - Objects: keys sorted ascending by their raw UTF-8 byte sequence
//     (matches Postgres `ORDER BY key COLLATE "C"`). Rendered `"k":v` with no
//     insignificant whitespace, joined by `,`, wrapped in `{}`.
//   - Arrays: element order preserved, joined by `,`, wrapped in `[]`.
//   - Strings: JCS-style escaping — escape `"` `\` and the C0 control range;
//     shorthand for \b \t \n \f \r; other controls as lowercase \u00xx;
//     every other code point (incl. all non-ASCII) emitted raw as UTF-8.
//   - Numbers: SAFE INTEGERS ONLY (rendered as plain decimal). Non-integer,
//     non-finite, and out-of-safe-range numbers are REJECTED before
//     persistence (blueprint §7: "unsupported values rejected"). Restricting
//     to integers is what makes Node/Postgres numeric text provably identical.
//   - booleans -> true/false ; null -> null.
//   - Unsupported (undefined, bigint, function, symbol, Date, Map, Set, NaN,
//     Infinity, non-plain objects, cyclic refs) -> throw CanonicalJsonError.
//
// This module has ZERO dependencies on Config Core storage/auth and can be
// unit-tested in isolation.

import { createHash } from "node:crypto";

export class CanonicalJsonError extends Error {
  constructor(message, path) {
    super(path ? `${message} (at ${path || "$"})` : message);
    this.name = "CanonicalJsonError";
    this.code = "canonical_json_unsupported_value";
    this.path = path || "$";
  }
}

const CONTROL_SHORTHAND = {
  0x08: "\\b",
  0x09: "\\t",
  0x0a: "\\n",
  0x0c: "\\f",
  0x0d: "\\r",
};

// Escape one string exactly as the SQL serializer does.
function escapeString(str) {
  let out = '"';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    const code = str.charCodeAt(i);
    if (ch === '"') {
      out += '\\"';
    } else if (ch === "\\") {
      out += "\\\\";
    } else if (code <= 0x1f) {
      if (CONTROL_SHORTHAND[code]) {
        out += CONTROL_SHORTHAND[code];
      } else {
        out += "\\u" + code.toString(16).padStart(4, "0");
      }
    } else {
      out += ch;
    }
  }
  return out + '"';
}

// UTF-8 byte-order comparator for object keys (matches Postgres COLLATE "C").
function byUtf8Bytes(a, b) {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return Buffer.compare(ba, bb);
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function canonicalizeInner(value, path, seen) {
  if (value === null) return "null";

  const t = typeof value;

  if (t === "boolean") return value ? "true" : "false";

  if (t === "string") return escapeString(value);

  if (t === "number") {
    if (!Number.isFinite(value)) {
      throw new CanonicalJsonError("non-finite number is not a supported config value", path);
    }
    if (!Number.isInteger(value)) {
      throw new CanonicalJsonError(
        "non-integer number is not a supported config value (integers only)",
        path
      );
    }
    if (!Number.isSafeInteger(value)) {
      throw new CanonicalJsonError("integer outside the safe range is not supported", path);
    }
    // Number.isInteger already excludes -0 fraction; normalise -0 to 0.
    return Object.is(value, -0) ? "0" : String(value);
  }

  if (t === "bigint") {
    throw new CanonicalJsonError("bigint is not a supported config value", path);
  }
  if (t === "undefined" || t === "function" || t === "symbol") {
    throw new CanonicalJsonError(`${t} is not a supported config value`, path);
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) throw new CanonicalJsonError("cyclic reference", path);
    seen.add(value);
    const parts = value.map((el, i) => canonicalizeInner(el, `${path}/${i}`, seen));
    seen.delete(value);
    return "[" + parts.join(",") + "]";
  }

  if (isPlainObject(value)) {
    if (seen.has(value)) throw new CanonicalJsonError("cyclic reference", path);
    seen.add(value);
    const keys = Object.keys(value).sort(byUtf8Bytes);
    const parts = [];
    for (const key of keys) {
      const v = value[key];
      // JSON.stringify drops undefined object members; canonical config forbids
      // them outright so nothing is silently lost from the hashed intent.
      if (v === undefined) {
        throw new CanonicalJsonError("undefined object member is not supported", `${path}/${key}`);
      }
      parts.push(escapeString(key) + ":" + canonicalizeInner(v, `${path}/${key}`, seen));
    }
    seen.delete(value);
    return "{" + parts.join(",") + "}";
  }

  throw new CanonicalJsonError(`unsupported value of type ${Object.prototype.toString.call(value)}`, path);
}

/**
 * Deterministic canonical JSON string for a supported config value.
 * @param {*} value
 * @returns {string}
 * @throws {CanonicalJsonError} on any unsupported value.
 */
export function canonicalize(value) {
  return canonicalizeInner(value, "", new Set());
}

/**
 * sha256 hex over the canonical JSON string. This is the config_hash (D-018);
 * it is NEVER an effective_hash.
 * @param {*} value
 * @returns {string} 64-char lowercase hex
 */
export function configHash(value) {
  const canonical = canonicalize(value);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

/**
 * Convenience guard: returns { ok, error } without throwing, for validators
 * that want to collect a reason rather than unwind.
 */
export function tryCanonicalize(value) {
  try {
    return { ok: true, canonical: canonicalize(value) };
  } catch (err) {
    if (err instanceof CanonicalJsonError) {
      return { ok: false, error: err.message, path: err.path };
    }
    throw err;
  }
}
