// Railway-private connectivity proof for the Rora Tailnet egress bridges.
//
// Runs INSIDE Railway, so it can resolve *.railway.internal — which is the whole
// point: this is the only vantage point from which the bridges are reachable at
// all, and proving it from anywhere else would prove nothing.
//
// It is a temporary, private, no-domain service. It runs once, prints a verdict,
// and then idles so its logs remain readable.
import pg from "pg";

const GATEWAY = process.env.GATEWAY_URL;   // http://rora-tail-gateway.railway.internal:8080
const PGHOST  = process.env.PGBRIDGE_HOST; // rora-tail-pg.railway.internal
const PGPORT  = process.env.PGBRIDGE_PORT; // 6543
const PGUSER  = process.env.PGBRIDGE_USER;
const PGPASS  = process.env.PGBRIDGE_PASSWORD;

const results = [];
const ok = (n, d) => { results.push(["PASS", n, d]); console.log(`PASS  ${n} — ${d}`); };
const no = (n, d) => { results.push(["FAIL", n, d]); console.log(`FAIL  ${n} — ${d}`); };

/**
 * Both bridges expose /health on their own port (8081), separate from the
 * forwarding port. Railway gates a deploy on it, so a bridge can only be running
 * if it answered — but proving it here makes the health contract part of the
 * recorded evidence rather than an inference from "the deploy went green".
 */
async function healthChecks() {
  for (const [name, url] of [
    ["gateway", `http://rora-tail-gateway.railway.internal:8081/health`],
    ["pg", `http://rora-tail-pg.railway.internal:8081/health`],
  ]) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      const body = await r.text();
      let detail = body.slice(0, 200).replace(/\s+/g, " ");
      r.status === 200
        ? ok(`${name}.health`, `HTTP 200 — ${detail}`)
        : no(`${name}.health`, `HTTP ${r.status} — ${detail}`);
    } catch (e) { no(`${name}.health`, String(e.message).slice(0, 90)); }
  }
}

async function gatewayChecks() {
  try {
    const r = await fetch(`${GATEWAY}/storage/v1/version`, { signal: AbortSignal.timeout(15000) });
    const body = (await r.text()).trim();
    r.status === 200 ? ok("gateway.storage.version", `HTTP 200, storage ${body}`)
                     : no("gateway.storage.version", `HTTP ${r.status}`);
  } catch (e) { no("gateway.storage.version", String(e.message).slice(0, 90)); }

  try {
    // Unauthenticated root is expected to be refused by the gateway itself —
    // proving we reached the real Supabase gateway rather than something else.
    const r = await fetch(`${GATEWAY}/`, { signal: AbortSignal.timeout(15000) });
    [401, 404].includes(r.status) ? ok("gateway.root.guarded", `HTTP ${r.status} from the real gateway`)
                                  : no("gateway.root.guarded", `unexpected HTTP ${r.status}`);
  } catch (e) { no("gateway.root.guarded", String(e.message).slice(0, 90)); }
}

async function pgChecks() {
  const conn = { host: PGHOST, port: Number(PGPORT), user: PGUSER, password: PGPASS,
                 database: "postgres", connectionTimeoutMillis: 15000, ssl: false };
  try {
    const c = new pg.Client(conn);
    await c.connect();
    const v = await c.query("select current_setting('server_version_num')::int n");
    ok("pg.connect", `server_version_num ${v.rows[0].n}`);

    await c.query("begin");
    const t = await c.query("select count(*)::int n from verse_embedding_jobs");
    await c.query("commit");
    ok("pg.transaction", `commit OK, verse_embedding_jobs=${t.rows[0].n}`);

    // The exact shape the backend session store uses, against the real table.
    const sid = `railtailprobe-${Date.now()}`;
    await c.query(
      `insert into session (sid, sess, expire) values ($1, $2, now() + interval '5 minutes')`,
      [sid, JSON.stringify({ cookie: { maxAge: 300000 }, probe: true })],
    );
    const read = await c.query("select sid from session where sid=$1", [sid]);
    await c.query("update session set expire = now() + interval '10 minutes' where sid=$1", [sid]);
    await c.query("delete from session where sid=$1", [sid]);
    const gone = await c.query("select sid from session where sid=$1", [sid]);
    (read.rowCount === 1 && gone.rowCount === 0)
      ? ok("pg.session.lifecycle", "create/read/touch/destroy through the bridge")
      : no("pg.session.lifecycle", `read=${read.rowCount} afterDelete=${gone.rowCount}`);

    await c.end();
  } catch (e) { no("pg.connect", String(e.message).slice(0, 120)); }

  // Concurrency: several independent connections at once through one bridge.
  try {
    const clients = await Promise.all(Array.from({ length: 6 }, async () => {
      const c = new pg.Client(conn); await c.connect(); return c;
    }));
    const rows = await Promise.all(clients.map((c) => c.query("select pg_backend_pid() p")));
    await Promise.all(clients.map((c) => c.end()));
    ok("pg.concurrency", `${rows.length} simultaneous connections through the bridge`);
  } catch (e) { no("pg.concurrency", String(e.message).slice(0, 90)); }

  // Reconnect after an explicit close.
  try {
    const a = new pg.Client(conn); await a.connect(); await a.end();
    const b = new pg.Client(conn); await b.connect();
    await b.query("select 1"); await b.end();
    ok("pg.reconnect", "a new connection works after close");
  } catch (e) { no("pg.reconnect", String(e.message).slice(0, 90)); }
}

// NEGATIVE: the bridge must expose no way to choose a destination. There is no
// parameter to try, so the check is that the PG bridge does NOT speak the
// gateway's protocol and vice versa — each listener reaches exactly one place.
async function negativeChecks() {
  try {
    const r = await fetch(`http://${PGHOST}:${PGPORT}/storage/v1/version`, { signal: AbortSignal.timeout(10000) });
    const body = (await r.text()).trim();
    body.includes("1.6") ? no("negative.pg.bridge.is.not.gateway", "the PG bridge reached the gateway")
                         : ok("negative.pg.bridge.is.not.gateway", `HTTP ${r.status}, not a gateway response`);
  } catch (e) { ok("negative.pg.bridge.is.not.gateway", `refused: ${String(e.message).slice(0, 60)}`); }
}

console.log("── Rora Railway→Tailnet egress probe ──");
console.log(`gateway=${GATEWAY} pg=${PGHOST}:${PGPORT}`);
await healthChecks();
await gatewayChecks();
await pgChecks();
await negativeChecks();

const pass = results.filter((r) => r[0] === "PASS").length;
console.log(`\nPROBE RESULT ${pass}/${results.length} passed`);
console.log("PROBE_COMPLETE");
setInterval(() => {}, 1 << 30); // idle so Railway keeps the logs
