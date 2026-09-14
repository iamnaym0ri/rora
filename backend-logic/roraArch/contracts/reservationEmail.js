// USERNAME RESERVATIONS — the sealed copy of the reserved-for address.
//
// A reservation is written in one statement, before its id exists, so unlike
// the account row (context `rora:<id>:email`) the address cannot be bound to
// the row it lands in. It is bound to the table instead: every reservation
// seals under `username_reservations:reservation:email`. The blind index is a
// keyed equality token and has no substrings to match, so the admin search
// keeps its part-address matching in two ways: in `dual` the database still
// matches the readable column (beside the index), and in `sealed` a fragment
// is matched in process over a bounded set of opened rows, while a complete
// address reaches every row through the index.
//
// adminOpsService and the operator scripts all go through here so they agree
// on the context, on when the address is opened (only at send time, or to
// show it to an operator), and on what leaves the process: nothing handed to
// the admin client carries `*_enc` / `*_bidx`.
//
// Mode `off` is byte-identical to the code that existed before the copies:
// the raw plaintext is written, and the plaintext column is filtered exactly
// as each call site filtered it.

import {
  emailIndex,
  emailIndexCandidates,
  normalizeEmail,
  openEmail,
  protectedFieldsMode,
  sealEmail,
} from "./protectedFields.js";

const TABLE = "username_reservations";
// The row id is unknown at insert time (single-statement insert, no rebind
// step), so every reservation shares this one context id.
const CONTEXT_ID = "reservation";

/** The three address columns, for explicit select lists. */
export const RESERVATION_EMAIL_SELECT = "reserved_for_email, reserved_for_email_enc, reserved_for_email_bidx";

/** The columns to write for a reserved-for address in the current mode. */
export function reservationEmailColumns(email, { mode = protectedFieldsMode() } = {}) {
  if (mode === "off") return { reserved_for_email: email };
  // Both helpers normalise and return null for an empty address.
  const sealed = {
    reserved_for_email_enc: sealEmail({ table: TABLE, id: CONTEXT_ID, email }),
    reserved_for_email_bidx: emailIndex(email),
  };
  return mode === "dual" ? { reserved_for_email: email, ...sealed } : { reserved_for_email: null, ...sealed };
}

/**
 * The address on a row that may carry plaintext, a sealed copy, or both.
 * Plaintext wins when present (a dual-written row holds the same address in
 * both); a sealed copy that fails to open is an error, never a null.
 */
export function openReservationEmail(row) {
  if (!row) return null;
  if (row.reserved_for_email) return row.reserved_for_email;
  if (!row.reserved_for_email_enc) return null;
  return openEmail({ table: TABLE, id: CONTEXT_ID, sealed: row.reserved_for_email_enc });
}

/**
 * How many reservations a sealed-mode address search opens: the first this
 * many, in the requested order, that pass the other filters. Opening 2,000
 * short envelopes takes milliseconds and covers every reservation Rora holds
 * (one today). Beyond it a complete address still finds its rows through the
 * keyed index, and the response says the part-address match was partial.
 */
export const RESERVATION_ADDRESS_SCAN_LIMIT = 2000;

/** Public rows (addresses already opened) whose address contains the fragment, ignoring case. */
export function matchReservationAddressFragment(rows, fragment) {
  const needle = normalizeEmail(fragment);
  if (!needle) return [...(rows || [])];
  return (rows || []).filter((row) => normalizeEmail(row?.reserved_for_email || "").includes(needle));
}

/** A complete address, which the keyed index can find anywhere; a fragment cannot be. */
export function isCompleteAddress(value) {
  const normalized = normalizeEmail(value);
  return Boolean(normalized) && normalized.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

/** The row as the admin client may see it: the address resolved, the sealed copies gone. */
export function publicReservationRow(row) {
  if (!row || typeof row !== "object") return row;
  const { reserved_for_email_enc: _enc, reserved_for_email_bidx: _bidx, ...rest } = row;
  return { ...rest, reserved_for_email: openReservationEmail(row) };
}

/**
 * Narrow a `username_reservations` query to an address.
 *
 *   off     the plaintext column with the caller's `ilike` pattern — unchanged
 *   sealed  the blind index only (every configured key); plaintext is never read
 *   dual    the blind index OR the caller's pattern, so rows written before
 *           the conversion still surface
 *
 * `pattern` is what the call site passed to `.ilike()` before the copies
 * existed: a `%…%` substring for the admin search, the bare address for an
 * exact operator lookup.
 */
export function filterReservationsByEmail(query, email, { pattern, mode = protectedFieldsMode() }) {
  if (mode === "off") return query.ilike("reserved_for_email", pattern);
  const tokens = emailIndexCandidates(normalizeEmail(email));
  if (mode === "sealed") return query.in("reserved_for_email_bidx", tokens);
  return query.or([
    `reserved_for_email_bidx.in.(${tokens.map(quoteFilterValue).join(",")})`,
    `reserved_for_email.ilike.${quoteFilterValue(pattern)}`,
  ].join(","));
}

// PostgREST reads `,` `.` `(` `)` as syntax inside an `or=(...)` filter. A
// double-quoted value is taken literally, with `\` escaping the quote — the
// index tokens carry dots, and an operator-typed pattern can carry anything.
function quoteFilterValue(value) {
  return `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

// ─── Reservation requests (the import staging table) ─────────────────
// The same rules for `username_reservation_requests.kickstarter_email`: rows
// are upserted in batches before any id exists, so every request seals under
// `username_reservation_requests:request:email`.

const REQUEST_TABLE = "username_reservation_requests";
const REQUEST_CONTEXT_ID = "request";

/** The columns to write for a request's backer address in the current mode. */
export function reservationRequestEmailColumns(email, { mode = protectedFieldsMode() } = {}) {
  if (mode === "off") return { kickstarter_email: email };
  const sealed = {
    kickstarter_email_enc: sealEmail({ table: REQUEST_TABLE, id: REQUEST_CONTEXT_ID, email }),
    kickstarter_email_bidx: emailIndex(email),
  };
  return mode === "dual" ? { kickstarter_email: email, ...sealed } : { kickstarter_email: null, ...sealed };
}

/** The backer address on a request row, whichever representation it carries. */
export function openReservationRequestEmail(row) {
  if (!row) return null;
  if (row.kickstarter_email) return row.kickstarter_email;
  if (!row.kickstarter_email_enc) return null;
  return openEmail({ table: REQUEST_TABLE, id: REQUEST_CONTEXT_ID, sealed: row.kickstarter_email_enc });
}

/**
 * Whether an address sort can be honoured. A sealed address has no order the
 * database can see, so once plaintext is gone an address sort falls back to
 * id order — reported by the caller, never silently mislabelled.
 */
export function addressSortAvailable({ mode = protectedFieldsMode() } = {}) {
  return mode !== "sealed";
}
