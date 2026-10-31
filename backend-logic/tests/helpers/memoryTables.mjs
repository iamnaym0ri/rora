// MAIN-B5: an in-memory stand-in for the PostgREST builder the services use, so
// route tests run the real controller, service and repository code against
// isolated fixture rows. No network, no database, nothing real is written.
//
// Supported: select (count/head), eq, neq, in, is, not(is|in|cs), gt/gte/lt/lte,
// contains (jsonb subset), order, range, limit, single/maybeSingle, insert,
// update, upsert (onConflict, ignoreDuplicates), delete, and rpc handlers.
// Anything else throws, so a test never passes on a filter it silently ignored.
// `maxRows` models PostgREST's db-max-rows: a read answers at most that many
// rows whatever range it asked for (an exact count still counts them all).
import { randomUUID } from "node:crypto";

const UUID_TABLES = new Set(["content_reports", "bug_reports", "bug_report_events", "held_texts"]);

function subset(container, wanted) {
  if (wanted === null || typeof wanted !== "object") return container === wanted;
  if (Array.isArray(wanted)) return Array.isArray(container) && wanted.every((item) => container.some((c) => subset(c, item)));
  if (!container || typeof container !== "object") return false;
  return Object.entries(wanted).every(([key, value]) => subset(container[key], value));
}
const parseList = (text) => String(text).replace(/^\(|\)$/g, "").split(",").map((value) => value.replace(/^"|"$/g, ""));
const same = (a, b) => a !== undefined && a !== null && String(a) === String(b);
// "publication.status" reads an embedded row (PostgREST !inner filters).
// "metadata->reader->>featured" reads a JSON path the PostgREST way: `->` keeps
// JSON, `->>` yields text (so a boolean true compares as "true").
function jsonPath(row, column) {
  const [base, ...rest] = column.split("->");
  let value = row[base];
  rest.forEach((part, index) => {
    const asText = part.startsWith(">");
    const key = asText ? part.slice(1) : part;
    value = value == null || typeof value !== "object" ? undefined : value[key];
    if (asText && index === rest.length - 1 && value != null) value = typeof value === "object" ? JSON.stringify(value) : String(value);
  });
  return value === undefined ? null : value;
}
const field = (row, column) => (column.includes("->")
  ? jsonPath(row, column)
  : column.includes(".")
  ? column.split(".").reduce((value, key) => (Array.isArray(value) ? value[0]?.[key] : value?.[key]), row)
  : row[column]);

// PostgREST logic trees: "a.eq.1,and(b.is.null,c.in.(1,2))". Values may be
// double-quoted (reserved characters), with \" and \\ escapes, as PostgREST reads them.
function splitTop(text) {
  const parts = []; let depth = 0, current = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      current += ch;
      if (ch === "\\") { current += text[i + 1] ?? ""; i += 1; continue; }
      if (ch === '"') quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) { parts.push(current); current = ""; continue; }
    current += ch;
  }
  if (current) parts.push(current);
  return parts;
}
const unquote = (v) => (/^"[\s\S]*"$/.test(v) ? v.slice(1, -1).replace(/\\(.)/g, "$1") : v);
/** The predicate of a PostgREST logic tree (`or=(...)` contents). */
export function logicTree(expression) { return condition(`or(${expression})`); }
function condition(term) {
  const nested = term.match(/^(and|or)\((.*)\)$/);
  if (nested) {
    const children = splitTop(nested[2]).map(condition);
    return nested[1] === "and" ? (row) => children.every((c) => c(row)) : (row) => children.some((c) => c(row));
  }
  // PostgREST negation inside a logic tree: "col.not.in.(1,2)", "col.not.is.null".
  const negated = term.match(/^([a-z_][a-z0-9_]*)\.not\.((?:eq|in|is)\..*)$/);
  if (negated) { const inner = condition(`${negated[1]}.${negated[2]}`); return (row) => !inner(row); }
  const match = term.match(/^([a-z_][a-z0-9_]*)\.(eq|neq|in|is|lt|lte|gt|gte|ilike)\.(.*)$/);
  if (!match) throw new Error(`memoryTables: unsupported or() term ${term}`);
  const [, column, op, rawValue] = match;
  const value = op === "in" ? rawValue : unquote(rawValue);
  // ILIKE inside a logic tree ("title.ilike.%term%"), as the Resource Core search sends it.
  if (op === "ilike") {
    const regex = new RegExp(`^${String(value).split("%").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/_/g, ".")).join(".*")}$`, "i");
    return (row) => row[column] != null && regex.test(String(row[column]));
  }
  if (op === "eq") return (row) => same(row[column], value);
  if (op === "neq") return (row) => !same(row[column], value);
  if (op === "in") { const list = parseList(value); return (row) => row[column] != null && list.includes(String(row[column])); }
  if (op === "is") return (row) => (value === "null" ? row[column] == null : String(row[column]) === value);
  const cmp = { lt: (a, b) => a < b, lte: (a, b) => a <= b, gt: (a, b) => a > b, gte: (a, b) => a >= b }[op];
  return (row) => row[column] != null && cmp(String(row[column]), value);
}

