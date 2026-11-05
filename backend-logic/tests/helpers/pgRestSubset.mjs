// VERSE-B6S2: the subset of the PostgREST builder the Resource Core service and
// model call, executed as SQL on one pg.Client (a disposable Postgres). Proof
// code only: it lets the REAL service run against a real catalog and real rows,
// and records every statement, so a proof can show that a refused call issued
// no write at all. It is not PostgREST: each filter is translated to the SQL
// PostgREST documents for it (eq → =, in → = ANY, is.null → IS NULL,
// not.cs → NOT (col @> value), contains → @>, not.in → NOT (col = ANY),
// not.is.null → IS NOT NULL, gte/gt/lte/lt, range → LIMIT/OFFSET). Anything else throws, so a
// proof never passes on a filter this file silently ignored.
//
// Also, as PostgREST does: a many-to-one embed `alias:table(cols)` resolved
// through the single-column foreign key (an object or null), and an rpc answer
// shaped by the function's return type (a scalar or one composite is the value
// itself; a set is an array).
//
// Usage: const db = createPgRestSubset(client); service.listResources(ctx, {}, db)
// `maxRows` (optional) models PostgREST's db-max-rows: a read answers at most
// that many rows whatever range it asked for; a HEAD count still counts all.

const IDENT = /^[a-z_][a-z0-9_]*$/;
const ident = (name) => {
  if (!IDENT.test(String(name))) throw new Error(`pgRestSubset: unsupported identifier ${name}`);
  return `"${name}"`;
};
// A filter column may be a JSON text path: `metadata->>custom_role`, or nested
// (turn 14) `metadata->reader->>archivedAt`. JSON keys are restricted to
// [A-Za-z0-9_] so they can be inlined as quoted literals.
const filterColumn = (name) => {
  const text = String(name);
  if (!text.includes("->")) return ident(text);
  const path = /^([a-z_][a-z0-9_]*)((?:->[A-Za-z_][A-Za-z0-9_]*)*)->>([A-Za-z_][A-Za-z0-9_]*)$/.exec(text);
  if (!path) throw new Error(`pgRestSubset: unsupported JSON path ${text}`);
  const middle = path[2] ? path[2].split("->").filter(Boolean).map((key) => `->'${key}'`).join("") : "";
  return `${ident(path[1])}${middle}->>'${path[3]}'`;
};
// `a, b, alias:table(c, d)` → plain columns and many-to-one embeds.
const parseSelect = (cols) => {
  const text = String(cols || "*").replace(/\s+/g, " ").trim();
  const embeds = [];
  const plain = text.replace(/([a-z_][a-z0-9_]*)\s*:\s*([a-z_][a-z0-9_]*)\s*\(([^()]*)\)/g, (_, alias, table, inner) => {
    embeds.push({ alias, table, cols: inner.trim() || "*" });
    return "";
  }).split(",").map((c) => c.trim()).filter(Boolean).join(", ");
  if (/[()]/.test(plain)) throw new Error(`pgRestSubset: unsupported select ${text}`);
  return { plain: plain || (embeds.length ? "" : "*"), embeds };
};
const columnList = (cols) => {
  const text = String(cols || "*").trim();
  if (text === "*") return "*";
  return text.split(",").map((col) => ident(col.trim())).join(", ");
};
// Objects go to jsonb as JSON text; arrays stay arrays (pg sends a Postgres array),
// except into a json/jsonb column, where PostgREST sends JSON (turn 14: a
// jsonb array such as media_admissions.objects; see jsonColumns below).
const asParam = (value) => (value !== null && typeof value === "object" && !(value instanceof Date) && !Array.isArray(value)
  ? JSON.stringify(value) : value);

const LOGIC_OPS = Object.freeze({ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" });
function splitLogic(text) {
  const parts = []; let depth = 0, current = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) { current += ch; if (ch === "\\") { current += text[i + 1] ?? ""; i += 1; } else if (ch === '"') quoted = false; continue; }
    if (ch === '"') quoted = true;
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) { parts.push(current); current = ""; continue; }
    current += ch;
  }
  if (current) parts.push(current);
  return parts;
}
function logicTree(text, joiner, bind) {
  const terms = splitLogic(text).map((term) => {
    const nested = /^(and|or)\(([\s\S]*)\)$/.exec(term);
    if (nested) return logicTree(nested[2], nested[1].toUpperCase(), bind);
    const m = /^([a-z_][a-z0-9_]*)\.(eq|neq|gt|gte|lt|lte|is)\.([\s\S]*)$/.exec(term);
    if (!m) throw new Error(`pgRestSubset: unsupported logic term ${term}`);
    const [, column, op, raw] = m;
    const value = /^"[\s\S]*"$/.test(raw) ? raw.slice(1, -1).replace(/\\(.)/g, "$1") : raw;
    if (op === "is") { if (value !== "null") throw new Error("pgRestSubset: is.<value> supports null only"); return `${ident(column)} IS NULL`; }
    return `${ident(column)} ${LOGIC_OPS[op]} ${bind(value)}`;
  });
  return `(${terms.join(` ${joiner} `)})`;
}

