// PostgREST keyset pagination over a composite key (PS-SAFE-API-012, iMac #1405).
// ============================================================================
// An offset read of a changing result set skips a row whenever an earlier row
// leaves the set between two pages; no probe or count detects that reliably.
// A keyset read asks for the rows strictly after the last tuple it saw, in the
// same order, so rows that leave the set behind the cursor never move another
// row past a page boundary. The key must be unique and its columns must not
// change while the row stays in the set.
//
// keysetAfter(["a", "b"], row) is the PostgREST logic tree for
//   (a > row.a) OR (a = row.a AND b > row.b)
// with every value double-quoted (PostgREST's quoting for reserved characters;
// `"` and `\` are backslash-escaped), as heldMediaService.js already sends.
const IDENT = /^[a-z_][a-z0-9_]*$/;

export function quotePostgrestValue(value) {
  // PostgREST answers timestamps as ISO text; a Date (a direct pg client) is written the same way.
  const text = value instanceof Date ? value.toISOString() : String(value);
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function keysetAfter(columns, row) {
  if (!Array.isArray(columns) || !columns.length || !columns.every((c) => IDENT.test(c))) throw new Error("keysetAfter: invalid columns");
  if (!row || columns.some((c) => row[c] == null)) throw new Error("keysetAfter: the cursor row needs every key column");
  const terms = columns.map((column, i) => {
    const equal = columns.slice(0, i).map((c) => `${c}.eq.${quotePostgrestValue(row[c])}`);
    const after = `${column}.gt.${quotePostgrestValue(row[column])}`;
    return equal.length ? `and(${[...equal, after].join(",")})` : after;
  });
  return terms.join(",");
}

/**
 * Every row of `build()` in ascending `columns` order, keyset-paged, advancing
 * by the rows each answer carried (a server row cap below `page` never ends a
 * read early). `read(query)` returns the rows or throws. At `max` rows a
 * one-row probe decides `limited`. Returns { rows, limited }.
 */
export async function readAllAfter(build, columns, { page, max, read }) {
  const out = [];
  let last = null;
  const next = (size) => {
    let q = build();
    if (last) q = q.or(keysetAfter(columns, last));
    for (const c of columns) q = q.order(c, { ascending: true });
    return q.range(0, size - 1);
  };
  for (;;) {
    if (out.length >= max) return { rows: out, limited: (await read(next(1))).length > 0 };
    const got = await read(next(Math.min(page, max - out.length)));
    if (!got.length) return { rows: out, limited: false };
    out.push(...got);
    last = got[got.length - 1];
  }
}
