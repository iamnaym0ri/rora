// D3 same-account scenario: read-only correlation for the coordinator.
//
// Scenario (reserved window, brief §8): both phones signed in as mr.jj (30), the
// website as iamnaym0ri (28). The website sends "[8B test] D3-a" (both phones
// should receive), the A16 alone logs out, the website sends "[8B test] D3-b"
// (only the iPhone should receive), then the phones are restored (A16 mr.jj,
// iPhone iamnaym0ri).
//
//   node --env-file=<backend .env> d3-same-account-correlate.mjs --from=<ISO> --to=<ISO>
//
// Every statement runs in a READ ONLY transaction that is rolled back. It never
// selects token columns, message bodies, inbox text or provider message ids, and
// prints installation ids as 8-character prefixes.
import { createRequire } from "node:module";
const require = createRequire(`${process.cwd()}/package.json`);
const pg = require("pg");

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
if (!opts.from || !opts.to) throw new Error("--from and --to (ISO times bounding the scenario) are required");
const WEBSITE = 28, PHONES = 30;

const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora_d3_same_account_ro" });
await db.connect();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const out = {};
try {
  await db.query("begin transaction read only");
  out.installations = await q(`
    select left(installation_id::text, 8) installation, platform, user_id, protocol, attachment_revision revision,
           attached_at, detached_at, detached_reason, session_ref is not null session_ref_set, last_seen_at
      from push_installations
     where user_id = $1 or (detached_at between $2 and $3)
     order by platform, attached_at`, [PHONES, opts.from, opts.to]);
  out.messages = await q(`
    select m.id, m.thread_id, m.created_at
      from main_messages m
     where m.sender_id = $1 and m.created_at between $2 and $3
       and exists (select 1 from main_message_participants p where p.thread_id = m.thread_id and p.user_id = $4)
     order by m.created_at`, [WEBSITE, opts.from, opts.to, PHONES]);
  out.deliveries = await q(`
    select d.event_id, e.target_id message_id, left(d.installation_id::text, 8) installation, d.attachment_revision revision,
           d.state, d.terminal_reason, d.accepted_at, d.outcome_uncertain, d.created_at
      from push_deliveries d join inbox_events e on e.id = d.event_id
     where d.user_id = $1 and d.created_at between $2 and $3
     order by d.created_at`, [PHONES, opts.from, opts.to]);
} finally {
  await db.query("rollback").catch(() => {});
  await db.end();
}

// Expected assertions. Message order: D3-a first, D3-b second (the two website
// sends in the window); the A16 logout falls between them.
const android = out.installations.filter((i) => i.platform === "android");
const ios = out.installations.filter((i) => i.platform === "ios" && i.user_id === PHONES);
const [a, b] = out.messages;
const acceptedFor = (message) => out.deliveries.filter((d) => String(d.message_id) === String(message?.id) && d.state === "accepted").map((d) => d.installation);
const checks = [
  ["two website messages in the window", out.messages.length === 2],
  ["D3-a: accepted for both phones", a && new Set(acceptedFor(a)).size === 2],
  ["A16 logout detached only the A16 (reason logout) between D3-a and D3-b",
    android.some((i) => i.detached_reason === "logout" && a && b && new Date(i.detached_at) > new Date(a.created_at) && new Date(i.detached_at) < new Date(b.created_at))],
  ["the iPhone's mr.jj installation was not detached by that logout", ios.length >= 1 && ios.every((i) => !i.detached_at || (b && new Date(i.detached_at) > new Date(b.created_at)))],
  ["D3-b: accepted for the iPhone only", b && acceptedFor(b).length === 1 && ios.some((i) => i.installation === acceptedFor(b)[0])],
];
console.log(JSON.stringify({ window: { from: opts.from, to: opts.to }, ...out, checks: checks.map(([name, pass]) => ({ name, pass: Boolean(pass) })) }, null, 1));
