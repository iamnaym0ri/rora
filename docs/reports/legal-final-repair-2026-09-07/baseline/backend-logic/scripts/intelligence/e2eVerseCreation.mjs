// End-to-end proof of the real production Verse-creation path (brief §13-§14).
//
// This deliberately does NOT import the planner. It speaks HTTP to the
// deployed API exactly as the browser does — session cookie, CSRF double
// submit, the real rate limiter, the real route gates — so that a pass here
// means a person can create a Verse, not merely that a module returns an object.
//
// Every Verse it creates is `invite_only` and slug-prefixed `e2e-`, so nothing
// it makes is visible to anyone else, and cleanup can find its own work without
// pattern-matching a human's Verses.
import dotenv from "dotenv";
dotenv.config({ path: "/home/iamnaym0ri/projects/rora/backend-logic/.env" });
import pg from "pg";
import { mintSession, dropSession } from "./e2eSession.mjs";

const BASE = process.env.RORA_E2E_BASE || "https://api.rorasocial.com";
const ORIGIN = "https://rorasocial.com";
const CONNECTION = process.env.DATABASE_URL;
const SECRET = process.env.SESSION_SECRET;
const ACCOUNT_ID = Number(process.env.RORA_E2E_USER_ID || 50);

// §14: materially different recipes, plus one deliberately ambiguous case.
const stamp = Date.now().toString(36);
const CASES = [
  {
    key: "simple-reader",
    intent: "obvious / simple",
    expectRecipe: "editorial_journal.reader",
    name: `E2E Reader ${stamp}`,
    slug: `e2e-${stamp}-reader`,
    description:
      "A weekly written journal where I publish long essays about city architecture. "
      + "Readers should be able to browse past issues and read a single piece at a time.",
  },
  {
    key: "visual-showcase",
    intent: "visually / content-heavy",
    expectRecipe: "gallery_showcase.showcase_wall",
    name: `E2E Gallery ${stamp}`,
    slug: `e2e-${stamp}-gallery`,
    description:
      "A portfolio for my film photography. I want big images front and center, "
      + "grouped into series, with a short statement about each body of work.",
  },
  {
    key: "community-hub",
    intent: "community / interaction",
    expectRecipe: "chat_community.channel_hub",
    name: `E2E Hub ${stamp}`,
    slug: `e2e-${stamp}-hub`,
    description:
      "A place for my running club to talk day to day — separate channels for race "
      + "planning, gear chat and weekend meetups, so members can post and reply.",
  },
  {
    key: "ambiguous",
    intent: "ambiguous classification",
    expectRecipe: null, // may legitimately clarify OR pick; both are recorded
    name: `E2E Ambiguous ${stamp}`,
    slug: `e2e-${stamp}-ambig`,
    description: "Somewhere to put my stuff and see what people think.",
  },
];

async function getCsrf() {
  const res = await fetch(`${BASE}/rora/main/csrf`, { headers: { origin: ORIGIN } });
  const body = await res.json();
  const setCookie = res.headers.getSetCookie?.() || [];
  const xsrf = setCookie.map((c) => /XSRF-TOKEN=([^;]+)/.exec(c)?.[1]).find(Boolean);
  return { token: body.token, cookie: `XSRF-TOKEN=${xsrf || encodeURIComponent(body.token)}` };
}