export function createPgRestSubset(client, { log = [], maxRows = null } = {}) {
  // The table's json/jsonb columns (read per write, so a column added later counts).
  const jsonColumns = async (table) => new Set((await client.query(`
    SELECT attname FROM pg_attribute WHERE attrelid = to_regclass($1) AND attnum > 0 AND NOT attisdropped
       AND format_type(atttypid, NULL) IN ('json', 'jsonb')`, [`public.${table}`])).rows.map((r) => r.attname));
  // The single-column foreign key from `table` to `target`, as PostgREST
  // resolves an embed. Anything else (none, several, composite) throws.
  async function manyToOne(table, target) {
    const { rows } = await client.query(`
      SELECT a.attname AS column, af.attname AS references
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
        JOIN pg_attribute af ON af.attrelid = c.confrelid AND af.attnum = c.confkey[1]
       WHERE c.contype = 'f' AND c.conrelid = $1::regclass AND c.confrelid = $2::regclass AND array_length(c.conkey, 1) = 1`,
    [`public.${table}`, `public.${target}`]);
    if (rows.length !== 1) throw new Error(`pgRestSubset: embed ${target} from ${table} needs exactly one single-column foreign key`);
    return rows[0];
  }
  function builder(table) {
    const where = [];
    const params = [];
    const orders = [];
    let op = "select", cols = "*", payload = null, limit = null, offset = 0, returning = false, head = false, exactCount = false, upsertOpts = {};
    const p = (value) => { params.push(asParam(value)); return `$${params.length}`; };
    // A written value: an array into a json/jsonb column is JSON text, as PostgREST sends it.
    const pw = (json, key, value) => (Array.isArray(value) && json.has(key)
      ? (params.push(JSON.stringify(value)), `$${params.length}`) : p(value));
    const q = {
      select(columns = "*", opts = {}) {
        if (op === "select") { cols = columns; head = Boolean(opts.head); exactCount = opts.count === "exact"; } else { returning = true; cols = columns; }
        return q;
      },
      neq(col, value) { where.push(`${filterColumn(col)} <> ${p(value)}`); return q; },
      eq(col, value) { where.push(`${filterColumn(col)} = ${p(value)}`); return q; },
      gte(col, value) { where.push(`${filterColumn(col)} >= ${p(value)}`); return q; },
      gt(col, value) { where.push(`${filterColumn(col)} > ${p(value)}`); return q; },
      lte(col, value) { where.push(`${filterColumn(col)} <= ${p(value)}`); return q; },
      lt(col, value) { where.push(`${filterColumn(col)} < ${p(value)}`); return q; },
      // PostgREST ilike: PostgreSQL ILIKE with its default escape (a backslash makes the next character literal).
      ilike(col, pattern) { where.push(`${filterColumn(col)} ILIKE ${p(String(pattern))}`); return q; },
      in(col, values) { where.push(`${ident(col)}::text = ANY(${p(values.map(String))}::text[])`); return q; },
      is(col, value) {
        if (value !== null) throw new Error("pgRestSubset: is() supports null only");
        where.push(`${filterColumn(col)} IS NULL`); return q;
      },
      not(col, operator, value) {
        if (operator === "cs") {
          where.push(`NOT (${ident(col)} @> ${p(typeof value === "string" ? JSON.parse(value) : value)}::jsonb)`);
        } else if (operator === "in") {
          // PostgREST's `(a,b)` list; NOT (NULL = ANY) excludes a NULL row, as SQL NOT IN does.
          const list = Array.isArray(value) ? value : String(value).replace(/^\(|\)$/g, "").split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
          where.push(`NOT (${filterColumn(col)}::text = ANY(${p(list.map(String))}::text[]))`);
        } else if (operator === "is" && value === null) {
          where.push(`${filterColumn(col)} IS NOT NULL`);
        } else {
          throw new Error(`pgRestSubset: unsupported not(${operator})`);
        }
        return q;
      },
      contains(col, value) { where.push(`${ident(col)} @> ${p(value)}::jsonb`); return q; },
      like(col, pattern) { where.push(`${filterColumn(col)} LIKE ${p(pattern)}`); return q; },
      // PostgREST logic trees (#1405 keyset readers): "a.gt.\"x\",and(a.eq.\"x\",b.gt.\"y\")".
      // eq/neq/gt/gte/lt/lte/is.null, nested and()/or(), double-quoted values with \\ escapes.
      or(expression) { where.push(logicTree(String(expression), "OR", p)); return q; },
      order(col, { ascending = true, nullsFirst } = {}) { orders.push(`${ident(col)} ${ascending ? "ASC" : "DESC"}${nullsFirst == null ? "" : nullsFirst ? " NULLS FIRST" : " NULLS LAST"}`); return q; },
      limit(n) { limit = Math.max(0, Number(n) | 0); return q; },
      range(from, to) { offset = Math.max(0, Number(from) | 0); limit = Math.max(0, (Number(to) | 0) - offset + 1); return q; },
      insert(rows) { op = "insert"; payload = [].concat(rows); return q; },
      // PostgREST's upsert: ON CONFLICT on the named columns, merging every
      // other sent column (or DO NOTHING with ignoreDuplicates).
      upsert(rows, opts = {}) { op = "upsert"; payload = [].concat(rows); upsertOpts = opts || {}; return q; },
      update(patch) { op = "update"; payload = patch; return q; },
      delete() { op = "delete"; return q; },
      async maybeSingle() { const r = await run(); return r.error ? r : { data: (r.data || [])[0] || null, error: null }; },
      async single() {
        const r = await run(); if (r.error) return r;
        return (r.data || []).length === 1 ? { data: r.data[0], error: null } : { data: null, error: { code: "PGRST116", message: "not exactly one row" } };
      },
      then(resolve, reject) { return run().then(resolve, reject); },
    };
    async function run() {
      const whereSql = where.length ? ` WHERE ${where.join(" AND ")}` : "";
      let sql;
      let embeds = [];
      let hidden = [];
      if (op === "select") {
        const parsed = parseSelect(cols);
        embeds = parsed.embeds;
        let list = parsed.plain === "*" ? "*" : columnList(parsed.plain || "");
        for (const embed of embeds) {
          embed.fk = await manyToOne(table, embed.table);
          const named = list === "*" || parsed.plain.split(",").map((c) => c.trim()).includes(embed.fk.column);
          if (!named) { hidden.push(embed.fk.column); list = list ? `${list}, ${ident(embed.fk.column)}` : ident(embed.fk.column); }
        }
        const capped = maxRows != null && !head ? Math.min(limit ?? maxRows, maxRows) : limit;
        sql = `SELECT ${list || "*"} FROM ${ident(table)}${whereSql}`
          + (orders.length ? ` ORDER BY ${orders.join(", ")}` : "") + (capped != null ? ` LIMIT ${capped}` : "")
          + (offset ? ` OFFSET ${offset}` : "");
      } else if (op === "update") {
        const json = await jsonColumns(table);
        const sets = Object.entries(payload).map(([key, value]) => `${ident(key)} = ${pw(json, key, value)}`);
        sql = `UPDATE ${ident(table)} SET ${sets.join(", ")}${whereSql}${returning ? ` RETURNING ${columnList(cols)}` : ""}`;
      } else if (op === "insert") {
        const json = await jsonColumns(table);
        const keys = [...new Set(payload.flatMap((row) => Object.keys(row)))];
        const values = payload.map((row) => `(${keys.map((key) => (key in row ? pw(json, key, row[key]) : "DEFAULT")).join(", ")})`);
        sql = `INSERT INTO ${ident(table)} (${keys.map(ident).join(", ")}) VALUES ${values.join(", ")}${returning ? ` RETURNING ${columnList(cols)}` : ""}`;
      } else if (op === "upsert") {
        const json = await jsonColumns(table);
        const keys = [...new Set(payload.flatMap((row) => Object.keys(row)))];
        const values = payload.map((row) => `(${keys.map((key) => (key in row ? pw(json, key, row[key]) : "DEFAULT")).join(", ")})`);
        const conflict = String(upsertOpts.onConflict || "").split(",").map((c) => c.trim()).filter(Boolean);
        if (!conflict.length) throw new Error("pgRestSubset: upsert without onConflict is outside this proof's subset");
        const merge = keys.filter((key) => !conflict.includes(key));
        const action = upsertOpts.ignoreDuplicates || !merge.length
          ? "DO NOTHING" : `DO UPDATE SET ${merge.map((key) => `${ident(key)} = EXCLUDED.${ident(key)}`).join(", ")}`;
        sql = `INSERT INTO ${ident(table)} (${keys.map(ident).join(", ")}) VALUES ${values.join(", ")} ON CONFLICT (${conflict.map(ident).join(", ")}) ${action}`
          + `${returning ? ` RETURNING ${columnList(cols)}` : ""}`;
      } else if (op === "delete") {
        sql = `DELETE FROM ${ident(table)}${whereSql}${returning ? ` RETURNING ${columnList(cols)}` : ""}`;
      }
      log.push({ table, op, sql });
      try {
        const result = await client.query(sql, params);
        const rows = result.rows;
        for (const embed of embeds) {
          const keys = [...new Set(rows.map((r) => r[embed.fk.column]).filter((v) => v != null).map(String))];
          const embedCols = columnList(embed.cols);
          const pk = ident(embed.fk.references);
          const related = keys.length ? (await client.query(
            `SELECT ${embedCols === "*" ? "*" : `${embedCols}, ${pk} AS "__pgrest_key"`} FROM ${ident(embed.table)} WHERE ${pk}::text = ANY($1::text[])`, [keys])).rows : [];
          log.push({ table: embed.table, op: "select", sql: `embed ${embed.alias}` });
          const byKey = new Map(related.map((r) => {
            const key = String(embedCols === "*" ? r[embed.fk.references] : r.__pgrest_key);
            const { __pgrest_key, ...value } = r;
            return [key, value];
          }));
          for (const r of rows) r[embed.alias] = r[embed.fk.column] == null ? null : byKey.get(String(r[embed.fk.column])) ?? null;
        }
        for (const r of rows) for (const column of hidden) delete r[column];
        return { data: head ? null : rows, error: null, count: exactCount && op === "select" ? Number((await client.query(`SELECT count(*) AS n FROM ${ident(table)}${whereSql}`, params)).rows[0].n) : head ? result.rowCount : null };
      } catch (error) {
        // PostgREST answers a missing relation as 42P01; the services read `code`.
        return { data: null, error: { code: error.code, message: error.message } };
      }
    }
    return q;
  }
  return {
    log,
    from: (table) => builder(table),
    async rpc(name, args = {}) {
      const keys = Object.keys(args);
      const sql = `SELECT * FROM ${ident(name)}(${keys.map((key, i) => `${ident(key)} => $${i + 1}`).join(", ")})`;
      log.push({ rpc: name, op: "rpc", sql });
      try {
        // PostgREST sends rpc arguments as JSON: a json/jsonb parameter gets the
        // value's JSON text (an array included), every other one its own value.
        const types = new Map((await client.query(`
          SELECT n AS name, format_type(t, NULL) AS type
            FROM pg_proc p, unnest(p.proargnames[1:p.pronargs], p.proargtypes::oid[]) AS a(n, t)
           WHERE p.proname = $1 AND p.pronamespace = 'public'::regnamespace`, [name])).rows.map((r) => [r.name, r.type]));
        const value = (key) => (/^jsonb?$/.test(types.get(key) || "") && args[key] !== null && args[key] !== undefined
          ? JSON.stringify(args[key]) : asParam(args[key]));
        const result = await client.query(sql, keys.map(value));
        const shape = (await client.query(`
          SELECT p.proretset AS set, t.typtype AS kind FROM pg_proc p JOIN pg_type t ON t.oid = p.prorettype
           WHERE p.proname = $1 AND p.pronamespace = 'public'::regnamespace`, [name])).rows;
        if (shape.length !== 1) return { data: result.rows, error: null };
        const { set, kind } = shape[0];
        // PostgREST: a set is an array; one composite is that object; a scalar is the value.
        if (set) return { data: kind === "c" || result.fields.length !== 1 || result.fields[0].name !== name ? result.rows : result.rows.map((r) => r[name]), error: null };
        if (kind === "c" || kind === "p") return { data: result.rows[0] ?? null, error: null };
        return { data: result.rows[0]?.[result.fields[0].name] ?? null, error: null };
      } catch (error) {
        return { data: null, error: { code: error.code, message: error.message } };
      }
    },
  };
}
