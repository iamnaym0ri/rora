// PLATFORM-SWEEP release 2.2: read-only probe of S4's receipt lookup error code (GET only; a new session, dropped).
import fs from "node:fs";
import { mintSession, dropSession } from "/home/iamnaym0ri/rora-ps-release22/src/backend-logic/scripts/intelligence/e2eSession.mjs";
const LEDGER = "/home/iamnaym0ri/rora-ps-release22/smoke/ledger.jsonl";
const log = (o) => { const row = { at: new Date().toISOString(), ...o }; fs.appendFileSync(LEDGER, JSON.stringify(row) + "\n"); console.log(JSON.stringify(row)); };
const conn = process.env.DATABASE_URL; let minted;
try {
  minted = await mintSession({ userId: 50, connectionString: conn, secret: process.env.SESSION_SECRET, ttlMs: 10 * 60 * 1000 });
  log({ step: "probe_session_minted", account: 50, ttlMinutes: 10 });
  const h = { cookie: minted.cookie, accept: "application/json", "user-agent": "Mozilla/5.0 rora-release-2-2-smoke", origin: "https://rorasocial.com", referer: "https://rorasocial.com/" };
  for (const [label, key] of [["X_tombstoned", "2047d80f-62ca-4cad-b5ee-56934b35fde6"], ["A_S2_tombstoned", "399f3802-6471-4872-a06c-c1da3477ccf0"]]) {
    const r = await fetch(`https://api.rorasocial.com/verses/293/channel-hub/messages/send-receipts/${key}?roomId=164&channelId=225`, { headers: h });
    const j = await r.json().catch(() => null);
    log({ step: `probe_lookup_${label}`, actionKey: key, status: r.status, code: j?.code ?? null, state: j?.state ?? null, reason: j?.reason ?? null });
  }
} finally { if (minted) { await dropSession({ sid: minted.sid, connectionString: conn }); log({ step: "probe_session_dropped", account: 50 }); } }