async function main() {
  console.log(`base: ${BASE}`);
  const health = await (await fetch(`${BASE}/health`)).json();
  console.log(`deployedSha: ${health.deployedSha}`);

  const session = await mintSession({ userId: ACCOUNT_ID, connectionString: CONNECTION, secret: SECRET });
  console.log(`session minted for ${session.user.username} (id ${session.user.id})\n`);
  const csrf = await getCsrf();

  const headers = {
    "content-type": "application/json",
    cookie: `${session.cookie}; ${csrf.cookie}`,
    "x-csrf-token": csrf.token,
    origin: ORIGIN,
  };

  const results = [];
  try {
    for (const c of CASES) {
      const startedAt = new Date();
      const t0 = Date.now();
      let status = 0; let body = null; let err = null;
      try {
        const res = await fetch(`${BASE}/verses/generate`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            name: c.name, slug: c.slug, privacy: "invite_only", description: c.description,
          }),
        });
        status = res.status;
        const text = await res.text();
        try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
      } catch (e) { err = e.message; }
      const ms = Date.now() - t0;
      results.push({ ...c, status, body, err, ms, startedAt });

      const verse = body?.verse || body?.data?.verse || null;
      const recipe = verse?.recipe_id || body?.recipeId || body?.plan?.recipeId || null;
      const id = verse?.id || body?.verseId || null;
      console.log(`[${c.key}] ${status} in ${ms}ms  verseId=${id ?? "-"}  recipe=${recipe ?? "-"}`
        + (body?.code ? `  code=${body.code}` : "") + (err ? `  ERR=${err}` : ""));
      if (status >= 400 && body) console.log(`        ${JSON.stringify(body).slice(0, 300)}`);
    }
  } finally {
    await dropSession({ sid: session.sid, connectionString: CONNECTION });
    console.log("\nsession dropped");
  }

  // ── persistence + ledger verification ───────────────────────────────────
  const client = new pg.Client({ connectionString: CONNECTION });
  await client.connect();
  const since = new Date(Math.min(...results.map((r) => r.startedAt.getTime())) - 5000);
  console.log("\n=== persisted Verses ===");
  const v = await client.query(
    `select id, verse_id, slug, template_key, visibility, status, owner_user_id, payload_version,
            builder_config->>'recipeId' recipe_id,
            builder_config->'identity'->>'name' verse_name, created_at
       from public.verses where slug like $1 order by created_at`, [`e2e-${stamp}-%`]);
  for (const x of v.rows) {
    console.log(`  id=${x.id} ${x.slug.padEnd(26)} tmpl=${x.template_key} recipe=${String(x.recipe_id).padEnd(32)}`);
    console.log(`        vis=${x.visibility} status=${x.status} owner=${x.owner_user_id} name=${JSON.stringify(x.verse_name)} payload_v=${x.payload_version}`);
  }

  console.log("\n=== builder_config persisted? ===");
  for (const x of v.rows) {
    const b = await client.query(
      `select jsonb_typeof(builder_config) bt, length(builder_config::text) blen,
              jsonb_typeof(compiled_payload) ct, length(compiled_payload::text) clen,
              (select count(*)::int from jsonb_object_keys(builder_config)) bkeys
         from public.verses where id=$1`, [x.id]);
    const r = b.rows[0];
    console.log(`  id=${x.id} builder_config=${r?.bt} ${r?.blen}B keys=${r?.bkeys}   compiled_payload=${r?.ct} ${r?.clen}B`);
  }

  console.log("\n=== ledger for this window ===");
  const l = await client.query(
    `select c.call_role, c.provider, c.model, c.outcome, c.finish_reason, c.wall_ms,
            c.routing_revision, c.billing_state, v.pricing_status, v.amount
       from public.intelligence_calls c
       left join lateral (select * from public.intelligence_call_valuations
                          where call_id=c.call_id order by valuation_seq desc limit 1) v on true
      where c.workload='translation' and c.started_at >= $1
      order by c.started_at`, [since]);
  let spend = 0;
  for (const x of l.rows) {
    spend += Number(x.amount || 0);
    console.log(`  ${x.call_role.padEnd(9)} ${x.provider.padEnd(9)} ${x.model.padEnd(24)} ${String(x.outcome).padEnd(9)} rev=${x.routing_revision} bill=${String(x.billing_state).padEnd(11)} ${String(x.pricing_status).padEnd(9)} $${Number(x.amount||0).toFixed(6)}`);
  }
  console.log(`  ${l.rows.length} attempts, $${spend.toFixed(6)} total`);

  const unp = l.rows.filter((r) => r.pricing_status !== "priced" && r.billing_state === "known_usage");
  console.log(`  billed-but-unpriced: ${unp.length}`);

  const gaps = await client.query(
    `select count(*)::int n from public.intelligence_accounting_gaps where recorded_at >= $1`, [since]);
  console.log(`  accounting gaps in window: ${gaps.rows[0].n}`);
  await client.end();

  console.log(`\nE2E_SLUG_PREFIX=e2e-${stamp}-`);
}

main().catch((e) => { console.error("FATAL", e); process.exit(1); });
