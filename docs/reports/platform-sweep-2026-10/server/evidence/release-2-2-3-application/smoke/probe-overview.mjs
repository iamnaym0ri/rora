// Release 2.2.3 smoke: read-only probe of the Overview content capability for account 50's personas (GET only; a new session, dropped).
import fs from "node:fs";
import { mintSession, dropSession } from "/home/iamnaym0ri/rora-ps-release223/src/backend-logic/scripts/intelligence/e2eSession.mjs";
import { priv } from "/home/iamnaym0ri/rora-ps-release222/smoke/smoke-db.mjs";
const LEDGER = "/home/iamnaym0ri/rora-ps-release223/smoke/ledger.jsonl";
const log = (o) => { const row = { at: new Date().toISOString(), ...o }; fs.appendFileSync(LEDGER, JSON.stringify(row) + "\n"); console.log(JSON.stringify(row)); };
const conn = process.env.DATABASE_URL; let minted;
const personas = (await priv(async (q) => ({ r: await q("SELECT id, versetype FROM public.verse_sub_accounts WHERE user_id = 50 AND deactivated_at IS NULL ORDER BY id") }))).r;
try {
  minted = await mintSession({ userId: 50, connectionString: conn, secret: process.env.SESSION_SECRET, ttlMs: 10 * 60 * 1000 });
  log({ step: "probe_overview_session_minted", account: 50 });
  const h = { cookie: minted.cookie, accept: "application/json", "user-agent": "Mozilla/5.0 rora-release-2-2-3-smoke", origin: "https://rorasocial.com", referer: "https://rorasocial.com/" };
  for (const p of personas) {
    const r = await fetch(`https://api.rorasocial.com/rora/main/overview/subaccount/${p.id}/content?contentType=posts`, { headers: h });
    const j = await r.json().catch(() => null);
    log({ step: "probe_overview_content", persona: Number(p.id), versetype: p.versetype, http: r.status, capability: j?.capability ?? null, verseKey: j?.verseKey ?? null, items: Array.isArray(j?.items) ? j.items.length : null });
  }
} finally { if (minted) { await dropSession({ sid: minted.sid, connectionString: conn }); log({ step: "probe_overview_session_dropped", account: 50 }); } }
