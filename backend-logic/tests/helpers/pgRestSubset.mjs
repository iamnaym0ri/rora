// VERSE-B6S2: the subset of the PostgREST builder the Resource Core service and
// model call, executed as SQL on one pg.Client (a disposable Postgres). Proof
// code only: it lets the REAL service run against a real catalog and real rows,
// and records every statement, so a proof can show that a refused call issued
// no write at all. It is not PostgREST: each filter is translated to the SQL
// PostgREST documents for it (eq → =, in → = ANY, is.null → IS NULL,
// not.cs → NOT (col @> value), contains → @>). Anything else throws, so a proof
// never passes on a filter this file silently ignored.
//
// Usage: const db = createPgRestSubset(client); service.listResources(ctx, {}, db)

const IDENT = /^[a-z_][a-z0-9_]*$/;
const ident = (name) => {
  if (!IDENT.test(String(name))) throw new Error(`pgRestSubset: unsupported identifier ${name}`);
  return `"${name}"`;
};
const columnList = (cols) => {
  const text = String(cols || "*").trim();
  if (text === "*") return "*";
  return text.split(",").map((col) => ident(col.trim())).join(", ");
};
// Objects go to jsonb as JSON text; arrays stay arrays (pg sends a Postgres array).
const asParam = (value) => (value !== null && typeof value === "object" && !(value instanceof Date) && !Array.isArray(value)
  ? JSON.stringify(value) : value);

export function createPgRestSubset(client, { log = [] } = {}) {
  function builder(table) {
    const where = [];
    const params = [];
    const orders = [];
    let op = "select", cols = "*", payload = null, limit = null, returning = false, head = false;
    const p = (value) => { params.push(asParam(value)); return `$${params.length}`; };
    const q = {
      select(columns = "*", opts = {}) {
        if (op === "select") { cols = columns; head = Boolean(opts.head); } else { returning = true; cols = columns; }
        return q;
      },
      eq(col, value) { where.push(`${ident(col)} = ${p(value)}`); return q; },
      in(col, values) { where.push(`${ident(col)}::text = ANY(${p(values.map(String))}::text[])`); return q; },
      is(col, value) {
        if (value !== null) throw new Error("pgRestSubset: is() supports null only");
        where.push(`${ident(col)} IS NULL`); return q;
      },
      not(col, operator, value) {
        if (operator !== "cs") throw new Error(`pgRestSubset: unsupported not(${operator})`);
        where.push(`NOT (${ident(col)} @> ${p(typeof value === "string" ? JSON.parse(value) : value)}::jsonb)`);
        return q;
      },
      contains(col, value) { where.push(`${ident(col)} @> ${p(value)}::jsonb`); return q; },
      or() { throw new Error("pgRestSubset: or() is outside this proof's subset"); },
      order(col, { ascending = true } = {}) { orders.push(`${ident(col)} ${ascending ? "ASC" : "DESC"}`); return q; },
      limit(n) { limit = Math.max(0, Number(n) | 0); return q; },
      insert(rows) { op = "insert"; payload = [].concat(rows); return q; },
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
      if (op === "select") {
        sql = `SELECT ${columnList(cols)} FROM ${ident(table)}${whereSql}`
          + (orders.length ? ` ORDER BY ${orders.join(", ")}` : "") + (limit != null ? ` LIMIT ${limit}` : "");
      } else if (op === "update") {
        const sets = Object.entries(payload).map(([key, value]) => `${ident(key)} = ${p(value)}`);
        sql = `UPDATE ${ident(table)} SET ${sets.join(", ")}${whereSql}${returning ? ` RETURNING ${columnList(cols)}` : ""}`;
      } else if (op === "insert") {
        const keys = [...new Set(payload.flatMap((row) => Object.keys(row)))];
        const values = payload.map((row) => `(${keys.map((key) => (key in row ? p(row[key]) : "DEFAULT")).join(", ")})`);
        sql = `INSERT INTO ${ident(table)} (${keys.map(ident).join(", ")}) VALUES ${values.join(", ")}${returning ? ` RETURNING ${columnList(cols)}` : ""}`;
      } else if (op === "delete") {
        sql = `DELETE FROM ${ident(table)}${whereSql}${returning ? ` RETURNING ${columnList(cols)}` : ""}`;
      }
      log.push({ table, op, sql });
      try {
        const result = await client.query(sql, params);
        return { data: head ? null : result.rows, error: null, count: head ? result.rowCount : null };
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
        const result = await client.query(sql, keys.map((key) => asParam(args[key])));
        return { data: result.rows, error: null };
      } catch (error) {
        return { data: null, error: { code: error.code, message: error.message } };
      }
    },
  };
}