// `triggers[table](row, tables)` runs after each inserted row; returning an
// error object undoes that insert and answers with the error (an AFTER INSERT
// trigger that raises).
// `beforeUpdate[table](row, next, tables)` runs for each matched row before an
// update is applied, with `next` = the row as the update would leave it; it
// may change `next` (a BEFORE UPDATE trigger assigning NEW.*) or return an
// error object, which applies nothing and answers with the error.
export function createMemoryTables(seed = {}, { rpc = {}, failures = {}, triggers = {}, beforeUpdate = {}, maxRows = null } = {}) {
  const tables = {};
  for (const [name, rows] of Object.entries(seed)) tables[name] = rows.map((row) => ({ ...row }));
  let nextId = 1000;
  const writes = [];
  const table = (name) => (tables[name] ||= []);

  function builder(name) {
    const filters = [];
    let op = "select", payload = null, options = {}, head = false, countMode = null, range = null, limit = null, orders = [], returning = false;
    const q = {
      select(_columns, opts = {}) { if (op !== "select") returning = true; head = Boolean(opts.head); countMode = opts.count || null; return q; },
      eq(column, value) { filters.push((row) => same(field(row, column), value)); return q; },
      neq(column, value) { filters.push((row) => !same(field(row, column), value)); return q; },
      in(column, values) { const list = values.map(String); filters.push((row) => field(row, column) != null && list.includes(String(field(row, column)))); return q; },
      is(column, value) { filters.push((row) => (value === null ? field(row, column) == null : field(row, column) === value)); return q; },
      not(column, operator, value) {
        if (operator === "is" && value === null) filters.push((row) => field(row, column) != null);
        else if (operator === "in") { const list = parseList(value); filters.push((row) => !list.includes(String(field(row, column)))); }
        // jsonb NOT containment (PostgREST not.cs), as the Resource Core library list uses it.
        else if (operator === "cs") { const wanted = typeof value === "string" ? JSON.parse(value) : value; filters.push((row) => !subset(field(row, column), wanted)); }
        else throw new Error(`memoryTables: unsupported not(${operator})`);
        return q;
      },
      gt(column, value) { filters.push((row) => row[column] > value); return q; },
      gte(column, value) { filters.push((row) => row[column] >= value); return q; },
      lt(column, value) { filters.push((row) => row[column] < value); return q; },
      lte(column, value) { filters.push((row) => row[column] <= value); return q; },
      contains(column, value) { filters.push((row) => subset(row[column], value)); return q; },
      // ILIKE with PostgreSQL's default escape: \ makes the next character literal.
      ilike(column, pattern) {
        let source = "", escaped = false;
        for (const ch of String(pattern)) {
          if (escaped) { source += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); escaped = false; continue; }
          if (ch === "\\") { escaped = true; continue; }
          source += ch === "%" ? ".*" : ch === "_" ? "." : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        }
        const regex = new RegExp(`^${source}$`, "i");
        filters.push((row) => field(row, column) != null && regex.test(String(field(row, column))));
        return q;
      },
      or(expression) { const test = condition(`or(${expression})`); filters.push(test); return q; },
      order(column, { ascending = true } = {}) { orders.push({ column, ascending }); return q; },
      range(from, to) { range = [from, to]; return q; },
      limit(n) { limit = n; return q; },
      insert(rows) { op = "insert"; payload = rows; return q; },
      update(patch) { op = "update"; payload = patch; return q; },
      upsert(rows, opts = {}) { op = "upsert"; payload = rows; options = opts; return q; },
      delete() { op = "delete"; return q; },
      async single() { const result = await run(); if (result.error) return result; const rows = [].concat(result.data || []); return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { code: "PGRST116", message: "not exactly one row" } }; },
      async maybeSingle() { const result = await run(); if (result.error) return result; const rows = [].concat(result.data || []); return { data: rows[0] || null, error: null }; },
      then(resolve, reject) { return run().then(resolve, reject); },
    };
    const matches = () => table(name).filter((row) => filters.every((f) => f(row)));
    async function run() {
      const failure = failures[`${name}:${op}`] || failures[name];
      if (failure) return { data: null, error: typeof failure === "function" ? failure() : failure, count: null };
      if (op === "insert" || op === "upsert") {
        const out = [];
        for (const raw of [].concat(payload)) {
          const row = { ...raw };
          if (op === "upsert" && options.onConflict) {
            const keys = options.onConflict.split(",").map((key) => key.trim());
            const existing = table(name).find((candidate) => keys.every((key) => same(candidate[key], row[key])));
            if (existing) { if (!options.ignoreDuplicates) { Object.assign(existing, row); out.push(existing); } continue; }
          }
          if (row.id === undefined) row.id = UUID_TABLES.has(name) ? randomUUID() : (nextId += 1);
          if (name === "content_reports" && row.status === undefined) row.status = "open";
          if (row.created_at === undefined) row.created_at = new Date(Date.now() + nextId).toISOString();
          table(name).push(row);
          const raised = triggers[name]?.(row, tables);
          if (raised) { tables[name] = table(name).filter((candidate) => candidate !== row); return { data: null, error: raised }; }
          out.push(row);
        }
        writes.push({ table: name, op, rows: out.map((row) => ({ ...row })) });
        return { data: returning || op === "upsert" ? out : null, error: null };
      }
      if (op === "update") {
        const rows = matches();
        const hook = beforeUpdate[name];
        if (hook) {
          const nexts = [];
          for (const row of rows) {
            const next = { ...row, ...payload };
            const raised = hook(row, next, tables);
            if (raised) return { data: null, error: raised };
            nexts.push(next);
          }
          rows.forEach((row, i) => Object.assign(row, nexts[i]));
        } else for (const row of rows) Object.assign(row, payload);
        writes.push({ table: name, op, rows: rows.map((row) => ({ ...row })) });
        return { data: returning ? rows : null, error: null };
      }
      if (op === "delete") {
        const rows = matches();
        tables[name] = table(name).filter((row) => !rows.includes(row));
        writes.push({ table: name, op, rows });
        return { data: returning ? rows : null, error: null };
      }
      let rows = matches();
      const count = countMode ? rows.length : null;
      for (const { column, ascending } of [...orders].reverse()) {
        rows = [...rows].sort((a, b) => (a[column] === b[column] ? 0 : (a[column] > b[column] ? 1 : -1) * (ascending ? 1 : -1)));
      }
      if (range) rows = rows.slice(range[0], range[1] + 1);
      if (limit != null) rows = rows.slice(0, limit);
      if (maxRows != null) rows = rows.slice(0, maxRows);
      return { data: head ? null : rows.map((row) => ({ ...row })), error: null, count };
    }
    return q;
  }

  return {
    tables,
    writes,
    client: {
      from: (name) => builder(name),
      rpc: async (name, args) => {
        const handler = rpc[name];
        if (!handler) return { data: null, error: { code: "PGRST202", message: `no rpc ${name}` } };
        try { return { data: await handler(args, tables), error: null }; } catch (error) { return { data: null, error }; }
      },
    },
  };
}
