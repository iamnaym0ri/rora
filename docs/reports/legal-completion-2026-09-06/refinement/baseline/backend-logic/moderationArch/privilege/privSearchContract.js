// SEARCH INTENT — what a typed string is asking for.
//
// R5. The user lookup treated ANY all-digit query as an account id:
// `/^\d+$/.test(q)` selected `.eq("id", parseInt(q))` and returned at most one
// row. A username of `1234` was therefore unreachable through the search box —
// not "hard to find", but impossible — and an operator who typed it was shown
// an unrelated account, or nothing, with no indication that a second reading of
// their query existed.
//
// The fix is to make intent EXPLICIT where the operator wants it and AMBIGUOUS
// where it genuinely is:
//
//   user:1234   asks for the account whose id is 1234.
//   @1234       asks for the handle "1234", literally.
//   1234        is ambiguous, and both readings are searched and labelled.
//
// The prefixes are parsed here so the route, the palette and any future caller
// agree on what they mean; a prefix must never be inferred from context.

/** How a result was matched, so the UI can say so rather than implying more. */
export const MATCH_MODE = Object.freeze({
  EXACT_ID: "exact_id",
  HANDLE_CONTAINS: "handle_contains",
  EMAIL_CONTAINS: "email_contains",
});

const ID_PREFIX = /^user:(.+)$/i;
const HANDLE_PREFIX = /^@(.+)$/;

/**
 * @returns {{
 *   raw: string,
 *   intent: "id" | "handle" | "email" | "ambiguous" | "empty",
 *   id: number|null,
 *   handle: string|null,
 *   email: string|null,
 *   explicit: boolean,
 * }}
 */
export function parseUserQuery(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return { raw: "", intent: "empty", id: null, handle: null, email: null, explicit: false };

  const idMatch = raw.match(ID_PREFIX);
  if (idMatch) {
    const candidate = idMatch[1].trim();
    // An explicit `user:` that is not a number is an error of intent, not a
    // handle search: silently falling back would answer a question nobody
    // asked and could show the wrong account.
    const id = /^\d+$/.test(candidate) ? Number.parseInt(candidate, 10) : null;
    return { raw, intent: "id", id, handle: null, email: null, explicit: true };
  }

  const handleMatch = raw.match(HANDLE_PREFIX);
  if (handleMatch) {
    const handle = handleMatch[1].trim();
    // `@` also introduces an email; a value containing a second `@` or a dot
    // after one is an address, not a handle.
    if (handle.includes("@")) {
      return { raw, intent: "email", id: null, handle: null, email: handle.toLowerCase(), explicit: true };
    }
    return { raw, intent: "handle", id: null, handle, email: null, explicit: true };
  }

  if (raw.includes("@")) {
    return { raw, intent: "email", id: null, handle: null, email: raw.toLowerCase(), explicit: false };
  }

  if (/^\d+$/.test(raw)) {
    // BOTH readings are real. The route searches both and labels each result
    // with how it matched.
    return { raw, intent: "ambiguous", id: Number.parseInt(raw, 10), handle: raw, email: null, explicit: false };
  }

  return { raw, intent: "handle", id: null, handle: raw, email: null, explicit: false };
}

/**
 * Escape the PostgREST `ilike` wildcards so a query containing `%` or `_`
 * matches those characters rather than becoming a pattern.
 *
 * `%` in a username search is otherwise "match everything", which is both a
 * wrong answer and an unbounded scan.
 */
export function escapeLikePattern(value) {
  return String(value ?? "").replace(/([\\%_])/g, "\\$1");
}

/** A dotted system or operation id, or a human label. Both are searchable. */
export function matchesRegistryTerm(term, { id, label, aliases = [] }) {
  const needle = String(term || "").trim().toLowerCase();
  if (!needle) return false;
  const haystack = [id, label, ...aliases]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase());
  // A dotted id is matched on any segment too, so "fulfillment" finds
  // `platform.fulfillment.reopen_blast` without the operator knowing the prefix.
  const segments = String(id || "").toLowerCase().split(/[.\-_/]/).filter(Boolean);
  return haystack.some((value) => value.includes(needle))
    || segments.some((segment) => segment.startsWith(needle));
}
