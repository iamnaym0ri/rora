// PROTECTED FIELDS — the codec for private identifiers and birthdays.
//
// One place decides how an email address and a birthday are stored: which
// purpose, which context, which blind index, and what stays readable. The
// models call these; nothing else touches the envelope format.
//
//   email     data purpose `email`,    context `rora:<id>:email`   (or `<table>:<id>:email`)
//             index purpose `email`   — one keyed token per normalised address
//   birthday  data purpose `birthday`, context `rora:<id>:birth_date`
//             derived, readable: `age_band` (a coarse bucket) and `is_minor`
//
// ROLLOUT MODE — `RORA_PROTECTED_FIELDS`:
//   off       (default until keys and the migration are live) read/write plaintext only
//   dual      write plaintext AND sealed + index; read plaintext   ← transitional
//   sealed    write sealed + index, plaintext column left NULL; read sealed, fall back to plaintext for unconverted rows
// A mode is never inferred from the data. Failing to decrypt a sealed value is
// an error, not a fallback to another row's plaintext.

import { blindIndex, blindIndexCandidates, decryptField, encryptField, isEnvelope, NORMALIZE } from "../../shared/protectedData.js";

export const PROTECTED_FIELDS_MODES = Object.freeze(["off", "dual", "sealed"]);

export function protectedFieldsMode(env = process.env) {
  const raw = String(env.RORA_PROTECTED_FIELDS || "off").trim().toLowerCase();
  if (!PROTECTED_FIELDS_MODES.includes(raw)) {
    throw Object.assign(new Error(`RORA_PROTECTED_FIELDS must be one of ${PROTECTED_FIELDS_MODES.join("|")}`), { code: "protected_fields_mode_invalid" });
  }
  return raw;
}

export const normalizeEmail = NORMALIZE.email;

/** The lookup token for an address; null for an empty one. */
export function emailIndex(email, env = process.env) {
  return blindIndex({ purpose: "email", value: email, env });
}

/** Every token a lookup must try while an index key rotation is in progress. */
export function emailIndexCandidates(email, env = process.env) {
  return blindIndexCandidates({ purpose: "email", value: email, env });
}

/**
 * Quotes a value for use inside a PostgREST `or=(...)` filter.
 *
 * PostgREST reads `,` `.` `(` `)` as syntax there, so an unquoted value
 * carrying one rewrites the filter tree instead of being compared against. A
 * double-quoted value is taken literally, with `\` escaping the quote. Index
 * tokens need it for their dots; an address or an operator-typed pattern needs
 * it because it is user input.
 *
 * Lives here rather than beside one caller because every protected-field lookup
 * that falls back to a readable column builds the same kind of filter.
 */
export function quoteFilterValue(value) {
  return `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function sealEmail({ table = "rora", id, email, env = process.env }) {
  const value = normalizeEmail(email);
  if (!value) return null;
  return encryptField({ purpose: "email", context: `${table}:${id}:email`, plaintext: value, env });
}

export function openEmail({ table = "rora", id, sealed, env = process.env }) {
  if (sealed === null || sealed === undefined || sealed === "") return null;
  return decryptField({ purpose: "email", context: `${table}:${id}:email`, ciphertext: sealed, env });
}

export function sealBirthday({ id, birthDate, env = process.env }) {
  const value = String(birthDate || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return encryptField({ purpose: "birthday", context: `rora:${id}:birth_date`, plaintext: value, env });
}

export function openBirthday({ id, sealed, env = process.env }) {
  if (sealed === null || sealed === undefined || sealed === "") return null;
  return decryptField({ purpose: "birthday", context: `rora:${id}:birth_date`, ciphertext: sealed, env });
}

/**
 * The readable derivatives of a birthday. Coarse on purpose: a band and a
 * minor flag let age enforcement and defaults work without the date, and
 * neither reveals when somebody turns eighteen. `asOf` is the evaluation
 * instant; the band is recomputed by an authorized recheck, never stored as
 * a transition date.
 */
export function ageDerivatives(birthDate, asOf = new Date()) {
  const value = String(birthDate || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ageBand: null, isMinor: null };
  const [y, m, d] = value.split("-").map(Number);
  // A real calendar date only: Date.UTC silently rolls "2010-13-40" forward,
  // so the round trip has to reproduce the input.
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return { ageBand: null, isMinor: null };
  const now = asOf instanceof Date ? asOf : new Date(asOf);
  let age = now.getUTCFullYear() - y;
  const hadBirthday = now.getUTCMonth() + 1 > m || (now.getUTCMonth() + 1 === m && now.getUTCDate() >= d);
  if (!hadBirthday) age -= 1;
  if (age < 0 || age > 130) return { ageBand: null, isMinor: null };
  const ageBand = age < 16 ? "under_16" : age < 18 ? "16_17" : age < 25 ? "18_24" : age < 35 ? "25_34" : age < 45 ? "35_44" : age < 55 ? "45_54" : "55_plus";
  return { ageBand, isMinor: age < 18 };
}

/** Resolve an address from a row that may carry plaintext, a sealed copy, or both, according to mode. */
export function resolveEmail({ table = "rora", row, mode = protectedFieldsMode(), env = process.env }) {
  if (!row) return null;
  if (mode === "sealed" && row.email_enc) return openEmail({ table, id: row.id, sealed: row.email_enc, env });
  if (typeof row.email === "string" && row.email) return row.email;
  if (row.email_enc && isEnvelope(row.email_enc)) return openEmail({ table, id: row.id, sealed: row.email_enc, env });
  return null;
}

/** The columns to write for an address in the current mode. */
export function emailColumns({ table = "rora", id, email, mode = protectedFieldsMode(), env = process.env }) {
  const value = normalizeEmail(email);
  if (mode === "off") return { email: value };
  const sealed = { email_enc: sealEmail({ table, id, email: value, env }), email_bidx: emailIndex(value, env) };
  return mode === "dual" ? { email: value, ...sealed } : { email: null, ...sealed };
}

/** The columns to write for a birthday in the current mode. */
export function birthdayColumns({ id, birthDate, mode = protectedFieldsMode(), env = process.env }) {
  const { ageBand, isMinor } = ageDerivatives(birthDate);
  if (mode === "off") return { birth_date: birthDate };
  const sealed = { birth_date_enc: sealBirthday({ id, birthDate, env }), age_band: ageBand, is_minor: isMinor };
  return mode === "dual" ? { birth_date: birthDate, ...sealed } : { birth_date: null, ...sealed };
}
